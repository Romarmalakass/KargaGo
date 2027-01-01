import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookUser, LocateFixed, Pencil } from 'lucide-react';
import MapCanvas from '@/components/MapCanvas';
import AddressSearchInput from '@/components/AddressSearchInput';
import { LocationPoint, SavedAddress } from '@/types/logistics';
import api from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

interface LocationPickerModalProps {
    open: boolean;
    mode: 'pickup' | 'dropoff';
    initialPoint: LocationPoint;
    savedAddresses: SavedAddress[];
    onClose: () => void;
    onConfirm: (point: LocationPoint) => void;
    onAddressSaved?: (addr: SavedAddress) => void;
}

export default function LocationPickerModal({
    open,
    mode,
    initialPoint,
    savedAddresses,
    onClose,
    onConfirm,
    onAddressSaved,
}: LocationPickerModalProps) {
    const { user } = useAuthStore();
    const [point, setPoint] = useState<LocationPoint>(initialPoint);
    const [searching, setSearching] = useState(false);
    const [saveAddress, setSaveAddress] = useState(false);

    useEffect(() => {
        if (open) {
            setPoint(initialPoint);
            setSearching(false);
            setSaveAddress(false);
        }
    }, [open, mode]);

    if (!open) return null;

    const handleGps = () => {
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const lat = Number(pos.coords.latitude.toFixed(6));
                const lng = Number(pos.coords.longitude.toFixed(6));
                let addr = point.address || `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
                try {
                    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
                    if (res.ok) {
                        const json = await res.json();
                        if (json.display_name) addr = json.display_name;
                    }
                } catch {
                    // keep fallback
                }
                setPoint((p) => ({ ...p, latitude: lat, longitude: lng, address: addr }));
            },
            () => {}
        );
    };

    const handleConfirm = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saveAddress && user?.role === 'customer' && point.address) {
            try {
                const res = await api.post('/customer/addresses', {
                    label: point.address.split(',')[0].slice(0, 40),
                    address: point.address,
                    building_unit: point.building_unit || undefined,
                    landmark: point.landmark || undefined,
                    latitude: point.latitude,
                    longitude: point.longitude,
                    contact_name: point.contact_name || undefined,
                    contact_phone: point.contact_phone || undefined,
                });
                onAddressSaved?.(res.data.address);
            } catch {
                // ignore save errors
            }
        }
        onConfirm(point);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 bg-white flex flex-col max-w-2xl mx-auto">
            {/* Map Section */}
            <div className="relative flex-1 min-h-[280px]">
                <div className="absolute inset-0">
                    <MapCanvas
                    center={[point.latitude, point.longitude]}
                    zoom={15}
                    fitBounds={false}
                    markers={[
                        {
                            id: 'picker-pin',
                            lat: point.latitude,
                            lng: point.longitude,
                            label: point.address || (mode === 'pickup' ? 'Pickup Pin' : 'Drop-off Pin'),
                            type: mode,
                            draggable: true,
                            onDragEnd: (lat, lng) => setPoint((p) => ({ ...p, latitude: lat, longitude: lng })),
                        },
                    ]}
                    onMapClick={(lat, lng) => setPoint((p) => ({ ...p, latitude: lat, longitude: lng }))}
                    heightClass="h-full w-full"
                />
                </div>

                {/* Top Floating Address Card */}
                <div className="absolute top-3 left-3 right-3 z-20">
                    {searching ? (
                        <div className="bg-white rounded-2xl p-3 kargago-shadow space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-[#FF6B00] uppercase">
                                    Search {mode === 'pickup' ? 'Pickup' : 'Drop-off'}
                                </span>
                                <button type="button" onClick={() => setSearching(false)} className="text-xs font-bold text-gray-500">
                                    Done
                                </button>
                            </div>
                            <AddressSearchInput
                                label={mode === 'pickup' ? 'Pick-up' : 'Drop-off'}
                                badgeColor={mode === 'pickup' ? '#FF6B00' : '#292929'}
                                value={point.address}
                                placeholder="Type street, barangay, city, or landmark"
                                savedAddresses={savedAddresses}
                                onChangeText={(address) => setPoint((p) => ({ ...p, address }))}
                                onSelect={(res) => {
                                    setPoint((p) => ({
                                        ...p,
                                        address: res.address,
                                        latitude: res.latitude,
                                        longitude: res.longitude,
                                        landmark: res.landmark ?? p.landmark,
                                        building_unit: res.building_unit ?? p.building_unit,
                                        contact_name: res.contact_name ?? p.contact_name,
                                        contact_phone: res.contact_phone ?? p.contact_phone,
                                    }));
                                    setSearching(false);
                                }}
                            />
                        </div>
                    ) : (
                        <div className="bg-white rounded-2xl px-3.5 py-3 kargago-shadow flex items-center gap-3">
                            <button type="button" onClick={onClose} className="p-1 text-[#292929]">
                                <ArrowLeft className="w-5 h-5" />
                            </button>
                            <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: mode === 'pickup' ? '#FF6B00' : '#292929' }}
                            />
                            <button type="button" onClick={() => setSearching(true)} className="flex-1 text-left min-w-0">
                                <div className="font-bold text-sm text-[#292929] truncate">
                                    {point.address || (mode === 'pickup' ? 'Choose Pick-up Location' : 'Choose Drop-off Location')}
                                </div>
                                <div className="text-xs text-gray-400 truncate">
                                    {point.latitude.toFixed(4)}, {point.longitude.toFixed(4)} &bull; Tap map or drag pin
                                </div>
                            </button>
                            <button type="button" onClick={() => setSearching(true)} className="p-1.5 text-gray-500 hover:text-[#FF6B00]">
                                <Pencil className="w-4 h-4" />
                            </button>
                        </div>
                    )}
                </div>

                {/* GPS Recenter Button */}
                <button
                    type="button"
                    onClick={handleGps}
                    className="absolute bottom-4 right-4 z-20 p-3 rounded-2xl bg-white kargago-shadow text-[#292929] hover:text-[#FF6B00]"
                    title="Use current GPS location"
                >
                    <LocateFixed className="w-5 h-5" />
                </button>
            </div>

            {/* Bottom Address Details Form (Picture 5) */}
            <form onSubmit={handleConfirm} className="bg-white rounded-t-3xl kargago-sheet-shadow p-5 space-y-3 shrink-0 max-h-[58vh] overflow-y-auto">
                <h2 className="font-display font-bold text-lg text-[#292929]">Address details</h2>

                <input
                    type="text"
                    value={point.building_unit || ''}
                    onChange={(e) => setPoint((p) => ({ ...p, building_unit: e.target.value }))}
                    placeholder="Floor or unit number"
                    className="w-full rounded-xl border border-gray-300 focus:border-[#292929] px-3.5 py-3 text-sm focus:outline-none"
                />

                <div className="flex items-center rounded-xl border border-gray-200 bg-[#F7F7F7] px-3.5 py-3 gap-2.5">
                    <span className="text-sm font-semibold text-gray-400">+63</span>
                    <input
                        type="tel"
                        value={point.contact_phone}
                        onChange={(e) => setPoint((p) => ({ ...p, contact_phone: e.target.value }))}
                        placeholder="Phone number"
                        className="flex-1 bg-transparent text-sm focus:outline-none"
                    />
                    <BookUser className="w-4 h-4 text-gray-500" />
                </div>

                <input
                    type="text"
                    value={point.contact_name}
                    onChange={(e) => setPoint((p) => ({ ...p, contact_name: e.target.value }))}
                    placeholder="Contact name"
                    className="w-full rounded-xl border border-gray-200 bg-[#F7F7F7] px-3.5 py-3 text-sm focus:outline-none"
                />

                <label className="flex items-center gap-2.5 text-sm text-gray-600 py-1 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={saveAddress}
                        onChange={(e) => setSaveAddress(e.target.checked)}
                        className="w-4 h-4 rounded border-gray-300 accent-[#FF6B00]"
                    />
                    Save this address
                </label>

                <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85E00] text-white font-bold text-sm transition"
                >
                    Confirm
                </button>
            </form>
        </div>
    );
}
