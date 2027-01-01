<?php

use App\Models\Booking;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('booking.{bookingId}', function ($user, $bookingId) {
    if ($user->isAdmin()) {
        return true;
    }

    $booking = Booking::query()->find($bookingId);
    if (! $booking) {
        return false;
    }

    return (int) $booking->customer_id === (int) $user->id
        || (int) $booking->driver_id === (int) $user->id;
});

Broadcast::channel('driver.{driverProfileId}', function ($user, $driverProfileId) {
    if ($user->isAdmin()) {
        return true;
    }

    return $user->driverProfile && (int) $user->driverProfile->id === (int) $driverProfileId;
});

Broadcast::channel('admin.dispatch', function ($user) {
    return $user->isAdmin();
});
