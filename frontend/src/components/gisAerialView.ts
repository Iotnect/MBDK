import { GeoJSONSource, addProtocol, removeProtocol, type ExpressionSpecification, type Map as MapLibreMap, type MapMouseEvent } from 'maplibre-gl';
import type { Feature } from 'geojson';
import { TILE_BOUNDS, TILE_LEVELS, loadTile, summarizeTiles, tilePosition, type TileDetails, type TileId } from './gisTiles';
import { isPlanned, siteCentre, type GisSceneLayer, type GisView, type GisViewEvents, type TileOptions } from './gisView';
import { UNAUTHORIZED, type GisFeature } from './useGisLayers';

/** Close enough to tell neighbouring parcels apart. */
const PARCEL_ZOOM = 15;
const tileIds: TileId[] = ['zoning', 'lots'];
let views = 0;

/** The details on screen, so they never outlive the record they describe. */
type OpenDetails = { close: () => void } & ({ key: string; feature: GisFeature } | { tiles: TileId[] });

type Describe = (position: [number, number], content: HTMLElement) => () => void;

/** What is known about a layer's tiles, by their level/column/row. */
interface TileProgress { options: TileOptions; errors: Map<string, string>; pending: Set<string>; announce: () => void }

const MARKER_PIXELS = 72;

/** A marker in its group's colour with a white edge, or white with a coloured edge for a site that does not exist yet. */
function markerImage(shape: string, color: string, planned: boolean): ImageData {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = MARKER_PIXELS;
    const context = canvas.getContext('2d')!;
    // The shape's 24 units and a margin of 3 for its edge.
    context.scale(MARKER_PIXELS / 30, MARKER_PIXELS / 30);
    context.translate(3, 3);
    context.lineJoin = 'round';
    const path = new Path2D(shape);
    context.strokeStyle = context.fillStyle = '#ffffff';
    context.lineWidth = 5;
    context.stroke(path);
    context.fill(path);
    if (planned) {
        context.strokeStyle = color;
        context.lineWidth = 2.5;
        context.stroke(path);
    } else {
        context.fillStyle = color;
        context.fill(path, 'evenodd');
    }
    return context.getImageData(0, 0, MARKER_PIXELS, MARKER_PIXELS);
}

