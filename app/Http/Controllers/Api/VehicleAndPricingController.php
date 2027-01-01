<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DriverProfile;
use App\Models\Promotion;
use App\Models\VehicleCategory;
use App\Services\FareCalculationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VehicleAndPricingController extends Controller
{
    public function __construct(
        private readonly FareCalculationService $fareService
    ) {}

    public function vehicles(): JsonResponse
    {
        $categories = VehicleCategory::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        $onlineDriverCounts = DriverProfile::query()
            ->where('verification_status', 'approved')
            ->where('is_online', true)
            ->where('is_available', true)
            ->with('primaryVehicle')
            ->get()
            ->groupBy(fn ($dp) => $dp->primaryVehicle?->vehicle_category_id)
            ->map->count();

        $items = $categories->map(function (VehicleCategory $category) use ($onlineDriverCounts) {
            return [
                'id' => $category->id,
                'name' => $category->name,
                'slug' => $category->slug,
                'description' => $category->description,
                'icon_key' => $category->icon_key,
                'image_url' => $category->image_url,
                'max_weight_kg' => (float) $category->max_weight_kg,
                'length_cm' => $category->length_cm,
                'width_cm' => $category->width_cm,
                'height_cm' => $category->height_cm,
                'base_fare' => (float) $category->base_fare,
                'per_km_rate' => (float) $category->per_km_rate,
                'minimum_fare' => (float) $category->minimum_fare,
                'per_stop_fee' => (float) $category->per_stop_fee,
                'waiting_fee_per_min' => (float) $category->waiting_fee_per_min,
                'helper_fee' => (float) $category->helper_fee,
                'available_drivers_count' => (int) ($onlineDriverCounts[$category->id] ?? 0),
            ];
        });

        return response()->json(['vehicles' => $items]);
    }

    public function quote(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'pickup_lat' => ['required', 'numeric', 'between:-90,90'],
            'pickup_lng' => ['required', 'numeric', 'between:-180,180'],
            'dropoff_lat' => ['required', 'numeric', 'between:-90,90'],
            'dropoff_lng' => ['required', 'numeric', 'between:-180,180'],
            'stops' => ['nullable', 'array', 'max:10'],
            'stops.*.latitude' => ['required', 'numeric', 'between:-90,90'],
            'stops.*.longitude' => ['required', 'numeric', 'between:-180,180'],
            'vehicle_category_id' => ['nullable', 'exists:vehicle_categories,id'],
            'service_type' => ['nullable', 'in:regular,priority,pooling'],
            'schedule_type' => ['nullable', 'in:now,scheduled'],
            'scheduled_at' => ['nullable', 'date'],
            'estimated_weight_kg' => ['nullable', 'numeric', 'min:0.1', 'max:10000'],
            'is_fragile' => ['nullable', 'boolean'],
            'additional_services' => ['nullable', 'array'],
            'additional_services.*' => ['string', 'in:helper,insulated_bag,cod_collection'],
            'tolls_parking_fee' => ['nullable', 'numeric', 'min:0', 'max:10000'],
            'coupon_code' => ['nullable', 'string', 'max:48'],
            'use_live_routing' => ['nullable', 'boolean'],
            'force_peak_hour' => ['nullable', 'boolean'],
        ]);

        $user = $request->user('sanctum');

        if (! empty($validated['vehicle_category_id'])) {
            $category = VehicleCategory::query()->where('is_active', true)->findOrFail($validated['vehicle_category_id']);
            $quote = $this->fareService->calculateForCategory($category, $validated, $user);

            return response()->json(['quote' => $quote]);
        }

        $categories = VehicleCategory::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        $quotes = $categories->map(
            fn (VehicleCategory $category) => $this->fareService->calculateForCategory($category, $validated, $user)
        )->values();

        return response()->json(['quotes' => $quotes]);
    }

    public function promotions(): JsonResponse
    {
        $now = now();
        $promotions = Promotion::query()
            ->with(['coupons' => fn ($q) => $q->where('is_active', true)])
            ->where('is_active', true)
            ->where(function ($q) use ($now) {
                $q->whereNull('ends_at')->orWhere('ends_at', '>=', $now);
            })
            ->latest()
            ->get();

        return response()->json(['promotions' => $promotions]);
    }

    public function validateCoupon(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:48'],
            'subtotal' => ['required', 'numeric', 'min:0'],
            'vehicle_category_id' => ['required', 'exists:vehicle_categories,id'],
        ]);

        $result = $this->fareService->evaluateCoupon(
            $validated['code'],
            (float) $validated['subtotal'],
            (int) $validated['vehicle_category_id'],
            $request->user('sanctum')
        );

        $isValid = (bool) ($result['coupon_meta']['valid'] ?? false);

        return response()->json($result, $isValid ? 200 : 422);
    }
}
