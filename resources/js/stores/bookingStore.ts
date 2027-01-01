import { create } from 'zustand';
import { Booking, FareQuote, LocationPoint, VehicleCategory } from '@/types/logistics';

interface PackageDraft {
    description: string;
    category: string;
    estimated_weight_kg: number;
    length_cm?: number;
    width_cm?: number;
    height_cm?: number;
    quantity: number;
    is_fragile: boolean;
    special_instructions: string;
    declared_value?: number;
    photoFile?: File | null;
}

interface BookingDraftState {
    step: number;
    pickup: LocationPoint;
    dropoff: LocationPoint;
    pickupConfirmed: boolean;
    dropoffConfirmed: boolean;
    stops: LocationPoint[];
    vehicleCategoryId: number | null;
    serviceType: 'regular' | 'priority' | 'pooling';
    scheduleType: 'now' | 'scheduled';
    scheduledAt: string;
    additionalServices: string[];
    packageInfo: PackageDraft;
    driverRemarks: string;
    orderContactPhone: string;
    favouriteDriversFirst: boolean;
    paymentMethod: 'cash' | 'wallet' | 'gcash' | 'card';
    couponCode: string;
    tollsParkingFee: number;
    requiresSignature: boolean;
    vehicles: VehicleCategory[];
    quotes: FareQuote[];
    setStep: (step: number) => void;
    setPickup: (patch: Partial<LocationPoint>, confirmed?: boolean) => void;
    setDropoff: (patch: Partial<LocationPoint>, confirmed?: boolean) => void;
    swapPickupDropoff: () => void;
    addStop: (stop?: Partial<LocationPoint>) => void;
    updateStop: (index: number, patch: Partial<LocationPoint>) => void;
    removeStop: (index: number) => void;
    moveStop: (fromIndex: number, toIndex: number) => void;
    setVehicleCategoryId: (id: number | null) => void;
    setServiceType: (type: 'regular' | 'priority' | 'pooling') => void;
    setScheduleType: (type: 'now' | 'scheduled') => void;
    setScheduledAt: (iso: string) => void;
    toggleAdditionalService: (service: string) => void;
    setPackageInfo: (patch: Partial<PackageDraft>) => void;
    setDriverRemarks: (remarks: string) => void;
    setOrderContactPhone: (phone: string) => void;
    setFavouriteDriversFirst: (val: boolean) => void;
    setPaymentMethod: (method: 'cash' | 'wallet' | 'gcash' | 'card') => void;
    setCouponCode: (code: string) => void;
    setTollsParkingFee: (fee: number) => void;
    setRequiresSignature: (req: boolean) => void;
    setVehicles: (vehicles: VehicleCategory[]) => void;
    setQuotes: (quotes: FareQuote[]) => void;
    prefillFromBooking: (booking: Booking) => void;
    resetDraft: () => void;
}

const defaultPickup: LocationPoint = {
    address: 'Ayala Triangle Gardens, Makati',
    landmark: 'Near Ayala Tower One',
    building_unit: '',
    latitude: 14.5566,
    longitude: 121.0235,
    contact_name: '',
    contact_phone: '',
};

const defaultDropoff: LocationPoint = {
    address: '',
    landmark: '',
    building_unit: '',
    latitude: 14.5508,
    longitude: 121.0510,
    contact_name: '',
    contact_phone: '',
};

const defaultPackage: PackageDraft = {
    description: '',
    category: 'Documents & Parcels',
    estimated_weight_kg: 2,
    quantity: 1,
    is_fragile: false,
    special_instructions: '',
    photoFile: null,
};

