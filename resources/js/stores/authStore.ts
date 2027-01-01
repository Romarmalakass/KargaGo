import { create } from 'zustand';

export type UserRole = 'customer' | 'driver' | 'admin';

export interface AuthUser {
    id: number;
    name: string;
    email: string;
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

export const useAuthStore = create<AuthState>((set) => ({
    user: null,
    token: typeof window !== 'undefined' ? localStorage.getItem('kargago_token') : null,
    isLoading: false,
    setAuth: (user, token) => {
        localStorage.setItem('kargago_token', token);
        set({ user, token });
    },
    setUser: (user) => set({ user }),
    logout: () => {
        localStorage.removeItem('kargago_token');
        set({ user: null, token: null });
    },
}));
