<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Coupon;
use App\Models\PricingRule;
use App\Models\SystemSetting;
use App\Models\User;
use App\Models\VehicleCategory;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

class FareCalculationService
{
    public function __construct(
        private readonly GeoDistanceService $geoService
    ) {}

    /**
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    public function calculateForCategory(VehicleCategory $category, array $params, ?User $customer = null): array
    {
        $waypoints = $this->extractWaypoints($params);
        $route = $this->geoService->calculateRoute(
            $waypoints,
            $category->slug,
            (bool) ($params['use_live_routing'] ?? false)
        );

        $distanceKm = isset($params['distance_km'])
            ? (float) $params['distance_km']
            : (float) $route['distance_km'];

        $additionalStopsCount = max(0, count($params['stops'] ?? []));
        $weightKg = (float) ($params['estimated_weight_kg'] ?? 1);
        $isFragile = (bool) ($params['is_fragile'] ?? false);
        $serviceType = $params['service_type'] ?? 'regular';
        $scheduleType = $params['schedule_type'] ?? 'now';
        $additionalServices = $params['additional_services'] ?? [];
        $waitingMinutes = (float) ($params['waiting_minutes'] ?? 0);
        $tollsParkingFee = round(max(0, (float) ($params['tolls_parking_fee'] ?? 0)), 2);

        $referenceTime = ! empty($params['scheduled_at'])
            ? now()->parse($params['scheduled_at'])->setTimezone('Asia/Manila')
            : now()->setTimezone('Asia/Manila');

        $rules = $this->activeRulesForCategory($category->id);

        $baseFare = round((float) $category->base_fare, 2);
        $distanceFee = round($distanceKm * (float) $category->per_km_rate, 2);
        $additionalStopFee = round($additionalStopsCount * (float) $category->per_stop_fee, 2);

        // Enforce category minimum fare on base + distance
        $transportSubtotal = max((float) $category->minimum_fare, $baseFare + $distanceFee);
        if ($transportSubtotal > ($baseFare + $distanceFee)) {
            $distanceFee = round($transportSubtotal - $baseFare, 2);
        }

        $heavyPackageFee = $this->evaluateHeavyFee($rules, $weightKg, $category);
        $fragilePackageFee = $isFragile ? $this->evaluateRuleFee($rules, 'FRAGILE_HANDLING_FEE', $transportSubtotal) : 0.0;
        $priorityFee = $serviceType === 'priority' ? $this->evaluateRuleFee($rules, 'PRIORITY_SURCHARGE', $transportSubtotal) : 0.0;
        $poolingDiscount = $serviceType === 'pooling' ? round($transportSubtotal * 0.12, 2) : 0.0;
        $scheduledFee = $scheduleType === 'scheduled' ? $this->evaluateRuleFee($rules, 'SCHEDULED_BOOKING_FEE', $transportSubtotal) : 0.0;
        $peakHourFee = $this->evaluatePeakHourFee($rules, $transportSubtotal, $referenceTime, (bool) ($params['force_peak_hour'] ?? false));
        $waitingFee = round(max(0, $waitingMinutes) * (float) $category->waiting_fee_per_min, 2);

        $serviceCharges = 0.0;
        if (in_array('helper', $additionalServices, true)) {
            $serviceCharges += (float) $category->helper_fee;
        }
        if (in_array('insulated_bag', $additionalServices, true)) {
            $serviceCharges += $this->evaluateRuleFee($rules, 'INSULATED_BAG_FEE', $transportSubtotal);
        }
        if (in_array('cod_collection', $additionalServices, true)) {
            $serviceCharges += $this->evaluateRuleFee($rules, 'CASH_HANDLING_FEE', $transportSubtotal);
        }
        $serviceCharges = round($serviceCharges, 2);

        $subtotal = round(
            $baseFare
            + $distanceFee
            + $additionalStopFee
            + $heavyPackageFee
            + $fragilePackageFee
            + $priorityFee
            + $scheduledFee
            + $peakHourFee
            + $waitingFee
            + $tollsParkingFee
            + $serviceCharges,
            2
        );

        $couponResult = $this->evaluateCoupon(
            $params['coupon_code'] ?? null,
            $subtotal,
            $category->id,
            $customer
        );

        $discountAmount = round($couponResult['discount_amount'] + $poolingDiscount, 2);
        $totalAmount = round(max(0, $subtotal - $discountAmount), 2);

        $commissionRate = (float) SystemSetting::getValue('platform_commission_rate', 20);
        $commissionAmount = round($totalAmount * ($commissionRate / 100), 2);
        $driverEarnings = round($totalAmount - $commissionAmount, 2);

        return [
            'vehicle_category' => [
                'id' => $category->id,
                'name' => $category->name,
                'slug' => $category->slug,
                'description' => $category->description,
                'icon_key' => $category->icon_key,
                'max_weight_kg' => (float) $category->max_weight_kg,
                'dimensions_cm' => "{$category->length_cm}x{$category->width_cm}x{$category->height_cm}",
            ],
            'distance_km' => $distanceKm,
            'estimated_duration_min' => $route['duration_min'],
            'route_source' => $route['source'],
            'geometry' => $route['geometry'] ?? null,
            'weight_exceeds_limit' => $weightKg > (float) $category->max_weight_kg,
            'breakdown' => [
                'base_fare' => $baseFare,
                'distance_fee' => $distanceFee,
                'additional_stop_fee' => $additionalStopFee,
                'heavy_package_fee' => $heavyPackageFee,
                'fragile_package_fee' => $fragilePackageFee,
                'priority_fee' => $priorityFee,
                'scheduled_fee' => $scheduledFee,
                'peak_hour_fee' => $peakHourFee,
                'waiting_fee' => $waitingFee,
                'tolls_parking_fee' => $tollsParkingFee,
                'service_charges' => $serviceCharges,
                'subtotal' => $subtotal,
                'discount_amount' => $discountAmount,
                'total_amount' => $totalAmount,
                'platform_commission_rate' => $commissionRate,
                'platform_commission_amount' => $commissionAmount,
                'driver_earnings_amount' => $driverEarnings,
            ],
            'coupon' => $couponResult['coupon_meta'],
            'rule_snapshot' => [
                'per_km_rate' => (float) $category->per_km_rate,
                'minimum_fare' => (float) $category->minimum_fare,
                'per_stop_fee' => (float) $category->per_stop_fee,
                'evaluated_at' => now()->toIso8601String(),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function evaluateCoupon(?string $code, float $subtotal, int $vehicleCategoryId, ?User $customer = null): array
    {
        if (! $code) {
            return ['discount_amount' => 0.0, 'coupon_meta' => null];
        }

        $coupon = Coupon::query()
            ->with('promotion')
            ->where('code', strtoupper(trim($code)))
            ->where('is_active', true)
            ->first();

        if (! $coupon) {
            return [
                'discount_amount' => 0.0,
                'coupon_meta' => ['valid' => false, 'code' => $code, 'reason' => 'Coupon not found or inactive.'],
            ];
        }

        $now = now();
        if (($coupon->starts_at && $now->lt($coupon->starts_at)) || ($coupon->ends_at && $now->gt($coupon->ends_at))) {
            return [
                'discount_amount' => 0.0,
                'coupon_meta' => ['valid' => false, 'code' => $coupon->code, 'reason' => 'Coupon has expired or is not active yet.'],
            ];
        }

        if ($coupon->usage_limit !== null && $coupon->used_count >= $coupon->usage_limit) {
            return [
                'discount_amount' => 0.0,
                'coupon_meta' => ['valid' => false, 'code' => $coupon->code, 'reason' => 'Coupon usage limit reached.'],
            ];
        }

        if ($customer && $coupon->per_user_limit > 0) {
            $userUses = Booking::query()
                ->where('customer_id', $customer->id)
                ->where('coupon_code', $coupon->code)
                ->whereNotIn('status', ['CANCELLED'])
                ->count();

            if ($userUses >= $coupon->per_user_limit) {
                return [
                    'discount_amount' => 0.0,
                    'coupon_meta' => ['valid' => false, 'code' => $coupon->code, 'reason' => 'You have reached the usage limit for this coupon.'],
                ];
            }
        }

        if ($subtotal < (float) $coupon->min_order_amount) {
            return [
                'discount_amount' => 0.0,
                'coupon_meta' => [
                    'valid' => false,
                    'code' => $coupon->code,
                    'reason' => "Minimum order of PHP {$coupon->min_order_amount} required.",
                ],
            ];
        }

        if ($coupon->promotion?->vehicle_category_id && (int) $coupon->promotion->vehicle_category_id !== $vehicleCategoryId) {
            return [
                'discount_amount' => 0.0,
                'coupon_meta' => ['valid' => false, 'code' => $coupon->code, 'reason' => 'Coupon does not apply to this vehicle type.'],
            ];
        }

        $discount = $coupon->discount_type === 'percentage'
            ? $subtotal * ((float) $coupon->discount_value / 100)
            : (float) $coupon->discount_value;

        if ($coupon->max_discount !== null) {
            $discount = min($discount, (float) $coupon->max_discount);
        }

        $discount = round(min($subtotal, max(0, $discount)), 2);

        return [
            'discount_amount' => $discount,
            'coupon_meta' => [
                'valid' => true,
                'id' => $coupon->id,
                'code' => $coupon->code,
                'discount_amount' => $discount,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array<int, array{lat: float, lng: float}>
     */
    private function extractWaypoints(array $params): array
    {
        $points = [[
            'lat' => (float) ($params['pickup_lat'] ?? 14.5566),
            'lng' => (float) ($params['pickup_lng'] ?? 121.0235),
        ]];

        foreach ($params['stops'] ?? [] as $stop) {
            if (isset($stop['latitude'], $stop['longitude'])) {
                $points[] = [
                    'lat' => (float) $stop['latitude'],
                    'lng' => (float) $stop['longitude'],
                ];
            }
        }

        $points[] = [
            'lat' => (float) ($params['dropoff_lat'] ?? 14.5508),
            'lng' => (float) ($params['dropoff_lng'] ?? 121.0510),
        ];

        return $points;
    }

