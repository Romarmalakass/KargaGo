import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import AdminShell from '@/components/AdminShell';

interface AnalyticsPayload {
    daily_bookings: Array<{ day: string; total: number; revenue: number }>;
    vehicle_utilization: Array<{ name: string; bookings_count: number; revenue: number }>;
    top_drivers: Array<{ id: number; total_deliveries: number; rating: number; user: { name: string } }>;
    status_breakdown: Array<{ status: string; count: number }>;
}

export default function AdminAnalyticsPage() {
    const [data, setData] = useState<AnalyticsPayload | null>(null);

    useEffect(() => {
        api.get('/admin/analytics').then((r) => setData(r.data));
    }, []);

    return (
        <AdminShell title="Reports & Logistics Analytics">
            {data && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
                        <h2 className="font-bold text-sm">Daily Bookings &amp; Revenue (Last 14 Days)</h2>
                        {data.daily_bookings.length === 0 ? (
                            <p className="text-xs text-gray-400">No bookings recorded yet.</p>
                        ) : (
                            <div className="space-y-2">
                                {data.daily_bookings.map((d) => (
                                    <div key={d.day} className="flex items-center justify-between text-xs bg-[#F7F7F7] px-3 py-2 rounded-xl">
                                        <span className="font-bold">{d.day}</span>
                                        <span>{d.total} orders</span>
                                        <span className="font-bold text-[#FF6B00]">₱{Number(d.revenue).toFixed(2)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
                        <h2 className="font-bold text-sm">Vehicle Utilization</h2>
                        <div className="space-y-2">
                            {data.vehicle_utilization.map((v) => (
                                <div key={v.name} className="flex items-center justify-between text-xs bg-[#F7F7F7] px-3 py-2 rounded-xl">
                                    <span className="font-bold">{v.name}</span>
                                    <span>{v.bookings_count} bookings</span>
                                    <span className="font-bold text-[#FF6B00]">₱{Number(v.revenue).toFixed(2)}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
                        <h2 className="font-bold text-sm">Top Performing Drivers</h2>
                        <div className="space-y-2">
                            {data.top_drivers.map((d) => (
                                <div key={d.id} className="flex items-center justify-between text-xs bg-[#F7F7F7] px-3 py-2 rounded-xl">
                                    <span className="font-bold">{d.user.name}</span>
                                    <span>{d.total_deliveries} deliveries</span>
                                    <span className="font-bold text-amber-600">&#9733; {Number(d.rating).toFixed(2)}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
                        <h2 className="font-bold text-sm">Booking Status Distribution</h2>
                        <div className="space-y-2">
                            {data.status_breakdown.map((s) => (
                                <div key={s.status} className="flex items-center justify-between text-xs bg-[#F7F7F7] px-3 py-2 rounded-xl">
                                    <span className="font-bold">{s.status.replaceAll('_', ' ')}</span>
                                    <span className="font-bold text-[#FF6B00]">{s.count}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </AdminShell>
    );
}
