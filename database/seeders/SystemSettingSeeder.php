<?php

namespace Database\Seeders;

use App\Models\SystemSetting;
use Illuminate\Database\Seeder;

class SystemSettingSeeder extends Seeder
{
    public function run(): void
    {
        $settings = [
            ['group' => 'dispatch', 'key' => 'dispatch_strategy', 'value' => 'nearest', 'type' => 'string', 'description' => 'Default dispatch algorithm: nearest, sequential, broadcast, manual'],
            ['group' => 'dispatch', 'key' => 'offer_acceptance_window_seconds', 'value' => '35', 'type' => 'integer', 'description' => 'Seconds before a pending driver offer expires'],
            ['group' => 'dispatch', 'key' => 'max_dispatch_radius_km', 'value' => '25', 'type' => 'number', 'description' => 'Max search radius in kilometers for eligible drivers'],
            ['group' => 'dispatch', 'key' => 'broadcast_batch_size', 'value' => '5', 'type' => 'integer', 'description' => 'Number of drivers notified in broadcast strategy'],
            ['group' => 'pricing', 'key' => 'platform_commission_rate', 'value' => '20', 'type' => 'number', 'description' => 'Default platform commission percentage'],
            ['group' => 'pricing', 'key' => 'cancellation_fee_after_accept', 'value' => '50', 'type' => 'number', 'description' => 'Penalty fee when cancelling after driver accepts'],
            ['group' => 'pod', 'key' => 'require_pickup_photo', 'value' => 'true', 'type' => 'boolean', 'description' => 'Require pickup photo before leaving pickup'],
            ['group' => 'pod', 'key' => 'require_delivery_otp', 'value' => 'true', 'type' => 'boolean', 'description' => 'Require delivery OTP verification to complete order'],
            ['group' => 'pod', 'key' => 'require_delivery_photo', 'value' => 'true', 'type' => 'boolean', 'description' => 'Require delivery proof photo to complete order'],
            ['group' => 'pod', 'key' => 'require_signature_default', 'value' => 'false', 'type' => 'boolean', 'description' => 'Require receiver signature by default'],
            ['group' => 'tracking', 'key' => 'gps_throttle_seconds', 'value' => '5', 'type' => 'integer', 'description' => 'Minimum interval between driver GPS location updates'],
            ['group' => 'finance', 'key' => 'min_payout_amount', 'value' => '200', 'type' => 'number', 'description' => 'Minimum driver payout withdrawal amount in PHP'],
        ];

        foreach ($settings as $setting) {
            SystemSetting::query()->updateOrCreate(
                ['key' => $setting['key']],
                $setting
            );
        }
    }
}
