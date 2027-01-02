import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileCheck2, Truck, Upload } from 'lucide-react';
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
    const [licenseNumber, setLicenseNumber] = useState('');
    const [licenseExpiry, setLicenseExpiry] = useState('');
    const [vehicleCategoryId, setVehicleCategoryId] = useState<number>(1);
    const [make, setMake] = useState('');
    const [model, setModel] = useState('');
    const [year, setYear] = useState('2024');
    const [color, setColor] = useState('');
    const [plateNumber, setPlateNumber] = useState('');
    const [registrationNumber, setRegistrationNumber] = useState('');

    const [avatar, setAvatar] = useState<File | null>(null);
    const [validId, setValidId] = useState<File | null>(null);
    const [driversLicense, setDriversLicense] = useState<File | null>(null);
    const [vehicleReg, setVehicleReg] = useState<File | null>(null);
    const [vehiclePhotoFront, setVehiclePhotoFront] = useState<File | null>(null);

    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        api.get('/vehicles').then((res) => {
            const list: VehicleCategory[] = res.data.vehicles || [];
            setCategories(list);
            if (list.length > 0) setVehicleCategoryId(list[0].id);
        });
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validId || !driversLicense || !vehicleReg) {
            setError('Please upload your Valid ID, Driver\'s License, and OR/CR.');
            return;
        }
        setError(null);
        setSubmitting(true);
        try {
            const form = new FormData();
            form.append('name', name.trim());
            form.append('username', username.trim().toLowerCase());
            form.append('phone', phone.trim());
            form.append('password', password);
            form.append('password_confirmation', passwordConfirmation);
            form.append('license_number', licenseNumber);
            form.append('license_expiry', licenseExpiry);
            form.append('vehicle_category_id', String(vehicleCategoryId));
            form.append('make', make);
            form.append('model', model);
            if (year) form.append('year', year);
            if (color) form.append('color', color);
            form.append('plate_number', plateNumber);
            if (registrationNumber) form.append('registration_number', registrationNumber);

            if (avatar) form.append('avatar', avatar);
            form.append('valid_id', validId);
            form.append('drivers_license', driversLicense);
            form.append('vehicle_registration', vehicleReg);
            if (vehiclePhotoFront) form.append('vehicle_photo_front', vehiclePhotoFront);

            const res = await api.post('/auth/register-driver', form, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setAuth(res.data.user, res.data.token);
            resetEcho();
            navigate('/driver');
        } catch (err: any) {
            const errs = err.response?.data?.errors;
            setError(errs ? Object.values(errs).flat().join(' ') : err.response?.data?.message || 'Application failed.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#F7F7F7] py-8 px-4">
            <div className="max-w-xl mx-auto bg-white rounded-3xl p-6 sm:p-8 kargago-shadow">
                <div className="flex items-center justify-between mb-6">
                    <Link to="/auth" className="p-2 rounded-xl hover:bg-gray-100">
                        <ArrowLeft className="w-5 h-5" />
                    </Link>
                    <div className="flex items-center gap-2">
                        <Truck className="w-6 h-6 text-[#FF6B00]" />
                        <h1 className="font-display font-bold text-lg">KargaGo Partner Driver Signup</h1>
                    </div>
                    <div className="w-9" />
                </div>

                {error && (
                    <div className="mb-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="text-xs font-bold uppercase text-[#FF6B00]">1. Personal &amp; Account Info</div>
                    <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input type="text" required minLength={3} autoCapitalize="none" autoCorrect="off" value={username} onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))} placeholder="Username (e.g. rider_juan)" className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                        <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile (+639...)" className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                        <input type="password" required minLength={8} value={passwordConfirmation} onChange={(e) => setPasswordConfirmation(e.target.value)} placeholder="Confirm Password" className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                    </div>

                    <div className="text-xs font-bold uppercase text-[#FF6B00] pt-2">2. License &amp; Vehicle Details</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input type="text" required value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} placeholder="Driver's License No." className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                        <input type="date" required value={licenseExpiry} onChange={(e) => setLicenseExpiry(e.target.value)} className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                    </div>
                    <select value={vehicleCategoryId} onChange={(e) => setVehicleCategoryId(Number(e.target.value))} className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200">
                        {categories.map((c) => (
                            <option key={c.id} value={c.id}>{c.name} (up to {c.max_weight_kg}kg)</option>
                        ))}
                    </select>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <input type="text" required value={make} onChange={(e) => setMake(e.target.value)} placeholder="Make (Honda)" className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                        <input type="text" required value={model} onChange={(e) => setModel(e.target.value)} placeholder="Model (Click)" className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                        <input type="text" required value={plateNumber} onChange={(e) => setPlateNumber(e.target.value)} placeholder="Plate Number" className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200 uppercase" />
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                        <input type="number" value={year} onChange={(e) => setYear(e.target.value)} placeholder="Year" className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                        <input type="text" value={color} onChange={(e) => setColor(e.target.value)} placeholder="Color" className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                        <input type="text" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} placeholder="OR/CR No." className="bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200" />
                    </div>

                    <div className="text-xs font-bold uppercase text-[#FF6B00] pt-2">3. Required Verification Documents</div>
                    {[
                        { label: 'Profile Photo (Optional)', file: avatar, setter: setAvatar, required: false },
                        { label: 'Government Valid ID *', file: validId, setter: setValidId, required: true },
                        { label: "Driver's License *", file: driversLicense, setter: setDriversLicense, required: true },
                        { label: 'Vehicle OR / CR *', file: vehicleReg, setter: setVehicleReg, required: true },
                        { label: 'Vehicle Front Photo', file: vehiclePhotoFront, setter: setVehiclePhotoFront, required: false },
                    ].map((doc) => (
                        <label key={doc.label} className="flex items-center justify-between p-3.5 rounded-2xl border border-dashed border-gray-300 cursor-pointer hover:border-[#FF6B00] text-xs">
                            <span className="font-semibold text-gray-700">{doc.label}</span>
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#FF6B00]">
                                {doc.file ? <FileCheck2 className="w-4 h-4 text-emerald-600" /> : <Upload className="w-4 h-4" />}
                                {doc.file ? doc.file.name : 'Choose File'}
                            </span>
                            <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => doc.setter(e.target.files?.[0] || null)} />
                        </label>
                    ))}

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-4 rounded-2xl bg-[#FF6B00] hover:bg-[#E85E00] text-white font-bold text-sm transition disabled:opacity-60"
                    >
                        {submitting ? 'Submitting Application...' : 'Submit Driver Application'}
                    </button>
                </form>
            </div>
        </div>
    );
}
