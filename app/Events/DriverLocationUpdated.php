<?php

namespace App\Events;

use App\Models\Booking;
use App\Models\DriverLocation;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DriverLocationUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public readonly Booking $booking,
        public readonly DriverLocation $location
    ) {}

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("booking.{$this->booking->id}"),
            new PrivateChannel('admin.dispatch'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'driver.location.updated';
    }

    public function broadcastWith(): array
    {
        return [
            'booking_id' => $this->booking->id,
            'driver_profile_id' => $this->location->driver_profile_id,
            'latitude' => (float) $this->location->latitude,
            'longitude' => (float) $this->location->longitude,
            'heading' => $this->location->heading ? (float) $this->location->heading : null,
            'speed_kph' => $this->location->speed_kph ? (float) $this->location->speed_kph : null,
            'recorded_at' => $this->location->recorded_at?->toIso8601String(),
        ];
    }
}
