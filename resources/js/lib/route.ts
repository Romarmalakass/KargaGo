export async function fetchDrivingRoute(
    fromLat: number,
    fromLng: number,
    toLat: number,
    toLng: number
): Promise<[number, number][]> {
    if (!Number.isFinite(fromLat) || !Number.isFinite(fromLng) || !Number.isFinite(toLat) || !Number.isFinite(toLng)) {
        return [];
    }

    try {
        const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
        const res = await fetch(url);
        if (res.ok) {
            const json = await res.json();
            const coords = json?.routes?.[0]?.geometry?.coordinates;
            if (Array.isArray(coords) && coords.length >= 2) {
                return coords.map(([lng, lat]: [number, number]) => [lat, lng]);
            }
        }
    } catch {
        // Fallback to straight line when offline/blocked
    }

    return [
        [fromLat, fromLng],
        [toLat, toLng],
    ];
}
