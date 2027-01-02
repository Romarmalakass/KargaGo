<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\DriverOffer;
use App\Models\DriverProfile;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleCategory;
use App\Services\DispatchEngineService;
use Database\Seeders\SystemSettingSeeder;
use Database\Seeders\VehicleCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DispatchEngineTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleCategorySeeder::class, SystemSettingSeeder::class]);
    }

    private function createEligibleDriver(float $lat, float $lng, string $plate, float $rating = 4.9): DriverProfile
    {
        $category = VehicleCategory::query()->where('slug', 'motorcycle')->firstOrFail();
        $user = User::factory()->create(['role' => 'driver']);
        $profile = DriverProfile::query()->create([
            'user_id' => $user->id,
            'verification_status' => 'approved',
            'is_online' => true,
            'is_available' => true,
            'current_lat' => $lat,
            'current_lng' => $lng,
            'rating' => $rating,
            'acceptance_rate' => 98,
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

        return $profile;
    }

    public function test_nearest_dispatch_offers_closest_driver_and_cascades_on_reject_or_expiry(): void
    {
        $nearDriver = $this->createEligibleDriver(14.5570, 121.0240, 'KG-NEAR');
        $farDriver = $this->createEligibleDriver(14.5900, 121.0600, 'KG-FAR');
        $customer = User::factory()->create(['role' => 'customer']);
        $category = VehicleCategory::query()->where('slug', 'motorcycle')->firstOrFail();

        $booking = Booking::query()->create([
            'tracking_number' => 'KG-DISP-1',
            'share_token' => 'share-disp-1',
            'customer_id' => $customer->id,
            'vehicle_category_id' => $category->id,
            'status' => BookingStatus::AVAILABLE->value,
            'dispatch_strategy' => 'nearest',
            'pickup_address' => 'Ayala',
            'pickup_lat' => 14.5566,
            'pickup_lng' => 121.0235,
            'pickup_contact_name' => 'A',
            'pickup_contact_phone' => '0917',
            'dropoff_address' => 'BGC',
            'dropoff_lat' => 14.5508,
            'dropoff_lng' => 121.0510,
            'dropoff_contact_name' => 'B',
            'dropoff_contact_phone' => '0918',
            'total_amount' => 100,
        ]);

        $engine = app(DispatchEngineService::class);
        $offers = $engine->dispatch($booking);

        $this->assertCount(1, $offers);
        $this->assertEquals($nearDriver->id, $offers->first()->driver_profile_id);
        $this->assertEquals(BookingStatus::OFFER_RECEIVED->value, $booking->fresh()->status);

        // Simulate offer expiry -> cascades to farDriver
        $engine->handleOfferExpiry($offers->first());

        $this->assertEquals('expired', $offers->first()->fresh()->status);
        $secondOffer = DriverOffer::query()->where('booking_id', $booking->id)->where('status', 'pending')->firstOrFail();
        $this->assertEquals($farDriver->id, $secondOffer->driver_profile_id);
    }

    public function test_broadcast_strategy_offers_all_eligible_drivers_simultaneously(): void
    {
        $d1 = $this->createEligibleDriver(14.5570, 121.0240, 'KG-BC1');
        $d2 = $this->createEligibleDriver(14.5600, 121.0260, 'KG-BC2');
        $customer = User::factory()->create(['role' => 'customer']);
        $category = VehicleCategory::query()->where('slug', 'motorcycle')->firstOrFail();

        $booking = Booking::query()->create([
            'tracking_number' => 'KG-DISP-2',
            'share_token' => 'share-disp-2',
            'customer_id' => $customer->id,
            'vehicle_category_id' => $category->id,
            'status' => BookingStatus::AVAILABLE->value,
            'dispatch_strategy' => 'broadcast',
            'pickup_address' => 'Ayala',
            'pickup_lat' => 14.5566,
            'pickup_lng' => 121.0235,
            'pickup_contact_name' => 'A',
            'pickup_contact_phone' => '0917',
            'dropoff_address' => 'BGC',
            'dropoff_lat' => 14.5508,
            'dropoff_lng' => 121.0510,
            'dropoff_contact_name' => 'B',
            'dropoff_contact_phone' => '0918',
            'total_amount' => 100,
        ]);

        $offers = app(DispatchEngineService::class)->dispatch($booking);
        $this->assertCount(2, $offers);
        $this->assertEqualsCanonicalizing([$d1->id, $d2->id], $offers->pluck('driver_profile_id')->all());
    }

    public function test_marketplace_shows_available_orders_for_verified_driver_even_outside_radius(): void
    {
        $farDriver = $this->createEligibleDriver(15.0500, 120.7000, 'KG-DISTANT');
        $customer = User::factory()->create(['role' => 'customer']);
        $category = VehicleCategory::query()->where('slug', 'motorcycle')->firstOrFail();

        $booking = Booking::query()->create([
            'tracking_number' => 'KG-DISP-3',
            'share_token' => 'share-disp-3',
            'customer_id' => $customer->id,
            'vehicle_category_id' => $category->id,
            'status' => BookingStatus::AVAILABLE->value,
            'dispatch_strategy' => 'nearest',
            'pickup_address' => 'Ayala Makati',
            'pickup_lat' => 14.5566,
            'pickup_lng' => 121.0235,
            'pickup_contact_name' => 'A',
            'pickup_contact_phone' => '0917',
            'dropoff_address' => 'BGC',
            'dropoff_lat' => 14.5508,
            'dropoff_lng' => 121.0510,
            'dropoff_contact_name' => 'B',
            'dropoff_contact_phone' => '0918',
            'total_amount' => 100,
        ]);

        // Even >60km away, radius fallback dispatches a pending offer and marketplace shows it
        $offers = app(DispatchEngineService::class)->dispatch($booking);
        $this->assertCount(1, $offers);
        $this->assertEquals('pending', $offers->first()->fresh()->status);

        $this->actingAs($farDriver->user, 'sanctum')
            ->getJson('/api/driver/marketplace')
            ->assertOk()
            ->assertJsonCount(1, 'offers');
    }
}
