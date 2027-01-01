<?php

namespace App\Http\Controllers\Api;

use App\Enums\BookingStatus;
use App\Http\Controllers\Controller;
use App\Models\DriverPayout;
use App\Models\DriverWallet;
use App\Models\FareBreakdown;
use App\Models\Notification;
use App\Models\Payment;
use App\Models\WalletTransaction;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AdminFinanceController extends Controller
{
    public function summary(): JsonResponse
    {
        $grossRevenue = FareBreakdown::query()
            ->whereHas('booking', fn ($q) => $q->where('status', BookingStatus::COMPLETED->value))
            ->sum('total_amount');

        $driverEarnings = FareBreakdown::query()
            ->whereHas('booking', fn ($q) => $q->where('status', BookingStatus::COMPLETED->value))
            ->sum('driver_earnings_amount');

        $platformCommission = FareBreakdown::query()
            ->whereHas('booking', fn ($q) => $q->where('status', BookingStatus::COMPLETED->value))
            ->sum('platform_commission_amount');

        $refundedAmount = Payment::query()->where('status', 'refunded')->sum('amount');

        $payments = Payment::query()
            ->with(['booking:id,tracking_number,status', 'user:id,name,email'])
            ->latest()
            ->limit(50)
            ->get();

        $payouts = DriverPayout::query()
            ->with(['driverProfile.user:id,name,phone'])
            ->latest()
            ->limit(50)
            ->get();

        return response()->json([
            'totals' => [
                'gross_revenue' => round((float) $grossRevenue, 2),
                'driver_earnings' => round((float) $driverEarnings, 2),
                'platform_commission' => round((float) $platformCommission, 2),
                'refunded_amount' => round((float) $refundedAmount, 2),
                'pending_payouts_amount' => round((float) $payouts->where('status', 'pending')->sum('amount'), 2),
            ],
            'payments' => $payments,
            'payouts' => $payouts,
        ]);
    }

    public function processPayout(Request $request, DriverPayout $payout): JsonResponse
    {
        if (! in_array($payout->status, ['pending', 'processing'], true)) {
            return response()->json(['message' => 'Payout already processed.'], 422);
        }

        $validated = $request->validate([
            'action' => ['required', Rule::in(['approve', 'reject'])],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $admin = $request->user();
        $action = $validated['action'];

        DB::transaction(function () use ($payout, $action, $validated, $admin) {
            $lockedPayout = DriverPayout::query()->whereKey($payout->id)->lockForUpdate()->firstOrFail();
            $wallet = DriverWallet::query()->whereKey($lockedPayout->driver_wallet_id)->lockForUpdate()->firstOrFail();

            $amount = (float) $lockedPayout->amount;
            $wallet->update([
                'pending_balance' => max(0, round((float) $wallet->pending_balance - $amount, 2)),
            ]);

            if ($action === 'approve') {
                $lockedPayout->update([
                    'status' => 'paid',
                    'processed_by' => $admin->id,
                    'processed_at' => now(),
                    'notes' => $validated['notes'] ?? 'Payout disbursed.',
                ]);
            } else {
                $newBalance = round((float) $wallet->balance + $amount, 2);
                $wallet->update(['balance' => $newBalance]);

                $lockedPayout->update([
                    'status' => 'rejected',
                    'processed_by' => $admin->id,
                    'processed_at' => now(),
                    'notes' => $validated['notes'] ?? 'Payout rejected and returned to wallet.',
                ]);

                WalletTransaction::query()->create([
                    'driver_wallet_id' => $wallet->id,
                    'type' => 'refund',
                    'direction' => 'credit',
                    'amount' => $amount,
                    'balance_after' => $newBalance,
                    'description' => "Payout rejected refund ({$lockedPayout->reference})",
                    'reference' => 'RFD-'.strtoupper(Str::random(8)),
                ]);
            }

            Notification::query()->create([
                'user_id' => $lockedPayout->driverProfile->user_id,
                'type' => 'payout_status',
                'title' => "Payout {$lockedPayout->reference} ".($action === 'approve' ? 'Paid' : 'Rejected'),
                'body' => $action === 'approve'
                    ? "PHP {$amount} has been sent to your {$lockedPayout->method} account."
                    : ($validated['notes'] ?? "PHP {$amount} returned to your wallet balance."),
            ]);
        });

        AuditLogService::record("admin.payout_{$action}", $admin, $payout, null, $validated);

        return response()->json([
            'message' => "Payout {$action}d.",
            'payout' => $payout->fresh(['driverProfile.user:id,name,phone']),
        ]);
    }

    public function refundPayment(Request $request, Payment $payment): JsonResponse
    {
        if ($payment->status === 'refunded') {
            return response()->json(['message' => 'Payment already refunded.'], 422);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        DB::transaction(function () use ($payment, $validated) {
            $payment->update([
                'status' => 'refunded',
                'refunded_at' => now(),
                'provider_payload' => array_merge($payment->provider_payload ?? [], ['refund_reason' => $validated['reason']]),
            ]);

            $payment->booking()->update(['payment_status' => 'refunded']);

            Notification::query()->create([
                'user_id' => $payment->user_id,
                'type' => 'payment_refunded',
                'title' => "Refund Processed ({$payment->reference})",
                'body' => "PHP {$payment->amount} refund processed: {$validated['reason']}",
            ]);
        });

        AuditLogService::record('admin.payment_refunded', $request->user(), $payment, null, $validated);

        return response()->json([
            'message' => 'Payment refunded.',
            'payment' => $payment->fresh(),
        ]);
    }
}
