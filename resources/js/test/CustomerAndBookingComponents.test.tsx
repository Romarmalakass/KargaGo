import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AuthPage from '@/pages/auth/AuthPage';
import CustomerHomePage from '@/pages/customer/CustomerHomePage';
import AdminOverviewPage from '@/pages/admin/AdminOverviewPage';
import { useAuthStore } from '@/stores/authStore';

vi.mock('@/components/MapCanvas', () => ({
    default: () => <div data-testid="mock-map">MapCanvas</div>,
}));

vi.mock('@/lib/api', () => ({
    getApiOrigin: () => '',
    default: {
        get: vi.fn((url: string) => {
            if (url === '/vehicles') {
                return Promise.resolve({
                    data: {
                        vehicles: [
                            { id: 1, name: 'Motorcycle', slug: 'motorcycle', description: 'Fast courier', icon_key: 'bike', max_weight_kg: 20, length_cm: 45, width_cm: 40, height_cm: 40, base_fare: 55, per_km_rate: 12, minimum_fare: 55, per_stop_fee: 35, waiting_fee_per_min: 2.5, helper_fee: 0 },
                            { id: 2, name: 'Sedan', slug: 'sedan', description: 'Mid-sized', icon_key: 'car', max_weight_kg: 200, length_cm: 120, width_cm: 90, height_cm: 70, base_fare: 140, per_km_rate: 22, minimum_fare: 140, per_stop_fee: 55, waiting_fee_per_min: 4, helper_fee: 150 },
                        ],
                    },
                });
            }
            return Promise.resolve({ data: {} });
        }),
        post: vi.fn(() => Promise.resolve({ data: {} })),
    },
}));

describe('KargaGo Frontend Applications', () => {
    beforeEach(() => {
        useAuthStore.setState({ user: null, token: null });
    });

    it('renders CustomerHomePage with Lalamove-inspired header, location card, and vehicles', async () => {
        render(
            <MemoryRouter>
                <CustomerHomePage />
            </MemoryRouter>
        );

        expect(screen.getByText('KARGAGO')).toBeInTheDocument();
        expect(screen.getByText('Available vehicles')).toBeInTheDocument();
        expect(screen.getByText('Where to?')).toBeInTheDocument();
        expect(await screen.findByText('Motorcycle')).toBeInTheDocument();
        expect(screen.getByText('200 kg Sedan')).toBeInTheDocument();
    });

    it('switches AuthPage between Sign In and Create Account', () => {
        render(
            <MemoryRouter>
                <AuthPage />
            </MemoryRouter>
        );

        fireEvent.click(screen.getByText('Create Account'));
        expect(screen.getByPlaceholderText('Juan Dela Cruz')).toBeInTheDocument();
        expect(screen.getByPlaceholderText('juan_delacruz')).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: 'Create Account' })).toHaveLength(2);
    });

    it('gates AdminOverviewPage when user is not an admin', () => {
        render(
            <MemoryRouter>
                <AdminOverviewPage />
            </MemoryRouter>
        );

        expect(screen.getByText('KargaGo Operations Admin')).toBeInTheDocument();
        expect(screen.getByText('Admin Sign In')).toBeInTheDocument();
    });
});
