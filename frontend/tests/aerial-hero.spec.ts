import { expect, test, type Page } from '@playwright/test';

const hero = (page: Page) => page.locator('[data-map-state]');
const landmarks = (page: Page) => page.getByRole('group', { name: 'Mercu tanda Klang' });
const pinPosition = (page: Page) => page.locator('.klang-pin[data-landmark="jambatan-kota"]').evaluate((pin) => (pin as HTMLElement).style.transform);

test.beforeEach(async ({ page }) => {
    await page.route('https://tiles.openfreemap.org/**', (route) => route.request().url().endsWith('/planet')
        ? route.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } })
        : route.fulfill({ status: 204 }));
});

test('the aerial map keeps moving on its own', async ({ page }) => {
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    expect((await page.locator('.klang-aerial canvas').boundingBox())!.height).toBeGreaterThan(400);

    const start = await pinPosition(page);
    await expect.poll(() => pinPosition(page)).not.toBe(start);

    await expect(hero(page).getByRole('button', { name: /pergerakan peta/ })).toHaveCount(0);
});

test('choosing a landmark shows its details and flies there', async ({ page }) => {
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });

    const bridge = landmarks(page).getByRole('button', { name: 'Jambatan Kota' });
    await bridge.click();
    await expect(bridge).toHaveAttribute('aria-pressed', 'true');
    await expect(hero(page)).toContainText('Jambatan dua tingkat pertama di Malaysia.');
    await expect(hero(page).getByRole('link', { name: 'Chareinity, CC0' })).toHaveAttribute('href', /commons\.wikimedia\.org/);
    await expect(page.locator('.klang-pin.is-active')).toHaveAttribute('data-landmark', 'jambatan-kota');
});

test('reduced motion keeps the map still and jumps straight to a landmark', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });

    const start = await pinPosition(page);
    await page.waitForTimeout(600);
    expect(await pinPosition(page)).toBe(start);

    await landmarks(page).getByRole('button', { name: 'Jambatan Kota' }).click();
    const arrived = await pinPosition(page);
    expect(arrived).not.toBe(start);
    await page.waitForTimeout(600);
    expect(await pinPosition(page)).toBe(arrived);
});

test('browsers without WebGL get the drawn map and working links', async ({ page }) => {
    await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
            return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...rest]);
        } as typeof original;
    });
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'unavailable', { timeout: 20000 });
    await expect(page.getByRole('img', { name: /laluan utama Klang/ })).toBeVisible();
    await expect(landmarks(page)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Peta Interaktif Klang' })).toBeVisible();
});

/** Holds the lazy map module until the returned function is called. */
async function holdMapModule(page: Page): Promise<() => void> {
    let release = () => {};
    const released = new Promise<void>((resolve) => { release = resolve; });
    await page.route(/klangAerialMap[^/]*\.(ts|js)/, async (route) => {
        await released;
        await route.continue();
    });
    return release;
}

test('a landmark chosen while the map is still loading is kept', async ({ page }) => {
    const release = await holdMapModule(page);
    await page.goto('/');
    await landmarks(page).getByRole('button', { name: 'Jambatan Kota' }).click();
    await expect(hero(page)).toContainText('Jambatan dua tingkat pertama di Malaysia.');
    release();

    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    await expect(page.locator('.klang-pin.is-active')).toHaveAttribute('data-landmark', 'jambatan-kota');
});

test('a stalled map download falls back and a late arrival does not revive it', async ({ page }) => {
    await page.clock.install();
    const release = await holdMapModule(page);
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'loading');
    await page.clock.runFor(21_000);
    await expect(hero(page)).toHaveAttribute('data-map-state', 'unavailable');
    await expect(page.getByRole('img', { name: /laluan utama Klang/ })).toBeVisible();

    const arrived = page.waitForResponse(/klangAerialMap[^/]*\.(ts|js)/);
    release();
    await arrived;
    await page.clock.runFor(1_000);
    await expect(hero(page)).toHaveAttribute('data-map-state', 'unavailable');
    await expect(page.locator('.maplibregl-canvas')).toHaveCount(0);
});

test('a still overview is framed again when the window narrows', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    await page.setViewportSize({ width: 390, height: 900 });

    for (const id of ['pulau-ketam', 'pelabuhan-klang', 'jambatan-kota']) {
        await expect.poll(async () => {
            const badge = (await page.locator(`.klang-pin[data-landmark="${id}"] .klang-pin__badge`).boundingBox())!;
            return badge.x >= 0 && badge.x + badge.width <= 390;
        }).toBe(true);
    }
});

