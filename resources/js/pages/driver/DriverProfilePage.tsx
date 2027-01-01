import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, LogOut, ShieldCheck, Upload } from 'lucide-react';
import api from '@/lib/api';
import { resetEcho } from '@/lib/echo';
import DriverShell from '@/components/DriverShell';
import { useAuthStore } from '@/stores/authStore';

export default function DriverProfilePage() {
    const navigate = useNavigate();
    const { user, logout } = useAuthStore();
    const [docs, setDocs] = useState<Array<{ id: number; document_type: string; status: string; original_name?: string; rejection_reason?: string }>>([]);
    const [docType, setDocType] = useState('valid_id');
    const [file, setFile] = useState<File | null>(null);

    const loadDocs = () => {
        api.get('/driver/documents').then((r) => setDocs(r.data.documents || [])).catch(() => {});
    };

    useEffect(() => {
        if (user?.role === 'driver') loadDocs();
    }, [user]);

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file) return;
        const form = new FormData();
        form.append('document_type', docType);
        form.append('file', file);
        await api.post('/driver/documents', form, { headers: { 'Content-Type': 'multipart/form-data' } });
        setFile(null);
        loadDocs();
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

    const profile = (user as any)?.driver_profile;

    return (
        <DriverShell>
            <header className="px-4 py-4 bg-white border-b border-gray-100 flex items-center justify-between">
                <h1 className="font-display font-bold text-xl">Driver Profile</h1>
                <button type="button" onClick={handleLogout} className="text-xs font-bold text-red-600 flex items-center gap-1">
                    <LogOut className="w-4 h-4" /> Logout
                </button>
            </header>

            <div className="p-4 space-y-4">
                <div className="p-4 rounded-2xl bg-[#F7F7F7] space-y-1 text-xs">
                    <div className="text-base font-bold text-[#292929]">{user?.name}</div>
                    <div className="text-gray-500">{user?.email} &bull; {user?.phone}</div>
                    <div className="pt-2 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#FF6B00]" />
                        <span className="font-bold uppercase">Verification: {profile?.verification_status || 'pending'}</span>
                    </div>
                    {profile?.primary_vehicle && (
                        <div className="text-gray-600">
                            Vehicle: {profile.primary_vehicle.make} {profile.primary_vehicle.model} ({profile.primary_vehicle.plate_number})
                        </div>
                    )}
                </div>

                <form onSubmit={handleUpload} className="p-4 rounded-2xl border border-gray-200 space-y-3">
                    <div className="text-xs font-bold uppercase text-gray-500">Upload / Update Verification Document</div>
                    <select value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border">
                        <option value="valid_id">Government Valid ID</option>
                        <option value="drivers_license">Driver's License</option>
                        <option value="vehicle_registration">Vehicle OR / CR</option>
                        <option value="vehicle_photo_front">Vehicle Front Photo</option>
                        <option value="vehicle_photo_side">Vehicle Side Photo</option>
                    </select>
                    <label className="flex items-center justify-center gap-2 p-3 rounded-xl bg-[#F7F7F7] border border-dashed border-gray-300 text-xs font-semibold cursor-pointer">
                        <Upload className="w-4 h-4 text-[#FF6B00]" />
                        {file ? file.name : 'Choose Document'}
                        <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                    </label>
                    <button type="submit" disabled={!file} className="w-full py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold disabled:opacity-50">
                        Upload Document
                    </button>
                </form>

                <div className="space-y-2">
                    <div className="text-xs font-bold uppercase text-gray-400">Submitted Documents</div>
                    {docs.map((d) => (
                        <div key={d.id} className="p-3 rounded-2xl border border-gray-200 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                                <FileText className="w-4 h-4 text-[#FF6B00]" />
                                <div>
                                    <div className="font-bold uppercase">{d.document_type.replaceAll('_', ' ')}</div>
                                    <div className="text-[11px] text-gray-400">{d.original_name}</div>
                                </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F7F7F7] font-bold uppercase text-[10px]">
                                {d.status}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </DriverShell>
    );
}
