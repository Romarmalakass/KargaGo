import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { AlertCircle, CheckCircle2, Download, Loader2, RefreshCw, Sparkles } from 'lucide-react';

declare const __KARGAGO_OTA_HASH__: string | undefined;
declare const __KARGAGO_OTA_VERSION__: string | undefined;

interface OtaManifest {
    version: string;
    hash: string;
    notes?: string;
    required?: boolean;
    minNativeVersionCode?: number;
    zipUrl: string;
    zipSizeBytes?: number;
}

interface KargaGoOtaPlugin {
    getStatus: () => Promise<{ nativeVersionCode?: number; nativeVersionName?: string; isOtaActive?: boolean }>;
    downloadAndApply: (opts: { zipUrl: string; hash: string; version?: string }) => Promise<{ ok: boolean }>;
    addListener: (
        event: 'otaProgress',
        cb: (ev: { status?: string; progress?: number }) => void
    ) => Promise<{ remove: () => Promise<void> }>;
}

const KargaGoOta = registerPlugin<KargaGoOtaPlugin>('KargaGoOta');
const OTA_MANIFEST_URL = 'https://karga-go.vercel.app/ota/version.json';

function getCurrentOtaHash(): string {
    return typeof __KARGAGO_OTA_HASH__ !== 'undefined' ? String(__KARGAGO_OTA_HASH__ || '') : '';
}

function getCurrentOtaVersion(): string {
    return typeof __KARGAGO_OTA_VERSION__ !== 'undefined' ? String(__KARGAGO_OTA_VERSION__ || '1.0.0') : '1.0.0';
}

