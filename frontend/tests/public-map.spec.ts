import { expect, test, type Page } from '@playwright/test';

const tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==', 'base64');

/** The 3D map is the default; its city tiles are empty here so tests do not depend on the network. */
const aerial = (page: Page) => page.locator('.klang-map--aerial');

async function withoutWebGl(page: Page) {
    await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
            return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...rest]);
        } as typeof original;
    });
}

test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('https://tiles.openfreemap.org/**', (route) => route.request().url().endsWith('/planet')
        ? route.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } })
        : route.fulfill({ status: 204 }));
    await page.route('**/api/v1/public/monitoring/*', (route) => route.fulfill({ json: { data: [], meta: { receivedAt: '2026-12-22T10:00:00+08:00' } } }));
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: { authorized: false, user: null, permissions: [], csrfToken: 'test-csrf' } } }));
    await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ contentType: 'image/png', body: tile }));
});

test('public monitoring legend maps coordinates and keeps unlocated cameras in its menu', async ({ page }, testInfo) => {
    const requests: string[] = [];
    const unsafeName = '<img src=x onerror=alert(1)> Kamera tanpa lokasi';
    page.on('request', (request) => { if (/\/api\/v1\/dashboard\//.test(request.url())) { requests.push(request.url()); } });
    await page.route('**/api/v1/public/monitoring/*', (route) => {
        const resource = route.request().url().split('/').pop();
        const data = resource === 'traffic' ? [
            { id: '1', name: 'Simpang Aktif', status: 'active', latitude: 3.043, longitude: 101.449, alarmStatus: 'No Recent Alarm' },
            { id: '2', name: 'Simpang Tidak Aktif', status: 'inactive', latitude: 3.06, longitude: 101.44 },
            { id: '3', name: 'Simpang Tanpa Lokasi', status: 'unknown' },
        ] : resource === 'flood-cameras' ? [
            { id: '1', name: 'Kamera Bandar Klang', online: true, latitude: 3.04816, longitude: 101.445012 },
            { id: '2', name: unsafeName, online: false },
            { id: '3', name: 'Koordinat tidak sah', online: null, latitude: 300, longitude: 101.4 },
            { id: '4', name: 'Koordinat kosong', online: null, latitude: 0, longitude: 0 },
            { id: '5', name: 'Sg. Puluh Aman Perdana', online: true, latitude: 3.1737778, longitude: 101.866753 },
            { id: '6', name: 'Taman Desa Kemuning', online: true, latitude: 3.0938889, longitude: 101.7912808 },
        ] : [{ station: 'Klang', index: 57, category: 'Sederhana', observedAt: '2026-12-22T17:00:00+08:00', latitude: 3.014899, longitude: 101.413136 }];
        return route.fulfill({ json: { data, meta: { receivedAt: '2026-12-22T17:05:00+08:00' } } });
    });
    await page.goto('/peta-interaktif');
    const map = page.locator('.klang-map--public');
    await expect(map.locator('.public-monitoring-pin')).toHaveCount(3, { timeout: 20000 });
    await expect(map.getByRole('button', { name: 'Status lampu isyarat: Simpang Aktif', exact: true })).toHaveCSS('background-color', 'rgb(4, 120, 87)');
    await expect(map.getByRole('button', { name: 'Status lampu isyarat: Simpang Tidak Aktif', exact: true })).toHaveCSS('background-color', 'rgb(185, 28, 28)');
    const air = page.getByRole('region', { name: 'Indeks Pencemar Udara Klang', exact: true });
    await expect(air.getByText('IPU 57', { exact: true })).toBeVisible();
    await expect(air).toContainText('Sederhana');
    await expect(map.getByRole('button', { name: 'Indeks Pencemar Udara: Stesen Klang', exact: true })).toHaveCount(0);
    await map.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    const flood = page.getByRole('group', { name: 'Kamera banjir Klang', exact: true });
    await expect(page.getByRole('checkbox', { name: 'Indeks Pencemar Udara', exact: true })).toHaveCount(0);
    await expect(flood.getByText('1 penanda · 3 tanpa koordinat · 2 lokasi perlu disahkan')).toBeVisible();
    await flood.getByText('Senarai kamera (6)', { exact: true }).click();
    await expect(flood.getByText(unsafeName, { exact: true })).toBeVisible();
    await expect(flood.locator('img')).toHaveCount(0);
    await expect(flood.getByRole('button', { name: unsafeName })).toHaveCount(0);
    await expect(flood.getByText('Koordinat belum tersedia · senarai sahaja')).toHaveCount(3);
    await expect(flood.getByText('Koordinat sumber di luar liputan Klang · lokasi perlu disahkan · senarai sahaja')).toHaveCount(2);
    for (const name of ['Sg. Puluh Aman Perdana', 'Taman Desa Kemuning']) {
        await expect(flood.getByText(name, { exact: true })).toBeVisible();
        await expect(flood.getByRole('button', { name, exact: true })).toHaveCount(0);
        await expect(map.getByRole('button', { name: `Kamera banjir Klang: ${name}`, exact: true })).toHaveCount(0);
    }
    await page.getByRole('checkbox', { name: 'Status lampu isyarat', exact: true }).uncheck();
    await expect(map.locator('.public-monitoring-pin')).toHaveCount(1);
    await page.getByRole('checkbox', { name: 'Status lampu isyarat', exact: true }).check();
    await expect(map.locator('.public-monitoring-pin')).toHaveCount(3);
    await page.screenshot({ path: testInfo.outputPath('public-monitoring-legend.png'), fullPage: true });
    await flood.getByRole('button', { name: 'Kamera Bandar Klang', exact: true }).click();
    const popup = map.locator('.maplibregl-popup-content');
    await expect(popup).toContainText('Kamera Bandar Klang');
    await expect(popup).toContainText('Dalam talian');
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(requests).toEqual([]);
});

test('a failed monitoring source can retry while other layers remain usable', async ({ page }) => {
    let unavailable = true;
    await page.route('**/api/v1/public/monitoring/air-quality', (route) => unavailable
        ? route.fulfill({ status: 502, json: { message: 'Source unavailable' } })
        : route.fulfill({ json: { data: [{ station: 'Klang', index: 31, category: 'Baik', observedAt: '2026-12-22T17:00:00+08:00', latitude: 3.014899, longitude: 101.413136 }], meta: { receivedAt: '2026-12-22T17:05:00+08:00' } } }));
    await page.goto('/peta-interaktif');
    await expect(page.getByRole('textbox')).toBeEnabled({ timeout: 20000 });
    await page.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    const air = page.getByRole('region', { name: 'Indeks Pencemar Udara Klang', exact: true });
    await expect(air.getByRole('status')).toHaveText('Data sumber tidak dapat dimuatkan.');
    await expect(page.getByRole('checkbox', { name: 'Status lampu isyarat', exact: true })).toBeEnabled();
    unavailable = false;
    await page.getByRole('button', { name: 'Cuba semula IPU' }).click();
    await expect(air.getByText('IPU 31', { exact: true })).toBeVisible();
    await expect(air.getByRole('status')).toHaveCount(0);
    await expect(page.locator('.public-monitoring-pin')).toHaveCount(0);
});

test('the homepage map link opens the full public map without requesting operational data', async ({ page }, testInfo) => {
    const privateRequests: string[] = [];
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => { if (/\/api\/v1\/(eis|skb|finance)\//.test(request.url())) { privateRequests.push(request.url()); } });
    await page.goto('/');
    await page.getByRole('link', { name: 'Peta Interaktif Klang' }).click();

    await expect(page).toHaveURL(/\/peta-interaktif$/);
    await expect(page.getByRole('heading', { name: 'Peta Interaktif Klang' })).toBeVisible();
    const map = page.locator('.klang-map--public');
    const search = page.getByRole('textbox', { name: 'Cari lokasi atau koordinat pada peta' });
    await expect(search).toBeEnabled({ timeout: 20000 });
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready');
    if (process.env.E2E_SESSION_MODE === 'true') {
        await expect(page.getByRole('button', { name: /Kamera demo/ })).toHaveCount(0);
    }
    await search.fill('Jalan Meru');
    await map.getByRole('button', { name: 'Jalan Meru', exact: true }).click();
    await expect(map.getByRole('status')).toHaveText('Jalan Meru');
    await map.getByRole('button', { name: 'Papar seluruh daerah Klang' }).click();
    await search.fill('3.043, 101.449');
    await map.getByRole('button', { name: 'Cari pada peta' }).click();
    await expect(map.locator('.maplibregl-popup-content')).toContainText('3.043, 101.449');
    await search.fill('1.3, 103.8');
    await map.getByRole('button', { name: 'Cari pada peta' }).click();
    await expect(map.getByRole('status')).toHaveText('Koordinat di luar liputan peta Klang.');
    await map.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    for (const layer of ['Bangunan 3D', 'Rangkaian jalan', 'Sungai / terusan']) {
        await page.getByRole('checkbox', { name: layer }).uncheck();
        await page.getByRole('checkbox', { name: layer }).check();
    }
    await expect(map.locator('.klang-pin').first()).toBeVisible();
    await page.getByRole('checkbox', { name: 'Mercu tanda' }).uncheck();
    await expect(map.locator('.klang-pin').first()).toBeHidden();
    await page.getByRole('checkbox', { name: 'Sempadan daerah' }).uncheck();
    await page.getByRole('checkbox', { name: 'Sempadan daerah' }).check();
    await page.getByRole('checkbox', { name: 'Nama tempat' }).focus();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('checkbox', { name: 'Nama tempat' })).toHaveCount(0);
    await map.getByRole('button', { name: 'Papar seluruh daerah Klang' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('public-map.png'), fullPage: true });
    expect(privateRequests).toEqual([]);
    await page.getByRole('link', { name: 'Log Masuk Kakitangan' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(errors).toEqual([]);
});

test('without WebGL the 2D map is shown with distinct road classes and retries when OSM tiles fail', async ({ page }) => {
    await withoutWebGl(page);
    let unavailable = true;
    await page.route('https://tile.openstreetmap.org/**', (route) => unavailable ? route.abort() : route.fulfill({ contentType: 'image/png', body: tile }));
    await page.goto('/peta-interaktif');
    await expect(page.getByText('Peta 3D tidak dapat dimuatkan pada peranti ini.', { exact: false })).toBeVisible({ timeout: 20000 });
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
        await map.getByRole('button', { name: 'Tutup maklumat' }).click();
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

test('visitors can switch between the 3D and 2D maps and keep the live pins', async ({ page }) => {
    await page.route('**/api/v1/public/monitoring/traffic', (route) => route.fulfill({ json: { data: [{ id: '1', name: 'Simpang Aktif', status: 'active', latitude: 3.043, longitude: 101.449 }], meta: { receivedAt: '2026-12-22T17:05:00+08:00' } } }));
    await page.goto('/peta-interaktif');
    const pin = page.getByRole('button', { name: 'Status lampu isyarat: Simpang Aktif', exact: true });
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    await expect(pin).toHaveCount(1);

    await page.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    await page.getByRole('button', { name: 'Tukar ke peta 2D' }).click();
    await expect(aerial(page)).toHaveCount(0);
    await expect(page.locator('.klang-map--public')).toHaveClass(/has-osm-tiles/, { timeout: 20000 });
    await expect(pin).toHaveCount(1);

    await page.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    await page.getByRole('button', { name: 'Tukar ke peta 3D' }).click();
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    await expect(pin).toHaveCount(1);
});

test('a landmark opens its photo, facts and credit in the 3D map', async ({ page }) => {
    await page.goto('/peta-interaktif');
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const landmark = page.getByRole('button', { name: 'Mercu tanda: Pulau Ketam', exact: true });
    await landmark.focus();
    await landmark.press('Enter');
    await expect(landmark).toHaveClass(/is-active/);
    const popup = page.locator('.maplibregl-popup-content');
    await expect(popup).toContainText('Kampung nelayan di atas tiang');
    await expect(popup.getByRole('link', { name: 'Pescov, CC BY-SA 3.0' })).toBeVisible();
    await popup.getByRole('button', { name: 'Tutup maklumat' }).click();
    await expect(popup).toHaveCount(0);
    await expect(landmark).not.toHaveClass(/is-active/);
    await expect(landmark).toBeFocused();
});

test('the 3D map turns slowly until it is paused or used', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/peta-interaktif');
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const position = () => page.locator('.klang-pin[data-landmark="pulau-ketam"]').evaluate((pin) => (pin as HTMLElement).style.transform);
    const start = await position();
    await expect.poll(position).not.toBe(start);

    await page.getByRole('button', { name: 'Jeda putaran peta' }).click();
    const paused = await position();
    await page.waitForTimeout(500);
    expect(await position()).toBe(paused);

    await page.getByRole('button', { name: 'Putar peta' }).click();
    await expect.poll(position).not.toBe(paused);
    const box = (await aerial(page).boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.3);
    await expect(page.getByRole('button', { name: 'Putar peta' })).toBeVisible();
});

test('dragging with the right button turns the 3D map gently', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chrome', 'Phones have no right button.');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/peta-interaktif');
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const angles = () => page.locator('.maplibregl-ctrl-compass .maplibregl-ctrl-icon').evaluate((icon) => {
        const [, tilt, turn] = (icon as HTMLElement).style.transform.match(/rotateX\((-?[\d.]+)deg\) rotateZ\((-?[\d.]+)deg\)/)!;
        return { tilt: Number(tilt), turn: Number(turn) };
    });
    const box = (await aerial(page).boundingBox())!;
    // Below, beside and above the middle, where the map's default pace differs.
    for (const height of [0.85, 0.55, 0.3]) {
        const from = { x: box.x + box.width * 0.45, y: box.y + box.height * height };
        const before = await angles();
        await page.mouse.move(from.x, from.y);
        await page.mouse.down({ button: 'right' });
        await page.mouse.move(from.x + 100, from.y + 40, { steps: 10 });
        await expect.poll(async () => Math.abs((await angles()).turn - before.turn)).toBeGreaterThan(10);
        const after = await angles();
        expect(Math.abs(after.turn - before.turn)).toBeLessThan(18);
        expect(Math.abs(after.tilt - before.tilt)).toBeLessThan(10);
        // Rest before letting go, so the map does not glide on.
        await page.waitForTimeout(300);
        await page.mouse.up({ button: 'right' });
    }
});

test('an open monitoring popup follows refreshed data and returns focus to its pin', async ({ page }) => {
    await page.clock.install();
    const record = { id: '1', name: 'Simpang Ujian', status: 'active', latitude: 3.043, longitude: 101.449 };
    let rows = [record];
    await page.route('**/api/v1/public/monitoring/traffic', (route) => route.fulfill({ json: { data: rows, meta: { receivedAt: '2026-12-22T17:05:00+08:00' } } }));
    await page.goto('/peta-interaktif');
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const pin = page.getByRole('button', { name: 'Status lampu isyarat: Simpang Ujian', exact: true });
    await pin.focus();
    await pin.press('Enter');
    const popup = page.locator('.maplibregl-popup-content');
    await expect(popup.getByText('Aktif', { exact: true })).toBeVisible();
    await popup.getByRole('link').focus();

    rows = [{ ...record, status: 'inactive' }];
    await page.clock.fastForward(301_000);
    await expect(popup.getByText('Tidak aktif', { exact: true })).toBeVisible();
    await expect(pin).toHaveCSS('background-color', 'rgb(185, 28, 28)');
    await expect(popup.getByRole('link')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await expect(pin).toBeFocused();

    await pin.press('Enter');
    await expect(popup).toBeVisible();
    rows = [];
    await page.clock.fastForward(301_000);
    await expect(popup).toHaveCount(0);
    await expect(pin).toHaveCount(0);
});

test('a flood camera popup shows its details, and its picture only when the source provides one', async ({ page }) => {
    const url = 'https://infobanjirjps.selangor.gov.my/InfoBanjir.WebAdmin/CCTV_Image/233.jpg';
    let imageAvailable = false;
    await page.route(`${url}*`, (route) => imageAvailable ? route.fulfill({ contentType: 'image/png', body: tile }) : route.fulfill({ status: 503 }));
    const camera = { online: true, river: 'Sungai Kapar Besar', updatedAt: '2026-12-24T18:09:38+08:00' };
    await page.route('**/api/v1/public/monitoring/flood-cameras', (route) => route.fulfill({ json: { data: [
        { ...camera, id: '233', name: 'Pekan Meru', latitude: 3.136342, longitude: 101.437494, imageUrl: url },
        { ...camera, id: '17', name: 'Bandar Klang', latitude: 3.04816, longitude: 101.445012, imageUrl: null },
    ], meta: { receivedAt: '2026-12-24T18:10:00+08:00' } } }));
    await page.goto('/peta-interaktif');
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const popup = page.locator('.maplibregl-popup-content');

    await page.getByRole('button', { name: 'Kamera banjir Klang: Bandar Klang', exact: true }).press('Enter');
    await expect(popup).toContainText('Dalam talian');
    await expect(popup).toContainText('Lembangan sungai: Sungai Kapar Besar');
    await expect(popup).toContainText(/Kemas kini JPS: 24\/12\/26/);
    await expect(popup.locator('img')).toHaveCount(0);

    await page.getByRole('button', { name: 'Kamera banjir Klang: Pekan Meru', exact: true }).press('Enter');
    await expect(popup.getByRole('alert')).toHaveText('Imej kamera tidak dapat dimuatkan.');
    imageAvailable = true;
    await popup.getByRole('button', { name: 'Cuba semula gambar' }).click();
    const picture = popup.getByRole('img', { name: 'Imej terkini kamera Pekan Meru' });
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    await expect(popup.getByRole('alert')).toHaveCount(0);
});

test('a camera picture opened straight from its pin fits inside the 2D map', async ({ page }) => {
    await withoutWebGl(page);
    const url = 'https://infobanjirjps.selangor.gov.my/InfoBanjir.WebAdmin/CCTV_Image/233.jpg';
    await page.route(`${url}*`, (route) => route.fulfill({ contentType: 'image/png', body: tile }));
    await page.route('**/api/v1/public/monitoring/flood-cameras', (route) => route.fulfill({ json: { data: [
        { id: '233', name: 'Pekan Meru', online: true, river: 'Sungai Kapar Besar', updatedAt: '2026-12-24T18:09:38+08:00', latitude: 3.136342, longitude: 101.437494, imageUrl: url },
    ], meta: { receivedAt: '2026-12-24T18:10:00+08:00' } } }));
    await page.goto('/peta-interaktif');
    const map = page.locator('.klang-map--public');
    await expect(map).toHaveClass(/has-osm-tiles/, { timeout: 20000 });
    await page.getByRole('button', { name: 'Kamera banjir Klang: Pekan Meru', exact: true }).press('Enter');

    const popup = map.locator('.leaflet-popup');
    await expect(popup.getByRole('img', { name: 'Imej terkini kamera Pekan Meru' })).toBeVisible();
    const close = popup.locator('.leaflet-popup-close-button');
    // The centre of each part must be what a visitor would actually touch.
    for (const part of [popup.getByText('Pekan Meru', { exact: true }), popup.locator('.public-camera-image'), popup.getByRole('link', { name: /Lihat portal sumber/ }), close]) {
        await expect.poll(() => part.evaluate((element) => {
            const box = element.getBoundingClientRect();
            const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            return element.contains(top);
        })).toBe(true);
    }
    await page.screenshot({ path: test.info().outputPath('flat-camera.png') });
    await close.click();
    await expect(popup).toHaveCount(0);
});

test('a 2D camera card stays usable when the map changes size before or while it is open', async ({ page }) => {
    await withoutWebGl(page);
    const url = 'https://infobanjirjps.selangor.gov.my/InfoBanjir.WebAdmin/CCTV_Image/233.jpg';
    await page.route(`${url}*`, (route) => route.fulfill({ contentType: 'image/png', body: tile }));
    await page.route('**/api/v1/public/monitoring/flood-cameras', (route) => route.fulfill({ json: { data: [
        { id: '233', name: 'Pekan Meru', online: true, river: 'Sungai Kapar Besar', updatedAt: '2026-12-24T18:09:38+08:00', latitude: 3.136342, longitude: 101.437494, imageUrl: url },
    ], meta: { receivedAt: '2026-12-24T18:10:00+08:00' } } }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/peta-interaktif');
    const map = page.locator('.klang-map--public');
    await expect(map).toHaveClass(/has-osm-tiles/, { timeout: 20000 });
    const pin = page.getByRole('button', { name: 'Kamera banjir Klang: Pekan Meru', exact: true });
    await expect(pin).toHaveCount(1);
    const popup = map.locator('.leaflet-popup');
    const link = popup.getByRole('link', { name: /Lihat portal sumber/ });
    const expectUsable = async () => {
        await expect.poll(async () => {
            const frame = (await map.boundingBox())!;
            const box = (await popup.locator('.leaflet-popup-content-wrapper').boundingBox())!;
            return box.y >= frame.y && box.y + box.height <= frame.y + frame.height;
        }).toBe(true);
        await expect.poll(() => link.evaluate((element) => {
            element.scrollIntoView({ block: 'nearest' });
            const box = element.getBoundingClientRect();
            return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        })).toBe(true);
    };

    await page.setViewportSize({ width: 390, height: 568 });
    await pin.press('Enter');
    await expect(popup.locator('.leaflet-popup-scrolled')).toHaveCount(1);
    await expectUsable();
    for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize(size);
        await expectUsable();
    }
    await expect(popup.locator('.leaflet-popup-scrolled')).toHaveCount(0);
});
