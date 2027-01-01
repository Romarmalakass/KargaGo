<?php

namespace Database\Seeders;

use App\Models\PricingRule;
use Illuminate\Database\Seeder;

class PricingRuleSeeder extends Seeder
{
    public function run(): void
    {
        $rules = [
            [
                'code' => 'PRIORITY_SURCHARGE',
                'name' => 'Priority Express Surcharge',
                'rule_type' => 'service_level',
                'calculation_mode' => 'percentage',
                'amount' => 25.00,
                'conditions' => ['service_type' => 'priority'],
                'priority' => 10,
            ],
            [
                'code' => 'SCHEDULED_BOOKING_FEE',
                'name' => 'Scheduled Dispatch Reservation Fee',
                'rule_type' => 'service_level',
                'calculation_mode' => 'fixed',
                'amount' => 30.00,
                'conditions' => ['schedule_type' => 'scheduled'],
                'priority' => 20,
            ],
            [
                'code' => 'FRAGILE_HANDLING_FEE',
                'name' => 'Fragile Care Handling Fee',
                'rule_type' => 'surcharge',
                'calculation_mode' => 'fixed',
                'amount' => 45.00,
                'conditions' => ['is_fragile' => true],
                'priority' => 30,
            ],
            [
                'code' => 'HEAVY_PACKAGE_SURCHARGE',
                'name' => 'Heavy Package Surcharge (>15kg over baseline)',
                'rule_type' => 'surcharge',
                'calculation_mode' => 'fixed',
                'amount' => 75.00,
                'min_threshold' => 15.00,
                'conditions' => ['weight_trigger' => 'over_threshold'],
                'priority' => 40,
            ],
            [
                'code' => 'PEAK_HOUR_SURCHARGE',
                'name' => 'Metro Peak Hour Surcharge (7-9AM & 5-8PM)',
                'rule_type' => 'peak_hour',
                'calculation_mode' => 'percentage',
                'amount' => 15.00,
                'conditions' => ['windows' => [['07:00', '09:30'], ['17:00', '20:30']]],
                'priority' => 50,
            ],
            [
                'code' => 'INSULATED_BAG_FEE',
                'name' => 'Insulated Thermal Box',
                'rule_type' => 'surcharge',
                'calculation_mode' => 'fixed',
                'amount' => 25.00,
                'conditions' => ['additional_service' => 'insulated_bag'],
                'priority' => 60,
            ],
            [
                'code' => 'CASH_HANDLING_FEE',
                'name' => 'Purchase / COD Collection Service',
                'rule_type' => 'surcharge',
                'calculation_mode' => 'fixed',
                'amount' => 40.00,
                'conditions' => ['additional_service' => 'cod_collection'],
                'priority' => 70,
            ],
        ];

        foreach ($rules as $rule) {
            PricingRule::query()->updateOrCreate(
                ['code' => $rule['code']],
                $rule + ['is_active' => true]
            );
        }
    }
}
