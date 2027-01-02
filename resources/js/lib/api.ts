import axios from 'axios';
import { Capacitor } from '@capacitor/core';

export function getApiOrigin(): string {
    if (typeof window !== 'undefined') {
        const override = localStorage.getItem('kargago_api_url');
        if (override && override.trim()) {
            return override.trim().replace(/\/+$/, '');
        }
    }
    const envUrl = import.meta.env.VITE_API_URL;
    if (envUrl && String(envUrl).trim()) {
        return String(envUrl).trim().replace(/\/+$/, '');
    }
    if (Capacitor.isNativePlatform()) {
        return 'https://kargago-api.onrender.com';
    }
    return '';
}

const api = axios.create({
    baseURL: `${getApiOrigin()}/api`,
    headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    },
});

api.interceptors.request.use((config) => {
    config.baseURL = `${getApiOrigin()}/api`;
    const token = localStorage.getItem('kargago_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            const currentToken = localStorage.getItem('kargago_token');
            if (currentToken) {
                localStorage.removeItem('kargago_token');
            }
        }
        return Promise.reject(error);
    }
);

export default api;
