import { expect, test } from '@playwright/test';

test('population report uses sourced records and saves demo key-in across reloads', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE === 'true', 'Requires demo frontend.');
    await page.route('**/api/v1/population-profiles', (route) => route.abort());
    await page.route('**/api/v1/district-population-years', (route) => route.abort());
    await page.goto('/login');
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();
    await page.goto('/executive');

    await expect(page.getByText('1,021,300')).toBeVisible();
    await expect(page.getByText('477,969')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Siri tahunan penduduk daerah Klang' }).getByText('1,174,900')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Siri tahunan penduduk daerah Klang' }).getByRole('row')).toHaveCount(2);
    await expect(page.getByRole('region', { name: 'Siri tahunan umur penduduk daerah Klang' }).getByText('838,900')).toBeVisible();
    await expect(page.getByText('1.183 Juta')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Trend trafik dan aduan' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Kemaskini', exact: true }).click();
    await page.getByRole('textbox', { name: 'Sumber laporan' }).fill('Laporan populasi kemas kini');
    await page.getByRole('button', { name: 'Simpan rekod' }).click();
    await expect(page.getByRole('status')).toContainText('Rekod disimpan dalam pelayar ini.');

    await page.reload();
    await expect(page.getByRole('link', { name: 'Laporan populasi kemas kini' })).toBeVisible();
});

test('staff sees sourced records when the deployed API has no population routes', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session frontend.');
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', permissions: [],
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' },
    } } }));
    await page.route('**/api/v1/population-profiles', (route) => route.fulfill({ status: 404 }));
    await page.route('**/api/v1/district-population-years', (route) => route.fulfill({ status: 404 }));

    await page.goto('/executive');

    await expect(page.getByText('1,021,300')).toBeVisible();
    await expect(page.getByText('1,174,900')).toBeVisible();
    await expect(page.getByText('API belum tersedia.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Key-in tahun baharu' })).toHaveCount(0);
});
