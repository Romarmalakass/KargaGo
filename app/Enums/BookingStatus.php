<?php

namespace App\Enums;

enum BookingStatus: string
{
    case AVAILABLE = 'AVAILABLE';
    case OFFER_RECEIVED = 'OFFER_RECEIVED';
    case ACCEPTED = 'ACCEPTED';
    case ARRIVING_AT_PICKUP = 'ARRIVING_AT_PICKUP';
    case ARRIVED_AT_PICKUP = 'ARRIVED_AT_PICKUP';
    case PACKAGE_PICKED_UP = 'PACKAGE_PICKED_UP';
    case IN_TRANSIT = 'IN_TRANSIT';
    case ARRIVED_AT_DROPOFF = 'ARRIVED_AT_DROPOFF';
    case DELIVERED = 'DELIVERED';
    case COMPLETED = 'COMPLETED';
    case CANCELLED = 'CANCELLED';
    case FAILED_DELIVERY = 'FAILED_DELIVERY';
    case DISPUTED = 'DISPUTED';

    public static function activeStatuses(): array
    {
        return [
            self::AVAILABLE->value,
            self::OFFER_RECEIVED->value,
            self::ACCEPTED->value,
            self::ARRIVING_AT_PICKUP->value,
            self::ARRIVED_AT_PICKUP->value,
            self::PACKAGE_PICKED_UP->value,
            self::IN_TRANSIT->value,
            self::ARRIVED_AT_DROPOFF->value,
            self::DELIVERED->value,
        ];
    }

    public static function driverTransitions(): array
    {
        return [
            self::ACCEPTED->value => [self::ARRIVING_AT_PICKUP->value, self::CANCELLED->value],
            self::ARRIVING_AT_PICKUP->value => [self::ARRIVED_AT_PICKUP->value, self::CANCELLED->value],
            self::ARRIVED_AT_PICKUP->value => [self::PACKAGE_PICKED_UP->value, self::FAILED_DELIVERY->value, self::CANCELLED->value],
            self::PACKAGE_PICKED_UP->value => [self::IN_TRANSIT->value],
            self::IN_TRANSIT->value => [self::ARRIVED_AT_DROPOFF->value, self::FAILED_DELIVERY->value],
            self::ARRIVED_AT_DROPOFF->value => [self::DELIVERED->value, self::FAILED_DELIVERY->value, self::DISPUTED->value],
            self::DELIVERED->value => [self::COMPLETED->value, self::DISPUTED->value],
        ];
    }

    public static function customerCancellableStatuses(): array
    {
        return [
            self::AVAILABLE->value,
            self::OFFER_RECEIVED->value,
            self::ACCEPTED->value,
            self::ARRIVING_AT_PICKUP->value,
        ];
    }
}
