<?php

namespace App\Http\Controllers\Api;

use App\Enums\BookingStatus;
use App\Http\Controllers\Controller;
use App\Jobs\DispatchBookingJob;
use App\Models\Booking;
use App\Models\BookingItem;
use App\Models\BookingStatusHistory;
use App\Models\BookingStop;
use App\Models\Conversation;
use App\Models\Coupon;
use App\Models\CustomerRating;
use App\Models\FareBreakdown;
use App\Models\Notification;
use App\Models\Payment;
use App\Models\SystemSetting;
use App\Models\VehicleCategory;
use App\Services\AuditLogService;
use App\Services\FareCalculationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class CustomerBookingController extends Controller
{
    public function __construct(
        private readonly FareCalculationService $fareService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $tab = $request->query('tab', 'all');

        $query = Booking::query()
            ->where('customer_id', $request->user()->id)
            ->with([
                'vehicleCategory',
                'driver.driverProfile.primaryVehicle',
                'stops',
                'items',
                'fareBreakdown',
                'pickupProof',
                'deliveryProof',
                'rating',
            ])
            ->latest();

        if ($tab === 'active') {
            $query->whereIn('status', BookingStatus::activeStatuses());
        } elseif ($tab === 'completed') {
            $query->where('status', BookingStatus::COMPLETED->value);
        } elseif ($tab === 'cancelled') {
            $query->whereIn('status', [
                BookingStatus::CANCELLED->value,
                BookingStatus::FAILED_DELIVERY->value,
            ]);
        }

        return response()->json([
            'bookings' => $query->paginate(15),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'idempotency_key' => ['nullable', 'string', 'max:96'],
            'vehicle_category_id' => ['required', 'exists:vehicle_categories,id'],
            'service_type' => ['required', Rule::in(['regular', 'priority', 'pooling'])],
            'schedule_type' => ['required', Rule::in(['now', 'scheduled'])],
            'scheduled_at' => ['nullable', 'required_if:schedule_type,scheduled', 'date', 'after:now'],
            'pickup_address' => ['required', 'string', 'max:255'],
            'pickup_landmark' => ['nullable', 'string', 'max:255'],
            'pickup_building_unit' => ['nullable', 'string', 'max:120'],
            'pickup_lat' => ['required', 'numeric', 'between:-90,90'],
            'pickup_lng' => ['required', 'numeric', 'between:-180,180'],
            'pickup_contact_name' => ['required', 'string', 'max:120'],
            'pickup_contact_phone' => ['required', 'string', 'max:24'],
            'dropoff_address' => ['required', 'string', 'max:255'],
            'dropoff_landmark' => ['nullable', 'string', 'max:255'],
            'dropoff_building_unit' => ['nullable', 'string', 'max:120'],
            'dropoff_lat' => ['required', 'numeric', 'between:-90,90'],
            'dropoff_lng' => ['required', 'numeric', 'between:-180,180'],
            'dropoff_contact_name' => ['required', 'string', 'max:120'],
            'dropoff_contact_phone' => ['required', 'string', 'max:24'],
            'stops' => ['nullable', 'array', 'max:10'],
            'stops.*.address' => ['required', 'string', 'max:255'],
            'stops.*.landmark' => ['nullable', 'string', 'max:255'],
            'stops.*.building_unit' => ['nullable', 'string', 'max:120'],
            'stops.*.latitude' => ['required', 'numeric', 'between:-90,90'],
            'stops.*.longitude' => ['required', 'numeric', 'between:-180,180'],
            'stops.*.contact_name' => ['required', 'string', 'max:120'],
            'stops.*.contact_phone' => ['required', 'string', 'max:24'],
            'stops.*.notes' => ['nullable', 'string', 'max:500'],
            'package_description' => ['required', 'string', 'max:255'],
            'package_category' => ['nullable', 'string', 'max:64'],
            'estimated_weight_kg' => ['required', 'numeric', 'min:0.1', 'max:10000'],
            'length_cm' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'width_cm' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'height_cm' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'quantity' => ['nullable', 'integer', 'min:1', 'max:500'],
            'is_fragile' => ['nullable', 'boolean'],
            'special_instructions' => ['nullable', 'string', 'max:1000'],
            'declared_value' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'package_photo' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'additional_services' => ['nullable', 'array'],
            'additional_services.*' => ['string', 'in:helper,insulated_bag,cod_collection'],
            'driver_remarks' => ['nullable', 'string', 'max:1000'],
            'payment_method' => ['required', Rule::in(['cash', 'wallet', 'gcash', 'card'])],
            'coupon_code' => ['nullable', 'string', 'max:48'],
            'tolls_parking_fee' => ['nullable', 'numeric', 'min:0', 'max:10000'],
            'requires_signature' => ['nullable', 'boolean'],
        ]);

        $customer = $request->user();

        if (! empty($validated['idempotency_key'])) {
            $existing = Booking::query()
                ->where('customer_id', $customer->id)
                ->where('idempotency_key', $validated['idempotency_key'])
                ->with(['vehicleCategory', 'stops', 'items', 'fareBreakdown'])
                ->first();

            if ($existing) {
                return response()->json([
                    'message' => 'Booking already confirmed.',
                    'booking' => $this->serializeBooking($existing),
                ], 200);
            }
        }

        $category = VehicleCategory::query()->where('is_active', true)->findOrFail($validated['vehicle_category_id']);
        $quote = $this->fareService->calculateForCategory($category, $validated, $customer);
        $breakdown = $quote['breakdown'];

        $packagePhotoPath = $request->hasFile('package_photo')
            ? $request->file('package_photo')->store('package-photos', 'public')
            : null;

        $strategy = (string) SystemSetting::getValue('dispatch_strategy', 'nearest');

        $booking = DB::transaction(function () use ($validated, $customer, $category, $quote, $breakdown, $packagePhotoPath, $strategy) {
            $trackingNumber = 'KG-'.now()->format('ymd').'-'.strtoupper(Str::random(6));
            $deliveryOtp = str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);

            $booking = Booking::query()->create([
                'tracking_number' => $trackingNumber,
                'share_token' => Str::random(32),
                'idempotency_key' => $validated['idempotency_key'] ?? null,
                'customer_id' => $customer->id,
                'vehicle_category_id' => $category->id,
                'status' => BookingStatus::AVAILABLE->value,
                'dispatch_strategy' => $strategy,
                'service_type' => $validated['service_type'],
                'schedule_type' => $validated['schedule_type'],
                'scheduled_at' => $validated['scheduled_at'] ?? null,
                'pickup_address' => $validated['pickup_address'],
                'pickup_landmark' => $validated['pickup_landmark'] ?? null,
                'pickup_building_unit' => $validated['pickup_building_unit'] ?? null,
                'pickup_lat' => $validated['pickup_lat'],
                'pickup_lng' => $validated['pickup_lng'],
                'pickup_contact_name' => $validated['pickup_contact_name'],
                'pickup_contact_phone' => $validated['pickup_contact_phone'],
                'dropoff_address' => $validated['dropoff_address'],
                'dropoff_landmark' => $validated['dropoff_landmark'] ?? null,
                'dropoff_building_unit' => $validated['dropoff_building_unit'] ?? null,
                'dropoff_lat' => $validated['dropoff_lat'],
                'dropoff_lng' => $validated['dropoff_lng'],
                'dropoff_contact_name' => $validated['dropoff_contact_name'],
                'dropoff_contact_phone' => $validated['dropoff_contact_phone'],
                'total_distance_km' => $quote['distance_km'],
                'estimated_duration_min' => $quote['estimated_duration_min'],
                'payment_method' => $validated['payment_method'],
                'payment_status' => $validated['payment_method'] === 'cash' ? 'pending' : 'authorized',
                'total_amount' => $breakdown['total_amount'],
                'currency' => 'PHP',
                'coupon_code' => ! empty($quote['coupon']['valid']) ? $quote['coupon']['code'] : null,
                'additional_services' => $validated['additional_services'] ?? [],
                'driver_remarks' => $validated['driver_remarks'] ?? null,
                'delivery_otp' => $deliveryOtp,
                'requires_signature' => (bool) ($validated['requires_signature'] ?? SystemSetting::getValue('require_signature_default', false)),
            ]);

            $sequence = 1;
            BookingStop::query()->create([
                'booking_id' => $booking->id,
                'sequence' => $sequence++,
                'type' => 'pickup',
                'address' => $validated['pickup_address'],
                'landmark' => $validated['pickup_landmark'] ?? null,
                'building_unit' => $validated['pickup_building_unit'] ?? null,
                'latitude' => $validated['pickup_lat'],
                'longitude' => $validated['pickup_lng'],
                'contact_name' => $validated['pickup_contact_name'],
                'contact_phone' => $validated['pickup_contact_phone'],
                'status' => 'pending',
            ]);

            foreach ($validated['stops'] ?? [] as $stop) {
                BookingStop::query()->create([
                    'booking_id' => $booking->id,
                    'sequence' => $sequence++,
                    'type' => 'stop',
                    'address' => $stop['address'],
                    'landmark' => $stop['landmark'] ?? null,
                    'building_unit' => $stop['building_unit'] ?? null,
                    'latitude' => $stop['latitude'],
                    'longitude' => $stop['longitude'],
                    'contact_name' => $stop['contact_name'],
                    'contact_phone' => $stop['contact_phone'],
                    'notes' => $stop['notes'] ?? null,
                    'status' => 'pending',
                ]);
            }

            BookingStop::query()->create([
                'booking_id' => $booking->id,
                'sequence' => $sequence,
                'type' => 'dropoff',
                'address' => $validated['dropoff_address'],
                'landmark' => $validated['dropoff_landmark'] ?? null,
                'building_unit' => $validated['dropoff_building_unit'] ?? null,
                'latitude' => $validated['dropoff_lat'],
                'longitude' => $validated['dropoff_lng'],
                'contact_name' => $validated['dropoff_contact_name'],
                'contact_phone' => $validated['dropoff_contact_phone'],
                'status' => 'pending',
            ]);

            BookingItem::query()->create([
                'booking_id' => $booking->id,
                'description' => $validated['package_description'],
                'category' => $validated['package_category'] ?? 'general',
                'estimated_weight_kg' => $validated['estimated_weight_kg'],
                'length_cm' => $validated['length_cm'] ?? null,
                'width_cm' => $validated['width_cm'] ?? null,
                'height_cm' => $validated['height_cm'] ?? null,
                'quantity' => $validated['quantity'] ?? 1,
                'is_fragile' => (bool) ($validated['is_fragile'] ?? false),
                'special_instructions' => $validated['special_instructions'] ?? null,
                'photo_path' => $packagePhotoPath,
                'declared_value' => $validated['declared_value'] ?? null,
            ]);

            FareBreakdown::query()->create([
                'booking_id' => $booking->id,
                ...$breakdown,
                'rule_snapshot' => $quote['rule_snapshot'],
            ]);

            BookingStatusHistory::query()->create([
                'booking_id' => $booking->id,
                'from_status' => null,
                'to_status' => BookingStatus::AVAILABLE->value,
                'changed_by' => $customer->id,
                'actor_role' => 'customer',
                'notes' => 'Booking confirmed by customer.',
            ]);

            Payment::query()->create([
                'booking_id' => $booking->id,
                'user_id' => $customer->id,
                'reference' => 'PAY-'.strtoupper(Str::random(10)),
                'idempotency_key' => ! empty($validated['idempotency_key']) ? 'pay-'.$validated['idempotency_key'] : null,
                'method' => $validated['payment_method'],
                'provider' => $validated['payment_method'] === 'cash' ? 'cod' : 'kargago_pay',
                'amount' => $breakdown['total_amount'],
                'currency' => 'PHP',
                'status' => $validated['payment_method'] === 'cash' ? 'pending' : 'authorized',
            ]);

            Conversation::query()->create([
                'booking_id' => $booking->id,
                'customer_id' => $customer->id,
            ]);

            if (! empty($quote['coupon']['valid']) && ! empty($quote['coupon']['id'])) {
                Coupon::query()->whereKey($quote['coupon']['id'])->increment('used_count');
            }

            $customer->customerProfile()->increment('total_bookings');

            Notification::query()->create([
                'user_id' => $customer->id,
                'type' => 'booking_confirmed',
                'title' => "Booking {$trackingNumber} Confirmed",
                'body' => 'Searching for the nearest available driver for your delivery.',
                'data' => ['booking_id' => $booking->id, 'tracking_number' => $trackingNumber],
            ]);

            return $booking;
        });

        AuditLogService::record('booking.created', $customer, $booking, null, [
            'tracking_number' => $booking->tracking_number,
            'total_amount' => $booking->total_amount,
        ]);

        if ($booking->schedule_type === 'now') {
            DispatchBookingJob::dispatch($booking->id);
        }

        $booking->load(['vehicleCategory', 'driver.driverProfile.primaryVehicle', 'stops', 'items', 'fareBreakdown', 'payments']);

        return response()->json([
            'message' => 'Booking confirmed! Searching for nearby drivers.',
            'booking' => $this->serializeBooking($booking),
        ], 201);
    }

    public function show(Booking $booking): JsonResponse
    {
        Gate::authorize('view', $booking);

        $booking->load([
            'vehicleCategory',
            'driver.driverProfile.primaryVehicle',
            'stops',
            'items',
            'fareBreakdown',
            'statusHistories',
            'pickupProof',
            'deliveryProof',
            'payments',
            'rating',
            'conversation',
        ]);

        return response()->json([
            'booking' => $this->serializeBooking($booking),
        ]);
    }

    public function cancel(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('cancel', $booking);

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        if (! in_array($booking->status, BookingStatus::customerCancellableStatuses(), true)) {
            return response()->json([
                'message' => 'This booking can no longer be cancelled after pickup has started.',
            ], 422);
        }

        $user = $request->user();

        DB::transaction(function () use ($booking, $validated, $user) {
            $fromStatus = $booking->status;

            if ($booking->driver && $booking->driver->driverProfile) {
                $booking->driver->driverProfile->update(['is_available' => true]);
            }

            $booking->offers()->where('status', 'pending')->update(['status' => 'cancelled']);
            $booking->assignment()->where('status', 'active')->update(['status' => 'cancelled']);

            $booking->update([
                'status' => BookingStatus::CANCELLED->value,
                'cancelled_by' => $user->id,
                'cancellation_reason' => $validated['reason'],
                'cancelled_at' => now(),
            ]);

            BookingStatusHistory::query()->create([
                'booking_id' => $booking->id,
                'from_status' => $fromStatus,
                'to_status' => BookingStatus::CANCELLED->value,
                'changed_by' => $user->id,
                'actor_role' => $user->role,
                'notes' => $validated['reason'],
            ]);
        });

        AuditLogService::record('booking.cancelled', $user, $booking, null, ['reason' => $validated['reason']]);

        if (class_exists(\App\Events\BookingStatusUpdated::class)) {
            broadcast(new \App\Events\BookingStatusUpdated($booking->fresh()));
        }

        return response()->json([
            'message' => 'Booking cancelled successfully.',
            'booking' => $this->serializeBooking($booking->fresh([
                'vehicleCategory', 'driver.driverProfile.primaryVehicle', 'stops', 'items', 'fareBreakdown', 'statusHistories',
            ])),
        ]);
    }

    public function rate(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('view', $booking);

        if ((int) $booking->customer_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Only the booking customer can leave a rating.'], 403);
        }

        if (! in_array($booking->status, [BookingStatus::DELIVERED->value, BookingStatus::COMPLETED->value], true)) {
            return response()->json(['message' => 'You can rate after delivery is completed.'], 422);
        }

        if (! $booking->driver || ! $booking->driver->driverProfile) {
            return response()->json(['message' => 'No driver assigned to rate.'], 422);
        }

        $validated = $request->validate([
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:48'],
            'comment' => ['nullable', 'string', 'max:1000'],
        ]);

        $driverProfile = $booking->driver->driverProfile;

        $rating = CustomerRating::query()->updateOrCreate(
            ['booking_id' => $booking->id],
            [
                'customer_id' => $request->user()->id,
                'driver_profile_id' => $driverProfile->id,
                'rating' => $validated['rating'],
                'tags' => $validated['tags'] ?? [],
                'comment' => $validated['comment'] ?? null,
            ]
        );

        $avg = CustomerRating::query()->where('driver_profile_id', $driverProfile->id)->avg('rating');
        if ($avg !== null) {
            $driverProfile->update(['rating' => round((float) $avg, 2)]);
        }

        return response()->json([
            'message' => 'Thank you for rating your driver!',
            'rating' => $rating,
        ]);
    }

    public function addTip(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('view', $booking);

        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:10', 'max:5000'],
        ]);

        $tip = round((float) $validated['amount'], 2);

        DB::transaction(function () use ($booking, $tip) {
            $breakdown = $booking->fareBreakdown;
            if ($breakdown) {
                $newServiceCharges = round((float) $breakdown->service_charges + $tip, 2);
                $newSubtotal = round((float) $breakdown->subtotal + $tip, 2);
                $newTotal = round((float) $breakdown->total_amount + $tip, 2);
                $newDriverEarnings = round((float) $breakdown->driver_earnings_amount + $tip, 2);

                $breakdown->update([
                    'service_charges' => $newServiceCharges,
                    'subtotal' => $newSubtotal,
                    'total_amount' => $newTotal,
                    'driver_earnings_amount' => $newDriverEarnings,
                ]);
            }

            $booking->update([
                'total_amount' => round((float) $booking->total_amount + $tip, 2),
            ]);
        });

        return response()->json([
            'message' => "Added ₱{$tip} driver tip.",
            'booking' => $this->serializeBooking($booking->fresh(['vehicleCategory', 'driver.driverProfile.primaryVehicle', 'stops', 'items', 'fareBreakdown', 'statusHistories'])),
        ]);
    }

    public function upgradePriority(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('view', $booking);

        if ($booking->service_type === 'priority') {
            return response()->json(['message' => 'Booking is already Priority.'], 422);
        }

        DB::transaction(function () use ($booking) {
            $surcharge = round(max(50, (float) $booking->total_amount * 0.25), 2);
            if ($booking->fareBreakdown) {
                $booking->fareBreakdown->update([
                    'priority_fee' => round((float) $booking->fareBreakdown->priority_fee + $surcharge, 2),
                    'subtotal' => round((float) $booking->fareBreakdown->subtotal + $surcharge, 2),
                    'total_amount' => round((float) $booking->fareBreakdown->total_amount + $surcharge, 2),
                    'driver_earnings_amount' => round((float) $booking->fareBreakdown->driver_earnings_amount + ($surcharge * 0.8), 2),
                ]);
            }
            $booking->update([
                'service_type' => 'priority',
                'total_amount' => round((float) $booking->total_amount + $surcharge, 2),
            ]);
        });

        return response()->json([
            'message' => 'Upgraded to Priority delivery!',
            'booking' => $this->serializeBooking($booking->fresh(['vehicleCategory', 'driver.driverProfile.primaryVehicle', 'stops', 'items', 'fareBreakdown', 'statusHistories'])),
        ]);
    }

    public function simulateMovement(Booking $booking): JsonResponse
    {
        Gate::authorize('view', $booking);

        $profile = $booking->driver?->driverProfile;
        if (! $profile) {
            return response()->json(['message' => 'No driver assigned yet.'], 422);
        }

        $goingToDropoff = in_array($booking->status, [
            BookingStatus::PACKAGE_PICKED_UP->value,
            BookingStatus::IN_TRANSIT->value,
            BookingStatus::ARRIVED_AT_DROPOFF->value,
        ], true);

        $targetLat = $goingToDropoff ? (float) $booking->dropoff_lat : (float) $booking->pickup_lat;
        $targetLng = $goingToDropoff ? (float) $booking->dropoff_lng : (float) $booking->pickup_lng;

        $curLat = (float) ($profile->current_lat ?? ($targetLat - 0.025));
        $curLng = (float) ($profile->current_lng ?? ($targetLng - 0.025));

        $nextLat = round($curLat + ($targetLat - $curLat) * 0.25, 7);
        $nextLng = round($curLng + ($targetLng - $curLng) * 0.25, 7);

        $profile->update([
            'current_lat' => $nextLat,
            'current_lng' => $nextLng,
            'last_location_at' => now(),
        ]);

        $location = \App\Models\DriverLocation::query()->create([
            'driver_profile_id' => $profile->id,
            'booking_id' => $booking->id,
            'latitude' => $nextLat,
            'longitude' => $nextLng,
            'speed_kph' => 34,
            'recorded_at' => now(),
        ]);

        if (class_exists(\App\Events\DriverLocationUpdated::class)) {
            broadcast(new \App\Events\DriverLocationUpdated($booking, $location));
        }

        return response()->json([
            'latitude' => $nextLat,
            'longitude' => $nextLng,
        ]);
    }

    public function publicTrack(string $shareToken): JsonResponse
    {
        $booking = Booking::query()
            ->where('share_token', $shareToken)
            ->with([
                'vehicleCategory:id,name,slug,icon_key',
                'driver:id,name,phone,avatar_path',
                'driver.driverProfile:id,user_id,current_lat,current_lng,last_location_at,rating',
                'driver.driverProfile.primaryVehicle:id,driver_profile_id,make,model,color,plate_number,photo_path',
                'stops:id,booking_id,sequence,type,address,latitude,longitude,status',
                'statusHistories:id,booking_id,to_status,notes,created_at',
            ])
            ->firstOrFail();

        return response()->json([
            'tracking' => [
                'tracking_number' => $booking->tracking_number,
                'status' => $booking->status,
                'pickup_address' => $booking->pickup_address,
                'pickup_lat' => (float) $booking->pickup_lat,
                'pickup_lng' => (float) $booking->pickup_lng,
                'dropoff_address' => $booking->dropoff_address,
                'dropoff_lat' => (float) $booking->dropoff_lat,
                'dropoff_lng' => (float) $booking->dropoff_lng,
                'total_distance_km' => (float) $booking->total_distance_km,
                'estimated_duration_min' => $booking->estimated_duration_min,
                'vehicle_category' => $booking->vehicleCategory,
                'stops' => $booking->stops,
                'driver' => $booking->driver ? [
                    'name' => $booking->driver->name,
                    'phone' => $booking->driver->phone,
                    'avatar_url' => $booking->driver->avatar_path ? Storage::disk('public')->url($booking->driver->avatar_path) : null,
                    'rating' => $booking->driver->driverProfile?->rating,
                    'current_lat' => $booking->driver->driverProfile?->current_lat ? (float) $booking->driver->driverProfile->current_lat : null,
                    'current_lng' => $booking->driver->driverProfile?->current_lng ? (float) $booking->driver->driverProfile->current_lng : null,
                    'last_location_at' => $booking->driver->driverProfile?->last_location_at,
                    'vehicle' => $booking->driver->driverProfile?->primaryVehicle,
                ] : null,
                'status_histories' => $booking->statusHistories,
            ],
        ]);
    }

    private function serializeBooking(Booking $booking): array
    {
        $data = $booking->toArray();
        if ($booking->relationLoaded('items')) {
            $data['items'] = $booking->items->map(function (BookingItem $item) {
                $arr = $item->toArray();
                $arr['photo_url'] = $item->photo_path ? Storage::disk('public')->url($item->photo_path) : null;

                return $arr;
            })->all();
        }
        if ($booking->relationLoaded('pickupProof') && $booking->pickupProof) {
            $data['pickup_proof']['photo_url'] = Storage::disk('public')->url($booking->pickupProof->photo_path);
        }
        if ($booking->relationLoaded('deliveryProof') && $booking->deliveryProof) {
            $data['delivery_proof']['photo_url'] = Storage::disk('public')->url($booking->deliveryProof->photo_path);
            $data['delivery_proof']['signature_url'] = $booking->deliveryProof->signature_path
                ? Storage::disk('public')->url($booking->deliveryProof->signature_path)
                : null;
        }
        if ($booking->driver) {
            $data['driver']['avatar_url'] = $booking->driver->avatar_path
                ? Storage::disk('public')->url($booking->driver->avatar_path)
                : null;
        }

        return $data;
    }
}
