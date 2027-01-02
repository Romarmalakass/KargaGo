<?php

use App\Http\Controllers\Api\AdminConfigController;
use App\Http\Controllers\Api\AdminFinanceController;
use App\Http\Controllers\Api\AdminOperationsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ChatController;
use App\Http\Controllers\Api\CustomerBookingController;
use App\Http\Controllers\Api\CustomerPortalController;
use App\Http\Controllers\Api\DriverDashboardController;
use App\Http\Controllers\Api\DriverDeliveryWorkflowController;
use App\Http\Controllers\Api\DriverDocumentController;
use App\Http\Controllers\Api\DriverOrderController;
use App\Http\Controllers\Api\MediaController;
use App\Http\Controllers\Api\PaymentVerificationController;
use App\Http\Controllers\Api\SavedAddressController;
use App\Http\Controllers\Api\VehicleAndPricingController;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Route;

Broadcast::routes(['middleware' => ['auth:sanctum']]);

Route::get('/health', function () {
    $dbOk = true;
    try {
        DB::select('SELECT 1');
    } catch (\Throwable) {
        $dbOk = false;
    }

    $redisOk = true;
    try {
        Redis::connection()->ping();
    } catch (\Throwable) {
        $redisOk = false;
    }

    return response()->json([
        'status' => $dbOk ? 'ok' : 'degraded',
        'app' => config('app.name'),
        'database' => $dbOk ? 'connected' : 'disconnected',
        'redis' => $redisOk ? 'connected' : 'disconnected',
    ], $dbOk ? 200 : 503);
});

Route::get('/vehicles', [VehicleAndPricingController::class, 'vehicles']);
Route::post('/pricing/quote', [VehicleAndPricingController::class, 'quote']);
Route::get('/promotions', [VehicleAndPricingController::class, 'promotions']);
Route::post('/coupons/validate', [VehicleAndPricingController::class, 'validateCoupon']);
Route::get('/track/{shareToken}', [CustomerBookingController::class, 'publicTrack']);
Route::get('/track/{shareToken}/messages', [ChatController::class, 'publicIndex']);
Route::post('/track/{shareToken}/messages', [ChatController::class, 'publicStore'])->middleware('throttle:60,1');
Route::get('/media/{path}', [MediaController::class, 'show'])->where('path', '.*');

Route::prefix('auth')->group(function () {
    Route::middleware('throttle:auth')->group(function () {
        Route::post('/register', [AuthController::class, 'register']);
        Route::post('/register-driver', [AuthController::class, 'registerDriver']);
        Route::post('/login', [AuthController::class, 'login']);
        Route::post('/reset-password', [AuthController::class, 'resetPassword']);
    });

    Route::middleware('throttle:otp')->group(function () {
        Route::post('/otp/send', [AuthController::class, 'sendOtp']);
        Route::post('/otp/verify', [AuthController::class, 'verifyOtp']);
        Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
    });

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::put('/profile', [AuthController::class, 'updateProfile']);
        Route::post('/profile', [AuthController::class, 'updateProfile']);
        Route::post('/logout', [AuthController::class, 'logout']);
    });
});

