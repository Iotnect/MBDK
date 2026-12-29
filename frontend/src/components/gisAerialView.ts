import { GeoJSONSource, addProtocol, removeProtocol, type Map as MapLibreMap, type MapMouseEvent } from 'maplibre-gl';
import type { Feature } from 'geojson';
import { TILE_BOUNDS, TILE_ZOOM, createTileCanvas, loadTile, paintTile, shapeAt, summarizeTiles, tilePosition, type LoadedTile, type TileId } from './gisTiles';
import { isPlanned, siteCentre, type GisSceneLayer, type GisTileOptions, type GisView, type GisViewEvents } from './gisView';
import { UNAUTHORIZED, type GisFeature } from './useGisLayers';

/** MapLibre counts zoom in 512-pixel tiles, one level behind the council's 256-pixel tiles. */
const PARCEL_ZOOM = TILE_ZOOM - 1;
const TILE_MEMORY = 300;
let views = 0;

/** The details on screen, so they never outlive the record they describe. */
type OpenDetails = { close: () => void } & ({ key: string; feature: GisFeature } | { tiles: TileId[] });

type Describe = (position: [number, number], content: HTMLElement) => () => void;

interface ParcelSource { tiles: Map<string, LoadedTile>; errors: Map<string, string>; pending: Set<string>; announce: () => void }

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
    const parcels: Partial<Record<TileId, ParcelSource>> = {};
    let scene: GisSceneLayer[] = [];
    let open: OpenDetails | null = null;
    let removed = false;

    const ground = (key: string) => [`gis-${key}-fill`, `gis-${key}-line`, `gis-${key}-planned`];
    const markers = (key: string) => `gis-${key}-marker`;
    const closeEnough = () => map.getZoom() >= PARCEL_ZOOM - 0.5;

    addProtocol(protocol, async ({ url }, { signal }) => {
        const [id, x, y] = url.slice(protocol.length + 3).split('/') as [TileId, string, string];
        const source = parcels[id];
        const settings = options[id];
        if (!source || !settings) { throw new Error('Lapisan telah ditutup.'); }
        const key = `${x}/${y}`;
        source.pending.add(key);
        source.errors.delete(key);
        source.announce();
        try {
            const tile = await loadTile(id, Number(x), Number(y), signal);
            const canvas = createTileCanvas();
            paintTile(canvas, tile.shapes, settings.paint);
            source.tiles.delete(key);
            source.tiles.set(key, tile);
            if (source.tiles.size > TILE_MEMORY) { source.tiles.delete(source.tiles.keys().next().value!); }
            return { data: await createImageBitmap(canvas) };
        } catch (cause) {
            if (!signal.aborted) { source.errors.set(key, cause instanceof Error ? cause.message : 'Sambungan GIS gagal.'); }
            throw cause;
        } finally {
            source.pending.delete(key);
            source.announce();
        }
    });
    const options: Partial<Record<TileId, GisTileOptions>> = {};

    function inView({ x, y }: { x: number; y: number }): boolean {
        const bounds = map.getBounds();
        const northWest = tilePosition(bounds.getWest(), bounds.getNorth());
        const southEast = tilePosition(bounds.getEast(), bounds.getSouth());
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

    function eraseTiles(id: TileId) {
        if (open && 'tiles' in open && open.tiles.includes(id)) { closeDetails(); }
        if (map.getLayer(`gis-tiles-${id}`)) { map.removeLayer(`gis-tiles-${id}`); }
        if (map.getSource(`gis-tiles-${id}`)) { map.removeSource(`gis-tiles-${id}`); }
        delete parcels[id];
        delete options[id];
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
        (['zoning', 'lots'] as const).map((id) => `gis-tiles-${id}`).filter((id) => map.getLayer(id)).forEach((id) => map.moveLayer(id, 'buildings'));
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
        const clickable = recordsAt(point).length > 0 || (closeEnough() && Object.keys(parcels).length > 0);
        map.getCanvas().style.cursor = clickable ? 'pointer' : '';
    });
    map.on('zoom', () => onCloseEnough(closeEnough()));
    map.on('moveend', () => Object.values(parcels).forEach(({ announce }) => announce()));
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
        const shapes = closeEnough() ? {
            zoning: parcels.zoning && shapeAt(parcels.zoning.tiles.values(), lngLat.lng, lngLat.lat),
            lots: parcels.lots && shapeAt(parcels.lots.tiles.values(), lngLat.lng, lngLat.lat),
        } : {};
        const parcel = record ? null : describeParcel(shapes);
        const hit = record ?? hits[0];
        if (parcel) {
            open = { ...show(parcel), tiles: (['zoning', 'lots'] as const).filter((id) => shapes[id]) };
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
        setTiles(id, settings) {
            if (removed) { return; }
            eraseTiles(id);
            if (!settings) { return; }
            const source: ParcelSource = {
                tiles: new Map(), errors: new Map(), pending: new Set(),
                announce: () => {
                    if (removed || parcels[id] !== source) { return; }
                    const place = (key: string) => { const [x, y] = key.split('/').map(Number); return { x, y }; };
                    const errors = [...source.errors].filter(([key]) => inView(place(key))).map(([, message]) => message);
                    const status = summarizeTiles([...source.tiles.values()].filter(inView), errors, source.pending.size > 0);
                    settings.report(status);
                    if (status.error === UNAUTHORIZED) { eraseTiles(id); }
                },
            };
            parcels[id] = source;
            options[id] = settings;
            map.addSource(`gis-tiles-${id}`, { type: 'raster', tiles: [`${protocol}://${id}/{x}/{y}`], tileSize: 256, minzoom: TILE_ZOOM, maxzoom: TILE_ZOOM, bounds: TILE_BOUNDS });
            map.addLayer({ id: `gis-tiles-${id}`, type: 'raster', source: `gis-tiles-${id}`, minzoom: PARCEL_ZOOM - 0.5, paint: { 'raster-opacity': settings.opacity, 'raster-fade-duration': 0 } }, 'buildings');
            arrange();
        },
        retryTiles() {
            if (removed) { return; }
            for (const [id, { errors }] of Object.entries(parcels)) {
                const failed = [...errors.keys()].map((key) => key.split('/').map(Number)).map(([x, y]) => ({ x, y, z: TILE_ZOOM }));
                if (failed.length) { map.refreshTiles(`gis-tiles-${id}`, failed); }
            }
        },
        zoomToParcels: () => { map.easeTo({ zoom: PARCEL_ZOOM }); },
    };
}
