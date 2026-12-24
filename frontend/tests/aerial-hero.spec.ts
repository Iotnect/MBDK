import { expect, test, type Page } from '@playwright/test';

const hero = (page: Page) => page.locator('[data-map-state]');
const landmarks = (page: Page) => page.getByRole('group', { name: 'Mercu tanda Klang' });
const pinPosition = (page: Page) => page.locator('.klang-pin[data-landmark="jambatan-kota"]').evaluate((pin) => (pin as HTMLElement).style.transform);

test.beforeEach(async ({ page }) => {
    await page.route('https://tiles.openfreemap.org/**', (route) => route.request().url().endsWith('/planet')
        ? route.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } })
        : route.fulfill({ status: 204 }));
});

test('the aerial map keeps moving until it is paused', async ({ page }) => {
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    expect((await page.locator('.klang-aerial canvas').boundingBox())!.height).toBeGreaterThan(400);

    const start = await pinPosition(page);
    await expect.poll(() => pinPosition(page)).not.toBe(start);

    await page.getByRole('button', { name: 'Jeda pergerakan peta' }).click();
    await page.waitForTimeout(200);
    const paused = await pinPosition(page);
    await page.waitForTimeout(600);
    expect(await pinPosition(page)).toBe(paused);

    await page.getByRole('button', { name: 'Mainkan pergerakan peta' }).click();
    await expect.poll(() => pinPosition(page)).not.toBe(paused);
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

test('pausing during a flight stops the camera at once', async ({ page }) => {
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    await landmarks(page).getByRole('button', { name: 'Pulau Ketam' }).click();
    await page.getByRole('button', { name: 'Jeda pergerakan peta' }).click();
    await page.waitForTimeout(200);
    const paused = await pinPosition(page);
    await page.waitForTimeout(600);
    expect(await pinPosition(page)).toBe(paused);

    await landmarks(page).getByRole('button', { name: 'Jambatan Kota' }).click();
    await expect.poll(() => pinPosition(page)).not.toBe(paused);
    await expect(page.getByRole('button', { name: 'Mainkan pergerakan peta' })).toBeVisible();
});

test('reduced motion starts paused and jumps straight to a landmark', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Mainkan pergerakan peta' })).toBeVisible();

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

test('choices made while the map is still loading are kept', async ({ page }) => {
    const release = await holdMapModule(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Jeda pergerakan peta' }).click();
    await landmarks(page).getByRole('button', { name: 'Jambatan Kota' }).click();
    await expect(hero(page)).toContainText('Jambatan dua tingkat pertama di Malaysia.');
    release();

    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    await expect(page.locator('.klang-pin.is-active')).toHaveAttribute('data-landmark', 'jambatan-kota');
    await expect(page.getByRole('button', { name: 'Mainkan pergerakan peta' })).toBeVisible();
});

test('pausing before the map loads keeps it still', async ({ page }) => {
    const release = await holdMapModule(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Jeda pergerakan peta' }).click();
    release();

    await expect(hero(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const start = await pinPosition(page);
    await page.waitForTimeout(800);
    expect(await pinPosition(page)).toBe(start);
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

test('a paused overview is framed again when the window narrows', async ({ page }) => {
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
    await expect(page.getByRole('button', { name: 'Mainkan pergerakan peta' })).toBeVisible();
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
