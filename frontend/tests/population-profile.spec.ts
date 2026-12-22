import { expect, test } from '@playwright/test';

test('population report uses sourced records and saves demo key-in across reloads', async ({ page }, testInfo) => {
    test.skip(process.env.E2E_SESSION_MODE === 'true', 'Requires demo frontend.');
    await page.route('**/api/v1/district-population-years', (route) => route.abort());
    await page.route('**/api/v1/population-profiles', (route) => route.abort());
    await page.goto('/login');
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();
    await page.goto('/executive');

    await expect(page.getByRole('button', { name: 'Aduan', exact: true })).toHaveCount(0);
    await expect(page.getByText('Tahun rujukan terkini: 2024')).toBeVisible();
    const summary = page.getByRole('region', { name: 'Ringkasan populasi penduduk' });
    await expect(summary.locator('article')).toHaveCount(13);
    await expect(page.getByRole('region', { name: 'Profil sejarah kawasan MBDK' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Mukim utama' })).toHaveCount(0);
    const keyIn = page.getByRole('button', { name: 'Key in data tahun baharu', exact: true });
    await expect(keyIn).toHaveCount(1);
    const keyInBounds = await keyIn.boundingBox();
    const summaryBounds = await summary.boundingBox();
    expect(keyInBounds!.y + keyInBounds!.height).toBeLessThanOrEqual(summaryBounds!.y);
    await keyIn.click();
    await expect(page.getByRole('spinbutton', { name: 'Tahun rujukan' })).toHaveValue(String(new Date().getFullYear()));
    await page.getByRole('button', { name: 'Batal', exact: true }).click();
    await page.screenshot({ path: testInfo.outputPath('population-overview.png'), fullPage: true });
    await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('population-overview-light.png'), fullPage: true });
    await expect(summary.getByText('Jumlah penduduk · 2024').locator('xpath=ancestor::article[1]')).toContainText('Daerah Klang');
    await expect(summary.getByText('Perempuan · 2020').locator('xpath=ancestor::article[1]')).toContainText('Kawasan pentadbiran MBDK');
    await expect(page.getByText('Perempuan · 2024')).toHaveCount(0);
    await expect(page.getByText('Lelaki · 2024')).toHaveCount(0);
    await expect(page.getByText('Perempuan · 2020').locator('..').getByText('477,969')).toBeVisible();
    await expect(page.getByText('Lelaki · 2020').locator('..').getByText('543,331')).toBeVisible();
    await expect(page.getByText('Kepadatan penduduk · 2024').locator('..').getByText('1,852')).toBeVisible();
    await expect(page.getByText('Pendapatan isi rumah penengah · 2024').locator('..').getByText('RM 8,837')).toBeVisible();
    await expect(page.getByText('Pendapatan isi rumah purata · 2024').locator('..').getByText('RM 10,912')).toBeVisible();
    await expect(page.getByText('Jumlah penduduk · 2020')).toHaveCount(0);
    await expect(page.getByText('Kepadatan penduduk · 2020')).toHaveCount(0);
    await expect(page.getByText('Kadar penyertaan tenaga buruh · 2020')).toBeVisible();
    await expect(page.getByText('Luas kawasan · 2020')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Siri tahunan penduduk daerah Klang' }).getByText('1,174,900')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Siri tahunan penduduk daerah Klang' }).getByRole('row')).toHaveCount(2);
    await expect(page.getByRole('region', { name: 'Siri tahunan umur penduduk daerah Klang' }).getByText('838,900')).toBeVisible();
    await expect(page.getByText('1.183 Juta')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Trend trafik dan aduan' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Kemaskini 2024' }).click();
    await page.getByRole('spinbutton', { name: 'Jumlah penduduk' }).fill('1174901');
    await page.getByRole('spinbutton', { name: 'Perempuan' }).fill('500000');
    await page.getByRole('spinbutton', { name: 'Lelaki' }).fill('674901');
    await page.getByRole('button', { name: 'Simpan rekod' }).click();
    await expect(page.getByRole('status')).toContainText('Rekod daerah disimpan dalam pelayar ini.');

    await page.reload();
    await expect(page.getByRole('region', { name: 'Siri tahunan penduduk daerah Klang' }).getByText('1,174,901')).toBeVisible();
    await expect(page.getByText('Perempuan · 2024').locator('..').getByText('500,000')).toBeVisible();
    await expect(page.getByText('Lelaki · 2024').locator('..').getByText('674,901')).toBeVisible();
    await expect(summary.locator('article')).toHaveCount(13);
    await expect(page.getByText('Perempuan · 2020')).toHaveCount(0);
    await expect(page.getByText('Lelaki · 2020')).toHaveCount(0);
});

test('staff opens population report from the sidebar when the deployed API has no population routes', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session frontend.');
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', permissions: ['view-skb'],
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' },
    } } }));
    await page.route('**/api/v1/district-population-years', (route) => route.fulfill({ status: 404 }));
    await page.route('**/api/v1/population-profiles', (route) => route.fulfill({ status: 404 }));

    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard Pemantauan Bersepadu' })).toBeVisible();
    if (await page.getByRole('button', { name: 'Buka menu' }).isVisible()) {
        await page.getByRole('button', { name: 'Buka menu' }).click();
    }
    await page.getByRole('navigation', { name: 'Navigasi modul' }).getByRole('link', { name: 'Dashboard Eksekutif' }).click();

    await expect(page.getByRole('navigation', { name: 'Laporan eksekutif' }).getByRole('button', { name: 'Populasi Penduduk' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Tahun rujukan terkini: 2024')).toBeVisible();
    await expect(page.getByText('Jumlah penduduk · 2024').locator('..').getByText('1,174,900')).toBeVisible();
    await expect(page.getByText('Lelaki · 2020').locator('..').getByText('543,331')).toBeVisible();
    await expect(page.getByText('API belum tersedia.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Key in data tahun baharu' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Profil sejarah kawasan MBDK' })).toHaveCount(0);
});
