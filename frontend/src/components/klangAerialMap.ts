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
const BUILDING_SCALE = 1.5;

const stops: CameraStop[] = [klangOverview, ...klangLandmarks];

const visibleBuilding: ExpressionSpecification = ['!=', ['get', 'hide_3d'], true];
const buildingHeight: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 13, 0, 14, ['*', ['coalesce', ['get', 'render_height'], 5], BUILDING_SCALE]];
const buildingBase: ExpressionSpecification = ['*', ['coalesce', ['get', 'render_min_height'], 0], BUILDING_SCALE];

function roadWidth(base: number): ExpressionSpecification {
    return ['interpolate', ['exponential', 1.5], ['zoom'], 10, base * 0.35, 14, base, 18, base * 9];
}

const majorRoads: FilterSpecification = ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], true, false];
const minorRoads: FilterSpecification = ['match', ['get', 'class'], ['secondary', 'tertiary', 'minor', 'service'], true, false];

const style: StyleSpecification = {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { klang: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    light: { anchor: 'map', position: [1.4, 215, 42], color: '#ffe9c9', intensity: 0.42 },
    layers: [
        { id: 'land', type: 'background', paint: { 'background-color': '#16292d' } },
        { id: 'built-up', type: 'fill', source: 'klang', 'source-layer': 'landuse', filter: ['match', ['get', 'class'], ['residential', 'commercial', 'industrial', 'retail'], true, false], paint: { 'fill-color': ['match', ['get', 'class'], 'industrial', '#2c4346', '#1c3236'] } },
        { id: 'green', type: 'fill', source: 'klang', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'grass', 'wetland', 'farmland'], true, false], paint: { 'fill-color': '#1d3b35', 'fill-opacity': 0.75 } },
        { id: 'park', type: 'fill', source: 'klang', 'source-layer': 'park', paint: { 'fill-color': '#21443a', 'fill-opacity': 0.6 } },
        { id: 'water', type: 'fill', source: 'klang', 'source-layer': 'water', paint: { 'fill-color': '#2b6670' } },
        { id: 'pier', type: 'fill', source: 'klang', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'pier'], paint: { 'fill-color': '#8b9d99' } },
        { id: 'waterway', type: 'line', source: 'klang', 'source-layer': 'waterway', paint: { 'line-color': '#2b6670', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 17, 5] } },
        { id: 'ferry', type: 'line', source: 'klang', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'ferry'], paint: { 'line-color': '#a8cfd0', 'line-opacity': 0.55, 'line-width': 1.4, 'line-dasharray': [3, 3] } },
        { id: 'minor-roads', type: 'line', source: 'klang', 'source-layer': 'transportation', minzoom: 11.5, filter: minorRoads, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#48605f', 'line-width': roadWidth(1), 'line-opacity': 0.75 } },
        { id: 'rail', type: 'line', source: 'klang', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': '#7d8f8c', 'line-width': 1, 'line-opacity': 0.55 } },
        { id: 'major-roads-glow', type: 'line', source: 'klang', 'source-layer': 'transportation', filter: majorRoads, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#d8b27a', 'line-width': roadWidth(6), 'line-blur': 6, 'line-opacity': 0.16 } },
        { id: 'major-roads', type: 'line', source: 'klang', 'source-layer': 'transportation', filter: majorRoads, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#c4a679', 'line-width': roadWidth(1.7), 'line-opacity': 0.8 } },
        { id: 'buildings', type: 'fill-extrusion', source: 'klang', 'source-layer': 'building', minzoom: 13, filter: visibleBuilding, paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5], 0, '#8b9d99', 25, '#a9b3aa', 80, '#cfcdbd'], 'fill-extrusion-height': buildingHeight, 'fill-extrusion-base': buildingBase, 'fill-extrusion-opacity': 0.94, 'fill-extrusion-vertical-gradient': true } },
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
const poseOf = (stop: CameraStop): Pose => ({ lng: stop.position[0], lat: stop.position[1], zoom: stop.zoom, pitch: stop.pitch });

/** Shifts the focal point away from the headline: to the right on wide screens, downwards on narrow ones. */
function cameraPadding(container: HTMLElement) {
    const { clientWidth: width, clientHeight: height } = container;
    return width >= 1024
        ? { top: height * 0.2, right: 0, bottom: 0, left: width * 0.42 }
        : { top: height * 0.34, right: 0, bottom: 0, left: 0 };
}

export function createKlangAerialMap({ container, playing: initiallyPlaying, reducedMotion, onStop, onReady, onError }: AerialMapOptions): AerialMap {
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
        map.jumpTo({ center: [pose.lng, pose.lat], zoom: pose.zoom, pitch: pose.pitch, bearing, padding: cameraPadding(container) });
        container.classList.toggle('klang-aerial--far', pose.zoom < 13);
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

    map.on('resize', applyPose);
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
