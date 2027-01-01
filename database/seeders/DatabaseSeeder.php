<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            VehicleCategorySeeder::class,
            PricingRuleSeeder::class,
            SystemSettingSeeder::class,
            PromotionSeeder::class,
            UserSeeder::class,
        ]);
    }
}