export const useBookingStore = create<BookingDraftState>((set) => ({
    step: 1,
    pickup: { ...defaultPickup },
    dropoff: { ...defaultDropoff },
    pickupConfirmed: true,
    dropoffConfirmed: false,
    stops: [],
    vehicleCategoryId: null,
    serviceType: 'regular',
    scheduleType: 'now',
    scheduledAt: '',
    additionalServices: [],
    packageInfo: { ...defaultPackage },
    driverRemarks: '',
    orderContactPhone: '',
    favouriteDriversFirst: false,
    paymentMethod: 'cash',
    couponCode: '',
    tollsParkingFee: 0,
    requiresSignature: false,
    vehicles: [],
    quotes: [],

    setStep: (step) => set({ step }),
    setPickup: (patch, confirmed) =>
        set((s) => ({
            pickup: { ...s.pickup, ...patch },
            pickupConfirmed: confirmed ?? s.pickupConfirmed,
        })),
    setDropoff: (patch, confirmed) =>
        set((s) => ({
            dropoff: { ...s.dropoff, ...patch },
            dropoffConfirmed: confirmed ?? (patch.address !== undefined ? Boolean(patch.address) : s.dropoffConfirmed),
        })),
    swapPickupDropoff: () =>
        set((s) => ({
            pickup: s.dropoff.address ? { ...s.dropoff } : s.pickup,
            dropoff: { ...s.pickup },
            dropoffConfirmed: Boolean(s.pickup.address),
        })),
    addStop: (stop) =>
        set((s) => ({
            stops: [
                ...s.stops,
                {
                    address: stop?.address ?? '',
                    landmark: stop?.landmark ?? '',
                    building_unit: stop?.building_unit ?? '',
                    latitude: stop?.latitude ?? 14.565,
                    longitude: stop?.longitude ?? 121.038,
                    contact_name: stop?.contact_name ?? '',
                    contact_phone: stop?.contact_phone ?? '',
                    notes: stop?.notes ?? '',
                },
            ],
        })),
    updateStop: (index, patch) =>
        set((s) => ({
            stops: s.stops.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
        })),
    removeStop: (index) =>
        set((s) => ({
            stops: s.stops.filter((_, idx) => idx !== index),
        })),
    moveStop: (fromIndex, toIndex) =>
        set((s) => {
            const next = [...s.stops];
            if (toIndex < 0 || toIndex >= next.length) return s;
            const [removed] = next.splice(fromIndex, 1);
            next.splice(toIndex, 0, removed);
            return { stops: next };
        }),
    setVehicleCategoryId: (vehicleCategoryId) => set({ vehicleCategoryId }),
    setServiceType: (serviceType) => set({ serviceType }),
    setScheduleType: (scheduleType) => set({ scheduleType }),
    setScheduledAt: (scheduledAt) => set({ scheduledAt }),
    toggleAdditionalService: (service) =>
        set((s) => ({
            additionalServices: s.additionalServices.includes(service)
                ? s.additionalServices.filter((x) => x !== service)
                : [...s.additionalServices, service],
        })),
    setPackageInfo: (patch) => set((s) => ({ packageInfo: { ...s.packageInfo, ...patch } })),
    setDriverRemarks: (driverRemarks) => set({ driverRemarks }),
    setOrderContactPhone: (orderContactPhone) => set({ orderContactPhone }),
    setFavouriteDriversFirst: (favouriteDriversFirst) => set({ favouriteDriversFirst }),
    setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
    setCouponCode: (couponCode) => set({ couponCode }),
    setTollsParkingFee: (tollsParkingFee) => set({ tollsParkingFee }),
    setRequiresSignature: (requiresSignature) => set({ requiresSignature }),
    setVehicles: (vehicles) => set({ vehicles }),
    setQuotes: (quotes) => set({ quotes }),
    prefillFromBooking: (booking) =>
        set({
            step: 1,
            pickup: {
                address: booking.pickup_address,
                landmark: booking.pickup_landmark ?? '',
                building_unit: booking.pickup_building_unit ?? '',
                latitude: Number(booking.pickup_lat),
                longitude: Number(booking.pickup_lng),
                contact_name: booking.pickup_contact_name,
                contact_phone: booking.pickup_contact_phone,
            },
            dropoff: {
                address: booking.dropoff_address,
                landmark: booking.dropoff_landmark ?? '',
                building_unit: booking.dropoff_building_unit ?? '',
                latitude: Number(booking.dropoff_lat),
                longitude: Number(booking.dropoff_lng),
                contact_name: booking.dropoff_contact_name,
                contact_phone: booking.dropoff_contact_phone,
            },
            pickupConfirmed: true,
            dropoffConfirmed: true,
            stops: (booking.stops ?? [])
                .filter((st) => st.type === 'stop')
                .map((st) => ({
                    address: st.address,
                    landmark: st.landmark ?? '',
                    building_unit: st.building_unit ?? '',
                    latitude: Number(st.latitude),
                    longitude: Number(st.longitude),
                    contact_name: st.contact_name,
                    contact_phone: st.contact_phone,
                    notes: st.notes ?? '',
                })),
            vehicleCategoryId: booking.vehicle_category?.id ?? null,
            serviceType: booking.service_type,
            scheduleType: 'now',
            additionalServices: booking.additional_services ?? [],
            packageInfo: booking.items?.[0]
                ? {
                      description: booking.items[0].description,
                      category: booking.items[0].category,
                      estimated_weight_kg: Number(booking.items[0].estimated_weight_kg),
                      quantity: booking.items[0].quantity,
                      is_fragile: booking.items[0].is_fragile,
                      special_instructions: booking.items[0].special_instructions ?? '',
                      photoFile: null,
                  }
                : { ...defaultPackage },
            driverRemarks: booking.driver_remarks ?? '',
            paymentMethod: booking.payment_method,
        }),
    resetDraft: () =>
        set({
            step: 1,
            stops: [],
            dropoff: { ...defaultDropoff },
            dropoffConfirmed: false,
            vehicleCategoryId: null,
            serviceType: 'regular',
            scheduleType: 'now',
            scheduledAt: '',
            additionalServices: [],
            packageInfo: { ...defaultPackage },
            driverRemarks: '',
            couponCode: '',
            tollsParkingFee: 0,
            requiresSignature: false,
        }),
}));
