import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2, LogOut, Phone, RefreshCw, ShieldCheck, Star, Truck, User } from 'lucide-react';
import api from '@/lib/api';
import { resetEcho } from '@/lib/echo';
import DriverShell from '@/components/DriverShell';
import { useAuthStore } from '@/stores/authStore';
import { VehicleCategory } from '@/types/logistics';

declare const __KARGAGO_OTA_VERSION__: string | undefined;

export default function DriverProfilePage() {
    const navigate = useNavigate();
    const { user, setUser, logout } = useAuthStore();
    const [categories, setCategories] = useState<VehicleCategory[]>([]);

    const profile = (user as any)?.driver_profile;
    const vehicle = profile?.primary_vehicle;

    const [name, setName] = useState(user?.name || '');
    const [phone, setPhone] = useState(user?.phone || '');
    const [vehicleCategoryId, setVehicleCategoryId] = useState<number>(vehicle?.vehicle_category_id || 1);
    const [motorName, setMotorName] = useState(
        vehicle ? `${vehicle.make || ''} ${vehicle.model || ''}`.trim() : ''
    );
    const [plateNumber, setPlateNumber] = useState(vehicle?.plate_number || '');

    const [savingAll, setSavingAll] = useState(false);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);
    const [uploadingVehicle, setUploadingVehicle] = useState(false);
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

    useEffect(() => {
        api.get('/vehicles')
            .then((res) => setCategories(res.data.vehicles || []))
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (!user) return;
        setName(user.name || '');
        setPhone(user.phone || '');
        const p = (user as any)?.driver_profile;
        const v = p?.primary_vehicle;
        if (v) {
            if (v.vehicle_category_id) setVehicleCategoryId(Number(v.vehicle_category_id));
            setMotorName(`${v.make || ''} ${v.model || ''}`.trim());
            setPlateNumber(v.plate_number || '');
        }
    }, [user]);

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
            setFeedback({ type: 'ok', text: 'Motorcycle / vehicle picture updated!' });
        } catch (err: any) {
            setFeedback({ type: 'err', text: err.response?.data?.message || 'Failed to upload vehicle photo.' });
        } finally {
            setUploadingVehicle(false);
            e.target.value = '';
        }
    };

    const handleSaveAll = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        setSavingAll(true);
        try {
            const parts = motorName.trim().split(/\s+/);
            const make = parts[0] || 'Motorcycle';
            const model = parts.slice(1).join(' ') || parts[0] || 'Standard';

            await api.post('/auth/profile', { name: name.trim(), phone: phone.trim() });
            await api.post('/driver/vehicle', {
                vehicle_category_id: vehicleCategoryId,
                make,
                model,
                plate_number: plateNumber.trim().toUpperCase(),
            });
            await refreshUser();
            setFeedback({ type: 'ok', text: 'Profile, motor details, and plate number saved!' });
        } catch (err: any) {
            const errs = err.response?.data?.errors;
            setFeedback({
                type: 'err',
                text: errs ? Object.values(errs).flat().join(' ') : err.response?.data?.message || 'Failed to save driver details.',
            });
        } finally {
            setSavingAll(false);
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

    const currentAppVersion =
        typeof __KARGAGO_OTA_VERSION__ !== 'undefined' ? String(__KARGAGO_OTA_VERSION__ || '1.3.0') : '1.3.0';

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
                    <label className="relative cursor-pointer shrink-0">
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
                        <div className="text-xs text-gray-300 truncate">
                            {user?.username ? `@${user.username}` : user?.phone || user?.email}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/20 text-emerald-300">
                                <ShieldCheck className="w-3 h-3" />
                                {profile?.verification_status || 'approved'}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-bold">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {Number(profile?.rating || 5).toFixed(1)}
                            </span>
                        </div>
                        <div className="text-[11px] text-[#FF6B00] font-semibold">
                            {uploadingAvatar ? 'Uploading profile picture...' : 'Tap photo below or circle to add/update'}
                        </div>
                    </div>
                </div>

                {/* Quick Add / Restore Profile & Motor Photos */}
                <div className="grid grid-cols-2 gap-3">
                    <label className="py-3 px-3 rounded-2xl bg-[#FFF3EB] border border-[#FFD5B8] text-[#FF6B00] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>{uploadingAvatar ? 'Uploading...' : user?.avatar_url ? 'Change Profile Photo' : 'Add Profile Picture'}</span>
                        <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} disabled={uploadingAvatar} />
                    </label>
                    <label className="py-3 px-3 rounded-2xl bg-[#FFF3EB] border border-[#FFD5B8] text-[#FF6B00] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>{uploadingVehicle ? 'Uploading...' : vehicle?.photo_url ? 'Change Motor Photo' : 'Add Motor Picture'}</span>
                        <input type="file" accept="image/*" className="hidden" onChange={handleVehiclePhotoChange} disabled={uploadingVehicle} />
                    </label>
                </div>

                {/* Motorcycle / Vehicle Photo Card */}
                <div className="p-4 rounded-3xl border border-gray-200 bg-white space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Truck className="w-4 h-4 text-[#FF6B00]" />
                            <span className="text-xs font-bold uppercase text-gray-500">Motor / Vehicle Picture</span>
                        </div>
                        {vehicle?.plate_number && (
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
                                <div className="text-xs font-bold text-[#292929]">No motor / vehicle picture yet</div>
                                <div className="text-[11px] text-gray-400">Shown alongside your profile picture on customer tracking</div>
                            </div>
                        )}
                    </div>

                    <label className="w-full py-3 rounded-2xl bg-[#FF6B00] hover:bg-[#E85E00] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition">
                        <Camera className="w-4 h-4" />
                        {uploadingVehicle
                            ? 'Uploading Motor Picture...'
                            : vehicle?.photo_url
                            ? 'Change Motor / Vehicle Picture'
                            : 'Upload Motor / Vehicle Picture'}
                        <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleVehiclePhotoChange}
                            disabled={uploadingVehicle}
                        />
                    </label>
                </div>

                {/* Driver Name, Phone, Motor & Plate Number Form */}
                <form onSubmit={handleSaveAll} className="p-4 rounded-3xl border border-gray-200 bg-white space-y-3">
                    <div className="text-xs font-bold uppercase text-gray-500 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#FF6B00]" /> Driver Info, Motor &amp; Plate Number
                    </div>
                    <div className="space-y-2.5">
                        <div>
                            <label className="text-[11px] font-semibold text-gray-500 block mb-1">Full Name</label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Full Name"
                                className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-2.5 text-sm border border-gray-200"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-gray-500 block mb-1">Mobile Number (Customer Call)</label>
                            <input
                                type="tel"
                                required
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="+639..."
                                className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-2.5 text-sm border border-gray-200"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-gray-500 block mb-1">Vehicle Type</label>
                            <select
                                value={vehicleCategoryId}
                                onChange={(e) => setVehicleCategoryId(Number(e.target.value))}
                                className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-2.5 text-sm border border-gray-200"
                            >
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="text-[11px] font-semibold text-gray-500 block mb-1">Motor / Model</label>
                                <input
                                    type="text"
                                    value={motorName}
                                    onChange={(e) => setMotorName(e.target.value)}
                                    placeholder="Honda Click 160"
                                    className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-2.5 text-sm border border-gray-200"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-gray-500 block mb-1">Plate Number</label>
                                <input
                                    type="text"
                                    required
                                    value={plateNumber}
                                    onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                                    placeholder="226UUD"
                                    className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-2.5 text-sm border border-gray-200 uppercase font-bold"
                                />
                            </div>
                        </div>
                    </div>
                    <button
                        type="submit"
                        disabled={savingAll}
                        className="w-full py-3 rounded-2xl bg-[#292929] text-white text-xs font-bold disabled:opacity-50"
                    >
                        {savingAll ? 'Saving...' : 'Save Profile & Motor Details'}
                    </button>
                </form>

                {/* App Version & Manual OTA Check */}
                <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('kargago:check-ota'))}
                    className="w-full p-4 rounded-3xl border border-gray-200 bg-white flex items-center justify-between text-xs"
                >
                    <div className="text-left">
                        <div className="font-bold text-[#292929]">KargaGo App Version v{currentAppVersion}</div>
                        <div className="text-[11px] text-gray-400">Tap to check for latest app update</div>
                    </div>
                    <span className="px-3 py-1.5 rounded-xl bg-[#FFF3EB] text-[#FF6B00] font-bold flex items-center gap-1">
                        <RefreshCw className="w-3.5 h-3.5" /> Check Update
                    </span>
                </button>
            </div>
        </DriverShell>
    );
}
