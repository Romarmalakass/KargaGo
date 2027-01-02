<?php

namespace Database\Seeders;

use App\Models\CustomerProfile;
use App\Models\DriverLocation;
use App\Models\DriverProfile;
use App\Models\DriverWallet;
use App\Models\SavedAddress;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleCategory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    public function run(): void
    {
        // Admin
        User::query()->updateOrCreate(
            ['email' => 'admin@kargago.ph'],
            [
                'name' => 'KargaGo Operations Admin',
                'username' => 'admin',
                'phone' => '+639170000001',
                'role' => 'admin',
                'status' => 'active',
                'password' => Hash::make('Password123!'),
                'email_verified_at' => now(),
                'phone_verified_at' => now(),
            ]
        );

        // Customer
        $customer = User::query()->updateOrCreate(
            ['email' => 'customer@kargago.ph'],
            [
                'name' => 'Marco Reyes',
                'username' => 'customer',
                'phone' => '+639171112233',
                'role' => 'customer',
                'status' => 'active',
                'password' => Hash::make('Password123!'),
                'email_verified_at' => now(),
                'phone_verified_at' => now(),
            ]
        );

        CustomerProfile::query()->updateOrCreate(
            ['user_id' => $customer->id],
            [
                'default_contact_name' => 'Marco Reyes',
                'default_contact_phone' => '+639171112233',
                'company_name' => 'Manila Craft Studio',
                'preferred_payment_method' => 'cash',
            ]
        );

        SavedAddress::query()->updateOrCreate(
            ['user_id' => $customer->id, 'label' => 'Makati Office'],
            [
                'address' => 'Ayala Triangle Gardens, Paseo de Roxas, Makati, Metro Manila',
                'landmark' => 'Near Ayala Tower One',
                'building_unit' => 'Tower 2, 14F',
                'latitude' => 14.5566000,
                'longitude' => 121.0235000,
                'contact_name' => 'Marco Reyes',
                'contact_phone' => '+639171112233',
                'is_default' => true,
            ]
        );

        SavedAddress::query()->updateOrCreate(
            ['user_id' => $customer->id, 'label' => 'BGC Warehouse'],
            [
                'address' => 'Bonifacio High Street, 9th Ave, BGC, Taguig, Metro Manila',
                'landmark' => 'Across Central Square',
                'building_unit' => 'Bay 4',
                'latitude' => 14.5508000,
                'longitude' => 121.0510000,
                'contact_name' => 'Carla Santos',
                'contact_phone' => '+639178889900',
                'is_default' => false,
            ]
        );

        // Approved Online Drivers across Metro Manila
        $categories = VehicleCategory::query()->pluck('id', 'slug');

        $drivers = [
            [
                'email' => 'driver.moto@kargago.ph',
                'name' => 'Ramon Cruz',
                'phone' => '+639182220001',
                'lat' => 14.5585,
                'lng' => 121.0215,
                'category_slug' => 'motorcycle',
                'make' => 'Honda',
                'model' => 'Click 160',
                'year' => 2025,
                'color' => 'Matte Black',
                'plate' => 'KG-MOTO-101',
                'license' => 'N02-19-004821',
            ],
            [
                'email' => 'driver.sedan@kargago.ph',
                'name' => 'Dante Bautista',
                'phone' => '+639182220002',
                'lat' => 14.5519,
                'lng' => 121.0475,
                'category_slug' => 'sedan',
                'make' => 'Toyota',
                'model' => 'Vios',
                'year' => 2024,
                'color' => 'Silver',
                'plate' => 'KG-SDN-202',
                'license' => 'N04-20-112934',
            ],
            [
                'email' => 'driver.mpv@kargago.ph',
                'name' => 'Jericho Mendoza',
                'phone' => '+639182220003',
                'lat' => 14.5869,
                'lng' => 121.0615,
                'category_slug' => 'mpv',
                'make' => 'Mitsubishi',
                'model' => 'Xpander',
                'year' => 2024,
                'color' => 'White',
                'plate' => 'KG-MPV-303',
                'license' => 'N01-18-994210',
            ],
            [
                'email' => 'driver.l300@kargago.ph',
                'name' => 'Allan Villanueva',
                'phone' => '+639182220004',
                'lat' => 14.5995,
                'lng' => 120.9842,
                'category_slug' => 'l300',
                'make' => 'Mitsubishi',
                'model' => 'L300 FB Exceed',
                'year' => 2023,
                'color' => 'White',
                'plate' => 'KG-L300-404',
                'license' => 'N03-17-445812',
            ],
        ];

        foreach ($drivers as $d) {
            $user = User::query()->updateOrCreate(
                ['email' => $d['email']],
                [
                    'name' => $d['name'],
                    'phone' => $d['phone'],
                    'role' => 'driver',
                    'status' => 'active',
                    'password' => Hash::make('Password123!'),
                    'email_verified_at' => now(),
                    'phone_verified_at' => now(),
                ]
            );

            $profile = DriverProfile::query()->updateOrCreate(
                ['user_id' => $user->id],
                [
                    'verification_status' => 'approved',
                    'is_online' => true,
                    'is_available' => true,
                    'current_lat' => $d['lat'],
                    'current_lng' => $d['lng'],
                    'last_location_at' => now(),
                    'rating' => 4.92,
                    'total_deliveries' => 24,
                    'acceptance_rate' => 97.50,
                    'completion_rate' => 99.00,
                    'license_number' => $d['license'],
                    'license_expiry' => now()->addYears(3),
                    'verified_at' => now()->subDays(15),
                    'last_online_at' => now(),
                ]
            );

            Vehicle::query()->updateOrCreate(
                ['plate_number' => $d['plate']],
                [
                    'driver_profile_id' => $profile->id,
                    'vehicle_category_id' => $categories[$d['category_slug']] ?? $categories->first(),
                    'make' => $d['make'],
                    'model' => $d['model'],
                    'year' => $d['year'],
                    'color' => $d['color'],
                    'registration_number' => 'ORCR-'.$d['plate'],
                    'is_primary' => true,
                    'status' => 'active',
                ]
            );

            DriverWallet::query()->firstOrCreate(
                ['driver_profile_id' => $profile->id],
                [
                    'balance' => 1250.00,
                    'pending_balance' => 0,
                    'lifetime_earnings' => 4800.00,
                    'lifetime_commission' => 1200.00,
                    'cash_on_hand' => 0,
                ]
            );

            DriverLocation::query()->firstOrCreate(
                ['driver_profile_id' => $profile->id],
                [
                    'latitude' => $d['lat'],
                    'longitude' => $d['lng'],
                    'speed_kph' => 0,
                    'recorded_at' => now(),
                ]
            );
        }

        // Pending Driver Applicant for Admin Verification Flow
        $pendingDriver = User::query()->updateOrCreate(
            ['email' => 'pending.driver@kargago.ph'],
            [
                'name' => 'Paolo Navarro',
                'phone' => '+639189990005',
                'role' => 'driver',
                'status' => 'active',
                'password' => Hash::make('Password123!'),
                'email_verified_at' => now(),
                'phone_verified_at' => now(),
            ]
        );

        $pendingProfile = DriverProfile::query()->updateOrCreate(
            ['user_id' => $pendingDriver->id],
            [
                'verification_status' => 'pending',
                'is_online' => false,
                'is_available' => false,
                'license_number' => 'N05-24-778811',
                'license_expiry' => now()->addYears(4),
            ]
        );

        Vehicle::query()->updateOrCreate(
            ['plate_number' => 'KG-VAN-505'],
            [
                'driver_profile_id' => $pendingProfile->id,
                'vehicle_category_id' => $categories['small-van'] ?? $categories->first(),
                'make' => 'Suzuki',
                'model' => 'APV Carry',
                'year' => 2024,
                'color' => 'Silver',
                'registration_number' => 'ORCR-KG-VAN-505',
                'is_primary' => true,
                'status' => 'pending',
            ]
        );

        DriverWallet::query()->firstOrCreate(['driver_profile_id' => $pendingProfile->id]);
    }
}
