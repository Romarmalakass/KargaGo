import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import AdminShell from '@/components/AdminShell';
import { VehicleCategory } from '@/types/logistics';

export default function AdminPricingPage() {
    const [vehicles, setVehicles] = useState<(VehicleCategory & { is_active: boolean })[]>([]);
    const [settings, setSettings] = useState<Array<{ key: string; value: string; description: string; group: string }>>([]);
    const [promoTitle, setPromoTitle] = useState('');
    const [promoCode, setPromoCode] = useState('');
    const [promoValue, setPromoValue] = useState('50');
    const [msg, setMsg] = useState<string | null>(null);

    const load = () => {
        api.get('/admin/vehicles').then((r) => setVehicles(r.data.vehicles || []));
        api.get('/admin/settings').then((r) => setSettings(r.data.settings || []));
    };

    useEffect(() => {
        load();
    }, []);

    const saveVehicle = async (v: VehicleCategory & { is_active: boolean }) => {
        await api.put(`/admin/vehicles/${v.id}`, {
            base_fare: v.base_fare,
            per_km_rate: v.per_km_rate,
            minimum_fare: v.minimum_fare,
            per_stop_fee: v.per_stop_fee,
            max_weight_kg: v.max_weight_kg,
            is_active: v.is_active,
        });
        setMsg(`Saved ${v.name} rates.`);
        setTimeout(() => setMsg(null), 2000);
    };

    const saveSettings = async (e: React.FormEvent) => {
        e.preventDefault();
        await api.put('/admin/settings', {
            settings: settings.map((s) => ({ key: s.key, value: s.value })),
        });
        setMsg('System settings saved!');
        setTimeout(() => setMsg(null), 2000);
    };

    const createPromo = async (e: React.FormEvent) => {
        e.preventDefault();
        await api.post('/admin/promotions', {
            title: promoTitle,
            discount_type: 'fixed',
            discount_value: Number(promoValue),
            coupon_code: promoCode,
        });
        setPromoTitle('');
        setPromoCode('');
        setMsg('Promotion & coupon created!');
    };

    return (
        <AdminShell title="Vehicle Rates, Dispatch Rules & Promotions">
            {msg && <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">{msg}</div>}

            <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4 overflow-x-auto">
                <h2 className="font-bold text-sm">Vehicle Categories &amp; Pricing Matrix</h2>
                <table className="w-full text-left text-xs">
                    <thead className="bg-[#F7F7F7] text-gray-500 uppercase text-[10px]">
                        <tr>
                            <th className="p-2.5">Vehicle</th>
                            <th className="p-2.5">Base (₱)</th>
                            <th className="p-2.5">Per KM (₱)</th>
                            <th className="p-2.5">Min Fare</th>
                            <th className="p-2.5">Stop Fee</th>
                            <th className="p-2.5">Max kg</th>
                            <th className="p-2.5">Active</th>
                            <th className="p-2.5">Save</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {vehicles.map((v, idx) => (
                            <tr key={v.id}>
                                <td className="p-2.5 font-bold">{v.name}</td>
                                <td className="p-2.5">
                                    <input
                                        type="number"
                                        value={v.base_fare}
                                        onChange={(e) => {
                                            const copy = [...vehicles];
                                            copy[idx] = { ...v, base_fare: Number(e.target.value) };
                                            setVehicles(copy);
                                        }}
                                        className="w-20 bg-[#F7F7F7] rounded-lg px-2 py-1 border"
                                    />
                                </td>
                                <td className="p-2.5">
                                    <input
                                        type="number"
                                        value={v.per_km_rate}
                                        onChange={(e) => {
                                            const copy = [...vehicles];
                                            copy[idx] = { ...v, per_km_rate: Number(e.target.value) };
                                            setVehicles(copy);
                                        }}
                                        className="w-20 bg-[#F7F7F7] rounded-lg px-2 py-1 border"
                                    />
                                </td>
                                <td className="p-2.5">
                                    <input
                                        type="number"
                                        value={v.minimum_fare}
                                        onChange={(e) => {
                                            const copy = [...vehicles];
                                            copy[idx] = { ...v, minimum_fare: Number(e.target.value) };
                                            setVehicles(copy);
                                        }}
                                        className="w-20 bg-[#F7F7F7] rounded-lg px-2 py-1 border"
                                    />
                                </td>
                                <td className="p-2.5">
                                    <input
                                        type="number"
                                        value={v.per_stop_fee}
                                        onChange={(e) => {
                                            const copy = [...vehicles];
                                            copy[idx] = { ...v, per_stop_fee: Number(e.target.value) };
                                            setVehicles(copy);
                                        }}
                                        className="w-20 bg-[#F7F7F7] rounded-lg px-2 py-1 border"
                                    />
                                </td>
                                <td className="p-2.5">
                                    <input
                                        type="number"
                                        value={v.max_weight_kg}
                                        onChange={(e) => {
                                            const copy = [...vehicles];
                                            copy[idx] = { ...v, max_weight_kg: Number(e.target.value) };
                                            setVehicles(copy);
                                        }}
                                        className="w-20 bg-[#F7F7F7] rounded-lg px-2 py-1 border"
                                    />
                                </td>
                                <td className="p-2.5">
                                    <input
                                        type="checkbox"
                                        checked={v.is_active}
                                        onChange={(e) => {
                                            const copy = [...vehicles];
                                            copy[idx] = { ...v, is_active: e.target.checked };
                                            setVehicles(copy);
                                        }}
                                        className="accent-[#FF6B00]"
                                    />
                                </td>
                                <td className="p-2.5">
                                    <button type="button" onClick={() => saveVehicle(v)} className="px-3 py-1 rounded-lg bg-[#FF6B00] text-white font-bold">
                                        Save
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={saveSettings} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
                    <h2 className="font-bold text-sm">Dispatch, POD &amp; Commission Settings</h2>
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                        {settings.map((s, idx) => (
                            <div key={s.key} className="flex items-center justify-between gap-3 text-xs bg-[#F7F7F7] p-2.5 rounded-xl">
                                <div>
                                    <div className="font-bold">{s.key}</div>
                                    <div className="text-[11px] text-gray-400">{s.description}</div>
                                </div>
                                <input
                                    type="text"
                                    value={s.value}
                                    onChange={(e) => {
                                        const copy = [...settings];
                                        copy[idx] = { ...s, value: e.target.value };
                                        setSettings(copy);
                                    }}
                                    className="w-28 bg-white rounded-lg px-2 py-1 border font-bold text-right"
                                />
                            </div>
                        ))}
                    </div>
                    <button type="submit" className="w-full py-3 rounded-xl bg-[#292929] text-white text-xs font-bold">
                        Save System Settings
                    </button>
                </form>

                <form onSubmit={createPromo} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
                    <h2 className="font-bold text-sm">Create Promo &amp; Coupon Code</h2>
                    <input type="text" required value={promoTitle} onChange={(e) => setPromoTitle(e.target.value)} placeholder="Promotion Title" className="w-full bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border" />
                    <div className="grid grid-cols-2 gap-2">
                        <input type="text" required value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} placeholder="COUPON CODE" className="bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border uppercase font-bold" />
                        <input type="number" required min={1} value={promoValue} onChange={(e) => setPromoValue(e.target.value)} placeholder="Discount (₱)" className="bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border" />
                    </div>
                    <button type="submit" className="w-full py-3 rounded-xl bg-[#FF6B00] text-white text-xs font-bold">
                        Publish Promotion
                    </button>
                </form>
            </div>
        </AdminShell>
    );
}
