import type { Position } from 'geojson';
import type { TileDetails, TileId, TileStatus } from './gisTiles';
import type { GisFeature } from './useGisLayers';

export interface GisSceneLayer {
    key: string;
    /** Boundaries give way to anything else at the same place, because they cover the whole district. */
    role: 'boundary' | 'area' | 'facility' | 'point';
    color: string;
    outline?: string;
    /** The marker's outline in a 24 × 24 box. Without one it is a circle. */
    shape?: string;
    width: number;
    dashed?: boolean;
    /** Long strips get no marker at their centre. */
    corridor?: boolean;
    features: GisFeature[];
    popup: (feature: GisFeature) => HTMLElement;
}

export interface TileOptions {
    colors: { category: string; color: string }[];
    otherColor: string;
    /** Changes with every new file. */
    version: string;
    report: (status: TileStatus) => void;
}

/** What the GIS page needs from the map. */
export interface GisView {
    /** Draws the layers in order. A layer is redrawn only when its records change. */
    setLayers: (layers: GisSceneLayer[]) => void;
    /** Merged shapes from afar, single parcels up close. */
    setTiles: (id: TileId, options: TileOptions | null) => void;
    /** Asks again for the tiles that failed. */
    retryTiles: (id: TileId) => void;
    zoomToParcels: () => void;
}

export interface GisViewEvents {
    onCloseEnough: (closeEnough: boolean) => void;
    describeParcel: (shapes: Partial<Record<TileId, TileDetails>>) => HTMLElement | null;
}

/** Reserved and proposed sites are in the same source layers as facilities that already exist. */
export function isPlanned({ properties }: GisFeature): boolean {
    return [properties.status, properties.type].some((value) => /^(rezab|cadangan|kerja tanah)/i.test(value ?? ''));
}

export function eachPosition(coordinates: unknown, visit: (position: Position) => void): void {
    if (!Array.isArray(coordinates)) { return; }
    if (typeof coordinates[0] === 'number') { visit(coordinates as Position); return; }
    coordinates.forEach((part) => eachPosition(part, visit));
}

/** The middle of a site's outline, where its marker goes. Most sites are too small to see from the district view. */
export function siteCentre(feature: GisFeature): [number, number] | null {
    if (!feature.geometry || !['Polygon', 'MultiPolygon'].includes(feature.geometry.type) || !('coordinates' in feature.geometry)) { return null; }
    let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
    eachPosition(feature.geometry.coordinates, ([lng, lat]) => {
        west = Math.min(west, lng); east = Math.max(east, lng);
        south = Math.min(south, lat); north = Math.max(north, lat);
    });
    return Number.isFinite(west) ? [(west + east) / 2, (south + north) / 2] : null;
}
