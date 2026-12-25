import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap, VectorTileSource } from 'maplibre-gl';

export const CITY_LAYER = 'city-buildings';

/** Zoom of the tiles in buildings.bin, and the size of their grid. */
const TILE_ZOOM = 14;
const TILE_EXTENT = 4096;
/** Bytes per corner: x and y (16 bits each), height, base, whether a wall follows, and one spare. */
const CORNER_BYTES = 8;
/** Below this zoom walls are thinner than a pixel, so only the roofs are drawn. */
const WALL_ZOOM = 12.6;

interface CityTile { x: number; y: number; firstCorner: number; corners: number; firstRoof: number; roofs: number; height: number }
interface CityMesh { tiles: CityTile[]; corners: ArrayBuffer; roofs: Uint16Array<ArrayBuffer> }

/** Unpacks the file written by build-landmark-buildings.mjs. */
async function downloadMesh(signal: AbortSignal): Promise<CityMesh> {
    const response = await fetch(`${import.meta.env.BASE_URL}landmarks/buildings.bin`, { signal, priority: 'low' });
    if (!response.ok || !response.body) { throw new Error(`Buildings: ${response.status}`); }
    const raw = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

    const [count] = new Uint32Array(raw, 0, 1);
    const header = new Uint32Array(raw, 4, count * 4);
    let cornerTotal = 0;
    let roofTotal = 0;
    const tiles = Array.from({ length: count }, (_, index): CityTile => {
        const [x, y, corners, roofs] = header.subarray(index * 4, index * 4 + 4);
        const tile = { x, y, firstCorner: cornerTotal, corners, firstRoof: roofTotal, roofs, height: 0 };
        cornerTotal += corners;
        roofTotal += roofs;
        return tile;
    });

    const packed = new Int16Array(raw, 4 + count * 16, cornerTotal * 2 + roofTotal);
    const bytes = new Uint8Array(raw, packed.byteOffset + packed.byteLength, cornerTotal * 3);
    const corners = new ArrayBuffer(cornerTotal * CORNER_BYTES);
    const positions = new Int16Array(corners);
    const details = new Uint8Array(corners);
    const roofs = new Uint16Array(roofTotal);
    let read = 0;
    for (const tile of tiles) {
        for (const axis of [0, 1]) {
            for (let index = 0, value = 0; index < tile.corners; index += 1) {
                value += packed[read++];
                positions[(tile.firstCorner + index) * 4 + axis] = value;
            }
        }
        for (let index = 0, value = 0; index < tile.roofs; index += 1) {
            value += packed[read++];
            roofs[tile.firstRoof + index] = value;
        }
        for (let index = tile.firstCorner; index < tile.firstCorner + tile.corners; index += 1) {
            for (const field of [0, 1, 2]) { details[index * CORNER_BYTES + 4 + field] = bytes[cornerTotal * field + index]; }
            tile.height = Math.max(tile.height, bytes[index]);
        }
    }
    return { tiles, corners, roofs };
}

/** Colours, light and shading follow the `buildings` layer and `light` of klangAerialStyle. */
const lighting = `
    uniform mat4 u_matrix;
    uniform float u_height;
    uniform float u_presence;
    out vec3 v_color;
    const vec3 LIGHT = vec3(0.5373, -0.7674, 1.0404);
    const vec3 LIGHT_COLOR = vec3(1.0, 0.9412, 0.8392);
    const float INTENSITY = 0.55;
    const vec3 GROUND = vec3(0.1098, 0.1961, 0.2118);

    vec3 lit(float metres, vec3 normal, float gradient) {
        vec3 color = metres < 12.0
            ? mix(vec3(0.6392, 0.7216, 0.7059), vec3(0.8275, 0.8039, 0.7216), metres / 12.0)
            : mix(vec3(0.8275, 0.8039, 0.7216), vec3(0.9529, 0.8627, 0.6824), min(1.0, (metres - 12.0) / 28.0));
        float peak = max(1.0 - dot(color, vec3(0.2126, 0.7152, 0.0722)) + INTENSITY, 1.0);
        float direct = (peak - (1.0 - INTENSITY)) * clamp(dot(normal, LIGHT), 0.0, 1.0);
        vec3 shaded = clamp((color + 0.03) * (1.0 - INTENSITY + direct) * LIGHT_COLOR * gradient, 0.3 * (1.0 - LIGHT_COLOR), vec3(1.0));
        return mix(GROUND, shaded, u_presence);
    }
`;

const roofShader = `#version 300 es
    layout(location = 0) in vec2 a_from;
    layout(location = 2) in vec3 a_details;
    ${lighting}
    void main() {
        gl_Position = u_matrix * vec4(a_from * 2.0, a_details.x * u_height, 1.0);
        v_color = lit(a_details.x, vec3(0.0, 0.0, 1.0), 1.0);
    }`;