test('photos shown in the overview are credited', async ({ page }) => {
    await page.goto('/');
    await expect(hero(page).getByRole('link', { name: 'Pescov, CC BY-SA 3.0' })).toHaveAttribute('href', /High_Tide_Pulau_Ketam/);
    await expect(hero(page).getByRole('link', { name: 'Chareinity, CC0' })).toHaveAttribute('href', /Kota_Bridge/);
});

test('the site header lies over the map without covering the hero content', async ({ page }) => {
    for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/');
        const header = (await page.getByRole('banner').boundingBox())!;
        const map = (await hero(page).boundingBox())!;
        const intro = (await hero(page).getByText('Bandar Diraja sejak 2024').boundingBox())!;
        const figures = (await page.getByRole('region', { name: 'Statistik penduduk' }).boundingBox())!;
        expect(map.y).toBe(0);
        expect(intro.y).toBeGreaterThanOrEqual(header.y + header.height);
        expect(figures.y).toBeGreaterThanOrEqual(header.y + header.height);
    }
});

test('the city around the landmarks is downloaded before anyone asks for it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const tiles = new Set<string>();
    page.on('request', (request) => {
        const tile = request.url().match(/\/test\/(14\/\d+\/\d+)\.pbf$/);
        if (tile) { tiles.add(tile[1]); }
    });
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    // The detailed tiles holding Istana Alam Shah, Pelabuhan Klang and Pulau Ketam.
    for (const tile of ['14/12809/8053', '14/12802/8058', '14/12800/8054']) {
        await expect.poll(() => tiles.has(tile), { timeout: 10000 }).toBe(true);
    }
});

/** Share of building-coloured pixels right of the headline, or at the top of a phone once a landmark button is in view. The mocked tiles are empty, so only the ready-made buildings count. */
async function buildingShare(page: Page): Promise<number> {
    const { width, height } = page.viewportSize()!;
    const clip = width >= 1024 ? { x: width * 0.6, y: height * 0.4, width: width * 0.4, height: height * 0.45 } : { x: 0, y: 0, width, height: height * 0.22 };
    const image = (await page.screenshot({ clip, style: '.klang-pin, header, .portal-hero > :not([aria-hidden]) { visibility: hidden !important }' })).toString('base64');
    return page.evaluate(async (data) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        const { data: pixels } = context.getImageData(0, 0, bitmap.width, bitmap.height);
        let count = 0;
        for (let index = 0; index < pixels.length; index += 4) {
            const [red, green, blue] = pixels.subarray(index, index + 3);
            if (red > 115 && green > 110 && blue > 90 && Math.abs(red - green) < 30 && red < 225) { count += 1; }
        }
        return count / (pixels.length / 4);
    }, image);
}

test('landmark buildings stay up while the map has no tiles to draw them from', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const file = page.waitForResponse(/landmarks\/buildings\.bin$/);
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    expect(await (await file).finished()).toBeNull();
    for (const name of ['Little India', 'Pulau Ketam', 'Jambatan Kota']) {
        await landmarks(page).getByRole('button', { name }).click();
        await expect.poll(() => buildingShare(page), { timeout: 5000 }).toBeGreaterThan(0.03);
    }
});

test('the aerial map carries on when the ready-made buildings cannot be used', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // What the live site answers for a missing file.
    const file = page.waitForRequest(/landmarks\/buildings\.bin$/);
    await page.route('**/landmarks/buildings.bin', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    await file;
    await landmarks(page).getByRole('button', { name: 'Little India' }).click();
    const start = await pinPosition(page);
    await expect.poll(() => pinPosition(page)).not.toBe(start);
    expect(await buildingShare(page)).toBeLessThan(0.02);
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready');
    expect(errors).toEqual([]);
});

/** A vector tile filled by one building. */
function buildingTile(): Buffer {
    const varint = (value: number): number[] => value > 127 ? [(value & 127) | 128, ...varint(value >> 7)] : [value];
    const field = (tag: number, bytes: number[]) => [(tag << 3) | 2, ...varint(bytes.length), ...bytes];
    const outline = [9, 20, 20, 26, 8152, 0, 0, 8152, 8151, 0, 15].flatMap(varint);
    const layer = [...field(1, [...Buffer.from('building')]), ...field(2, [24, 3, ...field(4, outline)]), 40, ...varint(4096), 120, 2];
    return Buffer.from(field(3, layer));
}

