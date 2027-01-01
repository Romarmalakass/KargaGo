<?php

namespace App\Policies;

use App\Models\Booking;
use App\Models\User;

class BookingPolicy
{
    public function view(User $user, Booking $booking): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isCustomer()) {
            return (int) $booking->customer_id === (int) $user->id;
        }

        if ($user->isDriver()) {
            if ((int) $booking->driver_id === (int) $user->id) {
                return true;
            }

            $driverProfileId = $user->driverProfile?->id;
            if (! $driverProfileId) {
                return false;
            }

            return $booking->offers()
                ->where('driver_profile_id', $driverProfileId)
                ->whereIn('status', ['pending', 'accepted'])
                ->exists();
        }

        return false;
    }

    public function cancel(User $user, Booking $booking): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        return $user->isCustomer() && (int) $booking->customer_id === (int) $user->id;
    }

    public function updateDriverStatus(User $user, Booking $booking): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        return $user->isDriver() && (int) $booking->driver_id === (int) $user->id;
    }
}
