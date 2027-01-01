<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BookingStop extends Model
{
    protected $fillable = [
        'booking_id',
        'sequence',
        'type',
        'address',
        'landmark',
        'building_unit',
        'latitude',
        'longitude',
        'contact_name',
        'contact_phone',
        'notes',
        'status',
        'arrived_at',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
            'arrived_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }
}
