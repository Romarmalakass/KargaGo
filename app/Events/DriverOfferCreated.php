<?php

namespace App\Events;

use App\Models\DriverOffer;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DriverOfferCreated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public readonly DriverOffer $offer) {}

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("driver.{$this->offer->driver_profile_id}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'driver.offer.created';
    }

    public function broadcastWith(): array
    {
        $booking = $this->offer->booking;

        return [
            'offer_id' => $this->offer->id,
            'booking_id' => $this->offer->booking_id,
            'tracking_number' => $booking?->tracking_number,
            'distance_to_pickup_km' => (float) $this->offer->distance_to_pickup_km,
            'expires_at' => $this->offer->expires_at?->toIso8601String(),
        ];
    }
}
