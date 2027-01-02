<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Events\BookingStatusUpdated;
use App\Events\ChatMessageSent;
use App\Events\DriverLocationUpdated;
use App\Models\Booking;
use App\Models\DriverProfile;
use App\Models\User;
use App\Models\VehicleCategory;
use Database\Seeders\SystemSettingSeeder;
use Database\Seeders\VehicleCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

class RealtimeAndChatTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleCategorySeeder::class, SystemSettingSeeder::class]);
    }

    public function test_gps_location_update_and_booking_chat_broadcast_events(): void
    {
        Event::fake([DriverLocationUpdated::class, ChatMessageSent::class, BookingStatusUpdated::class]);

        $customer = User::factory()->create(['role' => 'customer']);
        $stranger = User::factory()->create(['role' => 'customer']);
        $driver = User::factory()->create(['role' => 'driver']);
        $driverProfile = DriverProfile::query()->create([
            'user_id' => $driver->id,
            'verification_status' => 'approved',
            'is_online' => true,
        ]);
        $category = VehicleCategory::query()->firstOrFail();

        $booking = Booking::query()->create([
            'tracking_number' => 'KG-RT-1',
            'share_token' => 'share-rt-1',
            'customer_id' => $customer->id,
            'driver_id' => $driver->id,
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

        // Driver updates GPS
        $this->actingAs($driver, 'sanctum')
            ->postJson('/api/driver/location', [
                'latitude' => 14.555,
                'longitude' => 121.025,
                'speed_kph' => 32.5,
                'booking_id' => $booking->id,
            ])
            ->assertOk()
            ->assertJsonPath('throttled', false);

        Event::assertDispatched(DriverLocationUpdated::class);

        // Customer & Driver chat; stranger forbidden
        $this->actingAs($stranger, 'sanctum')
            ->postJson("/api/bookings/{$booking->id}/messages", ['body' => 'Intruder'])
            ->assertForbidden();

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/bookings/{$booking->id}/messages", ['body' => 'Please call gate guard.'])
            ->assertCreated();

        // Assigned driver can read and reply cleanly
        $this->actingAs($driver, 'sanctum')
            ->getJson("/api/bookings/{$booking->id}/messages")
            ->assertOk()
            ->assertJsonCount(1, 'messages');

        $this->actingAs($driver, 'sanctum')
            ->postJson("/api/bookings/{$booking->id}/messages", ['body' => 'Copy po, papunta na.'])
            ->assertCreated()
            ->assertJsonPath('message.sender_role', 'driver');

        Event::assertDispatched(ChatMessageSent::class);

        // Public share link exposes driver phone and allows shared chat with driver
        $this->getJson('/api/track/share-rt-1')
            ->assertOk()
            ->assertJsonPath('tracking.driver.phone', $driver->phone);

        $this->postJson('/api/track/share-rt-1/messages', ['body' => 'Nasa gate na po kami'])
            ->assertCreated()
            ->assertJsonPath('message.body', 'Nasa gate na po kami');

        $this->getJson('/api/track/share-rt-1/messages')
            ->assertOk()
            ->assertJsonCount(3, 'messages');
    }
}
