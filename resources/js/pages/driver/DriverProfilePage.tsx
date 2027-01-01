import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2, FileText, LogOut, Phone, ShieldCheck, Star, Truck, Upload, User } from 'lucide-react';
import api from '@/lib/api';
import { resetEcho } from '@/lib/echo';
import DriverShell from '@/components/DriverShell';
import { useAuthStore } from '@/stores/authStore';

export default function DriverProfilePage() {
    const navigate = useNavigate();
    const { user, setUser, logout } = useAuthStore();
    const [docs, setDocs] = useState<Array<{ id: number; document_type: string; status: string; original_name?: string; rejection_reason?: string }>>([]);
    const [docType, setDocType] = useState('valid_id');
    const [file, setFile] = useState<File | null>(null);

    const [name, setName] = useState(user?.name || '');
    const [phone, setPhone] = useState(user?.phone || '');
    const [savingProfile, setSavingProfile] = useState(false);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);
    const [uploadingVehicle, setUploadingVehicle] = useState(false);
    const [uploadingDoc, setUploadingDoc] = useState(false);
    const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

    const refreshUser = async () => {
        try {
            const res = await api.get('/auth/me');
            if (res.data.user) {
                setUser(res.data.user);
            }
        } catch {
            // ignore
        }
    };

    const loadDocs = () => {
        api.get('/driver/documents').then((r) => setDocs(r.data.documents || [])).catch(() => {});
    };

    useEffect(() => {
        if (user?.role === 'driver') {
            setName(user.name || '');
            setPhone(user.phone || '');
            loadDocs();
        }
    }, [user?.id]);

    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = e.target.files?.[0];
        if (!selected) return;
        setFeedback(null);
        setUploadingAvatar(true);
        try {
            const form = new FormData();
            form.append('avatar', selected);
            const res = await api.post('/auth/profile', form, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (res.data.user) setUser(res.data.user);
            setFeedback({ type: 'ok', text: 'Profile picture updated!' });
        } catch (err: any) {
            setFeedback({ type: 'err', text: err.response?.data?.message || 'Failed to upload profile picture.' });
        } finally {
            setUploadingAvatar(false);
            e.target.value = '';
        }
    };

    const handleVehiclePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = e.target.files?.[0];
        if (!selected) return;
        setFeedback(null);
        setUploadingVehicle(true);
        try {
            const form = new FormData();
            form.append('photo', selected);
            await api.post('/driver/vehicle-photo', form, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            await refreshUser();
            setFeedback({ type: 'ok', text: 'Motorcycle / vehicle photo updated!' });
        } catch (err: any) {
            setFeedback({ type: 'err', text: err.response?.data?.message || 'Failed to upload vehicle photo.' });
        } finally {
            setUploadingVehicle(false);
            e.target.value = '';
        }
    };

    const handleSaveDetails = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        setSavingProfile(true);
        try {
            const res = await api.post('/auth/profile', { name, phone });
            if (res.data.user) setUser(res.data.user);
            setFeedback({ type: 'ok', text: 'Contact details saved.' });
        } catch (err: any) {
            setFeedback({ type: 'err', text: err.response?.data?.message || 'Failed to update contact details.' });
        } finally {
            setSavingProfile(false);
        }
    };

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file) return;
        setFeedback(null);
        setUploadingDoc(true);
        try {
            const form = new FormData();
            form.append('document_type', docType);
            form.append('file', file);
            await api.post('/driver/documents', form, { headers: { 'Content-Type': 'multipart/form-data' } });
            setFile(null);
            loadDocs();
            setFeedback({ type: 'ok', text: 'Document uploaded for verification.' });
        } catch (err: any) {
            setFeedback({ type: 'err', text: err.response?.data?.message || 'Document upload failed.' });
        } finally {
            setUploadingDoc(false);
        }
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
    const vehicle = profile?.primary_vehicle;

    return (
        <DriverShell>
            <header className="px-4 py-4 bg-white border-b border-gray-100 flex items-center justify-between sticky top-0 z-20">
                <h1 className="font-display font-bold text-xl text-[#292929]">Driver Profile</h1>
                <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3 py-1.5 rounded-xl bg-red-50 text-xs font-bold text-red-600 flex items-center gap-1"
                >
                    <LogOut className="w-4 h-4" /> Logout
                </button>
            </header>

            <div className="p-4 space-y-4">
                {feedback && (
                    <div
                        className={`p-3 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
                            feedback.type === 'ok'
                                ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                                : 'bg-red-50 border border-red-200 text-red-700'
                        }`}
                    >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{feedback.text}</span>
                    </div>
                )}

                {/* Driver Avatar & Identity Card */}
                <div className="p-4 rounded-3xl bg-[#292929] text-white flex items-center gap-4">
                    <label className="relative cursor-pointer shrink-0 group">
                        <div className="w-20 h-20 rounded-full bg-[#FF6B00] border-2 border-white overflow-hidden flex items-center justify-center text-2xl font-extrabold">
                            {user?.avatar_url ? (
                                <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
                            ) : (
                                <User className="w-9 h-9 text-white" />
                            )}
                        </div>
                        <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#FF6B00] border-2 border-[#292929] flex items-center justify-center shadow">
                            <Camera className="w-4 h-4 text-white" />
                        </span>
                        <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} disabled={uploadingAvatar} />
                    </label>

                    <div className="flex-1 min-w-0 space-y-1">
                        <div className="font-display font-bold text-lg truncate">{user?.name}</div>
                        <div className="text-xs text-gray-300 truncate">{user?.email}</div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    profile?.verification_status === 'approved'
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : 'bg-amber-500/20 text-amber-300'
                                }`}
                            >
                                <ShieldCheck className="w-3 h-3" />
                                {profile?.verification_status || 'pending'}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-bold">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {Number(profile?.rating || 5).toFixed(1)}
                            </span>
                        </div>
                        <div className="text-[11px] text-[#FF6B00] font-semibold">
                            {uploadingAvatar ? 'Uploading profile picture...' : 'Tap photo to change profile picture'}
                        </div>
                    </div>
                </div>

                {/* Motorcycle / Vehicle Photo Card */}
                <div className="p-4 rounded-3xl border border-gray-200 bg-white space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Truck className="w-4 h-4 text-[#FF6B00]" />
                            <span className="text-xs font-bold uppercase text-gray-500">My Motorcycle / Vehicle</span>
                        </div>
                        {vehicle && (
                            <span className="px-2.5 py-0.5 rounded-lg bg-[#FFF3EB] text-[#FF6B00] text-xs font-extrabold">
                                {vehicle.plate_number}
                            </span>
                        )}
                    </div>

                    <div className="relative h-44 w-full rounded-2xl bg-[#F7F7F7] border border-dashed border-gray-300 overflow-hidden flex items-center justify-center">
                        {vehicle?.photo_url ? (
                            <img src={vehicle.photo_url} alt="Driver vehicle" className="w-full h-full object-cover" />
                        ) : (
                            <div className="text-center px-4 space-y-1">
                                <div className="text-3xl">🛵</div>
                                <div className="text-xs font-bold text-[#292929]">No motorcycle / vehicle photo yet</div>
                                <div className="text-[11px] text-gray-400">Customers will see this photo while tracking your arrival</div>
                            </div>
                        )}
                    </div>

                    {vehicle && (
                        <div className="text-xs text-gray-600 flex items-center justify-between">
                            <span>
                                <strong className="text-[#292929]">{vehicle.make} {vehicle.model}</strong>
                                {vehicle.color ? ` • ${vehicle.color}` : ''}
                            </span>
                            <span className="text-[11px] font-semibold text-gray-400">{vehicle.category?.name}</span>
                        </div>
                    )}

                    <label className="w-full py-3 rounded-2xl bg-[#FF6B00] hover:bg-[#E85E00] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition">
                        <Camera className="w-4 h-4" />
                        {uploadingVehicle
                            ? 'Uploading Vehicle Photo...'
                            : vehicle?.photo_url
                            ? 'Change Motorcycle / Vehicle Photo'
                            : 'Upload Motorcycle / Vehicle Photo'}
                        <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleVehiclePhotoChange}
                            disabled={uploadingVehicle}
                        />
                    </label>
                </div>

                {/* Contact Details Form */}
                <form onSubmit={handleSaveDetails} className="p-4 rounded-3xl border border-gray-200 bg-white space-y-3">
                    <div className="text-xs font-bold uppercase text-gray-500 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#FF6B00]" /> Driver Contact Info (Used for Customer Call)
                    </div>
                    <div className="space-y-2">
                        <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Full Name"
                            className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-2.5 text-sm border border-gray-200"
                        />
                        <input
                            type="tel"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="Mobile Number (+639...)"
                            className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-2.5 text-sm border border-gray-200"
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={savingProfile}
                        className="w-full py-2.5 rounded-xl bg-[#292929] text-white text-xs font-bold disabled:opacity-50"
                    >
                        {savingProfile ? 'Saving...' : 'Save Contact Info'}
                    </button>
                </form>

                {/* Verification Documents Upload */}
                <form onSubmit={handleUpload} className="p-4 rounded-3xl border border-gray-200 bg-white space-y-3">
                    <div className="text-xs font-bold uppercase text-gray-500">Upload / Update Verification Document</div>
                    <select value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border">
                        <option value="valid_id">Government Valid ID</option>
                        <option value="drivers_license">Driver's License</option>
                        <option value="vehicle_registration">Vehicle OR / CR</option>
                        <option value="vehicle_photo_front">Vehicle Front Photo (Doc)</option>
                        <option value="vehicle_photo_side">Vehicle Side Photo (Doc)</option>
                    </select>
                    <label className="flex items-center justify-center gap-2 p-3 rounded-xl bg-[#F7F7F7] border border-dashed border-gray-300 text-xs font-semibold cursor-pointer">
                        <Upload className="w-4 h-4 text-[#FF6B00]" />
                        {file ? file.name : 'Choose Document'}
                        <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                    </label>
                    <button type="submit" disabled={!file || uploadingDoc} className="w-full py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold disabled:opacity-50">
                        {uploadingDoc ? 'Uploading...' : 'Upload Document'}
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