function formatSize(bytes?: number): string {
    const n = Number(bytes || 0);
    if (!n || n <= 0) return '';
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const STATUS_LABELS: Record<string, string> = {
    downloading: 'Downloading update...',
    preparing: 'Preparing update files...',
    installing: 'Installing update...',
    reloading: 'Restarting KargaGo...',
};

export default function OtaUpdater() {
    const [pendingUpdate, setPendingUpdate] = useState<OtaManifest | null>(null);
    const [open, setOpen] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [stageText, setStageText] = useState('');
    const [errMsg, setErrMsg] = useState('');
    const dismissedHashRef = useRef('');
    const lastCheckAtRef = useRef(0);
    const checkingRef = useRef(false);

    const checkForUpdate = useCallback(
        async (force = false) => {
            if (!Capacitor.isNativePlatform() || checkingRef.current || downloading) return;
            const localHash = getCurrentOtaHash();
            if (!localHash) return;

            const now = Date.now();
            if (!force && now - lastCheckAtRef.current < 15000) return;
            lastCheckAtRef.current = now;
            checkingRef.current = true;

            try {
                const [res, nativeStatus] = await Promise.all([
                    fetch(`${OTA_MANIFEST_URL}?t=${now}`, { cache: 'no-store' }),
                    KargaGoOta.getStatus().catch(() => ({ nativeVersionCode: 1 })),
                ]);
                if (!res.ok) return;
                const remote: OtaManifest = await res.json();
                if (!remote?.hash || !remote?.zipUrl) return;

                const minNative = Number(remote.minNativeVersionCode || 1);
                const currNative = Number(nativeStatus?.nativeVersionCode || 1);
                if (currNative < minNative) return;

                if (remote.hash !== localHash) {
                    setPendingUpdate(remote);
                    setErrMsg('');
                    if (remote.required || dismissedHashRef.current !== remote.hash) {
                        setOpen(true);
                    }
                } else {
                    setPendingUpdate(null);
                    setOpen(false);
                }
            } catch {
                // Silent when offline or unreachable
            } finally {
                checkingRef.current = false;
            }
        },
        [downloading]
    );

    useEffect(() => {
        if (!Capacitor.isNativePlatform()) return undefined;
        const timer = setTimeout(() => {
            checkForUpdate(true);
        }, 150);

        const onVisible = () => {
            if (document.visibilityState === 'visible') {
                checkForUpdate(false);
            }
        };
        const onManualCheck = () => {
            dismissedHashRef.current = '';
            checkForUpdate(true);
        };
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('kargago:check-ota', onManualCheck);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('kargago:check-ota', onManualCheck);
        };
    }, [checkForUpdate]);

    const handleDownloadUpdate = async () => {
        if (!pendingUpdate || downloading) return;
        setDownloading(true);
        setErrMsg('');
        setProgress(2);
        setStageText(STATUS_LABELS.downloading);

        let listener: { remove: () => Promise<void> } | null = null;
        try {
            listener = await KargaGoOta.addListener('otaProgress', (ev) => {
                if (typeof ev?.progress === 'number') {
                    setProgress(ev.progress);
                }
                if (ev?.status && STATUS_LABELS[ev.status]) {
                    setStageText(STATUS_LABELS[ev.status]);
                }
            });

            await KargaGoOta.downloadAndApply({
                zipUrl: pendingUpdate.zipUrl,
                hash: pendingUpdate.hash,
                version: String(pendingUpdate.version || getCurrentOtaVersion()),
            });
            setProgress(100);
            setStageText(STATUS_LABELS.reloading);
            setPendingUpdate(null);
            setOpen(false);
        } catch (err: any) {
            setErrMsg(err?.message || 'Hindi ma-download ang update. Pakicheck ang internet connection.');
            setDownloading(false);
        } finally {
            if (listener?.remove) {
                listener.remove().catch(() => {});
            }
        }
    };

    const handleLater = () => {
        if (downloading || pendingUpdate?.required) return;
        dismissedHashRef.current = pendingUpdate?.hash || '';
        setOpen(false);
    };

    if (!open || !pendingUpdate) return null;

    const sizeLabel = formatSize(pendingUpdate.zipSizeBytes);

    return (
        <div
            className="fixed inset-0 z-[9997] flex items-center justify-center bg-[#292929]/55 p-5 backdrop-blur-xs"
            onClick={handleLater}
        >
            <div
                className="w-full max-w-sm overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="bg-gradient-to-br from-[#FF6B00] to-[#E85E00] px-5 py-5 text-white">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs">
                            <Sparkles className="h-5 w-5 text-white" strokeWidth={2} />
                        </div>
                        <div className="min-w-0">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-orange-100">
                                KargaGo App Update
                            </div>
                            <h3 className="text-lg font-extrabold leading-tight">Update Available</h3>
                        </div>
                    </div>
                </div>

                <div className="space-y-4 p-5">
                    <div className="flex items-center justify-between rounded-2xl bg-[#F7F7F7] px-3.5 py-2.5 text-xs">
                        <span className="font-semibold text-gray-600">
                            Version <span className="font-extrabold text-[#292929]">v{pendingUpdate.version}</span>
                        </span>
                        {sizeLabel ? (
                            <span className="rounded-full bg-[#FFF3EB] px-2.5 py-0.5 text-[11px] font-bold text-[#FF6B00]">
                                {sizeLabel}
                            </span>
                        ) : null}
                    </div>

                    <p className="text-xs leading-relaxed text-gray-600">
                        {pendingUpdate.notes || 'May bagong update ang KargaGo. I-download para makuha ang pinakabagong fixes at features.'}
                    </p>

                    {downloading && (
                        <div className="space-y-2 rounded-2xl border border-[#FFD5B8] bg-[#FFF3EB]/70 p-3.5">
                            <div className="flex items-center justify-between text-xs font-bold text-[#FF6B00]">
                                <span className="flex items-center gap-1.5">
                                    {progress >= 100 ? (
                                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                                    ) : (
                                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                                    )}
                                    {stageText || 'Downloading update...'}
                                </span>
                                <span>{progress}%</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[#FFD5B8]">
                                <div
                                    className="h-full rounded-full bg-[#FF6B00] transition-all duration-200"
                                    style={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
                                />
                            </div>
                        </div>
                    )}

                    {errMsg && (
                        <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{errMsg}</span>
                        </div>
                    )}

                    <div className={pendingUpdate.required || downloading ? 'pt-1' : 'grid grid-cols-2 gap-2.5 pt-1'}>
                        {!pendingUpdate.required && !downloading && (
                            <button
                                type="button"
                                onClick={handleLater}
                                className="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-600 hover:bg-gray-50"
                            >
                                Later
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={downloading}
                            onClick={handleDownloadUpdate}
                            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#FF6B00] px-4 text-xs font-extrabold text-white shadow-sm hover:bg-[#E85E00] disabled:opacity-70"
                        >
                            {downloading ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Installing...
                                </>
                            ) : errMsg ? (
                                <>
                                    <RefreshCw className="h-4 w-4" />
                                    Retry Update
                                </>
                            ) : (
                                <>
                                    <Download className="h-4 w-4" />
                                    Download Update
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
