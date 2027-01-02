import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Bell, CheckCircle2, LocateFixed, MessageSquare, Navigation, Power, Star, TrendingUp } from 'lucide-react';
import api from '@/lib/api';
import DriverShell from '@/components/DriverShell';
import MapCanvas, { MapMarkerPoint } from '@/components/MapCanvas';
import { useAuthStore } from '@/stores/authStore';
import { Booking, NotificationItem } from '@/types/logistics';

interface DashboardData {
    profile: {
        id: number;
        verification_status: string;
        is_online: boolean;
        is_available: boolean;
        current_lat?: number | null;
        current_lng?: number | null;
        primary_vehicle?: { make: string; model: string; plate_number: string; photo_url?: string | null; category?: { name: string } };
    };
    stats: {
        today_earnings: number;
        completed_deliveries: number;
        pending_deliveries: number;
        rating: number;
        acceptance_rate: number;
        completion_rate: number;
        wallet_balance: number;
    };
    active_deliveries: Booking[];
    notifications: NotificationItem[];
}

export default function DriverDashboardPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const [data, setData] = useState<DashboardData | null>(null);
    const [toggling, setToggling] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadDashboard = async () => {
        try {
            const res = await api.get('/driver/dashboard');
            setData(res.data);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Could not load driver dashboard.');
        }
    };

    useEffect(() => {
        if (!user) return;
        if (user.role !== 'driver') {
            navigate('/auth?redirect=/driver');
            return;
        }
        loadDashboard();
        const timer = setInterval(loadDashboard, 6000);
        return () => clearInterval(timer);
    }, [user]);

    // Periodic GPS ping when driver is online
    useEffect(() => {
        if (!data?.profile.is_online) return;
        const sendGps = () => {
            if (!navigator.geolocation) return;
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    api.post('/driver/location', {
                        latitude: pos.coords.latitude,
                        longitude: pos.coords.longitude,
                        speed_kph: pos.coords.speed ? pos.coords.speed * 3.6 : 0,
                    }).catch(() => {});
                },
                () => {}
            );
        };
        const timer = setInterval(sendGps, 10000);
        return () => clearInterval(timer);
    }, [data?.profile.is_online]);

    const handleToggleOnline = async () => {
        if (!data) return;
        setError(null);
        setToggling(true);
        try {
            await api.post('/driver/availability', {
                is_online: !data.profile.is_online,
                latitude: Number(data.profile.current_lat || 14.5566),
                longitude: Number(data.profile.current_lng || 121.0235),
            });
            await loadDashboard();
        } catch (err: any) {
            setError(err.response?.data?.message || 'Cannot change status.');
        } finally {
            setToggling(false);
        }
    };

    if (!user) {
        return (
            <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6">
                <div className="max-w-sm w-full bg-white rounded-3xl p-8 text-center space-y-4 kargago-shadow">
                    <h1 className="font-display font-bold text-xl">KargaGo Driver Portal</h1>
                    <p className="text-xs text-gray-500">Sign in with your partner driver account or apply to join our fleet.</p>
                    <Link to="/auth?redirect=/driver" className="block w-full py-3 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm">
                        Driver Sign In
                    </Link>
                    <Link to="/driver/register" className="block w-full py-3 rounded-2xl border border-[#FF6B00] text-[#FF6B00] font-bold text-sm">
                        Apply as Driver
                    </Link>
                </div>
            </div>
        );
    }

    if (!data) {
        return (
            <DriverShell>
                <div className="flex-1 flex items-center justify-center text-xs text-gray-500">Loading Driver Dashboard...</div>
            </DriverShell>
        );
    }

    const lat = Number(data.profile.current_lat || 14.5566);
    const lng = Number(data.profile.current_lng || 121.0235);
    const markers: MapMarkerPoint[] = [
        { id: 'me', lat, lng, label: `My Location (${data.profile.is_online ? 'Online' : 'Offline'})`, type: 'driver' },
    ];

    return (
        <DriverShell>
            <header className="px-4 py-4 bg-[#292929] text-white flex items-center justify-between gap-3">
                <Link to="/driver/profile" className="flex items-center gap-3 min-w-0">
                    <div className="relative flex items-center shrink-0">
                        <div className="w-11 h-11 rounded-full bg-[#FF6B00] text-white font-bold flex items-center justify-center border-2 border-white overflow-hidden z-10">
                            {user.avatar_url ? (
                                <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
                            ) : (
                                user.name.charAt(0)
                            )}
                        </div>
                        {data.profile.primary_vehicle?.photo_url && (
                            <div className="w-10 h-10 -ml-3 rounded-full bg-gray-700 border-2 border-white overflow-hidden">
                                <img src={data.profile.primary_vehicle.photo_url} alt="Vehicle" className="w-full h-full object-cover" />
                            </div>
                        )}
                    </div>
                    <div className="min-w-0">
                        <div className="text-[11px] text-[#FF6B00] font-bold uppercase truncate">
                            {data.profile.primary_vehicle?.category?.name || 'Driver'} &bull; {data.profile.primary_vehicle?.plate_number}
                        </div>
                        <h1 className="font-display font-bold text-lg truncate">{user.name}</h1>
                    </div>
                </Link>

                <button
                    type="button"
                    disabled={toggling || data.profile.verification_status !== 'approved'}
                    onClick={handleToggleOnline}
                    className={`px-4 py-2 rounded-2xl font-bold text-xs flex items-center gap-2 transition disabled:opacity-50 ${
                        data.profile.is_online
                            ? 'bg-emerald-500 text-white'
                            : 'bg-gray-700 text-gray-200 hover:bg-gray-600'
                    }`}
                >
                    <Power className="w-4 h-4" />
                    {data.profile.is_online ? 'ONLINE' : 'OFFLINE'}
                </button>
            </header>

            {data.profile.verification_status !== 'approved' && (
                <div className="m-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-800">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                    <div>
                        <div className="font-bold">Verification Status: {data.profile.verification_status.toUpperCase()}</div>
                        <p>Admin approval is required before you can go online and accept deliveries.</p>
                    </div>
                </div>
            )}

            {error && (
                <div className="mx-4 mt-3 p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
                    {error}
                </div>
            )}

            <div className="h-48 w-full relative">
                <MapCanvas center={[lat, lng]} markers={markers} heightClass="h-full w-full" />
                <button
                    type="button"
                    onClick={() => {
                        api.post('/driver/location', { latitude: lat, longitude: lng }).then(loadDashboard);
                    }}
                    className="absolute bottom-3 right-3 z-20 px-3 py-2 rounded-xl bg-white text-[#FF6B00] text-xs font-bold shadow flex items-center gap-1.5"
                >
                    <LocateFixed className="w-3.5 h-3.5" /> Sync GPS
                </button>
            </div>

            <div className="p-4 space-y-4">
                {/* KPI Grid */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="p-4 rounded-2xl bg-[#FFF3EB] border border-[#FFD5B8]">
                        <div className="text-[11px] font-bold text-[#FF6B00] uppercase">Today's Earnings</div>
                        <div className="font-display font-extrabold text-2xl text-[#292929] mt-1">
                            ₱{data.stats.today_earnings.toFixed(2)}
                        </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#F7F7F7] border border-gray-200">
                        <div className="text-[11px] font-bold text-gray-500 uppercase">Wallet Balance</div>
                        <div className="font-display font-extrabold text-2xl text-[#292929] mt-1">
                            ₱{data.stats.wallet_balance.toFixed(2)}
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="p-3 rounded-2xl bg-[#F7F7F7]">
                        <div className="text-lg font-extrabold text-[#292929]">{data.stats.completed_deliveries}</div>
                        <div className="text-[10px] font-bold text-gray-500 uppercase">Completed</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F7F7F7]">
                        <div className="text-lg font-extrabold text-[#FF6B00]">{data.stats.pending_deliveries}</div>
                        <div className="text-[10px] font-bold text-gray-500 uppercase">Active Jobs</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F7F7F7]">
                        <div className="text-lg font-extrabold text-[#292929] flex items-center justify-center gap-1">
                            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                            {data.stats.rating.toFixed(1)}
                        </div>
                        <div className="text-[10px] font-bold text-gray-500 uppercase">Rating</div>
                    </div>
                </div>

                <div className="p-3.5 rounded-2xl border border-gray-200 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 font-semibold">
                        <TrendingUp className="w-4 h-4 text-[#FF6B00]" />
                        Acceptance: {data.stats.acceptance_rate}% &bull; Completion: {data.stats.completion_rate}%
                    </div>
                    <Link to="/driver/marketplace" className="px-3 py-1.5 rounded-xl bg-[#FF6B00] text-white font-bold">
                        View Orders
                    </Link>
                </div>

                {/* Active Deliveries */}
                {data.active_deliveries.length > 0 && (
                    <div className="space-y-2">
                        <h2 className="text-xs font-bold uppercase text-gray-400">Active Deliveries</h2>
                        {data.active_deliveries.map((b) => (
                            <div
                                key={b.id}
                                className="p-4 rounded-2xl border-2 border-[#FF6B00] bg-[#FFF3EB]/50 space-y-2.5"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-sm text-[#292929]">{b.tracking_number}</span>
                                    <span className="px-2.5 py-0.5 rounded-full bg-[#FF6B00] text-white text-[10px] font-bold">
                                        {b.status.replaceAll('_', ' ')}
                                    </span>
                                </div>
                                <div className="text-xs text-gray-600 truncate">Pickup: {b.pickup_address}</div>
                                <div className="text-xs text-gray-600 truncate">Drop-off: {b.dropoff_address}</div>
                                <div className="grid grid-cols-2 gap-2 pt-1">
                                    <Link
                                        to={`/driver/active/${b.id}?chat=1`}
                                        className="py-2.5 px-3 rounded-xl bg-[#FF6B00] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                                    >
                                        <MessageSquare className="w-3.5 h-3.5" /> Chat Customer
                                    </Link>
                                    <Link
                                        to={`/driver/active/${b.id}`}
                                        className="py-2.5 px-3 rounded-xl bg-[#292929] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                                    >
                                        <Navigation className="w-3.5 h-3.5" /> Open Delivery
                                    </Link>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Notifications */}
                <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-gray-400 mb-2">
                        <Bell className="w-3.5 h-3.5" /> Recent Notifications
                    </div>
                    {data.notifications.length === 0 ? (
                        <div className="p-4 rounded-2xl bg-[#F7F7F7] text-xs text-gray-400">No recent notifications.</div>
                    ) : (
                        <div className="space-y-2">
                            {data.notifications.slice(0, 4).map((n) => (
                                <div key={n.id} className="p-3 rounded-2xl bg-[#F7F7F7] text-xs flex items-start gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-[#FF6B00] shrink-0 mt-0.5" />
                                    <div>
                                        <div className="font-bold">{n.title}</div>
                                        <div className="text-gray-500">{n.body}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </DriverShell>
    );
}
