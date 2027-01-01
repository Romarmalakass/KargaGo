import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import AdminShell from '@/components/AdminShell';

export default function AdminCustomersPage() {
    const [customers, setCustomers] = useState<Array<{ id: number; name: string; email: string; phone: string; status: string; customer_bookings_count: number }>>([]);
    const [complaints, setComplaints] = useState<Array<{ id: number; subject: string; description: string; status: string; reporter?: { name: string } }>>([]);

    const load = () => {
        api.get('/admin/customers').then((r) => setCustomers(r.data.customers || []));
        api.get('/admin/complaints').then((r) => setComplaints(r.data.complaints || []));
    };

    useEffect(() => {
        load();
    }, []);

    const toggleStatus = async (u: { id: number; status: string }) => {
        await api.post(`/admin/users/${u.id}/status`, { status: u.status === 'active' ? 'suspended' : 'active' });
        load();
    };

    const resolveComplaint = async (id: number) => {
        const notes = prompt('Resolution notes:');
        if (!notes) return;
        await api.post(`/admin/complaints/${id}/resolve`, { status: 'resolved', resolution_notes: notes });
        load();
    };

    return (
        <AdminShell title="Customers & Support Complaints">
            <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
                <div className="px-4 py-3 border-b border-gray-100 font-bold text-sm">Customer Directory</div>
                <table className="w-full text-left text-xs">
                    <thead className="bg-[#F7F7F7] text-gray-500 uppercase text-[10px]">
                        <tr>
                            <th className="p-3.5">Name</th>
                            <th className="p-3.5">Email / Phone</th>
                            <th className="p-3.5">Bookings</th>
                            <th className="p-3.5">Status</th>
                            <th className="p-3.5">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {customers.map((c) => (
                            <tr key={c.id}>
                                <td className="p-3.5 font-bold">{c.name}</td>
                                <td className="p-3.5">{c.email} &bull; {c.phone}</td>
                                <td className="p-3.5">{c.customer_bookings_count}</td>
                                <td className="p-3.5 uppercase font-bold">{c.status}</td>
                                <td className="p-3.5">
                                    <button
                                        type="button"
                                        onClick={() => toggleStatus(c)}
                                        className="px-3 py-1 rounded-lg border border-gray-200 font-bold"
                                    >
                                        {c.status === 'active' ? 'Suspend' : 'Activate'}
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                <div className="font-bold text-sm">Customer &amp; Driver Complaints</div>
                {complaints.length === 0 ? (
                    <div className="text-xs text-gray-400">No complaints submitted.</div>
                ) : (
                    complaints.map((cp) => (
                        <div key={cp.id} className="p-3.5 rounded-xl bg-[#F7F7F7] flex items-center justify-between text-xs">
                            <div>
                                <div className="font-bold">{cp.subject} ({cp.reporter?.name})</div>
                                <div className="text-gray-500">{cp.description}</div>
                            </div>
                            {cp.status !== 'resolved' ? (
                                <button type="button" onClick={() => resolveComplaint(cp.id)} className="px-3 py-1.5 rounded-xl bg-[#FF6B00] text-white font-bold">
                                    Resolve
                                </button>
                            ) : (
                                <span className="text-emerald-600 font-bold uppercase">Resolved</span>
                            )}
                        </div>
                    ))
                )}
            </div>
        </AdminShell>
    );
}
