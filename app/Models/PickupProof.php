<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PickupProof extends Model
{
    protected $fillable = [
        'booking_id',
        'driver_profile_id',
        'sender_confirmed',
        'package_confirmed',
        'sender_name',
        'photo_path',
        'notes',
        'latitude',
        'longitude',
        'captured_at',
    ];

    protected function casts(): array
    {
        return [
            'sender_confirmed' => 'boolean',
            'package_confirmed' => 'boolean',
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
            'captured_at' => 'datetime',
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
