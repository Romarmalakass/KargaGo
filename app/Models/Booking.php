<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Booking extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'tracking_number',
        'share_token',
        'idempotency_key',
        'customer_id',
        'driver_id',
        'vehicle_category_id',
        'status',
        'dispatch_strategy',
        'service_type',
        'schedule_type',
        'scheduled_at',
        'pickup_address',
        'pickup_landmark',
        'pickup_building_unit',
        'pickup_lat',
        'pickup_lng',
        'pickup_contact_name',
        'pickup_contact_phone',
        'dropoff_address',
        'dropoff_landmark',
        'dropoff_building_unit',
        'dropoff_lat',
        'dropoff_lng',
        'dropoff_contact_name',
        'dropoff_contact_phone',
        'total_distance_km',
        'estimated_duration_min',
        'payment_method',
        'payment_status',
        'total_amount',
        'currency',
        'coupon_code',
        'additional_services',
        'driver_remarks',
        'delivery_otp',
        'requires_signature',
        'cancelled_by',
        'cancellation_reason',
        'matched_at',
        'picked_up_at',
        'delivered_at',
        'completed_at',
        'cancelled_at',
    ];

    protected function casts(): array
    {
        return [
            'scheduled_at' => 'datetime',
            'pickup_lat' => 'decimal:7',
            'pickup_lng' => 'decimal:7',
            'dropoff_lat' => 'decimal:7',
            'dropoff_lng' => 'decimal:7',
            'total_distance_km' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'additional_services' => 'array',
            'requires_signature' => 'boolean',
            'matched_at' => 'datetime',
            'picked_up_at' => 'datetime',
            'delivered_at' => 'datetime',
            'completed_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'driver_id');
    }

    public function vehicleCategory(): BelongsTo
    {
        return $this->belongsTo(VehicleCategory::class);
    }

    public function stops(): HasMany
    {
        return $this->hasMany(BookingStop::class)->orderBy('sequence');
    }

    public function items(): HasMany
    {
        return $this->hasMany(BookingItem::class);
    }

    public function statusHistories(): HasMany
    {
        return $this->hasMany(BookingStatusHistory::class)->latest();
    }

    public function offers(): HasMany
    {
        return $this->hasMany(DriverOffer::class);
    }

    public function assignment(): HasOne
    {
        return $this->hasOne(DriverAssignment::class)->latestOfMany();
    }

    public function fareBreakdown(): HasOne
    {
        return $this->hasOne(FareBreakdown::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function pickupProof(): HasOne
    {
        return $this->hasOne(PickupProof::class);
    }

    public function deliveryProof(): HasOne
    {
        return $this->hasOne(DeliveryProof::class);
    }

    public function conversation(): HasOne
    {
        return $this->hasOne(Conversation::class);
    }

    public function rating(): HasOne
    {
        return $this->hasOne(CustomerRating::class);
    }
}
