import { expect, test } from '@playwright/test';

test('keying in a new population year immediately updates all dashboard charts', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session frontend.');
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', permissions: [],
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' },
    } } }));
    let saved: object | null = null;
    await page.route('**/api/v1/district-population-years', (route) => {
        if (route.request().method() === 'PUT') {
            expect(route.request().headers()['x-csrf-token']).toBe('test-token');
            saved = route.request().postDataJSON();
            return route.fulfill({ json: { data: saved } });
        }
        return saved ? route.fulfill({ json: { data: [saved] } }) : route.fulfill({ path: 'public/district-population-years.json', contentType: 'application/json' });
    });
    await page.route('**/api/v1/population-profiles', (route) => route.fulfill({ path: 'public/population-profile.json', contentType: 'application/json' }));
    await page.goto('/executive');
    await expect(page.getByText('Jumlah penduduk · 2024')).toBeVisible();
    await page.getByRole('button', { name: 'Key in data tahun baharu', exact: true }).click();
    for (const [name, value] of [
        ['Tahun rujukan', '2025'], ['Jumlah penduduk', '1200000'], ['Perempuan', '550000'], ['Lelaki', '650000'],
        ['Kepadatan (penduduk/km²)', '2000'], ['Pendapatan isi rumah penengah (RM)', '9000'], ['Pendapatan isi rumah purata (RM)', '11000'],
        ['Umur 0–14', '200000'], ['Umur 15–64', '900000'], ['Umur 65 ke atas', '100000'],
        ['Melayu', '600000'], ['Bumiputera lain', '20000'], ['Cina', '250000'], ['India', '190000'],
        ['Warganegara lain', '10000'], ['Bukan warganegara', '130000'], ['Kadar kemiskinan mutlak (%)', '1.5'],
    ]) { await page.getByRole('spinbutton', { name, exact: true }).fill(value); }
    await page.getByRole('textbox', { name: 'Pautan sumber' }).fill('https://example.test/population');
    await page.getByRole('button', { name: 'Simpan rekod', exact: true }).click();

    await expect(page.getByText('Jumlah penduduk · 2025').locator('..')).toContainText('1,200,000');
    await expect(page.getByRole('region', { name: 'Populasi mengikut umur' })).toContainText('Daerah Klang · 2025');
    await expect(page.getByText('Umur 15–64 · 2025').locator('..')).toContainText('900,000');
    await expect(page.getByRole('region', { name: 'Komposisi jantina' })).toContainText('Daerah Klang · 2025');
    await expect(page.getByText('Perempuan · 2025').locator('..')).toContainText('550,000');
    await expect(page.getByText('Lelaki · 2025').locator('..')).toContainText('650,000');
    await expect(page.getByRole('region', { name: 'Pendapatan isi rumah', exact: true }).getByText('Purata · 2025').locator('..')).toContainText('RM 11,000');
    await expect(page.getByText('Pendapatan penengah · 2025').locator('..')).toContainText('RM 9,000');
    const ethnicity = page.getByRole('region', { name: 'Komposisi etnik' });
    await expect(ethnicity).toContainText('Daerah Klang · 2025');
    await expect(ethnicity.getByText('Melayu · 2025').locator('..')).toContainText('600,00050%');
    await expect(ethnicity.getByRole('link')).toHaveAttribute('href', 'https://example.test/population');
    await expect(page.getByText('Kadar kemiskinan mutlak · 2025').locator('..')).toContainText('1.5%');
    await expect(page.getByRole('region', { name: 'Rekod pekerjaan' })).toContainText('Kawasan pentadbiran MBDK · 2020');
    await expect(page.getByRole('table')).toHaveCount(0);
    await page.reload();
    await expect(page.getByText('Jumlah penduduk · 2025').locator('..')).toContainText('1,200,000');
});

