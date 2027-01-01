import React, { useEffect, useState } from 'react';
import { Check, Eye, ShieldAlert, X } from 'lucide-react';
import api from '@/lib/api';
import AdminShell from '@/components/AdminShell';

interface DriverRow {
    id: number;
    verification_status: string;
    is_online: boolean;
    rating: number;
    total_deliveries: number;
    license_number?: string;
    user: { id: number; name: string; email: string; phone: string; status: string };
    primary_vehicle?: { make: string; model: string; plate_number: string; category?: { name: string } };
    documents: Array<{ id: number; document_type: string; status: string; original_name?: string }>;
    wallet?: { balance: number; lifetime_earnings: number };
}

export default function AdminDriversPage() {
    const [drivers, setDrivers] = useState<DriverRow[]>([]);
    const [filter, setFilter] = useState('');

    const load = () => {
        const q = filter ? `?verification_status=${filter}` : '';
        api.get(`/admin/drivers${q}`).then((r) => setDrivers(r.data.drivers || []));
    };

    useEffect(() => {
        load();
    }, [filter]);

    const handleVerify = async (id: number, action: 'approve' | 'reject' | 'suspend') => {
        const reason = action === 'approve' ? undefined : prompt(`Reason to ${action} driver:`) || `Driver ${action}ed`;
        await api.post(`/admin/drivers/${id}/verify`, { action, rejection_reason: reason });
        load();
    };

    const viewPrivateDoc = async (docId: number) => {
        const res = await api.get(`/documents/${docId}/file`, { responseType: 'blob' });
        const url = URL.createObjectURL(res.data);
        window.open(url, '_blank');
    };

    return (
        <AdminShell title="Drivers & Document Verification">
            <div className="flex gap-2 flex-wrap">
                {[
                    { label: 'All Drivers', value: '' },
                    { label: 'Pending Review', value: 'pending' },
                    { label: 'Approved', value: 'approved' },
                    { label: 'Rejected', value: 'rejected' },
                    { label: 'Suspended', value: 'suspended' },
                ].map((f) => (
                    <button
                        key={f.label}
                        type="button"
                        onClick={() => setFilter(f.value)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold ${
                            filter === f.value ? 'bg-[#FF6B00] text-white' : 'bg-white border border-gray-200 text-gray-600'
                        }`}
                    >
                        {f.label}
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {drivers.map((d) => (
                    <div key={d.id} className="bg-white rounded-2xl p-5 border border-gray-200 space-y-3">
                        <div className="flex items-start justify-between">
                            <div>
                                <div className="font-bold text-base text-[#292929]">{d.user.name}</div>
                                <div className="text-xs text-gray-500">{d.user.email} &bull; {d.user.phone}</div>
                                <div className="text-xs text-gray-600 mt-1">
                                    {d.primary_vehicle?.category?.name} &bull; {d.primary_vehicle?.make} {d.primary_vehicle?.model} ({d.primary_vehicle?.plate_number})
                                </div>
                            </div>
                            <span className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase bg-[#FFF3EB] text-[#FF6B00]">
                                {d.verification_status}
                            </span>
                        </div>

                        <div className="flex gap-4 text-xs text-gray-600 bg-[#F7F7F7] p-3 rounded-xl">
                            <span>Rating: <strong>&#9733; {Number(d.rating).toFixed(2)}</strong></span>
                            <span>Deliveries: <strong>{d.total_deliveries}</strong></span>
                            <span>Earned: <strong>₱{Number(d.wallet?.lifetime_earnings || 0).toFixed(0)}</strong></span>
                            <span>{d.is_online ? '🟢 Online' : '⚫ Offline'}</span>
                        </div>

                        {d.documents.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {d.documents.map((doc) => (
                                    <button
                                        key={doc.id}
                                        type="button"
                                        onClick={() => viewPrivateDoc(doc.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F7F7] hover:bg-gray-200 text-[11px] font-semibold"
                                    >
                                        <Eye className="w-3 h-3 text-[#FF6B00]" />
                                        {doc.document_type.replaceAll('_', ' ')}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="flex gap-2 pt-2 border-t border-gray-100">
                            {d.verification_status !== 'approved' && (
                                <button
                                    type="button"
                                    onClick={() => handleVerify(d.id, 'approve')}
                                    className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                                >
                                    <Check className="w-3.5 h-3.5" /> Approve
                                </button>
                            )}
                            {d.verification_status === 'pending' && (
                                <button
                                    type="button"
                                    onClick={() => handleVerify(d.id, 'reject')}
                                    className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold flex items-center gap-1"
                                >
                                    <X className="w-3.5 h-3.5" /> Reject
                                </button>
                            )}
                            {d.verification_status === 'approved' && (
                                <button
                                    type="button"
                                    onClick={() => handleVerify(d.id, 'suspend')}
                                    className="px-3.5 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-bold flex items-center gap-1"
                                >
                                    <ShieldAlert className="w-3.5 h-3.5" /> Suspend
                                </button>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </AdminShell>
    );
}
