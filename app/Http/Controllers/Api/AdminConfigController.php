<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Coupon;
use App\Models\PricingRule;
use App\Models\Promotion;
use App\Models\SystemSetting;
use App\Models\VehicleCategory;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminConfigController extends Controller
{
    public function vehicles(): JsonResponse
    {
        return response()->json([
            'vehicles' => VehicleCategory::query()->orderBy('sort_order')->get(),
        ]);
    }

    public function updateVehicle(Request $request, VehicleCategory $vehicleCategory): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:64'],
            'description' => ['nullable', 'string', 'max:255'],
            'max_weight_kg' => ['sometimes', 'numeric', 'min:1'],
            'length_cm' => ['sometimes', 'integer', 'min:1'],
            'width_cm' => ['sometimes', 'integer', 'min:1'],
            'height_cm' => ['sometimes', 'integer', 'min:1'],
            'base_fare' => ['sometimes', 'numeric', 'min:0'],
            'per_km_rate' => ['sometimes', 'numeric', 'min:0'],
            'minimum_fare' => ['sometimes', 'numeric', 'min:0'],
            'per_stop_fee' => ['sometimes', 'numeric', 'min:0'],
            'waiting_fee_per_min' => ['sometimes', 'numeric', 'min:0'],
            'helper_fee' => ['sometimes', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $vehicleCategory->update($validated);
        AuditLogService::record('admin.vehicle_updated', $request->user(), $vehicleCategory, null, $validated);

        return response()->json([
            'message' => 'Vehicle category updated.',
            'vehicle' => $vehicleCategory->fresh(),
        ]);
    }

    public function pricingRules(): JsonResponse
    {
        return response()->json([
            'rules' => PricingRule::query()->orderBy('priority')->get(),
        ]);
    }

    public function updatePricingRule(Request $request, PricingRule $pricingRule): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:96'],
            'amount' => ['sometimes', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $pricingRule->update($validated);

        return response()->json(['rule' => $pricingRule->fresh()]);
    }

    public function settings(): JsonResponse
    {
        return response()->json([
            'settings' => SystemSetting::query()->orderBy('group')->orderBy('key')->get(),
        ]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'settings' => ['required', 'array'],
            'settings.*.key' => ['required', 'string', 'exists:system_settings,key'],
            'settings.*.value' => ['required'],
        ]);

        foreach ($validated['settings'] as $item) {
            SystemSetting::query()
                ->where('key', $item['key'])
                ->update(['value' => is_bool($item['value']) ? ($item['value'] ? 'true' : 'false') : (string) $item['value']]);
        }

        AuditLogService::record('admin.settings_updated', $request->user(), null, null, $validated);

        return response()->json([
            'message' => 'System settings saved.',
            'settings' => SystemSetting::query()->orderBy('group')->orderBy('key')->get(),
        ]);
    }

    public function storePromotion(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:500'],
            'badge_text' => ['nullable', 'string', 'max:48'],
            'discount_type' => ['required', 'in:fixed,percentage'],
            'discount_value' => ['required', 'numeric', 'min:1'],
            'max_discount' => ['nullable', 'numeric', 'min:1'],
            'min_order_amount' => ['nullable', 'numeric', 'min:0'],
            'coupon_code' => ['required', 'string', 'max:48', 'unique:coupons,code'],
            'usage_limit' => ['nullable', 'integer', 'min:1'],
        ]);

        $promo = Promotion::query()->create([
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'badge_text' => $validated['badge_text'] ?? null,
            'discount_type' => $validated['discount_type'],
            'discount_value' => $validated['discount_value'],
            'max_discount' => $validated['max_discount'] ?? null,
            'min_order_amount' => $validated['min_order_amount'] ?? 0,
            'starts_at' => now(),
            'ends_at' => now()->addMonths(3),
            'is_active' => true,
        ]);

        $coupon = Coupon::query()->create([
            'promotion_id' => $promo->id,
            'code' => strtoupper(trim($validated['coupon_code'])),
            'discount_type' => $validated['discount_type'],
            'discount_value' => $validated['discount_value'],
            'max_discount' => $validated['max_discount'] ?? null,
            'min_order_amount' => $validated['min_order_amount'] ?? 0,
            'usage_limit' => $validated['usage_limit'] ?? 1000,
            'per_user_limit' => 3,
            'starts_at' => now(),
            'ends_at' => now()->addMonths(3),
            'is_active' => true,
        ]);

        return response()->json([
            'message' => 'Promotion and coupon created.',
            'promotion' => $promo->load('coupons'),
            'coupon' => $coupon,
        ], 201);
    }
}
