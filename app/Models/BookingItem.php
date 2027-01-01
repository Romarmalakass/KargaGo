<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BookingItem extends Model
{
    protected $fillable = [
        'booking_id',
        'description',
        'category',
        'estimated_weight_kg',
        'length_cm',
        'width_cm',
        'height_cm',
        'quantity',
        'is_fragile',
        'special_instructions',
        'photo_path',
        'declared_value',
    ];

    protected function casts(): array
    {
        return [
            'estimated_weight_kg' => 'decimal:2',
            'is_fragile' => 'boolean',
            'declared_value' => 'decimal:2',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }
}
