<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->string('tracking_number', 32)->unique();
            $table->string('share_token', 64)->unique();
            $table->string('idempotency_key', 96)->nullable()->unique();
            $table->foreignId('customer_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('driver_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('vehicle_category_id')->constrained()->restrictOnDelete();
            $table->string('status', 32)->default('AVAILABLE')->index();
            $table->string('dispatch_strategy', 24)->default('nearest');
            $table->string('service_type', 24)->default('regular');
            $table->string('schedule_type', 24)->default('now');
            $table->timestamp('scheduled_at')->nullable()->index();

            $table->string('pickup_address');
            $table->string('pickup_landmark')->nullable();
            $table->string('pickup_building_unit')->nullable();
            $table->decimal('pickup_lat', 10, 7);
            $table->decimal('pickup_lng', 10, 7);
            $table->string('pickup_contact_name');
            $table->string('pickup_contact_phone', 24);

            $table->string('dropoff_address');
            $table->string('dropoff_landmark')->nullable();
            $table->string('dropoff_building_unit')->nullable();
            $table->decimal('dropoff_lat', 10, 7);
            $table->decimal('dropoff_lng', 10, 7);
            $table->string('dropoff_contact_name');
            $table->string('dropoff_contact_phone', 24);

            $table->decimal('total_distance_km', 8, 2)->default(0);
            $table->unsignedInteger('estimated_duration_min')->default(0);
            $table->string('payment_method', 24)->default('cash');
            $table->string('payment_status', 24)->default('pending')->index();
            $table->decimal('total_amount', 10, 2)->default(0);
            $table->string('currency', 8)->default('PHP');
            $table->string('coupon_code', 48)->nullable();
            $table->json('additional_services')->nullable();
            $table->text('driver_remarks')->nullable();
            $table->string('delivery_otp', 12)->nullable();
            $table->boolean('requires_signature')->default(false);

            $table->foreignId('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('cancellation_reason')->nullable();
            $table->timestamp('matched_at')->nullable();
            $table->timestamp('picked_up_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['customer_id', 'status']);
            $table->index(['driver_id', 'status']);
            $table->index(['status', 'vehicle_category_id']);
        });

        Schema::create('booking_stops', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('sequence')->default(1);
            $table->string('type', 24)->default('stop');
            $table->string('address');
            $table->string('landmark')->nullable();
            $table->string('building_unit')->nullable();
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->string('contact_name');
            $table->string('contact_phone', 24);
            $table->text('notes')->nullable();
            $table->string('status', 24)->default('pending');
            $table->timestamp('arrived_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['booking_id', 'sequence']);
        });

        Schema::create('booking_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->string('description');
            $table->string('category', 64)->default('general');
            $table->decimal('estimated_weight_kg', 8, 2)->default(1);
            $table->unsignedInteger('length_cm')->nullable();
            $table->unsignedInteger('width_cm')->nullable();
            $table->unsignedInteger('height_cm')->nullable();
            $table->unsignedSmallInteger('quantity')->default(1);
            $table->boolean('is_fragile')->default(false);
            $table->text('special_instructions')->nullable();
            $table->string('photo_path')->nullable();
            $table->decimal('declared_value', 10, 2)->nullable();
            $table->timestamps();
        });

        Schema::create('booking_status_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->string('from_status', 32)->nullable();
            $table->string('to_status', 32)->index();
            $table->foreignId('changed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('actor_role', 24)->default('system');
            $table->text('notes')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['booking_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('booking_status_histories');
        Schema::dropIfExists('booking_items');
        Schema::dropIfExists('booking_stops');
        Schema::dropIfExists('bookings');
    }
};
