<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('phone', 24)->nullable()->unique()->after('email');
            $table->string('role', 24)->default('customer')->index()->after('phone');
            $table->string('status', 24)->default('active')->index()->after('role');
            $table->string('avatar_path')->nullable()->after('status');
            $table->timestamp('phone_verified_at')->nullable()->after('email_verified_at');
            $table->string('otp_code', 12)->nullable()->after('password');
            $table->timestamp('otp_expires_at')->nullable()->after('otp_code');
            $table->timestamp('last_login_at')->nullable()->after('remember_token');
            $table->softDeletes();
        });

        Schema::create('customer_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('default_contact_name')->nullable();
            $table->string('default_contact_phone', 24)->nullable();
            $table->string('company_name')->nullable();
            $table->string('preferred_payment_method', 32)->default('cash');
            $table->unsignedInteger('total_bookings')->default(0);
            $table->decimal('rating', 3, 2)->default(5.00);
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('driver_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('verification_status', 32)->default('pending')->index();
            $table->boolean('is_online')->default(false)->index();
            $table->boolean('is_available')->default(false)->index();
            $table->decimal('current_lat', 10, 7)->nullable();
            $table->decimal('current_lng', 10, 7)->nullable();
            $table->timestamp('last_location_at')->nullable();
            $table->decimal('rating', 3, 2)->default(5.00);
            $table->unsignedInteger('total_deliveries')->default(0);
            $table->decimal('acceptance_rate', 5, 2)->default(100.00);
            $table->decimal('completion_rate', 5, 2)->default(100.00);
            $table->string('license_number', 64)->nullable();
            $table->date('license_expiry')->nullable();
            $table->foreignId('verified_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->timestamp('last_online_at')->nullable();
            $table->timestamp('last_offline_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['is_online', 'is_available', 'verification_status'], 'driver_dispatch_eligibility_idx');
            $table->index(['current_lat', 'current_lng'], 'driver_geo_idx');
        });

        Schema::create('driver_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('driver_profile_id')->constrained()->cascadeOnDelete();
            $table->string('document_type', 48)->index();
            $table->string('file_path');
            $table->string('original_name')->nullable();
            $table->string('mime_type', 64)->nullable();
            $table->string('disk', 24)->default('local');
            $table->string('status', 24)->default('pending')->index();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->timestamps();
        });

        Schema::create('saved_addresses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('label', 64);
            $table->string('address');
            $table->string('landmark')->nullable();
            $table->string('building_unit')->nullable();
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->string('contact_name')->nullable();
            $table->string('contact_phone', 24)->nullable();
            $table->boolean('is_default')->default(false);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['user_id', 'is_default']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('saved_addresses');
        Schema::dropIfExists('driver_documents');
        Schema::dropIfExists('driver_profiles');
        Schema::dropIfExists('customer_profiles');
        Schema::table('users', function (Blueprint $table) {
            $table->dropSoftDeletes();
            $table->dropColumn([
                'phone', 'role', 'status', 'avatar_path',
                'phone_verified_at', 'otp_code', 'otp_expires_at', 'last_login_at',
            ]);
        });
    }
};
