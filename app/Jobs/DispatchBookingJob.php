<?php

namespace App\Jobs;

use App\Models\Booking;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class DispatchBookingJob implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly int $bookingId) {}

    public function handle(): void
    {
        $booking = Booking::query()->find($this->bookingId);
        if (! $booking) {
            return;
        }

        if (app()->bound(\App\Services\DispatchEngineService::class)) {
            app(\App\Services\DispatchEngineService::class)->dispatch($booking);
        }
    }
}
