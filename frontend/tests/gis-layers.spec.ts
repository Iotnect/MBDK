import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { facilityGroups } from '../src/data/gisFacilities';

const meta = { receivedAt: '2026-12-14T03:00:00Z' };
/** Where the map looks when it shows the whole district. */
const centre: [number, number] = [101.39455, 3.0384];
const point = (properties: Record<string, string>) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: centre } });

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires staff session mode.');

test.beforeEach(async ({ page }) => {
    // Without animation the map is back at its centre before the next click.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // City tiles are empty so tests do not depend on the network.
    await page.route('https://tiles.openfreemap.org/**', (route) => route.request().url().endsWith('/planet')
        ? route.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } })
        : route.fulfill({ status: 204 }));
    await page.clock.install();
});

async function openGisMap(page: Page, role: string, respond: (path: string, version: string | null) => { status?: number; data?: unknown[]; tile?: Buffer; receivedAt?: string } | undefined) {
    const requested: string[] = [];
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => {
        const { pathname, searchParams } = new URL(route.request().url());
        const path = pathname.replace('/api/v1/dashboard/', '');
        requested.push(path);
        const { status = 200, data = [], tile, receivedAt = meta.receivedAt } = respond(path, searchParams.get('v')) ?? {};
        if (tile) { return route.fulfill({ body: tile, contentType: 'application/x-protobuf' }); }
        return route.fulfill({ status, json: { data, meta: { receivedAt } } });
    });
    await page.goto(role === 'management' ? '/dashboard' : '/gis');
    await expect(page.locator('.klang-map--aerial')).toHaveAttribute('data-map-state', 'ready', { timeout: 20000 });
    const menu = page.getByRole('button', { name: 'Pilih lapisan peta' });
    const popup = page.locator('.maplibregl-popup-content');
    const canvas = page.locator('canvas.maplibregl-canvas');
    await menu.click();
    const controls = page.getByRole('group', { name: 'Lapisan GIS MBDK' });
    await expect(controls).toBeVisible();

    /** Closes the legend and clicks the middle of the map until the details appear. */
    async function openCentre(text: string) {
        await menu.click();
        await expect(async () => {
            // An earlier try can have opened what was there before the details arrived.
            const close = popup.getByRole('button', { name: 'Tutup maklumat' });
            if (await close.isVisible()) { await close.click(); }
            const box = (await canvas.boundingBox())!;
            await canvas.click({ position: { x: box.width / 2, y: box.height / 2 }, timeout: 2000 });
            await expect(popup).toContainText(text, { timeout: 500 });
        }).toPass({ timeout: 15000 });
    }

    return { requested, controls, menu, popup, openCentre };
}

test('public facilities load by type and show which sites are only reserved', async ({ page }) => {
    let surauAvailable = false;
    const { requested, controls, menu, popup, openCentre } = await openGisMap(page, 'it', (path) => {
        if (path === 'gis-facilities/hospital') {
            const outline = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => [centre[0] + x * 0.0005, centre[1] + y * 0.0005]);
            return { data: [{ type: 'Feature', properties: { name: 'Hospital Ujian', type: 'Rezab Hospital (Awam)', status: null, location: 'Bukit Raja' }, geometry: { type: 'Polygon', coordinates: [outline] } }] };
        }
        if (path === 'gis-facilities/balai-polis') { return { data: [{ type: 'Feature', properties: { name: 'Polis' }, geometry: null }] }; }
        if (path === 'gis-facilities/surau' && !surauAvailable) { return { status: 502 }; }
        return undefined;
    });
    expect(requested.some((path) => path.startsWith('gis-facilities/'))).toBe(false);

    await controls.getByRole('checkbox', { name: 'Kemudahan awam', exact: true }).check();
    await expect(controls.getByText('4 daripada 38 jenis dipilih')).toBeVisible();
    await expect(controls.getByText(/1 rekod tanpa lokasi sah tidak dipaparkan/)).toBeVisible();
    await expect(controls.getByText(/^1 rekod · diterima/)).toHaveCount(2);
    await openCentre('Hospital Ujian');
    await expect(popup).toContainText('Bukit Raja');
    await expect(popup).toContainText('bukan kemudahan sedia ada');

    await menu.click();
    await controls.getByText('Rumah ibadat & perkuburan').click();
    await controls.getByRole('checkbox', { name: 'Surau', exact: true }).check();
    const failure = controls.getByText('Lapisan GIS tidak dapat dimuatkan. Mencuba semula secara automatik…');
    await expect(failure).toBeVisible();
    surauAvailable = true;
    await page.clock.fastForward(12_000);
    await expect(failure).toHaveCount(0);

    await controls.getByRole('checkbox', { name: 'Hospital', exact: true }).uncheck();
    await expect(popup).toHaveCount(0);
    expect(new Set(requested.filter((path) => path.startsWith('gis-facilities/')))).toEqual(new Set([
        'gis-facilities/balai-polis', 'gis-facilities/balai-bomba', 'gis-facilities/hospital', 'gis-facilities/dewan-komuniti', 'gis-facilities/surau',
    ]));
});

