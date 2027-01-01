<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\DriverProfile;
use App\Models\DriverWallet;
use App\Models\Payment;
use App\Models\SystemSetting;
use App\Models\WalletTransaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class WalletSettlementService
{
    public function settleCompletedBooking(Booking $booking): void
    {
        if (! $booking->driver_id) {
            return;
        }

        $driverProfile = DriverProfile::query()->where('user_id', $booking->driver_id)->first();
        if (! $driverProfile) {
            return;
        }

        DB::transaction(function () use ($booking, $driverProfile) {
            $wallet = DriverWallet::query()
                ->where('driver_profile_id', $driverProfile->id)
                ->lockForUpdate()
                ->first();

            if (! $wallet) {
                $wallet = DriverWallet::query()->create(['driver_profile_id' => $driverProfile->id]);
                $wallet = DriverWallet::query()->whereKey($wallet->id)->lockForUpdate()->firstOrFail();
            }

            // Idempotency: prevent double-crediting for the same booking
            $alreadySettled = WalletTransaction::query()
                ->where('driver_wallet_id', $wallet->id)
                ->where('booking_id', $booking->id)
                ->where('type', 'earning')
                ->exists();

            if ($alreadySettled) {
                return;
            }

            $breakdown = $booking->fareBreakdown;
            $commissionRate = $breakdown
                ? (float) $breakdown->platform_commission_rate
                : (float) SystemSetting::getValue('platform_commission_rate', 20);

            $gross = (float) $booking->total_amount;
            $commissionAmount = $breakdown
                ? (float) $breakdown->platform_commission_amount
                : round($gross * ($commissionRate / 100), 2);
            $driverEarnings = $breakdown
                ? (float) $breakdown->driver_earnings_amount
                : round($gross - $commissionAmount, 2);

            if ($booking->payment_method === 'cash') {
                // Driver collected full cash from customer: add cash_on_hand, deduct commission from wallet balance
                $newBalance = round((float) $wallet->balance - $commissionAmount, 2);
                $wallet->update([
                    'balance' => $newBalance,
                    'cash_on_hand' => round((float) $wallet->cash_on_hand + $gross, 2),
                    'lifetime_earnings' => round((float) $wallet->lifetime_earnings + $driverEarnings, 2),
                    'lifetime_commission' => round((float) $wallet->lifetime_commission + $commissionAmount, 2),
                ]);

                WalletTransaction::query()->create([
                    'driver_wallet_id' => $wallet->id,
                    'booking_id' => $booking->id,
                    'type' => 'earning',
                    'direction' => 'credit',
                    'amount' => $driverEarnings,
                    'balance_after' => $newBalance,
                    'description' => "Cash delivery earnings ({$booking->tracking_number})",
                    'reference' => 'ERN-'.strtoupper(Str::random(8)),
                    'metadata' => ['gross' => $gross, 'commission' => $commissionAmount, 'payment_method' => 'cash'],
                ]);

                WalletTransaction::query()->create([
                    'driver_wallet_id' => $wallet->id,
                    'booking_id' => $booking->id,
                    'type' => 'commission',
                    'direction' => 'debit',
                    'amount' => $commissionAmount,
                    'balance_after' => $newBalance,
                    'description' => "Platform commission ({$booking->tracking_number})",
                    'reference' => 'COM-'.strtoupper(Str::random(8)),
                ]);
            } else {
                // Digital payment: credit net driver earnings to wallet balance
                $newBalance = round((float) $wallet->balance + $driverEarnings, 2);
                $wallet->update([
                    'balance' => $newBalance,
                    'lifetime_earnings' => round((float) $wallet->lifetime_earnings + $driverEarnings, 2),
                    'lifetime_commission' => round((float) $wallet->lifetime_commission + $commissionAmount, 2),
                ]);

                WalletTransaction::query()->create([
                    'driver_wallet_id' => $wallet->id,
                    'booking_id' => $booking->id,
                    'type' => 'earning',
                    'direction' => 'credit',
                    'amount' => $driverEarnings,
                    'balance_after' => $newBalance,
                    'description' => "Delivery payout ({$booking->tracking_number})",
                    'reference' => 'ERN-'.strtoupper(Str::random(8)),
                    'metadata' => ['gross' => $gross, 'commission' => $commissionAmount, 'payment_method' => $booking->payment_method],
                ]);
            }

            Payment::query()
                ->where('booking_id', $booking->id)
                ->whereIn('status', ['pending', 'authorized'])
                ->update([
                    'status' => 'paid',
                    'paid_at' => now(),
                ]);

            $booking->update(['payment_status' => 'paid']);
        });
    }
}
