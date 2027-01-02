<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MediaAsset;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;

class MediaController extends Controller
{
    public function show(string $path): Response
    {
        $cleanPath = ltrim($path, '/');
        if ($cleanPath === '' || str_contains($cleanPath, '..')) {
            abort(404);
        }

        $asset = MediaAsset::query()->where('path', $cleanPath)->first();
        if ($asset) {
            $binary = base64_decode($asset->data, true);
            if ($binary !== false) {
                return response($binary, 200, [
                    'Content-Type' => $asset->mime_type ?: 'image/jpeg',
                    'Cache-Control' => 'public, max-age=604800',
                ]);
            }
        }

        if (Storage::disk('public')->exists($cleanPath)) {
            $content = Storage::disk('public')->get($cleanPath);
            $mime = Storage::disk('public')->mimeType($cleanPath) ?: 'image/jpeg';

            return response($content, 200, [
                'Content-Type' => $mime,
                'Cache-Control' => 'public, max-age=604800',
            ]);
        }

        abort(404);
    }
}
