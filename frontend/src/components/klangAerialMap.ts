import { Map as MapLibreMap, Marker, setWorkerUrl, type ExpressionSpecification, type FilterSpecification, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { klangLandmarks, klangOverview, type CameraStop } from '../data/klangLandmarks';

setWorkerUrl(workerUrl);

interface Pose {
    lng: number;
    lat: number;
    zoom: number;
    pitch: number;
}

interface AerialMapOptions {
    container: HTMLElement;
    /** The gap left open for the map on narrow screens. */
    mapWindow: HTMLElement;
    playing: boolean;
    reducedMotion: boolean;
    onStop: (id: string) => void;
    onReady: () => void;
    onError: () => void;
}

export interface AerialMap {
    goTo: (id: string) => void;
    setPlaying: (playing: boolean) => void;
    destroy: () => void;
}

const DEGREES_PER_SECOND = 1.5;
const DWELL_SECONDS = 9;
const PUSH_IN_PER_SECOND = 0.018;

const stops: CameraStop[] = [klangOverview, ...klangLandmarks];

const visibleBuilding: ExpressionSpecification = ['!=', ['get', 'hide_3d'], true];
/** Buildings rise out of the ground as the camera comes down, ending taller than life so they read from the air. */
function risingFromGround(property: 'render_height' | 'render_min_height', fallback: number): ExpressionSpecification {
    const metres: ExpressionSpecification = ['coalesce', ['get', property], fallback];
    return ['interpolate', ['linear'], ['zoom'], 13, 0, 14, ['*', metres, 1.2], 16, ['*', metres, 2.4]];
}

function roadWidth(base: number): ExpressionSpecification {
    return ['interpolate', ['exponential', 1.5], ['zoom'], 10, base * 0.35, 14, base, 18, base * 9];
}

const majorRoads: FilterSpecification = ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], true, false];
const minorRoads: FilterSpecification = ['match', ['get', 'class'], ['secondary', 'tertiary', 'minor', 'service'], true, false];

