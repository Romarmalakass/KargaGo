import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronUp, LocateFixed, Package, RefreshCw, Star } from 'lucide-react';
import api from '@/lib/api';
import { fetchDrivingRoute } from '@/lib/route';
import MapCanvas, { MapMarkerPoint } from '@/components/MapCanvas';

interface PublicTrackingData {
    tracking_number: string;
    status: string;
    pickup_address: string;
    pickup_lat: number;
    pickup_lng: number;
    dropoff_address: string;
    dropoff_lat: number;
    dropoff_lng: number;
    total_distance_km: number;
    estimated_duration_min: number;
    vehicle_category?: { name: string };
    driver?: {
        name: string;
        avatar_url?: string | null;
        rating: number;
        current_lat?: number | null;
        current_lng?: number | null;
        vehicle?: {
            make: string;
            model: string;
            plate_number: string;
            photo_url?: string | null;
        } | null;
    } | null;
}

export default function PublicTrackPage() {
    const { shareToken: paramToken } = useParams<{ shareToken: string }>();
    const [searchParams] = useSearchParams();
    const shareToken = paramToken || searchParams.get('token') || '';
    const [tracking, setTracking] = useState<PublicTrackingData | null>(null);
    const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [error, setError] = useState(false);
    const [recenterTick, setRecenterTick] = useState(0);

    const load = () => {
        if (!shareToken) {
            setError(true);
            return;
        }
        api.get(`/track/${shareToken}`)
            .then((res) => setTracking(res.data.tracking))
            .catch(() => setError(true));
    };

    useEffect(() => {
        load();
        const timer = setInterval(load, 4000);
        return () => clearInterval(timer);
    }, [shareToken]);

    const goingToDropoff = tracking
        ? ['PACKAGE_PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_DROPOFF', 'DELIVERED', 'COMPLETED'].includes(tracking.status)
        : false;

    const targetLat = tracking ? (goingToDropoff ? Number(tracking.dropoff_lat) : Number(tracking.pickup_lat)) : 0;
    const targetLng = tracking ? (goingToDropoff ? Number(tracking.dropoff_lng) : Number(tracking.pickup_lng)) : 0;
    const targetAddress = tracking ? (goingToDropoff ? tracking.dropoff_address : tracking.pickup_address) : '';

    const originLat = tracking?.driver?.current_lat
        ? Number(tracking.driver.current_lat)
        : tracking?.driver && !goingToDropoff
        ? Number(tracking.pickup_lat) - 0.015
        : tracking
        ? Number(tracking.pickup_lat)
        : 0;
    const originLng = tracking?.driver?.current_lng
        ? Number(tracking.driver.current_lng)
        : tracking?.driver && !goingToDropoff
        ? Number(tracking.pickup_lng) - 0.012
        : tracking
        ? Number(tracking.pickup_lng)
        : 0;

    useEffect(() => {
        if (!tracking) return;
        const fromLat = tracking.driver?.current_lat ? originLat : Number(tracking.pickup_lat);
        const fromLng = tracking.driver?.current_lng ? originLng : Number(tracking.pickup_lng);
        const toLat = tracking.driver?.current_lat ? targetLat : Number(tracking.dropoff_lat);
        const toLng = tracking.driver?.current_lng ? targetLng : Number(tracking.dropoff_lng);

        fetchDrivingRoute(fromLat, fromLng, toLat, toLng).then(setRouteCoords);
    }, [
        tracking?.status,
        originLat,
        originLng,
        targetLat,
        targetLng,
    ]);

    if (error) {
        return (
            <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6 text-sm text-gray-500">
                Tracking link not found or expired.
            </div>
        );
    }

    if (!tracking) {
        return (
            <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6 text-sm text-gray-500">
                Loading live shipment status...
            </div>
        );
    }

    const isFindingDriver = !tracking.driver && ['AVAILABLE', 'OFFER_RECEIVED'].includes(tracking.status);
    const isFinished = tracking.status === 'DELIVERED' || tracking.status === 'COMPLETED';
    const isArrived = ['ARRIVED_AT_PICKUP', 'ARRIVED_AT_DROPOFF'].includes(tracking.status);

    const headerTitle = isFindingDriver
        ? 'Finding a Driver'
        : isFinished
        ? 'Delivery Completed'
        : goingToDropoff
        ? 'In Transit'
        : 'Awaiting Driver';

    const bannerPrefix = isFinished
        ? 'Delivered to '
        : isArrived
        ? 'The driver has arrived at '
        : tracking.driver
        ? 'The driver is on the way to '
        : 'Finding nearest courier for ';

    const etaMinutes = Math.max(2, tracking.estimated_duration_min || 18);

    const markers: MapMarkerPoint[] = isFindingDriver
        ? [
              {
                  id: 'pickup',
                  lat: Number(tracking.pickup_lat),
                  lng: Number(tracking.pickup_lng),
                  label: tracking.pickup_address,
                  type: 'pickup',
              },
          ]
        : [
              {
                  id: 'target',
                  lat: targetLat,
                  lng: targetLng,
                  label: targetAddress,
                  type: 'pickup',
                  etaText: isFinished ? 'Delivered' : `${etaMinutes} min away`,
              },
              ...(tracking.driver?.current_lat && tracking.driver?.current_lng
                  ? [
                        {
                            id: 'drv',
                            lat: Number(tracking.driver.current_lat),
                            lng: Number(tracking.driver.current_lng),
                            label: tracking.driver.name,
                            type: 'driver' as const,
                        },
                    ]
                  : [
                        {
                            id: 'origin',
                            lat: Number(tracking.pickup_lat),
                            lng: Number(tracking.pickup_lng),
                            label: tracking.pickup_address,
                            type: 'dropoff' as const,
                        },
                    ]),
          ];

    return (
        <div className="min-h-screen h-[100dvh] bg-[#F7F7F7] max-w-md mx-auto flex flex-col bg-white md:shadow-xl overflow-hidden">
            {/* Clean White Top Header matching Lalamove Tracking View */}
            <header className="px-4 py-3 bg-white border-b border-gray-100 flex items-center justify-between shrink-0 z-30">
                <div className="flex items-center gap-1.5">
                    <div className="w-7 h-7 rounded-full bg-[#FF6B00] text-white font-extrabold text-xs flex items-center justify-center">
                        K
                    </div>
                    <span className="text-[11px] font-bold text-gray-500 hidden sm:inline">KargaGo</span>
                </div>
                <h1 className="font-display font-bold text-base text-[#292929]">{headerTitle}</h1>
                <button
                    type="button"
                    onClick={load}
                    title="Refresh live location"
                    className="p-1.5 rounded-full hover:bg-gray-100 text-[#292929]"
                >
                    <RefreshCw className="w-4 h-4" />
                </button>
            </header>

            {/* Map Area filling full vertical space between header and bottom sheet */}
            <div className="flex-1 min-h-[360px] relative">
                <div className="absolute inset-0">
                    <MapCanvas
                        key={recenterTick}
                        center={[targetLat, targetLng]}
                        zoom={14}
                        fitBounds={!isFindingDriver}
                        markers={markers}
                        routeCoordinates={routeCoords}
                        showRadar={isFindingDriver}
                        showControls={false}
                        heightClass="h-full w-full"
                    />
                </div>

                {/* Top Floating Status Strip inside Map (matching Reference 2) */}
                <div className="absolute top-3 left-3 right-3 z-20 bg-white/95 backdrop-blur rounded-xl px-3.5 py-2.5 kargago-shadow border border-gray-100 flex items-start gap-2 text-xs">
                    <span className="text-[#FF6B00] font-bold mt-0.5">&#9432;</span>
                    <div className="min-w-0 flex-1 leading-snug text-[#292929] font-medium">
                        <span>{bannerPrefix}</span>
                        <span className="text-[#FF6B00] font-bold">{targetAddress}</span>
                    </div>
                </div>

                {/* Bottom-Right Map Recenter Button */}
                <button
                    type="button"
                    onClick={() => setRecenterTick((t) => t + 1)}
                    className="absolute bottom-4 right-3 z-20 w-10 h-10 rounded-full bg-white kargago-shadow border border-gray-100 flex items-center justify-center text-[#292929]"
                    title="Center map"
                >
                    <LocateFixed className="w-4 h-4" />
                </button>
            </div>

            {/* Bottom Sheet Driver & Delivery Card (matching Reference 2) */}
            <div className="bg-white rounded-t-3xl kargago-sheet-shadow px-5 pt-2.5 pb-5 space-y-3 shrink-0 z-20">
                <button
                    type="button"
                    onClick={() => setDetailsOpen(!detailsOpen)}
                    className="w-full flex flex-col items-center pb-1"
                    aria-label="Toggle route details"
                >
                    <span className="w-10 h-1 rounded-full bg-gray-200 block" />
                </button>

                {tracking.driver ? (
                    <>
                        <div className="flex items-center justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                                <h2 className="font-display font-extrabold text-base uppercase text-[#292929] truncate">
                                    {tracking.driver.name}
                                </h2>
                                <div>
                                    <span className="inline-block px-2.5 py-0.5 rounded bg-[#F7F7F7] border border-gray-200 text-xs font-extrabold text-[#292929]">
                                        {tracking.driver.vehicle?.plate_number || 'KARGAGO'}
                                    </span>
                                </div>
                                <div className="text-xs text-gray-500">
                                    {tracking.vehicle_category?.name}
                                    {tracking.driver.vehicle
                                        ? ` • ${tracking.driver.vehicle.make} ${tracking.driver.vehicle.model}`
                                        : ''}
                                </div>
                            </div>

                            {/* Overlapping Driver Avatar + Motorcycle/Vehicle Photo + Star Badge */}
                            <div className="relative flex items-center shrink-0">
                                <div className="w-14 h-14 rounded-full bg-[#FF6B00] text-white font-bold flex items-center justify-center border-2 border-white shadow overflow-hidden z-10">
                                    {tracking.driver.avatar_url ? (
                                        <img
                                            src={tracking.driver.avatar_url}
                                            alt={tracking.driver.name}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        tracking.driver.name.charAt(0)
                                    )}
                                </div>
                                <div className="w-14 h-14 -ml-3 rounded-full bg-[#F7F7F7] border-2 border-white shadow flex items-center justify-center text-xl overflow-hidden">
                                    {tracking.driver.vehicle?.photo_url ? (
                                        <img
                                            src={tracking.driver.vehicle.photo_url}
                                            alt="Vehicle"
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        '🛵'
                                    )}
                                </div>
                                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 px-2 py-0.5 rounded-full bg-white shadow text-[11px] font-bold flex items-center gap-1">
                                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                    {Number(tracking.driver.rating || 5).toFixed(1)}
                                </div>
                            </div>
                        </div>

                        <div className="text-center text-xs text-gray-400 pt-1">
                            Live shared delivery tracking &bull; {tracking.tracking_number}
                        </div>
                    </>
                ) : (
                    <div className="p-3.5 rounded-2xl bg-[#FFF3EB] border border-[#FFD5B8] text-xs font-bold text-[#FF6B00] text-center">
                        Matching nearest courier for {tracking.tracking_number}...
                    </div>
                )}

                {detailsOpen && (
                    <div className="p-3.5 rounded-2xl bg-[#F7F7F7] space-y-2 text-xs">
                        <div>
                            <strong className="text-[#FF6B00]">FROM:</strong> {tracking.pickup_address}
                        </div>
                        <div>
                            <strong className="text-[#292929]">TO:</strong> {tracking.dropoff_address}
                        </div>
                    </div>
                )}

                <button
                    type="button"
                    onClick={() => setDetailsOpen(!detailsOpen)}
                    className="w-full pt-2 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500"
                >
                    <span className="flex items-center gap-2 font-medium text-[#292929]">
                        <Package className="w-4 h-4 text-gray-400" />
                        Delivery &bull; {tracking.vehicle_category?.name}
                    </span>
                    <span className="flex items-center gap-1 font-semibold">
                        {tracking.total_distance_km} km &bull; ~{tracking.estimated_duration_min} mins
                        {detailsOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                    </span>
                </button>
            </div>
        </div>
    );
}
