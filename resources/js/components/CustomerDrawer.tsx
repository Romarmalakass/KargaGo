import React from 'react';
import { Link } from 'react-router-dom';
import {
    Award,
    ChevronRight,
    ClipboardList,
    FileSpreadsheet,
    HelpCircle,
    Settings,
    ShieldCheck,
    Tag,
    Truck,
    Users,
    Wallet,
    X,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';

interface CustomerDrawerProps {
    open: boolean;
    onClose: () => void;
}

export default function CustomerDrawer({ open, onClose }: CustomerDrawerProps) {
    const { user } = useAuthStore();

    if (!open) return null;

    const menuItems = [
        { label: 'Orders', to: '/history', icon: ClipboardList },
        { label: 'Wallet', to: '/account?tab=transactions', icon: Wallet },
        { label: 'Delivery Form', to: '/book', icon: FileSpreadsheet, badge: 'New' },
        { label: 'My Drivers', to: '/history', icon: Users },
        { label: 'Rewards', to: '/account?tab=promos', icon: Award },
        { label: 'Coupon Shop', to: '/account?tab=promos', icon: Tag },
        { label: 'Help Center', to: '/account?tab=support', icon: HelpCircle },
        { label: 'Settings', to: '/account', icon: Settings },
    ];

    return (
        <div className="fixed inset-0 z-50 flex">
            <div className="fixed inset-0 bg-black/45 transition-opacity" onClick={onClose} />

            <aside className="relative w-[82%] max-w-xs bg-white h-full z-10 flex flex-col justify-between shadow-2xl">
                <div>
                    <div className="px-5 pt-6 pb-4 flex items-center justify-between border-b border-gray-100">
                        <Link to={user ? '/account' : '/auth'} onClick={onClose} className="flex items-center gap-3 flex-1 min-w-0">
                            <div className="w-11 h-11 rounded-full bg-gray-200 flex items-center justify-center font-bold text-gray-600 shrink-0 overflow-hidden">
                                {user?.avatar_url ? (
                                    <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
                                ) : (
                                    (user?.name || 'G').charAt(0).toUpperCase()
                                )}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="font-bold text-base text-[#292929] truncate">
                                    {user ? user.name : 'Sign In / Register'}
                                </div>
                                {user && (
                                    <div className="text-[11px] text-gray-400 truncate">
                                        {user.username ? `@${user.username}` : (user.phone || user.email)}
                                    </div>
                                )}
                            </div>
                            <ChevronRight className="w-5 h-5 text-gray-400" />
                        </Link>
                        <button type="button" onClick={onClose} className="p-1.5 ml-2 rounded-lg text-gray-400 hover:bg-gray-100">
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    <nav className="py-3 px-3 space-y-1">
                        {menuItems.map((item) => {
                            const Icon = item.icon;
                            return (
                                <Link
                                    key={item.label}
                                    to={item.to}
                                    onClick={onClose}
                                    className="flex items-center justify-between px-3 py-3 rounded-xl hover:bg-[#FFF3EB] transition"
                                >
                                    <div className="flex items-center gap-3.5">
                                        <Icon className="w-5 h-5 text-[#FF6B00]" />
                                        <span className="text-sm font-medium text-[#292929]">{item.label}</span>
                                    </div>
                                    {item.badge && (
                                        <span className="px-2 py-0.5 rounded bg-[#FF6B00] text-white text-[10px] font-bold">
                                            {item.badge}
                                        </span>
                                    )}
                                </Link>
                            );
                        })}

                        <div className="pt-2 mt-2 border-t border-gray-100 space-y-1">
                            <Link
                                to="/driver"
                                onClick={onClose}
                                className="flex items-center gap-3.5 px-3 py-2.5 rounded-xl hover:bg-gray-50 text-xs font-semibold text-gray-600"
                            >
                                <Truck className="w-4 h-4 text-[#FF6B00]" />
                                Driver Portal
                            </Link>
                            <Link
                                to="/admin"
                                onClick={onClose}
                                className="flex items-center gap-3.5 px-3 py-2.5 rounded-xl hover:bg-gray-50 text-xs font-semibold text-gray-600"
                            >
                                <ShieldCheck className="w-4 h-4 text-[#292929]" />
                                Operations Admin
                            </Link>
                        </div>
                    </nav>
                </div>

                <Link
                    to="/account"
                    onClick={onClose}
                    className="p-5 border-t border-gray-100 flex items-center justify-between gap-3 hover:bg-gray-50"
                >
                    <div className="text-xs leading-relaxed">
                        <span className="text-[#292929] font-medium">You&apos;re in </span>
                        <span className="text-[#FF6B00] font-semibold">
                            Manila NCR &amp; Luzon (Rizal, Bulacan, Cavite, Laguna, Quezon, Batangas)
                        </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                </Link>
            </aside>
        </div>
    );
}