test('facility types share their group colour but have their own shape in the legend', async ({ page }) => {
    const { controls } = await openGisMap(page, 'it', () => undefined);
    await controls.getByRole('checkbox', { name: 'Kemudahan awam', exact: true }).check();
    for (const { color, categories } of facilityGroups) {
        const shapes = categories.flatMap(({ shape }) => shape ?? []);
        expect(new Set(shapes).size).toBe(shapes.length);
        for (const { label, shape } of categories) {
            const mark = controls.locator('label', { has: page.getByRole('checkbox', { name: label, exact: true, includeHidden: true }) }).locator('svg path');
            await expect(mark).toHaveCount(shape ? 1 : 0);
            if (shape) {
                await expect(mark).toHaveAttribute('d', shape);
                await expect(mark).toHaveAttribute('fill', color);
            }
        }
    }
});

/** The prepared tile for a request such as gis-zoning/14/12808/8053. */
function preparedTile(path: string): { tile: Buffer } | { status: number } {
    const [layer, ...place] = path.split('/');
    const file = fileURLToPath(new URL(`../../resources/${layer.replace('-', '/')}.sqlite`, import.meta.url));
    const database = new DatabaseSync(file, { readOnly: true });
    const row = database.prepare('SELECT data FROM tiles WHERE z = ? AND x = ? AND y = ?').get(...place.map(Number));
    database.close();
    return row ? { tile: gunzipSync(row.data as Uint8Array) } : { status: 204 };
}

