<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class GeoDistanceService
{
    public function haversineKm(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earthRadiusKm = 6371.0;

        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);

        $a = sin($dLat / 2) * sin($dLat / 2)
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2))
            * sin($dLng / 2) * sin($dLng / 2);

        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return round($earthRadiusKm * $c, 2);
    }

    /**
     * @param  array<int, array{lat: float, lng: float}>  $waypoints
     * @return array{distance_km: float, duration_min: int, source: string, geometry?: array<int, array{0: float, 1: float}>}
     */
    public function calculateRoute(array $waypoints, string $vehicleSlug = 'motorcycle', bool $allowExternal = false): array
    {
        if (count($waypoints) < 2) {
            return ['distance_km' => 0.0, 'duration_min' => 0, 'source' => 'none'];
        }

        if ($allowExternal && ! app()->environment('testing')) {
            $osrm = $this->tryOsrmRoute($waypoints);
            if ($osrm !== null) {
                return $osrm;
            }
        }

        $straightKm = 0.0;
        for ($i = 0; $i < count($waypoints) - 1; $i++) {
            $straightKm += $this->haversineKm(
                (float) $waypoints[$i]['lat'],
                (float) $waypoints[$i]['lng'],
                (float) $waypoints[$i + 1]['lat'],
                (float) $waypoints[$i + 1]['lng'],
            );
        }

        // Urban road tortuosity factor for Metro Manila street network
        $roadKm = max(0.5, round($straightKm * 1.28, 2));
        $avgSpeedKph = $this->averageSpeedKph($vehicleSlug);
        $durationMin = max(5, (int) ceil(($roadKm / $avgSpeedKph) * 60) + (count($waypoints) - 2) * 6);

        return [
            'distance_km' => $roadKm,
            'duration_min' => $durationMin,
            'source' => 'haversine_road_estimate',
        ];
    }

    /**
     * @param  array<int, array{lat: float, lng: float}>  $waypoints
     */
    private function tryOsrmRoute(array $waypoints): ?array
    {
        try {
            $coords = collect($waypoints)
                ->map(fn ($p) => sprintf('%s,%s', $p['lng'], $p['lat']))
                ->implode(';');

            $response = Http::timeout(3)->get("https://router.project-osrm.org/route/v1/driving/{$coords}", [
                'overview' => 'simplified',
                'geometries' => 'geojson',
            ]);

            if (! $response->successful()) {
                return null;
            }

            $route = $response->json('routes.0');
            if (! $route) {
                return null;
            }

            $geometry = collect($route['geometry']['coordinates'] ?? [])
                ->map(fn ($pair) => [(float) $pair[1], (float) $pair[0]])
                ->values()
                ->all();

            return [
                'distance_km' => max(0.5, round(((float) $route['distance']) / 1000, 2)),
                'duration_min' => max(5, (int) ceil(((float) $route['duration']) / 60)),
                'source' => 'osrm',
                'geometry' => $geometry,
            ];
        } catch (\Throwable) {
            return null;
        }
    }

    private function averageSpeedKph(string $vehicleSlug): float
    {
        return match ($vehicleSlug) {
            'motorcycle' => 26.0,
            'sedan', 'mpv' => 22.0,
            'small-van', 'large-van', 'l300' => 20.0,
            'small-truck', 'large-truck' => 17.0,
            default => 22.0,
        };
    }
}
