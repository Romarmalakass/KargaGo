<?php

namespace Database\Seeders;

use App\Models\Coupon;
use App\Models\Promotion;
use Illuminate\Database\Seeder;

class PromotionSeeder extends Seeder
{
    public function run(): void
    {
        $welcomePromo = Promotion::query()->updateOrCreate(
            ['title' => 'First Delivery Treat'],
            [
                'description' => 'Get PHP 50 off your next same-day Metro Manila booking.',
                'badge_text' => 'PHP 50 OFF',
                'discount_type' => 'fixed',
                'discount_value' => 50,
                'min_order_amount' => 120,
                'starts_at' => now()->subDay(),
                'ends_at' => now()->addMonths(6),
                'is_active' => true,
            ]
        );

        $bizPromo = Promotion::query()->updateOrCreate(
            ['title' => 'Move Manila 20% Off'],
            [
                'description' => '20% discount (capped at PHP 150) on vans & trucks.',
                'badge_text' => '20% OFF',
                'discount_type' => 'percentage',
                'discount_value' => 20,
                'max_discount' => 150,
                'min_order_amount' => 250,
                'starts_at' => now()->subDay(),
                'ends_at' => now()->addMonths(6),
                'is_active' => true,
            ]
        );

        Coupon::query()->updateOrCreate(
            ['code' => 'KARGAGO50'],
            [
                'promotion_id' => $welcomePromo->id,
                'discount_type' => 'fixed',
                'discount_value' => 50,
                'min_order_amount' => 120,
                'usage_limit' => 5000,
                'per_user_limit' => 5,
                'starts_at' => now()->subDay(),
                'ends_at' => now()->addMonths(6),
                'is_active' => true,
            ]
        );

        Coupon::query()->updateOrCreate(
            ['code' => 'MOVEMANILA20'],
            [
                'promotion_id' => $bizPromo->id,
                'discount_type' => 'percentage',
                'discount_value' => 20,
                'max_discount' => 150,
                'min_order_amount' => 250,
                'usage_limit' => 5000,
                'per_user_limit' => 10,
                'starts_at' => now()->subDay(),
                'ends_at' => now()->addMonths(6),
                'is_active' => true,
            ]
        );
    }
}
