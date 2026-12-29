import { OUTDATED, UNAUTHORIZED, requestGis } from './useGisLayers';

export type TileId = 'zoning' | 'lots';
export type TileDetails = Record<string, unknown>;
export interface TileStatus { loading: boolean; failed: number; error?: string }

/** The prepared files hold merged shapes below the last level and single parcels in it. */
export const TILE_LEVELS = { minzoom: 9, maxzoom: 14 };
/** West, south, east, north. */
export const TILE_BOUNDS: [number, number, number, number] = [101.2, 2.79, 101.66, 3.25];

export async function loadTile(id: TileId, place: string, version: string, signal: AbortSignal): Promise<ArrayBuffer> {
    const response = await requestGis(`gis-${id}/${place}?v=${encodeURIComponent(version)}`, { signal });
    return response.arrayBuffer();
}

/** Fractional tile coordinates of a position. */
export function tilePosition(longitude: number, latitude: number, level: number): { x: number; y: number } {
    const tiles = 2 ** level;
    return {
        x: (longitude + 180) / 360 * tiles,
        y: (1 - Math.asinh(Math.tan(latitude * Math.PI / 180)) / Math.PI) / 2 * tiles,
    };
}

export function summarizeTiles(errors: string[], loading: boolean): TileStatus {
    return { loading, failed: errors.length, error: [UNAUTHORIZED, OUTDATED].find((message) => errors.includes(message)) ?? errors[0] };
}