const style: StyleSpecification = {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { klang: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    light: { anchor: 'map', position: [1.4, 215, 42], color: '#fff0d6', intensity: 0.55 },
    layers: [
        { id: 'land', type: 'background', paint: { 'background-color': '#16292d' } },
        { id: 'built-up', type: 'fill', source: 'klang', 'source-layer': 'landuse', filter: ['match', ['get', 'class'], ['residential', 'commercial', 'industrial', 'retail'], true, false], paint: { 'fill-color': ['match', ['get', 'class'], 'industrial', '#2c4346', '#1c3236'] } },
        { id: 'green', type: 'fill', source: 'klang', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'grass', 'wetland', 'farmland'], true, false], paint: { 'fill-color': '#24513f', 'fill-opacity': 0.8 } },
        { id: 'park', type: 'fill', source: 'klang', 'source-layer': 'park', paint: { 'fill-color': '#2c5f49', 'fill-opacity': 0.7 } },
        { id: 'water', type: 'fill', source: 'klang', 'source-layer': 'water', paint: { 'fill-color': '#2f8794' } },
        { id: 'pier', type: 'fill', source: 'klang', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'pier'], paint: { 'fill-color': '#8b9d99' } },
        { id: 'waterway', type: 'line', source: 'klang', 'source-layer': 'waterway', paint: { 'line-color': '#2f8794', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 17, 5] } },
        { id: 'ferry', type: 'line', source: 'klang', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'ferry'], paint: { 'line-color': '#a8cfd0', 'line-opacity': 0.55, 'line-width': 1.4, 'line-dasharray': [3, 3] } },
        { id: 'minor-roads', type: 'line', source: 'klang', 'source-layer': 'transportation', minzoom: 11.5, filter: minorRoads, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#48605f', 'line-width': roadWidth(1), 'line-opacity': 0.75 } },
        { id: 'rail', type: 'line', source: 'klang', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': '#7d8f8c', 'line-width': 1, 'line-opacity': 0.55 } },
        { id: 'major-roads-glow', type: 'line', source: 'klang', 'source-layer': 'transportation', filter: majorRoads, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#d8b27a', 'line-width': roadWidth(6), 'line-blur': 6, 'line-opacity': 0.26 } },
        { id: 'major-roads', type: 'line', source: 'klang', 'source-layer': 'transportation', filter: majorRoads, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#e6bf82', 'line-width': roadWidth(1.7), 'line-opacity': 0.9 } },
        { id: 'buildings', type: 'fill-extrusion', source: 'klang', 'source-layer': 'building', minzoom: 13, filter: visibleBuilding, paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5], 0, '#a3b8b4', 12, '#d3cdb8', 40, '#f3dcae'], 'fill-extrusion-height': risingFromGround('render_height', 5), 'fill-extrusion-base': risingFromGround('render_min_height', 0), 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true } },
        { id: 'water-names', type: 'symbol', source: 'klang', 'source-layer': 'waterway', minzoom: 12, filter: ['==', ['get', 'class'], 'river'], layout: { 'symbol-placement': 'line', 'symbol-spacing': 500, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Italic'], 'text-size': 14, 'text-letter-spacing': 0.08 }, paint: { 'text-color': '#b9dcdc', 'text-halo-color': '#1f4f58', 'text-halo-width': 1.2 } },
    ],
};

const pinIcons = {
    ship: '<path d="M12 10.2V14M12 2v3M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6M19.4 20A11.6 11.6 0 0 0 21 14l-8.2-3.6a2 2 0 0 0-1.6 0L3 14a11.6 11.6 0 0 0 2.8 7.8M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
    shop: '<path d="M4 10v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9M3 9l2-5h14l2 5M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 20v-5h6v5"/>',
};

function createPin(landmark: (typeof klangLandmarks)[number], onSelect: () => void): HTMLElement {
    const pin = document.createElement('div');
    pin.className = 'klang-pin';
    pin.dataset.landmark = landmark.id;
    if (landmark.district) { pin.dataset.district = ''; }

    const badge = document.createElement('span');
    badge.className = 'klang-pin__badge';
    if (landmark.photo) {
        const image = document.createElement('img');
        image.alt = '';
        image.src = `${import.meta.env.BASE_URL}${landmark.photo.src}`;
        badge.append(image);
    } else if (landmark.icon) {
        badge.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${pinIcons[landmark.icon]}</svg>`;
    }

    const name = document.createElement('span');
    name.className = 'klang-pin__name';
    name.textContent = landmark.name;

    const stem = document.createElement('span');
    stem.className = 'klang-pin__stem';
    pin.append(name, badge, stem);
    pin.addEventListener('click', onSelect);
    return pin;
}

const smootherStep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** Width in pixels that shows the whole district at the overview's own zoom. */
const OVERVIEW_WIDTH = 850;

/** Shifts the focal point away from the text: to the right on wide screens, near the foot of the open gap on narrow ones. */
function cameraPadding(container: HTMLElement, mapWindow: HTMLElement) {
    const { clientWidth: width, clientHeight: height } = container;
    if (width >= 1024) { return { top: height * 0.36, right: 0, bottom: 0, left: width * 0.42 }; }
    const offset = 2 * (mapWindow.offsetTop + mapWindow.offsetHeight * 0.88) - height;
    return { top: Math.max(0, offset), right: 0, bottom: Math.max(0, -offset), left: 0 };
}

export function createKlangAerialMap({ container, mapWindow, playing: initiallyPlaying, reducedMotion, onStop, onReady, onError }: AerialMapOptions): AerialMap {
    const map = new MapLibreMap({
        container,
        style,
        interactive: false,
        attributionControl: false,
        center: klangOverview.position,
        zoom: klangOverview.zoom,
        pitch: klangOverview.pitch,
        bearing: -18,
        pixelRatio: Math.min(window.devicePixelRatio, 1.5),
        fadeDuration: 0,
        canvasContextAttributes: { failIfMajorPerformanceCaveat: true },
    });
    map.getCanvas().tabIndex = -1;
    map.getCanvas().setAttribute('aria-hidden', 'true');

    /** The overview pulls back on narrow screens so the port, island and town all stay in view. */
    function poseOf(stop: CameraStop): Pose {
        const width = container.clientWidth;
        const openWidth = width >= 1024 ? width * 0.58 : width;
        const pullBack = stop.id === klangOverview.id ? Math.min(0, Math.log2(openWidth / OVERVIEW_WIDTH)) : 0;
        return { lng: stop.position[0], lat: stop.position[1], zoom: stop.zoom + pullBack, pitch: stop.pitch };
    }

    let playing = initiallyPlaying;
    /** A landmark was chosen while paused: fly there, then stop. */
    let flyingToChoice = false;
    let onScreen = true;
    let ready = false;
    let destroyed = false;
    let frame = 0;
    let previousTime = 0;
    let bearing = -18;
    let stopIndex = 0;
    let from = poseOf(klangOverview);
    let pose = { ...from };
    let elapsed = 0;
    let travelSeconds = 0;
    let hop = 0;

    const pins = new Map(klangLandmarks.map((landmark) => {
        const element = createPin(landmark, () => goTo(landmark.id));
        new Marker({ element, anchor: 'bottom', opacityWhenCovered: '1' }).setLngLat(landmark.position).addTo(map);
        return [landmark.id, element] as const;
    }));

    function applyPose(): void {
        map.jumpTo({ center: [pose.lng, pose.lat], zoom: pose.zoom, pitch: pose.pitch, bearing, padding: cameraPadding(container, mapWindow) });
        container.classList.toggle('klang-aerial--far', pose.zoom < 13);
    }

    /** The overview's zoom depends on the width, so a camera resting at a stop is framed again after a resize. */
    function refit(): void {
        if (elapsed >= travelSeconds) {
            pose = { ...pose, zoom: poseOf(stops[stopIndex]).zoom + (elapsed - travelSeconds) * PUSH_IN_PER_SECOND };
        }
        applyPose();
    }

    function beginStop(index: number): void {
        stopIndex = index;
        const target = stops[index];
        from = { ...pose };
        elapsed = 0;
        const kilometres = Math.hypot((target.position[0] - from.lng) * 111, (target.position[1] - from.lat) * 111);
        travelSeconds = Math.min(11, 4.5 + kilometres * 0.45);
        hop = Math.max(0, Math.min(from.zoom, target.zoom) - 11.8) * Math.min(1, kilometres / 9);
        pins.forEach((element, id) => element.classList.toggle('is-active', id === target.id));
        onStop(target.id);
    }

    function advance(seconds: number): void {
        elapsed += seconds;
        bearing = (bearing + DEGREES_PER_SECOND * seconds) % 360;
        const target = poseOf(stops[stopIndex]);
        const progress = travelSeconds === 0 ? 1 : Math.min(1, elapsed / travelSeconds);
        const eased = smootherStep(progress);
        const dwell = Math.max(0, elapsed - travelSeconds);
        pose = {
            lng: mix(from.lng, target.lng, eased),
            lat: mix(from.lat, target.lat, eased),
            zoom: mix(from.zoom, target.zoom, eased) - Math.sin(Math.PI * eased) * hop + dwell * PUSH_IN_PER_SECOND,
            pitch: mix(from.pitch, target.pitch, eased),
        };
        applyPose();
        if (progress === 1) { flyingToChoice = false; }
        if (playing && dwell >= DWELL_SECONDS) { beginStop((stopIndex + 1) % stops.length); }
    }

    const shouldRun = () => ready && !destroyed && onScreen && !document.hidden && (playing || flyingToChoice);

    function tick(time: number): void {
        frame = 0;
        if (!shouldRun()) { return; }
        advance(Math.min(0.1, (time - previousTime) / 1000));
        previousTime = time;
        frame = requestAnimationFrame(tick);
    }

    function wake(): void {
        if (frame || !shouldRun()) { return; }
        previousTime = performance.now();
        frame = requestAnimationFrame(tick);
    }

    function goTo(id: string): void {
        const index = stops.findIndex((stop) => stop.id === id);
        if (index < 0) { return; }
        beginStop(index);
        if (reducedMotion && !playing) {
            travelSeconds = 0;
            pose = poseOf(stops[index]);
            applyPose();
            return;
        }
        flyingToChoice = !playing;
        wake();
    }

    const visibility = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        wake();
    });
    visibility.observe(container);
    document.addEventListener('visibilitychange', wake);

    map.on('resize', refit);
    map.once('load', () => {
        ready = true;
        onReady();
        wake();
    });
    map.getCanvas().addEventListener('webglcontextlost', onError);
    applyPose();

    return {
        goTo,
        setPlaying(next) {
            playing = next;
            flyingToChoice = false;
            wake();
        },
        destroy() {
            destroyed = true;
            cancelAnimationFrame(frame);
            visibility.disconnect();
            document.removeEventListener('visibilitychange', wake);
            map.getCanvas().removeEventListener('webglcontextlost', onError);
            map.remove();
        },
    };
}
