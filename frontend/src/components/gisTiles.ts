import { OUTDATED, UNAUTHORIZED, fetchGis, requestGis } from './useGisLayers';

export type TileId = 'zoning' | 'lots';
export type TileDetails = Record<string, unknown>;
export interface TileShape extends TileDetails { id: number; rings: [number, number][][] }
export interface TileStatus { loading: boolean; failed: number; error?: string; shapes: number; receivedAt?: string }
export interface TileStyle { fill?: string; stroke: string; width: number }
export interface LoadedTile { x: number; y: number; shapes: TileShape[]; receivedAt: string }

/** The backend serves level 16 tiles on a 4096-unit grid. Closer views reuse them. */
export const TILE_ZOOM = 16;
/** West, south, east, north. */
export const TILE_BOUNDS: [number, number, number, number] = [101.2, 2.79, 101.66, 3.25];
const TILE_UNITS = 4096;
const CANVAS_PIXELS = 512;

export async function loadLots(x: number, y: number, signal: AbortSignal): Promise<LoadedTile> {
    const { data, receivedAt } = await fetchGis<TileShape>(`gis-tiles/lots/${x}/${y}`, signal);
    return { x, y, shapes: data, receivedAt };
}

export async function loadZoning(place: string, version: string, signal: AbortSignal): Promise<ArrayBuffer> {
    const response = await requestGis(`gis-zoning/${place}?v=${encodeURIComponent(version)}`, { signal });
    return response.arrayBuffer();
}

function outline({ rings }: TileShape): Path2D {
    const path = new Path2D();
    rings.forEach((ring) => {
        ring.forEach(([x, y], index) => { if (index) { path.lineTo(x, y); } else { path.moveTo(x, y); } });
        path.closePath();
    });
    return path;
}

export function createTileCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = CANVAS_PIXELS;
    return canvas;
}

export function paintTile(canvas: HTMLCanvasElement, shapes: TileShape[], paint: (shape: TileShape) => TileStyle): void {
    const context = canvas.getContext('2d')!;
    const scale = CANVAS_PIXELS / TILE_UNITS;
    context.scale(scale, scale);
    shapes.forEach((shape) => {
        const path = outline(shape);
        const { fill, stroke, width } = paint(shape);
        if (fill) { context.fillStyle = fill; context.fill(path, 'evenodd'); }
        context.strokeStyle = stroke;
        context.lineWidth = width / scale;
        context.stroke(path);
    });
}

/** Fractional tile coordinates of a position. */
export function tilePosition(longitude: number, latitude: number): { x: number; y: number } {
    const tiles = 2 ** TILE_ZOOM;
    return {
        x: (longitude + 180) / 360 * tiles,
        y: (1 - Math.asinh(Math.tan(latitude * Math.PI / 180)) / Math.PI) / 2 * tiles,
    };
}

/** The shape drawn on top at a position, if its tile has loaded. */
export function shapeAt(tiles: Iterable<LoadedTile>, longitude: number, latitude: number): TileShape | undefined {
    const position = tilePosition(longitude, latitude);
    const context = document.createElement('canvas').getContext('2d')!;
    for (const { x, y, shapes } of tiles) {
        if (x !== Math.floor(position.x) || y !== Math.floor(position.y)) { continue; }
        return [...shapes].reverse().find((shape) => context.isPointInPath(outline(shape), (position.x - x) * TILE_UNITS, (position.y - y) * TILE_UNITS, 'evenodd'));
    }
    return undefined;
}

export function summarizeTiles(tiles: LoadedTile[], errors: string[], loading: boolean): TileStatus {
    return {
        loading,
        failed: errors.length,
        error: [UNAUTHORIZED, OUTDATED].find((message) => errors.includes(message)) ?? errors[0],
        shapes: new Set(tiles.flatMap(({ shapes }) => shapes.map(({ id }) => id))).size,
        receivedAt: tiles.map(({ receivedAt }) => receivedAt).sort()[0],
    };
}
