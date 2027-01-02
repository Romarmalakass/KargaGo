export async function fetchDrivingRoute(
    fromLat: number,
    fromLng: number,
    toLat: number,
    toLng: number
): Promise<[number, number][]> {
    if (!Number.isFinite(fromLat) || !Number.isFinite(fromLng) || !Number.isFinite(toLat) || !Number.isFinite(toLng)) {
        return [];
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 4000) : null;

    try {
        const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
        const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
        if (res.ok) {
            const json = await res.json();
            const coords = json?.routes?.[0]?.geometry?.coordinates;
            if (Array.isArray(coords) && coords.length >= 2) {
                return coords.map(([lng, lat]: [number, number]) => [lat, lng]);
            }
        }
    } catch {
        // Fallback to straight line when offline/slow/blocked
    } finally {
        if (timeoutId) clearTimeout(timeoutId);
    }

    return [
        [fromLat, fromLng],
        [toLat, toLng],
    ];
}

export function computeBearingDeg(fromLat: number, fromLng: number, toLat: number, toLng: number): number {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const toDeg = (r: number) => (r * 180) / Math.PI;
    const lat1 = toRad(fromLat);
    const lat2 = toRad(toLat);
    const dLng = toRad(toLng - fromLng);
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
}
