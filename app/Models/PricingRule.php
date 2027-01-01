<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class PricingRule extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'vehicle_category_id',
        'name',
        'code',
        'rule_type',
        'calculation_mode',
        'amount',
        'min_threshold',
        'max_threshold',
        'conditions',
        'is_active',
        'priority',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'min_threshold' => 'decimal:2',
            'max_threshold' => 'decimal:2',
            'conditions' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function vehicleCategory(): BelongsTo
    {
        return $this->belongsTo(VehicleCategory::class);
    }
}
