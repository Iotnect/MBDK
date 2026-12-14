import { expect, test } from '@playwright/test';

const tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==', 'base64');

test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: { authorized: false, user: null, permissions: [], csrfToken: 'test-csrf' } } }));
    await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ contentType: 'image/png', body: tile }));
});

test('clicking the Klang preview opens the full public map without requesting operational data', async ({ page }, testInfo) => {
    const privateRequests: string[] = [];
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => { if (/\/api\/v1\/(eis|skb|finance)\//.test(request.url())) { privateRequests.push(request.url()); } });
    await page.goto('/');
    const preview = page.getByRole('link', { name: 'Peta Interaktif Klang' }).getByRole('img', { name: /laluan utama Klang/ });
    await expect(preview.getByText('Jambatan Kota', { exact: true })).toBeVisible();
    await expect(preview.getByText('Lebuhraya Persekutuan', { exact: true })).toBeVisible();
    await preview.scrollIntoViewIfNeeded();
    const routeGlow = preview.locator('.klang-preview-route-glow');
    await expect(routeGlow).toHaveCSS('animation-name', 'klang-preview-sweep');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(routeGlow).toHaveCSS('animation-name', 'none');
    await expect(preview).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('homepage-map-preview.png') });
    await preview.click();

    await expect(page).toHaveURL(/\/peta-interaktif$/);
    await expect(page.getByRole('heading', { name: 'Peta Interaktif Klang' })).toBeVisible();
    const map = page.locator('.klang-map--public');
    const search = page.getByRole('textbox', { name: 'Cari lokasi atau koordinat pada peta' });
    await expect(search).toBeEnabled({ timeout: 20000 });
    await expect(map).toHaveClass(/has-osm-tiles/);
    if (process.env.E2E_SESSION_MODE === 'true') {
        await expect(page.getByRole('button', { name: /Kamera demo/ })).toHaveCount(0);
    }
    await expect(map.locator('.leaflet-tile-loaded').first()).toBeVisible();
    await expect(map.getByRole('link', { name: 'OpenStreetMap contributors' })).toBeVisible();
    await search.fill('Jalan Meru');
    await map.getByRole('button', { name: 'Jalan Meru', exact: true }).click();
    await expect(map.getByRole('status')).toHaveText('Jalan Meru');
    await map.getByRole('button', { name: 'Papar seluruh daerah Klang' }).click();
    await search.fill('3.043, 101.449');
    await map.getByRole('button', { name: 'Cari pada peta' }).click();
    await expect(map.locator('.leaflet-popup-content')).toContainText('3.043, 101.449');
    await map.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    await page.getByRole('checkbox', { name: 'Peta asas OSM berwarna' }).uncheck();
    await expect(map.locator('.leaflet-tile')).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'Peta asas OSM berwarna' }).check();
    await expect(map).toHaveClass(/has-osm-tiles/);
    await page.getByRole('checkbox', { name: 'Sempadan daerah' }).uncheck();
    await page.getByRole('checkbox', { name: 'Sempadan daerah' }).check();
    await page.getByRole('checkbox', { name: 'Nama tempat' }).focus();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('checkbox', { name: 'Nama tempat' })).toHaveCount(0);
    await expect(map.locator('.klang-osm-tile').first()).toHaveCSS('filter', 'none');
    await expect(page.getByRole('button', { name: /^Peta (cerah|malam)$/ })).toHaveCount(0);
    await map.getByRole('button', { name: 'Papar seluruh daerah Klang' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('public-map.png'), fullPage: true });
    expect(privateRequests).toEqual([]);
    await page.getByRole('link', { name: 'Log Masuk Kakitangan' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(errors).toEqual([]);
});

