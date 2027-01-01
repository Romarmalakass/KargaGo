<?php

namespace App\Policies;

use App\Models\DriverDocument;
use App\Models\User;

class DriverDocumentPolicy
{
    public function view(User $user, DriverDocument $document): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        return $user->driverProfile && (int) $document->driver_profile_id === (int) $user->driverProfile->id;
    }
}
