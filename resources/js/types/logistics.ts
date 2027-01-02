export interface LocationPoint {
    address: string;
    landmark?: string;
    building_unit?: string;
    latitude: number;
    longitude: number;
    contact_name: string;
    contact_phone: string;
    notes?: string;
}

export interface VehicleCategory {
    id: number;
    name: string;
    slug: string;
    description: string;
    icon_key: string;
    image_url?: string | null;
    max_weight_kg: number;
    length_cm: number;
    width_cm: number;
    height_cm: number;
    base_fare: number;
    per_km_rate: number;
    minimum_fare: number;
    per_stop_fee: number;
    waiting_fee_per_min: number;
    helper_fee: number;
    available_drivers_count?: number;
}

export interface FareBreakdownData {
    base_fare: number;
    distance_fee: number;
    additional_stop_fee: number;
    heavy_package_fee: number;
    fragile_package_fee: number;
    priority_fee: number;
    scheduled_fee: number;
    peak_hour_fee: number;
    waiting_fee: number;
    tolls_parking_fee: number;
    service_charges: number;
    subtotal: number;
    discount_amount: number;
    total_amount: number;
    platform_commission_rate: number;
    platform_commission_amount: number;
    driver_earnings_amount: number;
}

export interface FareQuote {
    vehicle_category: {
        id: number;
        name: string;
        slug: string;
        description: string;
        icon_key: string;
        max_weight_kg: number;
        dimensions_cm: string;
    };
    distance_km: number;
    estimated_duration_min: number;
    route_source: string;
    geometry?: [number, number][] | null;
    weight_exceeds_limit: boolean;
    breakdown: FareBreakdownData;
    coupon?: {
        valid: boolean;
        id?: number;
        code: string;
        discount_amount?: number;
        reason?: string;
    } | null;
}

export interface SavedAddress {
    id: number;
    label: string;
    address: string;
    landmark?: string | null;
    building_unit?: string | null;
    latitude: number;
    longitude: number;
    contact_name?: string | null;
    contact_phone?: string | null;
    is_default: boolean;
}

export interface BookingStop {
    id: number;
    sequence: number;
    type: 'pickup' | 'stop' | 'dropoff';
    address: string;
    landmark?: string | null;
    building_unit?: string | null;
    latitude: number;
    longitude: number;
    contact_name: string;
    contact_phone: string;
    notes?: string | null;
    status: string;
}

export interface Booking {
    id: number;
    tracking_number: string;
    share_token: string;
    status: string;
    dispatch_strategy: string;
    service_type: 'regular' | 'priority';
    schedule_type: 'now' | 'scheduled';
    scheduled_at?: string | null;
    pickup_address: string;
    pickup_landmark?: string | null;
    pickup_building_unit?: string | null;
    pickup_lat: number;
    pickup_lng: number;
    pickup_contact_name: string;
    pickup_contact_phone: string;
    dropoff_address: string;
    dropoff_landmark?: string | null;
    dropoff_building_unit?: string | null;
    dropoff_lat: number;
    dropoff_lng: number;
    dropoff_contact_name: string;
    dropoff_contact_phone: string;
    total_distance_km: number;
    estimated_duration_min: number;
    payment_method: 'cash' | 'wallet' | 'gcash' | 'card';
    payment_status: string;
    total_amount: number;
    currency: string;
    coupon_code?: string | null;
    additional_services?: string[];
    driver_remarks?: string | null;
    delivery_otp?: string | null;
    requires_signature: boolean;
    cancellation_reason?: string | null;
    created_at: string;
    matched_at?: string | null;
    picked_up_at?: string | null;
    delivered_at?: string | null;
    completed_at?: string | null;
    cancelled_at?: string | null;
    vehicle_category?: VehicleCategory;
    customer?: {
        id: number;
        name: string;
        phone?: string | null;
        email?: string | null;
    } | null;
    driver?: {
        id: number;
        name: string;
        phone?: string;
        avatar_url?: string | null;
        driver_profile?: {
            id: number;
            rating: number;
            current_lat?: number | null;
            current_lng?: number | null;
            last_location_at?: string | null;
            primary_vehicle?: {
                vehicle_category_id?: number;
                make: string;
                model: string;
                color?: string;
                plate_number: string;
                photo_url?: string | null;
            } | null;
        };
    } | null;
    stops?: BookingStop[];
    items?: Array<{
        id: number;
        description: string;
        category: string;
        estimated_weight_kg: number;
        length_cm?: number | null;
        width_cm?: number | null;
        height_cm?: number | null;
        quantity: number;
        is_fragile: boolean;
        special_instructions?: string | null;
        photo_url?: string | null;
    }>;
    fare_breakdown?: FareBreakdownData | null;
    status_histories?: Array<{
        id: number;
        from_status?: string | null;
        to_status: string;
        actor_role: string;
        notes?: string | null;
        created_at: string;
    }>;
    pickup_proof?: {
        id: number;
        sender_name?: string | null;
        photo_url: string;
        notes?: string | null;
        captured_at: string;
    } | null;
    delivery_proof?: {
        id: number;
        receiver_name: string;
        otp_verified: boolean;
        photo_url: string;
        signature_url?: string | null;
        notes?: string | null;
        captured_at: string;
    } | null;
    rating?: {
        id: number;
        rating: number;
        tags?: string[];
        comment?: string | null;
    } | null;
    conversation?: {
        id: number;
    } | null;
}

export interface Promotion {
    id: number;
    title: string;
    description?: string;
    badge_text?: string;
    discount_type: 'fixed' | 'percentage';
    discount_value: number;
    max_discount?: number | null;
    min_order_amount: number;
    coupons?: Array<{
        id: number;
        code: string;
        discount_type: 'fixed' | 'percentage';
        discount_value: number;
        min_order_amount: number;
    }>;
}

export interface NotificationItem {
    id: number;
    type: string;
    title: string;
    body: string;
    data?: Record<string, unknown> | null;
    read_at?: string | null;
    created_at: string;
}
