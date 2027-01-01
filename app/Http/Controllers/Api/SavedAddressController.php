<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SavedAddress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class SavedAddressController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $addresses = $request->user()
            ->savedAddresses()
            ->orderByDesc('is_default')
            ->latest()
            ->get();

        return response()->json(['addresses' => $addresses]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'label' => ['required', 'string', 'max:64'],
            'address' => ['required', 'string', 'max:255'],
            'landmark' => ['nullable', 'string', 'max:255'],
            'building_unit' => ['nullable', 'string', 'max:120'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'contact_name' => ['nullable', 'string', 'max:120'],
            'contact_phone' => ['nullable', 'string', 'max:24'],
            'is_default' => ['boolean'],
        ]);

        if (! empty($validated['is_default'])) {
            $request->user()->savedAddresses()->update(['is_default' => false]);
        }

        $address = $request->user()->savedAddresses()->create($validated);

        return response()->json([
            'message' => 'Saved address added.',
            'address' => $address,
        ], 201);
    }

    public function update(Request $request, SavedAddress $savedAddress): JsonResponse
    {
        Gate::authorize('update', $savedAddress);

        $validated = $request->validate([
            'label' => ['sometimes', 'string', 'max:64'],
            'address' => ['sometimes', 'string', 'max:255'],
            'landmark' => ['nullable', 'string', 'max:255'],
            'building_unit' => ['nullable', 'string', 'max:120'],
            'latitude' => ['sometimes', 'numeric', 'between:-90,90'],
            'longitude' => ['sometimes', 'numeric', 'between:-180,180'],
            'contact_name' => ['nullable', 'string', 'max:120'],
            'contact_phone' => ['nullable', 'string', 'max:24'],
            'is_default' => ['boolean'],
        ]);

        if (! empty($validated['is_default'])) {
            $request->user()->savedAddresses()->where('id', '!=', $savedAddress->id)->update(['is_default' => false]);
        }

        $savedAddress->update($validated);

        return response()->json([
            'message' => 'Saved address updated.',
            'address' => $savedAddress->fresh(),
        ]);
    }

    public function destroy(SavedAddress $savedAddress): JsonResponse
    {
        Gate::authorize('delete', $savedAddress);
        $savedAddress->delete();

        return response()->json(['message' => 'Saved address deleted.']);
    }
}