/** One wall per corner, running to the next corner of the same building. */
const wallShader = `#version 300 es
    layout(location = 0) in vec2 a_from;
    layout(location = 1) in vec2 a_to;
    layout(location = 2) in vec3 a_details;
    ${lighting}
    void main() {
        if (a_details.z == 0.0 || a_from == a_to) { gl_Position = vec4(-2.0, -2.0, -2.0, 1.0); return; }
        const vec2 CORNERS[6] = vec2[6](vec2(0, 0), vec2(1, 0), vec2(0, 1), vec2(0, 1), vec2(1, 0), vec2(1, 1));
        vec2 corner = CORNERS[gl_VertexID];
        vec2 along = normalize(a_from - a_to);
        float height = a_details.x * u_height;
        float base = a_details.y * u_height;
        gl_Position = u_matrix * vec4(mix(a_from, a_to, corner.x) * 2.0, mix(base, height, corner.y), 1.0);
        float gradient = clamp((corner.y + base) * sqrt(height / 150.0), mix(0.7, 0.98, 1.0 - INTENSITY), 1.0);
        v_color = lit(a_details.x, vec3(-along.y, along.x, 0.0), gradient);
    }`;

const fragmentShader = `#version 300 es
    precision mediump float;
    in vec3 v_color;
    out vec4 color;
    void main() { color = vec4(v_color, 1.0); }`;

interface Program { program: WebGLProgram; matrix: WebGLUniformLocation | null; height: WebGLUniformLocation | null; presence: WebGLUniformLocation | null }

function createProgram(gl: WebGL2RenderingContext, vertexSource: string): Program {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentShader]] as const) {
        const shader = gl.createShader(type);
        if (!shader) { throw new Error('Buildings: no shader'); }
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const reason = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new Error(`Buildings: ${reason || 'shader error'}`);
    }
    const at = (name: string) => gl.getUniformLocation(program, name);
    return { program, matrix: at('u_matrix'), height: at('u_height'), presence: at('u_presence') };
}

const between = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** The `buildings` layer's growth with zoom, except that these never sink fully into the ground. */
function heightScale(zoom: number): number {
    return zoom < 14 ? Math.max(0.6, 1.2 * between(zoom, 13, 14)) : 1.2 + 1.2 * between(zoom, 14, 16);
}

/** Whether every corner of the tile's box lies beyond the same edge of the screen. */
function isOffScreen(matrix: ArrayLike<number>, height: number): boolean {
    const beyond = [0, 0, 0, 0];
    for (let corner = 0; corner < 8; corner += 1) {
        const x = corner & 1 ? TILE_EXTENT * 2 : 0;
        const y = corner & 2 ? TILE_EXTENT * 2 : 0;
        const z = corner & 4 ? height : 0;
        const [clipX, clipY, , clipW] = [0, 1, 2, 3].map((row) => matrix[row] * x + matrix[row + 4] * y + matrix[row + 8] * z + matrix[row + 12]);
        if (clipX < -clipW) { beyond[0] += 1; }
        if (clipX > clipW) { beyond[1] += 1; }
        if (clipY < -clipW) { beyond[2] += 1; }
        if (clipY > clipW) { beyond[3] += 1; }
    }
    return beyond.includes(8);
}

