<?php

namespace App\Policies;

use App\Models\SavedAddress;
use App\Models\User;

class SavedAddressPolicy
{
    public function view(User $user, SavedAddress $address): bool
    {
        return (int) $address->user_id === (int) $user->id || $user->isAdmin();
    }

    public function update(User $user, SavedAddress $address): bool
    {
        return (int) $address->user_id === (int) $user->id;
    }

    public function delete(User $user, SavedAddress $address): bool
    {
        return (int) $address->user_id === (int) $user->id;
    }
}
