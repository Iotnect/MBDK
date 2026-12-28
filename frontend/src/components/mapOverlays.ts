import type { Feature } from 'geojson';

/** Areas, lines and points drawn over the base map. */
export interface MapOverlay {
    key: string;
    features: Feature[];
    color: string;
    lineWidth: number;
    fillOpacity: number;
    dashed?: boolean;
    popup: (feature: Feature) => HTMLElement;
}
