import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
    await page.addInitScript(() => {
        localStorage.setItem('mbdk-demo-auth', 'true');
        localStorage.setItem('mbdk-demo-role', 'it');
    });
});

for (const path of ['/dashboard', '/drone']) {
    test(`scrolling over the map and its controls zooms without scrolling the page on ${path}`, async ({ page }) => {
        await page.goto(path);
        const map = page.locator('.klang-map');
        await expect(map.getByRole('textbox')).toBeEnabled({ timeout: 20000 });
        await expect(map.locator('.public-camera-pin')).toHaveCount(0);
        await map.scrollIntoViewIfNeeded();
        const scale = map.locator('.leaflet-control-scale-line');
        const distance = async () => {
            const label = await scale.innerText();
            return parseFloat(label) * (label.includes('km') ? 1000 : 1);
        };
        const scrollPosition = await page.evaluate(() => window.scrollY);
        const originalDistance = await distance();
        const bounds = (await map.boundingBox())!;
        await page.mouse.move(bounds.x + bounds.width * 0.75, bounds.y + bounds.height * 0.6);
        await page.mouse.wheel(0, -240);
        await expect.poll(distance).toBeLessThan(originalDistance);
        expect(await page.evaluate(() => window.scrollY)).toBe(scrollPosition);

        const zoomedDistance = await distance();
        await map.getByRole('button', { name: 'Pilih lapisan peta' }).hover();
        await page.mouse.wheel(0, 240);
        await expect.poll(distance).toBeGreaterThan(zoomedDistance);
        expect(await page.evaluate(() => window.scrollY)).toBe(scrollPosition);

        const outsideScrollPosition = await page.evaluate(() => window.scrollY);
        await page.mouse.move(bounds.x + bounds.width * 0.5, Math.max(1, bounds.y - 10));
        await page.mouse.wheel(0, 240);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(outsideScrollPosition);
    });
}

