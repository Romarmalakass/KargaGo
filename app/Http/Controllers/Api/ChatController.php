<?php

namespace App\Http\Controllers\Api;

use App\Events\ChatMessageSent;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Notification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class ChatController extends Controller
{
    public function index(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('view', $booking);

        $conversation = Conversation::query()->firstOrCreate(
            ['booking_id' => $booking->id],
            ['customer_id' => $booking->customer_id, 'driver_id' => $booking->driver_id]
        );

        Message::query()
            ->where('conversation_id', $conversation->id)
            ->where('sender_id', '!=', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        $messages = $conversation->messages()->with('sender:id,name,role')->get();

        return response()->json([
            'conversation' => $conversation,
            'messages' => $messages,
        ]);
    }

    public function store(Request $request, Booking $booking): JsonResponse
    {
        Gate::authorize('view', $booking);

        $validated = $request->validate([
            'body' => ['required', 'string', 'max:1500'],
        ]);

        $user = $request->user();
        $conversation = Conversation::query()->firstOrCreate(
            ['booking_id' => $booking->id],
            ['customer_id' => $booking->customer_id, 'driver_id' => $booking->driver_id]
        );

        $message = Message::query()->create([
            'conversation_id' => $conversation->id,
            'sender_id' => $user->id,
            'sender_role' => $user->role,
            'body' => $validated['body'],
        ]);

        $conversation->update(['last_message_at' => now()]);

        $recipientId = (int) $user->id === (int) $booking->customer_id
            ? $booking->driver_id
            : $booking->customer_id;

        if ($recipientId) {
            Notification::query()->create([
                'user_id' => $recipientId,
                'type' => 'chat_message',
                'title' => "Message on {$booking->tracking_number}",
                'body' => $validated['body'],
                'data' => ['booking_id' => $booking->id],
            ]);
        }

        broadcast(new ChatMessageSent($booking, $message));

        return response()->json([
            'message' => $message->load('sender:id,name,role'),
        ], 201);
    }

    public function publicIndex(string $shareToken): JsonResponse
    {
        $booking = Booking::query()->where('share_token', $shareToken)->firstOrFail();

        $conversation = Conversation::query()->firstOrCreate(
            ['booking_id' => $booking->id],
            ['customer_id' => $booking->customer_id, 'driver_id' => $booking->driver_id]
        );

        $messages = $conversation->messages()->with('sender:id,name,role')->get();

        return response()->json([
            'messages' => $messages,
        ]);
    }

    public function publicStore(Request $request, string $shareToken): JsonResponse
    {
        $booking = Booking::query()->where('share_token', $shareToken)->firstOrFail();

        $validated = $request->validate([
            'body' => ['required', 'string', 'max:1500'],
        ]);

        $conversation = Conversation::query()->firstOrCreate(
            ['booking_id' => $booking->id],
            ['customer_id' => $booking->customer_id, 'driver_id' => $booking->driver_id]
        );

        $message = Message::query()->create([
            'conversation_id' => $conversation->id,
            'sender_id' => $booking->customer_id,
            'sender_role' => 'customer',
            'body' => $validated['body'],
        ]);

        $conversation->update(['last_message_at' => now()]);

        if ($booking->driver_id) {
            Notification::query()->create([
                'user_id' => $booking->driver_id,
                'type' => 'chat_message',
                'title' => "Message on {$booking->tracking_number}",
                'body' => $validated['body'],
                'data' => ['booking_id' => $booking->id],
            ]);
        }

        broadcast(new ChatMessageSent($booking, $message));

        return response()->json([
            'message' => $message->load('sender:id,name,role'),
        ], 201);
    }
}
