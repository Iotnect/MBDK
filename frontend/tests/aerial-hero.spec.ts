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
