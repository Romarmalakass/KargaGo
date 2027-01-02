import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import api from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import AuthPage from '@/pages/auth/AuthPage';
import CustomerHomePage from '@/pages/customer/CustomerHomePage';
import BookingWizardPage from '@/pages/customer/BookingWizardPage';
import LiveTrackingPage from '@/pages/customer/LiveTrackingPage';
import CustomerHistoryPage from '@/pages/customer/CustomerHistoryPage';
import CustomerAccountPage from '@/pages/customer/CustomerAccountPage';
import PublicTrackPage from '@/pages/PublicTrackPage';
import DriverRegisterPage from '@/pages/driver/DriverRegisterPage';
import DriverDashboardPage from '@/pages/driver/DriverDashboardPage';
import DriverMarketplacePage from '@/pages/driver/DriverMarketplacePage';
import DriverActiveDeliveryPage from '@/pages/driver/DriverActiveDeliveryPage';
import DriverEarningsPage from '@/pages/driver/DriverEarningsPage';
import DriverProfilePage from '@/pages/driver/DriverProfilePage';
import AdminOverviewPage from '@/pages/admin/AdminOverviewPage';
import AdminDriversPage from '@/pages/admin/AdminDriversPage';
import AdminBookingsPage from '@/pages/admin/AdminBookingsPage';
import AdminCustomersPage from '@/pages/admin/AdminCustomersPage';
import AdminPricingPage from '@/pages/admin/AdminPricingPage';
import AdminFinancePage from '@/pages/admin/AdminFinancePage';
import AdminAnalyticsPage from '@/pages/admin/AdminAnalyticsPage';
import OtaUpdater from '@/components/OtaUpdater';

export default function AppRouter() {
    const { token, setUser, logout } = useAuthStore();

    useEffect(() => {
        if (!token) return;
        const refreshMe = () => {
            api.get('/auth/me')
                .then((res) => {
                    if (res.data?.user) {
                        setUser(res.data.user);
                    }
                })
                .catch((err) => {
                    // Only clear session if the server explicitly rejects the token with 401;
                    // never log out on temporary network issues, offline states, or server wakes.
                    if (err?.response?.status === 401) {
                        logout();
                    }
                });
        };
        refreshMe();

        const onVisible = () => {
            if (document.visibilityState === 'visible') {
                refreshMe();
            }
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [token]);

    return (
        <BrowserRouter>
            <OtaUpdater />
            <Routes>
                <Route path="/" element={<CustomerHomePage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/book" element={<BookingWizardPage />} />
                <Route path="/track-order/:id" element={<LiveTrackingPage />} />
                <Route path="/track/:shareToken" element={<PublicTrackPage />} />
                <Route path="/share" element={<PublicTrackPage />} />
                <Route path="/history" element={<CustomerHistoryPage />} />
                <Route path="/account" element={<CustomerAccountPage />} />

                <Route path="/driver" element={<DriverDashboardPage />} />
                <Route path="/driver/register" element={<DriverRegisterPage />} />
                <Route path="/driver/marketplace" element={<DriverMarketplacePage />} />
                <Route path="/driver/active" element={<DriverActiveDeliveryPage />} />
                <Route path="/driver/active/:id" element={<DriverActiveDeliveryPage />} />
                <Route path="/driver/earnings" element={<DriverEarningsPage />} />
                <Route path="/driver/profile" element={<DriverProfilePage />} />

                <Route path="/admin" element={<AdminOverviewPage />} />
                <Route path="/admin/drivers" element={<AdminDriversPage />} />
                <Route path="/admin/bookings" element={<AdminBookingsPage />} />
                <Route path="/admin/customers" element={<AdminCustomersPage />} />
                <Route path="/admin/pricing" element={<AdminPricingPage />} />
                <Route path="/admin/finance" element={<AdminFinancePage />} />
                <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />

                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
}
