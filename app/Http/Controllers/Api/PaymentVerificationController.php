<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Payment;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class PaymentVerificationController extends Controller
{
    public function verify(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('view', $booking);

        if ((int) $booking->customer_id !== (int) $request->user()->id && ! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $validated = $request->validate([
            'provider_reference' => ['required', 'string', 'max:96'],
            'provider' => ['nullable', 'string', 'max:32'],
        ]);

        $payment = DB::transaction(function () use ($booking, $validated, $request) {
            /** @var Payment $payment */
            $payment = Payment::query()
                ->where('booking_id', $booking->id)
                ->lockForUpdate()
                ->latest()
                ->firstOrFail();

            if ($payment->status === 'paid') {
                return $payment;
            }

            if ($payment->status === 'refunded') {
                abort(422, 'Cannot verify a refunded payment.');
            }

            $payment->update([
                'status' => 'paid',
                'provider' => $validated['provider'] ?? $payment->provider ?? 'kargago_pay',
                'provider_payload' => [
                    'provider_reference' => $validated['provider_reference'],
                    'verified_by' => $request->user()->id,
                    'verified_at' => now()->toIso8601String(),
                ],
                'paid_at' => now(),
            ]);

            $booking->update(['payment_status' => 'paid']);

            return $payment->fresh();
        });

        AuditLogService::record('payment.verified', $request->user(), $payment, null, $validated);

        return response()->json([
            'message' => 'Payment verified successfully.',
            'payment' => $payment,
        ]);
    }
}
