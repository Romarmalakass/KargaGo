import React, { useEffect, useState } from 'react';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { SavedAddress } from '@/types/logistics';

export interface SelectedLocationResult {
    address: string;
    latitude: number;
    longitude: number;
    landmark?: string;
    building_unit?: string;
    contact_name?: string;
    contact_phone?: string;
}

const METRO_MANILA_PRESETS: SelectedLocationResult[] = [
    { address: 'Ayala Triangle Gardens, Makati, Metro Manila', latitude: 14.5566, longitude: 121.0235, landmark: 'Ayala Tower One' },
    { address: 'Bonifacio High Street, BGC, Taguig, Metro Manila', latitude: 14.5508, longitude: 121.0510, landmark: 'Central Square' },
    { address: 'SM Megamall, Ortigas Center, Mandaluyong', latitude: 14.5847, longitude: 121.0567, landmark: 'EDSA Ortigas' },
    { address: 'SM Mall of Asia, Bay City, Pasay, Metro Manila', latitude: 14.5351, longitude: 120.9822, landmark: 'MOA Globe' },
    { address: 'Binondo Chinatown Arch, Manila, Metro Manila', latitude: 14.5995, longitude: 120.9746, landmark: 'Ongpin St' },
    { address: 'Eastwood City, Bagumbayan, Quezon City', latitude: 14.6095, longitude: 121.0796, landmark: 'Eastwood Mall' },
    { address: 'NAIA Terminal 3, Andrews Ave, Pasay', latitude: 14.5193, longitude: 121.0195, landmark: 'Departure Bay' },
    { address: 'Alabang Town Center, Muntinlupa, Metro Manila', latitude: 14.4241, longitude: 121.0289, landmark: 'Alabang-Zapote Rd' },
];

interface AddressSearchInputProps {
    label: string;
    badgeColor: string;
    value: string;
    placeholder: string;
    savedAddresses?: SavedAddress[];
    onSelect: (result: SelectedLocationResult) => void;
    onChangeText: (text: string) => void;
}

