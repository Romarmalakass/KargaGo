import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Truck, User } from 'lucide-react';
import api from '@/lib/api';
import { resetEcho } from '@/lib/echo';
import { useAuthStore } from '@/stores/authStore';
import { VehicleCategory } from '@/types/logistics';

export default function DriverRegisterPage() {
    const navigate = useNavigate();
    const { setAuth } = useAuthStore();
    const [categories, setCategories] = useState<VehicleCategory[]>([]);

    const [name, setName] = useState('');
    const [username, setUsername] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [passwordConfirmation, setPasswordConfirmation] = useState('');
    const [vehicleCategoryId, setVehicleCategoryId] = useState<number>(1);
    const [motorModel, setMotorModel] = useState('');
    const [plateNumber, setPlateNumber] = useState('');

    const [avatar, setAvatar] = useState<File | null>(null);
    const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
    const [vehiclePhoto, setVehiclePhoto] = useState<File | null>(null);
    const [vehiclePreview, setVehiclePreview] = useState<string | null>(null);

    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        api.get('/vehicles').then((res) => {
            const list: VehicleCategory[] = res.data.vehicles || [];
            setCategories(list);
            if (list.length > 0) setVehicleCategoryId(list[0].id);
        });
    }, []);

    const handleAvatarPick = (file: File | null) => {
        setAvatar(file);
        setAvatarPreview(file ? URL.createObjectURL(file) : null);
    };

    const handleVehiclePhotoPick = (file: File | null) => {
        setVehiclePhoto(file);
        setVehiclePreview(file ? URL.createObjectURL(file) : null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
            const selectedCat = categories.find((c) => c.id === vehicleCategoryId);
            const parts = motorModel.trim().split(/\s+/);
            const make = parts[0] || selectedCat?.name || 'Motorcycle';
            const model = parts.slice(1).join(' ') || parts[0] || 'Standard';

            const form = new FormData();
            form.append('name', name.trim());
            form.append('username', username.trim().toLowerCase());
            form.append('phone', phone.trim());
            form.append('password', password);
            form.append('password_confirmation', passwordConfirmation);
            form.append('vehicle_category_id', String(vehicleCategoryId));
            form.append('make', make);
            form.append('model', model);
            form.append('plate_number', plateNumber.trim().toUpperCase());

            if (avatar) form.append('avatar', avatar);
            if (vehiclePhoto) form.append('vehicle_photo', vehiclePhoto);

            const res = await api.post('/auth/register-driver', form, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setAuth(res.data.user, res.data.token);
            resetEcho();
            navigate('/driver');
        } catch (err: any) {
            const errs = err.response?.data?.errors;
            setError(errs ? Object.values(errs).flat().join(' ') : err.response?.data?.message || 'Registration failed.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#F7F7F7] py-6 px-4">
            <div className="max-w-lg mx-auto bg-white rounded-3xl p-6 sm:p-7 kargago-shadow">
                <div className="flex items-center justify-between mb-5">
                    <Link to="/auth" className="p-2 rounded-xl hover:bg-gray-100">
                        <ArrowLeft className="w-5 h-5" />
                    </Link>
                    <div className="flex items-center gap-2">
                        <Truck className="w-5 h-5 text-[#FF6B00]" />
                        <h1 className="font-display font-bold text-lg">KargaGo Driver Signup</h1>
                    </div>
                    <div className="w-9" />
                </div>

                {error && (
                    <div className="mb-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Profile Photo + Motor Photo Preview */}
                    <div className="grid grid-cols-2 gap-3">
                        <label className="p-3 rounded-2xl bg-[#F7F7F7] border border-dashed border-gray-300 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-[#FF6B00]">
                            <div className="w-16 h-16 rounded-full bg-[#FF6B00]/15 text-[#FF6B00] overflow-hidden flex items-center justify-center border-2 border-white shadow">
                                {avatarPreview ? (
                                    <img src={avatarPreview} alt="Profile" className="w-full h-full object-cover" />
                                ) : (
                                    <User className="w-7 h-7" />
                                )}
                            </div>
                            <span className="text-[11px] font-bold text-[#292929] text-center flex items-center gap-1">
                                <Camera className="w-3.5 h-3.5 text-[#FF6B00]" />
                                {avatar ? 'Change Profile' : 'Profile Picture'}
                            </span>
                            <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleAvatarPick(e.target.files?.[0] || null)}
                            />
                        </label>

                        <label className="p-3 rounded-2xl bg-[#F7F7F7] border border-dashed border-gray-300 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-[#FF6B00]">
                            <div className="w-16 h-16 rounded-full bg-[#FF6B00]/15 text-[#FF6B00] overflow-hidden flex items-center justify-center border-2 border-white shadow text-2xl">
                                {vehiclePreview ? (
                                    <img src={vehiclePreview} alt="Vehicle" className="w-full h-full object-cover" />
                                ) : (
                                    '🛵'
                                )}
                            </div>
                            <span className="text-[11px] font-bold text-[#292929] text-center flex items-center gap-1">
                                <Camera className="w-3.5 h-3.5 text-[#FF6B00]" />
                                {vehiclePhoto ? 'Change Motor' : 'Motor Picture'}
                            </span>
                            <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleVehiclePhotoPick(e.target.files?.[0] || null)}
                            />
                        </label>
                    </div>

                    <div className="text-xs font-bold uppercase text-[#FF6B00]">1. Account &amp; Contact Details</div>
                    <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Full Name (e.g. Elmer John Paul)"
                        className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                            type="text"
                            required
                            minLength={3}
                            autoCapitalize="none"
                            autoCorrect="off"
                            value={username}
                            onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                            placeholder="Username (e.g. rider_juan)"
                            className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200"
                        />
                        <input
                            type="tel"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="Mobile (+639...)"
                            className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200"
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password (min 8 chars)"
                            className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200"
                        />
                        <input
                            type="password"
                            required
                            minLength={8}
                            value={passwordConfirmation}
                            onChange={(e) => setPasswordConfirmation(e.target.value)}
                            placeholder="Confirm Password"
                            className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200"
                        />
                    </div>

                    <div className="text-xs font-bold uppercase text-[#FF6B00] pt-1">2. Motor / Vehicle &amp; Plate Number</div>
                    <select
                        value={vehicleCategoryId}
                        onChange={(e) => setVehicleCategoryId(Number(e.target.value))}
                        className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200"
                    >
                        {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name} (up to {c.max_weight_kg}kg)
                            </option>
                        ))}
                    </select>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                            type="text"
                            value={motorModel}
                            onChange={(e) => setMotorModel(e.target.value)}
                            placeholder="Motor / Brand (e.g. Honda Click 160)"
                            className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200"
                        />
                        <input
                            type="text"
                            required
                            value={plateNumber}
                            onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                            placeholder="Plate Number (e.g. 226UUD)"
                            className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200 uppercase font-bold"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-4 rounded-2xl bg-[#FF6B00] hover:bg-[#E85E00] text-white font-bold text-sm transition disabled:opacity-60"
                    >
                        {submitting ? 'Creating Driver Account...' : 'Create Driver Account'}
                    </button>
                </form>
            </div>
        </div>
    );
}