for (const refusal of ['shader', 'allocation', 'upload'] as const) {
    test(`the map keeps its own buildings when the graphics card refuses the ready-made ones (${refusal})`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.addInitScript((kind) => {
            const gl = WebGL2RenderingContext.prototype;
            const { getProgramParameter, createBuffer, bufferData, getError } = gl;
            // Our two programs are linked right before our buffers are created and filled.
            let linked = 0;
            let refused = false;
            gl.getProgramParameter = function (program, name) {
                if (name !== this.LINK_STATUS || !this.getUniformLocation(program, 'u_presence')) { return getProgramParameter.call(this, program, name); }
                linked += 1;
                return kind === 'shader' ? false : getProgramParameter.call(this, program, name);
            };
            gl.createBuffer = function () {
                if (kind === 'allocation' && linked === 2 && !refused) { refused = true; return null as unknown as WebGLBuffer; }
                return createBuffer.call(this);
            };
            gl.bufferData = function (this: WebGL2RenderingContext, ...args: unknown[]) {
                if (kind === 'upload' && linked === 2 && !refused) { refused = true; Object.assign(window, { outOfMemory: true }); return; }
                (bufferData as (...values: unknown[]) => void).apply(this, args);
            } as typeof gl.bufferData;
            gl.getError = function () {
                const state = window as unknown as { outOfMemory?: boolean };
                if (state.outOfMemory) { state.outOfMemory = false; return this.OUT_OF_MEMORY; }
                return getError.call(this);
            };
        }, refusal);
        await page.route('https://tiles.openfreemap.org/test/**', (route) => route.fulfill({ contentType: 'application/x-protobuf', body: buildingTile() }));
        const refused = page.waitForEvent('console', (message) => message.text().includes('Buildings:'));
        await page.goto('/');
        await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
        await refused;
        for (const name of ['Little India', 'Pulau Ketam', 'Little India']) {
            await landmarks(page).getByRole('button', { name }).click();
            await page.waitForTimeout(1500);
            expect(await buildingShare(page)).toBeGreaterThan(0.1);
        }
    });
}

test('a chosen landmark is reached within a few seconds', async ({ page }) => {
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    await landmarks(page).getByRole('button', { name: 'Istana Alam Shah' }).click();
    const pin = page.locator('.klang-pin[data-landmark="istana-alam-shah"]');
    await page.waitForTimeout(3600);
    const position = () => pin.evaluate((element) => { const box = element.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.bottom }; });
    const arrived = await position();
    await page.waitForTimeout(700);
    const later = await position();
    expect(Math.hypot(later.x - arrived.x, later.y - arrived.y)).toBeLessThan(3);
});

test('a landmark chosen before the map loads has its city downloaded first, even on a slow connection', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '3g' } });
        // Only the preloader fetches tiles from the page itself; the map uses its workers.
        const log: string[] = [];
        Object.assign(window, { preloaded: log });
        const original = window.fetch;
        window.fetch = (input, init) => {
            const tile = String(input).match(/\/test\/(14\/\d+\/\d+)\.pbf$/);
            if (tile) { log.push(tile[1]); }
            return original(input, init);
        };
    });
    let releaseIndex = () => {};
    const indexReleased = new Promise<void>((resolve) => { releaseIndex = resolve; });
    await page.route('https://tiles.openfreemap.org/planet', async (route) => {
        await indexReleased;
        await route.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } });
    });
    const index = page.waitForRequest('https://tiles.openfreemap.org/planet');
    await page.goto('/');
    await index;
    await landmarks(page).getByRole('button', { name: 'Pulau Ketam' }).click();
    releaseIndex();

    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const preloaded = () => page.evaluate(() => (window as unknown as { preloaded: string[] }).preloaded);
    await expect.poll(async () => (await preloaded()).length).toBe(25);
    await page.waitForTimeout(2000);
    const tiles = await preloaded();
    expect(tiles).toHaveLength(25);
    expect(tiles[0]).toBe('14/12798/8052');
    expect(tiles).toContain('14/12800/8054');
});
