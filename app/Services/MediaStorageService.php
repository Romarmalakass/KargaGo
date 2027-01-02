<?php

namespace App\Services;

use App\Models\MediaAsset;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class MediaStorageService
{
    public static function storePublic(UploadedFile $file, string $directory): string
    {
        $path = $file->store($directory, 'public');
        $raw = @file_get_contents($file->getRealPath());

        if ($raw !== false) {
            MediaAsset::query()->updateOrCreate(
                ['path' => $path],
                [
                    'mime_type' => $file->getMimeType() ?: 'image/jpeg',
                    'data' => base64_encode($raw),
                ]
            );
        }

        return $path;
    }

    public static function deletePublic(?string $path): void
    {
        if (! $path) {
            return;
        }
        Storage::disk('public')->delete($path);
        MediaAsset::query()->where('path', $path)->delete();
    }

    public static function url(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        return url('/api/media/'.ltrim($path, '/'));
    }
}
