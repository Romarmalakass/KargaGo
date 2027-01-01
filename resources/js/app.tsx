import React from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import '../css/app.css';
import AppRouter from './AppRouter';

if (Capacitor.isNativePlatform()) {
    StatusBar.setBackgroundColor({ color: '#FF6B00' }).catch(() => {});
    StatusBar.setStyle({ style: Style.Light }).catch(() => {});
    SplashScreen.hide().catch(() => {});
}

const rootElement = document.getElementById('root');
if (rootElement) {
    createRoot(rootElement).render(
        <React.StrictMode>
            <AppRouter />
        </React.StrictMode>
    );
}