test('executive population metrics and all charts fit in one desktop viewport', async ({ page }, testInfo) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true' || testInfo.project.name !== 'desktop-chrome', 'Requires desktop session frontend.');
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', permissions: [],
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' },
    } } }));
    await page.route('**/api/v1/district-population-years', (route) => route.fulfill({ path: 'public/district-population-years.json', contentType: 'application/json' }));
    await page.route('**/api/v1/population-profiles', (route) => route.fulfill({ path: 'public/population-profile.json', contentType: 'application/json' }));

    await page.goto('/executive');

    const summary = page.getByRole('region', { name: 'Ringkasan populasi penduduk' });
    await expect(summary.locator('article')).toHaveCount(5);
    for (const viewport of [{ width: 1366, height: 768 }, { width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
        await page.setViewportSize(viewport);
        await page.evaluate(() => window.scrollTo(0, 0));
        for (const title of ['Populasi mengikut umur', 'Pendapatan isi rumah', 'Komposisi jantina', 'Komposisi etnik', 'Rekod pekerjaan']) {
            const chart = summary.getByRole('region', { name: title, exact: true });
            await expect(chart).toBeVisible();
            await expect.poll(async () => {
                const bounds = await chart.boundingBox();
                return bounds !== null && bounds.y >= 0 && bounds.y + bounds.height <= viewport.height && bounds.x >= 0 && bounds.x + bounds.width <= viewport.width;
            }).toBe(true);
        }
        for (const card of await summary.locator('article').all()) {
            await expect(card).toBeInViewport({ ratio: 1 });
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await page.screenshot({ path: testInfo.outputPath(`population-${viewport.width}x${viewport.height}.png`) });
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
    for (const title of ['Populasi mengikut umur', 'Pendapatan isi rumah', 'Komposisi jantina', 'Komposisi etnik', 'Rekod pekerjaan']) {
        await expect(summary.getByRole('region', { name: title, exact: true })).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: testInfo.outputPath('population-1280x720-light.png') });
});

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
    await expect(summary.locator('article')).toHaveCount(5);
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
    const gender = summary.getByRole('region', { name: 'Komposisi jantina' });
    await expect(gender).toContainText('Kawasan pentadbiran MBDK · 2020');
    await expect(gender.locator('.recharts-pie')).toHaveCount(1);
    await expect(summary.getByRole('region', { name: 'Populasi mengikut umur' })).toContainText('71.4%');
    await expect(page.getByText('Perempuan · 2024')).toHaveCount(0);
    await expect(page.getByText('Lelaki · 2024')).toHaveCount(0);
    await expect(page.getByText('Perempuan · 2020').locator('..').getByText('477,969')).toBeVisible();
    await expect(page.getByText('Lelaki · 2020').locator('..').getByText('543,331')).toBeVisible();
    await expect(page.getByText('Kepadatan penduduk · 2024').locator('..').getByText('1,852')).toBeVisible();
    await expect(page.getByText('Pendapatan penengah · 2024').locator('..').getByText('RM 8,837')).toBeVisible();
    await expect(summary.getByRole('region', { name: 'Pendapatan isi rumah', exact: true }).getByText('Purata · 2024').locator('..')).toContainText('RM 10,912');
    const ethnicity = summary.getByRole('region', { name: 'Komposisi etnik' });
    await expect(ethnicity).toContainText('Daerah Klang · 2024');
    await expect(ethnicity.getByText('Melayu · 2024').locator('..')).toContainText('554,60047.22%');
    await expect(ethnicity.getByText('Bukan warganegara · 2024').locator('..')).toContainText('154,100');
    await expect(ethnicity.getByRole('link')).toHaveAttribute('href', 'https://open.dosm.gov.my/data-catalogue/population_district');
    await expect(page.getByText('Kadar kemiskinan mutlak · 2024').locator('..')).toContainText('1.0%');
    await expect(summary.getByRole('link', { name: 'open.dosm.gov.my', exact: true })).toHaveAttribute('href', 'https://open.dosm.gov.my/data-catalogue/hies_district');
    await expect(page.getByText('Jumlah penduduk · 2020')).toHaveCount(0);
    await expect(page.getByText('Kepadatan penduduk · 2020')).toHaveCount(0);
    await expect(page.getByText('Kadar penyertaan tenaga buruh · 2020')).toBeVisible();
    await expect(page.getByText('Luas kawasan · 2020')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Siri tahunan penduduk daerah Klang' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Siri tahunan umur penduduk daerah Klang' })).toHaveCount(0);
    await expect(page.getByText('1.183 Juta')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Trend trafik dan aduan' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Kemaskini 2024' }).click();
    await page.getByRole('spinbutton', { name: 'Jumlah penduduk' }).fill('1174901');
    await page.getByRole('spinbutton', { name: 'Perempuan' }).fill('500000');
    await page.getByRole('spinbutton', { name: 'Lelaki' }).fill('674901');
    await page.getByRole('button', { name: 'Simpan rekod' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Rekod daerah disimpan dalam pelayar ini.' })).toBeVisible();

    await page.reload();
    await expect(page.getByText('Jumlah penduduk · 2024').locator('..')).toContainText('1,174,901');
    await expect(page.getByText('Perempuan · 2024').locator('..').getByText('500,000')).toBeVisible();
    await expect(page.getByText('Lelaki · 2024').locator('..').getByText('674,901')).toBeVisible();
    await expect(summary.locator('article')).toHaveCount(5);
    await expect(gender).toContainText('Daerah Klang · 2024');
    await expect(page.getByText('Perempuan · 2020')).toHaveCount(0);
    await expect(page.getByText('Lelaki · 2020')).toHaveCount(0);
});

