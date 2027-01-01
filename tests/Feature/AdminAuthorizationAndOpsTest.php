<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\DriverProfile;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleCategory;
use Database\Seeders\PricingRuleSeeder;
use Database\Seeders\SystemSettingSeeder;
use Database\Seeders\VehicleCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminAuthorizationAndOpsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleCategorySeeder::class, PricingRuleSeeder::class, SystemSettingSeeder::class]);
    }

    public function test_non_admin_cannot_access_admin_endpoints(): void
    {
        $customer = User::factory()->create(['role' => 'customer']);
        $driver = User::factory()->create(['role' => 'driver']);

        $this->actingAs($customer, 'sanctum')->getJson('/api/admin/overview')->assertForbidden();
        $this->actingAs($driver, 'sanctum')->getJson('/api/admin/overview')->assertForbidden();
    }

    public function test_admin_can_verify_driver_configure_pricing_and_manually_assign_booking(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $customer = User::factory()->create(['role' => 'customer']);
        $category = VehicleCategory::query()->where('slug', 'sedan')->firstOrFail();

        $driverUser = User::factory()->create(['role' => 'driver']);
        $profile = DriverProfile::query()->create([
            'user_id' => $driverUser->id,
            'verification_status' => 'pending',
        ]);
        Vehicle::query()->create([
            'driver_profile_id' => $profile->id,
            'vehicle_category_id' => $category->id,
            'make' => 'Toyota',
            'model' => 'Vios',
            'plate_number' => 'KG-ADM-1',
            'is_primary' => true,
            'status' => 'pending',
        ]);

        // Approve driver
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/drivers/{$profile->id}/verify", ['action' => 'approve'])
            ->assertOk();

        $this->assertEquals('approved', $profile->fresh()->verification_status);

        // Update vehicle pricing
        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/admin/vehicles/{$category->id}", ['base_fare' => 175])
            ->assertOk()
            ->assertJsonPath('vehicle.base_fare', '175.00');

        // Manually assign booking
        $booking = Booking::query()->create([
            'tracking_number' => 'KG-ADM-BK1',
            'share_token' => 'share-adm-1',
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
            'total_amount' => 175,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/bookings/{$booking->id}/assign-driver", [
                'driver_profile_id' => $profile->id,
            ])
            ->assertOk()
            ->assertJsonPath('booking.driver_id', $driverUser->id)
            ->assertJsonPath('booking.status', BookingStatus::ACCEPTED->value);
    }
}
