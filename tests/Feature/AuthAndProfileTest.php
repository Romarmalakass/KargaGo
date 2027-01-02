<?php

namespace Tests\Feature;

use App\Models\DriverDocument;
use App\Models\SavedAddress;
use App\Models\User;
use Database\Seeders\VehicleCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AuthAndProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_customer_can_register_with_username_and_login_without_otp(): void
    {
        $register = $this->postJson('/api/auth/register', [
            'name' => 'Elena Santos',
            'username' => 'elena_santos',
            'password' => 'SecretPass123!',
            'password_confirmation' => 'SecretPass123!',
        ]);

        $register->assertCreated()
            ->assertJsonPath('user.role', 'customer')
            ->assertJsonPath('user.username', 'elena_santos')
            ->assertJsonStructure(['token', 'user' => ['id', 'username', 'customer_profile']]);

        $user = User::query()->where('username', 'elena_santos')->firstOrFail();
        $this->assertNull($user->email);
        $this->assertNotNull($user->phone_verified_at);

        $login = $this->postJson('/api/auth/login', [
            'identifier' => 'elena_santos',
            'password' => 'SecretPass123!',
        ]);

        $login->assertOk()->assertJsonPath('user.username', 'elena_santos')->assertJsonStructure(['token', 'user']);
    }

    public function test_driver_registration_uploads_private_documents_and_enforces_access(): void
    {
        Storage::fake('local');
        Storage::fake('public');
        $this->seed(VehicleCategorySeeder::class);

        $categoryId = \App\Models\VehicleCategory::query()->firstOrFail()->id;

        $response = $this->postJson('/api/auth/register-driver', [
            'name' => 'Leo Mendoza',
            'email' => 'leo.driver@example.com',
            'phone' => '+639185550202',
            'password' => 'DriverPass123!',
            'password_confirmation' => 'DriverPass123!',
            'license_number' => 'N01-24-889911',
            'license_expiry' => now()->addYears(2)->toDateString(),
            'vehicle_category_id' => $categoryId,
            'make' => 'Yamaha',
            'model' => 'NMAX',
            'plate_number' => 'ABC-9988',
            'valid_id' => UploadedFile::fake()->image('id.jpg'),
            'drivers_license' => UploadedFile::fake()->image('license.jpg'),
            'vehicle_registration' => UploadedFile::fake()->create('orcr.pdf', 100, 'application/pdf'),
        ]);

        $response->assertCreated()
            ->assertJsonPath('user.role', 'driver')
            ->assertJsonPath('user.driver_profile.verification_status', 'pending');

        $doc = DriverDocument::query()->firstOrFail();
        $this->assertEquals('local', $doc->disk);
        Storage::disk('local')->assertExists($doc->file_path);

        $otherCustomer = User::factory()->create(['role' => 'customer', 'password' => Hash::make('pass1234')]);
        $this->actingAs($otherCustomer, 'sanctum')
            ->get("/api/documents/{$doc->id}/file")
            ->assertForbidden();

        $driver = User::query()->where('email', 'leo.driver@example.com')->firstOrFail();
        $this->actingAs($driver, 'sanctum')
            ->get("/api/documents/{$doc->id}/file")
            ->assertOk();
    }

    public function test_customer_saved_address_crud_and_policy_isolation(): void
    {
        $owner = User::factory()->create(['role' => 'customer']);
        $stranger = User::factory()->create(['role' => 'customer']);

        $create = $this->actingAs($owner, 'sanctum')
            ->postJson('/api/customer/addresses', [
                'label' => 'Home',
                'address' => '123 Salcedo St, Makati',
                'latitude' => 14.558,
                'longitude' => 121.022,
                'is_default' => true,
            ]);

        $create->assertCreated();
        $addressId = $create->json('address.id');

        $this->actingAs($stranger, 'sanctum')
            ->deleteJson("/api/customer/addresses/{$addressId}")
            ->assertForbidden();

        $this->actingAs($owner, 'sanctum')
            ->deleteJson("/api/customer/addresses/{$addressId}")
            ->assertOk();

        $this->assertSoftDeleted('saved_addresses', ['id' => $addressId]);
    }

    public function test_driver_can_register_without_license_and_update_vehicle_plate(): void
    {
        Storage::fake('public');
        $this->seed(VehicleCategorySeeder::class);

        $categoryId = \App\Models\VehicleCategory::query()->firstOrFail()->id;

        $res = $this->post('/api/auth/register-driver', [
            'name' => 'Elmer Driver',
            'username' => 'elmer_rider',
            'phone' => '+639185559999',
            'password' => 'DriverPass123!',
            'password_confirmation' => 'DriverPass123!',
            'vehicle_category_id' => $categoryId,
            'make' => 'Honda',
            'model' => 'Click 160',
            'plate_number' => '226UUD',
            'avatar' => UploadedFile::fake()->create('avatar.jpg', 64, 'image/jpeg'),
            'vehicle_photo' => UploadedFile::fake()->create('motor.jpg', 64, 'image/jpeg'),
        ]);

        $res->assertCreated()
            ->assertJsonPath('user.role', 'driver')
            ->assertJsonPath('user.username', 'elmer_rider')
            ->assertJsonPath('user.driver_profile.verification_status', 'approved')
            ->assertJsonPath('user.driver_profile.primary_vehicle.plate_number', '226UUD');

        $driver = User::query()->where('username', 'elmer_rider')->firstOrFail();

        $this->actingAs($driver, 'sanctum')
            ->postJson('/api/driver/vehicle', [
                'vehicle_category_id' => $categoryId,
                'make' => 'Yamaha',
                'model' => 'Mio',
                'plate_number' => '998XYZ',
            ])
            ->assertOk()
            ->assertJsonPath('vehicle.plate_number', '998XYZ');
    }
}
