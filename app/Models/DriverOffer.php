<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DriverOffer extends Model
{
    protected $fillable = [
        'booking_id',
        'driver_profile_id',
        'strategy',
        'distance_to_pickup_km',
        'rank_score',
        'status',
        'offered_at',
        'expires_at',
        'responded_at',
        'rejection_reason',
    ];

    protected function casts(): array
    {
        return [
            'distance_to_pickup_km' => 'decimal:2',
            'rank_score' => 'decimal:2',
            'offered_at' => 'datetime',
            'expires_at' => 'datetime',
            'responded_at' => 'datetime',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function driverProfile(): BelongsTo
    {
        return $this->belongsTo(DriverProfile::class);
    }
}
