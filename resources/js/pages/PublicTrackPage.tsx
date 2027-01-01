import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Phone, Star } from 'lucide-react';
import api from '@/lib/api';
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
        rating: number;
        current_lat?: number | null;
        current_lng?: number | null;
        vehicle?: { make: string; model: string; plate_number: string } | null;
    } | null;
}

export default function PublicTrackPage() {
    const { shareToken } = useParams<{ shareToken: string }>();
    const [tracking, setTracking] = useState<PublicTrackingData | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        const load = () => {
            api.get(`/track/${shareToken}`)
                .then((res) => setTracking(res.data.tracking))
                .catch(() => setError(true));
        };
        load();
        const timer = setInterval(load, 4000);
        return () => clearInterval(timer);
    }, [shareToken]);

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

    const markers: MapMarkerPoint[] = [
        { id: 'p', lat: tracking.pickup_lat, lng: tracking.pickup_lng, label: tracking.pickup_address, type: 'pickup' },
        {
            id: 'd',
            lat: tracking.dropoff_lat,
            lng: tracking.dropoff_lng,
            label: tracking.dropoff_address,
            type: 'dropoff',
            etaText: `${tracking.estimated_duration_min || 15} min away`,
        },
        ...(tracking.driver?.current_lat && tracking.driver?.current_lng
            ? [
                  {
                      id: 'drv',
                      lat: tracking.driver.current_lat,
                      lng: tracking.driver.current_lng,
                      label: tracking.driver.name,
                      type: 'driver' as const,
                  },
              ]
            : []),
    ];

    return (
        <div className="min-h-screen bg-[#F7F7F7] max-w-xl mx-auto flex flex-col bg-white shadow-xl">
            <header className="px-4 py-3.5 bg-[#FF6B00] text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-white text-[#FF6B00] font-extrabold flex items-center justify-center">K</div>
                    <div>
                        <div className="text-xs font-bold">{tracking.tracking_number}</div>
                        <div className="text-sm font-bold">{tracking.status.replaceAll('_', ' ')}</div>
                    </div>
                </div>
                <span className="text-xs font-bold bg-white/20 px-2.5 py-1 rounded-full">{tracking.vehicle_category?.name}</span>
            </header>

            <div className="flex-1 min-h-[340px]">
                <MapCanvas markers={markers} heightClass="h-full w-full" />
            </div>

            <div className="p-5 bg-white rounded-t-3xl kargago-sheet-shadow space-y-4">
                {tracking.driver ? (
                    <div className="flex items-center justify-between">
                        <div>
                            <div className="font-display font-extrabold text-base uppercase text-[#292929]">
                                {tracking.driver.name}
                            </div>
                            <span className="inline-block mt-1 px-2.5 py-0.5 rounded bg-[#F7F7F7] border text-xs font-bold">
                                {tracking.driver.vehicle?.plate_number || 'KARGAGO'}
                            </span>
                            <div className="text-xs text-gray-500 mt-1">
                                {tracking.driver.vehicle?.make} {tracking.driver.vehicle?.model}
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="px-2.5 py-1 rounded-full bg-[#FFF3EB] text-xs font-bold flex items-center gap-1">
                                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                {Number(tracking.driver.rating || 5).toFixed(1)}
                            </span>
                        </div>
                    </div>
                ) : (
                    <div className="p-3 rounded-2xl bg-[#FFF3EB] text-xs font-bold text-[#FF6B00]">
                        Matching nearest courier for this delivery...
                    </div>
                )}

                <div className="p-4 rounded-2xl bg-[#F7F7F7] space-y-2 text-xs">
                    <div><strong className="text-[#FF6B00]">FROM:</strong> {tracking.pickup_address}</div>
                    <div><strong className="text-[#292929]">TO:</strong> {tracking.dropoff_address}</div>
                    <div className="pt-2 border-t border-gray-200 flex justify-between font-semibold text-gray-500">
                        <span>Distance: {tracking.total_distance_km} km</span>
                        <span>Est. Duration: ~{tracking.estimated_duration_min} mins</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
