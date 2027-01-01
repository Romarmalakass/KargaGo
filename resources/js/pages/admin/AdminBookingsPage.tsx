import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import AdminShell from '@/components/AdminShell';
import { Booking } from '@/types/logistics';

export default function AdminBookingsPage() {
    const [tab, setTab] = useState('all');
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [drivers, setDrivers] = useState<Array<{ id: number; user: { name: string }; primary_vehicle?: { category?: { name: string }; plate_number: string } }>>([]);
    const [assignTarget, setAssignTarget] = useState<Booking | null>(null);
    const [selectedDriverProfileId, setSelectedDriverProfileId] = useState<string>('');

    const load = () => {
        api.get(`/admin/bookings?tab=${tab}`).then((r) => setBookings(r.data.bookings || []));
    };

    useEffect(() => {
        load();
    }, [tab]);

    useEffect(() => {
        api.get('/admin/drivers?verification_status=approved').then((r) => setDrivers(r.data.drivers || []));
    }, []);

    const handleAssign = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!assignTarget || !selectedDriverProfileId) return;
        await api.post(`/admin/bookings/${assignTarget.id}/assign-driver`, {
            driver_profile_id: Number(selectedDriverProfileId),
        });
        setAssignTarget(null);
        load();
    };

    const handleCancel = async (b: Booking) => {
        const reason = prompt('Reason for admin cancellation:');
        if (!reason) return;
        await api.post(`/admin/bookings/${b.id}/cancel`, { reason });
        load();
    };

    return (
        <AdminShell title="Bookings & Manual Dispatch">
            <div className="flex gap-2 flex-wrap">
                {['all', 'active', 'scheduled', 'completed', 'cancelled', 'disputed'].map((t) => (
                    <button
                        key={t}
                        type="button"
                        onClick={() => setTab(t)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold capitalize ${
                            tab === t ? 'bg-[#FF6B00] text-white' : 'bg-white border border-gray-200 text-gray-600'
                        }`}
                    >
                        {t}
                    </button>
                ))}
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
                <table className="w-full text-left text-xs">
                    <thead className="bg-[#F7F7F7] text-gray-500 uppercase text-[10px]">
                        <tr>
                            <th className="p-3.5">Tracking</th>
                            <th className="p-3.5">Customer</th>
                            <th className="p-3.5">Route</th>
                            <th className="p-3.5">Vehicle / Driver</th>
                            <th className="p-3.5">Status</th>
                            <th className="p-3.5">Total</th>
                            <th className="p-3.5">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {bookings.map((b) => (
                            <tr key={b.id} className="hover:bg-gray-50">
                                <td className="p-3.5 font-bold">{b.tracking_number}</td>
                                <td className="p-3.5">{b.customer?.name}</td>
                                <td className="p-3.5 max-w-xs truncate">{b.pickup_address} &rarr; {b.dropoff_address}</td>
                                <td className="p-3.5">
                                    <div className="font-semibold">{b.vehicle_category?.name}</div>
                                    <div className="text-gray-400">{b.driver?.name || 'Unassigned'}</div>
                                </td>
                                <td className="p-3.5">
                                    <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EB] text-[#FF6B00] font-bold text-[10px]">
                                        {b.status.replaceAll('_', ' ')}
                                    </span>
                                </td>
                                <td className="p-3.5 font-bold">₱{Number(b.total_amount).toFixed(2)}</td>
                                <td className="p-3.5 space-x-2">
                                    {!['COMPLETED', 'CANCELLED'].includes(b.status) && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setAssignTarget(b);
                                                    setSelectedDriverProfileId(String(drivers[0]?.id || ''));
                                                }}
                                                className="px-2.5 py-1 rounded-lg bg-[#292929] text-white font-bold"
                                            >
                                                Assign
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleCancel(b)}
                                                className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 font-bold"
                                            >
                                                Cancel
                                            </button>
                                        </>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {assignTarget && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <form onSubmit={handleAssign} className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4">
                        <h3 className="font-display font-bold text-lg">Assign Driver &bull; {assignTarget.tracking_number}</h3>
                        <select
                            value={selectedDriverProfileId}
                            onChange={(e) => setSelectedDriverProfileId(e.target.value)}
                            className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border"
                        >
                            {drivers.map((d) => (
                                <option key={d.id} value={d.id}>
                                    {d.user.name} ({d.primary_vehicle?.category?.name} - {d.primary_vehicle?.plate_number})
                                </option>
                            ))}
                        </select>
                        <div className="flex gap-3">
                            <button type="button" onClick={() => setAssignTarget(null)} className="flex-1 py-3 rounded-2xl bg-gray-100 text-xs font-bold">
                                Cancel
                            </button>
                            <button type="submit" className="flex-1 py-3 rounded-2xl bg-[#FF6B00] text-white text-xs font-bold">
                                Confirm Assignment
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </AdminShell>
    );
}
