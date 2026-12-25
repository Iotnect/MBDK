/**
 * Pre-builds the 3D buildings around the landmarks into public/landmarks/buildings.bin, so the maps can
 * keep them on the graphics card instead of preparing them again on every flight.
 *
 * Run `node build-landmark-buildings.mjs` to refresh the file from the latest OpenStreetMap data.
 * It uses the tile and triangulation packages that ship with maplibre-gl.
 * src/components/klangStandingCity.ts reads the result; change both together.
 */
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { VectorTile, classifyRings } from '@mapbox/vector-tile';
import earcut from 'earcut';
import { PbfReader } from 'pbf';

/** Inclusive zoom 13 tile ranges: the town centre, Pelabuhan Klang and Pulau Ketam. */
const AREAS = [
    { x: [6403, 6405], y: [4025, 4027] },
    { x: [6400, 6401], y: [4028, 4029] },
    { x: [6399, 6400], y: [4026, 4027] },
];
const range = ([from, to]) => Array.from({ length: (to - from + 1) * 2 }, (_, index) => from * 2 + index);
const tiles = AREAS.flatMap(({ x, y }) => range(x).flatMap((column) => range(y).map((row) => [column, row])));

/** Buildings cut at the tile edge continue in the next tile, so the cut needs no wall. */
const outside = (from, to) => (from < 0 && to < 0) || (from > 4096 && to > 4096);

function meshOf(layer) {
    const points = [];
    const roofs = [];
    for (let index = 0; index < (layer?.length ?? 0); index += 1) {
        const feature = layer.feature(index);
        if (feature.properties.hide_3d) { continue; }
        const height = Math.min(255, Math.round(feature.properties.render_height ?? 5));
        const base = Math.min(255, Math.round(feature.properties.render_min_height ?? 0));
        for (const polygon of classifyRings(feature.loadGeometry())) {
            const flat = [];
            const holes = [];
            const pointOf = [];
            polygon.forEach((ring, ringIndex) => {
                if (ringIndex) { holes.push(flat.length / 2); }
                ring.forEach((point, pointIndex) => {
                    const last = pointIndex === ring.length - 1;
                    if (!last) { flat.push(point.x, point.y); pointOf.push(points.length); }
                    const next = ring[pointIndex + 1];
                    const wall = !last && !outside(point.x, next.x) && !outside(point.y, next.y);
                    points.push([point.x, point.y, height, base, wall ? 1 : 0]);
                });
            });
            roofs.push(...earcut(flat, holes).map((vertex) => pointOf[vertex]));
        }
    }
    if (points.length > 65536) { throw new Error('Too many corners in one tile for 16-bit indices.'); }
    return { points, roofs };
}

const index = await (await fetch('https://tiles.openfreemap.org/planet')).json();
const meshes = await Promise.all(tiles.map(async ([x, y]) => {
    const response = await fetch(index.tiles[0].replace('{z}', 14).replace('{x}', x).replace('{y}', y));
    if (!response.ok) { throw new Error(`Tile 14/${x}/${y}: ${response.status}`); }
    const { layers } = new VectorTile(new PbfReader(new Uint8Array(await response.arrayBuffer())));
    if (layers.building && layers.building.extent !== 4096) { throw new Error('Unexpected tile extent.'); }
    return { x, y, ...meshOf(layers.building) };
}));

/** Differences between neighbours compress far better than the values. */
const differences = (values) => Int16Array.from(values, (value, position) => value - (position ? values[position - 1] : 0));
const parts = [Uint32Array.of(meshes.length, ...meshes.flatMap(({ x, y, points, roofs }) => [x, y, points.length, roofs.length]))];
for (const { points, roofs } of meshes) {
    parts.push(differences(points.map((point) => point[0])), differences(points.map((point) => point[1])), differences(roofs));
}
for (const field of [2, 3, 4]) {
    for (const { points } of meshes) { parts.push(Uint8Array.from(points, (point) => point[field])); }
}
const raw = Buffer.concat(parts.map((part) => Buffer.from(part.buffer, part.byteOffset, part.byteLength)));
const packed = gzipSync(raw, { level: 9 });
await writeFile(new URL('./public/landmarks/buildings.bin', import.meta.url), packed);
const total = (pick) => meshes.reduce((sum, mesh) => sum + pick(mesh).length, 0);
console.log(`${index.tiles[0]}\n${meshes.length} tiles, ${total((mesh) => mesh.points)} corners, ${total((mesh) => mesh.roofs) / 3} roof triangles, ${(packed.length / 1e6).toFixed(2)} MB (${(raw.length / 1e6).toFixed(1)} MB unpacked)`);
