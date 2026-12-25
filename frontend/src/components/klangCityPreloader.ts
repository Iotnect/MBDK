import type { Map as MapLibreMap, VectorTileSource } from 'maplibre-gl';
import { createStandingCity } from './klangStandingCity';

type Position = [longitude: number, latitude: number];

/** The most detailed tiles, which hold the buildings, and the coarser ring drawn behind them. */
const AREAS = [{ zoom: 14, radius: 2 }, { zoom: 13, radius: 2 }];
const PARALLEL_DOWNLOADS = 4;

function tileAt([longitude, latitude]: Position, zoom: number): { x: number; y: number } {
    const scale = 2 ** zoom;
    const radians = latitude * Math.PI / 180;
    return {
        x: Math.floor((longitude + 180) / 360 * scale),
        y: Math.floor((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2 * scale),
    };
}

/**
 * Downloads the city around a place before the camera gets there. The tiles land in the browser's
 * cache, where the map finds them as soon as it needs to draw the buildings.
 */
export function createCityPreloader(map: MapLibreMap) {
    const requested = new Set<string>();
    const controller = new AbortController();
    const city = createStandingCity(map, controller.signal);
    let queue: string[] = [];
    let active = 0;
    let idleTimer = 0;
    /** Chosen before the tile index arrived. */
    let waiting: Position | null = null;

    const tileTemplate = () => map.getSource<VectorTileSource>('klang')?.tiles?.[0];

    function next(): void {
        while (active < PARALLEL_DOWNLOADS && queue.length && !controller.signal.aborted) {
            const url = queue.shift()!;
            active += 1;
            fetch(url, { signal: controller.signal, priority: 'low' })
                .then((response) => response.arrayBuffer())
                // The map asks for the tile again itself, so a failed download costs nothing.
                .catch(() => requested.delete(url))
                .finally(() => { active -= 1; next(); });
        }
    }

    function urlsAround(position: Position): string[] {
        const template = tileTemplate();
        if (!template) { return []; }
        return AREAS.flatMap(({ zoom, radius }) => {
            const centre = tileAt(position, zoom);
            const urls: string[] = [];
            for (let x = centre.x - radius; x <= centre.x + radius; x += 1) {
                for (let y = centre.y - radius; y <= centre.y + radius; y += 1) {
                    urls.push(template.replace('{z}', String(zoom)).replace('{x}', String(x)).replace('{y}', String(y)));
                }
            }
            return urls;
        });
    }

    /** Fetches this place ahead of anything already waiting. */
    function load(position: Position): void {
        if (!tileTemplate()) { waiting = position; return; }
        waiting = null;
        city.raise();
        const wanted = urlsAround(position).filter((url) => !requested.has(url) || queue.includes(url));
        wanted.forEach((url) => requested.add(url));
        queue = [...wanted, ...queue.filter((url) => !wanted.includes(url))];
        next();
    }

    function loadWaiting(): void {
        if (waiting && tileTemplate()) { load(waiting); }
    }
    map.on('sourcedata', loadWaiting);

    return {
        load,
        /** Fetches the given places once the page has settled, unless the visitor is saving data or on a slow connection. */
        loadWhenIdle(positions: Position[]): void {
            const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
            if (connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '')) { return; }
            idleTimer = window.setTimeout(() => {
                city.raise();
                for (const url of positions.flatMap(urlsAround)) {
                    if (!requested.has(url)) { requested.add(url); queue.push(url); }
                }
                next();
            }, 1500);
        },
        stop(): void {
            window.clearTimeout(idleTimer);
            map.off('sourcedata', loadWaiting);
            waiting = null;
            controller.abort();
            queue = [];
        },
    };
}