test('public map shows distinct road classes and retries when OSM tiles fail', async ({ page }) => {
    let unavailable = true;
    await page.route('https://tile.openstreetmap.org/**', (route) => unavailable ? route.abort() : route.fulfill({ contentType: 'image/png', body: tile }));
    await page.goto('/peta-interaktif');
    await expect(page.getByText('Peta asas OSM tidak dapat dimuatkan.', { exact: false })).toBeVisible({ timeout: 20000 });
    const map = page.locator('.klang-map--public');
    await expect(map.getByRole('textbox')).toBeEnabled();
    await expect.poll(() => map.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        const roadColors = new Set([0x9c5815, 0xbd7726, 0xc19f7d]);
        for (let i = 0; i < pixels.length && roadColors.size; i += 4) {
            if (pixels[i + 3] === 255) { roadColors.delete(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]); }
        }
        return [...roadColors];
    }), { message: 'The canvas should render the colors for major, connecting and local roads' }).toEqual([]);
    unavailable = false;
    await page.getByRole('button', { name: 'Muat semula peta asas' }).click();
    await expect(map).toHaveClass(/has-osm-tiles/);
    await expect(page.getByRole('button', { name: 'Muat semula peta asas' })).toHaveCount(0);
});

test('two public demo camera pins open different supplied images with keyboard access', async ({ page }, testInfo) => {
    test.skip(process.env.E2E_SESSION_MODE === 'true', 'Demo markers are only shown in demo mode.');
    await page.goto('/peta-interaktif');
    const map = page.locator('.klang-map--public');
    await expect(map.getByRole('textbox')).toBeEnabled({ timeout: 20000 });
    await expect(map.locator('.public-camera-pin')).toHaveCount(2);
    for (const [id, place, image] of [['DEMO-01', 'Pusat bandar Klang', 'public-camera-01.png'], ['DEMO-02', 'Pelabuhan Klang', 'public-camera-02.png']]) {
        const marker = map.getByRole('button', { name: `Kamera demo ${id}`, exact: true });
        await marker.focus();
        await marker.press('Enter');
        const popup = map.getByRole('article', { name: `Maklumat kamera ${id}` });
        await expect(popup).toBeVisible();
        await expect(popup).toContainText(`${place} (lokasi contoh)`);
        await expect(popup).toContainText('Gambar demo statik. Bukan siaran langsung');
        const snapshot = popup.getByRole('img');
        await expect(snapshot).toHaveAttribute('src', `/cctv_demo/${image}`);
        await expect.poll(() => snapshot.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await page.screenshot({ path: testInfo.outputPath(`${id}.png`), fullPage: true });
        await map.getByRole('button', { name: 'Tutup maklumat kamera' }).click();
        await expect(popup).toHaveCount(0);
    }
});

test('a failed demo camera image can be retried', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE === 'true', 'Demo markers are only shown in demo mode.');
    let unavailable = true;
    await page.route('**/cctv_demo/public-camera-01.png', (route) => unavailable ? route.fulfill({ status: 503, body: 'unavailable' }) : route.continue());
    await page.goto('/peta-interaktif');
    await page.getByRole('button', { name: 'Kamera demo DEMO-01', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('Gambar demo tidak dapat dimuatkan.');
    unavailable = false;
    await page.getByRole('button', { name: 'Cuba semula gambar' }).click();
    const snapshot = page.getByRole('img', { name: /Gambar kamera DEMO-01/ });
    await expect(snapshot).toBeVisible();
    await expect.poll(() => snapshot.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('public map reports invalid geography and recovers after retry', async ({ page }) => {
    let unavailable = true;
    await page.route('**/klang.geojson', (route) => unavailable ? route.fulfill({ json: { type: 'FeatureCollection', features: [] } }) : route.continue());
    await page.goto('/peta-interaktif');
    await expect(page.getByRole('alert')).toContainText('Data peta tidak dapat dimuatkan.');
    unavailable = false;
    await page.getByRole('button', { name: 'Cuba semula', exact: true }).click();
    await expect(page.getByRole('textbox')).toBeEnabled({ timeout: 20000 });
});

test('anonymous visitors cannot open staff maps even with demo credentials in storage', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires server-session authentication.');
    await page.addInitScript(() => { localStorage.setItem('mbdk-demo-auth', 'true'); localStorage.setItem('mbdk-demo-role', 'it'); });
    for (const path of ['/dashboard', '/gis', '/traffic', '/cctv']) {
        await page.goto(path);
        await expect(page).toHaveURL(/\/login$/);
        await expect(page.locator('.klang-map')).toHaveCount(0);
    }
    await page.goto('/peta-interaktif');
    await expect(page.getByRole('textbox')).toBeEnabled({ timeout: 20000 });
});
