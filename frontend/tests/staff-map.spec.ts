import { expect, test, type Page } from '@playwright/test';

const sessionMode = process.env.E2E_SESSION_MODE === 'true';
const aerial = (page: Page) => page.locator('.klang-map--aerial');
const legend = (page: Page) => page.getByRole('button', { name: 'Pilih lapisan peta' });
const receivedAt = '2026-12-28T03:00:00Z';

test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
    await page.route('https://tiles.openfreemap.org/**', (route) => route.request().url().endsWith('/planet')
        ? route.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } })
        : route.fulfill({ status: 204 }));
    if (!sessionMode) {
        await page.addInitScript(() => {
            localStorage.setItem('mbdk-demo-auth', 'true');
            localStorage.setItem('mbdk-demo-role', 'it');
        });
        return;
    }
    await page.route('**/api/v1/**', (route) => route.fulfill({ json: { data: [], meta: { receivedAt } } }));
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'it' }, permissions: [],
    } } }));
});

/** Centre of the pixels with a colour, relative to the 3D map. */
async function findColor(page: Page, color: [number, number, number]): Promise<{ x: number; y: number } | null> {
    const image = (await aerial(page).screenshot({ style: '.map-surface, .maplibregl-popup { visibility: hidden !important }' })).toString('base64');
    const width = (await aerial(page).boundingBox())!.width;
    return page.evaluate(async ({ data, target, cssWidth }) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        const { data: pixels } = context.getImageData(0, 0, bitmap.width, bitmap.height);
        let [count, x, y] = [0, 0, 0];
        for (let index = 0; index < pixels.length; index += 4) {
            if (target.every((channel, offset) => Math.abs(channel - pixels[index + offset]) < 6)) {
                count += 1;
                x += (index / 4) % bitmap.width;
                y += Math.floor(index / 4 / bitmap.width);
            }
        }
        const scale = cssWidth / bitmap.width;
        return count > 20 ? { x: x / count * scale, y: y / count * scale } : null;
    }, { data: image, target: color, cssWidth: width });
}

test('staff pages show the 3D map only', async ({ page }) => {
    test.skip(sessionMode, 'Requires demo mode.');
    for (const path of ['/dashboard', '/command-centre', '/drone', '/traffic', '/disaster', '/gis']) {
        await page.goto(path);
        await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
        await expect(page.locator('.leaflet-container, .public-camera-pin')).toHaveCount(0);
    }
    await legend(page).click();
    await expect(page.getByRole('button', { name: /Tukar ke peta/ })).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'Mercu tanda' }).uncheck();
    await expect(page.locator('.klang-pin:visible')).toHaveCount(0);
});

test('staff can search the 3D map by place and coordinates', async ({ page }) => {
    test.skip(sessionMode, 'Requires demo mode.');
    await page.goto('/dashboard');
    const map = aerial(page);
    const search = map.getByRole('textbox', { name: 'Cari lokasi atau koordinat pada peta' });
    await expect(search).toBeEnabled({ timeout: 20000 });
    await search.fill('Jalan Meru');
    await map.getByRole('button', { name: 'Jalan Meru', exact: true }).click();
    await expect(map.getByRole('status')).toHaveText('Jalan Meru');
    await search.fill('3.043, 101.449');
    await search.press('Enter');
    await expect(map.locator('.maplibregl-popup-content')).toContainText('3.043, 101.449');
    await search.fill('0, 0');
    await search.press('Enter');
    await expect(map.getByRole('status')).toContainText('di luar liputan');
    await search.fill('zzzznotfound');
    await search.press('Enter');
    await expect(map.getByRole('status')).toContainText('Tiada padanan');
});

