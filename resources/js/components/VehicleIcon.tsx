import React from 'react';
import { Bike, Bus, Car, CarFront, Container, Package, Truck, Warehouse } from 'lucide-react';

export function VehicleIcon({
    iconKey,
    className = 'w-6 h-6',
}: {
    iconKey?: string;
    className?: string;
}) {
    if (iconKey === 'bike') {
        return (
            <svg viewBox="0 0 64 48" className={className} fill="none">
                <circle cx="16" cy="36" r="7" fill="#292929" />
                <circle cx="16" cy="36" r="3" fill="#E5E7EB" />
                <circle cx="48" cy="36" r="7" fill="#292929" />
                <circle cx="48" cy="36" r="3" fill="#E5E7EB" />
                <path d="M18 33L28 20H40L47 33H18Z" fill="#FF6B00" />
                <rect x="8" y="12" width="16" height="13" rx="2.5" fill="#FF6B00" stroke="#FFFFFF" strokeWidth="1.5" />
                <path d="M36 14L41 22" stroke="#292929" strokeWidth="3" strokeLinecap="round" />
            </svg>
        );
    }

    if (iconKey === 'car' || iconKey === 'car-front') {
        return (
            <svg viewBox="0 0 64 48" className={className} fill="none">
                <path d="M10 28L16 17H44L54 25V34H10V28Z" fill="#FF6B00" />
                <path d="M19 19H39L44 25H16L19 19Z" fill="#FFE6D5" />
                <circle cx="20" cy="35" r="5.5" fill="#292929" />
                <circle cx="45" cy="35" r="5.5" fill="#292929" />
            </svg>
        );
    }

    if (iconKey === 'bus' || iconKey === 'container' || iconKey === 'truck' || iconKey === 'warehouse') {
        return (
            <svg viewBox="0 0 64 48" className={className} fill="none">
                <rect x="8" y="14" width="32" height="19" rx="2.5" fill="#FF6B00" />
                <path d="M40 19H51L56 26V33H40V19Z" fill="#E85E00" />
                <rect x="43" y="21" width="8" height="5" rx="1" fill="#FFE6D5" />
                <circle cx="19" cy="35" r="5.5" fill="#292929" />
                <circle cx="48" cy="35" r="5.5" fill="#292929" />
            </svg>
        );
    }

    switch (iconKey) {
        case 'bike':
            return <Bike className={className} />;
        case 'car':
            return <Car className={className} />;
        case 'car-front':
            return <CarFront className={className} />;
        case 'bus':
            return <Bus className={className} />;
        case 'container':
            return <Container className={className} />;
        case 'warehouse':
            return <Warehouse className={className} />;
        case 'truck':
            return <Truck className={className} />;
        default:
            return <Package className={className} />;
    }
}
