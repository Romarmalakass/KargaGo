import React, { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';

export interface MapMarkerPoint {
    id?: string | number;
    lat: number;
    lng: number;
    label: string;
    type: 'pickup' | 'stop' | 'dropoff' | 'driver' | 'online_driver';
    draggable?: boolean;
    onDragEnd?: (lat: number, lng: number) => void;
    etaText?: string;
    bearing?: number;
}

interface MapCanvasProps {
    center?: [number, number];
    zoom?: number;
    markers: MapMarkerPoint[];
    routeCoordinates?: [number, number][];
    heightClass?: string;
    fitBounds?: boolean;
    showRadar?: boolean;
    showControls?: boolean;
    onMapClick?: (lat: number, lng: number) => void;
}

const MAPLIBRE_STYLE: maplibregl.StyleSpecification = {
    version: 8,
    sources: {
        'esri-light-base': {
            type: 'raster',
            tiles: [
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 16,
            attribution: 'Tiles &copy; Esri',
        },
        'esri-light-ref': {
            type: 'raster',
            tiles: [
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 16,
        },
        'kargago-route': {
            type: 'geojson',
            data: {
                type: 'FeatureCollection',
                features: [],
            },
        },
    },
    layers: [
        {
            id: 'esri-light-base-layer',
            type: 'raster',
            source: 'esri-light-base',
            minzoom: 0,
            maxzoom: 20,
            paint: {
                'raster-brightness-min': 0.04,
                'raster-contrast': -0.05,
                'raster-saturation': 0.25,
                'raster-hue-rotate': 195,
            },
        },
        {
            id: 'esri-light-ref-layer',
            type: 'raster',
            source: 'esri-light-ref',
            minzoom: 0,
            maxzoom: 20,
        },
        {
            id: 'kargago-route-line',
            type: 'line',
            source: 'kargago-route',
            layout: {
                'line-join': 'round',
                'line-cap': 'round',
            },
            paint: {
                'line-color': '#FF6B00',
                'line-width': 5.5,
                'line-opacity': 0.96,
            },
        },
    ],
};

function createPinElement(m: MapMarkerPoint, showRadar: boolean): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.style.position = 'relative';
    wrapper.style.display = 'flex';
    wrapper.style.alignItems = 'center';
    wrapper.style.justifyContent = 'center';

    if (m.etaText) {
        const eta = document.createElement('div');
        eta.style.position = 'absolute';
        eta.style.right = '22px';
        eta.style.top = '18px';
        eta.style.zIndex = '3';
        eta.style.background = '#FFFFFF';
        eta.style.color = '#292929';
        eta.style.padding = '5px 10px';
        eta.style.borderRadius = '10px';
        eta.style.boxShadow = '0 4px 14px rgba(0,0,0,0.16)';
        eta.style.whiteSpace = 'nowrap';
        eta.style.display = 'flex';
        eta.style.alignItems = 'center';
        eta.style.gap = '4px';
        eta.style.pointerEvents = 'none';

        const match = m.etaText.match(/^(\d+)\s+(.+)$/);
        if (match) {
            const num = document.createElement('span');
            num.style.fontSize = '15px';
            num.style.fontWeight = '800';
            num.style.lineHeight = '1';
            num.innerText = match[1];

            const unit = document.createElement('span');
            unit.style.fontSize = '10px';
            unit.style.fontWeight = '600';
            unit.style.lineHeight = '1.1';
            unit.style.color = '#6B7280';
            unit.style.maxWidth = '34px';
            unit.style.whiteSpace = 'normal';
            unit.innerText = match[2];

            eta.appendChild(num);
            eta.appendChild(unit);
        } else {
            eta.style.fontSize = '12px';
            eta.style.fontWeight = '700';
            eta.innerText = m.etaText;
        }
        wrapper.appendChild(eta);
    }

    if (showRadar && m.type === 'pickup') {
        const outerRing = document.createElement('div');
        outerRing.style.position = 'absolute';
        outerRing.style.width = '128px';
        outerRing.style.height = '128px';
        outerRing.style.borderRadius = '9999px';
        outerRing.style.background = 'rgba(255, 107, 0, 0.14)';
        outerRing.style.top = '50%';
        outerRing.style.left = '50%';
        outerRing.style.marginTop = '-64px';
        outerRing.style.marginLeft = '-64px';
        outerRing.style.pointerEvents = 'none';
        wrapper.appendChild(outerRing);

        const innerRing = document.createElement('div');
        innerRing.className = 'kargago-radar-ring';
        innerRing.style.position = 'absolute';
        innerRing.style.width = '64px';
        innerRing.style.height = '64px';
        innerRing.style.borderRadius = '9999px';
        innerRing.style.background = 'rgba(255, 107, 0, 0.24)';
        innerRing.style.top = '50%';
        innerRing.style.left = '50%';
        innerRing.style.marginTop = '-32px';
        innerRing.style.marginLeft = '-32px';
        innerRing.style.pointerEvents = 'none';
        wrapper.appendChild(innerRing);
    }

    const pin = document.createElement('div');
    if (m.type === 'pickup') {
        if (showRadar) {
            pin.style.width = '14px';
            pin.style.height = '14px';
            pin.style.borderRadius = '9999px';
            pin.style.background = '#FF6B00';
            pin.style.position = 'relative';
            pin.style.zIndex = '2';
        } else {
            pin.style.width = '28px';
            pin.style.height = '28px';
            pin.style.borderRadius = '9999px';
            pin.style.background = '#FFFFFF';
            pin.style.border = '2px solid #FFFFFF';
            pin.style.boxShadow = '0 4px 12px rgba(255,107,0,0.42)';
            pin.style.display = 'flex';
            pin.style.alignItems = 'center';
            pin.style.justifyContent = 'center';
            pin.innerHTML = `<div style="width:22px;height:22px;border-radius:9999px;background:#FF6B00;display:flex;align-items:center;justify-content:center;"><div style="width:12px;height:12px;border-radius:9999px;background:#FFFFFF;display:flex;align-items:center;justify-content:center;"><div style="width:6px;height:6px;border-radius:9999px;background:#FF6B00;"></div></div></div>`;
        }
    } else if (m.type === 'dropoff') {
        pin.style.width = '30px';
        pin.style.height = '30px';
        pin.style.borderRadius = '9999px';
        pin.style.background = '#292929';
        pin.style.border = '3px solid #FFFFFF';
        pin.style.color = '#FFFFFF';
        pin.style.fontWeight = '800';
        pin.style.fontSize = '11px';
        pin.style.display = 'flex';
        pin.style.alignItems = 'center';
        pin.style.justifyContent = 'center';
        pin.style.boxShadow = '0 4px 12px rgba(0,0,0,0.28)';
        pin.innerText = 'D';
    } else if (m.type === 'stop') {
        pin.style.width = '26px';
        pin.style.height = '26px';
        pin.style.borderRadius = '9999px';
        pin.style.background = '#F59E0B';
        pin.style.border = '2.5px solid #FFFFFF';
        pin.style.color = '#FFFFFF';
        pin.style.fontWeight = '800';
        pin.style.fontSize = '11px';
        pin.style.display = 'flex';
        pin.style.alignItems = 'center';
        pin.style.justifyContent = 'center';
        pin.innerText = m.label || 'S';
    } else if (m.type === 'driver') {
        pin.style.width = '38px';
        pin.style.height = '54px';
        pin.style.display = 'flex';
        pin.style.alignItems = 'center';
        pin.style.justifyContent = 'center';
        pin.style.filter = 'drop-shadow(0 3px 6px rgba(0,0,0,0.32))';
        if (typeof m.bearing === 'number') {
            pin.style.transform = `rotate(${m.bearing}deg)`;
        }
        pin.innerHTML = `<svg width="36" height="52" viewBox="0 0 64 96" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="26.5" y="4" width="11" height="20" rx="5.5" fill="#2F3437"/>
            <rect x="26" y="72" width="12" height="19" rx="6" fill="#2F3437"/>
            <rect x="20" y="64" width="4" height="12" rx="2" fill="#23272A"/>
            <rect x="40" y="64" width="4" height="12" rx="2" fill="#23272A"/>
            <path d="M12 31 L22 29 L22 33 L13 35 Z" fill="#2F3437"/>
            <path d="M52 31 L42 29 L42 33 L51 35 Z" fill="#2F3437"/>
            <path d="M15 37 L23 34 L23.5 36.5 L16 39.5 Z" fill="#23272A"/>
            <path d="M49 37 L41 34 L40.5 36.5 L48 39.5 Z" fill="#23272A"/>
            <path d="M25 18 Q32 10 39 18 L41 29 L23 29 Z" fill="#FF6B00"/>
            <rect x="26.5" y="21" width="11" height="5" rx="2.5" fill="#FFD21E"/>
            <path d="M18 30 Q32 23 46 30 L43 40 L21 40 Z" fill="#FF7A14"/>
            <path d="M24 31 L40 31 L38 37 L26 37 Z" fill="#3A3F42"/>
            <path d="M20 38 L44 38 C47 50 47.5 64 42 75 Q32 80 22 75 C16.5 64 17 50 20 38 Z" fill="#FF6B00"/>
            <rect x="23" y="42" width="18" height="27" rx="6" fill="#2C3135"/>
            <rect x="25" y="44" width="14" height="22" rx="5" fill="#383D42"/>
            <path d="M25 71 Q32 72.5 39 71 L38 76 Q32 78 26 76 Z" fill="#D91E18"/>
        </svg>`;
    } else {
        pin.style.width = '18px';
        pin.style.height = '18px';
        pin.style.borderRadius = '9999px';
        pin.style.background = '#FF6B00';
        pin.style.border = '2px solid #FFFFFF';
    }

    wrapper.appendChild(pin);
    return wrapper;
}

export default function MapCanvas({
    center = [14.5566, 121.0235],
    zoom = 14,
    markers,
    routeCoordinates,
    heightClass = 'h-full w-full',
    fitBounds = true,
    showRadar = false,
    showControls = true,
    onMapClick,
}: MapCanvasProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<maplibregl.Map | null>(null);
    const activeMarkersRef = useRef<maplibregl.Marker[]>([]);
    const latestLineCoordsRef = useRef<number[][]>([]);
    const syncRouteFnRef = useRef<() => boolean>(() => false);

    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;

        const map = new maplibregl.Map({
            container: containerRef.current,
            style: MAPLIBRE_STYLE,
            center: [center[1], center[0]],
            zoom,
            attributionControl: false,
        });

        if (showControls) {
            map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        }

        const syncLatestRoute = (): boolean => {
            const coords = latestLineCoordsRef.current;
            const src = map.getSource('kargago-route') as maplibregl.GeoJSONSource | undefined;
            if (!src) return false;

            src.setData({
                type: 'FeatureCollection',
                features:
                    coords.length >= 2
                        ? [
                              {
                                  type: 'Feature',
                                  properties: {},
                                  geometry: {
                                      type: 'LineString',
                                      coordinates: coords,
                                  },
                              },
                          ]
                        : [],
            });
            return true;
        };

        syncRouteFnRef.current = syncLatestRoute;

        map.on('style.load', syncLatestRoute);
        map.on('styledata', syncLatestRoute);
        map.on('load', () => {
            map.resize();
            syncLatestRoute();
        });

        const delayedResize = setTimeout(() => {
            map.resize();
            syncLatestRoute();
        }, 180);

        if (onMapClick) {
            map.on('click', (e: maplibregl.MapMouseEvent) => {
                onMapClick(Number(e.lngLat.lat.toFixed(6)), Number(e.lngLat.lng.toFixed(6)));
            });
        }

        const ro = new ResizeObserver(() => {
            map.resize();
        });
        ro.observe(containerRef.current);

        mapRef.current = map;

        return () => {
            clearTimeout(delayedResize);
            ro.disconnect();
            activeMarkersRef.current.forEach((mk) => mk.remove());
            activeMarkersRef.current = [];
            syncRouteFnRef.current = () => false;
            map.remove();
            mapRef.current = null;
        };
    }, []);

    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        activeMarkersRef.current.forEach((mk) => mk.remove());
        activeMarkersRef.current = [];

        const bounds = new maplibregl.LngLatBounds();
        let validCount = 0;

        markers.forEach((m) => {
            if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) return;

            const el = createPinElement(m, showRadar);
            const marker = new maplibregl.Marker({
                element: el,
                draggable: Boolean(m.draggable),
                anchor: 'center',
            })
                .setLngLat([m.lng, m.lat])
                .setPopup(new maplibregl.Popup({ offset: 18 }).setText(m.label))
                .addTo(map);

            if (m.draggable && m.onDragEnd) {
                marker.on('dragend', () => {
                    const lngLat = marker.getLngLat();
                    m.onDragEnd?.(Number(lngLat.lat.toFixed(6)), Number(lngLat.lng.toFixed(6)));
                });
            }

            activeMarkersRef.current.push(marker);
            bounds.extend([m.lng, m.lat]);
            validCount++;
        });

        const lineCoords =
            routeCoordinates && routeCoordinates.length >= 2
                ? routeCoordinates.map(([lat, lng]) => [lng, lat])
                : markers
                      .filter((m) => m.type === 'pickup' || m.type === 'stop' || m.type === 'dropoff' || m.type === 'driver')
                      .map((m) => [m.lng, m.lat]);

        lineCoords.forEach(([lng, lat]) => {
            if (Number.isFinite(lng) && Number.isFinite(lat)) {
                bounds.extend([lng, lat]);
            }
        });

        latestLineCoordsRef.current = lineCoords;
        const synced = syncRouteFnRef.current();
        let retryFast: ReturnType<typeof setTimeout> | null = null;
        let retrySlow: ReturnType<typeof setTimeout> | null = null;
        if (!synced) {
            retryFast = setTimeout(() => syncRouteFnRef.current(), 120);
            retrySlow = setTimeout(() => syncRouteFnRef.current(), 450);
        }

        if (fitBounds && (validCount >= 2 || lineCoords.length >= 2) && !bounds.isEmpty()) {
            map.fitBounds(bounds, {
                padding: { top: 108, bottom: 56, left: 52, right: 52 },
                maxZoom: 15,
                duration: 350,
            });
        } else if (validCount === 1) {
            const only = markers[0];
            map.setCenter([only.lng, only.lat]);
            map.setZoom(zoom);
        }

        return () => {
            if (retryFast) clearTimeout(retryFast);
            if (retrySlow) clearTimeout(retrySlow);
        };
    }, [markers, routeCoordinates, fitBounds, showRadar, zoom]);

    return (
        <div className={`${heightClass} min-h-[280px] bg-[#EAECEF] relative overflow-hidden`}>
            <div ref={containerRef} className="absolute inset-0 w-full h-full" />
        </div>
    );
}
