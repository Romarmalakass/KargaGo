import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, Package, RotateCcw } from 'lucide-react';
import api from '@/lib/api';
import CustomerShell from '@/components/CustomerShell';
import { useAuthStore } from '@/stores/authStore';
import { useBookingStore } from '@/stores/bookingStore';
import { Booking } from '@/types/logistics';

export default function CustomerHistoryPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const { prefillFromBooking } = useBookingStore();
    const [tab, setTab] = useState<'active' | 'completed' | 'cancelled'>('active');
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [loading, setLoading] = useState(true);
    const [receiptBooking, setReceiptBooking] = useState<Booking | null>(null);

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }
        setLoading(true);
        api.get(`/customer/bookings?tab=${tab}`)
            .then((res) => setBookings(res.data.bookings?.data || []))
            .finally(() => setLoading(false));
    }, [tab, user]);

    return (
        <CustomerShell>
            <header className="px-4 py-4 border-b border-gray-100 bg-white sticky top-0 z-20">
                <h1 className="font-display font-bold text-xl text-[#292929] mb-3">My Deliveries</h1>
                <div className="grid grid-cols-3 bg-[#F7F7F7] p-1 rounded-2xl">
                    {(['active', 'completed', 'cancelled'] as const).map((t) => (
                        <button
                            key={t}
                            type="button"
                            onClick={() => setTab(t)}
                            className={`py-2 rounded-xl text-xs font-bold capitalize transition ${
                                tab === t ? 'bg-white text-[#FF6B00] shadow-sm' : 'text-gray-500'
                            }`}
                        >
                            {t}
                        </button>
                    ))}
                </div>
            </header>

            <div className="p-4 space-y-3 flex-1">
                {!user ? (
                    <div className="p-6 rounded-3xl bg-[#F7F7F7] text-center space-y-3">
                        <Package className="w-10 h-10 text-[#FF6B00] mx-auto" />
                        <div className="text-sm font-bold">Sign in to view your deliveries</div>
                        <Link to="/auth" className="inline-block px-5 py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold">
                            Sign In
                        </Link>
                    </div>
                ) : loading ? (
                    <div className="text-center py-10 text-xs text-gray-400">Loading bookings...</div>
                ) : bookings.length === 0 ? (
                    <div className="p-8 rounded-3xl bg-[#F7F7F7] text-center text-xs text-gray-500">
                        No {tab} deliveries found.
                    </div>
                ) : (
                    bookings.map((b) => (
                        <div key={b.id} className="p-4 rounded-2xl border border-gray-200 bg-white space-y-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <div className="text-xs font-extrabold text-[#292929]">{b.tracking_number}</div>
                                    <div className="text-[11px] text-gray-400">{new Date(b.created_at).toLocaleString()}</div>
                                </div>
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#FFF3EB] text-[#FF6B00]">
                                    {b.status.replaceAll('_', ' ')}
                                </span>
                            </div>

                            <div className="text-xs space-y-1 text-gray-600">
                                <div className="truncate"><strong className="text-[#FF6B00]">From:</strong> {b.pickup_address}</div>
                                <div className="truncate"><strong className="text-[#292929]">To:</strong> {b.dropoff_address}</div>
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                                <div className="font-display font-bold text-sm text-[#292929]">
                                    ₱{Number(b.total_amount).toFixed(2)} &bull; {b.vehicle_category?.name}
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setReceiptBooking(b)}
                                        className="px-2.5 py-1.5 rounded-xl bg-[#F7F7F7] text-xs font-semibold flex items-center gap-1"
                                    >
                                        <FileText className="w-3.5 h-3.5" /> Receipt
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            prefillFromBooking(b);
                                            navigate('/book');
                                        }}
                                        className="px-2.5 py-1.5 rounded-xl bg-[#F7F7F7] text-xs font-semibold flex items-center gap-1"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" /> Rebook
                                    </button>
                                    <Link
                                        to={`/track-order/${b.id}`}
                                        className="px-3 py-1.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold"
                                    >
                                        Track
                                    </Link>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {receiptBooking && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-6 space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="font-display font-bold text-lg">Receipt &bull; {receiptBooking.tracking_number}</h3>
                            <button type="button" onClick={() => setReceiptBooking(null)} className="text-xs text-[#FF6B00] font-bold">
                                Close
                            </button>
                        </div>
                        {receiptBooking.fare_breakdown && (
                            <div className="text-xs space-y-1.5 bg-[#F7F7F7] p-4 rounded-2xl">
                                <div className="flex justify-between"><span>Base Fare</span><span>₱{Number(receiptBooking.fare_breakdown.base_fare).toFixed(2)}</span></div>
                                <div className="flex justify-between"><span>Distance Fee</span><span>₱{Number(receiptBooking.fare_breakdown.distance_fee).toFixed(2)}</span></div>
                                <div className="flex justify-between"><span>Stops &amp; Surcharges</span><span>₱{(Number(receiptBooking.fare_breakdown.additional_stop_fee) + Number(receiptBooking.fare_breakdown.priority_fee) + Number(receiptBooking.fare_breakdown.fragile_package_fee) + Number(receiptBooking.fare_breakdown.service_charges)).toFixed(2)}</span></div>
                                <div className="flex justify-between text-emerald-600"><span>Discount</span><span>-₱{Number(receiptBooking.fare_breakdown.discount_amount).toFixed(2)}</span></div>
                                <div className="pt-2 border-t border-gray-200 flex justify-between font-bold text-sm">
                                    <span>Total Paid ({receiptBooking.payment_method.toUpperCase()})</span>
                                    <span className="text-[#FF6B00]">₱{Number(receiptBooking.total_amount).toFixed(2)}</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </CustomerShell>
    );
}