test('zoning shows whole zones from afar and single parcels up close', async ({ page }) => {
    let legendAvailable = false;
    let tilesAvailable = false;
    const { requested, controls, menu, popup, openCentre } = await openGisMap(page, 'it', (path) => {
        if (path === 'gis-zoning') { return legendAvailable ? { data: [{ category: 'Perumahan', color: '#ffa17a', total: 157207 }, { category: 'Pembangunan Bercampur', color: null, total: 5 }] } : { status: 502 }; }
        if (path.startsWith('gis-zoning/')) { return tilesAvailable ? preparedTile(path) : { status: 502 }; }
        return undefined;
    });
    const tiles = () => requested.filter((path) => path.startsWith('gis-zoning/')).map((path) => Number(path.split('/')[1]));
    const zoning = controls.getByRole('checkbox', { name: 'Zoning (RT MBDK 2035)' });

    await zoning.check();
    await expect(controls.getByText('Lapisan GIS tidak dapat dimuatkan. Mencuba semula secara automatik…')).toBeVisible();
    legendAvailable = true;
    await page.clock.fastForward(12_000);
    await expect(controls.getByRole('list', { name: 'Petunjuk zoning' }).getByRole('listitem')).toHaveCount(2);
    await expect(controls.getByText(/bahagian peta gagal dimuatkan.*Mencuba semula secara automatik/)).toBeVisible();
    tilesAvailable = true;
    await page.clock.fastForward(12_000);
    await expect(controls.getByText(/^Salinan data GIS diambil .* zum masuk untuk pecahan setiap lot/)).toBeVisible();
    // The whole district needs only a handful of tiles.
    expect(Math.max(...tiles())).toBeLessThan(12);
    expect(new Set(requested.filter((path) => path.startsWith('gis-zoning/'))).size).toBeLessThan(12);
    await openCentre('Zoning Rancangan Tempatan MBDK 2035');
    await expect(popup).toContainText('Zum masuk untuk butiran setiap lot.');
    await popup.getByRole('button', { name: 'Tutup maklumat' }).click();

    await menu.click();
    await controls.getByRole('button', { name: 'Zum masuk' }).click();
    await expect(controls.getByText(/^Salinan data GIS diambil [^·]*$/)).toBeVisible();
    await expect.poll(() => Math.max(...tiles())).toBe(14);
    await openCentre('Tahun data');
    await expect(popup).toContainText('Zoning Rancangan Tempatan MBDK 2035');
    await menu.click();
    await zoning.uncheck();
    await expect(popup).toHaveCount(0);
});

