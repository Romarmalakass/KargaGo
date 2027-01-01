import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Briefcase, DollarSign, LayoutDashboard, Navigation, User } from 'lucide-react';

export default function DriverShell({ children }: { children: React.ReactNode }) {
    const location = useLocation();

    const navItems = [
        { to: '/driver', label: 'Home', icon: LayoutDashboard },
        { to: '/driver/marketplace', label: 'Orders', icon: Briefcase },
        { to: '/driver/active', label: 'Active', icon: Navigation },
        { to: '/driver/earnings', label: 'Earnings', icon: DollarSign },
        { to: '/driver/profile', label: 'Profile', icon: User },
    ];

    return (
        <div className="min-h-screen bg-[#F7F7F7] flex flex-col">
            <div className="flex-1 flex flex-col w-full max-w-2xl mx-auto bg-white md:shadow-xl min-h-screen relative">
                <main className="flex-1 flex flex-col pb-20">{children}</main>

                <nav className="fixed bottom-0 left-0 right-0 z-40 max-w-2xl mx-auto bg-[#292929] text-gray-400 px-2 py-2 flex items-center justify-around">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active =
                            item.to === '/driver'
                                ? location.pathname === '/driver'
                                : location.pathname.startsWith(item.to);
                        return (
                            <Link
                                key={item.to}
                                to={item.to}
                                className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl transition ${
                                    active ? 'text-[#FF6B00] font-bold' : 'hover:text-white'
                                }`}
                            >
                                <Icon className="w-5 h-5" />
                                <span className="text-[11px]">{item.label}</span>
                            </Link>
                        );
                    })}
                </nav>
            </div>
        </div>
    );
}
