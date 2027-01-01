<?php

namespace App\Jobs;

use App\Models\DriverOffer;
use App\Services\DispatchEngineService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class ExpireDriverOfferJob implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly int $offerId) {}

    public function handle(DispatchEngineService $dispatchEngine): void
    {
        $offer = DriverOffer::query()->find($this->offerId);
        if (! $offer) {
            return;
        }

        $dispatchEngine->handleOfferExpiry($offer);
    }
}
