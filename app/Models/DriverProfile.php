<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class DriverProfile extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'user_id',
        'verification_status',
        'is_online',
        'is_available',
        'current_lat',
        'current_lng',
        'last_location_at',
        'rating',
        'total_deliveries',
        'acceptance_rate',
        'completion_rate',
        'license_number',
        'license_expiry',
        'verified_by',
        'verified_at',
        'rejection_reason',
        'last_online_at',
        'last_offline_at',
    ];

    protected function casts(): array
    {
        return [
            'is_online' => 'boolean',
            'is_available' => 'boolean',
            'current_lat' => 'decimal:7',
            'current_lng' => 'decimal:7',
            'last_location_at' => 'datetime',
            'rating' => 'decimal:2',
            'acceptance_rate' => 'decimal:2',
            'completion_rate' => 'decimal:2',
            'license_expiry' => 'date',
            'verified_at' => 'datetime',
            'last_online_at' => 'datetime',
            'last_offline_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(DriverDocument::class);
    }

    public function vehicles(): HasMany
    {
        return $this->hasMany(Vehicle::class);
    }

    public function primaryVehicle(): HasOne
    {
        return $this->hasOne(Vehicle::class)->where('is_primary', true)->latestOfMany();
    }

    public function locations(): HasMany
    {
        return $this->hasMany(DriverLocation::class);
    }

    public function offers(): HasMany
    {
        return $this->hasMany(DriverOffer::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(DriverAssignment::class);
    }

    public function wallet(): HasOne
    {
        return $this->hasOne(DriverWallet::class);
    }

    public function payouts(): HasMany
    {
        return $this->hasMany(DriverPayout::class);
    }

    public function ratings(): HasMany
    {
        return $this->hasMany(CustomerRating::class);
    }

    public function isVerified(): bool
    {
        return $this->verification_status === 'approved';
    }
}
