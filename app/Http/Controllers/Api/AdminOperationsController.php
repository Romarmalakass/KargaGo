<?php

namespace App\Http\Controllers\Api;

use App\Enums\BookingStatus;
use App\Events\BookingStatusUpdated;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\BookingStatusHistory;
use App\Models\Complaint;
use App\Models\DriverDocument;
use App\Models\DriverPayout;
use App\Models\DriverProfile;
use App\Models\FareBreakdown;
use App\Models\Notification;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\DispatchEngineService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdminOperationsController extends Controller
{
    public function __construct(
        private readonly DispatchEngineService $dispatchEngine
    ) {}

    public function overview(): JsonResponse
    {
        $totalBookings = Booking::query()->count();
        $activeDeliveriesCount = Booking::query()->whereIn('status', BookingStatus::activeStatuses())->count();
        $completedDeliveries = Booking::query()->where('status', BookingStatus::COMPLETED->value)->count();
        $cancelledDeliveries = Booking::query()->where('status', BookingStatus::CANCELLED->value)->count();

        $totalRevenue = FareBreakdown::query()
            ->whereHas('booking', fn ($q) => $q->where('status', BookingStatus::COMPLETED->value))
            ->sum('total_amount');

        $platformCommission = FareBreakdown::query()
            ->whereHas('booking', fn ($q) => $q->where('status', BookingStatus::COMPLETED->value))
            ->sum('platform_commission_amount');

        $activeDriversCount = DriverProfile::query()
            ->where('verification_status', 'approved')
            ->where('is_online', true)
            ->count();

        $pendingDriversCount = DriverProfile::query()
            ->where('verification_status', 'pending')
            ->count();

        $openComplaintsCount = Complaint::query()->where('status', 'open')->count();
        $pendingPayoutsCount = DriverPayout::query()->where('status', 'pending')->count();

        $onlineDrivers = DriverProfile::query()
            ->where('verification_status', 'approved')
            ->where('is_online', true)
            ->with(['user:id,name,phone', 'primaryVehicle.category'])
            ->get();

        $activeBookings = Booking::query()
            ->whereIn('status', BookingStatus::activeStatuses())
            ->with(['vehicleCategory:id,name,slug', 'customer:id,name,phone', 'driver:id,name,phone', 'fareBreakdown'])
            ->latest()
            ->limit(50)
            ->get();

        return response()->json([
            'kpis' => [
                'total_bookings' => $totalBookings,
                'active_deliveries' => $activeDeliveriesCount,
                'completed_deliveries' => $completedDeliveries,
                'cancelled_deliveries' => $cancelledDeliveries,
                'total_revenue' => round((float) $totalRevenue, 2),
                'platform_commission' => round((float) $platformCommission, 2),
                'active_drivers' => $activeDriversCount,
                'pending_driver_applications' => $pendingDriversCount,
                'open_complaints' => $openComplaintsCount,
                'pending_payouts' => $pendingPayoutsCount,
            ],
            'online_drivers' => $onlineDrivers,
            'active_bookings' => $activeBookings,
        ]);
    }

    public function drivers(Request $request): JsonResponse
    {
        $status = $request->query('verification_status');

        $drivers = DriverProfile::query()
            ->when($status, fn ($q) => $q->where('verification_status', $status))
            ->with(['user', 'primaryVehicle.category', 'documents', 'wallet'])
            ->latest()
            ->get();

        return response()->json(['drivers' => $drivers]);
    }

    public function verifyDriver(Request $request, DriverProfile $driverProfile): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['required', Rule::in(['approve', 'reject', 'suspend'])],
            'rejection_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $admin = $request->user();
        $action = $validated['action'];

        DB::transaction(function () use ($driverProfile, $action, $validated, $admin) {
            if ($action === 'approve') {
                $driverProfile->update([
                    'verification_status' => 'approved',
                    'verified_by' => $admin->id,
                    'verified_at' => now(),
                    'rejection_reason' => null,
                ]);
                $driverProfile->documents()->where('status', 'pending')->update([
                    'status' => 'approved',
                    'reviewed_by' => $admin->id,
                    'reviewed_at' => now(),
                ]);
                $driverProfile->vehicles()->update(['status' => 'active']);
                $driverProfile->user()->update(['status' => 'active']);
            } elseif ($action === 'reject') {
                $driverProfile->update([
                    'verification_status' => 'rejected',
                    'is_online' => false,
                    'is_available' => false,
                    'rejection_reason' => $validated['rejection_reason'] ?? 'Documents did not pass verification.',
                ]);
            } else {
                $driverProfile->update([
                    'verification_status' => 'suspended',
                    'is_online' => false,
                    'is_available' => false,
                    'rejection_reason' => $validated['rejection_reason'] ?? 'Account suspended by admin.',
                ]);
                $driverProfile->user()->update(['status' => 'suspended']);
            }

            Notification::query()->create([
                'user_id' => $driverProfile->user_id,
                'type' => 'driver_verification',
                'title' => 'Driver Application '.ucfirst($action).'d',
                'body' => $action === 'approve'
                    ? 'Congratulations! Your driver account is approved. You can now go online.'
                    : ($validated['rejection_reason'] ?? "Your driver status was updated to {$action}."),
            ]);
        });

        AuditLogService::record("admin.driver_{$action}", $admin, $driverProfile, null, $validated);

        return response()->json([
            'message' => "Driver {$action}d successfully.",
            'driver' => $driverProfile->fresh(['user', 'primaryVehicle.category', 'documents', 'wallet']),
        ]);
    }

    public function reviewDocument(Request $request, DriverDocument $document): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(['approved', 'rejected'])],
            'rejection_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $document->update([
            'status' => $validated['status'],
            'rejection_reason' => $validated['rejection_reason'] ?? null,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);

        return response()->json(['document' => $document->fresh()]);
    }

    public function customers(): JsonResponse
    {
        $customers = User::query()
            ->where('role', 'customer')
            ->with('customerProfile')
            ->withCount('customerBookings')
            ->latest()
            ->get();

        return response()->json(['customers' => $customers]);
    }

    public function updateUserStatus(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(['active', 'suspended'])],
        ]);

        $user->update(['status' => $validated['status']]);
        AuditLogService::record('admin.user_status_changed', $request->user(), $user, null, $validated);

        return response()->json(['user' => $user->fresh()]);
    }

    public function bookings(Request $request): JsonResponse
    {
        $tab = $request->query('tab', 'all');

        $query = Booking::query()
            ->with(['vehicleCategory', 'customer:id,name,phone,email', 'driver:id,name,phone', 'driver.driverProfile.primaryVehicle', 'fareBreakdown', 'stops'])
            ->latest();

        if ($tab === 'active') {
            $query->whereIn('status', BookingStatus::activeStatuses());
        } elseif ($tab === 'scheduled') {
            $query->where('schedule_type', 'scheduled')->whereIn('status', BookingStatus::activeStatuses());
        } elseif ($tab === 'completed') {
            $query->where('status', BookingStatus::COMPLETED->value);
        } elseif ($tab === 'cancelled') {
            $query->whereIn('status', [BookingStatus::CANCELLED->value, BookingStatus::FAILED_DELIVERY->value]);
        } elseif ($tab === 'disputed') {
            $query->where('status', BookingStatus::DISPUTED->value);
        }

        return response()->json(['bookings' => $query->limit(100)->get()]);
    }

    public function assignDriver(Request $request, Booking $booking): JsonResponse
    {
        $validated = $request->validate([
            'driver_profile_id' => ['required', 'exists:driver_profiles,id'],
        ]);

        $driverProfile = DriverProfile::query()->with('user')->findOrFail($validated['driver_profile_id']);
        $assigned = $this->dispatchEngine->manualAssign($booking, $driverProfile, $request->user());

        broadcast(new BookingStatusUpdated($assigned));
        AuditLogService::record('admin.manual_driver_assigned', $request->user(), $assigned, null, $validated);

        return response()->json([
            'message' => 'Driver assigned manually.',
            'booking' => $assigned,
        ]);
    }

    public function cancelBooking(Request $request, Booking $booking): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $from = $booking->status;
        DB::transaction(function () use ($booking, $validated, $request, $from) {
            if ($booking->driver?->driverProfile) {
                $booking->driver->driverProfile->update(['is_available' => true]);
            }
            $booking->offers()->where('status', 'pending')->update(['status' => 'cancelled']);
            $booking->update([
                'status' => BookingStatus::CANCELLED->value,
                'cancelled_by' => $request->user()->id,
                'cancellation_reason' => $validated['reason'],
                'cancelled_at' => now(),
            ]);
            BookingStatusHistory::query()->create([
                'booking_id' => $booking->id,
                'from_status' => $from,
                'to_status' => BookingStatus::CANCELLED->value,
                'changed_by' => $request->user()->id,
                'actor_role' => 'admin',
                'notes' => $validated['reason'],
            ]);
        });

        $fresh = $booking->fresh();
        broadcast(new BookingStatusUpdated($fresh));

        return response()->json(['booking' => $fresh]);
    }

    public function complaints(): JsonResponse
    {
        $complaints = Complaint::query()
            ->with(['reporter:id,name,email,role', 'againstUser:id,name,role', 'booking:id,tracking_number,status'])
            ->latest()
            ->get();

        return response()->json(['complaints' => $complaints]);
    }

    public function resolveComplaint(Request $request, Complaint $complaint): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(['investigating', 'resolved', 'dismissed'])],
            'resolution_notes' => ['required', 'string', 'max:1500'],
        ]);

        $complaint->update([
            'status' => $validated['status'],
            'resolution_notes' => $validated['resolution_notes'],
            'resolved_by' => $request->user()->id,
            'resolved_at' => in_array($validated['status'], ['resolved', 'dismissed'], true) ? now() : null,
        ]);

        return response()->json(['complaint' => $complaint->fresh()]);
    }

    public function analytics(): JsonResponse
    {
        $dailyBookings = Booking::query()
            ->selectRaw('DATE(created_at) as day, COUNT(*) as total, SUM(total_amount) as revenue')
            ->where('created_at', '>=', now()->subDays(14))
            ->groupBy('day')
            ->orderBy('day')
            ->get();

        $vehicleUtilization = Booking::query()
            ->join('vehicle_categories', 'bookings.vehicle_category_id', '=', 'vehicle_categories.id')
            ->selectRaw('vehicle_categories.name, COUNT(*) as bookings_count, SUM(bookings.total_amount) as revenue')
            ->groupBy('vehicle_categories.id', 'vehicle_categories.name')
            ->orderByDesc('bookings_count')
            ->get();

        $topDrivers = DriverProfile::query()
            ->where('verification_status', 'approved')
            ->with('user:id,name')
            ->orderByDesc('total_deliveries')
            ->limit(10)
            ->get();

        $statusBreakdown = Booking::query()
            ->selectRaw('status, COUNT(*) as count')
            ->groupBy('status')
            ->get();

        return response()->json([
            'daily_bookings' => $dailyBookings,
            'vehicle_utilization' => $vehicleUtilization,
            'top_drivers' => $topDrivers,
            'status_breakdown' => $statusBreakdown,
        ]);
    }
}
