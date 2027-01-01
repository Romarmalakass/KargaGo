import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { getApiOrigin } from '@/lib/api';

declare global {
    interface Window {
        Pusher: typeof Pusher;
        Echo?: Echo<'reverb'>;
    }
}

window.Pusher = Pusher;

let echoInstance: Echo<'reverb'> | null = null;

export function getEcho(): Echo<'reverb'> | null {
    if (echoInstance) {
        return echoInstance;
    }

    const key = import.meta.env.VITE_REVERB_APP_KEY;
    if (!key) {
        return null;
    }

    const token = localStorage.getItem('kargago_token');
    const origin = getApiOrigin();

    echoInstance = new Echo({
        broadcaster: 'reverb',
        key,
        wsHost: import.meta.env.VITE_REVERB_HOST || window.location.hostname,
        wsPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
        wssPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
        forceTLS: (import.meta.env.VITE_REVERB_SCHEME || 'http') === 'https',
        enabledTransports: ['ws', 'wss'],
        authEndpoint: `${origin}/api/broadcasting/auth`,
        auth: {
            headers: token
                ? {
                      Authorization: `Bearer ${token}`,
                      Accept: 'application/json',
                  }
                : { Accept: 'application/json' },
        },
    });

    window.Echo = echoInstance;
    return echoInstance;
}

export function resetEcho(): void {
    if (echoInstance) {
        echoInstance.disconnect();
        echoInstance = null;
        window.Echo = undefined;
    }
}
