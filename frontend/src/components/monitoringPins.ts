import L from 'leaflet';

export interface MonitoringPin {
    key: string;
    label: string;
    latitude: number;
    longitude: number;
    color: string;
    /** SVG shapes drawn inside a 24 × 24 view box. */
    symbol: string;
    popup: () => HTMLElement;
}

/** What the monitoring panel needs from a map, whichever engine draws it. */
export interface PinMap {
    showPins: (pins: MonitoringPin[]) => void;
    openPin: (key: string) => void;
}

export function pinSymbol(symbol: string): string {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbol}</svg>`;
}

export function createLeafletPinMap(map: L.Map): PinMap {
    const group = L.layerGroup().addTo(map);
    const markers = new Map<string, L.Marker>();

    return {
        showPins(pins) {
            group.clearLayers();
            markers.clear();
            for (const pin of pins) {
                const marker = L.marker([pin.latitude, pin.longitude], {
                    title: pin.label,
                    icon: L.divIcon({ className: 'public-monitoring-pin', iconSize: [36, 36], iconAnchor: [18, 18], popupAnchor: [0, -20], html: pinSymbol(pin.symbol) }),
                }).bindPopup(pin.popup, { maxWidth: 280, autoPanPaddingTopLeft: [12, 80] }).addTo(group);
                marker.getElement()?.style.setProperty('--monitoring-pin-color', pin.color);
                marker.getElement()?.setAttribute('aria-label', pin.label);
                markers.set(pin.key, marker);
            }
        },
        openPin(key) {
            const marker = markers.get(key);
            if (!marker) { return; }
            map.setView(marker.getLatLng(), 15, { animate: false });
            marker.openPopup();
        },
    };
}
