import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ClipboardList, Home, Tag, User } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';

export default function CustomerShell({
    children,
    hideBottomNav = false,
}: {
    children: React.ReactNode;
    hideBottomNav?: boolean;
}) {
    const location = useLocation();
    const { user } = useAuthStore();

    const navItems = [
        { to: '/', label: 'Book', icon: Home },
        { to: '/history', label: 'Orders', icon: ClipboardList },
        { to: '/account?tab=promos', label: 'Promos', icon: Tag },
        { to: user ? '/account' : '/auth', label: user ? 'Account' : 'Sign In', icon: User },
    ];

    const isActive = (to: string) => {
        if (to.includes('?')) {
            return location.pathname + location.search === to;
        }
        return location.pathname === to && !location.search.includes('tab=promos');
    };

    return (
        <div className="min-h-screen bg-[#F7F7F7] flex flex-col">
            <div className="flex-1 flex flex-col w-full max-w-2xl mx-auto bg-white md:shadow-xl md:my-0 min-h-screen relative">
                <main className={`flex-1 flex flex-col ${hideBottomNav ? '' : 'pb-20'}`}>
                    {children}
                </main>

                {!hideBottomNav && (
                    <nav className="fixed bottom-0 left-0 right-0 z-40 max-w-2xl mx-auto bg-white/95 backdrop-blur border-t border-gray-200 px-2 py-2 flex items-center justify-around">
                        {navItems.map((item) => {
                            const Icon = item.icon;
                            const active = isActive(item.to);
                            return (
                                <Link
                                    key={item.label}
                                    to={item.to}
                                    className={`flex flex-col items-center gap-1 px-4 py-1 rounded-xl transition ${
                                        active
                                            ? 'text-[#FF6B00] font-bold'
                                            : 'text-gray-500 hover:text-[#292929]'
                                    }`}
                                >
                                    <Icon className="w-5 h-5" />
                                    <span className="text-[11px]">{item.label}</span>
                                </Link>
                            );
                        })}
                    </nav>
                )}
            </div>
        </div>
    );
}
