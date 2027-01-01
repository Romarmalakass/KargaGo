<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\DriverPayout;
use App\Models\DriverProfile;
use App\Models\DriverWallet;
use App\Models\Payment;
use App\Models\User;
use App\Models\VehicleCategory;
use Database\Seeders\SystemSettingSeeder;
use Database\Seeders\VehicleCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PaymentAndFinancialTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleCategorySeeder::class, SystemSettingSeeder::class]);
    }

    public function test_payment_verification_payout_rejection_refund_and_payment_refund(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $customer = User::factory()->create(['role' => 'customer']);
        $stranger = User::factory()->create(['role' => 'customer']);
        $driver = User::factory()->create(['role' => 'driver']);
        $profile = DriverProfile::query()->create(['user_id' => $driver->id, 'verification_status' => 'approved']);
        $wallet = DriverWallet::query()->create([
            'driver_profile_id' => $profile->id,
            'balance' => 300,
            'pending_balance' => 500,
        ]);
        $category = VehicleCategory::query()->firstOrFail();

        $booking = Booking::query()->create([
            'tracking_number' => 'KG-FIN-1',
            'share_token' => 'share-fin-1',
            'customer_id' => $customer->id,
            'driver_id' => $driver->id,
            'vehicle_category_id' => $category->id,
            'status' => 'ACCEPTED',
            'pickup_address' => 'A',
            'pickup_lat' => 14.55,
            'pickup_lng' => 121.02,
            'pickup_contact_name' => 'A',
            'pickup_contact_phone' => '0917',
            'dropoff_address' => 'B',
            'dropoff_lat' => 14.56,
            'dropoff_lng' => 121.03,
            'dropoff_contact_name' => 'B',
            'dropoff_contact_phone' => '0918',
            'payment_method' => 'gcash',
            'payment_status' => 'authorized',
            'total_amount' => 250,
        ]);

        $payment = Payment::query()->create([
            'booking_id' => $booking->id,
            'user_id' => $customer->id,
            'reference' => 'PAY-FIN-1',
            'method' => 'gcash',
            'amount' => 250,
            'status' => 'authorized',
        ]);

        // Stranger cannot verify customer payment
        $this->actingAs($stranger, 'sanctum')
            ->postJson("/api/customer/bookings/{$booking->id}/verify-payment", ['provider_reference' => 'GCASH-999'])
            ->assertForbidden();

        // Customer verifies payment
        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/customer/bookings/{$booking->id}/verify-payment", ['provider_reference' => 'GCASH-999'])
            ->assertOk()
            ->assertJsonPath('payment.status', 'paid');

        // Admin rejects payout -> funds return from pending_balance to wallet.balance
        $payout = DriverPayout::query()->create([
            'driver_profile_id' => $profile->id,
            'driver_wallet_id' => $wallet->id,
            'reference' => 'PO-TEST-1',
            'amount' => 500,
            'method' => 'gcash',
            'account_name' => 'Driver',
            'account_number' => '0917',
            'status' => 'pending',
        ]);

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/finance/payouts/{$payout->id}/process", [
                'action' => 'reject',
                'notes' => 'Wrong GCash number',
            ])
            ->assertOk()
            ->assertJsonPath('payout.status', 'rejected');

        $this->assertEquals(800.0, (float) $wallet->fresh()->balance);
        $this->assertEquals(0.0, (float) $wallet->fresh()->pending_balance);

        // Admin refunds payment
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/finance/payments/{$payment->id}/refund", ['reason' => 'Service recovery'])
            ->assertOk()
            ->assertJsonPath('payment.status', 'refunded');
    }
}
