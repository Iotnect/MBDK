import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires staff session mode.');

test('official GIS layers load independently and can be toggled and retried', async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'it' }, permissions: [],
    } } }));
    let failed = true;
    const requested: string[] = [];
    await page.route('**/api/v1/dashboard/gis-features/*', (route) => {
        const id = new URL(route.request().url()).pathname.split('/').pop()!;
        requested.push(id);
        if (id === 'flood-hotspots' && failed) { return route.fulfill({ status: 502, json: {} }); }
        const geometry = id === 'signals'
            ? { type: 'Point', coordinates: [101.43, 3.01] }
            : { type: 'Polygon', coordinates: [[[101.4, 3], [101.45, 3], [101.45, 3.05], [101.4, 3]]] };
        return route.fulfill({ json: { data: [{ type: 'Feature', properties: { LOKASI: 'Lokasi ujian' }, geometry }], meta: { receivedAt: '2026-12-14T03:00:00Z' } } });
    });
    await page.route('**/api/v1/dashboard/gis', (route) => route.fulfill({ json: { data: [], meta: { receivedAt: '2026-12-14T03:00:00Z' } } }));
    await page.goto('/gis');
    await expect(page.getByRole('heading', { name: 'Peta GIS MBDK' })).toBeVisible();
    const signal = page.getByRole('checkbox', { name: 'Lampu isyarat', exact: true });
    await expect(signal).toBeChecked();
    await expect(page.getByText('Lapisan GIS tidak dapat dimuatkan.')).toBeVisible();
    await expect(page.getByText(/1 rekod · diterima/)).toHaveCount(3);
    const canvas = page.locator('.leaflet-overlay-pane canvas').first();
    await expect(canvas).toBeVisible();
    await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).not.toEqual('');
    const withSignals = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
    await signal.uncheck();
    await expect(signal).not.toBeChecked();
    await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).not.toEqual(withSignals);
    await signal.check();
    failed = false;
    await page.getByRole('button', { name: 'Cuba semula lapisan GIS' }).click();
    await expect(page.getByText('Lapisan GIS tidak dapat dimuatkan.')).toHaveCount(0);
    await expect(page.getByText(/1 rekod · diterima/)).toHaveCount(4);
    expect(requested.filter((id) => id === 'flood-hotspots').length).toBeGreaterThan(1);
    await page.getByRole('button', { name: 'Hanya Lampu isyarat' }).click();
    await expect(signal).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Sempadan MBDK', exact: true })).not.toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Hotspot banjir', exact: true })).not.toBeChecked();
    await page.getByRole('checkbox', { name: 'Hotspot banjir', exact: true }).check();
    await expect(signal).toBeChecked();
    await page.getByRole('button', { name: 'Papar semua lapisan' }).click();
    await expect(page.getByRole('checkbox', { name: 'Sempadan Daerah Klang', exact: true })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Sempadan MBDK', exact: true })).toBeChecked();
    await expect(signal).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Hotspot banjir', exact: true })).toBeChecked();
    await page.goto('/dashboard');
    await expect(page.getByRole('checkbox', { name: 'Sempadan MBDK', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Papar semua lapisan' })).toHaveCount(0);
    await page.goto('/command-centre');
    await expect(page.getByRole('checkbox', { name: 'Hotspot banjir', exact: true })).toBeVisible();
});

