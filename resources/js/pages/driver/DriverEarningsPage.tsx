import React, { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import api from '@/lib/api';
import DriverShell from '@/components/DriverShell';

export default function DriverEarningsPage() {
    const [data, setData] = useState<{
        wallet: { balance: number; pending_balance: number; lifetime_earnings: number; lifetime_commission: number; cash_on_hand: number };
        summary: { daily: number; weekly: number; monthly: number };
        transactions: Array<{ id: number; type: string; direction: string; amount: number; description: string; created_at: string }>;
        payouts: Array<{ id: number; reference: string; amount: number; method: string; status: string; created_at: string }>;
    } | null>(null);

    const [amount, setAmount] = useState('200');
    const [method, setMethod] = useState<'gcash' | 'maya' | 'bank_transfer'>('gcash');
    const [accountName, setAccountName] = useState('');
    const [accountNumber, setAccountNumber] = useState('');
    const [msg, setMsg] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = () => {
        api.get('/driver/earnings').then((res) => setData(res.data)).catch(() => {});
    };

    useEffect(() => {
        load();
    }, []);

    const handlePayout = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setMsg(null);
        try {
            await api.post('/driver/payouts', {
                amount: Number(amount),
                method,
                account_name: accountName,
                account_number: accountNumber,
            });
            setMsg('Withdrawal request submitted!');
            setAccountName('');
            setAccountNumber('');
            load();
        } catch (err: any) {
            setError(err.response?.data?.message || 'Withdrawal failed.');
        }
    };

    return (
        <DriverShell>
            <header className="px-4 py-4 bg-white border-b border-gray-100">
                <h1 className="font-display font-bold text-xl">Earnings &amp; Wallet</h1>
            </header>

            {data && (
                <div className="p-4 space-y-5">
                    <div className="p-5 rounded-3xl bg-[#292929] text-white space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-xs text-gray-300 font-semibold">Available Wallet Balance</span>
                            <Wallet className="w-5 h-5 text-[#FF6B00]" />
                        </div>
                        <div className="font-display font-extrabold text-3xl">₱{Number(data.wallet.balance).toFixed(2)}</div>
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-700 text-[11px]">
                            <div>
                                <div className="text-gray-400">Lifetime</div>
                                <div className="font-bold">₱{Number(data.wallet.lifetime_earnings).toFixed(0)}</div>
                            </div>
                            <div>
                                <div className="text-gray-400">Pending Payout</div>
                                <div className="font-bold">₱{Number(data.wallet.pending_balance).toFixed(0)}</div>
                            </div>
                            <div>
                                <div className="text-gray-400">Cash on Hand</div>
                                <div className="font-bold text-amber-400">₱{Number(data.wallet.cash_on_hand).toFixed(0)}</div>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-center">
                        <div className="p-3 rounded-2xl bg-[#FFF3EB]">
                            <div className="text-[10px] font-bold text-[#FF6B00] uppercase">Today</div>
                            <div className="font-bold text-sm">₱{data.summary.daily.toFixed(0)}</div>
                        </div>
                        <div className="p-3 rounded-2xl bg-[#F7F7F7]">
                            <div className="text-[10px] font-bold text-gray-500 uppercase">This Week</div>
                            <div className="font-bold text-sm">₱{data.summary.weekly.toFixed(0)}</div>
                        </div>
                        <div className="p-3 rounded-2xl bg-[#F7F7F7]">
                            <div className="text-[10px] font-bold text-gray-500 uppercase">This Month</div>
                            <div className="font-bold text-sm">₱{data.summary.monthly.toFixed(0)}</div>
                        </div>
                    </div>

                    {/* Withdrawal Form */}
                    <form onSubmit={handlePayout} className="p-4 rounded-2xl border border-gray-200 space-y-3">
                        <div className="text-xs font-bold uppercase text-gray-500">Request Payout Withdrawal</div>
                        {msg && <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">{msg}</div>}
                        {error && <div className="p-2.5 rounded-xl bg-red-50 text-red-700 text-xs font-bold">{error}</div>}
                        <div className="grid grid-cols-2 gap-2">
                            <input type="number" min={200} required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (₱)" className="bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border" />
                            <select value={method} onChange={(e) => setMethod(e.target.value as any)} className="bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border">
                                <option value="gcash">GCash</option>
                                <option value="maya">Maya</option>
                                <option value="bank_transfer">Bank Transfer</option>
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <input type="text" required value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="Account Name" className="bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border" />
                            <input type="text" required value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="Account / Mobile No." className="bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border" />
                        </div>
                        <button type="submit" className="w-full py-3 rounded-2xl bg-[#FF6B00] text-white text-xs font-bold">
                            Withdraw Funds
                        </button>
                    </form>

                    {/* Transactions */}
                    <div className="space-y-2">
                        <div className="text-xs font-bold uppercase text-gray-400">Wallet Ledger</div>
                        {data.transactions.map((t) => (
                            <div key={t.id} className="p-3 rounded-2xl bg-[#F7F7F7] flex items-center justify-between text-xs">
                                <div className="flex items-center gap-2.5">
                                    {t.direction === 'credit' ? (
                                        <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                                    ) : (
                                        <ArrowUpRight className="w-4 h-4 text-red-500" />
                                    )}
                                    <div>
                                        <div className="font-bold">{t.description}</div>
                                        <div className="text-[10px] text-gray-400">{new Date(t.created_at).toLocaleString()}</div>
                                    </div>
                                </div>
                                <div className={`font-bold ${t.direction === 'credit' ? 'text-emerald-600' : 'text-red-600'}`}>
                                    {t.direction === 'credit' ? '+' : '-'}₱{Number(t.amount).toFixed(2)}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </DriverShell>
    );
}
