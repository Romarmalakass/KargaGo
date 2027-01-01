<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Complaint;
use App\Models\Notification;
use App\Models\Payment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerPortalController extends Controller
{
    public function notifications(Request $request): JsonResponse
    {
        $notifications = Notification::query()
            ->where('user_id', $request->user()->id)
            ->latest()
            ->limit(50)
            ->get();

        return response()->json([
            'notifications' => $notifications,
            'unread_count' => $notifications->whereNull('read_at')->count(),
        ]);
    }

    public function markNotificationRead(Request $request, Notification $notification): JsonResponse
    {
        if ((int) $notification->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $notification->update(['read_at' => now()]);

        return response()->json(['notification' => $notification]);
    }

    public function markAllNotificationsRead(Request $request): JsonResponse
    {
        Notification::query()
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json(['message' => 'All notifications marked as read.']);
    }

    public function transactions(Request $request): JsonResponse
    {
        $payments = Payment::query()
            ->where('user_id', $request->user()->id)
            ->with('booking:id,tracking_number,status,pickup_address,dropoff_address,created_at')
            ->latest()
            ->paginate(20);

        return response()->json(['transactions' => $payments]);
    }

    public function complaints(Request $request): JsonResponse
    {
        $complaints = Complaint::query()
            ->where('reporter_id', $request->user()->id)
            ->with('booking:id,tracking_number,status')
            ->latest()
            ->get();

        return response()->json(['complaints' => $complaints]);
    }

    public function submitComplaint(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'booking_id' => ['nullable', 'exists:bookings,id'],
            'category' => ['required', 'string', 'max:48'],
            'subject' => ['required', 'string', 'max:150'],
            'description' => ['required', 'string', 'max:2000'],
        ]);

        $againstUserId = null;
        if (! empty($validated['booking_id'])) {
            $booking = Booking::query()->findOrFail($validated['booking_id']);
            if ((int) $booking->customer_id !== (int) $request->user()->id && (int) $booking->driver_id !== (int) $request->user()->id) {
                return response()->json(['message' => 'Forbidden.'], 403);
            }
            $againstUserId = (int) $booking->customer_id === (int) $request->user()->id
                ? $booking->driver_id
                : $booking->customer_id;
        }

        $complaint = Complaint::query()->create([
            'booking_id' => $validated['booking_id'] ?? null,
            'reporter_id' => $request->user()->id,
            'against_user_id' => $againstUserId,
            'category' => $validated['category'],
            'subject' => $validated['subject'],
            'description' => $validated['description'],
            'status' => 'open',
        ]);

        return response()->json([
            'message' => 'Issue reported. Our support team will review it shortly.',
            'complaint' => $complaint,
        ], 201);
    }
}
