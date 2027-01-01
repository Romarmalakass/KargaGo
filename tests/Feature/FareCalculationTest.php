<?php

namespace Tests\Feature;

use App\Models\VehicleCategory;
use Database\Seeders\PricingRuleSeeder;
use Database\Seeders\PromotionSeeder;
use Database\Seeders\SystemSettingSeeder;
use Database\Seeders\VehicleCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FareCalculationTest extends TestCase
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

    public function test_can_list_all_eight_vehicle_categories(): void
    {
        $response = $this->getJson('/api/vehicles');

        $response->assertOk()->assertJsonCount(8, 'vehicles');
    }

    public function test_fare_quote_handles_multi_stop_surcharges_and_coupon_discount(): void
    {
        $sedan = VehicleCategory::query()->where('slug', 'sedan')->firstOrFail();

        $response = $this->postJson('/api/pricing/quote', [
            'pickup_lat' => 14.5566,
            'pickup_lng' => 121.0235,
            'dropoff_lat' => 14.5869,
            'dropoff_lng' => 121.0615,
            'stops' => [
                ['latitude' => 14.5508, 'longitude' => 121.0510],
            ],
            'vehicle_category_id' => $sedan->id,
            'service_type' => 'priority',
            'schedule_type' => 'scheduled',
            'scheduled_at' => now()->addHours(3)->toIso8601String(),
            'estimated_weight_kg' => 25,
            'is_fragile' => true,
            'additional_services' => ['helper', 'insulated_bag'],
            'tolls_parking_fee' => 50,
            'coupon_code' => 'KARGAGO50',
            'force_peak_hour' => true,
        ]);

        $response->assertOk()
            ->assertJsonPath('quote.vehicle_category.slug', 'sedan')
            ->assertJsonPath('quote.coupon.valid', true)
            ->assertJsonPath('quote.breakdown.additional_stop_fee', 55)
            ->assertJsonPath('quote.breakdown.fragile_package_fee', 45)
            ->assertJsonPath('quote.breakdown.heavy_package_fee', 75)
            ->assertJsonPath('quote.breakdown.scheduled_fee', 30)
            ->assertJsonPath('quote.breakdown.tolls_parking_fee', 50)
            ->assertJsonPath('quote.breakdown.discount_amount', 50);

        $breakdown = $response->json('quote.breakdown');
        $this->assertGreaterThan(0, $breakdown['priority_fee']);
        $this->assertGreaterThan(0, $breakdown['peak_hour_fee']);
        $this->assertEquals(175, $breakdown['service_charges']);
        $this->assertEqualsWithDelta(
            $breakdown['subtotal'] - $breakdown['discount_amount'],
            $breakdown['total_amount'],
            0.01
        );
        $this->assertEqualsWithDelta(
            $breakdown['platform_commission_amount'] + $breakdown['driver_earnings_amount'],
            $breakdown['total_amount'],
            0.01
        );
    }

    public function test_quote_without_category_returns_quotes_for_all_vehicles(): void
    {
        $response = $this->postJson('/api/pricing/quote', [
            'pickup_lat' => 14.5566,
            'pickup_lng' => 121.0235,
            'dropoff_lat' => 14.5508,
            'dropoff_lng' => 121.0510,
        ]);

        $response->assertOk()->assertJsonCount(8, 'quotes');
    }
}
