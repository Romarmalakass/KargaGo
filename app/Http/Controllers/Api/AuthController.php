<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CustomerProfile;
use App\Models\DriverDocument;
use App\Models\DriverProfile;
use App\Models\DriverWallet;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\AuditLogService;
use App\Services\MediaStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'username' => ['nullable', 'required_without:email', 'string', 'min:3', 'max:64', 'regex:/^[a-zA-Z0-9._-]+$/', 'unique:users,username'],
            'email' => ['nullable', 'required_without:username', 'email', 'max:255', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:24', 'unique:users,phone'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'company_name' => ['nullable', 'string', 'max:120'],
        ]);

        $user = DB::transaction(function () use ($validated) {
            $user = User::query()->create([
                'name' => $validated['name'],
                'username' => ! empty($validated['username']) ? strtolower($validated['username']) : null,
                'email' => ! empty($validated['email']) ? strtolower($validated['email']) : null,
                'phone' => $validated['phone'] ?? null,
                'role' => 'customer',
                'status' => 'active',
                'password' => $validated['password'],
                'phone_verified_at' => now(),
                'email_verified_at' => now(),
                'last_login_at' => now(),
            ]);

            CustomerProfile::query()->create([
                'user_id' => $user->id,
                'default_contact_name' => $validated['name'],
                'default_contact_phone' => $validated['phone'] ?? null,
                'company_name' => $validated['company_name'] ?? null,
                'preferred_payment_method' => 'cash',
            ]);

            return $user;
        });

        AuditLogService::record('auth.customer_registered', $user, $user);

        $token = $user->createToken('customer-spa')->plainTextToken;

        return response()->json([
            'message' => 'Customer registered successfully.',
            'user' => $this->serializeUser($user),
            'token' => $token,
        ], 201);
    }

    public function registerDriver(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'username' => ['nullable', 'required_without:email', 'string', 'min:3', 'max:64', 'regex:/^[a-zA-Z0-9._-]+$/', 'unique:users,username'],
            'email' => ['nullable', 'required_without:username', 'email', 'max:255', 'unique:users,email'],
            'phone' => ['required', 'string', 'max:24', 'unique:users,phone'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'license_number' => ['nullable', 'string', 'max:64'],
            'license_expiry' => ['nullable', 'date'],
            'vehicle_category_id' => ['required', 'exists:vehicle_categories,id'],
            'make' => ['nullable', 'string', 'max:64'],
            'model' => ['nullable', 'string', 'max:64'],
            'year' => ['nullable', 'integer', 'min:1995', 'max:2030'],
            'color' => ['nullable', 'string', 'max:32'],
            'plate_number' => ['required', 'string', 'max:32', 'unique:vehicles,plate_number'],
            'registration_number' => ['nullable', 'string', 'max:64'],
            'avatar' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'valid_id' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
            'drivers_license' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
            'vehicle_registration' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
            'vehicle_photo' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'vehicle_photo_front' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'vehicle_photo_side' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $hasLegacyDocs = $request->hasFile('valid_id')
            || $request->hasFile('drivers_license')
            || $request->hasFile('vehicle_registration');

        $user = DB::transaction(function () use ($request, $validated, $hasLegacyDocs) {
            $avatarPath = $request->hasFile('avatar')
                ? MediaStorageService::storePublic($request->file('avatar'), 'avatars')
                : null;

            $user = User::query()->create([
                'name' => $validated['name'],
                'username' => ! empty($validated['username']) ? strtolower($validated['username']) : null,
                'email' => ! empty($validated['email']) ? strtolower($validated['email']) : null,
                'phone' => $validated['phone'],
                'role' => 'driver',
                'status' => 'active',
                'avatar_path' => $avatarPath,
                'password' => $validated['password'],
                'phone_verified_at' => now(),
                'email_verified_at' => now(),
                'last_login_at' => now(),
            ]);

            $profile = DriverProfile::query()->create([
                'user_id' => $user->id,
                'verification_status' => $hasLegacyDocs ? 'pending' : 'approved',
                'is_online' => ! $hasLegacyDocs,
                'is_available' => ! $hasLegacyDocs,
                'current_lat' => ! $hasLegacyDocs ? 14.5566 : null,
                'current_lng' => ! $hasLegacyDocs ? 121.0235 : null,
                'last_online_at' => ! $hasLegacyDocs ? now() : null,
                'license_number' => $validated['license_number'] ?? null,
                'license_expiry' => $validated['license_expiry'] ?? null,
                'approved_at' => $hasLegacyDocs ? null : now(),
            ]);

            $vehicleFile = $request->file('vehicle_photo') ?? $request->file('vehicle_photo_front');
            $vehiclePhotoPath = $vehicleFile
                ? MediaStorageService::storePublic($vehicleFile, "vehicles/{$profile->id}")
                : null;

            Vehicle::query()->create([
                'driver_profile_id' => $profile->id,
                'vehicle_category_id' => $validated['vehicle_category_id'],
                'make' => trim((string) ($validated['make'] ?? 'Motorcycle')) ?: 'Motorcycle',
                'model' => trim((string) ($validated['model'] ?? 'Standard')) ?: 'Standard',
                'year' => $validated['year'] ?? null,
                'color' => $validated['color'] ?? null,
                'plate_number' => strtoupper($validated['plate_number']),
                'registration_number' => $validated['registration_number'] ?? null,
                'photo_path' => $vehiclePhotoPath,
                'is_primary' => true,
                'status' => $hasLegacyDocs ? 'pending' : 'active',
            ]);

            DriverWallet::query()->create(['driver_profile_id' => $profile->id]);

            $docFields = [
                'valid_id',
                'drivers_license',
                'vehicle_registration',
                'vehicle_photo_front',
                'vehicle_photo_side',
            ];

            foreach ($docFields as $field) {
                if ($request->hasFile($field)) {
                    $file = $request->file($field);
                    $storedPath = $file->store("driver-documents/{$profile->id}", 'local');
                    DriverDocument::query()->create([
                        'driver_profile_id' => $profile->id,
                        'document_type' => $field,
                        'file_path' => $storedPath,
                        'original_name' => $file->getClientOriginalName(),
                        'mime_type' => $file->getClientMimeType(),
                        'disk' => 'local',
                        'status' => 'pending',
                    ]);
                }
            }

            return $user;
        });

        AuditLogService::record('auth.driver_registered', $user, $user);
        $token = $user->createToken('driver-spa')->plainTextToken;

        return response()->json([
            'message' => 'Driver application submitted and awaiting admin verification.',
            'user' => $this->serializeUser($user),
            'token' => $token,
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'identifier' => ['nullable', 'required_without:username', 'string'],
            'username' => ['nullable', 'required_without:identifier', 'string'],
            'password' => ['required', 'string'],
            'role' => ['nullable', Rule::in(['customer', 'driver', 'admin'])],
        ]);

        $loginKey = trim((string) ($validated['identifier'] ?? $validated['username'] ?? ''));
        $normalized = strtolower($loginKey);

        $user = User::query()
            ->where('username', $normalized)
            ->orWhere('email', $normalized)
            ->orWhere('phone', $loginKey)
            ->first();

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            return response()->json(['message' => 'Invalid credentials.'], 422);
        }

        if ($user->status === 'suspended') {
            return response()->json(['message' => 'Account suspended. Contact KargaGo support.'], 403);
        }

        if (! empty($validated['role']) && $user->role !== $validated['role']) {
            return response()->json(['message' => "This account is not registered as a {$validated['role']}."], 403);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken("{$user->role}-spa")->plainTextToken;

        AuditLogService::record('auth.login', $user, $user);

        return response()->json([
            'message' => 'Signed in successfully.',
            'user' => $this->serializeUser($user),
            'token' => $token,
        ]);
    }

    public function sendOtp(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'identifier' => ['required', 'string'],
        ]);

        $user = User::query()
            ->where('email', $validated['identifier'])
            ->orWhere('phone', $validated['identifier'])
            ->first();

        if (! $user) {
            return response()->json(['message' => 'If an account matches, an OTP has been sent.']);
        }

        $otp = $this->generateOtpCode();
        $user->forceFill([
            'otp_code' => Hash::make($otp),
            'otp_expires_at' => now()->addMinutes(10),
        ])->save();

        Log::info('KargaGo OTP dispatched', ['user_id' => $user->id, 'phone' => $user->phone]);

        return response()->json([
            'message' => 'Verification OTP sent.',
            'otp_preview' => app()->environment(['local', 'testing']) ? $otp : null,
        ]);
    }

    public function verifyOtp(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'identifier' => ['required', 'string'],
            'otp' => ['required', 'string', 'size:6'],
        ]);

        $user = User::query()
            ->where('email', $validated['identifier'])
            ->orWhere('phone', $validated['identifier'])
            ->first();

        if (! $user || ! $user->otp_code || ! $user->otp_expires_at || $user->otp_expires_at->isPast()) {
            return response()->json(['message' => 'OTP expired or invalid.'], 422);
        }

        if (! Hash::check($validated['otp'], $user->otp_code)) {
            return response()->json(['message' => 'Invalid OTP code.'], 422);
        }

        $user->forceFill([
            'phone_verified_at' => $user->phone_verified_at ?? now(),
            'email_verified_at' => $user->email_verified_at ?? now(),
            'otp_code' => null,
            'otp_expires_at' => null,
        ])->save();

        return response()->json([
            'message' => 'Account verified successfully.',
            'user' => $this->serializeUser($user),
        ]);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'identifier' => ['required', 'string'],
        ]);

        $user = User::query()
            ->where('email', $validated['identifier'])
            ->orWhere('phone', $validated['identifier'])
            ->first();

        if (! $user) {
            return response()->json(['message' => 'If an account exists, a reset OTP was sent.']);
        }

        $otp = $this->generateOtpCode();
        $user->forceFill([
            'otp_code' => Hash::make($otp),
            'otp_expires_at' => now()->addMinutes(15),
        ])->save();

        return response()->json([
            'message' => 'Password reset OTP generated.',
            'otp_preview' => app()->environment(['local', 'testing']) ? $otp : null,
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'identifier' => ['required', 'string'],
            'otp' => ['required', 'string', 'size:6'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user = User::query()
            ->where('email', $validated['identifier'])
            ->orWhere('phone', $validated['identifier'])
            ->first();

        if (! $user || ! $user->otp_code || ! $user->otp_expires_at || $user->otp_expires_at->isPast()) {
            return response()->json(['message' => 'Reset OTP expired or invalid.'], 422);
        }

        if (! Hash::check($validated['otp'], $user->otp_code)) {
            return response()->json(['message' => 'Invalid OTP code.'], 422);
        }

        $user->forceFill([
            'password' => $validated['password'],
            'otp_code' => null,
            'otp_expires_at' => null,
        ])->save();

        $user->tokens()->delete();

        return response()->json(['message' => 'Password updated successfully. Please sign in again.']);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'user' => $this->serializeUser($request->user()),
        ]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'phone' => ['sometimes', 'string', 'max:24', Rule::unique('users', 'phone')->ignore($user->id)],
            'company_name' => ['nullable', 'string', 'max:120'],
            'preferred_payment_method' => ['nullable', Rule::in(['cash', 'wallet', 'gcash', 'card'])],
            'default_contact_name' => ['nullable', 'string', 'max:120'],
            'default_contact_phone' => ['nullable', 'string', 'max:24'],
            'avatar' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        if ($request->hasFile('avatar')) {
            MediaStorageService::deletePublic($user->avatar_path);
            $user->avatar_path = MediaStorageService::storePublic($request->file('avatar'), 'avatars');
        }

        $user->fill(array_intersect_key($validated, array_flip(['name', 'phone'])));
        $user->save();

        if ($user->isCustomer()) {
            $user->customerProfile()->updateOrCreate(
                ['user_id' => $user->id],
                [
                    'company_name' => $validated['company_name'] ?? $user->customerProfile?->company_name,
                    'preferred_payment_method' => $validated['preferred_payment_method'] ?? $user->customerProfile?->preferred_payment_method ?? 'cash',
                    'default_contact_name' => $validated['default_contact_name'] ?? $user->name,
                    'default_contact_phone' => $validated['default_contact_phone'] ?? $user->phone,
                ]
            );
        }

        return response()->json([
            'message' => 'Profile updated.',
            'user' => $this->serializeUser($user->fresh()),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();

        return response()->json(['message' => 'Logged out successfully.']);
    }

    private function generateOtpCode(): string
    {
        return str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);
    }

    private function serializeUser(User $user): array
    {
        $user->loadMissing([
            'customerProfile',
            'driverProfile.primaryVehicle.category',
            'driverProfile.wallet',
            'driverProfile.documents',
        ]);

        return [
            'id' => $user->id,
            'name' => $user->name,
            'username' => $user->username,
            'email' => $user->email,
            'phone' => $user->phone,
            'role' => $user->role,
            'status' => $user->status,
            'avatar_url' => MediaStorageService::url($user->avatar_path),
            'phone_verified_at' => $user->phone_verified_at,
            'email_verified_at' => $user->email_verified_at,
            'customer_profile' => $user->customerProfile,
            'driver_profile' => $user->driverProfile,
        ];
    }
}
