import { GeoJSONSource, LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, Popup, ScaleControl, type FilterSpecification, type GeoJSONSourceSpecification, type LayerSpecification, type LngLatLike, type PositionAnchor, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, Position } from 'geojson';
import type { MapData, MapFeature } from '../data/klangGeography';
import { klangLandmarks, type KlangLandmark } from '../data/klangLandmarks';
import { aerialStyle, createLandmarkPin } from './klangAerialStyle';
import { createCityPreloader } from './klangCityPreloader';
import { CITY_LAYER } from './klangStandingCity';
import type { MapOverlay } from './mapOverlays';
import { pinSymbol, type MonitoringPin, type PinMap } from './monitoringPins';
import { cameraPopup, publicCameras } from './PublicCameraLayer';

export type AerialLayer = 'building' | 'landmark' | 'boundary' | 'road' | 'water' | 'place';

interface InteractiveMapOptions {
    container: HTMLElement;
    rotating: boolean;
    demoCameras: boolean;
    /** Whether landmarks are shown from the start. */
    landmarks: boolean;
    onReady: () => void;
    onUnavailable: () => void;
    onRotationEnd: () => void;
    onPinOpen: () => void;
}

export interface InteractiveMap extends PinMap {
    /** Brings every pin into view. */
    fitPins: () => void;
    /** Replaces everything shown before; later overlays lie on top. */
    showOverlays: (overlays: MapOverlay[]) => void;
    setGeography: (data: MapData) => void;
    showAll: () => void;
    selectFeatures: (features: MapFeature[]) => void;
    selectPoint: (latitude: number, longitude: number, label: string) => void;
    contains: (latitude: number, longitude: number) => boolean;
    setLayer: (layer: AerialLayer, visible: boolean) => void;
    setRotating: (rotating: boolean) => void;
    destroy: () => void;
}

const DEGREES_PER_SECOND = 1.5;
const OVERVIEW_BEARING = -18;
const OVERVIEW_PITCH = 50;
const FAR_ZOOM = 12.5;
/** Extent of Daerah Klang in the OpenStreetMap boundary. */
const DISTRICT: [number, number, number, number] = [101.2168, 2.8848, 101.5723, 3.192];

const layerIds: Record<Exclude<AerialLayer, 'landmark'>, string[]> = {
    building: ['buildings', CITY_LAYER],
    boundary: ['boundary-glow', 'boundary'],
    road: ['minor-roads', 'rail', 'major-roads-glow', 'major-roads', 'road-names'],
    water: ['waterway', 'water-names'],
    place: ['places'],
};

const underBuildings: LayerSpecification[] = [
    { id: 'boundary-glow', type: 'line', source: 'boundary', paint: { 'line-color': '#fb7185', 'line-width': 10, 'line-blur': 8, 'line-opacity': 0.35 } },
    { id: 'boundary', type: 'line', source: 'boundary', paint: { 'line-color': '#fb7185', 'line-width': 2.5, 'line-dasharray': [4, 3] } },
    { id: 'selected-lines', type: 'line', source: 'selection', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffd66e', 'line-width': 7 } },
    { id: 'selected-points', type: 'circle', source: 'selection', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 9, 'circle-color': '#ffd66e', 'circle-opacity': 0.45, 'circle-stroke-color': '#ffd66e', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'map' } },
];

const labels: LayerSpecification[] = [
    { id: 'road-names', type: 'symbol', source: 'klang', 'source-layer': 'transportation_name', minzoom: 13.5, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': '#f4e6cb', 'text-halo-color': '#10201f', 'text-halo-width': 1.6 } },
    { id: 'places', type: 'symbol', source: 'places', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': ['match', ['get', 'place'], ['city', 'town'], 15, 12.5], 'symbol-sort-key': ['match', ['get', 'place'], 'city', 0, 'town', 1, 2] }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#10201f', 'text-halo-width': 1.8 } },
];

function interactiveStyle(): StyleSpecification {
    const empty: GeoJSONSourceSpecification = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
    const buildings = aerialStyle.layers.findIndex((layer) => layer.id === 'buildings');
    return {
        ...aerialStyle,
        sources: { ...aerialStyle.sources, boundary: empty, places: empty, selection: empty },
        layers: [...aerialStyle.layers.slice(0, buildings), ...underBuildings, ...aerialStyle.layers.slice(buildings), ...labels],
    };
}