export default function AddressSearchInput({
    label,
    badgeColor,
    value,
    placeholder,
    savedAddresses = [],
    onSelect,
    onChangeText,
}: AddressSearchInputProps) {
    const [open, setOpen] = useState(false);
    const [remoteResults, setRemoteResults] = useState<SelectedLocationResult[]>([]);
    const [locating, setLocating] = useState(false);

    useEffect(() => {
        if (!open || value.trim().length < 3) {
            setRemoteResults([]);
            return;
        }

        const timer = setTimeout(async () => {
            try {
                const res = await fetch(
                    `https://nominatim.openstreetmap.org/search?format=json&countrycodes=ph&limit=5&q=${encodeURIComponent(value)}`
                );
                if (!res.ok) return;
                const data = await res.json();
                setRemoteResults(
                    (data as Array<{ display_name: string; lat: string; lon: string }>).map((item) => ({
                        address: item.display_name,
                        latitude: Number(item.lat),
                        longitude: Number(item.lon),
                    }))
                );
            } catch {
                // Keep local Metro Manila suggestions if offline
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [value, open]);

    const handleUseGps = () => {
        if (!navigator.geolocation) return;
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const lat = Number(pos.coords.latitude.toFixed(6));
                const lng = Number(pos.coords.longitude.toFixed(6));
                let addr = `Current GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
                try {
                    const res = await fetch(
                        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
                    );
                    if (res.ok) {
                        const json = await res.json();
                        if (json.display_name) addr = json.display_name;
                    }
                } catch {
                    // fallback
                }
                onSelect({ address: addr, latitude: lat, longitude: lng });
                setLocating(false);
                setOpen(false);
            },
            () => {
                // Default to Makati CBD GPS fallback if permission blocked
                onSelect(METRO_MANILA_PRESETS[0]);
                setLocating(false);
                setOpen(false);
            },
            { timeout: 6000 }
        );
    };

    const filteredPresets = METRO_MANILA_PRESETS.filter((p) =>
        value.trim() ? p.address.toLowerCase().includes(value.toLowerCase()) : true
    ).slice(0, 5);

    return (
        <div className="relative">
            <div className="flex items-center gap-3 bg-[#F7F7F7] rounded-2xl px-3.5 py-3 border border-gray-200 focus-within:border-[#FF6B00] focus-within:bg-white transition">
                <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: badgeColor }}
                />
                <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        {label}
                    </div>
                    <input
                        type="text"
                        value={value}
                        onFocus={() => setOpen(true)}
                        onChange={(e) => {
                            onChangeText(e.target.value);
                            setOpen(true);
                        }}
                        placeholder={placeholder}
                        className="w-full bg-transparent text-sm font-medium text-[#292929] placeholder:text-gray-400 focus:outline-none truncate"
                    />
                </div>
                <button
                    type="button"
                    onClick={handleUseGps}
                    title="Use Current GPS"
                    className="p-2 rounded-xl bg-white border border-gray-200 text-[#FF6B00] hover:bg-[#FFF3EB] transition shrink-0"
                >
                    <LocateFixed className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
                </button>
            </div>

            {open && (
                <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-gray-100 kargago-shadow z-50 max-h-64 overflow-y-auto p-2">
                    <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-gray-400">
                        <span>SELECT LOCATION</span>
                        <button type="button" onClick={() => setOpen(false)} className="text-[#FF6B00]">
                            Close
                        </button>
                    </div>

                    {savedAddresses.length > 0 && (
                        <div className="mb-2">
                            <div className="px-2 py-1 text-[10px] font-bold uppercase text-[#FF6B00]">
                                Saved Locations
                            </div>
                            {savedAddresses.map((sa) => (
                                <button
                                    key={sa.id}
                                    type="button"
                                    onClick={() => {
                                        onSelect({
                                            address: sa.address,
                                            latitude: Number(sa.latitude),
                                            longitude: Number(sa.longitude),
                                            landmark: sa.landmark ?? undefined,
                                            building_unit: sa.building_unit ?? undefined,
                                            contact_name: sa.contact_name ?? undefined,
                                            contact_phone: sa.contact_phone ?? undefined,
                                        });
                                        setOpen(false);
                                    }}
                                    className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#FFF3EB] flex items-start gap-2.5 transition"
                                >
                                    <MapPin className="w-4 h-4 text-[#FF6B00] mt-0.5 shrink-0" />
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold text-[#292929]">{sa.label}</div>
                                        <div className="text-xs text-gray-500 truncate">{sa.address}</div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}

                    {remoteResults.length > 0 && (
                        <div className="mb-2">
                            <div className="px-2 py-1 text-[10px] font-bold uppercase text-gray-400">
                                Search Results
                            </div>
                            {remoteResults.map((item, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => {
                                        onSelect(item);
                                        setOpen(false);
                                    }}
                                    className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-gray-50 flex items-start gap-2.5"
                                >
                                    <Search className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
                                    <span className="text-xs text-[#292929] line-clamp-2">{item.address}</span>
                                </button>
                            ))}
                        </div>
                    )}

                    <div>
                        <div className="px-2 py-1 text-[10px] font-bold uppercase text-gray-400">
                            Popular Metro Manila Hubs
                        </div>
                        {filteredPresets.map((item, i) => (
                            <button
                                key={i}
                                type="button"
                                onClick={() => {
                                    onSelect(item);
                                    setOpen(false);
                                }}
                                className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-gray-50 flex items-start gap-2.5"
                            >
                                <MapPin className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
                                <div className="min-w-0">
                                    <div className="text-xs font-medium text-[#292929] truncate">{item.address}</div>
                                    {item.landmark && (
                                        <div className="text-[11px] text-gray-400">{item.landmark}</div>
                                    )}
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
