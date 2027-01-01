<?php

namespace App\Providers;

use App\Models\Booking;
use App\Models\DriverDocument;
use App\Models\SavedAddress;
use App\Policies\BookingPolicy;
use App\Policies\DriverDocumentPolicy;
use App\Policies\SavedAddressPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Gate::policy(Booking::class, BookingPolicy::class);
        Gate::policy(SavedAddress::class, SavedAddressPolicy::class);
        Gate::policy(DriverDocument::class, DriverDocumentPolicy::class);

        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute(120)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('auth', function (Request $request) {
            return Limit::perMinute(20)->by($request->ip());
        });

        RateLimiter::for('otp', function (Request $request) {
            return Limit::perMinute(6)->by($request->input('identifier', $request->ip()));
        });

        RateLimiter::for('gps', function (Request $request) {
            return Limit::perMinute(60)->by($request->user()?->id ?: $request->ip());
        });
    }
}
