<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class VehicleCategory extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'name',
        'slug',
        'description',
        'icon_key',
        'image_url',
        'max_weight_kg',
        'length_cm',
        'width_cm',
        'height_cm',
        'base_fare',
        'per_km_rate',
        'minimum_fare',
        'per_stop_fee',
        'waiting_fee_per_min',
        'helper_fee',
        'is_active',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'max_weight_kg' => 'decimal:2',
            'base_fare' => 'decimal:2',
            'per_km_rate' => 'decimal:2',
            'minimum_fare' => 'decimal:2',
            'per_stop_fee' => 'decimal:2',
            'waiting_fee_per_min' => 'decimal:2',
            'helper_fee' => 'decimal:2',
            'is_active' => 'boolean',
        ];
    }

    public function vehicles(): HasMany
    {
        return $this->hasMany(Vehicle::class);
    }

    public function pricingRules(): HasMany
    {
        return $this->hasMany(PricingRule::class);
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }
}
