<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\DriverProfile;
use App\Models\DriverWallet;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleCategory;
use Database\Seeders\SystemSettingSeeder;
use Database\Seeders\VehicleCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DriverMarketplaceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleCategorySeeder::class, SystemSettingSeeder::class]);
    }

    private function makeDriver(string $verificationStatus = 'approved', bool $online = true, string $plate = 'KG-100'): array
    {
        $category = VehicleCategory::query()->where('slug', 'motorcycle')->firstOrFail();
        $user = User::factory()->create(['role' => 'driver']);
        $profile = DriverProfile::query()->create([
            'user_id' => $user->id,
            'verification_status' => $verificationStatus,
            'is_online' => $online,
            'is_available' => $online,
            'current_lat' => 14.5566,
            'current_lng' => 121.0235,
        ]);
        Vehicle::query()->create([
            'driver_profile_id' => $profile->id,
            'vehicle_category_id' => $category->id,
            'make' => 'Honda',
            'model' => 'Click',
            'plate_number' => $plate,
            'is_primary' => true,
            'status' => 'active',
        ]);
        $wallet = DriverWallet::query()->create([
            'driver_profile_id' => $profile->id,
            'balance' => 1000,
        ]);

        return [$user, $profile, $wallet, $category];
    }

    public function test_unverified_driver_cannot_go_online_or_accept_orders(): void
    {
        [$driver, , , $category] = $this->makeDriver('pending', false, 'KG-PEND');
        $customer = User::factory()->create(['role' => 'customer']);

        $booking = Booking::query()->create([
            'tracking_number' => 'KG-MKT-1',
            'share_token' => 'share-mkt-1',
            'customer_id' => $customer->id,
            'vehicle_category_id' => $category->id,
            'status' => BookingStatus::AVAILABLE->value,
            'pickup_address' => 'Makati',
            'pickup_lat' => 14.55,
            'pickup_lng' => 121.02,
            'pickup_contact_name' => 'A',
            'pickup_contact_phone' => '0917',
            'dropoff_address' => 'BGC',
            'dropoff_lat' => 14.55,
            'dropoff_lng' => 121.05,
            'dropoff_contact_name' => 'B',
            'dropoff_contact_phone' => '0918',
            'total_amount' => 100,
        ]);

        $this->actingAs($driver, 'sanctum')
            ->postJson('/api/driver/availability', ['is_online' => true])
            ->assertForbidden();

        $this->actingAs($driver, 'sanctum')
            ->postJson("/api/driver/bookings/{$booking->id}/accept")
            ->assertForbidden();
    }

    public function test_only_one_driver_can_accept_the_same_booking_and_payout_updates_wallet(): void
    {
        [$driverA, , $walletA, $category] = $this->makeDriver('approved', true, 'KG-DRV-A');
        [$driverB] = $this->makeDriver('approved', true, 'KG-DRV-B');
        $customer = User::factory()->create(['role' => 'customer']);

        $booking = Booking::query()->create([
            'tracking_number' => 'KG-RACE-1',
            'share_token' => 'share-race-1',
            'customer_id' => $customer->id,
            'vehicle_category_id' => $category->id,
            'status' => BookingStatus::AVAILABLE->value,
            'pickup_address' => 'Makati',
            'pickup_lat' => 14.55,
            'pickup_lng' => 121.02,
            'pickup_contact_name' => 'A',
            'pickup_contact_phone' => '0917',
            'dropoff_address' => 'BGC',
            'dropoff_lat' => 14.55,
            'dropoff_lng' => 121.05,
            'dropoff_contact_name' => 'B',
            'dropoff_contact_phone' => '0918',
            'total_amount' => 120,
        ]);

        $this->actingAs($driverA, 'sanctum')
            ->postJson("/api/driver/bookings/{$booking->id}/accept")
            ->assertOk()
            ->assertJsonPath('booking.status', BookingStatus::ACCEPTED->value)
            ->assertJsonPath('booking.driver_id', $driverA->id);

        // Second driver gets 409 Conflict
        $this->actingAs($driverB, 'sanctum')
            ->postJson("/api/driver/bookings/{$booking->id}/accept")
            ->assertStatus(409);

        // Payout request deducts wallet balance atomically
        $this->actingAs($driverA, 'sanctum')
            ->postJson('/api/driver/payouts', [
                'amount' => 400,
                'method' => 'gcash',
                'account_name' => 'Driver A',
                'account_number' => '09171234567',
            ])
            ->assertCreated();

        $this->assertEquals(600.0, (float) $walletA->fresh()->balance);
    }

    public function test_driver_can_upload_profile_avatar_and_vehicle_photo(): void
    {
        Storage::fake('public');
        [$driver] = $this->makeDriver('approved', true, 'KG-PHOTO');

        $this->actingAs($driver, 'sanctum')
            ->post('/api/auth/profile', [
                'avatar' => UploadedFile::fake()->create('avatar.jpg', 64, 'image/jpeg'),
            ])
            ->assertOk()
            ->assertJsonStructure(['user' => ['avatar_url']]);

        $this->assertNotNull($driver->fresh()->avatar_path);

        $vehicleRes = $this->actingAs($driver, 'sanctum')
            ->post('/api/driver/vehicle-photo', [
                'photo' => UploadedFile::fake()->create('motorcycle.jpg', 120, 'image/jpeg'),
            ])
            ->assertOk()
            ->assertJsonStructure(['vehicle' => ['id', 'photo_url']]);

        $photoPath = $driver->fresh()->driverProfile->primaryVehicle->photo_path;
        $this->assertNotNull($photoPath);

        // Even if container filesystem is cleared, PostgreSQL/DB media_assets serves the image
        Storage::fake('public');
        $this->get('/api/media/'.$photoPath)->assertOk();
    }
}
