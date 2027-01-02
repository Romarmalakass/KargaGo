import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
    Camera,
    CheckCircle2,
    ChevronLeft,
    MapPin,
    MessageSquare,
    Navigation,
    Phone,
    Send,
    ShieldCheck,
} from 'lucide-react';
import api from '@/lib/api';
import { getEcho } from '@/lib/echo';
import { fetchDrivingRoute } from '@/lib/route';
import DriverShell from '@/components/DriverShell';
import MapCanvas, { MapMarkerPoint } from '@/components/MapCanvas';
import { Booking } from '@/types/logistics';

const QUICK_REPLIES = [
    'On the way na po',
    'Nasa pickup na po',
    'Nakuha ko na po package',
    'Nasa drop-off na po',
];

const PROGRESS_STEPS = [
    { key: 'ACCEPTED', label: 'Accepted' },
    { key: 'ARRIVING_AT_PICKUP', label: 'To Pickup' },
    { key: 'ARRIVED_AT_PICKUP', label: 'At Pickup' },
    { key: 'PACKAGE_PICKED_UP', label: 'Picked Up' },
    { key: 'IN_TRANSIT', label: 'In Transit' },
    { key: 'ARRIVED_AT_DROPOFF', label: 'At Drop-off' },
    { key: 'DELIVERED', label: 'Delivered' },
];

