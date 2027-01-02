<?php

namespace App\Services;

use App\Enums\BookingStatus;
use App\Jobs\ExpireDriverOfferJob;
use App\Models\Booking;
use App\Models\BookingStatusHistory;
use App\Models\DriverAssignment;
use App\Models\DriverOffer;
use App\Models\DriverProfile;
use App\Models\Notification;
use App\Models\SystemSetting;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class DispatchEngineService
{
    public function __construct(
        private readonly GeoDistanceService $geoService
    ) {}

    /**
     * Dispatch a booking according to its configured strategy.
     *
     * @return Collection<int, DriverOffer>
     */
    public function dispatch(Booking $booking): Collection
    {
        if (
            $booking->driver_id !== null
            || ! in_array($booking->status, [BookingStatus::AVAILABLE->value, BookingStatus::OFFER_RECEIVED->value], true)
        ) {
            return collect();
        }

        $strategy = $booking->dispatch_strategy ?: (string) SystemSetting::getValue('dispatch_strategy', 'nearest');

        if ($strategy === 'manual') {
            return collect();
        }

        $candidates = $this->findEligibleRankedDrivers($booking);
        if ($candidates->isEmpty()) {
            return collect();
        }

        $windowSeconds = (int) SystemSetting::getValue('offer_acceptance_window_seconds', 35);
        $batchSize = $strategy === 'broadcast'
            ? (int) SystemSetting::getValue('broadcast_batch_size', 5)
            : 1;

        $selected = $candidates->take($batchSize);
        $createdOffers = collect();

        DB::transaction(function () use ($booking, $selected, $strategy, $windowSeconds, &$createdOffers) {
            $locked = Booking::query()->whereKey($booking->id)->lockForUpdate()->first();
            if (! $locked || $locked->driver_id !== null) {
                return;
            }

            foreach ($selected as $candidate) {
                /** @var DriverProfile $profile */
                $profile = $candidate['profile'];

                $offer = DriverOffer::query()->create([
                    'booking_id' => $locked->id,
                    'driver_profile_id' => $profile->id,
                    'strategy' => $strategy,
                    'distance_to_pickup_km' => $candidate['distance_km'],
                    'rank_score' => $candidate['rank_score'],
                    'status' => 'pending',
                    'offered_at' => now(),
                    'expires_at' => now()->addSeconds($windowSeconds),
                ]);

                $createdOffers->push($offer);

                Notification::query()->create([
                    'user_id' => $profile->user_id,
                    'type' => 'delivery_offer',
                    'title' => "New Delivery Offer ({$locked->tracking_number})",
                    'body' => "{$candidate['distance_km']} km to pickup • {$locked->pickup_address}",
                    'data' => ['booking_id' => $locked->id, 'offer_id' => $offer->id],
                ]);
            }

            if ($createdOffers->isNotEmpty() && $locked->status === BookingStatus::AVAILABLE->value) {
                $locked->update(['status' => BookingStatus::OFFER_RECEIVED->value]);
                BookingStatusHistory::query()->create([
                    'booking_id' => $locked->id,
                    'from_status' => BookingStatus::AVAILABLE->value,
                    'to_status' => BookingStatus::OFFER_RECEIVED->value,
                    'actor_role' => 'system',
                    'notes' => "Dispatched via {$strategy} strategy to {$createdOffers->count()} driver(s).",
                ]);
            }
        });

        foreach ($createdOffers as $offer) {
            if (class_exists(\App\Events\DriverOfferCreated::class)) {
                broadcast(new \App\Events\DriverOfferCreated($offer));
            }
            // Only schedule delayed expiry when using an async queue worker;
            // on the 'sync' driver, ->delay() executes immediately and expires every offer in 0ms!
            if (! app()->environment('testing') && config('queue.default') !== 'sync') {
                ExpireDriverOfferJob::dispatch($offer->id)->delay(now()->addSeconds($windowSeconds));
            }
        }

        return $createdOffers;
    }

    /**
     * Rank eligible drivers by proximity, rating, and acceptance rate.
     *
     * @return Collection<int, array{profile: DriverProfile, distance_km: float, rank_score: float}>
     */
    public function findEligibleRankedDrivers(Booking $booking): Collection
    {
        $maxRadiusKm = (float) SystemSetting::getValue('max_dispatch_radius_km', 25);

        $excludedDriverIds = DriverOffer::query()
            ->where('booking_id', $booking->id)
            ->whereIn('status', ['pending', 'rejected', 'expired'])
            ->pluck('driver_profile_id')
            ->all();

        $drivers = DriverProfile::query()
            ->where('verification_status', 'approved')
            ->where('is_online', true)
            ->where('is_available', true)
            ->whereNotNull('current_lat')
            ->whereNotNull('current_lng')
            ->when($excludedDriverIds !== [], fn ($q) => $q->whereNotIn('id', $excludedDriverIds))
            ->whereHas('primaryVehicle', fn ($q) => $q
                ->where('vehicle_category_id', $booking->vehicle_category_id)
                ->where('status', 'active'))
            ->with(['user', 'primaryVehicle'])
            ->get();

        $ranked = $drivers
            ->map(function (DriverProfile $profile) use ($booking) {
                $distanceKm = $this->geoService->haversineKm(
                    (float) $profile->current_lat,
                    (float) $profile->current_lng,
                    (float) $booking->pickup_lat,
                    (float) $booking->pickup_lng
                );

                // Higher score = better match: closer proximity + high rating + acceptance rate
                $proximityScore = max(0, 100 - ($distanceKm * 4));
                $ratingScore = ((float) $profile->rating / 5.0) * 30;
                $acceptanceScore = ((float) $profile->acceptance_rate / 100.0) * 20;
                $rankScore = round($proximityScore + $ratingScore + $acceptanceScore, 2);

                return [
                    'profile' => $profile,
                    'distance_km' => $distanceKm,
                    'rank_score' => $rankScore,
                ];
            })
            ->sortByDesc('rank_score')
            ->values();

        $withinRadius = $ranked->filter(fn ($row) => $row['distance_km'] <= $maxRadiusKm)->values();

        return $withinRadius->isNotEmpty() ? $withinRadius : $ranked;
    }

    public function handleOfferExpiry(DriverOffer $offer): void
    {
        if ($offer->status !== 'pending') {
            return;
        }

        $offer->update([
            'status' => 'expired',
            'responded_at' => now(),
        ]);

        $booking = $offer->booking()->first();
        if (! $booking || $booking->driver_id !== null) {
            return;
        }

        $hasOtherPending = DriverOffer::query()
            ->where('booking_id', $booking->id)
            ->where('status', 'pending')
            ->exists();

        if (! $hasOtherPending) {
            $booking->update(['status' => BookingStatus::AVAILABLE->value]);
            $this->dispatch($booking->fresh());
        }
    }

    public function manualAssign(Booking $booking, DriverProfile $driverProfile, User $admin): Booking
    {
        if ($driverProfile->verification_status !== 'approved') {
            abort(422, 'Selected driver is not verified.');
        }

        return DB::transaction(function () use ($booking, $driverProfile, $admin) {
            /** @var Booking $locked */
            $locked = Booking::query()->whereKey($booking->id)->lockForUpdate()->firstOrFail();

            if ($locked->driver_id !== null && (int) $locked->driver_id !== (int) $driverProfile->user_id) {
                if ($locked->driver?->driverProfile) {
                    $locked->driver->driverProfile->update(['is_available' => true]);
                }
                $locked->assignment()->where('status', 'active')->update(['status' => 'reassigned']);
            }

            $fromStatus = $locked->status;

            $locked->update([
                'driver_id' => $driverProfile->user_id,
                'status' => BookingStatus::ACCEPTED->value,
                'matched_at' => now(),
            ]);

            $driverProfile->update(['is_available' => false]);

            $locked->offers()->where('status', 'pending')->update(['status' => 'cancelled']);

            DriverAssignment::query()->create([
                'booking_id' => $locked->id,
                'driver_profile_id' => $driverProfile->id,
                'assigned_by' => $admin->id,
                'assignment_type' => 'manual',
                'status' => 'active',
                'assigned_at' => now(),
            ]);

            $locked->conversation()?->update(['driver_id' => $driverProfile->user_id]);

            BookingStatusHistory::query()->create([
                'booking_id' => $locked->id,
                'from_status' => $fromStatus,
                'to_status' => BookingStatus::ACCEPTED->value,
                'changed_by' => $admin->id,
                'actor_role' => 'admin',
                'notes' => "Manually assigned to {$driverProfile->user->name}.",
            ]);

            Notification::query()->create([
                'user_id' => $driverProfile->user_id,
                'type' => 'manual_assignment',
                'title' => "Assigned Delivery {$locked->tracking_number}",
                'body' => "Admin assigned you to {$locked->pickup_address}.",
                'data' => ['booking_id' => $locked->id],
            ]);

            return $locked->fresh(['vehicleCategory', 'driver.driverProfile.primaryVehicle', 'stops', 'items', 'fareBreakdown']);
        });
    }
}
