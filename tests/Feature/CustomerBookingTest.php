<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\DriverProfile;
use App\Models\User;
use App\Models\VehicleCategory;
use Database\Seeders\PricingRuleSeeder;
use Database\Seeders\PromotionSeeder;
use Database\Seeders\SystemSettingSeeder;
use Database\Seeders\VehicleCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CustomerBookingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([
            VehicleCategorySeeder::class,
            PricingRuleSeeder::class,
            SystemSettingSeeder::class,
            PromotionSeeder::class,
        ]);
    }

    public function test_customer_can_create_idempotent_multi_stop_booking_and_track_it(): void
    {
        Storage::fake('public');

        $customer = User::factory()->create(['role' => 'customer']);
        $customer->customerProfile()->create(['default_contact_name' => $customer->name]);
        $otherCustomer = User::factory()->create(['role' => 'customer']);
        $category = VehicleCategory::query()->where('slug', 'mpv')->firstOrFail();

        $payload = [
            'idempotency_key' => 'idem-booking-12345',
            'vehicle_category_id' => $category->id,
            'service_type' => 'priority',
            'schedule_type' => 'now',
            'pickup_address' => 'Ayala Triangle, Makati',
            'pickup_landmark' => 'Near Tower 1',
            'pickup_lat' => 14.5566,
            'pickup_lng' => 121.0235,
            'pickup_contact_name' => 'Marco Reyes',
            'pickup_contact_phone' => '+639171112233',
            'dropoff_address' => 'SM Megamall, Ortigas',
            'dropoff_lat' => 14.5847,
            'dropoff_lng' => 121.0567,
            'dropoff_contact_name' => 'Anna Cruz',
            'dropoff_contact_phone' => '+639179998877',
            'stops' => [
                [
                    'address' => 'Bonifacio High Street, BGC',
                    'latitude' => 14.5508,
                    'longitude' => 121.0510,
                    'contact_name' => 'Carla',
                    'contact_phone' => '+639178889900',
                ],
            ],
            'package_description' => 'Artisan Ceramic Boxes',
            'package_category' => 'Fragile Goods',
            'estimated_weight_kg' => 12,
            'is_fragile' => true,
            'payment_method' => 'cash',
            'coupon_code' => 'KARGAGO50',
            'package_photo' => UploadedFile::fake()->image('parcel.jpg'),
        ];

        $first = $this->actingAs($customer, 'sanctum')->post('/api/customer/bookings', $payload);
        $first->assertCreated()
            ->assertJsonPath('booking.status', BookingStatus::AVAILABLE->value)
            ->assertJsonPath('booking.coupon_code', 'KARGAGO50');

        $bookingId = $first->json('booking.id');
        $shareToken = $first->json('booking.share_token');

        // Idempotent retry returns the exact same booking without duplicating
        $second = $this->actingAs($customer, 'sanctum')->post('/api/customer/bookings', $payload);
        $second->assertOk()->assertJsonPath('booking.id', $bookingId);
        $this->assertEquals(1, Booking::query()->count());

        // Another customer cannot view or cancel this booking
        $this->actingAs($otherCustomer, 'sanctum')
            ->getJson("/api/customer/bookings/{$bookingId}")
            ->assertForbidden();

        // Public tracking link works without auth
        $this->getJson("/api/track/{$shareToken}")
            ->assertOk()
            ->assertJsonPath('tracking.tracking_number', $first->json('booking.tracking_number'));

        // Customer can cancel before pickup
        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/customer/bookings/{$bookingId}/cancel", ['reason' => 'Changed schedule'])
            ->assertOk()
            ->assertJsonPath('booking.status', BookingStatus::CANCELLED->value);
    }

    public function test_customer_cannot_cancel_after_pickup_and_can_rate_completed_delivery(): void
    {
        $customer = User::factory()->create(['role' => 'customer']);
        $driverUser = User::factory()->create(['role' => 'driver']);
        $driverProfile = DriverProfile::query()->create([
            'user_id' => $driverUser->id,
            'verification_status' => 'approved',
        ]);
        $category = VehicleCategory::query()->firstOrFail();

        $booking = Booking::query()->create([
            'tracking_number' => 'KG-TEST-1001',
            'share_token' => 'share-test-1001',
            'customer_id' => $customer->id,
            'driver_id' => $driverUser->id,
            'vehicle_category_id' => $category->id,
            'status' => BookingStatus::IN_TRANSIT->value,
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
            'total_amount' => 150,
        ]);

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/customer/bookings/{$booking->id}/cancel", ['reason' => 'Too late'])
            ->assertStatus(422);

        $booking->update(['status' => BookingStatus::COMPLETED->value]);

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/customer/bookings/{$booking->id}/rate", [
                'rating' => 5,
                'tags' => ['Fast', 'Polite'],
                'comment' => 'Great courier!',
            ])
            ->assertOk();

        $this->assertEquals(5.0, (float) $driverProfile->fresh()->rating);
    }

    public function test_customer_can_book_pooling_tip_upgrade_and_simulate_driver_movement(): void
    {
        $customer = User::factory()->create(['role' => 'customer']);
        $driverUser = User::factory()->create(['role' => 'driver']);
        $driverProfile = DriverProfile::query()->create([
            'user_id' => $driverUser->id,
            'verification_status' => 'approved',
            'current_lat' => 14.52,
            'current_lng' => 121.00,
        ]);
        $category = VehicleCategory::query()->firstOrFail();

        $res = $this->actingAs($customer, 'sanctum')->postJson('/api/customer/bookings', [
            'vehicle_category_id' => $category->id,
            'service_type' => 'pooling',
            'schedule_type' => 'now',
            'pickup_address' => 'Bulacan',
            'pickup_lat' => 14.5566,
            'pickup_lng' => 121.0235,
            'pickup_contact_name' => 'Sender',
            'pickup_contact_phone' => '+639171111111',
            'dropoff_address' => 'BGC',
            'dropoff_lat' => 14.5508,
            'dropoff_lng' => 121.0510,
            'dropoff_contact_name' => 'Receiver',
            'dropoff_contact_phone' => '+639172222222',
            'package_description' => 'Box',
            'estimated_weight_kg' => 2,
            'payment_method' => 'cash',
        ]);

        $res->assertCreated()->assertJsonPath('booking.service_type', 'pooling');
        $bookingId = $res->json('booking.id');
        $origTotal = (float) $res->json('booking.total_amount');

        // Tip +50
        $tipRes = $this->actingAs($customer, 'sanctum')
            ->postJson("/api/customer/bookings/{$bookingId}/tip", ['amount' => 50])
            ->assertOk();
        $this->assertEqualsWithDelta($origTotal + 50, (float) $tipRes->json('booking.total_amount'), 0.01);

        // Upgrade to Priority
        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/customer/bookings/{$bookingId}/upgrade-priority")
            ->assertOk()
            ->assertJsonPath('booking.service_type', 'priority');

        // Simulate movement when driver assigned
        Booking::query()->whereKey($bookingId)->update(['driver_id' => $driverUser->id, 'status' => 'ACCEPTED']);
        $sim = $this->actingAs($customer, 'sanctum')
            ->postJson("/api/customer/bookings/{$bookingId}/simulate-movement")
            ->assertOk();
        $this->assertGreaterThan(14.52, (float) $sim->json('latitude'));
        $this->assertGreaterThan(14.52, (float) $driverProfile->fresh()->current_lat);
    }
}
