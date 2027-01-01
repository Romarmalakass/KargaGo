<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicle_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name', 64);
            $table->string('slug', 64)->unique();
            $table->string('description')->nullable();
            $table->string('icon_key', 48)->default('truck');
            $table->string('image_url')->nullable();
            $table->decimal('max_weight_kg', 8, 2)->default(20);
            $table->unsignedInteger('length_cm')->default(50);
            $table->unsignedInteger('width_cm')->default(40);
            $table->unsignedInteger('height_cm')->default(40);
            $table->decimal('base_fare', 10, 2)->default(60);
            $table->decimal('per_km_rate', 10, 2)->default(15);
            $table->decimal('minimum_fare', 10, 2)->default(60);
            $table->decimal('per_stop_fee', 10, 2)->default(40);
            $table->decimal('waiting_fee_per_min', 10, 2)->default(3);
            $table->decimal('helper_fee', 10, 2)->default(150);
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('vehicles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('driver_profile_id')->constrained()->cascadeOnDelete();
            $table->foreignId('vehicle_category_id')->constrained()->restrictOnDelete();
            $table->string('make', 64);
            $table->string('model', 64);
            $table->unsignedSmallInteger('year')->nullable();
            $table->string('color', 32)->nullable();
            $table->string('plate_number', 32)->unique();
            $table->string('registration_number', 64)->nullable();
            $table->boolean('is_primary')->default(true);
            $table->string('status', 24)->default('pending')->index();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['driver_profile_id', 'is_primary', 'status']);
        });

        Schema::create('driver_locations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('driver_profile_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('booking_id')->nullable()->index();
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->decimal('heading', 6, 2)->nullable();
            $table->decimal('speed_kph', 6, 2)->nullable();
            $table->decimal('accuracy_m', 6, 2)->nullable();
            $table->timestamp('recorded_at')->useCurrent();
            $table->timestamps();

            $table->index(['driver_profile_id', 'recorded_at']);
            $table->index(['booking_id', 'recorded_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('driver_locations');
        Schema::dropIfExists('vehicles');
        Schema::dropIfExists('vehicle_categories');
    }
};