test('population charts use a complete year instead of mixing partial newer records', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session frontend.');
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', permissions: [],
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' },
    } } }));
    const complete = {
        year: 2024, residents: 1000, women: 400, men: 600, density: 2,
        median_household_income: 8000, mean_household_income: 10000,
        age_0_14: 200, age_15_64: 700, age_65_plus: 100,
        source_url: 'https://example.test/population',
    };
    await page.route('**/api/v1/district-population-years', (route) => route.fulfill({ json: { data: [
        { ...complete, year: 2025, residents: 1100, women: 450, men: null, age_15_64: null }, complete,
    ] } }));
    await page.route('**/api/v1/population-profiles', (route) => route.fulfill({ status: 404 }));

    await page.goto('/executive');

    const gender = page.getByRole('region', { name: 'Komposisi jantina' });
    await expect(gender).toContainText('Daerah Klang · 2024');
    await expect(gender.getByText('Perempuan · 2024').locator('..')).toContainText('400');
    await expect(gender.getByText('Lelaki · 2024').locator('..')).toContainText('600');
    await expect(gender.getByText('Perempuan · 2025')).toHaveCount(0);
    const age = page.getByRole('region', { name: 'Populasi mengikut umur' });
    await expect(age).toContainText('Daerah Klang · 2024');
    await expect(age).toContainText('70.0%');
    await expect(page.getByText('Jumlah penduduk · 2025').locator('..')).toContainText('1,100');
});

test('zero gender counts display zero percentages without a misleading donut', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session frontend.');
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', permissions: [],
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' },
    } } }));
    await page.route('**/api/v1/district-population-years', (route) => route.fulfill({ json: { data: [{
        year: 2025, residents: 0, women: 0, men: 0, density: 0,
        median_household_income: 0, mean_household_income: 0,
        age_0_14: null, age_15_64: null, age_65_plus: null, source_url: 'https://example.test/population',
    }] } }));
    await page.route('**/api/v1/population-profiles', (route) => route.fulfill({ json: { data: [] } }));

    await page.goto('/executive');

    const gender = page.getByRole('region', { name: 'Komposisi jantina' });
    await expect(gender.getByText('0%', { exact: true })).toHaveCount(2);
    await expect(gender.locator('.recharts-pie')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Populasi mengikut umur' })).toContainText('Pecahan lengkap bagi satu tahun belum tersedia.');
    await expect(page.getByText(/NaN|Infinity/)).toHaveCount(0);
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
