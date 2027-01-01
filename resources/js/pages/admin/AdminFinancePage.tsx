import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import AdminShell from '@/components/AdminShell';

interface FinanceSummary {
    totals: {
        gross_revenue: number;
        driver_earnings: number;
        platform_commission: number;
        refunded_amount: number;
        pending_payouts_amount: number;
    };
    payments: Array<{
        id: number;
        reference: string;
        method: string;
        amount: number;
        status: string;
        booking?: { tracking_number: string };
        user?: { name: string };
    }>;
    payouts: Array<{
        id: number;
        reference: string;
        amount: number;
        method: string;
        account_name: string;
        account_number: string;
        status: string;
        driver_profile?: { user?: { name: string } };
    }>;
}

export default function AdminFinancePage() {
    const [data, setData] = useState<FinanceSummary | null>(null);

    const load = () => {
        api.get('/admin/finance/summary').then((r) => setData(r.data));
    };

    useEffect(() => {
        load();
    }, []);

    const handlePayout = async (id: number, action: 'approve' | 'reject') => {
        const notes = action === 'reject' ? prompt('Reason for rejecting payout:') || 'Invalid account details' : 'Disbursed';
        await api.post(`/admin/finance/payouts/${id}/process`, { action, notes });
        load();
    };

    const handleRefund = async (id: number) => {
        const reason = prompt('Reason for refund:');
        if (!reason) return;
        await api.post(`/admin/finance/payments/${id}/refund`, { reason });
        load();
    };

    return (
        <AdminShell title="Financial Management, Commissions & Payouts">
            {data && (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                        {[
                            { label: 'Gross Revenue', value: `₱${data.totals.gross_revenue.toFixed(2)}` },
                            { label: 'Driver Earnings', value: `₱${data.totals.driver_earnings.toFixed(2)}` },
                            { label: 'Platform Commission', value: `₱${data.totals.platform_commission.toFixed(2)}`, orange: true },
                            { label: 'Pending Payouts', value: `₱${data.totals.pending_payouts_amount.toFixed(2)}` },
                            { label: 'Refunded', value: `₱${data.totals.refunded_amount.toFixed(2)}` },
                        ].map((k) => (
                            <div key={k.label} className="bg-white rounded-2xl p-4 border border-gray-200">
                                <div className="text-[10px] font-bold uppercase text-gray-400">{k.label}</div>
                                <div className={`font-display font-extrabold text-xl mt-1 ${k.orange ? 'text-[#FF6B00]' : 'text-[#292929]'}`}>
                                    {k.value}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
                        <div className="px-4 py-3 border-b border-gray-100 font-bold text-sm">Driver Payout Requests</div>
                        <table className="w-full text-left text-xs">
                            <thead className="bg-[#F7F7F7] text-gray-500 uppercase text-[10px]">
                                <tr>
                                    <th className="p-3">Ref</th>
                                    <th className="p-3">Driver</th>
                                    <th className="p-3">Account</th>
                                    <th className="p-3">Amount</th>
                                    <th className="p-3">Status</th>
                                    <th className="p-3">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {data.payouts.map((p) => (
                                    <tr key={p.id}>
                                        <td className="p-3 font-bold">{p.reference}</td>
                                        <td className="p-3">{p.driver_profile?.user?.name}</td>
                                        <td className="p-3 uppercase">{p.method} &bull; {p.account_name} ({p.account_number})</td>
                                        <td className="p-3 font-bold text-[#FF6B00]">₱{Number(p.amount).toFixed(2)}</td>
                                        <td className="p-3 uppercase font-bold">{p.status}</td>
                                        <td className="p-3 space-x-2">
                                            {p.status === 'pending' && (
                                                <>
                                                    <button type="button" onClick={() => handlePayout(p.id, 'approve')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">
                                                        Pay
                                                    </button>
                                                    <button type="button" onClick={() => handlePayout(p.id, 'reject')} className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 font-bold">
                                                        Reject
                                                    </button>
                                                </>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
                        <div className="px-4 py-3 border-b border-gray-100 font-bold text-sm">Payment Transactions</div>
                        <table className="w-full text-left text-xs">
                            <thead className="bg-[#F7F7F7] text-gray-500 uppercase text-[10px]">
                                <tr>
                                    <th className="p-3">Reference</th>
                                    <th className="p-3">Booking</th>
                                    <th className="p-3">Customer</th>
                                    <th className="p-3">Method</th>
                                    <th className="p-3">Amount</th>
                                    <th className="p-3">Status</th>
                                    <th className="p-3">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {data.payments.map((pay) => (
                                    <tr key={pay.id}>
                                        <td className="p-3 font-bold">{pay.reference}</td>
                                        <td className="p-3">{pay.booking?.tracking_number}</td>
                                        <td className="p-3">{pay.user?.name}</td>
                                        <td className="p-3 uppercase">{pay.method}</td>
                                        <td className="p-3 font-bold">₱{Number(pay.amount).toFixed(2)}</td>
                                        <td className="p-3 uppercase font-bold">{pay.status}</td>
                                        <td className="p-3">
                                            {pay.status === 'paid' && (
                                                <button type="button" onClick={() => handleRefund(pay.id)} className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 font-bold">
                                                    Refund
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </AdminShell>
    );
}