/** Areas and lines lie on the ground, points above the buildings where they can be found. */
function overlayLayers({ key, color, lineWidth, fillOpacity, dashed }: MapOverlay): { onGround: boolean; layer: LayerSpecification }[] {
    const source = overlaySource(key);
    const point: FilterSpecification = ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false];
    return [
        { onGround: true, layer: { id: `${source}-area`, type: 'fill', source, filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false], paint: { 'fill-color': color, 'fill-opacity': fillOpacity } } },
        { onGround: true, layer: { id: `${source}-line`, type: 'line', source, filter: ['!', point], layout: { 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': lineWidth, ...(dashed ? { 'line-dasharray': [2.5, 2] } : {}) } } },
        { onGround: false, layer: { id: `${source}-point`, type: 'circle', source, filter: point, paint: { 'circle-radius': 7, 'circle-color': color, 'circle-stroke-color': '#1e293b', 'circle-stroke-width': 2 } } },
    ];
}

const overlaySource = (key: string) => `overlay-${key}`;

function landmarkPopup(landmark: KlangLandmark): HTMLElement {
    const popup = document.createElement('article');
    const title = document.createElement('strong');
    title.textContent = landmark.name;
    const fact = document.createElement('p');
    fact.textContent = landmark.fact;
    popup.append(title, fact);
    if (landmark.photo) {
        const credit = document.createElement('p');
        const link = document.createElement('a');
        link.href = landmark.photo.source;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = `${landmark.photo.author}, ${landmark.photo.licence}`;
        credit.append('Foto: ', link);
        popup.append(credit);
    }
    const note = document.createElement('p');
    note.textContent = 'Maklumat mercu tanda statik';
    popup.append(note);
    return popup;
}

function textPopup(text: string): HTMLElement {
    const popup = document.createElement('p');
    popup.textContent = text;
    return popup;
}

function createPinButton(className: string, label: string, symbol: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = pinSymbol(symbol);
    return button;
}

function eachPosition(coordinates: unknown, visit: (position: Position) => void): void {
    if (!Array.isArray(coordinates)) { return; }
    if (typeof coordinates[0] === 'number') { visit(coordinates as Position); return; }
    coordinates.forEach((part) => eachPosition(part, visit));
}

export function createInteractiveMap({ container, rotating: initiallyRotating, demoCameras, landmarks: landmarksAtFirst, onReady, onUnavailable, onRotationEnd, onPinOpen }: InteractiveMapOptions): InteractiveMap {
    const district = new LngLatBounds(DISTRICT);
    const map = new MapLibreMap({
        container,
        style: interactiveStyle(),
        center: district.getCenter(),
        zoom: 10,
        pitch: OVERVIEW_PITCH,
        bearing: OVERVIEW_BEARING,
        minZoom: 9,
        maxZoom: 18,
        maxTileCacheZoomLevels: 16,
        maxPitch: 65,
        // Right-button drag: the same gentle pace everywhere. The default circles the centre, which swings the map
        // round quickly and ignores `rotateSpeed` away from the middle.
        dragRotate: { around: 'center', movement: 'linear' },
        rotateSpeed: 0.15,
        pitchSpeed: -0.2,
        maxBounds: [[DISTRICT[0] - 0.25, DISTRICT[1] - 0.25], [DISTRICT[2] + 0.25, DISTRICT[3] + 0.25]],
        pixelRatio: Math.min(window.devicePixelRatio, 1.5),
        canvasContextAttributes: { failIfMajorPerformanceCaveat: true },
        locale: {
            'Map.Title': 'Peta 3D interaktif daerah Klang',
            'NavigationControl.ZoomIn': 'Zum masuk',
            'NavigationControl.ZoomOut': 'Zum keluar',
            'NavigationControl.ResetBearing': 'Seret untuk memutar peta, klik untuk menghala ke utara',
            'Popup.Close': 'Tutup maklumat',
            'AttributionControl.ToggleAttribution': 'Papar atau sembunyi sumber peta',
        },
    });
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');

    const preloader = createCityPreloader(map);
    let rotating = initiallyRotating;
    let ready = false;
    let destroyed = false;
    let frame = 0;
    let previousTime = 0;
    let popup: Popup | null = null;
    let popupContent: HTMLElement | null = null;
    let openKey: string | null = null;
    let monitoring: { pin: MonitoringPin; marker: Marker }[] = [];
    let shownOverlays: MapOverlay[] = [];
    let openOverlay: { key: string; feature: Feature } | null = null;

    function tick(time: number): void {
        frame = 0;
        if (destroyed || !rotating || !ready) { return; }
        const seconds = Math.min(0.1, (time - previousTime) / 1000);
        previousTime = time;
        // Hold still while a pin is being aimed at.
        if (!document.hidden && !container.querySelector('.maplibregl-marker:is(:hover, :focus-visible)')) {
            map.setBearing(map.getBearing() + DEGREES_PER_SECOND * seconds);
        }
        frame = requestAnimationFrame(tick);
    }

    function startRotation(): void {
        if (frame || !rotating || !ready) { return; }
        previousTime = performance.now();
        frame = requestAnimationFrame(tick);
    }

    function stopRotation(): void {
        if (!rotating) { return; }
        rotating = false;
        cancelAnimationFrame(frame);
        frame = 0;
        onRotationEnd();
    }

    function closePopup(): void {
        popup?.remove();
        popup = null;
        popupContent = null;
        openKey = null;
    }

    function openPopup(position: LngLatLike, content: HTMLElement, options: { key?: string; opener?: HTMLElement; anchor?: PositionAnchor; offset?: number; onClose?: () => void } = {}): void {
        closePopup();
        const { key = null, opener, anchor, offset = 22, onClose } = options;
        const next = new Popup({ maxWidth: 'min(21rem, calc(100vw - 3rem))', anchor, offset, closeOnClick: false }).setLngLat(position).setDOMContent(content).addTo(map);
        next.getElement().addEventListener('keydown', (event) => {
            if (event.key !== 'Escape') { return; }
            event.stopPropagation();
            next.remove();
        });
        opener?.setAttribute('aria-expanded', 'true');
        next.on('close', () => {
            opener?.setAttribute('aria-expanded', 'false');
            const focused = document.activeElement;
            if (!focused || focused === document.body || next.getElement()?.contains(focused)) { opener?.focus({ preventScroll: true }); }
            if (popup === next) { popup = null; popupContent = null; openKey = null; }
            onClose?.();
        });
        popup = next;
        popupContent = content;
        openKey = key;
    }

    /** Brings a point into the lower half so its popup has room above. */
    function flyTo(position: [number, number], minimumZoom: number, offsetShare = 0.2): void {
        stopRotation();
        preloader.load(position);
        map.easeTo({ center: position, zoom: Math.max(map.getZoom(), minimumZoom), offset: [0, container.clientHeight * offsetShare], duration: 1400 });
    }

    function setSelection(features: MapFeature[]): void {
        map.getSource<GeoJSONSource>('selection')?.setData({ type: 'FeatureCollection', features });
    }

    function showAll(animate = true): void {
        closePopup();
        setSelection([]);
        map.fitBounds(district, { pitch: OVERVIEW_PITCH, bearing: OVERVIEW_BEARING, padding: 24, duration: animate ? 1400 : 0 });
    }

    const landmarks = klangLandmarks.map((landmark) => {
        const element = createLandmarkPin(landmark, 'button', () => {
            onPinOpen();
            flyTo(landmark.position, landmark.zoom - 0.6, container.clientWidth < 640 ? -0.07 : 0.1);
            landmarks.forEach((other) => other.element.classList.toggle('is-active', other.element === element));
            openPopup(landmark.position, landmarkPopup(landmark), { opener: element, anchor: 'top', offset: 30, onClose: () => element.classList.remove('is-active') });
        });
        element.setAttribute('type', 'button');
        element.setAttribute('aria-label', `Mercu tanda: ${landmark.name}`);
        element.hidden = !landmarksAtFirst;
        const marker = new Marker({ element, anchor: 'bottom', opacityWhenCovered: '1' }).setLngLat(landmark.position).addTo(map);
        return { element, marker };
    });

    if (demoCameras) {
        for (const camera of publicCameras) {
            const position: [number, number] = [camera.coordinates[1], camera.coordinates[0]];
            const element = createPinButton('public-camera-pin', `Kamera demo ${camera.id}`, '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 6-3v10l-6-3z"/>');
            element.setAttribute('aria-expanded', 'false');
            element.addEventListener('click', () => {
                onPinOpen();
                flyTo(position, 13, 0.3);
                openPopup(position, cameraPopup(camera), { opener: element });
            });
            new Marker({ element, opacityWhenCovered: '1' }).setLngLat(position).addTo(map);
        }
    }

    function openPin(key: string, minimumZoom = 15.5): void {
        const target = monitoring.find(({ pin }) => pin.key === key);
        if (!target) { return; }
        const position: [number, number] = [target.pin.longitude, target.pin.latitude];
        onPinOpen();
        flyTo(position, minimumZoom, target.pin.tallPopup ? 0.34 : 0.2);
        openPopup(position, target.pin.popup(), { key, opener: target.marker.getElement() });
    }

    function createMonitoringMarker(pin: MonitoringPin): Marker {
        const element = createPinButton('public-monitoring-pin', pin.label, pin.symbol);
        element.setAttribute('aria-expanded', 'false');
        element.addEventListener('click', () => openPin(pin.key, 13.5));
        return new Marker({ element, opacityWhenCovered: '1' }).setLngLat([pin.longitude, pin.latitude]).addTo(map);
    }

    function refreshPopup(pin: MonitoringPin): void {
        popup?.setLngLat([pin.longitude, pin.latitude]);
        const next = pin.popup();
        if (!popupContent || popupContent.textContent === next.textContent) { return; }
        const hadFocus = popupContent.contains(document.activeElement);
        popupContent.replaceChildren(...next.childNodes);
        if (hadFocus) { popupContent.querySelector('a')?.focus({ preventScroll: true }); }
    }

    const overlayLayerIds = () => shownOverlays.flatMap((overlay) => overlayLayers(overlay).map(({ layer }) => layer.id));

    function overlayAt({ x, y }: { x: number; y: number }): { overlay: MapOverlay; feature: Feature } | null {
        if (!shownOverlays.length) { return null; }
        const [hit] = map.queryRenderedFeatures([[x - 5, y - 5], [x + 5, y + 5]], { layers: overlayLayerIds() });
        const overlay = shownOverlays.find(({ key }) => overlaySource(key) === hit?.source);
        // Until new data is drawn, a hit can belong to a record that is already gone.
        const feature = overlay?.features[hit.properties.index as number];
        return overlay && feature ? { overlay, feature } : null;
    }

    map.on('click', ({ point, lngLat, originalEvent }) => {
        // Pins and their popups sit inside the map and answer for themselves.
        if (originalEvent.target !== map.getCanvas()) { return; }
        const hit = overlayAt(point);
        if (!hit) { return; }
        onPinOpen();
        const { geometry } = hit.feature;
        openPopup(geometry.type === 'Point' ? [geometry.coordinates[0], geometry.coordinates[1]] : lngLat, hit.overlay.popup(hit.feature), { offset: 12, onClose: () => { openOverlay = null; } });
        openOverlay = { key: hit.overlay.key, feature: hit.feature };
    });
    map.on('mousemove', ({ point }) => {
        if (shownOverlays.length) { map.getCanvas().style.cursor = overlayAt(point) ? 'pointer' : ''; }
    });

    const updateDistance = () => container.classList.toggle('klang-map--far', map.getZoom() < FAR_ZOOM);
    map.on('zoom', updateDistance);
    for (const interaction of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const) {
        map.on(interaction, (event) => { if (event.originalEvent) { stopRotation(); } });
    }
    map.getCanvas().addEventListener('keydown', stopRotation);
    map.getCanvas().addEventListener('pointerdown', stopRotation);
    map.getCanvas().addEventListener('webglcontextlost', onUnavailable);
    map.on('error', (event) => {
        // Without the tile index there is no city to draw; single missing tiles are harmless.
        const failure = event as unknown as { sourceId?: string; tile?: unknown };
        if (!ready && failure.sourceId === 'klang' && !failure.tile) { onUnavailable(); }
    });
    map.once('load', () => {
        ready = true;
        onReady();
        preloader.loadWhenIdle(landmarksAtFirst ? klangLandmarks.map((landmark) => landmark.position) : []);
        startRotation();
    });
    showAll(false);
    updateDistance();

    return {
        openPin: (key) => openPin(key),
        fitPins() {
            if (!monitoring.length) { return; }
            const bounds = new LngLatBounds();
            monitoring.forEach(({ marker }) => bounds.extend(marker.getLngLat()));
            stopRotation();
            map.fitBounds(bounds, { pitch: map.getPitch(), bearing: map.getBearing(), padding: 60, maxZoom: 15, duration: 1400 });
        },
        showOverlays(overlays) {
            const kept = new Set(overlays.map(({ key }) => key));
            for (const overlay of shownOverlays) {
                overlayLayers(overlay).forEach(({ layer }) => map.removeLayer(layer.id));
                if (!kept.has(overlay.key)) { map.removeSource(overlaySource(overlay.key)); }
            }
            // Open details stay only while their exact record is still shown.
            if (openOverlay) {
                const { key, feature } = openOverlay;
                const features = overlays.find((overlay) => overlay.key === key)?.features ?? [];
                const record = JSON.stringify(feature);
                if (!features.includes(feature) && !features.some((candidate) => JSON.stringify(candidate) === record)) { closePopup(); }
            }
            shownOverlays = overlays;
            for (const overlay of overlays) {
                // The map hands back clipped copies on a click, so each one carries the place of its original.
                const data = { type: 'FeatureCollection' as const, features: overlay.features.map(({ geometry }, index) => ({ type: 'Feature' as const, geometry, properties: { index } })) };
                const source = map.getSource<GeoJSONSource>(overlaySource(overlay.key));
                if (source) { source.setData(data); } else { map.addSource(overlaySource(overlay.key), { type: 'geojson', data }); }
                overlayLayers(overlay).forEach(({ onGround, layer }) => map.addLayer(layer, onGround ? 'selected-lines' : undefined));
            }
        },
        showPins(pins) {
            const open = pins.find(({ key }) => key === openKey);
            if (openKey && !open) { closePopup(); }
            // Refreshed records keep their button, so focus and the open popup survive.
            const previous = [...monitoring];
            monitoring = pins.map((pin) => {
                const index = previous.findIndex((entry) => entry.pin.key === pin.key);
                const marker = index < 0 ? createMonitoringMarker(pin) : previous.splice(index, 1)[0].marker;
                const element = marker.getElement();
                element.title = pin.label;
                element.setAttribute('aria-label', pin.label);
                element.style.setProperty('--monitoring-pin-color', pin.color);
                marker.setLngLat([pin.longitude, pin.latitude]);
                return { pin, marker };
            });
            previous.forEach(({ marker }) => marker.remove());
            if (open) { refreshPopup(open); }
        },
        setGeography(data) {
            const only = (kind: MapFeature['properties']['kind']) => ({ type: 'FeatureCollection' as const, features: data.features.filter((feature) => feature.properties.kind === kind) });
            map.getSource<GeoJSONSource>('boundary')?.setData(only('boundary'));
            map.getSource<GeoJSONSource>('places')?.setData(only('place'));
        },
        showAll: () => { stopRotation(); showAll(); },
        selectFeatures(features) {
            stopRotation();
            closePopup();
            setSelection(features);
            const bounds = new LngLatBounds();
            features.forEach(({ geometry }) => { if ('coordinates' in geometry) { eachPosition(geometry.coordinates, ([lng, lat]) => bounds.extend([lng, lat])); } });
            map.fitBounds(bounds, { pitch: map.getPitch(), bearing: map.getBearing(), padding: { top: 90, right: 60, bottom: 90, left: 60 }, maxZoom: 15.5, duration: 1400 });
        },
        selectPoint(latitude, longitude, label) {
            setSelection([{ type: 'Feature', geometry: { type: 'Point', coordinates: [longitude, latitude] }, properties: { kind: 'place', name: label, osm_id: '' } }]);
            flyTo([longitude, latitude], 15.5);
            openPopup([longitude, latitude], textPopup(label));
        },
        contains: (latitude, longitude) => district.contains([longitude, latitude]),
        setLayer(layer, visible) {
            if (layer === 'landmark') {
                landmarks.forEach(({ element }) => { element.hidden = !visible; });
                if (!visible && landmarks.some(({ element }) => element.classList.contains('is-active'))) { closePopup(); }
                return;
            }
            layerIds[layer].filter((id) => map.getLayer(id)).forEach((id) => map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none'));
            // Rivers and canals share a layer with the sea, which always stays.
            if (layer === 'water') { map.setFilter('water', visible ? null : ['==', ['get', 'class'], 'ocean']); }
        },
        setRotating(next) {
            rotating = next;
            startRotation();
        },
        destroy() {
            destroyed = true;
            preloader.stop();
            cancelAnimationFrame(frame);
            map.getCanvas().removeEventListener('webglcontextlost', onUnavailable);
            closePopup();
            map.remove();
        },
    };
}