test('an open map moves to the new zoning file as a whole', async ({ page }) => {
    let current = meta.receivedAt;
    const served: (string | null)[] = [];
    const { controls } = await openGisMap(page, 'it', (path, version) => {
        if (path === 'gis-zoning') { return { data: [{ category: 'Perumahan', color: '#ffa17a', total: 157207 }], receivedAt: current }; }
        if (!path.startsWith('gis-zoning/')) { return undefined; }
        served.push(version);
        return version === current ? preparedTile(path) : { status: 409 };
    });
    await controls.getByRole('checkbox', { name: 'Zoning (RT MBDK 2035)' }).check();
    await expect(controls.getByText(/^Salinan data GIS diambil 14\/12\/2026/)).toBeVisible();

    current = '2026-12-20T03:00:00Z';
    await controls.getByRole('button', { name: 'Zum masuk' }).click();
    await expect(controls.getByText(/^Salinan data GIS yang baharu tersedia/)).toBeVisible();
    served.length = 0;
    // The wait starts over while other tiles still arrive.
    await expect(async () => {
        await page.clock.fastForward(12_000);
        await expect(controls.getByText(/^Salinan data GIS diambil 20\/12\/2026/)).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    expect(served).toContain(current);
    expect(served.at(-1)).toBe(current);
});

test('lots show from afar and describe the chosen lot up close', async ({ page }) => {
    const { requested, controls, menu, popup, openCentre } = await openGisMap(page, 'it', (path) => {
        if (path === 'gis-lots') { return { data: [{ total: 246971 }] }; }
        return path.startsWith('gis-lots/') ? preparedTile(path) : undefined;
    });
    const levels = () => requested.filter((path) => path.startsWith('gis-lots/')).map((path) => Number(path.split('/')[1]));
    const lots = controls.getByRole('checkbox', { name: 'Lot JUPEM 2024' });
    await lots.check();
    await expect(controls.getByText(/^Salinan data GIS diambil .* zum masuk untuk pecahan setiap lot/)).toBeVisible();
    expect(levels().length).toBeGreaterThan(0);
    expect(Math.max(...levels())).toBeLessThan(12);

    await controls.getByRole('button', { name: 'Zum masuk' }).click();
    await expect(controls.getByText(/^Salinan data GIS diambil [^·]*$/)).toBeVisible();
    await expect.poll(() => Math.max(...levels())).toBe(14);
    await openCentre('Keluasan');
    await expect(popup).toContainText('Lot JUPEM 2024');
    await menu.click();
    await lots.uncheck();
    await expect(popup).toHaveCount(0);
});

test('only the map tiles that failed are asked for again', async ({ page }) => {
    let broken: string | null = null;
    let repaired = false;
    const { requested, controls } = await openGisMap(page, 'it', (path) => {
        if (path === 'gis-lots') { return { data: [{ total: 246971 }] }; }
        if (!path.startsWith('gis-lots/')) { return undefined; }
        broken ??= path;
        return path === broken && !repaired ? { status: 502 } : preparedTile(path);
    });
    await controls.getByRole('checkbox', { name: 'Lot JUPEM 2024' }).check();
    await expect(controls.getByText(/^1 bahagian peta gagal dimuatkan.*Mencuba semula secara automatik/)).toBeVisible();
    const tiles = () => requested.filter((path) => path.startsWith('gis-lots/'));
    const before = tiles().length;
    expect(before).toBeGreaterThan(1);

    // A second failure in a row must not end the retries.
    await page.clock.fastForward(12_000);
    await expect.poll(() => tiles().length).toBe(before + 1);
    await expect(controls.getByText(/^1 bahagian peta gagal dimuatkan/)).toBeVisible();
    repaired = true;
    await page.clock.fastForward(23_000);
    await expect(controls.getByText(/^Salinan data GIS diambil/)).toBeVisible();
    expect(tiles().slice(before)).toEqual([broken, broken]);
});

test('camera locations appear only when chosen and their details close with their record', async ({ page }) => {
    let cameras = [{ name: 'KAMERA ASAL', number: 'ISO-1' }];
    const { requested, controls, menu, popup, openCentre } = await openGisMap(page, 'enforcement', (path) => path === 'gis-features/cctv' ? { data: cameras.map(point) } : undefined);
    expect(requested).not.toContain('gis-features/cctv');
    const cctv = controls.getByRole('checkbox', { name: 'Lokasi CCTV Klang Selatan' });
    const refresh = async () => {
        const answered = page.waitForResponse('**/gis-features/cctv');
        await page.clock.fastForward(300_000);
        await answered;
    };

    await cctv.check();
    await expect(controls.getByText(/^1 rekod · diterima/)).toHaveCount(1);
    await openCentre('ISO-1');
    await expect(popup).toContainText('belum dipadankan dengan kamera siaran langsung');
    await menu.click();
    await cctv.uncheck();
    await expect(popup).toHaveCount(0);

    await cctv.check();
    await expect(controls.getByText(/^1 rekod · diterima/)).toHaveCount(1);
    // Opening details moved the map.
    await page.getByRole('button', { name: 'Papar seluruh daerah Klang' }).click();
    await openCentre('KAMERA ASAL');
    cameras = [{ name: 'KAMERA BAHARU', number: 'ISO-1' }];
    await refresh();
    await expect(popup).toHaveCount(0);
});

test('staff without CCTV access are not offered camera locations', async ({ page }) => {
    const { controls } = await openGisMap(page, 'management', () => undefined);
    await expect(controls.getByRole('checkbox', { name: 'Kemudahan awam', exact: true })).toBeVisible();
    await expect(controls.getByRole('checkbox', { name: /CCTV/ })).toHaveCount(0);
});

test('maps outside the GIS page, dashboard and command centre stay basic', async ({ page }) => {
    const { requested } = await openGisMap(page, 'it', () => undefined);
    for (const path of ['/traffic', '/drone']) {
        await page.goto(path);
        const menu = page.getByRole('button', { name: 'Pilih lapisan peta' }).first();
        await expect(menu).toBeVisible();
        requested.length = 0;
        await menu.click();
        await expect(page.getByRole('checkbox', { name: 'Rangkaian jalan' })).toBeVisible();
        await expect(page.getByRole('group', { name: 'Lapisan GIS MBDK' })).toHaveCount(0);
        expect(requested.filter((request) => request.startsWith('gis-'))).toEqual([]);
    }
});
