<?php

namespace App\Http\Controllers\Api;

use App\Enums\BookingStatus;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\DriverLocation;
use App\Models\DriverPayout;
use App\Models\DriverWallet;
use App\Models\Notification;
use App\Models\SystemSetting;
use App\Models\WalletTransaction;
use App\Services\AuditLogService;
use App\Services\MediaStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class DriverDashboardController extends Controller
{
    public function dashboard(Request $request): JsonResponse
    {
        $user = $request->user();
        $profile = $user->driverProfile()->with(['primaryVehicle.category', 'wallet', 'documents'])->firstOrFail();

        $todayStart = now()->startOfDay();

        $todayEarnings = WalletTransaction::query()
            ->whereHas('wallet', fn ($q) => $q->where('driver_profile_id', $profile->id))
            ->where('type', 'earning')
            ->where('created_at', '>=', $todayStart)
            ->sum('amount');

        $completedDeliveries = Booking::query()
            ->where('driver_id', $user->id)
            ->whereIn('status', [BookingStatus::DELIVERED->value, BookingStatus::COMPLETED->value])
            ->count();

        $activeDeliveries = Booking::query()
            ->where('driver_id', $user->id)
            ->whereIn('status', [
                BookingStatus::ACCEPTED->value,
                BookingStatus::ARRIVING_AT_PICKUP->value,
                BookingStatus::ARRIVED_AT_PICKUP->value,
                BookingStatus::PACKAGE_PICKED_UP->value,
                BookingStatus::IN_TRANSIT->value,
                BookingStatus::ARRIVED_AT_DROPOFF->value,
            ])
            ->with(['vehicleCategory', 'customer:id,name,phone', 'stops', 'items', 'fareBreakdown'])
            ->latest()
            ->get();

        $notifications = Notification::query()
            ->where('user_id', $user->id)
            ->latest()
            ->limit(15)
            ->get();

        return response()->json([
            'profile' => $profile,
            'stats' => [
                'today_earnings' => round((float) $todayEarnings, 2),
                'completed_deliveries' => $completedDeliveries,
                'pending_deliveries' => $activeDeliveries->count(),
                'rating' => (float) $profile->rating,
                'acceptance_rate' => (float) $profile->acceptance_rate,
                'completion_rate' => (float) $profile->completion_rate,
                'wallet_balance' => (float) ($profile->wallet?->balance ?? 0),
                'cash_on_hand' => (float) ($profile->wallet?->cash_on_hand ?? 0),
            ],
            'active_deliveries' => $activeDeliveries,
            'notifications' => $notifications,
        ]);
    }

    public function toggleAvailability(Request $request): JsonResponse
    {
        $profile = $request->user()->driverProfile;
        if (! $profile) {
            return response()->json(['message' => 'Driver profile not found.'], 404);
        }

        if ($profile->verification_status !== 'approved') {
            return response()->json([
                'message' => 'Your driver account must be verified by an admin before going online.',
            ], 403);
        }

        $validated = $request->validate([
            'is_online' => ['required', 'boolean'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
        ]);

        $isOnline = (bool) $validated['is_online'];
        $hasActiveBooking = Booking::query()
            ->where('driver_id', $request->user()->id)
            ->whereIn('status', [
                BookingStatus::ACCEPTED->value,
                BookingStatus::ARRIVING_AT_PICKUP->value,
                BookingStatus::ARRIVED_AT_PICKUP->value,
                BookingStatus::PACKAGE_PICKED_UP->value,
                BookingStatus::IN_TRANSIT->value,
                BookingStatus::ARRIVED_AT_DROPOFF->value,
            ])
            ->exists();

        $profile->update([
            'is_online' => $isOnline,
            'is_available' => $isOnline && ! $hasActiveBooking,
            'current_lat' => $validated['latitude'] ?? $profile->current_lat ?? 14.5566,
            'current_lng' => $validated['longitude'] ?? $profile->current_lng ?? 121.0235,
            'last_location_at' => now(),
            'last_online_at' => $isOnline ? now() : $profile->last_online_at,
            'last_offline_at' => ! $isOnline ? now() : $profile->last_offline_at,
        ]);

        return response()->json([
            'message' => $isOnline ? 'You are now ONLINE and ready for orders.' : 'You are now OFFLINE.',
            'profile' => $profile->fresh(['primaryVehicle.category', 'wallet']),
        ]);
    }

    public function updateLocation(Request $request): JsonResponse
    {
        $profile = $request->user()->driverProfile;
        if (! $profile) {
            return response()->json(['message' => 'Driver profile not found.'], 404);
        }

        $validated = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'heading' => ['nullable', 'numeric', 'between:0,360'],
            'speed_kph' => ['nullable', 'numeric', 'min:0', 'max:250'],
            'accuracy_m' => ['nullable', 'numeric', 'min:0', 'max:5000'],
            'booking_id' => ['nullable', 'exists:bookings,id'],
        ]);

        $throttleSeconds = (int) SystemSetting::getValue('gps_throttle_seconds', 5);
        $cacheKey = "driver_gps_throttle:{$profile->id}";

        if ($throttleSeconds > 0 && Cache::has($cacheKey) && ! app()->environment('testing')) {
            return response()->json([
                'throttled' => true,
                'message' => 'Location update throttled.',
            ]);
        }

        if ($throttleSeconds > 0 && ! app()->environment('testing')) {
            Cache::put($cacheKey, true, now()->addSeconds($throttleSeconds));
        }

        $profile->update([
            'current_lat' => $validated['latitude'],
            'current_lng' => $validated['longitude'],
            'last_location_at' => now(),
        ]);

        $activeBooking = null;
        if (! empty($validated['booking_id'])) {
            $activeBooking = Booking::query()
                ->where('id', $validated['booking_id'])
                ->where('driver_id', $request->user()->id)
                ->first();
        } else {
            $activeBooking = Booking::query()
                ->where('driver_id', $request->user()->id)
                ->whereIn('status', BookingStatus::activeStatuses())
                ->latest()
                ->first();
        }

        $location = DriverLocation::query()->create([
            'driver_profile_id' => $profile->id,
            'booking_id' => $activeBooking?->id,
            'latitude' => $validated['latitude'],
            'longitude' => $validated['longitude'],
            'heading' => $validated['heading'] ?? null,
            'speed_kph' => $validated['speed_kph'] ?? null,
            'accuracy_m' => $validated['accuracy_m'] ?? null,
            'recorded_at' => now(),
        ]);

        if ($activeBooking && class_exists(\App\Events\DriverLocationUpdated::class)) {
            broadcast(new \App\Events\DriverLocationUpdated($activeBooking, $location));
        }

        return response()->json([
            'throttled' => false,
            'location' => $location,
        ]);
    }

    public function earnings(Request $request): JsonResponse
    {
        $profile = $request->user()->driverProfile()->with('wallet')->firstOrFail();
        $wallet = $profile->wallet ?? DriverWallet::query()->create(['driver_profile_id' => $profile->id]);

        $today = WalletTransaction::query()
            ->where('driver_wallet_id', $wallet->id)
            ->where('type', 'earning')
            ->where('created_at', '>=', now()->startOfDay())
            ->sum('amount');

        $week = WalletTransaction::query()
            ->where('driver_wallet_id', $wallet->id)
            ->where('type', 'earning')
            ->where('created_at', '>=', now()->startOfWeek())
            ->sum('amount');

        $month = WalletTransaction::query()
            ->where('driver_wallet_id', $wallet->id)
            ->where('type', 'earning')
            ->where('created_at', '>=', now()->startOfMonth())
            ->sum('amount');

        $transactions = WalletTransaction::query()
            ->where('driver_wallet_id', $wallet->id)
            ->with('booking:id,tracking_number,pickup_address,dropoff_address,payment_method')
            ->latest()
            ->limit(40)
            ->get();

        $payouts = DriverPayout::query()
            ->where('driver_profile_id', $profile->id)
            ->latest()
            ->limit(20)
            ->get();

        return response()->json([
            'wallet' => $wallet,
            'summary' => [
                'daily' => round((float) $today, 2),
                'weekly' => round((float) $week, 2),
                'monthly' => round((float) $month, 2),
            ],
            'transactions' => $transactions,
            'payouts' => $payouts,
        ]);
    }

    public function requestPayout(Request $request): JsonResponse
    {
        $profile = $request->user()->driverProfile;
        if (! $profile) {
            return response()->json(['message' => 'Driver profile not found.'], 404);
        }

        $minAmount = (float) SystemSetting::getValue('min_payout_amount', 200);

        $validated = $request->validate([
            'amount' => ['required', 'numeric', "min:{$minAmount}"],
            'method' => ['required', Rule::in(['gcash', 'maya', 'bank_transfer'])],
            'account_name' => ['required', 'string', 'max:120'],
            'account_number' => ['required', 'string', 'max:64'],
        ]);

        $payout = DB::transaction(function () use ($profile, $validated) {
            $wallet = DriverWallet::query()
                ->where('driver_profile_id', $profile->id)
                ->lockForUpdate()
                ->firstOrFail();

            $amount = round((float) $validated['amount'], 2);
            if ((float) $wallet->balance < $amount) {
                abort(422, 'Insufficient wallet balance for withdrawal.');
            }

            $newBalance = round((float) $wallet->balance - $amount, 2);
            $wallet->update([
                'balance' => $newBalance,
                'pending_balance' => round((float) $wallet->pending_balance + $amount, 2),
            ]);

            $ref = 'PO-'.now()->format('ymd').'-'.strtoupper(Str::random(6));

            $payout = DriverPayout::query()->create([
                'driver_profile_id' => $profile->id,
                'driver_wallet_id' => $wallet->id,
                'reference' => $ref,
                'amount' => $amount,
                'method' => $validated['method'],
                'account_name' => $validated['account_name'],
                'account_number' => $validated['account_number'],
                'status' => 'pending',
            ]);

            WalletTransaction::query()->create([
                'driver_wallet_id' => $wallet->id,
                'type' => 'payout',
                'direction' => 'debit',
                'amount' => $amount,
                'balance_after' => $newBalance,
                'description' => "Payout request ({$validated['method']})",
                'reference' => $ref,
            ]);

            return $payout;
        });

        AuditLogService::record('driver.payout_requested', $request->user(), $payout, null, [
            'amount' => $payout->amount,
        ]);

        return response()->json([
            'message' => 'Withdrawal request submitted.',
            'payout' => $payout,
        ], 201);
    }

    public function uploadVehiclePhoto(Request $request): JsonResponse
    {
        $profile = $request->user()->driverProfile()->with('primaryVehicle.category')->first();
        if (! $profile || ! $profile->primaryVehicle) {
            return response()->json(['message' => 'Primary vehicle not found.'], 404);
        }

        $request->validate([
            'photo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        MediaStorageService::deletePublic($profile->primaryVehicle->photo_path);

        $path = MediaStorageService::storePublic($request->file('photo'), "vehicles/{$profile->id}");
        $profile->primaryVehicle->update(['photo_path' => $path]);

        return response()->json([
            'message' => 'Vehicle photo updated.',
            'vehicle' => $profile->primaryVehicle->fresh(['category']),
        ]);
    }

    public function updateVehicle(Request $request): JsonResponse
    {
        $profile = $request->user()->driverProfile()->with('primaryVehicle.category')->firstOrFail();
        $vehicle = $profile->primaryVehicle;

        $validated = $request->validate([
            'vehicle_category_id' => ['nullable', 'exists:vehicle_categories,id'],
            'make' => ['nullable', 'string', 'max:64'],
            'model' => ['nullable', 'string', 'max:64'],
            'color' => ['nullable', 'string', 'max:32'],
            'plate_number' => [
                'required',
                'string',
                'max:32',
                Rule::unique('vehicles', 'plate_number')->ignore($vehicle?->id),
            ],
        ]);

        if ($vehicle) {
            $vehicle->update([
                'vehicle_category_id' => $validated['vehicle_category_id'] ?? $vehicle->vehicle_category_id,
                'make' => $validated['make'] ?? $vehicle->make,
                'model' => $validated['model'] ?? $vehicle->model,
                'color' => $validated['color'] ?? $vehicle->color,
                'plate_number' => strtoupper(trim($validated['plate_number'])),
            ]);
        } else {
            $vehicle = \App\Models\Vehicle::query()->create([
                'driver_profile_id' => $profile->id,
                'vehicle_category_id' => $validated['vehicle_category_id'] ?? 1,
                'make' => $validated['make'] ?? 'Motorcycle',
                'model' => $validated['model'] ?? 'Standard',
                'color' => $validated['color'] ?? null,
                'plate_number' => strtoupper(trim($validated['plate_number'])),
                'is_primary' => true,
                'status' => 'active',
            ]);
        }

        return response()->json([
            'message' => 'Vehicle details updated.',
            'vehicle' => $vehicle->fresh(['category']),
        ]);
    }
}