test('local Klang map supports search, layers, coordinates and road selection when OSM tiles are unavailable', async ({ page }, testInfo) => {
    const externalRequests: string[] = [];
    page.on('request', (request) => {
        if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:5173') && !request.url().startsWith('https://tile.openstreetmap.org/')) { externalRequests.push(request.url()); }
    });
    await page.goto('/dashboard');
    const map = page.locator('.klang-map');
    const search = map.getByRole('textbox', { name: 'Cari lokasi atau koordinat pada peta' });
    await expect(search).toBeEnabled({ timeout: 20000 });
    await expect(map.locator('canvas')).toBeVisible();
    await expect(map.getByRole('link', { name: 'OpenStreetMap contributors' })).toBeVisible();
    await search.fill('Jalan Meru');
    await map.getByRole('button', { name: 'Jalan Meru', exact: true }).click();
    await expect(map.getByRole('status')).toHaveText('Jalan Meru');
    await map.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    await map.getByRole('checkbox', { name: 'Rangkaian jalan' }).uncheck();
    await expect(map.getByRole('checkbox', { name: 'Rangkaian jalan' })).not.toBeChecked();
    await map.getByRole('checkbox', { name: 'Rangkaian jalan' }).check();
    await map.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    await search.fill('3.043, 101.449');
    await search.press('Enter');
    await expect(map.locator('.leaflet-popup-content')).toContainText('3.043, 101.449');
    await search.fill('0, 0');
    await search.press('Enter');
    await expect(map.getByRole('status')).toContainText('di luar liputan');
    await search.fill('zzzznotfound');
    await search.press('Enter');
    await expect(map.getByRole('status')).toContainText('Tiada padanan');
    await map.getByRole('button', { name: 'Papar seluruh daerah Klang' }).click();
    await page.screenshot({ path: testInfo.outputPath('klang-dashboard.png'), fullPage: true });
    await page.goto('/traffic');
    await expect(search).toBeEnabled({ timeout: 20000 });
    await page.getByRole('button', { name: /Jalan Kapar.*Klik untuk lihat/ }).click();
    await expect(map.getByRole('status')).toHaveText('Jalan Kapar');
    await map.getByRole('button', { name: 'Papar seluruh daerah Klang' }).click();
    await page.getByRole('button', { name: /Jalan Kapar.*Klik untuk lihat/ }).click();
    await expect(map.getByRole('status')).toHaveText('Jalan Kapar');
    await expect(page.getByText('Peta asas', { exact: true })).toBeVisible();
    await expect(page.getByText('Tiada data', { exact: true })).toHaveCount(4);
    await page.screenshot({ path: testInfo.outputPath('klang-traffic.png'), fullPage: true });
    await map.screenshot({ path: testInfo.outputPath('klang-map.png') });
    await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
    await page.screenshot({ path: testInfo.outputPath('klang-traffic-light.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(testInfo.project.use.viewport!.width);
    expect(externalRequests).toEqual([]);
});

test('map shows a recoverable error when the local dataset cannot load', async ({ page }) => {
    let fail = true;
    await page.route('**/klang.geojson', (route) => fail ? route.fulfill({ status: 503, body: 'unavailable' }) : route.continue());
    await page.goto('/traffic');
    await expect(page.getByRole('alert')).toContainText('Data peta tidak dapat dimuatkan');
    fail = false;
    await page.getByRole('button', { name: 'Cuba semula' }).click();
    await expect(page.getByRole('textbox', { name: 'Cari lokasi atau koordinat pada peta' })).toBeEnabled({ timeout: 20000 });
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('OSM map stays light while the dashboard theme changes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let tilesAvailable = true;
    const tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==', 'base64');
    await page.route('https://tile.openstreetmap.org/**', (route) => tilesAvailable
        ? route.fulfill({ contentType: 'image/png', body: tile })
        : route.abort());
    let datasetRequests = 0;
    page.on('request', (request) => { if (request.url().endsWith('/klang.geojson')) { datasetRequests++; } });
    await page.goto('/traffic');
    const map = page.locator('.klang-map');
    await expect(map.getByRole('textbox')).toBeEnabled({ timeout: 20000 });
    await expect(map).toHaveClass(/has-osm-tiles/);
    await page.getByRole('button', { name: /Jalan Kapar.*Klik untuk lihat/ }).click();
    await expect(map.getByRole('status')).toHaveText('Jalan Kapar');
    await expect(map.locator('.leaflet-zoom-anim')).toHaveCount(0);
    const canvas = map.locator('canvas');
    const lightPixels = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
    const position = await map.locator('.leaflet-map-pane').getAttribute('style');

    for (const [theme, nextTheme] of [['dark', 'light'], ['light', 'dark'], ['dark', null]] as const) {
        await expect(page.locator('.app-shell')).toHaveAttribute('data-theme', theme);
        await expect(map.locator('.klang-osm-tile').first()).toHaveCSS('filter', 'none');
        await expect(map.getByRole('textbox').locator('..')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
        await expect(map.locator('.leaflet-map-pane')).toHaveAttribute('style', position!);
        await expect(map.getByRole('status')).toHaveText('Jalan Kapar');
        expect(await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).toBe(lightPixels);
        if (nextTheme) {
            await page.getByRole('button', { name: `Aktifkan ${nextTheme} mode` }).click();
        }
    }
    expect(datasetRequests).toBe(1);
    tilesAvailable = false;
    await page.reload();
    await expect(map.getByRole('textbox')).toBeEnabled({ timeout: 20000 });
    await expect(page.locator('.app-shell')).toHaveAttribute('data-theme', 'dark');
    await expect(map.getByRole('note')).toContainText('Peta tempatan masih boleh digunakan');
    await expect(map.locator('.leaflet-container')).toHaveCSS('background-color', 'rgb(220, 236, 243)');
    // Opaque light land fill must be painted on the canvas, not just on its container.
    await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
        const pixels = element.getContext('2d')!.getImageData(0, 0, element.width, element.height).data;
        let landPixels = 0;
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i] === 245 && pixels[i + 1] === 243 && pixels[i + 2] === 233 && pixels[i + 3] === 255) { landPixels++; }
        }
        return landPixels;
    })).toBeGreaterThan(1000);
});
