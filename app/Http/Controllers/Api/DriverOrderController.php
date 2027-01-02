<?php

namespace App\Http\Controllers\Api;

use App\Enums\BookingStatus;
use App\Http\Controllers\Controller;
use App\Jobs\DispatchBookingJob;
use App\Models\Booking;
use App\Models\BookingStatusHistory;
use App\Models\DriverAssignment;
use App\Models\DriverOffer;
use App\Models\Notification;
use App\Services\AuditLogService;
use App\Services\GeoDistanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class DriverOrderController extends Controller
{
    public function __construct(
        private readonly GeoDistanceService $geoService
    ) {}

    public function marketplace(Request $request): JsonResponse
    {
        $user = $request->user();
        $profile = $user->driverProfile()->with('primaryVehicle')->firstOrFail();

        if ($profile->verification_status !== 'approved') {
            return response()->json([
                'verified' => false,
                'offers' => [],
                'available_orders' => [],
                'message' => 'Account pending admin verification.',
            ]);
        }

        // Expire stale pending offers cleanly
        DriverOffer::query()
            ->where('driver_profile_id', $profile->id)
            ->where('status', 'pending')
            ->whereNotNull('expires_at')
            ->where('expires_at', '<', now())
            ->update(['status' => 'expired']);

        $offers = DriverOffer::query()
            ->where('driver_profile_id', $profile->id)
            ->where('status', 'pending')
            ->whereHas('booking', fn ($q) => $q->whereNull('driver_id')->whereIn('status', [
                BookingStatus::AVAILABLE->value,
                BookingStatus::OFFER_RECEIVED->value,
            ]))
            ->with([
                'booking.vehicleCategory',
                'booking.stops',
                'booking.items',
                'booking.fareBreakdown',
                'booking.customer:id,name,phone',
            ])
            ->latest()
            ->get();

        $categoryId = $profile->primaryVehicle?->vehicle_category_id;

        $availableOrders = [];
        if ($profile->is_online && $categoryId) {
            $offeredBookingIds = $offers->pluck('booking_id')->all();

            $availableOrders = Booking::query()
                ->whereNull('driver_id')
                ->where('vehicle_category_id', $categoryId)
                ->whereIn('status', [BookingStatus::AVAILABLE->value, BookingStatus::OFFER_RECEIVED->value])
                ->when($offeredBookingIds !== [], fn ($q) => $q->whereNotIn('id', $offeredBookingIds))
                ->with(['vehicleCategory', 'stops', 'items', 'fareBreakdown', 'customer:id,name,phone'])
                ->latest()
                ->limit(25)
                ->get()
                ->map(function (Booking $b) use ($profile) {
                    $distToPickup = ($profile->current_lat && $profile->current_lng)
                        ? $this->geoService->haversineKm(
                            (float) $profile->current_lat,
                            (float) $profile->current_lng,
                            (float) $b->pickup_lat,
                            (float) $b->pickup_lng
                        )
                        : null;
                    $arr = $b->toArray();
                    $arr['distance_to_pickup_km'] = $distToPickup;

                    return $arr;
                });
        }

        return response()->json([
            'verified' => true,
            'is_online' => $profile->is_online,
            'offers' => $offers,
            'available_orders' => $availableOrders,
        ]);
    }

    public function deliveries(Request $request): JsonResponse
    {
        $deliveries = Booking::query()
            ->where('driver_id', $request->user()->id)
            ->with([
                'vehicleCategory',
                'customer:id,name,phone',
                'stops',
                'items',
                'fareBreakdown',
                'pickupProof',
                'deliveryProof',
            ])
            ->latest()
            ->paginate(20);

        return response()->json(['deliveries' => $deliveries]);
    }

    public function show(Booking $booking): JsonResponse
    {
        Gate::authorize('view', $booking);

        $booking->load([
            'vehicleCategory',
            'customer:id,name,phone',
            'stops',
            'items',
            'fareBreakdown',
            'statusHistories',
            'pickupProof',
            'deliveryProof',
            'conversation',
        ]);

        return response()->json(['booking' => $booking]);
    }

    public function accept(Request $request, Booking $booking): JsonResponse
    {
        $user = $request->user();
        $profile = $user->driverProfile()->with('primaryVehicle')->firstOrFail();

        if ($profile->verification_status !== 'approved') {
            return response()->json(['message' => 'Your driver account is not verified yet.'], 403);
        }

        if (! $profile->is_online) {
            return response()->json(['message' => 'Go online first to accept bookings.'], 422);
        }

        if ($profile->primaryVehicle && (int) $profile->primaryVehicle->vehicle_category_id !== (int) $booking->vehicle_category_id) {
            return response()->json(['message' => 'This booking requires a different vehicle category.'], 422);
        }

        $result = DB::transaction(function () use ($booking, $user, $profile) {
            /** @var Booking|null $lockedBooking */
            $lockedBooking = Booking::query()
                ->whereKey($booking->id)
                ->lockForUpdate()
                ->first();

            if (! $lockedBooking) {
                return ['error' => 'Booking not found.', 'status' => 404];
            }

            if (
                $lockedBooking->driver_id !== null
                || ! in_array($lockedBooking->status, [BookingStatus::AVAILABLE->value, BookingStatus::OFFER_RECEIVED->value], true)
            ) {
                return ['error' => 'Order has already been accepted or is no longer available.', 'status' => 409];
            }

            $fromStatus = $lockedBooking->status;

            $lockedBooking->update([
                'driver_id' => $user->id,
                'status' => BookingStatus::ACCEPTED->value,
                'matched_at' => now(),
            ]);

            $profileUpdate = ['is_available' => false];
            if ($profile->current_lat === null || $profile->current_lng === null) {
                $profileUpdate['current_lat'] = round((float) $lockedBooking->pickup_lat - 0.015, 7);
                $profileUpdate['current_lng'] = round((float) $lockedBooking->pickup_lng - 0.012, 7);
                $profileUpdate['last_location_at'] = now();
            }
            $profile->update($profileUpdate);

            DriverAssignment::query()->create([
                'booking_id' => $lockedBooking->id,
                'driver_profile_id' => $profile->id,
                'assigned_by' => $user->id,
                'assignment_type' => 'auto',
                'status' => 'active',
                'assigned_at' => now(),
            ]);

            DriverOffer::query()
                ->where('booking_id', $lockedBooking->id)
                ->where('driver_profile_id', $profile->id)
                ->update([
                    'status' => 'accepted',
                    'responded_at' => now(),
                ]);

            DriverOffer::query()
                ->where('booking_id', $lockedBooking->id)
                ->where('driver_profile_id', '!=', $profile->id)
                ->where('status', 'pending')
                ->update(['status' => 'cancelled']);

            $lockedBooking->conversation()?->update(['driver_id' => $user->id]);

            BookingStatusHistory::query()->create([
                'booking_id' => $lockedBooking->id,
                'from_status' => $fromStatus,
                'to_status' => BookingStatus::ACCEPTED->value,
                'changed_by' => $user->id,
                'actor_role' => 'driver',
                'notes' => "Accepted by driver {$user->name}.",
            ]);

            Notification::query()->create([
                'user_id' => $lockedBooking->customer_id,
                'type' => 'driver_accepted',
                'title' => "Driver Found for {$lockedBooking->tracking_number}",
                'body' => "{$user->name} accepted your delivery and is preparing for pickup.",
                'data' => ['booking_id' => $lockedBooking->id, 'driver_id' => $user->id],
            ]);

            return ['booking' => $lockedBooking, 'status' => 200];
        });

        if (isset($result['error'])) {
            return response()->json(['message' => $result['error']], $result['status']);
        }

        /** @var Booking $acceptedBooking */
        $acceptedBooking = $result['booking']->fresh([
            'vehicleCategory', 'customer:id,name,phone', 'stops', 'items', 'fareBreakdown', 'statusHistories',
        ]);

        AuditLogService::record('booking.driver_accepted', $user, $acceptedBooking);

        if (class_exists(\App\Events\BookingStatusUpdated::class)) {
            broadcast(new \App\Events\BookingStatusUpdated($acceptedBooking));
        }

        return response()->json([
            'message' => 'Booking accepted! Navigate to pickup location.',
            'booking' => $acceptedBooking,
        ]);
    }

    public function rejectOffer(Request $request, DriverOffer $offer): JsonResponse
    {
        $profile = $request->user()->driverProfile;
        if (! $profile || (int) $offer->driver_profile_id !== (int) $profile->id) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        if ($offer->status !== 'pending') {
            return response()->json(['message' => 'Offer is no longer pending.'], 422);
        }

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $offer->update([
            'status' => 'rejected',
            'responded_at' => now(),
            'rejection_reason' => $validated['reason'] ?? 'Driver declined',
        ]);

        // Cascade dispatch to next eligible driver
        DispatchBookingJob::dispatch($offer->booking_id);

        return response()->json(['message' => 'Offer declined.']);
    }
}
