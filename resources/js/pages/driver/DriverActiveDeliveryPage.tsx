import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Camera, CheckCircle2, MessageCircle, Navigation, Phone, ShieldCheck } from 'lucide-react';
import api from '@/lib/api';
import { getEcho } from '@/lib/echo';
import DriverShell from '@/components/DriverShell';
import MapCanvas, { MapMarkerPoint } from '@/components/MapCanvas';
import { Booking } from '@/types/logistics';

export default function DriverActiveDeliveryPage() {
    const { id } = useParams<{ id?: string }>();
    const [booking, setBooking] = useState<Booking | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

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
    const [chatOpen, setChatOpen] = useState(false);
    const [messages, setMessages] = useState<Array<{ id: number; sender_role: string; body: string }>>([]);
    const [chatText, setChatText] = useState('');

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
            // available in Phase 8
        }
    };

    useEffect(() => {
        loadBooking();
    }, [id]);

    useEffect(() => {
        if (!booking) return;
        const echo = getEcho();
        if (!echo) return;
        const ch = echo.private(`booking.${booking.id}`);
        ch.listen('.chat.message.sent', () => loadMessages(booking.id));
        return () => echo.leave(`booking.${booking.id}`);
    }, [booking?.id]);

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
        if (!booking || !chatText.trim()) return;
        await api.post(`/bookings/${booking.id}/messages`, { body: chatText });
        setChatText('');
        loadMessages(booking.id);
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
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                    <Navigation className="w-12 h-12 text-[#FF6B00] mb-3" />
                    <div className="font-bold text-base">No Active Delivery</div>
                    <p className="text-xs text-gray-500 mt-1">Accept a booking from the Order Marketplace to begin navigation.</p>
                </div>
            </DriverShell>
        );
    }

    const markers: MapMarkerPoint[] = [
        { id: 'p', lat: Number(booking.pickup_lat), lng: Number(booking.pickup_lng), label: booking.pickup_address, type: 'pickup' },
        { id: 'd', lat: Number(booking.dropoff_lat), lng: Number(booking.dropoff_lng), label: booking.dropoff_address, type: 'dropoff' },
    ];

    return (
        <DriverShell>
            <header className="px-4 py-3 bg-[#292929] text-white flex items-center justify-between">
                <div>
                    <div className="text-[11px] font-bold text-[#FF6B00]">{booking.tracking_number}</div>
                    <div className="font-bold text-sm">{booking.status.replaceAll('_', ' ')}</div>
                </div>
                <div className="flex items-center gap-2">
                    <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${
                            ['ACCEPTED', 'ARRIVING_AT_PICKUP', 'ARRIVED_AT_PICKUP'].includes(booking.status)
                                ? `${booking.pickup_lat},${booking.pickup_lng}`
                                : `${booking.dropoff_lat},${booking.dropoff_lng}`
                        }`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold flex items-center gap-1"
                    >
                        <Navigation className="w-3.5 h-3.5" /> Maps
                    </a>
                    <button
                        type="button"
                        onClick={() => {
                            setChatOpen(!chatOpen);
                            loadMessages(booking.id);
                        }}
                        className="p-2 rounded-xl bg-gray-700 text-white"
                    >
                        <MessageCircle className="w-4 h-4" />
                    </button>
                </div>
            </header>

            <div className="h-52 w-full">
                <MapCanvas markers={markers} heightClass="h-full w-full" />
            </div>

            <div className="p-4 space-y-4">
                {error && (
                    <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                        {error}
                    </div>
                )}

                {chatOpen && (
                    <div className="p-3.5 rounded-2xl border border-gray-200 space-y-2">
                        <div className="text-xs font-bold text-gray-500">Customer Chat</div>
                        <div className="max-h-36 overflow-y-auto space-y-1.5 bg-[#F7F7F7] p-2.5 rounded-xl">
                            {messages.map((m) => (
                                <div
                                    key={m.id}
                                    className={`p-2 rounded-xl text-xs max-w-[80%] ${
                                        m.sender_role === 'driver' ? 'ml-auto bg-[#FF6B00] text-white' : 'bg-white border'
                                    }`}
                                >
                                    {m.body}
                                </div>
                            ))}
                        </div>
                        <form onSubmit={sendChat} className="flex gap-2">
                            <input
                                type="text"
                                value={chatText}
                                onChange={(e) => setChatText(e.target.value)}
                                placeholder="Message customer..."
                                className="flex-1 bg-[#F7F7F7] rounded-xl px-3 py-2 text-xs border"
                            />
                            <button type="submit" className="px-3 py-2 rounded-xl bg-[#FF6B00] text-white text-xs font-bold">
                                Send
                            </button>
                        </form>
                    </div>
                )}

                {/* Contacts */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-2xl bg-[#F7F7F7]">
                        <div className="font-bold text-[#FF6B00]">SENDER</div>
                        <div className="font-bold text-[#292929]">{booking.pickup_contact_name}</div>
                        <a href={`tel:${booking.pickup_contact_phone}`} className="inline-flex items-center gap-1 text-gray-600 mt-1">
                            <Phone className="w-3 h-3" /> {booking.pickup_contact_phone}
                        </a>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F7F7F7]">
                        <div className="font-bold text-[#292929]">RECEIVER</div>
                        <div className="font-bold text-[#292929]">{booking.dropoff_contact_name}</div>
                        <a href={`tel:${booking.dropoff_contact_phone}`} className="inline-flex items-center gap-1 text-gray-600 mt-1">
                            <Phone className="w-3 h-3" /> {booking.dropoff_contact_phone}
                        </a>
                    </div>
                </div>

                {/* Status Transition Controls */}
                {booking.status === 'ACCEPTED' && (
                    <button type="button" disabled={busy} onClick={() => transitionStatus('ARRIVING_AT_PICKUP')} className="w-full py-4 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm">
                        Start Driving to Pickup
                    </button>
                )}

                {booking.status === 'ARRIVING_AT_PICKUP' && (
                    <button type="button" disabled={busy} onClick={() => transitionStatus('ARRIVED_AT_PICKUP')} className="w-full py-4 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm">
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
                    <button type="button" disabled={busy} onClick={() => transitionStatus('IN_TRANSIT')} className="w-full py-4 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm">
                        Start Delivery Transit
                    </button>
                )}

                {booking.status === 'IN_TRANSIT' && (
                    <button type="button" disabled={busy} onClick={() => transitionStatus('ARRIVED_AT_DROPOFF')} className="w-full py-4 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm">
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
