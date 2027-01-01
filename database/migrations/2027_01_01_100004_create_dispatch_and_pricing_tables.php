<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('driver_offers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->foreignId('driver_profile_id')->constrained()->cascadeOnDelete();
            $table->string('strategy', 24)->default('nearest');
            $table->decimal('distance_to_pickup_km', 8, 2)->default(0);
            $table->decimal('rank_score', 8, 2)->default(0);
            $table->string('status', 24)->default('pending')->index();
            $table->timestamp('offered_at')->useCurrent();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamp('responded_at')->nullable();
            $table->string('rejection_reason')->nullable();
            $table->timestamps();

            $table->index(['booking_id', 'driver_profile_id', 'status'], 'offer_booking_driver_status_idx');
            $table->index(['driver_profile_id', 'status', 'expires_at'], 'offer_driver_active_idx');
        });

        Schema::create('driver_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->foreignId('driver_profile_id')->constrained()->cascadeOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('assignment_type', 24)->default('auto');
            $table->string('status', 24)->default('active')->index();
            $table->timestamp('assigned_at')->useCurrent();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['booking_id', 'status']);
        });

        Schema::create('pricing_rules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vehicle_category_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('name', 96);
            $table->string('code', 64)->unique();
            $table->string('rule_type', 32)->index();
            $table->string('calculation_mode', 24)->default('fixed');
            $table->decimal('amount', 10, 2)->default(0);
            $table->decimal('min_threshold', 10, 2)->nullable();
            $table->decimal('max_threshold', 10, 2)->nullable();
            $table->json('conditions')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedSmallInteger('priority')->default(100);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('fare_breakdowns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->unique()->constrained()->cascadeOnDelete();
            $table->decimal('base_fare', 10, 2)->default(0);
            $table->decimal('distance_fee', 10, 2)->default(0);
            $table->decimal('additional_stop_fee', 10, 2)->default(0);
            $table->decimal('heavy_package_fee', 10, 2)->default(0);
            $table->decimal('fragile_package_fee', 10, 2)->default(0);
            $table->decimal('priority_fee', 10, 2)->default(0);
            $table->decimal('scheduled_fee', 10, 2)->default(0);
            $table->decimal('peak_hour_fee', 10, 2)->default(0);
            $table->decimal('waiting_fee', 10, 2)->default(0);
            $table->decimal('tolls_parking_fee', 10, 2)->default(0);
            $table->decimal('service_charges', 10, 2)->default(0);
            $table->decimal('subtotal', 10, 2)->default(0);
            $table->decimal('discount_amount', 10, 2)->default(0);
            $table->decimal('total_amount', 10, 2)->default(0);
            $table->decimal('platform_commission_rate', 5, 2)->default(20.00);
            $table->decimal('platform_commission_amount', 10, 2)->default(0);
            $table->decimal('driver_earnings_amount', 10, 2)->default(0);
            $table->json('rule_snapshot')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('fare_breakdowns');
        Schema::dropIfExists('pricing_rules');
        Schema::dropIfExists('driver_assignments');
        Schema::dropIfExists('driver_offers');
    }
};
