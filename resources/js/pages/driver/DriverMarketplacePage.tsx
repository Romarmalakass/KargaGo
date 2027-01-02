import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, MapPin, Package, RefreshCw } from 'lucide-react';
import api from '@/lib/api';
import { getEcho } from '@/lib/echo';
import DriverShell from '@/components/DriverShell';
import MapCanvas from '@/components/MapCanvas';
import { useAuthStore } from '@/stores/authStore';
import { Booking } from '@/types/logistics';

interface DriverOfferItem {
    id: number;
    booking_id: number;
    distance_to_pickup_km: number;
    expires_at?: string | null;
    booking: Booking;
}

export default function DriverMarketplacePage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const [offers, setOffers] = useState<DriverOfferItem[]>([]);
    const [available, setAvailable] = useState<Array<Booking & { distance_to_pickup_km?: number }>>([]);
    const [isOnline, setIsOnline] = useState(false);
    const [verified, setVerified] = useState(true);
    const [previewBooking, setPreviewBooking] = useState<Booking | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = async () => {
        try {
            const res = await api.get('/driver/marketplace');
            setOffers(res.data.offers || []);
            setAvailable(res.data.available_orders || []);
            setIsOnline(Boolean(res.data.is_online));
            setVerified(Boolean(res.data.verified));
        } catch {
            // handled
        }
    };

    useEffect(() => {
        load();
        const timer = setInterval(load, 4000);
        const echo = getEcho();
        const driverProfileId = (user as any)?.driver_profile?.id;
        if (echo && driverProfileId) {
            const ch = echo.private(`driver.${driverProfileId}`);
            ch.listen('.driver.offer.created', () => load());
            return () => {
                clearInterval(timer);
                echo.leave(`driver.${driverProfileId}`);
            };
        }
        return () => clearInterval(timer);
    }, [user]);

    const handleAccept = async (bookingId: number) => {
        setError(null);
        setBusyId(bookingId);
        try {
            if (!isOnline) {
                await api.post('/driver/availability', {
                    is_online: true,
                    latitude: 14.5566,
                    longitude: 121.0235,
                });
                setIsOnline(true);
            }
            await api.post(`/driver/bookings/${bookingId}/accept`);
            navigate(`/driver/active/${bookingId}`);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Unable to accept booking.');
            load();
        } finally {
            setBusyId(null);
        }
    };

    const handleReject = async (offerId: number) => {
        await api.post(`/driver/offers/${offerId}/reject`, { reason: 'Driver unavailable' });
        load();
    };

    const renderOrderCard = (b: Booking, offerId?: number, distToPickup?: number | null) => {
        const driverEarnings = b.fare_breakdown?.driver_earnings_amount ?? b.total_amount;
        const pkg = b.items?.[0];
        return (
            <div key={`${offerId ? 'offer-' + offerId : 'avail-' + b.id}`} className="p-4 rounded-2xl border border-gray-200 bg-white space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-[#292929]">{b.tracking_number}</span>
                        {offerId && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FF6B00] text-white text-[10px] font-bold animate-pulse">
                                DIRECT OFFER
                            </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-[#F7F7F7] text-[10px] font-bold uppercase text-gray-600">
                            {b.payment_method}
                        </span>
                    </div>
                    <div className="text-right">
                        <div className="text-[10px] text-gray-400 font-semibold">Est. Driver Payout</div>
                        <div className="font-display font-extrabold text-base text-[#FF6B00]">
                            ₱{Number(driverEarnings).toFixed(2)}
                        </div>
                    </div>
                </div>

                <div className="text-xs space-y-1.5 bg-[#F7F7F7] p-3 rounded-xl">
                    <div className="flex items-start gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#FF6B00] mt-1 shrink-0" />
                        <span>{b.pickup_address}</span>
                    </div>
                    <div className="flex items-start gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#292929] mt-1 shrink-0" />
                        <span>{b.dropoff_address}</span>
                    </div>
                </div>

                <div className="flex flex-wrap gap-3 text-[11px] text-gray-500 font-semibold">
                    <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-[#FF6B00]" /> {b.total_distance_km} km route</span>
                    <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> ~{b.estimated_duration_min} mins</span>
                    {distToPickup != null && <span>{Number(distToPickup).toFixed(1)} km away</span>}
                </div>

                {pkg && (
                    <div className="text-xs text-gray-600 flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-[#FF6B00]" />
                        <span>{pkg.description} ({pkg.estimated_weight_kg} kg){pkg.is_fragile ? ' • FRAGILE' : ''}</span>
                    </div>
                )}

                {b.driver_remarks && (
                    <div className="text-xs text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl">
                        Note: {b.driver_remarks}
                    </div>
                )}

                <div className="flex gap-2 pt-1">
                    <button
                        type="button"
                        onClick={() => setPreviewBooking(b)}
                        className="px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-700"
                    >
                        Map
                    </button>
                    {offerId && (
                        <button
                            type="button"
                            onClick={() => handleReject(offerId)}
                            className="px-3 py-2.5 rounded-xl border border-red-200 text-xs font-bold text-red-600"
                        >
                            Reject
                        </button>
                    )}
                    <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => handleAccept(b.id)}
                        className="flex-1 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85E00] text-white text-xs font-bold disabled:opacity-50"
                    >
                        {busyId === b.id ? 'Locking Order...' : 'Accept Order'}
                    </button>
                </div>
            </div>
        );
    };

    return (
        <DriverShell>
            <header className="px-4 py-4 bg-white border-b border-gray-100 flex items-center justify-between sticky top-0 z-20">
                <div>
                    <h1 className="font-display font-bold text-xl">Order Marketplace</h1>
                    <p className="text-xs text-gray-500">
                        {!verified
                            ? 'Account verification pending'
                            : isOnline
                            ? 'Live delivery requests matching your vehicle'
                            : 'Switch Online on Home tab to see open orders'}
                    </p>
                </div>
                <button type="button" onClick={load} className="p-2 rounded-xl bg-[#F7F7F7] text-[#FF6B00]">
                    <RefreshCw className="w-4 h-4" />
                </button>
            </header>

            <div className="p-4 space-y-4">
                {error && (
                    <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                        {error}
                    </div>
                )}

                {!isOnline && verified && (
                    <div className="p-3.5 rounded-2xl bg-[#FFF3EB] border border-[#FFD5B8] flex items-center justify-between gap-3">
                        <div className="text-xs font-semibold text-[#292929]">
                            You are currently <span className="font-bold text-[#FF6B00]">OFFLINE</span>. Go online to accept orders.
                        </div>
                        <button
                            type="button"
                            onClick={async () => {
                                await api.post('/driver/availability', {
                                    is_online: true,
                                    latitude: 14.5566,
                                    longitude: 121.0235,
                                });
                                load();
                            }}
                            className="shrink-0 px-3.5 py-2 rounded-xl bg-[#FF6B00] text-white text-xs font-bold"
                        >
                            Go Online
                        </button>
                    </div>
                )}

                {offers.length > 0 && (
                    <div className="space-y-3">
                        <div className="text-xs font-bold uppercase text-[#FF6B00]">Assigned Offers ({offers.length})</div>
                        {offers.map((o) => renderOrderCard(o.booking, o.id, o.distance_to_pickup_km))}
                    </div>
                )}

                <div className="space-y-3">
                    <div className="text-xs font-bold uppercase text-gray-400">Available Marketplace ({available.length})</div>
                    {available.length === 0 ? (
                        <div className="p-8 rounded-3xl bg-[#F7F7F7] text-center text-xs text-gray-500">
                            No open requests right now. New bookings appear here automatically.
                        </div>
                    ) : (
                        available.map((b) => renderOrderCard(b, undefined, b.distance_to_pickup_km))
                    )}
                </div>
            </div>

            {previewBooking && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden">
                        <div className="p-4 flex items-center justify-between border-b border-gray-100">
                            <span className="font-bold text-sm">{previewBooking.tracking_number} Route</span>
                            <button type="button" onClick={() => setPreviewBooking(null)} className="text-xs font-bold text-[#FF6B00]">
                                Close
                            </button>
                        </div>
                        <div className="h-72">
                            <MapCanvas
                                markers={[
                                    { id: 'p', lat: Number(previewBooking.pickup_lat), lng: Number(previewBooking.pickup_lng), label: previewBooking.pickup_address, type: 'pickup' },
                                    { id: 'd', lat: Number(previewBooking.dropoff_lat), lng: Number(previewBooking.dropoff_lng), label: previewBooking.dropoff_address, type: 'dropoff' },
                                ]}
                            />
                        </div>
                    </div>
                </div>
            )}
        </DriverShell>
    );
}
