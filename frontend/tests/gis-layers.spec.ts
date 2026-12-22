import { expect, test, type Locator } from '@playwright/test';

function findMapColor(canvas: Locator, color: [number, number, number]) {
    return canvas.evaluateAll((elements: HTMLCanvasElement[], [red, green, blue]) => {
        for (const element of elements) {
            const pixels = element.getContext('2d')!.getImageData(0, 0, element.width, element.height).data;
            const match = pixels.findIndex((channel, index) => index % 4 === 0
                && channel === red && pixels[index + 1] === green && pixels[index + 2] === blue && pixels[index + 3] === 255);
            if (match < 0) { continue; }
            const bounds = element.getBoundingClientRect();
            const mapBounds = element.closest('.leaflet-container')!.getBoundingClientRect();
            const pixel = match / 4;
            return {
                x: bounds.left - mapBounds.left + (pixel % element.width) * bounds.width / element.width,
                y: bounds.top - mapBounds.top + Math.floor(pixel / element.width) * bounds.height / element.height,
            };
        }
        return null;
    }, color);
}

test.beforeEach(async ({ page }) => {
    await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
});

test('official GIS layers load independently and can be toggled and retried', async ({ page }, testInfo) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires staff session mode.');

    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'it' }, permissions: [],
    } } }));
    await page.route('**/klang.geojson', (route) => route.fulfill({ json: {
        type: 'FeatureCollection', snapshot: '2026-12-14', features: [{
            type: 'Feature', properties: { kind: 'boundary', name: 'Daerah Klang' },
            geometry: { type: 'Polygon', coordinates: [[[101.35, 2.94], [101.51, 2.94], [101.51, 3.08], [101.35, 3.08], [101.35, 2.94]]] },
        }],
    } }));
    let failed = true;
    const requested: string[] = [];
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: { data: [], meta: { receivedAt: '2026-12-14T03:00:00Z' } } }));
    await page.route('**/api/v1/dashboard/gis-features/*', (route) => {
        const id = new URL(route.request().url()).pathname.split('/').pop()!;
        requested.push(id);
        if (id === 'flood-hotspots' && failed) { return route.fulfill({ status: 502, json: {} }); }
        const geometry = id === 'signals'
            ? { type: 'Point', coordinates: [101.43, 3.01] }
            : { type: 'Polygon', coordinates: [[[101.4, 3], [101.45, 3], [101.45, 3.05], [101.4, 3.05], [101.4, 3]]] };
        return route.fulfill({ json: { data: [{ type: 'Feature', properties: { LOKASI: 'Lokasi ujian' }, geometry }], meta: { receivedAt: '2026-12-14T03:00:00Z' } } });
    });
    await page.goto('/gis');
    await expect(page.getByRole('heading', { name: 'Peta GIS MBDK' })).toBeVisible();
    const menu = page.getByRole('button', { name: 'Pilih lapisan peta' });
    await menu.click();
    const controls = page.getByRole('group', { name: 'Lapisan GIS MBDK' });
    await expect(controls.getByRole('checkbox')).toHaveCount(4);
    const signal = controls.getByRole('checkbox', { name: 'Lampu isyarat', exact: true });
    await expect(signal).toBeChecked();
    await expect(page.getByText('Lapisan GIS tidak dapat dimuatkan.')).toBeVisible();
    await expect(page.getByText(/1 rekod · diterima/)).toHaveCount(3);
    const canvas = page.locator('.leaflet-overlay-pane canvas');
    const signalPosition = () => findMapColor(canvas, [234, 179, 8]);
    await expect.poll(signalPosition).not.toBeNull();
    const position = (await signalPosition())!;
    await menu.click();
    const map = page.getByLabel('Peta interaktif daerah Klang', { exact: true });
    if (testInfo.project.use.hasTouch) {
        await map.tap({ position });
    } else {
        await map.click({ position });
    }
    await expect(map.locator('.leaflet-popup-content')).toContainText('Lokasi aset dalam GIS MBDK');
    await menu.click();
    await signal.uncheck();
    await expect.poll(signalPosition).toBeNull();
    await signal.check();
    failed = false;
    await page.getByRole('button', { name: 'Cuba semula lapisan GIS' }).click();
    await expect(page.getByText('Lapisan GIS tidak dapat dimuatkan.')).toHaveCount(0);
    await expect(page.getByText(/1 rekod · diterima/)).toHaveCount(4);
    await expect.poll(signalPosition).not.toBeNull();
    expect(requested.filter((id) => id === 'flood-hotspots').length).toBeGreaterThan(1);

    await page.goto('/dashboard');
    await expect(page.getByRole('group', { name: 'Lapisan GIS MBDK' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    await expect(page.getByRole('checkbox', { name: 'Sempadan MBDK', exact: true })).toBeVisible();
    await page.goto('/command-centre');
    await expect(page.getByRole('group', { name: 'Lapisan GIS MBDK' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    await expect(page.getByRole('checkbox', { name: 'Hotspot banjir', exact: true })).toBeVisible();
});

test('the demo GIS page toggles the roads shown on the map', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE === 'true', 'Requires demo mode.');

    await page.addInitScript(() => {
        localStorage.setItem('mbdk-demo-auth', 'true');
        localStorage.setItem('mbdk-demo-role', 'it');
    });
    await page.goto('/gis');
    await page.getByRole('button', { name: 'Pilih lapisan peta' }).click();
    const roads = page.getByRole('checkbox', { name: 'Rangkaian jalan' });
    await expect(roads).toBeEnabled();
    const canvas = page.locator('.leaflet-overlay-pane canvas');
    const roadPosition = () => findMapColor(canvas, [156, 88, 21]);
    await expect.poll(roadPosition).not.toBeNull();

    await roads.uncheck();
    await expect.poll(roadPosition).toBeNull();
    await roads.check();
    await expect.poll(roadPosition).not.toBeNull();
});

