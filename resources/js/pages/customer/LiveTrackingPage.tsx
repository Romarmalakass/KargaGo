import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { useNavigate, useParams } from 'react-router-dom';
import {
    CheckCircle2,
    ChevronLeft,
    ChevronUp,
    Copy,
    LocateFixed,
    MessageSquare,
    MoreHorizontal,
    Navigation,
    Package,
    Phone,
    Plus,
    Share2,
    Star,
    X,
    Zap,
} from 'lucide-react';
import api from '@/lib/api';
import { getEcho } from '@/lib/echo';
import { fetchDrivingRoute } from '@/lib/route';
import CustomerShell from '@/components/CustomerShell';
import MapCanvas, { MapMarkerPoint } from '@/components/MapCanvas';
import { Booking } from '@/types/logistics';

export default function LiveTrackingPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [booking, setBooking] = useState<Booking | null>(null);
    const [loading, setLoading] = useState(true);
    const [driverCoords, setDriverCoords] = useState<{ lat: number; lng: number } | null>(null);
    const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
    const [menuOpen, setMenuOpen] = useState(false);
    const [copiedBanner, setCopiedBanner] = useState(false);
    const [simulating, setSimulating] = useState(false);

    const [cancelOpen, setCancelOpen] = useState(false);
    const [cancelReason, setCancelReason] = useState('Changed my mind');

    const [chatOpen, setChatOpen] = useState(false);
    const [messages, setMessages] = useState<Array<{ id: number; sender_role: string; body: string; created_at: string }>>([]);
    const [chatText, setChatText] = useState('');

    const [ratingValue, setRatingValue] = useState(5);
    const [ratingComment, setRatingComment] = useState('');
    const [ratingSaved, setRatingSaved] = useState(false);

    const fetchBooking = async () => {
        if (!id) return;
        try {
            const res = await api.get(`/customer/bookings/${id}`);
            const b: Booking = res.data.booking;
            setBooking(b);
            const lat = b.driver?.driver_profile?.current_lat;
            const lng = b.driver?.driver_profile?.current_lng;
            if (lat && lng) {
                setDriverCoords({ lat: Number(lat), lng: Number(lng) });
            }
        } catch {
            // handled
        } finally {
            setLoading(false);
        }
    };

    const fetchChat = async () => {
        if (!id) return;
        try {
            const res = await api.get(`/bookings/${id}/messages`);
            setMessages(res.data.messages || []);
        } catch {
            // handled
        }
    };

    useEffect(() => {
        fetchBooking();
        const interval = setInterval(fetchBooking, 6000);

        const echo = getEcho();
        if (echo && id) {
            const channel = echo.private(`booking.${id}`);
            channel.listen('.booking.status.updated', () => fetchBooking());
            channel.listen('.driver.location.updated', (e: { latitude: number; longitude: number }) => {
                setDriverCoords({ lat: Number(e.latitude), lng: Number(e.longitude) });
            });
            channel.listen('.chat.message.sent', () => fetchChat());

            return () => {
                clearInterval(interval);
                echo.leave(`booking.${id}`);
            };
        }

        return () => clearInterval(interval);
    }, [id]);

    useEffect(() => {
        if (chatOpen) fetchChat();
    }, [chatOpen]);

    // Auto-simulate rider movement when user toggles Simulate Rider
    useEffect(() => {
        if (!simulating || !booking?.driver) return;
        const step = () => {
            api.post(`/customer/bookings/${booking.id}/simulate-movement`)
                .then((res) => {
                    setDriverCoords({ lat: Number(res.data.latitude), lng: Number(res.data.longitude) });
                })
                .catch(() => setSimulating(false));
        };
        step();
        const timer = setInterval(step, 2500);
        return () => clearInterval(timer);
    }, [simulating, booking?.id, booking?.driver?.id]);

    const handleShare = () => {
        if (!booking) return;
        const envShareBase = import.meta.env.VITE_PUBLIC_WEB_URL as string | undefined;
        const shareBase =
            envShareBase && envShareBase.trim()
                ? envShareBase
                : Capacitor.isNativePlatform()
                ? 'https://karga-go.vercel.app'
                : window.location.origin;
        const sign = `${booking.id}${booking.tracking_number}`.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
        const shareUrl = `${shareBase.replace(/\/+$/, '')}/share?${encodeURIComponent(booking.tracking_number)}&token=${encodeURIComponent(booking.share_token)}&lang=en_PH&sign=${sign}&source=android`;
        const shareText = `Rider is heading to the destination point. You can track its real-time location here:\n${shareUrl}`;
        navigator.clipboard?.writeText(shareText);
        setCopiedBanner(true);
        setTimeout(() => setCopiedBanner(false), 3000);
    };

    const handleTip = async (amount: number) => {
        if (!booking) return;
        const res = await api.post(`/customer/bookings/${booking.id}/tip`, { amount });
        setBooking(res.data.booking);
    };

    const handleUpgrade = async () => {
        if (!booking) return;
        try {
            const res = await api.post(`/customer/bookings/${booking.id}/upgrade-priority`);
            setBooking(res.data.booking);
        } catch {
            // already priority
        }
    };

    const handleCancel = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!booking) return;
        await api.post(`/customer/bookings/${booking.id}/cancel`, { reason: cancelReason });
        setCancelOpen(false);
        fetchBooking();
    };

    const handleSendChat = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!booking || !chatText.trim()) return;
        await api.post(`/bookings/${booking.id}/messages`, { body: chatText });
        setChatText('');
        fetchChat();
    };

    const handleRate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!booking) return;
        await api.post(`/customer/bookings/${booking.id}/rate`, {
            rating: ratingValue,
            comment: ratingComment,
        });
        setRatingSaved(true);
        fetchBooking();
    };

    const isFindingDriver = !booking?.driver && booking ? ['AVAILABLE', 'OFFER_RECEIVED'].includes(booking.status) : false;
    const isFinished = booking ? (booking.status === 'DELIVERED' || booking.status === 'COMPLETED') : false;
    const goingToDropoff = booking ? ['PACKAGE_PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_DROPOFF'].includes(booking.status) : false;

    useEffect(() => {
        if (!booking) return;
        const toLat = goingToDropoff ? Number(booking.dropoff_lat) : Number(booking.pickup_lat);
        const toLng = goingToDropoff ? Number(booking.dropoff_lng) : Number(booking.pickup_lng);
        const fromLat = driverCoords ? driverCoords.lat : Number(booking.pickup_lat);
        const fromLng = driverCoords ? driverCoords.lng : Number(booking.pickup_lng);
        const destLat = driverCoords ? toLat : Number(booking.dropoff_lat);
        const destLng = driverCoords ? toLng : Number(booking.dropoff_lng);

        fetchDrivingRoute(fromLat, fromLng, destLat, destLng).then(setRouteCoords);
    }, [booking?.id, booking?.status, driverCoords?.lat, driverCoords?.lng, goingToDropoff]);

    if (loading || !booking) {
        return (
            <CustomerShell hideBottomNav>
                <div className="flex-1 flex items-center justify-center text-sm text-gray-500">
                    Loading order tracking...
                </div>
            </CustomerShell>
        );
    }

    // Picture 9: Full-Screen Clean Chat View
    if (chatOpen) {
        return (
            <CustomerShell hideBottomNav>
                <header className="px-4 py-3.5 bg-white border-b border-gray-100 flex items-center justify-between sticky top-0 z-20">
                    <button type="button" onClick={() => setChatOpen(false)} className="p-1 text-[#292929]">
                        <ChevronLeft className="w-6 h-6" />
                    </button>
                    <h1 className="font-display font-bold text-base text-[#292929]">
                        {booking.driver?.name || 'Driver'}
                    </h1>
                    <button type="button" onClick={() => setChatOpen(false)} className="text-sm font-semibold text-[#FF6B00]">
                        route
                    </button>
                </header>

                <div className="flex-1 bg-white p-4 space-y-4 overflow-y-auto">
                    {messages.length === 0 ? (
                        <div className="text-center text-xs text-gray-400 py-10">
                            Start chatting with your KargaGo driver.
                        </div>
                    ) : (
                        messages.map((m) => {
                            const isMine = m.sender_role === 'customer';
                            return (
                                <div key={m.id} className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
                                    {!isMine && (
                                        <div className="w-9 h-9 rounded-full bg-[#FF6B00] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                                            🚚
                                        </div>
                                    )}
                                    <div className="flex items-end gap-1.5 max-w-[75%]">
                                        {isMine && <span className="text-[10px] text-gray-400 mb-1">Read</span>}
                                        <div
                                            className={`px-3.5 py-2.5 rounded-xl text-sm leading-snug ${
                                                isMine
                                                    ? 'bg-[#6398DF] text-white'
                                                    : 'bg-[#EFEFEF] text-[#292929]'
                                            }`}
                                        >
                                            {m.body}
                                        </div>
                                    </div>
                                    {isMine && (
                                        <div className="w-9 h-9 rounded-full bg-[#292929] text-white text-xs font-bold flex items-center justify-center shrink-0">
                                            You
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                <form onSubmit={handleSendChat} className="p-3 bg-white border-t border-gray-200 flex items-center gap-2">
                    <input
                        type="text"
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        placeholder="Enter message here"
                        className="flex-1 text-sm px-2 py-2 focus:outline-none"
                    />
                    <button type="submit" className="p-2 text-[#FF6B00] font-bold text-xs">
                        Send
                    </button>
                    <button type="button" onClick={() => setChatText('On the way po')} className="p-2 text-gray-500">
                        <Plus className="w-5 h-5" />
                    </button>
                </form>
            </CustomerShell>
        );
    }

    const etaMinutes = Math.max(2, booking.estimated_duration_min || 18);

    const markers: MapMarkerPoint[] = isFindingDriver
        ? [
              {
                  id: 'pickup',
                  lat: Number(booking.pickup_lat),
                  lng: Number(booking.pickup_lng),
                  label: booking.pickup_address,
                  type: 'pickup',
              },
          ]
        : [
              {
                  id: 'target',
                  lat: goingToDropoff ? Number(booking.dropoff_lat) : Number(booking.pickup_lat),
                  lng: goingToDropoff ? Number(booking.dropoff_lng) : Number(booking.pickup_lng),
                  label: goingToDropoff ? booking.dropoff_address : booking.pickup_address,
                  type: 'pickup',
                  etaText: `${etaMinutes} min away`,
              },
              ...(driverCoords
                  ? [
                        {
                            id: 'driver',
                            lat: driverCoords.lat,
                            lng: driverCoords.lng,
                            label: booking.driver?.name || 'Driver',
                            type: 'driver' as const,
                        },
                    ]
                  : []),
          ];

    return (
        <CustomerShell hideBottomNav>
            {/* Header (Picture 7 / 8) */}
            <header className="px-4 py-3 bg-white border-b border-gray-100 flex items-center justify-between sticky top-0 z-30">
                <button type="button" onClick={() => navigate('/history')} className="p-1 text-[#292929]">
                    <ChevronLeft className="w-6 h-6" />
                </button>
                <h1 className="font-display font-bold text-base text-[#292929]">
                    {isFindingDriver ? 'Finding a Driver' : isFinished ? 'Delivery Completed' : 'Awaiting Driver'}
                </h1>
                <div className="relative">
                    <button type="button" onClick={() => setMenuOpen(!menuOpen)} className="p-1 text-[#292929]">
                        <MoreHorizontal className="w-6 h-6" />
                    </button>
                    {menuOpen && (
                        <div className="absolute right-0 mt-2 w-52 bg-white rounded-2xl kargago-shadow border border-gray-100 p-2 z-50 text-xs space-y-1">
                            <button
                                type="button"
                                onClick={() => {
                                    handleShare();
                                    setMenuOpen(false);
                                }}
                                className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#FFF3EB] font-semibold flex items-center gap-2"
                            >
                                <Share2 className="w-4 h-4 text-[#FF6B00]" /> Share Tracking Link
                            </button>
                            {booking.driver && !isFinished && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSimulating(!simulating);
                                        setMenuOpen(false);
                                    }}
                                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#FFF3EB] font-semibold flex items-center gap-2"
                                >
                                    <Navigation className="w-4 h-4 text-[#FF6B00]" />
                                    {simulating ? 'Stop Rider Simulation' : 'Simulate Rider Movement'}
                                </button>
                            )}
                            {['AVAILABLE', 'OFFER_RECEIVED', 'ACCEPTED', 'ARRIVING_AT_PICKUP'].includes(booking.status) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCancelOpen(true);
                                        setMenuOpen(false);
                                    }}
                                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-red-50 text-red-600 font-semibold"
                                >
                                    Cancel Order
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </header>

            {copiedBanner && (
                <div className="bg-emerald-600 text-white text-xs font-bold px-4 py-2 text-center flex items-center justify-center gap-2">
                    <Copy className="w-3.5 h-3.5" /> Tracking link copied! Ready to send to family.
                </div>
            )}

            {/* Driver En Route Top Strip (Picture 8) */}
            {!isFindingDriver && booking.driver && (
                <div className="px-4 py-2.5 bg-white border-b border-gray-100 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-start gap-2 min-w-0">
                        <span className="text-[#FF6B00] mt-0.5">&#9432;</span>
                        <span className="text-[#292929] font-medium truncate">
                            {isFinished ? 'Delivered to ' : 'The driver is on the way to '}
                            <span className="text-[#FF6B00] font-bold">
                                {goingToDropoff ? booking.dropoff_address : booking.pickup_address}
                            </span>
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setSimulating(!simulating)}
                        className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-bold transition ${
                            simulating
                                ? 'bg-emerald-600 text-white animate-pulse'
                                : 'bg-[#FFF3EB] text-[#FF6B00] border border-[#FFD5B8]'
                        }`}
                    >
                        {simulating ? 'Simulating...' : 'Simulate Rider'}
                    </button>
                </div>
            )}

            {/* MapLibre GL JS Map */}
            <div className="flex-1 min-h-[360px] relative">
                <div className="absolute inset-0">
                    <MapCanvas
                        center={[Number(booking.pickup_lat), Number(booking.pickup_lng)]}
                        zoom={15}
                        fitBounds={!isFindingDriver}
                        markers={markers}
                        routeCoordinates={routeCoords}
                        showRadar={isFindingDriver}
                        showControls={!isFindingDriver}
                        heightClass="h-full w-full"
                    />
                </div>
                {!isFindingDriver && booking.delivery_otp && !isFinished && (
                    <div className="absolute top-3 left-3 z-20 bg-white/95 px-3 py-1.5 rounded-xl kargago-shadow text-xs font-bold">
                        Drop-off OTP: <span className="text-[#FF6B00]">{booking.delivery_otp}</span>
                    </div>
                )}
                {!isFindingDriver && (
                    <button
                        type="button"
                        onClick={handleShare}
                        className="absolute bottom-3 left-3 z-20 px-3 py-2 rounded-xl bg-white kargago-shadow text-xs font-bold text-[#FF6B00] flex items-center gap-1.5"
                    >
                        <Share2 className="w-3.5 h-3.5" /> Share Link
                    </button>
                )}
                {!isFindingDriver && (
                    <button
                        type="button"
                        onClick={fetchBooking}
                        className="absolute bottom-3 right-3 z-20 p-2.5 rounded-xl bg-white kargago-shadow text-[#292929]"
                        title="Refresh location"
                    >
                        <LocateFixed className="w-4 h-4" />
                    </button>
                )}
            </div>

            {/* Bottom Sheet: Picture 7 (Finding Driver) vs Picture 8 (Awaiting Driver) */}
            {isFindingDriver ? (
                <div className="-mt-4 relative z-20 bg-white rounded-t-3xl kargago-sheet-shadow px-5 pt-4 pb-3 space-y-4">
                    {booking.service_type !== 'priority' && (
                        <div className="flex items-center justify-between gap-3 pb-3 border-b border-gray-100">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-[#9286A0] flex items-center justify-center shrink-0">
                                    <Zap className="w-5 h-5 text-amber-300 fill-amber-300" />
                                </div>
                                <div className="text-sm font-medium text-[#292929] leading-snug">
                                    Speed up matching by upgrading for ₱{Math.max(50, Math.round(Number(booking.total_amount) * 0.25)).toFixed(2)}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleUpgrade}
                                className="px-5 py-2 rounded-full bg-[#EFEFEF] hover:bg-[#FFF3EB] text-sm font-semibold text-[#292929] shrink-0"
                            >
                                Upgrade
                            </button>
                        </div>
                    )}

                    <div className="flex justify-center -my-1">
                        <ChevronUp className="w-5 h-5 text-gray-300" />
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                        <span className="h-1 rounded-full bg-[#FF6B00]" />
                        <span className="h-1 rounded-full bg-[#FF6B00]/50 animate-pulse" />
                        <span className="h-1 rounded-full bg-gray-200" />
                        <span className="h-1 rounded-full bg-gray-200" />
                    </div>

                    <div className="text-center pt-1">
                        <h2 className="font-display font-bold text-2xl text-[#292929]">Finding nearby drivers</h2>
                        <p className="text-sm text-gray-500 mt-1">Please wait a moment</p>
                    </div>

                    <div className="p-4 rounded-2xl border border-gray-200 space-y-3">
                        <div className="text-sm font-medium text-[#292929] flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center">₱</span>
                            Add a driver tip to attract more drivers
                        </div>
                        <div className="grid grid-cols-3 gap-2.5">
                            {[50, 100, 150].map((amt) => (
                                <button
                                    key={amt}
                                    type="button"
                                    onClick={() => handleTip(amt)}
                                    className="py-2.5 rounded-full border border-gray-300 hover:border-[#FF6B00] hover:bg-[#FFF3EB] text-sm font-semibold text-[#292929]"
                                >
                                    + ₱{amt}.00
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-t-2xl border border-b-0 border-gray-200 px-4 py-3 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-gray-600">
                            <span className="flex items-center gap-2 font-medium">
                                <Package className="w-4 h-4 text-gray-400" />
                                Delivery &bull; {booking.vehicle_category?.name}
                            </span>
                            <span className="font-bold text-[#292929]">₱{Number(booking.total_amount).toFixed(2)}</span>
                        </div>
                        <div className="text-xs text-gray-500 pl-6">
                            Today {new Date(booking.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="bg-white rounded-t-3xl kargago-sheet-shadow p-5 space-y-4">
                    {booking.driver && (
                        <>
                            <div className="flex items-center justify-between gap-3">
                                <div className="space-y-1">
                                    <h2 className="font-display font-extrabold text-base uppercase text-[#292929]">
                                        {booking.driver.name}
                                    </h2>
                                    <div>
                                        <span className="inline-block px-2.5 py-0.5 rounded bg-[#F7F7F7] border border-gray-200 text-xs font-extrabold text-[#292929]">
                                            {booking.driver.driver_profile?.primary_vehicle?.plate_number || 'KG-RIDER'}
                                        </span>
                                    </div>
                                    <div className="text-xs text-gray-500">{booking.vehicle_category?.name}</div>
                                </div>

                                <div className="relative flex items-center">
                                    <div className="w-14 h-14 rounded-full bg-[#FF6B00] text-white font-bold flex items-center justify-center border-2 border-white shadow overflow-hidden z-10">
                                        {booking.driver.avatar_url ? (
                                            <img src={booking.driver.avatar_url} alt={booking.driver.name} className="w-full h-full object-cover" />
                                        ) : (
                                            booking.driver.name.charAt(0)
                                        )}
                                    </div>
                                    <div className="w-14 h-14 -ml-3 rounded-full bg-[#F7F7F7] border-2 border-white shadow flex items-center justify-center text-xl overflow-hidden">
                                        {booking.driver.driver_profile?.primary_vehicle?.photo_url ? (
                                            <img
                                                src={booking.driver.driver_profile.primary_vehicle.photo_url}
                                                alt="Driver vehicle"
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            '🛵'
                                        )}
                                    </div>
                                    <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 px-2 py-0.5 rounded-full bg-white shadow text-[11px] font-bold flex items-center gap-1">
                                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                        {Number(booking.driver.driver_profile?.rating || 5).toFixed(1)}
                                    </div>
                                </div>
                            </div>

                            <div className="text-center text-xs text-gray-400 pt-1">
                                Confirm driver details before order begins
                            </div>

                            {/* Split Chat & Auto-Call Buttons (Picture 8) */}
                            <div className="grid grid-cols-2 border-t border-b border-gray-100 divide-x divide-gray-100">
                                <button
                                    type="button"
                                    onClick={() => setChatOpen(true)}
                                    className="py-3 flex items-center justify-center gap-2 text-sm font-bold text-[#292929] hover:text-[#FF6B00]"
                                >
                                    <MessageSquare className="w-4 h-4 text-gray-500" />
                                    Chat
                                </button>
                                <a
                                    href={`tel:${booking.driver.phone || ''}`}
                                    className="py-3 flex items-center justify-center gap-2 text-sm font-bold text-[#292929] hover:text-[#FF6B00]"
                                >
                                    <Phone className="w-4 h-4 text-gray-500" />
                                    Call
                                </a>
                            </div>
                        </>
                    )}

                    {/* POD & Rating when completed */}
                    {(booking.pickup_proof || booking.delivery_proof) && (
                        <div className="grid grid-cols-2 gap-2.5">
                            {booking.pickup_proof && (
                                <div className="p-2.5 rounded-xl bg-[#F7F7F7] text-xs">
                                    <div className="font-bold mb-1">Pickup Proof</div>
                                    <img src={booking.pickup_proof.photo_url} alt="Pickup" className="w-full h-20 object-cover rounded-lg" />
                                </div>
                            )}
                            {booking.delivery_proof && (
                                <div className="p-2.5 rounded-xl bg-emerald-50 text-xs">
                                    <div className="font-bold text-emerald-700 mb-1">Received: {booking.delivery_proof.receiver_name}</div>
                                    <img src={booking.delivery_proof.photo_url} alt="Delivery" className="w-full h-20 object-cover rounded-lg" />
                                </div>
                            )}
                        </div>
                    )}

                    {isFinished && !booking.rating && !ratingSaved && booking.driver && (
                        <form onSubmit={handleRate} className="p-3.5 rounded-2xl bg-[#FFF3EB] border border-[#FFD5B8] space-y-2">
                            <div className="text-xs font-bold">Rate your driver</div>
                            <div className="flex gap-1.5">
                                {[1, 2, 3, 4, 5].map((star) => (
                                    <button key={star} type="button" onClick={() => setRatingValue(star)}>
                                        <Star className={`w-5 h-5 ${star <= ratingValue ? 'fill-[#FF6B00] text-[#FF6B00]' : 'text-gray-300'}`} />
                                    </button>
                                ))}
                            </div>
                            <input
                                type="text"
                                value={ratingComment}
                                onChange={(e) => setRatingComment(e.target.value)}
                                placeholder="Comment..."
                                className="w-full bg-white rounded-xl px-3 py-2 text-xs border"
                            />
                            <button type="submit" className="w-full py-2 rounded-xl bg-[#FF6B00] text-white text-xs font-bold">
                                Submit Rating
                            </button>
                        </form>
                    )}

                    {booking.rating && (
                        <div className="text-xs text-emerald-700 font-bold flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" /> Rated {booking.rating.rating}/5 stars
                        </div>
                    )}

                    <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>Delivery &bull; {booking.vehicle_category?.name}</span>
                        <span className="font-bold text-[#292929]">₱{Number(booking.total_amount).toFixed(2)}</span>
                    </div>
                </div>
            )}

            {cancelOpen && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
                    <form onSubmit={handleCancel} className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4">
                        <div className="flex justify-between items-center">
                            <h3 className="font-display font-bold text-lg">Cancel Order?</h3>
                            <button type="button" onClick={() => setCancelOpen(false)}><X className="w-5 h-5 text-gray-400" /></button>
                        </div>
                        <select value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className="w-full bg-[#F7F7F7] rounded-xl px-3 py-3 text-sm border">
                            <option>Changed my mind</option>
                            <option>Booked wrong vehicle</option>
                            <option>Taking too long to match</option>
                        </select>
                        <button type="submit" className="w-full py-3 rounded-xl bg-red-600 text-white font-bold text-sm">
                            Confirm Cancellation
                        </button>
                    </form>
                </div>
            )}
        </CustomerShell>
    );
}
