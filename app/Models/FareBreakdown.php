<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FareBreakdown extends Model
{
    protected $fillable = [
        'booking_id',
        'base_fare',
        'distance_fee',
        'additional_stop_fee',
        'heavy_package_fee',
        'fragile_package_fee',
        'priority_fee',
        'scheduled_fee',
        'peak_hour_fee',
        'waiting_fee',
        'tolls_parking_fee',
        'service_charges',
        'subtotal',
        'discount_amount',
        'total_amount',
        'platform_commission_rate',
        'platform_commission_amount',
        'driver_earnings_amount',
        'rule_snapshot',
    ];

    protected function casts(): array
    {
        return [
            'base_fare' => 'decimal:2',
            'distance_fee' => 'decimal:2',
            'additional_stop_fee' => 'decimal:2',
            'heavy_package_fee' => 'decimal:2',
            'fragile_package_fee' => 'decimal:2',
            'priority_fee' => 'decimal:2',
            'scheduled_fee' => 'decimal:2',
            'peak_hour_fee' => 'decimal:2',
            'waiting_fee' => 'decimal:2',
            'tolls_parking_fee' => 'decimal:2',
            'service_charges' => 'decimal:2',
            'subtotal' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'platform_commission_rate' => 'decimal:2',
            'platform_commission_amount' => 'decimal:2',
            'driver_earnings_amount' => 'decimal:2',
            'rule_snapshot' => 'array',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }
}
