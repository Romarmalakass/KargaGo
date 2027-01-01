<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\DriverProfile;
use App\Models\DriverWallet;
use App\Models\FareBreakdown;
use App\Models\User;
use App\Models\VehicleCategory;
use Database\Seeders\SystemSettingSeeder;
use Database\Seeders\VehicleCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DeliveryWorkflowAndPodTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleCategorySeeder::class, SystemSettingSeeder::class]);
    }

    public function test_driver_cannot_skip_states_or_complete_without_pod_and_otp(): void
    {
        Storage::fake('public');

        $customer = User::factory()->create(['role' => 'customer']);
        $driver = User::factory()->create(['role' => 'driver']);
        $profile = DriverProfile::query()->create([
            'user_id' => $driver->id,
            'verification_status' => 'approved',
            'is_online' => true,
            'is_available' => false,
        ]);
        $wallet = DriverWallet::query()->create([
            'driver_profile_id' => $profile->id,
            'balance' => 500,
        ]);
        $category = VehicleCategory::query()->firstOrFail();

        $booking = Booking::query()->create([
            'tracking_number' => 'KG-POD-1',
            'share_token' => 'share-pod-1',
            'customer_id' => $customer->id,
            'driver_id' => $driver->id,
            'vehicle_category_id' => $category->id,
            'status' => BookingStatus::ACCEPTED->value,
            'pickup_address' => 'Makati',
            'pickup_lat' => 14.55,
            'pickup_lng' => 121.02,
            'pickup_contact_name' => 'Sender',
            'pickup_contact_phone' => '0917',
            'dropoff_address' => 'BGC',
            'dropoff_lat' => 14.55,
            'dropoff_lng' => 121.05,
            'dropoff_contact_name' => 'Receiver',
            'dropoff_contact_phone' => '0918',
            'payment_method' => 'gcash',
            'total_amount' => 200,
            'delivery_otp' => '4321',
            'requires_signature' => true,
        ]);

        FareBreakdown::query()->create([
            'booking_id' => $booking->id,
            'base_fare' => 55,
            'distance_fee' => 145,
            'subtotal' => 200,
            'total_amount' => 200,
            'platform_commission_rate' => 20,
            'platform_commission_amount' => 40,
            'driver_earnings_amount' => 160,
        ]);

        // Cannot skip from ACCEPTED straight to IN_TRANSIT
        $this->actingAs($driver, 'sanctum')
            ->postJson("/api/driver/bookings/{$booking->id}/status", ['status' => BookingStatus::IN_TRANSIT->value])
            ->assertStatus(422);

        // Step cleanly to ARRIVED_AT_PICKUP
        $this->actingAs($driver, 'sanctum')
            ->postJson("/api/driver/bookings/{$booking->id}/status", ['status' => BookingStatus::ARRIVING_AT_PICKUP->value])
            ->assertOk();
        $this->actingAs($driver, 'sanctum')
            ->postJson("/api/driver/bookings/{$booking->id}/status", ['status' => BookingStatus::ARRIVED_AT_PICKUP->value])
            ->assertOk();

        // Cannot jump to PACKAGE_PICKED_UP without pickup proof
        $this->actingAs($driver, 'sanctum')
            ->postJson("/api/driver/bookings/{$booking->id}/status", ['status' => BookingStatus::PACKAGE_PICKED_UP->value])
            ->assertStatus(422);

        // Submit pickup proof
        $this->actingAs($driver, 'sanctum')
            ->post("/api/driver/bookings/{$booking->id}/pickup-proof", [
                'sender_confirmed' => '1',
                'package_confirmed' => '1',
                'sender_name' => 'Marco',
                'photo' => UploadedFile::fake()->image('pickup.jpg'),
            ])
            ->assertOk()
            ->assertJsonPath('booking.status', BookingStatus::PACKAGE_PICKED_UP->value);

        // Advance to ARRIVED_AT_DROPOFF
        $this->actingAs($driver, 'sanctum')
            ->postJson("/api/driver/bookings/{$booking->id}/status", ['status' => BookingStatus::IN_TRANSIT->value])
            ->assertOk();
        $this->actingAs($driver, 'sanctum')
            ->postJson("/api/driver/bookings/{$booking->id}/status", ['status' => BookingStatus::ARRIVED_AT_DROPOFF->value])
            ->assertOk();

        // Wrong OTP fails
        $this->actingAs($driver, 'sanctum')
            ->post("/api/driver/bookings/{$booking->id}/delivery-proof", [
                'receiver_name' => 'Anna',
                'delivery_otp' => '9999',
                'photo' => UploadedFile::fake()->image('drop.jpg'),
                'signature_data' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            ])
            ->assertStatus(422);

        // Correct OTP + Photo + Signature completes delivery and credits wallet!
        $this->actingAs($driver, 'sanctum')
            ->post("/api/driver/bookings/{$booking->id}/delivery-proof", [
                'receiver_name' => 'Anna',
                'delivery_otp' => '4321',
                'photo' => UploadedFile::fake()->image('drop.jpg'),
                'signature_data' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            ])
            ->assertOk()
            ->assertJsonPath('booking.status', BookingStatus::COMPLETED->value);

        $this->assertEquals(660.0, (float) $wallet->fresh()->balance);
        $this->assertEquals(1, $profile->fresh()->total_deliveries);
        $this->assertTrue((bool) $profile->fresh()->is_available);
    }
}