/** Draws the whole mesh from buffers filled once, so no camera movement can make a building come or go. */
function cityLayer(map: MapLibreMap, tiles: CityTile[], mesh: Pick<CityMesh, 'corners' | 'roofs'> | null): CustomLayerInterface & { isReady: () => boolean } {
    let ready = false;
    let roofProgram: Program | null = null;
    let wallProgram: Program | null = null;
    let vertexArray: WebGLVertexArrayObject | null = null;
    let cornerBuffer: WebGLBuffer | null = null;
    let roofBuffer: WebGLBuffer | null = null;

    function pointAt(gl: WebGL2RenderingContext, tile: CityTile, perWall: boolean): void {
        const start = tile.firstCorner * CORNER_BYTES;
        gl.vertexAttribPointer(0, 2, gl.SHORT, false, CORNER_BYTES, start);
        gl.vertexAttribPointer(1, 2, gl.SHORT, false, CORNER_BYTES, start + CORNER_BYTES);
        gl.vertexAttribPointer(2, 3, gl.UNSIGNED_BYTE, false, CORNER_BYTES, start + 4);
        for (const attribute of [0, 1, 2]) { gl.vertexAttribDivisor(attribute, perWall ? 1 : 0); }
    }

    return {
        id: CITY_LAYER,
        type: 'custom',
        renderingMode: '3d',
        isReady: () => ready,
        onAdd(_map, context) {
            const gl = context as WebGL2RenderingContext;
            // MapLibre keeps a layer whose set-up throws, so a failure is reported through `isReady` instead.
            try {
                roofProgram = createProgram(gl, roofShader);
                wallProgram = createProgram(gl, wallShader);
                vertexArray = gl.createVertexArray();
                cornerBuffer = gl.createBuffer();
                roofBuffer = gl.createBuffer();
                if (!mesh || !vertexArray || !cornerBuffer || !roofBuffer) { throw new Error('Buildings: no room on the graphics card'); }
                // WebGL records a refused upload instead of throwing; start from a clean record to recognise our own.
                for (let earlier = 0; earlier < 8 && gl.getError() !== gl.NO_ERROR; earlier += 1) { /* Not ours. */ }
                gl.bindVertexArray(vertexArray);
                gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
                gl.bufferData(gl.ARRAY_BUFFER, mesh.corners, gl.STATIC_DRAW);
                gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, roofBuffer);
                gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.roofs, gl.STATIC_DRAW);
                for (const attribute of [0, 1, 2]) { gl.enableVertexAttribArray(attribute); }
                const problem = gl.getError();
                if (problem !== gl.NO_ERROR) { throw new Error(`Buildings: upload refused (${problem})`); }
                ready = true;
            } catch (error) {
                console.warn(error);
            } finally {
                gl.bindVertexArray(null);
                // The graphics card has its own copy now.
                mesh = null;
            }
        },
        onRemove(_map, context) {
            const gl = context as WebGL2RenderingContext;
            ready = false;
            gl.deleteProgram(roofProgram?.program ?? null);
            gl.deleteProgram(wallProgram?.program ?? null);
            gl.deleteVertexArray(vertexArray);
            gl.deleteBuffer(cornerBuffer);
            gl.deleteBuffer(roofBuffer);
        },
        render(context, { getProjectionData }: CustomRenderMethodInput) {
            const gl = context as WebGL2RenderingContext;
            const zoom = map.getZoom();
            const presence = between(zoom, 10.95, 11.7);
            if (!ready || !roofProgram || !wallProgram || presence === 0) { return; }
            const scale = heightScale(zoom);
            const visible = tiles
                .filter((tile) => tile.corners > 0)
                .map((tile) => ({ tile, matrix: getProjectionData({ tileID: { wrap: 0, canonical: { z: TILE_ZOOM, x: tile.x, y: tile.y } } }).mainMatrix as Float32List }))
                .filter(({ tile, matrix }) => !isOffScreen(matrix, tile.height * scale));
            if (!visible.length) { return; }

            gl.bindVertexArray(vertexArray);
            gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
            gl.disable(gl.CULL_FACE);
            gl.disable(gl.BLEND);
            for (const [{ program, ...uniforms }, walls] of [[roofProgram, false], [wallProgram, true]] as const) {
                if (walls && zoom < WALL_ZOOM) { continue; }
                gl.useProgram(program);
                gl.uniform1f(uniforms.height, scale);
                gl.uniform1f(uniforms.presence, presence);
                for (const { tile, matrix } of visible) {
                    gl.uniformMatrix4fv(uniforms.matrix, false, matrix);
                    pointAt(gl, tile, walls);
                    // The last corner of a tile never starts a wall, and has no next corner to read.
                    if (walls) { gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, tile.corners - 1); }
                    else { gl.drawElements(gl.TRIANGLES, tile.roofs, gl.UNSIGNED_SHORT, tile.firstRoof * 2); }
                }
            }
            gl.bindVertexArray(null);
        },
    };
}

/**
 * Keeps the buildings around the landmarks standing. The map itself drops buildings when the camera pulls
 * back and prepares them again at every zoom level on the way down; these are ready-made and stay put.
 */
export function createStandingCity(map: MapLibreMap, signal: AbortSignal) {
    let requested = false;

    function show(mesh: CityMesh): void {
        const outskirts = map.getSource<VectorTileSource>('outskirts');
        if (signal.aborted || !outskirts || !map.getLayer('buildings')) { return; }
        const { tiles, ...buffers } = mesh;
        const layer = cityLayer(map, tiles, buffers);
        map.addLayer(layer, 'buildings');
        if (!layer.isReady()) {
            // The device will not manage it next time either, so the map keeps drawing its own buildings.
            map.removeLayer(CITY_LAYER);
            return;
        }
        map.setLayoutProperty(CITY_LAYER, 'visibility', map.getLayoutProperty('buildings', 'visibility') ?? 'visible');

        const covered = new Set(tiles.map(({ x, y }) => `${x}/${y}`));
        const hasTile = outskirts.hasTile.bind(outskirts);
        outskirts.hasTile = (tile) => {
            const { x, y, z } = tile.canonical;
            // The mesh covers whole zoom 13 tiles; no coarser tile holds buildings.
            const detail = 2 ** (TILE_ZOOM - z);
            return !(z >= TILE_ZOOM - 1 && covered.has(`${Math.floor(x * detail)}/${Math.floor(y * detail)}`)) && hasTile(tile);
        };
    }

    return {
        /** Safe to call often. Without the file the map keeps drawing its own buildings. */
        raise(): void {
            if (requested) { return; }
            requested = true;
            downloadMesh(signal).then(show).catch((error: unknown) => {
                if (!signal.aborted) { requested = false; console.warn(error); }
            });
        },
    };
}
