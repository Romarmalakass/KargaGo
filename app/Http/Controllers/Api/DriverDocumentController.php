<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DriverDocument;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DriverDocumentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $profile = $request->user()->driverProfile;
        if (! $profile) {
            return response()->json(['message' => 'Driver profile not found.'], 404);
        }

        return response()->json([
            'documents' => $profile->documents()->latest()->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $profile = $request->user()->driverProfile;
        if (! $profile) {
            return response()->json(['message' => 'Driver profile not found.'], 404);
        }

        $validated = $request->validate([
            'document_type' => [
                'required',
                Rule::in([
                    'valid_id',
                    'drivers_license',
                    'vehicle_registration',
                    'nbi_clearance',
                    'vehicle_photo_front',
                    'vehicle_photo_side',
                    'vehicle_photo_plate',
                ]),
            ],
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
        ]);

        $file = $request->file('file');
        $path = $file->store("driver-documents/{$profile->id}", 'local');

        $document = DriverDocument::query()->updateOrCreate(
            [
                'driver_profile_id' => $profile->id,
                'document_type' => $validated['document_type'],
            ],
            [
                'file_path' => $path,
                'original_name' => $file->getClientOriginalName(),
                'mime_type' => $file->getClientMimeType(),
                'disk' => 'local',
                'status' => 'pending',
                'rejection_reason' => null,
                'reviewed_by' => null,
                'reviewed_at' => null,
            ]
        );

        return response()->json([
            'message' => 'Document uploaded for verification.',
            'document' => $document,
        ], 201);
    }

    public function download(DriverDocument $document): StreamedResponse|JsonResponse
    {
        Gate::authorize('view', $document);

        if (! Storage::disk($document->disk)->exists($document->file_path)) {
            return response()->json(['message' => 'Document file not found.'], 404);
        }

        return Storage::disk($document->disk)->response($document->file_path);
    }
}
