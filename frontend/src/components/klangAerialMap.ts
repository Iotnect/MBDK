import { Map as MapLibreMap, Marker, type VectorTileSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { klangLandmarks, klangOverview, type CameraStop } from '../data/klangLandmarks';
import { aerialStyle, createLandmarkPin } from './klangAerialStyle';
import { createCityPreloader } from './klangCityPreloader';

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
    reducedMotion: boolean;
    onStop: (id: string) => void;
    onReady: () => void;
    onError: () => void;
}

export interface AerialMap {
    goTo: (id: string) => void;
    destroy: () => void;
}

const DEGREES_PER_SECOND = 1.5;
const DWELL_SECONDS = 9;
const PUSH_IN_PER_SECOND = 0.018;

const stops: CameraStop[] = [klangOverview, ...klangLandmarks];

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

export function createKlangAerialMap({ container, mapWindow, reducedMotion, onStop, onReady, onError }: AerialMapOptions): AerialMap {
    const map = new MapLibreMap({
        container,
        style: aerialStyle,
        interactive: false,
        attributionControl: false,
        center: klangOverview.position,
        zoom: klangOverview.zoom,
        pitch: klangOverview.pitch,
        bearing: -18,
        pixelRatio: Math.min(window.devicePixelRatio, 1.5),
        fadeDuration: 0,
        // Four levels above the most detailed tiles; any higher and the map cuts and rebuilds them on the way down.
        maxZoom: 18,
        maxTileCacheZoomLevels: 16,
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

    const preloader = createCityPreloader(map);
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
        const element = createLandmarkPin(landmark, 'div', () => goTo(landmark.id));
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

    function beginStop(index: number, chosen = false): void {
        stopIndex = index;
        const target = stops[index];
        from = { ...pose };
        elapsed = 0;
        const kilometres = Math.hypot((target.position[0] - from.lng) * 111, (target.position[1] - from.lat) * 111);
        // The tour glides; a visitor who asked for a place should not have to wait for it.
        travelSeconds = chosen ? Math.min(3.2, 2 + kilometres * 0.1) : Math.min(11, 4.5 + kilometres * 0.45);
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
        if (dwell >= DWELL_SECONDS) { beginStop((stopIndex + 1) % stops.length); }
    }

    const shouldRun = () => ready && !destroyed && onScreen && !document.hidden && !reducedMotion;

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
        preloader.load(stops[index].position);
        beginStop(index, true);
        if (reducedMotion) {
            travelSeconds = 0;
            pose = poseOf(stops[index]);
            applyPose();
            return;
        }
        wake();
    }

    const visibility = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        wake();
    });
    visibility.observe(container);
    document.addEventListener('visibilitychange', wake);

    map.on('resize', refit);
    map.once('style.load', () => {
        // One preparation serves every close zoom: only the river names would gain from another.
        const ground = map.getSource<VectorTileSource>('klang');
        if (ground) { ground.reparseOverscaled = false; }
    });
    map.once('load', () => {
        ready = true;
        onReady();
        preloader.loadWhenIdle(klangLandmarks.map((landmark) => landmark.position));
        wake();
    });
    map.getCanvas().addEventListener('webglcontextlost', onError);
    applyPose();

    return {
        goTo,
        destroy() {
            destroyed = true;
            preloader.stop();
            cancelAnimationFrame(frame);
            visibility.disconnect();
            document.removeEventListener('visibilitychange', wake);
            map.getCanvas().removeEventListener('webglcontextlost', onError);
            map.remove();
        },
    };
}