test('a 3D map that cannot load says so and recovers by itself', async ({ page }) => {
    test.skip(sessionMode, 'Requires demo mode.');
    let unavailable = true;
    await page.route('https://tiles.openfreemap.org/planet', (route) => unavailable ? route.abort() : route.fallback());
    await page.goto('/drone');
    await expect(page.getByRole('alert')).toContainText('Peta 3D tidak dapat dimuatkan', { timeout: 20000 });
    await expect(page.locator('.leaflet-container')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cuba semula' })).toHaveCount(0);
    unavailable = false;
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 25000 });
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('missing district data loads again by itself', async ({ page }) => {
    test.skip(sessionMode, 'Requires demo mode.');
    let unavailable = true;
    await page.route('**/klang.geojson', (route) => unavailable ? route.fulfill({ status: 503, body: 'unavailable' }) : route.continue());
    await page.goto('/traffic');
    await expect(page.getByRole('alert')).toContainText('Data peta tidak dapat dimuatkan', { timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Cuba semula' })).toHaveCount(0);
    unavailable = false;
    await expect(page.getByRole('textbox', { name: 'Cari lokasi atau koordinat pada peta' })).toBeEnabled({ timeout: 20000 });
});

test('a monitored road is found on the 3D map, again and again', async ({ page }) => {
    test.skip(sessionMode, 'Requires demo mode.');
    await page.goto('/traffic');
    const road = page.getByRole('button', { name: /Jalan Kapar.*Klik untuk lihat/ });
    // Chosen before the map is ready.
    await road.click();
    await expect(aerial(page).getByRole('status')).toHaveText('Jalan Kapar', { timeout: 20000 });
    await expect.poll(() => findColor(page, [255, 214, 110])).not.toBeNull();
    await page.getByRole('button', { name: 'Papar seluruh daerah Klang' }).click();
    await expect.poll(() => findColor(page, [255, 214, 110])).toBeNull();
    await road.click();
    await expect.poll(() => findColor(page, [255, 214, 110])).not.toBeNull();
});

test('the wheel zooms the 3D map, even over its buttons, without scrolling the page', async ({ page }, testInfo) => {
    test.skip(sessionMode || testInfo.project.name !== 'desktop-chrome', 'Requires demo mode and a mouse.');
    await page.goto('/drone');
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const scale = async () => {
        const label = await page.locator('.maplibregl-ctrl-scale').innerText();
        return parseFloat(label) * (label.includes('km') ? 1000 : 1);
    };
    const start = await scale();
    const scrolled = await page.evaluate(() => window.scrollY);
    await legend(page).hover();
    await page.mouse.wheel(0, -600);
    await expect.poll(scale).toBeLessThan(start);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
});

test('GIS layers can be read, switched off and refreshed on the 3D map', async ({ page }) => {
    test.skip(!sessionMode, 'Requires staff session mode.');
    let name: string | null = 'Simpang Lama';
    let hotspotsAvailable = false;
    await page.route('**/api/v1/dashboard/gis-features/*', (route) => {
        const id = new URL(route.request().url()).pathname.split('/').pop()!;
        if (id === 'flood-hotspots' && !hotspotsAvailable) { return route.fulfill({ status: 502, json: {} }); }
        const geometry = id === 'signals'
            ? { type: 'Point', coordinates: [101.43, 3.01] }
            : id === 'flood-hotspots'
            ? { type: 'Polygon', coordinates: [[[101.38, 2.98], [101.46, 2.98], [101.46, 3.06], [101.38, 3.06], [101.38, 2.98]]] }
            : { type: 'Polygon', coordinates: [[[101.3, 2.95], [101.5, 2.95], [101.5, 3.1], [101.3, 3.1], [101.3, 2.95]]] };
        if (id === 'signals' && !name) { return route.fulfill({ json: { data: [], meta: { receivedAt } } }); }
        return route.fulfill({ json: { data: [{ type: 'Feature', properties: id === 'signals' ? { LOKASI: name } : {}, geometry }], meta: { receivedAt } } });
    });
    await page.clock.install();
    await page.goto('/gis');
    await expect(aerial(page)).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const signal = () => findColor(page, [234, 179, 8]);
    const council = () => findColor(page, [168, 85, 247]);
    await expect.poll(signal).not.toBeNull();
    await expect.poll(council).not.toBeNull();

    const popup = aerial(page).locator('.maplibregl-popup-content');
    await aerial(page).click({ position: (await signal())! });
    await expect(popup).toContainText('Simpang Lama');
    await expect(popup).toContainText('Lokasi aset dalam GIS MBDK');

    await legend(page).click();
    const controls = page.getByRole('group', { name: 'Lapisan GIS MBDK' });
    await controls.getByRole('checkbox', { name: 'Lampu isyarat', exact: true }).uncheck();
    await expect(popup).toHaveCount(0);
    await expect.poll(signal).toBeNull();
    expect(await council()).not.toBeNull();
    await controls.getByRole('checkbox', { name: 'Lampu isyarat', exact: true }).check();
    await legend(page).click();

    const refresh = async () => {
        const answered = page.waitForResponse('**/gis-features/signals');
        await page.clock.fastForward(300_000);
        await answered;
    };
    const openSignal = async () => {
        await expect.poll(signal).not.toBeNull();
        await aerial(page).click({ position: (await signal())! });
    };
    await openSignal();
    await expect(popup).toContainText('Simpang Lama');
    await legend(page).click();
    await refresh();
    await expect(controls.getByText('Memuatkan…')).toHaveCount(0);
    await expect(popup).toContainText('Simpang Lama');

    // Details of a record that changed or disappeared must not linger.
    name = 'Simpang Baharu';
    await refresh();
    await expect(popup).toHaveCount(0);
    await legend(page).click();
    await openSignal();
    await expect(popup).toContainText('Simpang Baharu');
    await legend(page).click();
    name = null;
    await refresh();
    await expect(popup).toHaveCount(0);
    await expect.poll(signal).toBeNull();

    // A layer that failed recovers by itself, well before the next regular refresh.
    const hotspot = () => findColor(page, [239, 68, 68]);
    await expect(controls.getByText('Lapisan GIS tidak dapat dimuatkan. Mencuba semula secara automatik…')).toBeVisible();
    expect(await hotspot()).toBeNull();
    hotspotsAvailable = true;
    await expect(page.getByRole('button', { name: /Cuba semula/ })).toHaveCount(0);
    await page.clock.fastForward(70_000);
    await expect(controls.getByText('Lapisan GIS tidak dapat dimuatkan. Mencuba semula secara automatik…')).toHaveCount(0);
    await legend(page).click();
    await expect.poll(hotspot).not.toBeNull();

    for (const path of ['/dashboard', '/command-centre']) {
        await page.goto(path);
        await legend(page).click();
        await expect(page.getByRole('checkbox', { name: 'Sempadan MBDK', exact: true })).toBeVisible();
    }
});

test('traffic lights are pins that open on the 3D map', async ({ page }) => {
    test.skip(!sessionMode, 'Requires staff session mode.');
    await page.route('**/api/v1/dashboard/traffic', (route) => route.fulfill({ json: { data: [
        { id: '1', name: 'Simpang Aktif', status: 'active', latitude: 3.043, longitude: 101.449 },
        { id: '2', name: 'Tanpa Lokasi', status: 'unknown', latitude: null, longitude: null },
    ], meta: { receivedAt } } }));
    await page.goto('/traffic');
    const pin = page.getByRole('button', { name: 'Lampu isyarat: Simpang Aktif', exact: true });
    await expect(pin).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('button', { name: /Lampu isyarat: Tanpa Lokasi/ })).toHaveCount(0);
    await pin.press('Enter');
    await expect(page.locator('.maplibregl-popup-content')).toContainText('Simpang Aktif · Aktif');
});
