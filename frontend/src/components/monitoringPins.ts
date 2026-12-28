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
    /** The popup holds a picture and needs more room above the pin. */
    tallPopup?: boolean;
}

/** What the monitoring panel needs from a map, whichever engine draws it. */
export interface PinMap {
    showPins: (pins: MonitoringPin[]) => void;
    openPin: (key: string) => void;
}

export const trafficLightSymbol = '<rect x="8" y="2" width="8" height="20" rx="3"/><circle cx="12" cy="7" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="17" r="1"/>';

export function pinSymbol(symbol: string): string {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbol}</svg>`;
}

export function createLeafletPinMap(map: L.Map): PinMap {
    const group = L.layerGroup().addTo(map);
    const markers = new Map<string, L.Marker>();
    const tallMarkers = new Set<L.Marker>();

    /** The bounded overview cannot pan far enough for a picture above a pin near its edge, and the room changes with the map's size. */
    function fitTallPopup(marker: L.Marker): void {
        const popup = marker.getPopup();
        if (!popup) { return; }
        popup.options.maxHeight = Math.max(120, map.getSize().y - 150);
        map.setView(marker.getLatLng(), Math.max(map.getZoom(), 13), { animate: false });
        popup.update();
    }

    map.on('resize', () => {
        tallMarkers.forEach((marker) => { if (marker.isPopupOpen()) { fitTallPopup(marker); } });
    });

    return {
        showPins(pins) {
            group.clearLayers();
            markers.clear();
            tallMarkers.clear();
            for (const pin of pins) {
                const marker = L.marker([pin.latitude, pin.longitude], {
                    title: pin.label,
                    icon: L.divIcon({ className: 'public-monitoring-pin', iconSize: [36, 36], iconAnchor: [18, 18], popupAnchor: [0, -20], html: pinSymbol(pin.symbol) }),
                }).bindPopup(pin.popup, { maxWidth: pin.tallPopup ? 300 : 280, autoPanPaddingTopLeft: [12, pin.tallPopup ? 70 : 80] }).addTo(group);
                if (pin.tallPopup) {
                    tallMarkers.add(marker);
                    marker.on('popupopen', () => fitTallPopup(marker));
                }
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
