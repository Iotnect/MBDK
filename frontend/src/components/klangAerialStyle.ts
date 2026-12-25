import { setWorkerCount, setWorkerUrl, type ExpressionSpecification, type FilterSpecification, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { KlangLandmark } from '../data/klangLandmarks';

setWorkerUrl(workerUrl);
/** Buildings are prepared off the main thread; one worker, the default, leaves them seconds behind the camera. */
setWorkerCount(Math.max(1, Math.min(3, Math.floor((navigator.hardwareConcurrency || 2) / 2))));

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

/** The dark aerial look shared by the homepage hero and the interactive map. */
export const aerialStyle: StyleSpecification = {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
        klang: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
        // The same tiles, kept apart so klangStandingCity can take over the buildings near the landmarks.
        outskirts: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    },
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
        { id: 'buildings', type: 'fill-extrusion', source: 'outskirts', 'source-layer': 'building', minzoom: 13, filter: visibleBuilding, paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5], 0, '#a3b8b4', 12, '#d3cdb8', 40, '#f3dcae'], 'fill-extrusion-height': risingFromGround('render_height', 5), 'fill-extrusion-base': risingFromGround('render_min_height', 0), 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true } },
        { id: 'water-names', type: 'symbol', source: 'klang', 'source-layer': 'waterway', minzoom: 12, filter: ['==', ['get', 'class'], 'river'], layout: { 'symbol-placement': 'line', 'symbol-spacing': 500, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Italic'], 'text-size': 14, 'text-letter-spacing': 0.08 }, paint: { 'text-color': '#b9dcdc', 'text-halo-color': '#1f4f58', 'text-halo-width': 1.2 } },
    ],
};

const pinIcons = {
    ship: '<path d="M12 10.2V14M12 2v3M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6M19.4 20A11.6 11.6 0 0 0 21 14l-8.2-3.6a2 2 0 0 0-1.6 0L3 14a11.6 11.6 0 0 0 2.8 7.8M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
    shop: '<path d="M4 10v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9M3 9l2-5h14l2 5M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 20v-5h6v5"/>',
};

export function createLandmarkPin(landmark: KlangLandmark, tag: 'div' | 'button', onSelect: () => void): HTMLElement {
    const pin = document.createElement(tag);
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
