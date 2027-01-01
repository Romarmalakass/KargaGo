<?php

namespace App\Http\Controllers\Api;

use App\Enums\BookingStatus;
use App\Events\BookingStatusUpdated;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\BookingStatusHistory;
use App\Models\DeliveryProof;
use App\Models\Notification;
use App\Models\PickupProof;
use App\Models\SystemSetting;
use App\Services\AuditLogService;
use App\Services\WalletSettlementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class DriverDeliveryWorkflowController extends Controller
{
    public function __construct(
        private readonly WalletSettlementService $walletSettlement
    ) {}

    public function updateStatus(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('updateDriverStatus', $booking);

        $validated = $request->validate([
            'status' => ['required', 'string'],
            'notes' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
        ]);

        $target = $validated['status'];
        $allowed = BookingStatus::driverTransitions()[$booking->status] ?? [];

        if (! in_array($target, $allowed, true)) {
            return response()->json([
                'message' => "Invalid status transition from {$booking->status} to {$target}.",
            ], 422);
        }

        if ($target === BookingStatus::PACKAGE_PICKED_UP->value && ! $booking->pickupProof()->exists()) {
            return response()->json([
                'message' => 'Pickup confirmation and photo proof are required before marking package picked up.',
            ], 422);
        }

        if (in_array($target, [BookingStatus::DELIVERED->value, BookingStatus::COMPLETED->value], true) && ! $booking->deliveryProof()->exists()) {
            return response()->json([
                'message' => 'Delivery proof (OTP, photo, receiver confirmation) is required before completing delivery.',
            ], 422);
        }

        $user = $request->user();

        DB::transaction(function () use ($booking, $target, $validated, $user) {
            $from = $booking->status;
            $updates = ['status' => $target];

            if (in_array($target, [BookingStatus::CANCELLED->value, BookingStatus::FAILED_DELIVERY->value], true)) {
                if ($target === BookingStatus::CANCELLED->value) {
                    $updates['cancelled_at'] = now();
                    $updates['cancelled_by'] = $user->id;
                    $updates['cancellation_reason'] = $validated['notes'] ?? 'Cancelled by driver';
                }
                $user->driverProfile?->update(['is_available' => true]);
                $booking->assignment()->where('status', 'active')->update(['status' => 'cancelled']);
            }

            $booking->update($updates);

            BookingStatusHistory::query()->create([
                'booking_id' => $booking->id,
                'from_status' => $from,
                'to_status' => $target,
                'changed_by' => $user->id,
                'actor_role' => $user->role,
                'notes' => $validated['notes'] ?? null,
                'latitude' => $validated['latitude'] ?? null,
                'longitude' => $validated['longitude'] ?? null,
            ]);

            Notification::query()->create([
                'user_id' => $booking->customer_id,
                'type' => 'status_update',
                'title' => "Order {$booking->tracking_number}: ".str_replace('_', ' ', $target),
                'body' => $validated['notes'] ?? "Your delivery status is now {$target}.",
                'data' => ['booking_id' => $booking->id, 'status' => $target],
            ]);
        });

        $fresh = $booking->fresh([
            'vehicleCategory', 'customer:id,name,phone', 'stops', 'items', 'fareBreakdown', 'statusHistories', 'pickupProof', 'deliveryProof',
        ]);

        broadcast(new BookingStatusUpdated($fresh));
        AuditLogService::record('booking.status_updated', $user, $fresh, null, ['status' => $target]);

        return response()->json([
            'message' => 'Status updated.',
            'booking' => $fresh,
        ]);
    }

    public function submitPickupProof(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('updateDriverStatus', $booking);

        if ($booking->status !== BookingStatus::ARRIVED_AT_PICKUP->value) {
            return response()->json([
                'message' => 'Driver must be at ARRIVED_AT_PICKUP before submitting pickup proof.',
            ], 422);
        }

        $requirePhoto = (bool) SystemSetting::getValue('require_pickup_photo', true);

        $validated = $request->validate([
            'sender_confirmed' => ['required', 'accepted'],
            'package_confirmed' => ['required', 'accepted'],
            'sender_name' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'photo' => [$requirePhoto ? 'required' : 'nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $driverProfile = $request->user()->driverProfile;
        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store("proofs/pickup/{$booking->id}", 'public')
            : 'proofs/pickup/verified-no-photo.png';

        DB::transaction(function () use ($booking, $driverProfile, $validated, $photoPath, $request) {
            PickupProof::query()->updateOrCreate(
                ['booking_id' => $booking->id],
                [
                    'driver_profile_id' => $driverProfile->id,
                    'sender_confirmed' => true,
                    'package_confirmed' => true,
                    'sender_name' => $validated['sender_name'] ?? $booking->pickup_contact_name,
                    'photo_path' => $photoPath,
                    'notes' => $validated['notes'] ?? null,
                    'latitude' => $validated['latitude'] ?? null,
                    'longitude' => $validated['longitude'] ?? null,
                    'captured_at' => now(),
                ]
            );

            $booking->stops()->where('type', 'pickup')->update([
                'status' => 'completed',
                'completed_at' => now(),
            ]);

            $booking->update([
                'status' => BookingStatus::PACKAGE_PICKED_UP->value,
                'picked_up_at' => now(),
            ]);

            BookingStatusHistory::query()->create([
                'booking_id' => $booking->id,
                'from_status' => BookingStatus::ARRIVED_AT_PICKUP->value,
                'to_status' => BookingStatus::PACKAGE_PICKED_UP->value,
                'changed_by' => $request->user()->id,
                'actor_role' => 'driver',
                'notes' => 'Pickup photo & sender confirmation recorded.',
            ]);

            Notification::query()->create([
                'user_id' => $booking->customer_id,
                'type' => 'package_picked_up',
                'title' => "Package Picked Up ({$booking->tracking_number})",
                'body' => 'Your driver has collected the package and is preparing for transit.',
                'data' => ['booking_id' => $booking->id],
            ]);
        });

        $fresh = $booking->fresh([
            'vehicleCategory', 'customer:id,name,phone', 'stops', 'items', 'fareBreakdown', 'statusHistories', 'pickupProof', 'deliveryProof',
        ]);
        broadcast(new BookingStatusUpdated($fresh));

        return response()->json([
            'message' => 'Pickup confirmed!',
            'booking' => $fresh,
        ]);
    }

    public function submitDeliveryProof(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('updateDriverStatus', $booking);

        if ($booking->status !== BookingStatus::ARRIVED_AT_DROPOFF->value) {
            return response()->json([
                'message' => 'Driver must be at ARRIVED_AT_DROPOFF before submitting proof of delivery.',
            ], 422);
        }

        $requireOtp = (bool) SystemSetting::getValue('require_delivery_otp', true);
        $requirePhoto = (bool) SystemSetting::getValue('require_delivery_photo', true);
        $requireSignature = (bool) $booking->requires_signature;

        $validated = $request->validate([
            'receiver_name' => ['required', 'string', 'max:120'],
            'delivery_otp' => [$requireOtp ? 'required' : 'nullable', 'string', 'max:12'],
            'notes' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'photo' => [$requirePhoto ? 'required' : 'nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'signature_file' => ['nullable', 'file', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
            'signature_data' => ['nullable', 'string'],
        ]);

        if ($requireOtp && $booking->delivery_otp && trim((string) $validated['delivery_otp']) !== (string) $booking->delivery_otp) {
            return response()->json(['message' => 'Invalid delivery OTP code.'], 422);
        }

        if ($requireSignature && ! $request->hasFile('signature_file') && empty($validated['signature_data'])) {
            return response()->json(['message' => 'Receiver signature is required for this booking.'], 422);
        }

        $driverProfile = $request->user()->driverProfile;
        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store("proofs/delivery/{$booking->id}", 'public')
            : 'proofs/delivery/verified-no-photo.png';

        $signaturePath = null;
        if ($request->hasFile('signature_file')) {
            $signaturePath = $request->file('signature_file')->store("proofs/signatures/{$booking->id}", 'public');
        } elseif (! empty($validated['signature_data']) && str_starts_with($validated['signature_data'], 'data:image/')) {
            $raw = preg_replace('/^data:image\/\w+;base64,/', '', $validated['signature_data']);
            $decoded = base64_decode((string) $raw, true);
            if ($decoded !== false) {
                $signaturePath = "proofs/signatures/{$booking->id}/sig-".Str::random(8).'.png';
                Storage::disk('public')->put($signaturePath, $decoded);
            }
        }

        DB::transaction(function () use ($booking, $driverProfile, $validated, $photoPath, $signaturePath, $requireOtp, $request) {
            DeliveryProof::query()->updateOrCreate(
                ['booking_id' => $booking->id],
                [
                    'driver_profile_id' => $driverProfile->id,
                    'receiver_name' => $validated['receiver_name'],
                    'otp_verified' => $requireOtp || ! empty($validated['delivery_otp']),
                    'photo_path' => $photoPath,
                    'signature_path' => $signaturePath,
                    'notes' => $validated['notes'] ?? null,
                    'latitude' => $validated['latitude'] ?? null,
                    'longitude' => $validated['longitude'] ?? null,
                    'captured_at' => now(),
                ]
            );

            $booking->stops()->where('type', 'dropoff')->update([
                'status' => 'completed',
                'completed_at' => now(),
            ]);

            $booking->update([
                'status' => BookingStatus::COMPLETED->value,
                'delivered_at' => now(),
                'completed_at' => now(),
            ]);

            $booking->assignment()->where('status', 'active')->update([
                'status' => 'completed',
                'completed_at' => now(),
            ]);

            $driverProfile->update([
                'is_available' => true,
                'total_deliveries' => $driverProfile->total_deliveries + 1,
            ]);

            BookingStatusHistory::query()->create([
                'booking_id' => $booking->id,
                'from_status' => BookingStatus::ARRIVED_AT_DROPOFF->value,
                'to_status' => BookingStatus::DELIVERED->value,
                'changed_by' => $request->user()->id,
                'actor_role' => 'driver',
                'notes' => "Delivered to {$validated['receiver_name']}.",
            ]);

            BookingStatusHistory::query()->create([
                'booking_id' => $booking->id,
                'from_status' => BookingStatus::DELIVERED->value,
                'to_status' => BookingStatus::COMPLETED->value,
                'changed_by' => $request->user()->id,
                'actor_role' => 'system',
                'notes' => 'Proof of delivery verified and order completed.',
            ]);

            Notification::query()->create([
                'user_id' => $booking->customer_id,
                'type' => 'delivery_completed',
                'title' => "Delivery Completed ({$booking->tracking_number})",
                'body' => "Received by {$validated['receiver_name']}. View your proof of delivery & rate your driver.",
                'data' => ['booking_id' => $booking->id],
            ]);
        });

        $this->walletSettlement->settleCompletedBooking($booking->fresh(['fareBreakdown']));

        $fresh = $booking->fresh([
            'vehicleCategory', 'customer:id,name,phone', 'stops', 'items', 'fareBreakdown', 'statusHistories', 'pickupProof', 'deliveryProof',
        ]);

        broadcast(new BookingStatusUpdated($fresh));
        AuditLogService::record('booking.completed', $request->user(), $fresh);

        return response()->json([
            'message' => 'Delivery completed and earnings credited!',
            'booking' => $fresh,
        ]);
    }
}
