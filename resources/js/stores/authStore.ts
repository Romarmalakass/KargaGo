import { create } from 'zustand';

export type UserRole = 'customer' | 'driver' | 'admin';

export interface AuthUser {
    id: number;
    name: string;
    username?: string | null;
    email?: string | null;
    phone?: string | null;
    role: UserRole;
    avatar_url?: string | null;
    phone_verified_at?: string | null;
    email_verified_at?: string | null;
}

interface AuthState {
    user: AuthUser | null;
    token: string | null;
    isLoading: boolean;
    setAuth: (user: AuthUser, token: string) => void;
    setUser: (user: AuthUser | null) => void;
    logout: () => void;
}

function readStoredUser(): AuthUser | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem('kargago_user');
        return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
        return null;
    }
}

export const useAuthStore = create<AuthState>((set) => ({
    user: readStoredUser(),
    token: typeof window !== 'undefined' ? localStorage.getItem('kargago_token') : null,
    isLoading: false,
    setAuth: (user, token) => {
        localStorage.setItem('kargago_token', token);
        localStorage.setItem('kargago_user', JSON.stringify(user));
        set({ user, token });
    },
    setUser: (user) => {
        if (user) {
            localStorage.setItem('kargago_user', JSON.stringify(user));
        } else {
            localStorage.removeItem('kargago_user');
        }
        set({ user });
    },
    logout: () => {
        localStorage.removeItem('kargago_token');
        localStorage.removeItem('kargago_user');
        set({ user: null, token: null });
    },
}));
