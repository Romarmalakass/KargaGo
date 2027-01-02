import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Camera,
    ChevronLeft,
    ChevronRight,
    Info,
    MapPin,
    MessageSquareText,
    Package,
    Phone,
    Plus,
    Tag,
    Trash2,
    Users,
    X,
    Zap,
} from 'lucide-react';
import api from '@/lib/api';
import CustomerShell from '@/components/CustomerShell';
import LocationPickerModal from '@/components/LocationPickerModal';
import { VehicleIcon } from '@/components/VehicleIcon';
import { useAuthStore } from '@/stores/authStore';
import { useBookingStore } from '@/stores/bookingStore';
import { FareQuote, SavedAddress } from '@/types/logistics';

export default function BookingWizardPage() {
    const navigate = useNavigate();
    const { user, token, logout } = useAuthStore();
    const {
        pickup,
        dropoff,
        stops,
        vehicleCategoryId,
        serviceType,
        scheduleType,
        scheduledAt,
        additionalServices,
        packageInfo,
        driverRemarks,
        orderContactPhone,
        favouriteDriversFirst,
        paymentMethod,
        couponCode,
        tollsParkingFee,
        requiresSignature,
        vehicles,
        addStop,
        updateStop,
        removeStop,
        setPackageInfo,
        setDriverRemarks,
        setOrderContactPhone,
        setFavouriteDriversFirst,
        setPaymentMethod,
        setCouponCode,
        toggleAdditionalService,
        setRequiresSignature,
        resetDraft,
    } = useBookingStore();

    const [quote, setQuote] = useState<FareQuote | null>(null);
    const [loadingQuote, setLoadingQuote] = useState(false);
    const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);

    const [itemModalOpen, setItemModalOpen] = useState(false);
    const [notesModalOpen, setNotesModalOpen] = useState(false);
    const [phoneModalOpen, setPhoneModalOpen] = useState(false);
    const [couponModalOpen, setCouponModalOpen] = useState(false);
    const [breakdownModalOpen, setBreakdownModalOpen] = useState(false);
    const [reviewSheetOpen, setReviewSheetOpen] = useState(false);
    const [stopsModalOpen, setStopsModalOpen] = useState(false);
    const [editingStopIndex, setEditingStopIndex] = useState<number | null>(null);

    const [couponMsg, setCouponMsg] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [needsReauth, setNeedsReauth] = useState(false);
    const [idempotencyKey] = useState(() => `kg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

    useEffect(() => {
        if (!orderContactPhone && user?.phone) {
            setOrderContactPhone(user.phone);
        }
        if (user?.role === 'customer' && token) {
            setNeedsReauth(false);
            api.get('/customer/addresses').then((r) => setSavedAddresses(r.data.addresses || [])).catch(() => {});
        }
    }, [user, token]);

    const fetchQuote = async (overrideCoupon?: string) => {
        const catId = vehicleCategoryId || vehicles[0]?.id;
        if (!catId) return;
        setLoadingQuote(true);
        try {
            const res = await api.post('/pricing/quote', {
                pickup_lat: pickup.latitude,
                pickup_lng: pickup.longitude,
                dropoff_lat: dropoff.latitude || 14.5508,
                dropoff_lng: dropoff.longitude || 121.051,
                stops: stops.map((s) => ({ latitude: s.latitude, longitude: s.longitude })),
                vehicle_category_id: catId,
                service_type: serviceType,
                schedule_type: scheduleType,
                scheduled_at: scheduleType === 'scheduled' && scheduledAt ? scheduledAt : undefined,
                estimated_weight_kg: packageInfo.estimated_weight_kg || 1,
                is_fragile: packageInfo.is_fragile,
                additional_services: additionalServices,
                tolls_parking_fee: tollsParkingFee,
                coupon_code: (overrideCoupon ?? couponCode) || undefined,
            });
            const q: FareQuote = res.data.quote;
            setQuote(q);
            if (q?.coupon) {
                setCouponMsg(
                    q.coupon.valid
                        ? `Coupon ${q.coupon.code} applied (-₱${Number(q.coupon.discount_amount || 0).toFixed(2)})`
                        : q.coupon.reason || 'Coupon invalid'
                );
            } else {
                setCouponMsg(null);
            }
        } catch {
            // handled
        } finally {
            setLoadingQuote(false);
        }
    };

    useEffect(() => {
        fetchQuote();
    }, [
        vehicleCategoryId,
        serviceType,
        scheduleType,
        scheduledAt,
        stops.length,
        packageInfo.estimated_weight_kg,
        packageInfo.is_fragile,
        additionalServices.join(','),
    ]);

    const handlePlaceOrder = async () => {
        if (!user || !token) {
            setReviewSheetOpen(false);
            navigate('/auth?redirect=/book');
            return;
        }
        if (user.role !== 'customer') {
            setError('Please sign in with a Customer account to place bookings.');
            return;
        }
        if (!quote) return;

        setError(null);
        setSubmitting(true);
        try {
            const form = new FormData();
            form.append('idempotency_key', idempotencyKey);
            form.append('vehicle_category_id', String(quote.vehicle_category.id));
            form.append('service_type', serviceType);
            form.append('schedule_type', scheduleType);
            if (scheduleType === 'scheduled' && scheduledAt) form.append('scheduled_at', scheduledAt);

            form.append('pickup_address', pickup.address || 'Metro Manila Pickup');
            if (pickup.building_unit) form.append('pickup_building_unit', pickup.building_unit);
            form.append('pickup_lat', String(pickup.latitude));
            form.append('pickup_lng', String(pickup.longitude));
            form.append('pickup_contact_name', pickup.contact_name || user.name);
            form.append('pickup_contact_phone', pickup.contact_phone || orderContactPhone || user.phone || '+639170000000');

            form.append('dropoff_address', dropoff.address || 'BGC, Taguig, Metro Manila');
            if (dropoff.building_unit) form.append('dropoff_building_unit', dropoff.building_unit);
            form.append('dropoff_lat', String(dropoff.latitude || 14.5508));
            form.append('dropoff_lng', String(dropoff.longitude || 121.051));
            form.append('dropoff_contact_name', dropoff.contact_name || 'Receiver');
            form.append('dropoff_contact_phone', dropoff.contact_phone || orderContactPhone || '+639170000001');

            stops.forEach((s, idx) => {
                form.append(`stops[${idx}][address]`, s.address || `Stop ${idx + 1}`);
                form.append(`stops[${idx}][latitude]`, String(s.latitude));
                form.append(`stops[${idx}][longitude]`, String(s.longitude));
                form.append(`stops[${idx}][contact_name]`, s.contact_name || `Stop ${idx + 1}`);
                form.append(`stops[${idx}][contact_phone]`, s.contact_phone || '+639170000002');
            });

            form.append('package_description', packageInfo.description || 'Delivery Parcel');
            form.append('package_category', packageInfo.category);
            form.append('estimated_weight_kg', String(packageInfo.estimated_weight_kg || 1));
            form.append('is_fragile', packageInfo.is_fragile ? '1' : '0');
            if (packageInfo.photoFile) form.append('package_photo', packageInfo.photoFile);
            additionalServices.forEach((svc, idx) => form.append(`additional_services[${idx}]`, svc));
            if (driverRemarks) form.append('driver_remarks', driverRemarks);
            form.append('payment_method', paymentMethod);
            if (couponCode) form.append('coupon_code', couponCode);
            form.append('requires_signature', requiresSignature ? '1' : '0');

            const res = await api.post('/customer/bookings', form, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            const bookingId = res.data.booking.id;
            resetDraft();
            navigate(`/track-order/${bookingId}`);
        } catch (err: any) {
            if (err?.response?.status === 401) {
                logout();
                setNeedsReauth(true);
                setError('Session expired or server restarted. Sign in again to submit your order (your booking details are saved).');
                setSubmitting(false);
                return;
            }
            const errs = err.response?.data?.errors;
            setError(errs ? Object.values(errs).flat().join(' ') : err.response?.data?.message || 'Unable to place order.');
            setSubmitting(false);
        }
    };

    const total = quote?.breakdown.total_amount ?? 0;

    return (
        <CustomerShell hideBottomNav>
            {/* Top Bar (Picture 4: Add More Details) */}
            <header className="bg-white px-4 pt-4 pb-3 sticky top-0 z-20">
                <div className="flex items-center justify-between mb-3">
                    <button type="button" onClick={() => navigate('/')} className="p-1 text-[#292929]">
                        <ChevronLeft className="w-6 h-6" />
                    </button>
                    <h1 className="font-display font-bold text-base text-[#292929]">Add More Details</h1>
                    <div className="w-7" />
                </div>
                <div className="flex items-center justify-center gap-2">
                    <span className="w-14 h-1 rounded-full bg-[#FF6B00]" />
                    <span className="w-14 h-1 rounded-full bg-[#FF6B00]" />
                </div>
            </header>

            <div className="flex-1 p-4 space-y-2.5 bg-white">
                {error && (
                    <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                        {error}
                    </div>
                )}

                {stops.length > 0 && (
                    <button
                        type="button"
                        onClick={() => setStopsModalOpen(true)}
                        className="w-full p-4 rounded-2xl border border-[#FFD5B8] bg-[#FFF3EB] flex items-center justify-between text-left"
                    >
                        <div className="flex items-center gap-3">
                            <MapPin className="w-5 h-5 text-[#FF6B00]" />
                            <div>
                                <div className="text-sm font-bold text-[#292929]">{stops.length} Intermediate Stop(s)</div>
                                <div className="text-xs text-gray-500">Tap to edit or reorder stops</div>
                            </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-gray-400" />
                    </button>
                )}

                {/* Row 1: Delivery item details */}
                <button
                    type="button"
                    onClick={() => setItemModalOpen(true)}
                    className="w-full p-4 rounded-2xl border border-gray-100 bg-white shadow-xs flex items-center justify-between text-left hover:border-gray-200"
                >
                    <div className="flex items-center gap-3.5 min-w-0">
                        <Package className="w-5 h-5 text-[#FF6B00] shrink-0" />
                        <span className={`text-sm truncate ${packageInfo.description ? 'font-semibold text-[#292929]' : 'text-gray-400'}`}>
                            {packageInfo.description
                                ? `${packageInfo.description} (${packageInfo.estimated_weight_kg} kg${packageInfo.is_fragile ? ' • Fragile' : ''})`
                                : 'Add your delivery item details'}
                        </span>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
                </button>

                {/* Row 2: Notes to driver */}
                <button
                    type="button"
                    onClick={() => setNotesModalOpen(true)}
                    className="w-full p-4 rounded-2xl border border-gray-100 bg-white flex items-center justify-between text-left hover:bg-gray-50"
                >
                    <div className="flex items-center gap-3.5 min-w-0">
                        <MessageSquareText className="w-5 h-5 text-[#FF6B00] shrink-0" />
                        <span className={`text-sm truncate ${driverRemarks ? 'font-semibold text-[#292929]' : 'text-gray-400'}`}>
                            {driverRemarks || 'Add notes to your driver'}
                        </span>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
                </button>

                {/* Row 3: Order Contact Number */}
                <button
                    type="button"
                    onClick={() => setPhoneModalOpen(true)}
                    className="w-full p-4 rounded-2xl border border-gray-100 bg-white flex items-center justify-between text-left hover:bg-gray-50"
                >
                    <div className="flex items-center gap-3.5">
                        <Phone className="w-5 h-5 text-[#FF6B00] shrink-0" />
                        <div>
                            <div className="text-sm font-semibold text-[#292929]">
                                {orderContactPhone || user?.phone || '+63 917 000 0000'}
                            </div>
                            <div className="text-xs text-gray-400">Order Contact Number</div>
                        </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
                </button>

                {/* Row 4: Favourite drivers first toggle */}
                <div className="w-full p-4 rounded-2xl border border-gray-100 bg-white flex items-center justify-between">
                    <div className="flex items-center gap-3.5">
                        <Users className="w-5 h-5 text-[#FF6B00] shrink-0" />
                        <span className="text-sm font-medium text-[#292929]">Favourite drivers first</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setFavouriteDriversFirst(!favouriteDriversFirst)}
                        className={`w-12 h-7 rounded-full p-1 transition ${
                            favouriteDriversFirst ? 'bg-[#FF6B00]' : 'bg-gray-300'
                        }`}
                    >
                        <div
                            className={`w-5 h-5 rounded-full bg-white shadow transition transform ${
                                favouriteDriversFirst ? 'translate-x-5' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>

                {/* Row 5: Add coupon */}
                <button
                    type="button"
                    onClick={() => setCouponModalOpen(true)}
                    className="w-full p-4 rounded-2xl border border-gray-100 bg-white flex items-center justify-between text-left hover:bg-gray-50"
                >
                    <div className="flex items-center gap-3.5">
                        <Tag className="w-5 h-5 text-gray-400 shrink-0" />
                        <div>
                            <div className="text-sm font-medium text-[#292929]">
                                {couponCode ? `Coupon: ${couponCode}` : 'Add coupon'}
                            </div>
                            {couponMsg && <div className="text-xs text-[#FF6B00] font-semibold">{couponMsg}</div>}
                        </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
                </button>
            </div>

            {/* Bottom Total & Review Order Button (Picture 4) */}
            <div className="p-4 border-t border-gray-100 bg-white space-y-3 sticky bottom-0 z-20">
                <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600 font-medium">Total</span>
                    <button
                        type="button"
                        onClick={() => setBreakdownModalOpen(true)}
                        className="flex items-center gap-1.5 font-display font-extrabold text-xl text-[#292929]"
                    >
                        <Zap className="w-4 h-4 text-emerald-500" />
                        <span>{loadingQuote ? '...' : `₱${total.toFixed(2)}`}</span>
                        <Info className="w-4 h-4 text-gray-400" />
                    </button>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        if (!user || !token) {
                            navigate('/auth?redirect=/book');
                            return;
                        }
                        setError(null);
                        setNeedsReauth(false);
                        setReviewSheetOpen(true);
                    }}
                    className="w-full py-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85E00] text-white font-bold text-sm transition"
                >
                    Review Order
                </button>
            </div>

            {/* Picture 6: Review Order Bottom Sheet */}
            {reviewSheetOpen && quote && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center">
                    <div className="w-full max-w-2xl bg-white rounded-t-3xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="font-display font-bold text-xl text-[#292929]">Review order</h2>
                            <button type="button" onClick={() => setReviewSheetOpen(false)}>
                                <X className="w-5 h-5 text-gray-400" />
                            </button>
                        </div>

                        <div className="rounded-2xl border border-gray-200 divide-y divide-gray-100">
                            <div className="p-3.5 space-y-2 text-sm">
                                <div className="flex items-center gap-2.5">
                                    <span className="w-2.5 h-2.5 rounded-full border-2 border-[#FF6B00] shrink-0" />
                                    <span className="font-semibold text-[#292929] truncate">{pickup.address}</span>
                                </div>
                                {stops.map((s, idx) => (
                                    <div key={idx} className="flex items-center gap-2.5 pl-0.5 text-xs text-amber-700">
                                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                        <span className="truncate">{s.address}</span>
                                    </div>
                                ))}
                                <div className="flex items-center gap-2.5">
                                    <MapPin className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                                    <span className="font-semibold text-[#292929] truncate">{dropoff.address || 'BGC, Taguig'}</span>
                                </div>
                            </div>

                            <div className="p-3.5">
                                <div className="text-sm font-bold text-[#292929]">
                                    {scheduleType === 'now' ? 'Now' : scheduledAt || 'Scheduled'}
                                </div>
                                <div className="text-xs text-gray-400">Pick-up time &bull; {serviceType.toUpperCase()}</div>
                            </div>

                            <div className="p-3.5 flex items-center gap-3">
                                <VehicleIcon iconKey={quote.vehicle_category.icon_key} className="w-9 h-7" />
                                <span className="text-sm font-semibold text-[#292929]">
                                    Delivery &bull; {quote.vehicle_category.name}
                                </span>
                            </div>
                        </div>

                        {/* Payment selector */}
                        <div className="p-3.5 rounded-2xl border border-gray-200 flex items-center justify-between">
                            <div>
                                <div className="text-sm font-bold text-[#292929] uppercase">{paymentMethod}</div>
                                <div className="text-xs text-gray-400">
                                    {paymentMethod === 'cash' ? 'Paid by sender / recipient' : 'Digital payment'}
                                </div>
                            </div>
                            <select
                                value={paymentMethod}
                                onChange={(e) => setPaymentMethod(e.target.value as any)}
                                className="bg-[#F7F7F7] rounded-xl px-3 py-1.5 text-xs font-bold border border-gray-200"
                            >
                                <option value="cash">Cash</option>
                                <option value="gcash">GCash</option>
                                <option value="wallet">Wallet</option>
                                <option value="card">Card</option>
                            </select>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                            <span className="text-sm text-gray-600">Total</span>
                            <span className="font-display font-extrabold text-2xl text-[#292929]">
                                ₱{quote.breakdown.total_amount.toFixed(2)}
                            </span>
                        </div>

                        <p className="text-[11px] text-center text-gray-400">
                            By proceeding, I confirm that my order does not contain any illegal or prohibited items as per our{' '}
                            <span className="text-[#FF6B00] font-semibold">Terms &amp; Conditions</span>.
                        </p>

                        {error && (
                            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                                {error}
                            </div>
                        )}

                        {needsReauth || !user || !token ? (
                            <button
                                type="button"
                                onClick={() => {
                                    setReviewSheetOpen(false);
                                    navigate('/auth?redirect=/book');
                                }}
                                className="w-full py-4 rounded-xl bg-[#FF6B00] hover:bg-[#E85E00] text-white font-bold text-sm transition"
                            >
                                Sign In to Place Order
                            </button>
                        ) : (
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={handlePlaceOrder}
                                className="w-full py-4 rounded-xl bg-[#FF6B00] hover:bg-[#E85E00] text-white font-bold text-sm transition disabled:opacity-60"
                            >
                                {submitting ? 'Placing Order...' : 'Place Order'}
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Item Details Modal */}
            {itemModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="font-display font-bold text-base">Delivery Item Details</h3>
                            <button type="button" onClick={() => setItemModalOpen(false)}><X className="w-5 h-5 text-gray-400" /></button>
                        </div>
                        <input
                            type="text"
                            value={packageInfo.description}
                            onChange={(e) => setPackageInfo({ description: e.target.value })}
                            placeholder="Item description (e.g. Cake, Laptop, Documents)"
                            className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-2.5 text-sm border"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <select
                                value={packageInfo.category}
                                onChange={(e) => setPackageInfo({ category: e.target.value })}
                                className="bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border"
                            >
                                <option>Documents &amp; Parcels</option>
                                <option>Food &amp; Beverages</option>
                                <option>Electronics</option>
                                <option>Furniture &amp; Appliances</option>
                            </select>
                            <input
                                type="number"
                                min={0.5}
                                step={0.5}
                                value={packageInfo.estimated_weight_kg}
                                onChange={(e) => setPackageInfo({ estimated_weight_kg: Number(e.target.value) })}
                                placeholder="Weight (kg)"
                                className="bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-xs border"
                            />
                        </div>
                        <label className="flex items-center justify-between text-xs p-3 rounded-xl bg-[#F7F7F7]">
                            <span>Fragile Item (+₱45 Care Fee)</span>
                            <input type="checkbox" checked={packageInfo.is_fragile} onChange={(e) => setPackageInfo({ is_fragile: e.target.checked })} className="accent-[#FF6B00]" />
                        </label>
                        <label className="flex items-center justify-between text-xs p-3 rounded-xl bg-[#F7F7F7]">
                            <span>Extra Helper</span>
                            <input type="checkbox" checked={additionalServices.includes('helper')} onChange={() => toggleAdditionalService('helper')} className="accent-[#FF6B00]" />
                        </label>
                        <label className="flex items-center justify-between text-xs p-3 rounded-xl bg-[#F7F7F7]">
                            <span>Require Receiver Signature</span>
                            <input type="checkbox" checked={requiresSignature} onChange={(e) => setRequiresSignature(e.target.checked)} className="accent-[#FF6B00]" />
                        </label>
                        <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-gray-300 text-xs font-semibold cursor-pointer">
                            <Camera className="w-4 h-4 text-[#FF6B00]" />
                            {packageInfo.photoFile ? packageInfo.photoFile.name : 'Upload Package Photo'}
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => setPackageInfo({ photoFile: e.target.files?.[0] || null })} />
                        </label>
                        <button type="button" onClick={() => setItemModalOpen(false)} className="w-full py-3 rounded-xl bg-[#FF6B00] text-white font-bold text-xs">
                            Save Item Details
                        </button>
                    </div>
                </div>
            )}

            {/* Notes Modal */}
            {notesModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3">
                        <h3 className="font-display font-bold text-base">Notes to Driver</h3>
                        <textarea
                            rows={3}
                            value={driverRemarks}
                            onChange={(e) => setDriverRemarks(e.target.value)}
                            placeholder="Gate instructions, landmark, or handling notes..."
                            className="w-full bg-[#F7F7F7] rounded-xl p-3 text-sm border"
                        />
                        <button type="button" onClick={() => setNotesModalOpen(false)} className="w-full py-3 rounded-xl bg-[#FF6B00] text-white font-bold text-xs">
                            Save Notes
                        </button>
                    </div>
                </div>
            )}

            {/* Phone Modal */}
            {phoneModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3">
                        <h3 className="font-display font-bold text-base">Order Contact Number</h3>
                        <input
                            type="tel"
                            value={orderContactPhone}
                            onChange={(e) => setOrderContactPhone(e.target.value)}
                            placeholder="+639171234567"
                            className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-3 text-sm border"
                        />
                        <button type="button" onClick={() => setPhoneModalOpen(false)} className="w-full py-3 rounded-xl bg-[#FF6B00] text-white font-bold text-xs">
                            Save Number
                        </button>
                    </div>
                </div>
            )}

            {/* Coupon Modal */}
            {couponModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3">
                        <h3 className="font-display font-bold text-base">Apply Promo Coupon</h3>
                        <input
                            type="text"
                            value={couponCode}
                            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                            placeholder="Enter code (e.g. KARGAGO50)"
                            className="w-full bg-[#F7F7F7] rounded-xl px-3.5 py-3 text-sm border uppercase font-bold"
                        />
                        <button
                            type="button"
                            onClick={() => {
                                fetchQuote(couponCode);
                                setCouponModalOpen(false);
                            }}
                            className="w-full py-3 rounded-xl bg-[#FF6B00] text-white font-bold text-xs"
                        >
                            Apply Coupon
                        </button>
                    </div>
                </div>
            )}

            {/* Breakdown Modal */}
            {breakdownModalOpen && quote && (
                <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-2.5 text-xs">
                        <div className="flex justify-between items-center mb-1">
                            <h3 className="font-display font-bold text-base">Fare Breakdown</h3>
                            <button type="button" onClick={() => setBreakdownModalOpen(false)}><X className="w-5 h-5 text-gray-400" /></button>
                        </div>
                        <div className="flex justify-between"><span>Base Fare</span><span>₱{quote.breakdown.base_fare.toFixed(2)}</span></div>
                        <div className="flex justify-between"><span>Distance ({quote.distance_km} km)</span><span>₱{quote.breakdown.distance_fee.toFixed(2)}</span></div>
                        {quote.breakdown.additional_stop_fee > 0 && <div className="flex justify-between"><span>Stops Fee</span><span>₱{quote.breakdown.additional_stop_fee.toFixed(2)}</span></div>}
                        {quote.breakdown.priority_fee > 0 && <div className="flex justify-between"><span>Priority Surcharge</span><span>₱{quote.breakdown.priority_fee.toFixed(2)}</span></div>}
                        {quote.breakdown.fragile_package_fee > 0 && <div className="flex justify-between"><span>Fragile Care</span><span>₱{quote.breakdown.fragile_package_fee.toFixed(2)}</span></div>}
                        {quote.breakdown.discount_amount > 0 && <div className="flex justify-between text-emerald-600 font-bold"><span>Discount / Pooling</span><span>-₱{quote.breakdown.discount_amount.toFixed(2)}</span></div>}
                        <div className="pt-2 border-t flex justify-between font-bold text-sm">
                            <span>Total</span>
                            <span className="text-[#FF6B00]">₱{quote.breakdown.total_amount.toFixed(2)}</span>
                        </div>
                    </div>
                </div>
            )}

            {/* Stops Editor Modal */}
            {stopsModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 max-h-[80vh] overflow-y-auto">
                        <div className="flex justify-between items-center">
                            <h3 className="font-display font-bold text-base">Manage Stops</h3>
                            <button type="button" onClick={() => setStopsModalOpen(false)}><X className="w-5 h-5 text-gray-400" /></button>
                        </div>
                        {stops.map((s, idx) => (
                            <div key={idx} className="p-3 rounded-xl bg-[#F7F7F7] flex items-center justify-between gap-2 text-xs">
                                <button type="button" onClick={() => setEditingStopIndex(idx)} className="text-left flex-1 truncate font-semibold">
                                    Stop {idx + 1}: {s.address || 'Tap to set location'}
                                </button>
                                <button type="button" onClick={() => removeStop(idx)} className="text-red-500 p-1">
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                        <button type="button" onClick={() => addStop()} className="w-full py-2.5 rounded-xl bg-[#FFF3EB] text-[#FF6B00] font-bold text-xs flex items-center justify-center gap-1">
                            <Plus className="w-4 h-4" /> Add Another Stop
                        </button>
                    </div>
                </div>
            )}

            {editingStopIndex !== null && stops[editingStopIndex] && (
                <LocationPickerModal
                    open
                    mode="dropoff"
                    initialPoint={stops[editingStopIndex]}
                    savedAddresses={savedAddresses}
                    onClose={() => setEditingStopIndex(null)}
                    onConfirm={(pt) => updateStop(editingStopIndex, pt)}
                />
            )}
        </CustomerShell>
    );
}
