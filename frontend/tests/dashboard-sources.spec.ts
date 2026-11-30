import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

test('staff dashboard renders verified sources and retries a temporary forecast failure', async ({ page }, testInfo) => {
    const receivedAt = '2026-11-30T04:00:00Z';
    let forecastUnavailable = true;
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({
        json: { data: {
            authorized: true,
            csrfToken: 'test-token',
            user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'it' },
            permissions: [],
        } },
    }));
    await page.route('**/api/v1/dashboard/weather', (route) => {
        return forecastUnavailable
            ? route.fulfill({ status: 502, json: { message: 'Provider unavailable' } })
            : route.fulfill({ json: { data: [{ date: '2026-11-30', summary: 'Hujan', minTemp: 24, maxTemp: 31 }], meta: { receivedAt } } });
    });
    await page.route('**/api/v1/dashboard/gis', (route) => route.fulfill({
        json: { data: ['SEMPADAN MBDK', 'HOTSPOT BANJIR'], meta: { receivedAt } },
    }));
    await page.route('**/api/v1/dashboard/traffic', (route) => route.fulfill({
        json: { data: [{ id: '104000', name: 'Jalan Batu Nilam', status: 'inactive' }], meta: { receivedAt } },
    }));
    await page.route('**/api/v1/dashboard/flood-cameras', (route) => route.fulfill({
        json: { data: [{ id: '17', name: 'Bandar Klang', online: true }], meta: { receivedAt } },
    }));
    await page.route('**/api/v1/dashboard/air-quality', (route) => route.fulfill({
        json: { data: [{ station: 'Klang', index: 51, category: 'Sederhana', observedAt: '2026-11-30T11:00:00+08:00' }], meta: { receivedAt } },
    }));

    await page.goto('/dashboard');

    const weather = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Ramalan cuaca Klang' }) });
    await expect(weather.getByRole('status')).toHaveText('Sumber data tidak dapat dicapai.');
    forecastUnavailable = false;
    const retry = weather.getByRole('button', { name: 'Cuba semula' });
    await retry.focus();
    await retry.press('Enter');
    await expect(weather.getByText('24–31 °C')).toBeVisible();
    await expect(weather.getByText('Hujan', { exact: true })).toBeVisible();

    const flood = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Kamera banjir daerah Klang' }) });
    await flood.getByText('1 kamera, 1 dalam talian').click();
    await expect(flood.getByText('Bandar Klang', { exact: true })).toBeVisible();
    await expect(flood.getByRole('link', { name: 'Lihat imej kamera di portal JPS' })).toHaveAttribute('href', /districtId=6/);
    await expect(page.getByText('IPU 51', { exact: true })).toBeVisible();
    await expect(page.getByText('Sederhana', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Buka portal APIMS' })).toHaveAttribute('href', 'https://eqms.doe.gov.my/APIMS/main');

    await expect(page.getByText('SEMPADAN MBDK', { exact: true })).toBeVisible();
    await expect(page.getByText('Jalan Batu Nilam', { exact: true })).toBeVisible();
    await expect(page.getByText('Tidak aktif', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Buka peta GIS MBDK' })).toHaveAttribute('href', /ea886e0dd157448c953128f6b7cb3196/);
    await expect(page.getByRole('link', { name: 'Buka portal PPK' })).toHaveAttribute('href', 'https://mbdk.ppktechnology.org/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(testInfo.project.use.viewport!.width);

    await page.goto('/traffic');
    await expect(page.getByRole('heading', { name: 'Status persimpangan' })).toBeVisible();
    await expect(page.getByText('Peta asas', { exact: true })).toBeVisible();

    await page.goto('/gis');
    await expect(page.getByRole('heading', { name: 'Katalog lapisan GIS' })).toBeVisible();

    await page.goto('/disaster');
    await expect(page.getByRole('heading', { name: 'Indeks Pencemar Udara Klang' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kamera banjir daerah Klang' })).toBeVisible();
});