/** Lays the GIS layers on the ground of the 3D map, below its buildings, with markers above them. */
export function createGisView(map: MapLibreMap, describe: Describe, { onCloseEnough, describeParcel }: GisViewEvents): GisView {
    const protocol = `gis-parcels-${++views}`;
    const drawn = new Map<string, GisSceneLayer>();
    const progress: Partial<Record<TileId, TileProgress>> = {};
    let scene: GisSceneLayer[] = [];
    let open: OpenDetails | null = null;
    let removed = false;

    const ground = (key: string) => [`gis-${key}-fill`, `gis-${key}-line`, `gis-${key}-planned`];
    const markers = (key: string) => `gis-${key}-marker`;
    const closeEnough = () => map.getZoom() >= PARCEL_ZOOM - 0.5;

    addProtocol(protocol, async ({ url }, { signal }) => {
        const [id, ...parts] = url.slice(protocol.length + 3).split('/');
        const place = parts.join('/');
        const source = progress[id as TileId];
        if (!source) { throw new Error('Lapisan telah ditutup.'); }
        source.pending.add(place);
        source.errors.delete(place);
        source.announce();
        try {
            return { data: await loadTile(id as TileId, place, source.options.version, signal) };
        } catch (cause) {
            if (!signal.aborted) { source.errors.set(place, cause instanceof Error ? cause.message : 'Sambungan GIS gagal.'); }
            throw cause;
        } finally {
            source.pending.delete(place);
            source.announce();
        }
    });

    function inView(place: string): boolean {
        const [level, x, y] = place.split('/').map(Number);
        const bounds = map.getBounds();
        const northWest = tilePosition(bounds.getWest(), bounds.getNorth(), level);
        const southEast = tilePosition(bounds.getEast(), bounds.getSouth(), level);
        return x + 1 > northWest.x && x < southEast.x && y + 1 > northWest.y && y < southEast.y;
    }

    function closeDetails() {
        open?.close();
        open = null;
    }

    /** Open details stay only while their exact record is still shown. */
    function checkDetails() {
        if (!open || !('key' in open)) { return; }
        const { key, feature } = open;
        const features = scene.find((layer) => layer.key === key)?.features ?? [];
        const record = JSON.stringify(feature);
        if (!features.includes(feature) && !features.some((candidate) => JSON.stringify(candidate) === record)) { closeDetails(); }
    }

    const tileLayers = (id: TileId) => [`gis-tiles-${id}`, `gis-tiles-${id}-edges`];

    function eraseTiles(id: TileId) {
        if (open && 'tiles' in open && open.tiles.includes(id)) { closeDetails(); }
        tileLayers(id).filter((layer) => map.getLayer(layer)).forEach((layer) => map.removeLayer(layer));
        if (map.getSource(`gis-tiles-${id}`)) { map.removeSource(`gis-tiles-${id}`); }
        delete progress[id];
    }

    function trackTiles(id: TileId, options: TileOptions) {
        const source: TileProgress = {
            options, errors: new Map(), pending: new Set(),
            announce: () => {
                if (removed || progress[id] !== source) { return; }
                const errors = [...source.errors].filter(([place]) => inView(place)).map(([, message]) => message);
                const status = summarizeTiles(errors, source.pending.size > 0);
                options.report(status);
                if (status.error === UNAUTHORIZED) { eraseTiles(id); }
            },
        };
        progress[id] = source;
    }

    function parcelAt(id: TileId, { x, y }: { x: number; y: number }): TileDetails | undefined {
        if (!progress[id]) { return undefined; }
        const layers = [`gis-tiles-${id}`];
        // A finger easily lands in the narrow gaps between zones seen from afar.
        const near = () => map.queryRenderedFeatures([[x - 5, y - 5], [x + 5, y + 5]], { layers });
        const hit = map.queryRenderedFeatures([x, y], { layers })[0] ?? near()[0];
        // Merged lots have no record of their own, and stay on screen until the single lots have loaded.
        return id === 'lots' && hit?.id === undefined ? undefined : hit?.properties;
    }

    function draw(layer: GisSceneLayer) {
        const { key, role, color, outline = '#fff', shape, width, dashed, corridor } = layer;
        const facility = role === 'facility';
        const features = layer.features.flatMap((feature, index): Feature[] => {
            if (!feature.geometry) { return []; }
            const properties = { index, planned: facility && isPlanned(feature) };
            const centre = facility && !corridor ? siteCentre(feature) : null;
            return [
                { type: 'Feature', properties, geometry: feature.geometry },
                ...(centre ? [{ type: 'Feature' as const, properties, geometry: { type: 'Point' as const, coordinates: centre } }] : []),
            ];
        });
        const data = { type: 'FeatureCollection' as const, features };
        const existing = map.getSource(`gis-${key}`);
        if (existing instanceof GeoJSONSource) { existing.setData(data); return; }

        const source = `gis-${key}`;
        const [fill, line, planned] = ground(key);
        map.addSource(source, { type: 'geojson', data });
        map.addLayer({ id: fill, type: 'fill', source, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': color, 'fill-opacity': role === 'boundary' ? 0.03 : 0.35 } }, 'buildings');
        map.addLayer({ id: line, type: 'line', source, filter: ['all', ['!=', ['geometry-type'], 'Point'], ['!', ['get', 'planned']]], layout: { 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': facility ? 3 : width, ...(dashed ? { 'line-dasharray': [3, 2] } : {}) } }, 'buildings');
        map.addLayer({ id: planned, type: 'line', source, filter: ['all', ['!=', ['geometry-type'], 'Point'], ['get', 'planned']], paint: { 'line-color': color, 'line-width': 3, 'line-dasharray': [2, 1.5] } }, 'buildings');
        if (shape) {
            const images = [false, true].map((reserved) => {
                const image = `gis-${key}${reserved ? '-planned' : ''}`;
                if (!map.hasImage(image)) { map.addImage(image, markerImage(shape, color, reserved), { pixelRatio: 3 }); }
                return image;
            });
            map.addLayer({ id: markers(key), type: 'symbol', source, filter: ['==', ['geometry-type'], 'Point'], layout: {
                'icon-image': ['case', ['get', 'planned'], images[1], images[0]],
                'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 14, 1.2],
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
            } });
            return;
        }
        map.addLayer({ id: markers(key), type: 'circle', source, filter: ['==', ['geometry-type'], 'Point'], paint: {
            'circle-radius': width,
            'circle-color': ['case', ['get', 'planned'], '#ffffff', color],
            'circle-stroke-color': ['case', ['get', 'planned'], color, outline],
            'circle-stroke-width': 2,
        } });
    }

    function erase(key: string) {
        [...ground(key), markers(key)].filter((id) => map.getLayer(id)).forEach((id) => map.removeLayer(id));
        if (map.getSource(`gis-${key}`)) { map.removeSource(`gis-${key}`); }
        drawn.delete(key);
    }

    function arrange() {
        tileIds.flatMap(tileLayers).filter((id) => map.getLayer(id)).forEach((id) => map.moveLayer(id, 'buildings'));
        scene.forEach(({ key }) => ground(key).forEach((id) => map.moveLayer(id, 'buildings')));
        scene.forEach(({ key }) => map.moveLayer(markers(key)));
    }

    function recordsAt({ x, y }: { x: number; y: number }) {
        const reach = 5;
        const layers = scene.flatMap(({ key }) => [...ground(key), markers(key)]).filter((id) => map.getLayer(id));
        if (!layers.length) { return []; }
        return map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers }).flatMap((hit) => {
            const layer = scene.find(({ key }) => `gis-${key}` === hit.source);
            // Until new data is drawn, a hit can belong to a record that is already gone.
            const feature = layer?.features[Number(hit.properties.index)];
            return layer && feature ? [{ layer, feature }] : [];
        });
    }

    map.on('mousemove', ({ point }) => {
        const clickable = recordsAt(point).length > 0 || tileIds.some((id) => parcelAt(id, point));
        map.getCanvas().style.cursor = clickable ? 'pointer' : '';
    });
    map.on('zoom', () => onCloseEnough(closeEnough()));
    map.on('moveend', () => Object.values(progress).forEach(({ announce }) => announce()));
    map.on('remove', () => {
        removed = true;
        removeProtocol(protocol);
    });
    map.on('click', ({ originalEvent, point, lngLat }: MapMouseEvent) => {
        // Landmark buttons sit inside the map and open their own popups.
        if (originalEvent.target !== map.getCanvas()) { return; }
        const hits = recordsAt(point);
        const show = (content: HTMLElement) => ({ close: describe([lngLat.lng, lngLat.lat], content) });
        const record = hits.find(({ layer }) => layer.role !== 'boundary');
        const shapes = { zoning: parcelAt('zoning', point), lots: parcelAt('lots', point) };
        const parcel = record ? null : describeParcel(shapes);
        const hit = record ?? hits[0];
        if (parcel) {
            open = { ...show(parcel), tiles: tileIds.filter((id) => shapes[id]) };
        } else if (hit) {
            open = { ...show(hit.layer.popup(hit.feature)), key: hit.layer.key, feature: hit.feature };
        }
    });
    onCloseEnough(closeEnough());

    return {
        setLayers(layers) {
            if (removed) { return; }
            scene = layers;
            [...drawn.keys()].filter((key) => !layers.some((layer) => layer.key === key)).forEach(erase);
            layers.forEach((layer) => {
                if (drawn.get(layer.key)?.features !== layer.features) { draw(layer); }
                drawn.set(layer.key, layer);
            });
            arrange();
            checkDetails();
        },
        setTiles(id, options) {
            if (removed) { return; }
            eraseTiles(id);
            if (!options) { return; }
            trackTiles(id, options);
            const [fill, edges] = tileLayers(id);
            const colors = options.colors.flatMap(({ category, color }) => [category, color]);
            const lots = id === 'lots';
            map.addSource(fill, { type: 'vector', tiles: [`${protocol}://${id}/{z}/{x}/{y}`], bounds: TILE_BOUNDS, ...TILE_LEVELS });
            map.addLayer({ id: fill, type: 'fill', source: fill, 'source-layer': id, paint: {
                'fill-color': colors.length ? ['match', ['to-string', ['get', 'category']], ...colors, options.otherColor] as unknown as ExpressionSpecification : options.otherColor,
                // Lots are only outlined up close, so the ground and the zones stay visible.
                'fill-opacity': lots ? ['interpolate', ['linear'], ['zoom'], TILE_LEVELS.maxzoom - 1, 0.25, TILE_LEVELS.maxzoom + 1, 0] : 0.7,
            } }, 'buildings');
            map.addLayer({ id: edges, type: 'line', source: fill, 'source-layer': id, minzoom: lots ? TILE_LEVELS.minzoom : TILE_LEVELS.maxzoom, paint: {
                'line-color': lots ? options.otherColor : '#1a1a1a',
                'line-width': lots ? ['interpolate', ['linear'], ['zoom'], TILE_LEVELS.maxzoom, 0.5, TILE_LEVELS.maxzoom + 2, 1.2] : 0.5,
                // Parcel edges appear gradually, so they do not cover the map while still close together.
                'line-opacity': ['interpolate', ['linear'], ['zoom'], TILE_LEVELS.maxzoom, lots ? 0.8 : 0, TILE_LEVELS.maxzoom + 1, lots ? 1 : 0.7],
            } }, 'buildings');
            arrange();
        },
        retryTiles(id) {
            const source = progress[id];
            if (removed || !source) { return; }
            const failed = [...source.errors.keys()].map((place) => { const [z, x, y] = place.split('/').map(Number); return { x, y, z }; });
            // Tiles the map no longer uses are not asked for again, so their failures must not linger.
            source.errors.clear();
            if (failed.length) { map.refreshTiles(`gis-tiles-${id}`, failed); }
            source.announce();
        },
        zoomToParcels: () => { map.easeTo({ zoom: PARCEL_ZOOM }); },
    };
}
