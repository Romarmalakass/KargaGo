import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '@/lib/api';
import { getEcho } from '@/lib/echo';
import AdminShell from '@/components/AdminShell';
import MapCanvas, { MapMarkerPoint } from '@/components/MapCanvas';
import { Booking } from '@/types/logistics';

interface OverviewData {
    kpis: {
        total_bookings: number;
        active_deliveries: number;
        completed_deliveries: number;
        cancelled_deliveries: number;
        total_revenue: number;
        platform_commission: number;
        active_drivers: number;
        pending_driver_applications: number;
        open_complaints: number;
        pending_payouts: number;
    };
    online_drivers: Array<{
        id: number;
        current_lat: number;
        current_lng: number;
        user: { name: string };
        primary_vehicle?: { plate_number: string; category?: { name: string } };
    }>;
    active_bookings: Booking[];
}

export default function AdminOverviewPage() {
    const [data, setData] = useState<OverviewData | null>(null);
    const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

    const load = () => {
        api.get('/admin/overview').then((res) => setData(res.data)).catch(() => {});
    };

    useEffect(() => {
        load();
        const timer = setInterval(load, 10000);
        const echo = getEcho();
        if (echo) {
            const ch = echo.private('admin.dispatch');
            ch.listen('.booking.status.updated', load);
            ch.listen('.driver.location.updated', load);
            return () => {
                clearInterval(timer);
                echo.leave('admin.dispatch');
            };
        }
        return () => clearInterval(timer);
    }, []);

    const markers: MapMarkerPoint[] = [];
    if (data) {
        data.online_drivers.forEach((d) => {
            if (d.current_lat && d.current_lng) {
                markers.push({
                    id: `drv-${d.id}`,
                    lat: Number(d.current_lat),
                    lng: Number(d.current_lng),
                    label: `${d.user.name} (${d.primary_vehicle?.category?.name || ''} ${d.primary_vehicle?.plate_number || ''})`,
                    type: 'driver',
                });
            }
        });
        data.active_bookings.forEach((b) => {
            markers.push({
                id: `pk-${b.id}`,
                lat: Number(b.pickup_lat),
                lng: Number(b.pickup_lng),
                label: `Pickup ${b.tracking_number}`,
                type: 'pickup',
            });
            markers.push({
                id: `dp-${b.id}`,
                lat: Number(b.dropoff_lat),
                lng: Number(b.dropoff_lng),
                label: `Drop-off ${b.tracking_number}`,
                type: 'dropoff',
            });
        });
    }

    return (
        <AdminShell title="Operations Overview & Live Fleet Map">
            {data && (
                <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {[
                            { label: 'Total Bookings', value: data.kpis.total_bookings },
                            { label: 'Active Deliveries', value: data.kpis.active_deliveries, highlight: true },
                            { label: 'Completed', value: data.kpis.completed_deliveries },
                            { label: 'Cancelled', value: data.kpis.cancelled_deliveries },
                            { label: 'Gross Revenue', value: `₱${data.kpis.total_revenue.toFixed(2)}` },
                            { label: 'Platform Commission', value: `₱${data.kpis.platform_commission.toFixed(2)}`, highlight: true },
                            { label: 'Online Drivers', value: data.kpis.active_drivers },
                            { label: 'Pending Driver Apps', value: data.kpis.pending_driver_applications },
                        ].map((kpi) => (
                            <div key={kpi.label} className="bg-white rounded-2xl p-4 border border-gray-200">
                                <div className="text-[11px] font-bold uppercase text-gray-400">{kpi.label}</div>
                                <div className={`font-display font-extrabold text-2xl mt-1 ${kpi.highlight ? 'text-[#FF6B00]' : 'text-[#292929]'}`}>
                                    {kpi.value}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                        <div className="xl:col-span-2 bg-white rounded-2xl border border-gray-200 overflow-hidden">
                            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                                <span className="font-bold text-sm">Live Fleet &amp; Active Routes ({data.online_drivers.length} online)</span>
                                <span className="text-xs text-emerald-600 font-bold">&bull; Live Sync</span>
                            </div>
                            <div className="h-[420px]">
                                <MapCanvas markers={markers} heightClass="h-full w-full" />
                            </div>
                        </div>

                        <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 overflow-y-auto max-h-[470px]">
                            <div className="flex items-center justify-between">
                                <h2 className="font-bold text-sm">Active Deliveries</h2>
                                <Link to="/admin/bookings" className="text-xs font-bold text-[#FF6B00]">Manage All</Link>
                            </div>
                            {data.active_bookings.length === 0 ? (
                                <p className="text-xs text-gray-400 py-8 text-center">No active bookings right now.</p>
                            ) : (
                                data.active_bookings.map((b) => (
                                    <button
                                        key={b.id}
                                        type="button"
                                        onClick={() => setSelectedBooking(b)}
                                        className="w-full text-left p-3 rounded-xl bg-[#F7F7F7] hover:bg-[#FFF3EB] border border-gray-200 space-y-1 text-xs transition"
                                    >
                                        <div className="flex justify-between font-bold">
                                            <span>{b.tracking_number}</span>
                                            <span className="text-[#FF6B00]">{b.status.replaceAll('_', ' ')}</span>
                                        </div>
                                        <div className="text-gray-500 truncate">{b.pickup_address} &rarr; {b.dropoff_address}</div>
                                        <div className="text-[11px] font-semibold">
                                            Driver: {b.driver?.name || 'Unassigned'} &bull; ₱{Number(b.total_amount).toFixed(2)}
                                        </div>
                                    </button>
                                ))
                            )}

                            {selectedBooking && (
                                <div className="p-3 rounded-xl bg-[#FFF3EB] border border-[#FFD5B8] text-xs space-y-1">
                                    <div className="font-bold text-[#FF6B00]">Selected: {selectedBooking.tracking_number}</div>
                                    <div>Customer: {selectedBooking.customer?.name} ({selectedBooking.customer?.phone})</div>
                                    <div>Vehicle: {selectedBooking.vehicle_category?.name}</div>
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </AdminShell>
    );
}
