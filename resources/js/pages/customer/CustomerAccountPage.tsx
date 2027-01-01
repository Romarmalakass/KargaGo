import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, CreditCard, HelpCircle, LogOut, MapPin, Plus, Tag, Trash2, User } from 'lucide-react';
import api from '@/lib/api';
import { resetEcho } from '@/lib/echo';
import CustomerShell from '@/components/CustomerShell';
import { useAuthStore } from '@/stores/authStore';
import { NotificationItem, Promotion, SavedAddress } from '@/types/logistics';

type AccountTab = 'profile' | 'addresses' | 'promos' | 'notifications' | 'transactions' | 'support';

export default function CustomerAccountPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const initialTab = (searchParams.get('tab') as AccountTab) || 'profile';
    const prefilledBookingId = searchParams.get('booking') || '';

    const { user, setUser, logout } = useAuthStore();
    const [tab, setTab] = useState<AccountTab>(initialTab);

    const [name, setName] = useState(user?.name || '');
    const [phone, setPhone] = useState(user?.phone || '');
    const [saveMsg, setSaveMsg] = useState<string | null>(null);

    const [addresses, setAddresses] = useState<SavedAddress[]>([]);
    const [newLabel, setNewLabel] = useState('');
    const [newAddress, setNewAddress] = useState('');

    const [promotions, setPromotions] = useState<Promotion[]>([]);
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [transactions, setTransactions] = useState<Array<{ id: number; reference: string; method: string; amount: number; status: string; created_at: string }>>([]);
    const [complaints, setComplaints] = useState<Array<{ id: number; subject: string; status: string; category: string; description: string }>>([]);
    const [subject, setSubject] = useState('');
    const [description, setDescription] = useState('');

    useEffect(() => {
        setTab((searchParams.get('tab') as AccountTab) || 'profile');
    }, [searchParams]);

    useEffect(() => {
        api.get('/promotions').then((r) => setPromotions(r.data.promotions || [])).catch(() => {});
        if (!user) return;
        setName(user.name);
        setPhone(user.phone || '');
        if (user.role === 'customer') {
            api.get('/customer/addresses').then((r) => setAddresses(r.data.addresses || [])).catch(() => {});
            api.get('/customer/transactions').then((r) => setTransactions(r.data.transactions?.data || [])).catch(() => {});
        }
        api.get('/notifications').then((r) => setNotifications(r.data.notifications || [])).catch(() => {});
        api.get('/complaints').then((r) => setComplaints(r.data.complaints || [])).catch(() => {});
    }, [user]);

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await api.put('/auth/profile', { name, phone });
            setUser(res.data.user);
            setSaveMsg('Profile updated!');
            setTimeout(() => setSaveMsg(null), 2500);
        } catch {
            // handled
        }
    };

    const handleAddAddress = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newLabel || !newAddress) return;
        const res = await api.post('/customer/addresses', {
            label: newLabel,
            address: newAddress,
            latitude: 14.5566,
            longitude: 121.0235,
        });
        setAddresses([res.data.address, ...addresses]);
        setNewLabel('');
        setNewAddress('');
    };

    const handleDeleteAddress = async (id: number) => {
        await api.delete(`/customer/addresses/${id}`);
        setAddresses(addresses.filter((a) => a.id !== id));
    };

    const handleSubmitComplaint = async (e: React.FormEvent) => {
        e.preventDefault();
        const res = await api.post('/complaints', {
            booking_id: prefilledBookingId ? Number(prefilledBookingId) : undefined,
            category: 'delivery_issue',
            subject,
            description,
        });
        setComplaints([res.data.complaint, ...complaints]);
        setSubject('');
        setDescription('');
    };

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

    return (
        <CustomerShell>
            <header className="px-4 py-4 border-b border-gray-100 bg-white sticky top-0 z-20">
                <div className="flex items-center justify-between mb-3">
                    <h1 className="font-display font-bold text-xl">
                        {tab === 'promos' ? 'Promos & Coupons' : 'Account'}
                    </h1>
                    {user && (
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="inline-flex items-center gap-1 text-xs font-bold text-red-600"
                        >
                            <LogOut className="w-4 h-4" /> Logout
                        </button>
                    )}
                </div>

                <div className="flex gap-2 overflow-x-auto pb-1">
                    {[
                        { id: 'profile', label: 'Profile', icon: User },
                        { id: 'addresses', label: 'Saved Places', icon: MapPin },
                        { id: 'promos', label: 'Promos', icon: Tag },
                        { id: 'notifications', label: 'Alerts', icon: Bell },
                        { id: 'transactions', label: 'Payments', icon: CreditCard },
                        { id: 'support', label: 'Support', icon: HelpCircle },
                    ].map((t) => {
                        const Icon = t.icon;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setTab(t.id as AccountTab)}
                                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                                    tab === t.id
                                        ? 'bg-[#FF6B00] text-white'
                                        : 'bg-[#F7F7F7] text-gray-600'
                                }`}
                            >
                                <Icon className="w-3.5 h-3.5" />
                                {t.label}
                            </button>
                        );
                    })}
                </div>
            </header>

            <div className="p-4 space-y-4 flex-1">
                {tab === 'profile' && (
                    !user ? (
                        <button
                            type="button"
                            onClick={() => navigate('/auth')}
                            className="w-full py-3.5 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm"
                        >
                            Sign In / Create Account
                        </button>
                    ) : (
                        <form onSubmit={handleSaveProfile} className="space-y-3">
                            {saveMsg && <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">{saveMsg}</div>}
                            <div>
                                <label className="text-xs font-semibold text-gray-500">Full Name</label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full mt-1 bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-gray-500">Mobile Number</label>
                                <input
                                    type="text"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="w-full mt-1 bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200"
                                />
                            </div>
                            <button type="submit" className="w-full py-3.5 rounded-2xl bg-[#FF6B00] text-white font-bold text-sm">
                                Save Changes
                            </button>
                        </form>
                    )
                )}

                {tab === 'addresses' && (
                    <div className="space-y-4">
                        <form onSubmit={handleAddAddress} className="p-4 rounded-2xl bg-[#F7F7F7] space-y-2.5">
                            <div className="text-xs font-bold uppercase text-gray-500">Add Saved Location</div>
                            <input
                                type="text"
                                required
                                value={newLabel}
                                onChange={(e) => setNewLabel(e.target.value)}
                                placeholder="Label (e.g. Warehouse, Home)"
                                className="w-full bg-white rounded-xl px-3 py-2.5 text-xs border border-gray-200"
                            />
                            <input
                                type="text"
                                required
                                value={newAddress}
                                onChange={(e) => setNewAddress(e.target.value)}
                                placeholder="Full street address"
                                className="w-full bg-white rounded-xl px-3 py-2.5 text-xs border border-gray-200"
                            />
                            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold flex items-center justify-center gap-1">
                                <Plus className="w-4 h-4" /> Save Address
                            </button>
                        </form>
                        {addresses.map((a) => (
                            <div key={a.id} className="p-3.5 rounded-2xl border border-gray-200 flex items-center justify-between">
                                <div>
                                    <div className="text-sm font-bold">{a.label}</div>
                                    <div className="text-xs text-gray-500">{a.address}</div>
                                </div>
                                <button type="button" onClick={() => handleDeleteAddress(a.id)} className="p-2 text-red-500">
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'promos' && (
                    <div className="space-y-3">
                        {promotions.map((p) => (
                            <div key={p.id} className="p-4 rounded-2xl border border-[#FFD5B8] bg-[#FFF3EB]">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="font-bold text-sm text-[#292929]">{p.title}</span>
                                    {p.badge_text && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-[#FF6B00] text-white text-[10px] font-extrabold">
                                            {p.badge_text}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-gray-600 mb-2">{p.description}</p>
                                <div className="flex gap-2 flex-wrap">
                                    {p.coupons?.map((c) => (
                                        <span key={c.id} className="px-3 py-1 rounded-lg bg-white border border-[#FF6B00] text-xs font-extrabold text-[#FF6B00]">
                                            CODE: {c.code}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'notifications' && (
                    <div className="space-y-2.5">
                        {notifications.length === 0 ? (
                            <div className="text-xs text-gray-400 text-center py-8">No notifications yet.</div>
                        ) : (
                            notifications.map((n) => (
                                <div key={n.id} className="p-3.5 rounded-2xl border border-gray-200 bg-white">
                                    <div className="text-xs font-bold text-[#292929]">{n.title}</div>
                                    <div className="text-xs text-gray-500 mt-0.5">{n.body}</div>
                                </div>
                            ))
                        )}
                    </div>
                )}

                {tab === 'transactions' && (
                    <div className="space-y-2.5">
                        {transactions.map((tx) => (
                            <div key={tx.id} className="p-3.5 rounded-2xl border border-gray-200 flex items-center justify-between text-xs">
                                <div>
                                    <div className="font-bold">{tx.reference}</div>
                                    <div className="text-gray-400 uppercase">{tx.method} &bull; {tx.status}</div>
                                </div>
                                <div className="font-bold text-[#FF6B00]">₱{Number(tx.amount).toFixed(2)}</div>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'support' && (
                    <div className="space-y-4">
                        <form onSubmit={handleSubmitComplaint} className="p-4 rounded-2xl bg-[#F7F7F7] space-y-2.5">
                            <div className="text-xs font-bold uppercase text-gray-500">Report an Issue</div>
                            <input
                                type="text"
                                required
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                placeholder="Subject"
                                className="w-full bg-white rounded-xl px-3 py-2.5 text-xs border border-gray-200"
                            />
                            <textarea
                                rows={3}
                                required
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Describe what happened..."
                                className="w-full bg-white rounded-xl px-3 py-2.5 text-xs border border-gray-200"
                            />
                            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold">
                                Submit Ticket
                            </button>
                        </form>
                        {complaints.map((c) => (
                            <div key={c.id} className="p-3.5 rounded-2xl border border-gray-200 text-xs">
                                <div className="flex justify-between font-bold">
                                    <span>{c.subject}</span>
                                    <span className="text-[#FF6B00] uppercase">{c.status}</span>
                                </div>
                                <p className="text-gray-500 mt-1">{c.description}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </CustomerShell>
    );
}
