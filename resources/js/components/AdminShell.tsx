import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
    BarChart3,
    ClipboardList,
    CreditCard,
    LayoutDashboard,
    LogOut,
    Sliders,
    Truck,
    Users,
} from 'lucide-react';
import api from '@/lib/api';
import { resetEcho } from '@/lib/echo';
import { useAuthStore } from '@/stores/authStore';

export default function AdminShell({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, logout } = useAuthStore();

    const nav = [
        { to: '/admin', label: 'Overview & Live Map', icon: LayoutDashboard },
        { to: '/admin/bookings', label: 'Bookings & Dispatch', icon: ClipboardList },
        { to: '/admin/drivers', label: 'Drivers & Verification', icon: Truck },
        { to: '/admin/customers', label: 'Customers & Complaints', icon: Users },
        { to: '/admin/pricing', label: 'Pricing & Settings', icon: Sliders },
        { to: '/admin/finance', label: 'Finance & Payouts', icon: CreditCard },
        { to: '/admin/analytics', label: 'Reports & Analytics', icon: BarChart3 },
    ];

    const handleLogout = async () => {
        try {
            await api.post('/auth/logout');
        } catch {
            // ignore
        }
        logout();
        resetEcho();
        navigate('/auth');
    };

    if (!user || user.role !== 'admin') {
        return (
            <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6">
                <div className="max-w-sm w-full bg-white rounded-3xl p-8 text-center space-y-4 kargago-shadow">
                    <div className="w-12 h-12 rounded-2xl bg-[#FF6B00] text-white font-extrabold text-xl flex items-center justify-center mx-auto">
                        K
                    </div>
                    <h1 className="font-display font-bold text-xl">KargaGo Operations Admin</h1>
                    <p className="text-xs text-gray-500">Administrator credentials are required to access this console.</p>
                    <Link to="/auth?redirect=/admin" className="block w-full py-3 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm">
                        Admin Sign In
                    </Link>
                    <Link to="/" className="block text-xs text-gray-500 hover:text-[#292929]">
                        Return to Customer App
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#F7F7F7] flex">
            {/* Sidebar */}
            <aside className="w-64 bg-[#292929] text-gray-300 hidden lg:flex flex-col shrink-0">
                <div className="px-6 py-5 border-b border-gray-700 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#FF6B00] text-white font-extrabold flex items-center justify-center">
                        K
                    </div>
                    <div>
                        <div className="font-display font-bold text-white leading-tight">KargaGo</div>
                        <div className="text-[11px] text-[#FF6B00] font-semibold">Dispatch Command</div>
                    </div>
                </div>

                <nav className="flex-1 p-3 space-y-1">
                    {nav.map((item) => {
                        const Icon = item.icon;
                        const active =
                            item.to === '/admin'
                                ? location.pathname === '/admin'
                                : location.pathname.startsWith(item.to);
                        return (
                            <Link
                                key={item.to}
                                to={item.to}
                                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                                    active
                                        ? 'bg-[#FF6B00] text-white'
                                        : 'hover:bg-gray-800 hover:text-white'
                                }`}
                            >
                                <Icon className="w-4 h-4" />
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>

                <div className="p-4 border-t border-gray-700 text-xs flex items-center justify-between">
                    <div className="truncate">
                        <div className="font-bold text-white truncate">{user.name}</div>
                        <div className="text-[10px] text-gray-400">Administrator</div>
                    </div>
                    <button type="button" onClick={handleLogout} className="p-2 rounded-lg hover:bg-gray-800 text-gray-400 hover:text-white">
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <div className="flex-1 flex flex-col min-w-0">
                <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between sticky top-0 z-20">
                    <div>
                        <h1 className="font-display font-bold text-xl text-[#292929]">{title}</h1>
                    </div>
                    <div className="flex items-center gap-2 lg:hidden">
                        {nav.map((item) => (
                            <Link
                                key={item.to}
                                to={item.to}
                                className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F7] text-[11px] font-bold text-[#292929]"
                            >
                                {item.label.split(' ')[0]}
                            </Link>
                        ))}
                    </div>
                </header>
                <main className="p-6 space-y-6 flex-1">{children}</main>
            </div>
        </div>
    );
}