export default function DriverActiveDeliveryPage() {
    const { id } = useParams<{ id?: string }>();
    const [searchParams, setSearchParams] = useSearchParams();
    const [booking, setBooking] = useState<Booking | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [simulating, setSimulating] = useState(false);
    const [driverPos, setDriverPos] = useState<{ lat: number; lng: number } | null>(null);
    const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);

    // Pickup proof state
    const [senderConfirmed, setSenderConfirmed] = useState(true);
    const [packageConfirmed, setPackageConfirmed] = useState(true);
    const [senderName, setSenderName] = useState('');
    const [pickupPhoto, setPickupPhoto] = useState<File | null>(null);

    // Delivery proof state
    const [receiverName, setReceiverName] = useState('');
    const [deliveryOtp, setDeliveryOtp] = useState('');
    const [deliveryPhoto, setDeliveryPhoto] = useState<File | null>(null);
    const [signatureData, setSignatureData] = useState<string>('');
    const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const [drawing, setDrawing] = useState(false);

    // Chat state
    const [chatOpen, setChatOpen] = useState(() => searchParams.get('chat') === '1');
    const [messages, setMessages] = useState<Array<{ id: number; sender_role: string; body: string; created_at?: string }>>([]);
    const [chatText, setChatText] = useState('');
    const [sendingChat, setSendingChat] = useState(false);
    const [chatError, setChatError] = useState<string | null>(null);
    const chatBottomRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (searchParams.get('chat') === '1') {
            setChatOpen(true);
        }
    }, [searchParams]);

    const loadBooking = async () => {
        try {
            if (id) {
                const res = await api.get(`/driver/bookings/${id}`);
                setBooking(res.data.booking);
                setSenderName(res.data.booking.pickup_contact_name || '');
                setReceiverName(res.data.booking.dropoff_contact_name || '');
            } else {
                const res = await api.get('/driver/dashboard');
                const first = res.data.active_deliveries?.[0] || null;
                setBooking(first);
                if (first) {
                    setSenderName(first.pickup_contact_name || '');
                    setReceiverName(first.dropoff_contact_name || '');
                }
            }
        } catch {
            // ignore
        } finally {
            setLoading(false);
        }
    };

    const loadMessages = async (bookingId: number) => {
        try {
            const res = await api.get(`/bookings/${bookingId}/messages`);
            setMessages(res.data.messages || []);
        } catch {
            // ignore
        }
    };

    useEffect(() => {
        loadBooking();
    }, [id]);

    useEffect(() => {
        if (!booking) return;
        loadMessages(booking.id);

        // Fallback polling for incoming customer messages even if WebSocket is unavailable
        const poll = setInterval(() => loadMessages(booking.id), 4000);

        const echo = getEcho();
        if (!echo) {
            return () => clearInterval(poll);
        }
        const ch = echo.private(`booking.${booking.id}`);
        ch.listen('.chat.message.sent', () => loadMessages(booking.id));
        return () => {
            clearInterval(poll);
            echo.leave(`booking.${booking.id}`);
        };
    }, [booking?.id]);

    useEffect(() => {
        if (chatOpen) {
            chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages.length, chatOpen]);

    // Driver-side route polyline & movement simulator toward pickup or dropoff
    useEffect(() => {
        if (!booking) return;
        const toPickup = ['ACCEPTED', 'ARRIVING_AT_PICKUP', 'ARRIVED_AT_PICKUP'].includes(booking.status);
        const targetLat = toPickup ? Number(booking.pickup_lat) : Number(booking.dropoff_lat);
        const targetLng = toPickup ? Number(booking.pickup_lng) : Number(booking.dropoff_lng);
        const startLat = driverPos?.lat ?? (Number(booking.driver?.driver_profile?.current_lat) || targetLat - 0.015);
        const startLng = driverPos?.lng ?? (Number(booking.driver?.driver_profile?.current_lng) || targetLng - 0.012);

        if (!driverPos) {
            setDriverPos({ lat: startLat, lng: startLng });
        }
        fetchDrivingRoute(startLat, startLng, targetLat, targetLng).then(setRouteCoords);
    }, [booking?.id, booking?.status, driverPos?.lat, driverPos?.lng]);

    useEffect(() => {
        if (!simulating || !booking) return;
        const toPickup = ['ACCEPTED', 'ARRIVING_AT_PICKUP', 'ARRIVED_AT_PICKUP'].includes(booking.status);
        const targetLat = toPickup ? Number(booking.pickup_lat) : Number(booking.dropoff_lat);
        const targetLng = toPickup ? Number(booking.pickup_lng) : Number(booking.dropoff_lng);

        const step = () => {
            setDriverPos((prev) => {
                const curLat = prev?.lat ?? targetLat - 0.018;
                const curLng = prev?.lng ?? targetLng - 0.015;
                const nextLat = Number((curLat + (targetLat - curLat) * 0.22).toFixed(7));
                const nextLng = Number((curLng + (targetLng - curLng) * 0.22).toFixed(7));

                api.post('/driver/location', {
                    booking_id: booking.id,
                    latitude: nextLat,
                    longitude: nextLng,
                    speed_kph: 34,
                }).catch(() => {});

                return { lat: nextLat, lng: nextLng };
            });
        };

        step();
        const timer = setInterval(step, 2500);
        return () => clearInterval(timer);
    }, [simulating, booking?.id, booking?.status]);

    const transitionStatus = async (status: string, notes?: string) => {
        if (!booking) return;
        setError(null);
        setBusy(true);
        try {
            const res = await api.post(`/driver/bookings/${booking.id}/status`, { status, notes });
            setBooking(res.data.booking);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Status update failed.');
        } finally {
            setBusy(false);
        }
    };

    const handlePickupProof = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!booking) return;
        setError(null);
        setBusy(true);
        try {
            const form = new FormData();
            form.append('sender_confirmed', senderConfirmed ? '1' : '0');
            form.append('package_confirmed', packageConfirmed ? '1' : '0');
            form.append('sender_name', senderName);
            if (pickupPhoto) form.append('photo', pickupPhoto);
            const res = await api.post(`/driver/bookings/${booking.id}/pickup-proof`, form, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setBooking(res.data.booking);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Pickup confirmation failed.');
        } finally {
            setBusy(false);
        }
    };

    const handleDeliveryProof = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!booking) return;
        setError(null);
        setBusy(true);
        try {
            const form = new FormData();
            form.append('receiver_name', receiverName);
            if (deliveryOtp) form.append('delivery_otp', deliveryOtp);
            if (deliveryPhoto) form.append('photo', deliveryPhoto);
            if (signatureData) form.append('signature_data', signatureData);
            const res = await api.post(`/driver/bookings/${booking.id}/delivery-proof`, form, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setBooking(res.data.booking);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Delivery confirmation failed.');
        } finally {
            setBusy(false);
        }
    };

    const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const canvas = sigCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const rect = canvas.getBoundingClientRect();
        ctx.beginPath();
        ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
        setDrawing(true);
    };

    const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!drawing || !sigCanvasRef.current) return;
        const canvas = sigCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const rect = canvas.getBoundingClientRect();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#292929';
        ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
        ctx.stroke();
    };

    const endDraw = () => {
        setDrawing(false);
        if (sigCanvasRef.current) {
            setSignatureData(sigCanvasRef.current.toDataURL('image/png'));
        }
    };

    const sendChat = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!booking || !chatText.trim() || sendingChat) return;
        setChatError(null);
        setSendingChat(true);
        try {
            await api.post(`/bookings/${booking.id}/messages`, { body: chatText.trim() });
            setChatText('');
            await loadMessages(booking.id);
        } catch (err: any) {
            setChatError(err?.response?.data?.message || 'Could not send message. Please try again.');
        } finally {
            setSendingChat(false);
        }
    };

    const sendQuickReply = async (text: string) => {
        if (!booking || sendingChat) return;
        setChatError(null);
        setSendingChat(true);
        try {
            await api.post(`/bookings/${booking.id}/messages`, { body: text });
            await loadMessages(booking.id);
        } catch (err: any) {
            setChatError(err?.response?.data?.message || 'Could not send reply.');
        } finally {
            setSendingChat(false);
        }
    };

    if (loading) {
        return (
            <DriverShell>
                <div className="flex-1 flex items-center justify-center text-xs text-gray-500">Loading active delivery...</div>
            </DriverShell>
        );
    }

    if (!booking) {
        return (
            <DriverShell>
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                    <Navigation className="w-12 h-12 text-[#FF6B00]" />
                    <div className="font-bold text-base">No Active Delivery</div>
                    <p className="text-xs text-gray-500 max-w-xs">Accept a booking from the Orders tab to begin navigation and chat with customers.</p>
                    <Link to="/driver/marketplace" className="px-5 py-2.5 rounded-2xl bg-[#FF6B00] text-white text-xs font-bold">
                        Browse Available Orders
                    </Link>
                </div>
            </DriverShell>
        );
    }

    const customerMessages = messages.filter((m) => m.sender_role === 'customer');
    const lastCustomerMessage = customerMessages[customerMessages.length - 1];
    const goingToPickup = ['ACCEPTED', 'ARRIVING_AT_PICKUP', 'ARRIVED_AT_PICKUP'].includes(booking.status);
    const activeTargetAddress = goingToPickup ? booking.pickup_address : booking.dropoff_address;
    const activeTargetCoords = goingToPickup ? `${booking.pickup_lat},${booking.pickup_lng}` : `${booking.dropoff_lat},${booking.dropoff_lng}`;
    const customerPhone = booking.customer?.phone || booking.pickup_contact_phone || booking.dropoff_contact_phone;
    const currentStepIdx = PROGRESS_STEPS.findIndex((s) => s.key === booking.status);

    // Full-screen clean Chat View (matching customer chat UI, pinned bottom input bar)
    if (chatOpen) {
        const closeChat = () => {
            setChatOpen(false);
            if (searchParams.get('chat')) {
                searchParams.delete('chat');
                setSearchParams(searchParams, { replace: true });
            }
        };

        return (
            <div className="h-[100dvh] bg-white flex flex-col max-w-2xl mx-auto overflow-hidden">
                <header className="px-4 py-3.5 bg-white border-b border-gray-100 flex items-center justify-between shrink-0 z-20">
                    <button type="button" onClick={closeChat} className="p-1 text-[#292929]">
                        <ChevronLeft className="w-6 h-6" />
                    </button>
                    <div className="text-center">
                        <h1 className="font-display font-bold text-base text-[#292929]">
                            {booking.customer?.name || booking.pickup_contact_name || 'Customer'}
                        </h1>
                        <div className="text-[11px] text-gray-400 font-medium">{booking.tracking_number}</div>
                    </div>
                    <button type="button" onClick={closeChat} className="text-sm font-bold text-[#FF6B00]">
                        Delivery
                    </button>
                </header>

                <div className="flex-1 bg-white p-4 space-y-4 overflow-y-auto">
                    {messages.length === 0 ? (
                        <div className="text-center text-xs text-gray-400 py-12">
                            Send a message or tap a quick reply below to update the customer.
                        </div>
                    ) : (
                        messages.map((m) => {
                            const isMine = m.sender_role === 'driver';
                            return (
                                <div key={m.id} className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
                                    {!isMine && (
                                        <div className="w-9 h-9 rounded-full bg-[#292929] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                                            {(booking.customer?.name || 'C').charAt(0)}
                                        </div>
                                    )}
                                    <div className="flex items-end gap-1.5 max-w-[75%]">
                                        {isMine && <span className="text-[10px] text-gray-400 mb-1">Sent</span>}
                                        <div
                                            className={`px-3.5 py-2.5 rounded-xl text-sm leading-snug ${
                                                isMine ? 'bg-[#6398DF] text-white' : 'bg-[#EFEFEF] text-[#292929]'
                                            }`}
                                        >
                                            {m.body}
                                        </div>
                                    </div>
                                    {isMine && (
                                        <div className="w-9 h-9 rounded-full bg-[#FF6B00] text-white text-xs font-bold flex items-center justify-center shrink-0">
                                            You
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                    <div ref={chatBottomRef} />
                </div>

                {chatError && (
                    <div className="px-4 py-2 bg-red-50 border-t border-red-200 text-xs font-semibold text-red-700 shrink-0">
                        {chatError}
                    </div>
                )}

                {/* One-tap quick replies for riders */}
                <div className="px-3 py-2 bg-[#F7F7F7] border-t border-gray-100 flex gap-2 overflow-x-auto no-scrollbar shrink-0">
                    {QUICK_REPLIES.map((qr) => (
                        <button
                            key={qr}
                            type="button"
                            disabled={sendingChat}
                            onClick={() => sendQuickReply(qr)}
                            className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-semibold text-[#292929] hover:border-[#FF6B00] hover:text-[#FF6B00]"
                        >
                            {qr}
                        </button>
                    ))}
                </div>

                <form onSubmit={sendChat} className="p-3 bg-white border-t border-gray-200 flex items-center gap-2 shrink-0">
                    <input
                        type="text"
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        placeholder="Type reply to customer..."
                        className="flex-1 bg-[#F7F7F7] rounded-full px-4 py-2.5 text-sm focus:outline-none"
                    />
                    <button
                        type="submit"
                        disabled={!chatText.trim() || sendingChat}
                        className="px-4 py-2.5 rounded-full bg-[#FF6B00] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                    >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sendingChat ? '...' : 'Send'}</span>
                    </button>
                </form>
            </div>
        );
    }

    const markers: MapMarkerPoint[] = [
        { id: 'p', lat: Number(booking.pickup_lat), lng: Number(booking.pickup_lng), label: booking.pickup_address, type: 'pickup' },
        { id: 'd', lat: Number(booking.dropoff_lat), lng: Number(booking.dropoff_lng), label: booking.dropoff_address, type: 'dropoff' },
        ...(driverPos
            ? [{ id: 'drv', lat: driverPos.lat, lng: driverPos.lng, label: 'You (Driver)', type: 'driver' as const }]
            : []),
    ];

    return (
        <DriverShell>
            <header className="px-4 py-3 bg-[#292929] text-white flex items-center justify-between sticky top-0 z-20 gap-2">
                <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#FF6B00]">{booking.tracking_number}</div>
                    <div className="font-bold text-sm truncate">{booking.status.replaceAll('_', ' ')}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => {
                            setChatOpen(true);
                            loadMessages(booking.id);
                        }}
                        className="px-2.5 py-2 rounded-xl bg-white text-[#292929] text-xs font-bold flex items-center gap-1"
                    >
                        <MessageSquare className="w-3.5 h-3.5 text-[#FF6B00]" />
                        <span>Chat</span>
                        {messages.length > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-[#FF6B00] text-white text-[10px]">
                                {messages.length}
                            </span>
                        )}
                    </button>
                    {booking.status !== 'DELIVERED' && booking.status !== 'COMPLETED' && (
                        <button
                            type="button"
                            onClick={() => setSimulating(!simulating)}
                            className={`px-2.5 py-2 rounded-xl text-xs font-bold transition ${
                                simulating
                                    ? 'bg-emerald-500 text-white animate-pulse'
                                    : 'bg-gray-700 text-white hover:bg-gray-600'
                            }`}
                        >
                            {simulating ? 'Simulating...' : 'Simulate'}
                        </button>
                    )}
                    <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${activeTargetCoords}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-2 rounded-xl bg-[#FF6B00] text-white text-xs font-bold flex items-center gap-1"
                    >
                        <Navigation className="w-3.5 h-3.5" /> Maps
                    </a>
                </div>
            </header>

            {/* Step progress strip */}
            <div className="bg-white px-4 py-2.5 border-b border-gray-100">
                <div className="grid grid-cols-7 gap-1 mb-1">
                    {PROGRESS_STEPS.map((st, idx) => (
                        <div
                            key={st.key}
                            className={`h-1.5 rounded-full ${idx <= currentStepIdx ? 'bg-[#FF6B00]' : 'bg-gray-200'}`}
                        />
                    ))}
                </div>
                <div className="flex justify-between text-[10px] font-bold text-gray-500">
                    <span>Step {Math.max(1, currentStepIdx + 1)} of {PROGRESS_STEPS.length}</span>
                    <span className="text-[#FF6B00]">{PROGRESS_STEPS[currentStepIdx]?.label || booking.status}</span>
                </div>
            </div>

            <div className="h-48 w-full relative">
                <div className="absolute inset-0">
                    <MapCanvas markers={markers} routeCoordinates={routeCoords} fitBounds heightClass="h-full w-full" />
                </div>
            </div>

            {/* Prominent Split Chat & Call Customer Action Bar */}
            <div className="bg-white border-b border-gray-100">
                <div className="grid grid-cols-2 divide-x divide-gray-100">
                    <button
                        type="button"
                        onClick={() => {
                            setChatOpen(true);
                            loadMessages(booking.id);
                        }}
                        className="py-3.5 px-4 flex items-center justify-center gap-2 text-sm font-bold text-[#FF6B00] hover:bg-[#FFF3EB]/60"
                    >
                        <MessageSquare className="w-4 h-4" />
                        <span>Chat Customer</span>
                        {messages.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FF6B00] text-white text-[10px] font-extrabold">
                                {messages.length}
                            </span>
                        )}
                    </button>
                    <a
                        href={`tel:${customerPhone || ''}`}
                        className="py-3.5 px-4 flex items-center justify-center gap-2 text-sm font-bold text-[#292929] hover:bg-gray-50"
                    >
                        <Phone className="w-4 h-4 text-emerald-600" />
                        <span>Call Customer</span>
                    </a>
                </div>
                {lastCustomerMessage && (
                    <button
                        type="button"
                        onClick={() => setChatOpen(true)}
                        className="w-full px-4 py-2 bg-[#FFF3EB] border-t border-[#FFD5B8] text-left text-xs flex items-center justify-between gap-2"
                    >
                        <span className="truncate text-[#292929]">
                            <strong className="text-[#FF6B00]">Customer:</strong> {lastCustomerMessage.body}
                        </span>
                        <span className="text-[11px] font-bold text-[#FF6B00] shrink-0">Reply &rarr;</span>
                    </button>
                )}
            </div>

            <div className="p-4 space-y-4">
                {error && (
                    <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                        {error}
                    </div>
                )}

                {/* Highlighted Current Destination Card */}
                <div className="p-4 rounded-2xl bg-[#F7F7F7] border border-gray-200 space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase text-[#FF6B00] flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {goingToPickup ? 'Current Destination: Pickup' : 'Current Destination: Drop-off'}
                        </span>
                        <span className="text-xs font-extrabold text-[#292929]">₱{Number(booking.total_amount).toFixed(2)}</span>
                    </div>
                    <div className="text-sm font-bold text-[#292929] leading-snug">{activeTargetAddress}</div>
                </div>

                {/* Contacts */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-2xl bg-white border border-gray-200">
                        <div className="font-bold text-[#FF6B00]">SENDER</div>
                        <div className="font-bold text-[#292929] truncate">{booking.pickup_contact_name}</div>
                        <a href={`tel:${booking.pickup_contact_phone}`} className="inline-flex items-center gap-1 text-gray-600 mt-1 font-semibold">
                            <Phone className="w-3 h-3" /> {booking.pickup_contact_phone}
                        </a>
                    </div>
                    <div className="p-3 rounded-2xl bg-white border border-gray-200">
                        <div className="font-bold text-[#292929]">RECEIVER</div>
                        <div className="font-bold text-[#292929] truncate">{booking.dropoff_contact_name}</div>
                        <a href={`tel:${booking.dropoff_contact_phone}`} className="inline-flex items-center gap-1 text-gray-600 mt-1 font-semibold">
                            <Phone className="w-3 h-3" /> {booking.dropoff_contact_phone}
                        </a>
                    </div>
                </div>

                {/* Status Transition Controls */}
                {booking.status === 'ACCEPTED' && (
                    <button type="button" disabled={busy} onClick={() => transitionStatus('ARRIVING_AT_PICKUP')} className="w-full py-4 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm shadow">
                        Start Driving to Pickup
                    </button>
                )}

                {booking.status === 'ARRIVING_AT_PICKUP' && (
                    <button type="button" disabled={busy} onClick={() => transitionStatus('ARRIVED_AT_PICKUP')} className="w-full py-4 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm shadow">
                        I Have Arrived at Pickup
                    </button>
                )}

                {booking.status === 'ARRIVED_AT_PICKUP' && (
                    <form onSubmit={handlePickupProof} className="p-4 rounded-2xl border-2 border-[#FF6B00] bg-[#FFF3EB]/40 space-y-3">
                        <div className="font-bold text-sm flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-[#FF6B00]" /> Pickup Confirmation &amp; Photo Proof
                        </div>
                        <input type="text" required value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Sender Name" className="w-full bg-white rounded-xl px-3 py-2 text-xs border" />
                        <label className="flex items-center gap-2 text-xs">
                            <input type="checkbox" checked={senderConfirmed} onChange={(e) => setSenderConfirmed(e.target.checked)} className="accent-[#FF6B00]" />
                            Sender identity confirmed
                        </label>
                        <label className="flex items-center gap-2 text-xs">
                            <input type="checkbox" checked={packageConfirmed} onChange={(e) => setPackageConfirmed(e.target.checked)} className="accent-[#FF6B00]" />
                            Package condition &amp; items verified
                        </label>
                        <label className="flex items-center justify-center gap-2 p-3 rounded-xl bg-white border border-dashed border-gray-300 text-xs font-semibold cursor-pointer">
                            <Camera className="w-4 h-4 text-[#FF6B00]" />
                            {pickupPhoto ? pickupPhoto.name : 'Upload Pickup Photo *'}
                            <input type="file" accept="image/*" required className="hidden" onChange={(e) => setPickupPhoto(e.target.files?.[0] || null)} />
                        </label>
                        <button type="submit" disabled={busy} className="w-full py-3.5 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm">
                            Confirm Package Picked Up
                        </button>
                    </form>
                )}

                {booking.status === 'PACKAGE_PICKED_UP' && (
                    <button type="button" disabled={busy} onClick={() => transitionStatus('IN_TRANSIT')} className="w-full py-4 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm shadow">
                        Start Delivery Transit
                    </button>
                )}

                {booking.status === 'IN_TRANSIT' && (
                    <button type="button" disabled={busy} onClick={() => transitionStatus('ARRIVED_AT_DROPOFF')} className="w-full py-4 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm shadow">
                        I Have Arrived at Drop-off
                    </button>
                )}

                {booking.status === 'ARRIVED_AT_DROPOFF' && (
                    <form onSubmit={handleDeliveryProof} className="p-4 rounded-2xl border-2 border-emerald-500 bg-emerald-50/40 space-y-3">
                        <div className="font-bold text-sm text-emerald-800 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" /> Proof of Delivery &amp; Completion
                        </div>
                        <input type="text" required value={receiverName} onChange={(e) => setReceiverName(e.target.value)} placeholder="Receiver Name" className="w-full bg-white rounded-xl px-3 py-2 text-xs border" />
                        <input type="text" maxLength={6} value={deliveryOtp} onChange={(e) => setDeliveryOtp(e.target.value)} placeholder="Delivery OTP from Customer (4 digits)" className="w-full bg-white rounded-xl px-3 py-2 text-xs border font-bold tracking-widest" />
                        <label className="flex items-center justify-center gap-2 p-3 rounded-xl bg-white border border-dashed border-gray-300 text-xs font-semibold cursor-pointer">
                            <Camera className="w-4 h-4 text-emerald-600" />
                            {deliveryPhoto ? deliveryPhoto.name : 'Upload Delivery Photo *'}
                            <input type="file" accept="image/*" required className="hidden" onChange={(e) => setDeliveryPhoto(e.target.files?.[0] || null)} />
                        </label>
                        <div>
                            <div className="flex justify-between text-[11px] font-semibold text-gray-500 mb-1">
                                <span>Receiver Signature {booking.requires_signature ? '*' : '(Optional)'}</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const ctx = sigCanvasRef.current?.getContext('2d');
                                        if (ctx && sigCanvasRef.current) ctx.clearRect(0, 0, sigCanvasRef.current.width, sigCanvasRef.current.height);
                                        setSignatureData('');
                                    }}
                                    className="text-[#FF6B00]"
                                >
                                    Clear
                                </button>
                            </div>
                            <canvas
                                ref={sigCanvasRef}
                                width={340}
                                height={110}
                                onPointerDown={startDraw}
                                onPointerMove={moveDraw}
                                onPointerUp={endDraw}
                                className="w-full h-28 bg-white rounded-xl border border-gray-300 touch-none"
                            />
                        </div>
                        <button type="submit" disabled={busy} className="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-bold text-sm">
                            Submit POD &amp; Complete Delivery
                        </button>
                    </form>
                )}

                {(booking.status === 'DELIVERED' || booking.status === 'COMPLETED') && (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5" /> Delivery Completed! Earnings credited to your wallet.
                    </div>
                )}
            </div>
        </DriverShell>
    );
}