    private function activeRulesForCategory(int $categoryId): Collection
    {
        return PricingRule::query()
            ->where('is_active', true)
            ->where(function ($q) use ($categoryId) {
                $q->whereNull('vehicle_category_id')
                    ->orWhere('vehicle_category_id', $categoryId);
            })
            ->orderBy('priority')
            ->get()
            ->keyBy('code');
    }

    private function evaluateRuleFee(Collection $rules, string $code, float $baseAmount): float
    {
        /** @var PricingRule|null $rule */
        $rule = $rules->get($code);
        if (! $rule) {
            return 0.0;
        }

        if ($rule->calculation_mode === 'percentage') {
            return round($baseAmount * ((float) $rule->amount / 100), 2);
        }

        return round((float) $rule->amount, 2);
    }

    private function evaluateHeavyFee(Collection $rules, float $weightKg, VehicleCategory $category): float
    {
        /** @var PricingRule|null $rule */
        $rule = $rules->get('HEAVY_PACKAGE_SURCHARGE');
        if (! $rule) {
            return 0.0;
        }

        $threshold = (float) ($rule->min_threshold ?? 15.0);
        // Apply heavy surcharge when parcel exceeds rule threshold (or 75% of motorcycle limit)
        if ($weightKg > $threshold && $weightKg <= (float) $category->max_weight_kg) {
            return round((float) $rule->amount, 2);
        }

        return 0.0;
    }

    private function evaluatePeakHourFee(Collection $rules, float $baseAmount, CarbonInterface $time, bool $forcePeak): float
    {
        /** @var PricingRule|null $rule */
        $rule = $rules->get('PEAK_HOUR_SURCHARGE');
        if (! $rule) {
            return 0.0;
        }

        $isPeak = $forcePeak;
        if (! $isPeak) {
            $hhmm = $time->format('H:i');
            foreach ($rule->conditions['windows'] ?? [] as $window) {
                if (count($window) === 2 && $hhmm >= $window[0] && $hhmm <= $window[1]) {
                    $isPeak = true;
                    break;
                }
            }
        }

        if (! $isPeak) {
            return 0.0;
        }

        return $rule->calculation_mode === 'percentage'
            ? round($baseAmount * ((float) $rule->amount / 100), 2)
            : round((float) $rule->amount, 2);
    }
}