Route::middleware(['auth:sanctum', 'throttle:api'])->group(function () {
    Route::middleware('role:customer')->prefix('customer')->group(function () {
        Route::get('/addresses', [SavedAddressController::class, 'index']);
        Route::post('/addresses', [SavedAddressController::class, 'store']);
        Route::put('/addresses/{savedAddress}', [SavedAddressController::class, 'update']);
        Route::delete('/addresses/{savedAddress}', [SavedAddressController::class, 'destroy']);

        Route::get('/bookings', [CustomerBookingController::class, 'index']);
        Route::post('/bookings', [CustomerBookingController::class, 'store']);
        Route::get('/bookings/{booking}', [CustomerBookingController::class, 'show']);
        Route::post('/bookings/{booking}/cancel', [CustomerBookingController::class, 'cancel']);
        Route::post('/bookings/{booking}/rate', [CustomerBookingController::class, 'rate']);
        Route::post('/bookings/{booking}/tip', [CustomerBookingController::class, 'addTip']);
        Route::post('/bookings/{booking}/upgrade-priority', [CustomerBookingController::class, 'upgradePriority']);
        Route::post('/bookings/{booking}/simulate-movement', [CustomerBookingController::class, 'simulateMovement']);
        Route::post('/bookings/{booking}/verify-payment', [PaymentVerificationController::class, 'verify']);

        Route::get('/transactions', [CustomerPortalController::class, 'transactions']);
    });

    Route::get('/notifications', [CustomerPortalController::class, 'notifications']);
    Route::post('/notifications/{notification}/read', [CustomerPortalController::class, 'markNotificationRead']);
    Route::post('/notifications/read-all', [CustomerPortalController::class, 'markAllNotificationsRead']);
    Route::get('/complaints', [CustomerPortalController::class, 'complaints']);
    Route::post('/complaints', [CustomerPortalController::class, 'submitComplaint']);

    Route::get('/bookings/{booking}/messages', [ChatController::class, 'index']);
    Route::post('/bookings/{booking}/messages', [ChatController::class, 'store']);

    Route::middleware('role:driver')->prefix('driver')->group(function () {
        Route::get('/dashboard', [DriverDashboardController::class, 'dashboard']);
        Route::post('/availability', [DriverDashboardController::class, 'toggleAvailability']);
        Route::post('/location', [DriverDashboardController::class, 'updateLocation'])->middleware('throttle:gps');
        Route::get('/marketplace', [DriverOrderController::class, 'marketplace']);
        Route::get('/deliveries', [DriverOrderController::class, 'deliveries']);
        Route::get('/bookings/{booking}', [DriverOrderController::class, 'show']);
        Route::post('/bookings/{booking}/accept', [DriverOrderController::class, 'accept']);
        Route::post('/bookings/{booking}/status', [DriverDeliveryWorkflowController::class, 'updateStatus']);
        Route::post('/bookings/{booking}/pickup-proof', [DriverDeliveryWorkflowController::class, 'submitPickupProof']);
        Route::post('/bookings/{booking}/delivery-proof', [DriverDeliveryWorkflowController::class, 'submitDeliveryProof']);
        Route::post('/offers/{offer}/reject', [DriverOrderController::class, 'rejectOffer']);
        Route::get('/earnings', [DriverDashboardController::class, 'earnings']);
        Route::post('/payouts', [DriverDashboardController::class, 'requestPayout']);
        Route::get('/documents', [DriverDocumentController::class, 'index']);
        Route::post('/documents', [DriverDocumentController::class, 'store']);
        Route::post('/vehicle', [DriverDashboardController::class, 'updateVehicle']);
        Route::put('/vehicle', [DriverDashboardController::class, 'updateVehicle']);
        Route::post('/vehicle-photo', [DriverDashboardController::class, 'uploadVehiclePhoto']);
    });

    Route::middleware('role:admin')->prefix('admin')->group(function () {
        Route::get('/overview', [AdminOperationsController::class, 'overview']);
        Route::get('/analytics', [AdminOperationsController::class, 'analytics']);
        Route::get('/drivers', [AdminOperationsController::class, 'drivers']);
        Route::post('/drivers/{driverProfile}/verify', [AdminOperationsController::class, 'verifyDriver']);
        Route::post('/drivers/documents/{document}/review', [AdminOperationsController::class, 'reviewDocument']);
        Route::get('/customers', [AdminOperationsController::class, 'customers']);
        Route::post('/users/{user}/status', [AdminOperationsController::class, 'updateUserStatus']);
        Route::get('/bookings', [AdminOperationsController::class, 'bookings']);
        Route::post('/bookings/{booking}/assign-driver', [AdminOperationsController::class, 'assignDriver']);
        Route::post('/bookings/{booking}/cancel', [AdminOperationsController::class, 'cancelBooking']);
        Route::get('/complaints', [AdminOperationsController::class, 'complaints']);
        Route::post('/complaints/{complaint}/resolve', [AdminOperationsController::class, 'resolveComplaint']);

        Route::get('/vehicles', [AdminConfigController::class, 'vehicles']);
        Route::put('/vehicles/{vehicleCategory}', [AdminConfigController::class, 'updateVehicle']);
        Route::get('/pricing-rules', [AdminConfigController::class, 'pricingRules']);
        Route::put('/pricing-rules/{pricingRule}', [AdminConfigController::class, 'updatePricingRule']);
        Route::get('/settings', [AdminConfigController::class, 'settings']);
        Route::put('/settings', [AdminConfigController::class, 'updateSettings']);
        Route::post('/promotions', [AdminConfigController::class, 'storePromotion']);

        Route::get('/finance/summary', [AdminFinanceController::class, 'summary']);
        Route::post('/finance/payouts/{payout}/process', [AdminFinanceController::class, 'processPayout']);
        Route::post('/finance/payments/{payment}/refund', [AdminFinanceController::class, 'refundPayment']);
    });

    Route::get('/documents/{document}/file', [DriverDocumentController::class, 'download']);
});
