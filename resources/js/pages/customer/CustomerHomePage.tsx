import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    ArrowUpDown,
    Bell,
    ChevronDown,
    Clock,
    Info,
    MapPin,
    Menu,
    Plus,
    Sparkles,
    X,
    Zap,
} from 'lucide-react';
import api from '@/lib/api';
import CustomerShell from '@/components/CustomerShell';
import CustomerDrawer from '@/components/CustomerDrawer';
import LocationPickerModal from '@/components/LocationPickerModal';
import { VehicleIcon } from '@/components/VehicleIcon';
import { useAuthStore } from '@/stores/authStore';
import { useBookingStore } from '@/stores/bookingStore';
import { FareQuote, SavedAddress, VehicleCategory } from '@/types/logistics';

export default function CustomerHomePage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const {
        pickup,
        dropoff,
        dropoffConfirmed,
        stops,
        vehicleCategoryId,
        serviceType,
        scheduleType,
        scheduledAt,
        vehicles,
        setPickup,
        setDropoff,
        swapPickupDropoff,
        addStop,
        setVehicleCategoryId,
        setServiceType,
        setScheduleType,
        setScheduledAt,
        setVehicles,
        setQuotes,
    } = useBookingStore();

    const [drawerOpen, setDrawerOpen] = useState(false);
    const [activeModeTab, setActiveModeTab] = useState<'delivery' | 'ride'>('delivery');
    const [pickerMode, setPickerMode] = useState<'pickup' | 'dropoff' | null>(null);
    const [showAllVehicles, setShowAllVehicles] = useState(false);
    const [howToDecideOpen, setHowToDecideOpen] = useState(false);
    const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
    const [tierSheetOpen, setTierSheetOpen] = useState(false);

    const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [tierQuotes, setTierQuotes] = useState<Record<'priority' | 'regular' | 'pooling', number | null>>({
        priority: null,
        regular: null,
        pooling: null,
    });
    const [loadingTiers, setLoadingTiers] = useState(false);

    useEffect(() => {
        if (user?.role === 'driver') {
            navigate('/driver', { replace: true });
            return;
        }
        if (user?.role === 'admin') {
            navigate('/admin', { replace: true });
        }
    }, [user?.role, navigate]);

    useEffect(() => {
        api.get('/vehicles')
            .then((res) => {
                const list: VehicleCategory[] = res.data.vehicles || [];
                setVehicles(list);
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (!user || user.role !== 'customer') return;
        api.get('/customer/addresses')
            .then((res) => setSavedAddresses(res.data.addresses || []))
            .catch(() => {});
        api.get('/notifications')
            .then((res) => setUnreadCount(res.data.unread_count || 0))
            .catch(() => {});
    }, [user]);

    const fetchTierPrices = async (catId: number) => {
        if (!dropoffConfirmed || !dropoff.address) return;
        setLoadingTiers(true);
        try {
            const payload = {
                pickup_lat: pickup.latitude,
                pickup_lng: pickup.longitude,
                dropoff_lat: dropoff.latitude,
                dropoff_lng: dropoff.longitude,
                stops: stops.map((s) => ({ latitude: s.latitude, longitude: s.longitude })),
                vehicle_category_id: catId,
                schedule_type: scheduleType,
                scheduled_at: scheduleType === 'scheduled' && scheduledAt ? scheduledAt : undefined,
            };

            const [prioRes, regRes, poolRes] = await Promise.all([
                api.post('/pricing/quote', { ...payload, service_type: 'priority' }),
                api.post('/pricing/quote', { ...payload, service_type: 'regular' }),
                api.post('/pricing/quote', { ...payload, service_type: 'pooling' }),
            ]);

            setTierQuotes({
                priority: Number(prioRes.data.quote?.breakdown?.total_amount ?? 0),
                regular: Number(regRes.data.quote?.breakdown?.total_amount ?? 0),
                pooling: Number(poolRes.data.quote?.breakdown?.total_amount ?? 0),
            });

            const quotesList: FareQuote[] = [regRes.data.quote].filter(Boolean);
            setQuotes(quotesList);
            setTierSheetOpen(true);
        } catch {
            setTierSheetOpen(true);
        } finally {
            setLoadingTiers(false);
        }
    };

    const handleSelectVehicle = (v: VehicleCategory) => {
        setVehicleCategoryId(v.id);
        if (!dropoffConfirmed || !dropoff.address) {
            setPickerMode('dropoff');
            return;
        }
        fetchTierPrices(v.id);
    };

    useEffect(() => {
        if (dropoffConfirmed && dropoff.address && vehicleCategoryId) {
            fetchTierPrices(vehicleCategoryId);
        }
    }, [dropoffConfirmed, dropoff.address]);

    const displayedVehicles = useMemo(
        () => (showAllVehicles ? vehicles : vehicles.slice(0, 8)),
        [vehicles, showAllVehicles]
    );

    const quickShortcuts = savedAddresses.length > 0
        ? savedAddresses.slice(0, 2).map((a) => ({
              title: a.label,
              subtitle: a.address,
              lat: Number(a.latitude),
              lng: Number(a.longitude),
              contact_name: a.contact_name || '',
              contact_phone: a.contact_phone || '',
              building_unit: a.building_unit || '',
          }))
        : [
              {
                  title: 'BGC High Street',
                  subtitle: 'Bonifacio Global City, Taguig',
                  lat: 14.5508,
                  lng: 121.051,
                  contact_name: 'Receiver',
                  contact_phone: '9171234567',
                  building_unit: '',
              },
              {
                  title: 'SM Megamall',
                  subtitle: 'Ortigas Center, Mandaluyong',
                  lat: 14.5847,
                  lng: 121.0567,
                  contact_name: 'Receiver',
                  contact_phone: '9179876543',
                  building_unit: '',
              },
          ];

    return (
        <CustomerShell>
            <CustomerDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

            <LocationPickerModal
                open={pickerMode !== null}
                mode={pickerMode || 'pickup'}
                initialPoint={pickerMode === 'dropoff' ? dropoff : pickup}
                savedAddresses={savedAddresses}
                onClose={() => setPickerMode(null)}
                onConfirm={(pt) => {
                    if (pickerMode === 'pickup') setPickup(pt, true);
                    else setDropoff(pt, true);
                }}
                onAddressSaved={(addr) => setSavedAddresses((prev) => [addr, ...prev])}
            />

            {/* Orange Lalamove-style Top Header (Picture 1) */}
            <header className="bg-[#FF6B00] text-white px-4 pt-4 pb-12 relative">
                <div className="flex items-center justify-between">
                    <button
                        type="button"
                        onClick={() => setDrawerOpen(true)}
                        aria-label="Open Menu"
                        className="p-2 rounded-xl hover:bg-white/15 transition"
                    >
                        <Menu className="w-6 h-6" />
                    </button>

                    <div className="flex items-center gap-1.5 font-display font-extrabold text-xl tracking-wide italic">
                        <span className="inline-flex w-6 h-6 rounded-full bg-white text-[#FF6B00] items-center justify-center text-xs not-italic font-black">
                            K
                        </span>
                        <span>KARGAGO</span>
                    </div>

                    <Link
                        to={user ? '/account?tab=notifications' : '/auth'}
                        className="relative p-2 rounded-xl hover:bg-white/15 transition"
                    >
                        <Bell className="w-6 h-6" />
                        {unreadCount > 0 && (
                            <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#FF6B00] text-[10px] font-extrabold flex items-center justify-center">
                                {unreadCount}
                            </span>
                        )}
                    </Link>
                </div>
            </header>

            {/* Floating Delivery / Ride Pill Switcher */}
            <div className="-mt-8 px-6 z-20">
                <div className="max-w-xs mx-auto bg-white rounded-2xl p-1.5 kargago-shadow grid grid-cols-2">
                    <button
                        type="button"
                        onClick={() => setActiveModeTab('delivery')}
                        className={`py-2.5 rounded-xl flex flex-col items-center gap-1 text-xs font-bold transition ${
                            activeModeTab === 'delivery'
                                ? 'bg-white text-[#292929] shadow-sm border border-gray-100'
                                : 'text-gray-400'
                        }`}
                    >
                        <span className="text-lg">📦</span>
                        <span>Delivery</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveModeTab('ride')}
                        className={`py-2.5 rounded-xl flex flex-col items-center gap-1 text-xs font-bold transition ${
                            activeModeTab === 'ride'
                                ? 'bg-white text-[#292929] shadow-sm border border-gray-100'
                                : 'text-gray-400'
                        }`}
                    >
                        <span className="text-lg">🚗</span>
                        <span>Ride</span>
                    </button>
                </div>
            </div>

            {activeModeTab === 'ride' ? (
                <div className="p-6 text-center space-y-3">
                    <div className="p-6 rounded-3xl bg-[#FFF3EB] border border-[#FFD5B8] space-y-2">
                        <div className="text-base font-bold text-[#292929]">Passenger Ride Hailing</div>
                        <p className="text-xs text-gray-600">
                            Need to send parcels or move cargo instead? Switch to Delivery to access our full fleet from Motorcycle to 6-Wheeler Truck.
                        </p>
                        <button
                            type="button"
                            onClick={() => setActiveModeTab('delivery')}
                            className="px-5 py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold"
                        >
                            Book a Delivery
                        </button>
                    </div>
                </div>
            ) : (
                <div className="p-4 space-y-5 flex-1 bg-white">
                    {/* Pickup & Dropoff Card (Picture 1) */}
                    <div className="bg-white rounded-3xl p-4 border border-gray-100 kargago-shadow space-y-3 relative">
                        <div className="relative space-y-2.5">
                            {/* Pickup Row */}
                            <button
                                type="button"
                                onClick={() => setPickerMode('pickup')}
                                className="w-full text-left flex items-center gap-3 bg-[#F7F7F7] rounded-2xl px-3.5 py-3.5 pr-12 hover:bg-gray-100 transition"
                            >
                                <span className="w-3.5 h-3.5 rounded-full border-[3px] border-[#FF6B00] shrink-0" />
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-semibold text-[#292929] truncate">
                                        {pickup.address || 'Pick-up location'}
                                    </div>
                                    {pickup.contact_name && (
                                        <div className="text-[11px] text-gray-400 truncate">
                                            {pickup.contact_name} &bull; {pickup.contact_phone}
                                        </div>
                                    )}
                                </div>
                            </button>

                            {/* Swap Button */}
                            <button
                                type="button"
                                onClick={swapPickupDropoff}
                                title="Swap Pickup & Drop-off"
                                className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-600 hover:text-[#FF6B00]"
                            >
                                <ArrowUpDown className="w-4 h-4" />
                            </button>

                            {/* Drop-off Row */}
                            <button
                                type="button"
                                onClick={() => setPickerMode('dropoff')}
                                className="w-full text-left flex items-center gap-3 bg-[#F7F7F7] rounded-2xl px-3.5 py-3.5 pr-12 hover:bg-gray-100 transition"
                            >
                                <MapPin className="w-4 h-4 text-[#FF6B00] shrink-0 fill-[#FF6B00]/20" />
                                <div className="min-w-0 flex-1">
                                    <div
                                        className={`text-sm font-semibold truncate ${
                                            dropoff.address ? 'text-[#292929]' : 'text-gray-400'
                                        }`}
                                    >
                                        {dropoff.address || 'Where to?'}
                                    </div>
                                    {dropoff.contact_name && (
                                        <div className="text-[11px] text-gray-400 truncate">
                                            {dropoff.contact_name} &bull; {dropoff.contact_phone}
                                        </div>
                                    )}
                                </div>
                            </button>
                        </div>

                        {/* Quick Saved Destination Chips */}
                        <div className="grid grid-cols-2 gap-2">
                            {quickShortcuts.map((sc) => (
                                <button
                                    key={sc.title}
                                    type="button"
                                    onClick={() =>
                                        setDropoff(
                                            {
                                                address: `${sc.title}, ${sc.subtitle}`,
                                                latitude: sc.lat,
                                                longitude: sc.lng,
                                                contact_name: sc.contact_name,
                                                contact_phone: sc.contact_phone,
                                                building_unit: sc.building_unit,
                                            },
                                            true
                                        )
                                    }
                                    className="text-left p-2.5 rounded-2xl bg-[#F7F7F7] hover:bg-[#FFF3EB] border border-transparent hover:border-[#FFD5B8] transition"
                                >
                                    <div className="text-xs font-bold text-[#292929] truncate">{sc.title}</div>
                                    <div className="text-[11px] text-gray-400 truncate">{sc.subtitle}</div>
                                </button>
                            ))}
                        </div>

                        {/* Add Stop + Pick-up now pills */}
                        <div className="flex items-center justify-between pt-1">
                            <button
                                type="button"
                                onClick={() => {
                                    addStop();
                                    navigate('/book?stops=1');
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-gray-200 text-xs font-semibold text-[#292929] hover:border-[#FF6B00]"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                Add stop {stops.length > 0 ? `(${stops.length})` : ''}
                            </button>

                            <button
                                type="button"
                                onClick={() => setScheduleModalOpen(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-gray-200 text-xs font-semibold text-[#292929] hover:border-[#FF6B00]"
                            >
                                <Clock className="w-3.5 h-3.5 text-gray-500" />
                                {scheduleType === 'now' ? 'Pick-up now' : 'Scheduled'}
                                <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
                            </button>
                        </div>
                    </div>

                    {/* Available Vehicles 2-Column Grid (Picture 1) */}
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="font-display font-bold text-base text-[#292929]">Available vehicles</h2>
                            <button
                                type="button"
                                onClick={() => setHowToDecideOpen(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-200 text-xs font-semibold text-[#292929] hover:border-[#FF6B00]"
                            >
                                <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" />
                                How to decide?
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            {displayedVehicles.map((v) => {
                                const selected = v.id === vehicleCategoryId;
                                return (
                                    <button
                                        key={v.id}
                                        type="button"
                                        onClick={() => handleSelectVehicle(v)}
                                        className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition ${
                                            selected
                                                ? 'border-[#FF6B00] bg-[#FFF3EB]'
                                                : 'border-gray-200 bg-white hover:border-[#FFD5B8]'
                                        }`}
                                    >
                                        <VehicleIcon iconKey={v.icon_key} className="w-11 h-9 shrink-0" />
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold text-[#292929] leading-snug">
                                                {v.max_weight_kg >= 200 ? `${v.max_weight_kg} kg ` : ''}
                                                {v.name}
                                            </div>
                                            <div className="text-[10px] text-gray-400 font-medium">
                                                From ₱{Number(v.base_fare).toFixed(0)}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        {vehicles.length > 6 && (
                            <button
                                type="button"
                                onClick={() => setShowAllVehicles(!showAllVehicles)}
                                className="w-full py-2.5 text-center text-xs font-semibold text-gray-400 hover:text-[#FF6B00] flex items-center justify-center gap-1 mt-1"
                            >
                                {showAllVehicles ? 'Show Less' : 'See More'}
                                <ChevronDown className={`w-3.5 h-3.5 transition ${showAllVehicles ? 'rotate-180' : ''}`} />
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Picture 3: Priority / Regular / Pooling Bottom Sheet */}
            {tierSheetOpen && dropoffConfirmed && vehicleCategoryId && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35">
                    <div className="w-full max-w-2xl bg-white rounded-t-3xl kargago-sheet-shadow p-5 pb-6 space-y-3 max-h-[85vh] overflow-y-auto">
                        <div className="flex justify-center">
                            <button
                                type="button"
                                onClick={() => setTierSheetOpen(false)}
                                className="p-1 text-gray-400 hover:text-[#292929]"
                                aria-label="Collapse pricing tiers"
                            >
                                <ChevronDown className="w-5 h-5" />
                            </button>
                        </div>

                        {[
                            {
                                key: 'priority' as const,
                                title: 'Priority',
                                desc: 'Fastest pick. As fast as <1hr for nearby delivery',
                                price: tierQuotes.priority,
                            },
                            {
                                key: 'regular' as const,
                                title: 'Regular',
                                desc: 'Standard express door-to-door delivery',
                                price: tierQuotes.regular,
                                hasInfo: true,
                            },
                            {
                                key: 'pooling' as const,
                                title: 'Pooling',
                                desc: 'Low-cost. Order grouped w/ others. 2+ hrs delivery',
                                price: tierQuotes.pooling,
                            },
                        ].map((tier) => {
                            const active = serviceType === tier.key;
                            return (
                                <button
                                    key={tier.key}
                                    type="button"
                                    onClick={() => setServiceType(tier.key)}
                                    className={`w-full text-left p-4 rounded-2xl border flex items-center justify-between gap-3 transition ${
                                        active
                                            ? 'border-[#FF6B00] bg-[#FFF3EB]'
                                            : 'border-gray-200 bg-white hover:border-gray-300'
                                    }`}
                                >
                                    <div>
                                        <div className="font-bold text-sm text-[#292929] flex items-center gap-1.5">
                                            {tier.title}
                                            {tier.hasInfo && <Info className="w-3.5 h-3.5 text-gray-400" />}
                                        </div>
                                        <div className="text-xs text-gray-500 mt-0.5">{tier.desc}</div>
                                    </div>
                                    <div className="font-display font-bold text-base text-[#292929] flex items-center gap-1 shrink-0">
                                        <Zap className="w-3.5 h-3.5 text-emerald-500" />
                                        {loadingTiers || tier.price === null ? '...' : `₱${tier.price.toFixed(2)}`}
                                    </div>
                                </button>
                            );
                        })}

                        <button
                            type="button"
                            onClick={() => {
                                setTierSheetOpen(false);
                                navigate('/book');
                            }}
                            className="w-full py-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85E00] text-white font-bold text-sm transition"
                        >
                            Next
                        </button>
                    </div>
                </div>
            )}

            {/* Schedule Modal */}
            {scheduleModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="font-display font-bold text-base">Pick-up Time</h3>
                            <button type="button" onClick={() => setScheduleModalOpen(false)}>
                                <X className="w-5 h-5 text-gray-400" />
                            </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setScheduleType('now');
                                    setScheduleModalOpen(false);
                                }}
                                className={`p-3 rounded-2xl border text-xs font-bold ${
                                    scheduleType === 'now' ? 'border-[#FF6B00] bg-[#FFF3EB] text-[#FF6B00]' : 'border-gray-200'
                                }`}
                            >
                                Pick-up Now
                            </button>
                            <button
                                type="button"
                                onClick={() => setScheduleType('scheduled')}
                                className={`p-3 rounded-2xl border text-xs font-bold ${
                                    scheduleType === 'scheduled' ? 'border-[#FF6B00] bg-[#FFF3EB] text-[#FF6B00]' : 'border-gray-200'
                                }`}
                            >
                                Schedule Later
                            </button>
                        </div>
                        {scheduleType === 'scheduled' && (
                            <input
                                type="datetime-local"
                                value={scheduledAt}
                                onChange={(e) => setScheduledAt(e.target.value)}
                                className="w-full bg-[#F7F7F7] rounded-xl px-3 py-2.5 text-sm border"
                            />
                        )}
                        <button
                            type="button"
                            onClick={() => setScheduleModalOpen(false)}
                            className="w-full py-3 rounded-xl bg-[#FF6B00] text-white font-bold text-xs"
                        >
                            Done
                        </button>
                    </div>
                </div>
            )}

            {/* How to decide modal */}
            {howToDecideOpen && (
                <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 max-h-[80vh] overflow-y-auto">
                        <div className="flex items-center justify-between">
                            <h3 className="font-display font-bold text-base">Vehicle Size &amp; Weight Guide</h3>
                            <button type="button" onClick={() => setHowToDecideOpen(false)}>
                                <X className="w-5 h-5 text-gray-400" />
                            </button>
                        </div>
                        {vehicles.map((v) => (
                            <div key={v.id} className="p-3 rounded-2xl bg-[#F7F7F7] flex items-center justify-between text-xs">
                                <div>
                                    <div className="font-bold text-[#292929]">{v.name}</div>
                                    <div className="text-gray-500">
                                        Max {v.max_weight_kg} kg &bull; {v.length_cm}x{v.width_cm}x{v.height_cm} cm
                                    </div>
                                </div>
                                <span className="font-bold text-[#FF6B00]">₱{Number(v.base_fare).toFixed(0)}+</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </CustomerShell>
    );
}
