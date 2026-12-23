import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { SmartCityCatalogReport } from '../src/services/smartCityCatalog';

const source = JSON.parse(readFileSync(new URL('../public/smart-city-catalog.json', import.meta.url), 'utf8')) as SmartCityCatalogReport;
const year = Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date()));

async function mockCatalog(page: Page, staff = false) {
    const report = structuredClone(source);
    report.meta = { ...report.meta, live: true, year };
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: staff, csrfToken: 'catalog-csrf', permissions: [],
        user: staff ? { id: 1, name: 'Pegawai', email: 'staff@example.test', role: 'management' } : null,
    } } }));
    await page.route('**/api/v1/smart-city/catalog?*', (route) => route.fulfill({ json: report }));
    await page.route('**/api/v1/executive-indicators/smart-city?*', (route) => route.fulfill({ json: {
        data: [], meta: { catalog: {}, canWrite: staff },
    } }));
    return report;
}

async function openAllIndicators(page: Page) {
    const catalog = page.getByRole('region', { name: 'Domain Bandar Pintar', exact: true });
    await catalog.getByRole('button', { name: 'Pilih domain Smart Governance', exact: true }).click();
    await catalog.getByRole('button', { name: 'Semua domain', exact: true }).click();
}

test('public domain details stay collapsed until clicked and show a dropdown indicator', async ({ page }, info) => {
    await mockCatalog(page);
    await page.goto('/#bandar-pintar');
    const catalog = page.getByRole('region', { name: 'Domain Bandar Pintar', exact: true });
    const governance = catalog.getByRole('button', { name: 'Pilih domain Smart Governance', exact: true });
    const living = catalog.getByRole('button', { name: 'Pilih domain Smart Living', exact: true });
    await expect(governance).toHaveAttribute('aria-expanded', 'false');
    await expect(catalog.getByRole('searchbox')).toHaveCount(0);
    await expect(catalog.getByRole('button', { name: 'Senarai inisiatif', exact: true })).toHaveCount(0);
    await expect(governance.locator('svg')).toBeVisible();
    await catalog.screenshot({ path: info.outputPath('domains-collapsed.png') });
    await governance.click();
    await expect(governance).toHaveAttribute('aria-expanded', 'true');
    await expect(governance.locator('svg')).toHaveClass(/rotate-180/);
    await expect(catalog.getByText('1–9 daripada 9 indikator', { exact: true })).toBeVisible();
    await living.click();
    await expect(governance).toHaveAttribute('aria-expanded', 'false');
    await expect(living).toHaveAttribute('aria-expanded', 'true');
    await expect(catalog.getByText('1–10 daripada 13 indikator', { exact: true })).toBeVisible();
    await catalog.screenshot({ path: info.outputPath('domain-expanded.png') });
    await living.click();
    await expect(living).toHaveAttribute('aria-expanded', 'false');
    await expect(living.locator('svg')).not.toHaveClass(/rotate-180/);
    await expect(catalog.getByRole('searchbox')).toHaveCount(0);
    await governance.focus();
    await governance.press('Enter');
    await expect(governance).toHaveAttribute('aria-expanded', 'true');
    await governance.press('Space');
    await expect(governance).toHaveAttribute('aria-expanded', 'false');
});

test('public homepage exposes seven domains, workbook relationships and clickable references', async ({ page }, info) => {
    await mockCatalog(page);
    await page.goto('/');
    await page.getByRole('link', { name: 'Bandar Pintar', exact: true }).click();
    const catalog = page.getByRole('region', { name: 'Domain Bandar Pintar', exact: true });
    await expect(catalog.getByRole('button', { name: /^Pilih domain / })).toHaveCount(7);
    await expect(catalog.getByText('85 pemetaan domain belum disahkan JPB.', { exact: true })).toBeVisible();
    await openAllIndicators(page);
    await expect(catalog.getByRole('button', { name: 'Belum dipetakan (0)' })).toBeVisible();
    await catalog.getByRole('button', { name: /City Services Requested Online/ }).click();
    const details = catalog.locator('article').first();
    await expect(details.getByRole('list').first().getByRole('listitem')).toHaveCount(5);
    await expect(details).toContainText('Smart Community');
    await expect(details).toContainText('Status belum direkodkan');
    await expect(catalog.getByRole('button', { name: 'Kemaskini pemetaan & pautan' })).toHaveCount(0);
    await catalog.getByRole('button', { name: /E-Submission/ }).click();
    const link = catalog.getByRole('link', { name: /osc3plus.kpkt.gov.my/ });
    await expect(link).toHaveAttribute('href', 'https://osc3plus.kpkt.gov.my/staff/login');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(catalog.getByText('Pautan sumber ini belum dipadankan kepada inisiatif tertentu.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Selamat Datang ke Bandaraya Diraja Klang' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    await catalog.screenshot({ path: info.outputPath('homepage-smart-city.png') });
});

test('domain browsing retains initiative access after a mapping is explicitly cleared', async ({ page }) => {
    const report = await mockCatalog(page);
    for (const indicator of report.data.indicators) {
        if (indicator.domain === 'governance') { indicator.domain = null; indicator.domain_mapping_note = null; }
    }
    await page.goto('/#bandar-pintar');
    const catalog = page.getByRole('region', { name: 'Domain Bandar Pintar', exact: true });
    await catalog.getByRole('button', { name: 'Pilih domain Smart Governance' }).click();
    await expect(catalog.getByText('Belum ada indikator dipetakan kepada domain ini.')).toBeVisible();
    await catalog.getByRole('button', { name: 'Senarai inisiatif', exact: true }).click();
    await expect(catalog.getByText('1–10 daripada 18 inisiatif', { exact: true })).toBeVisible();
    await catalog.getByRole('button', { name: 'Pilih domain Smart Community' }).click();
    await catalog.getByRole('searchbox', { name: 'Cari indikator atau inisiatif' }).fill('iBantu');
    await expect(catalog.getByText('1–1 daripada 1 inisiatif', { exact: true })).toBeVisible();
    await expect(catalog).toContainText('Memperluaskan penggunaan platform interaksi digital');
});

test('provisional domain filters preserve initiatives from other domains', async ({ page }) => {
    const report = await mockCatalog(page);
    report.data.indicators.forEach((indicator, index) => { indicator.domain = index === 0 ? 'governance' : null; });
    await page.goto('/#bandar-pintar');
    const catalog = page.getByRole('region', { name: 'Domain Bandar Pintar', exact: true });
    await catalog.getByRole('button', { name: 'Pilih domain Smart Governance' }).click();
    await expect(catalog.getByText('1–1 daripada 1 indikator', { exact: true })).toBeVisible();
    await catalog.getByRole('button', { name: /City Services Requested Online/ }).click();
    await expect(catalog).toContainText('Pemetaan sementara · menunggu JPB');
    await expect(catalog).toContainText('Smart Community');
    await expect(catalog).toContainText('Memperluaskan penggunaan platform interaksi digital');
});

test('all 85 provisional indicators appear under seven domains and explain missing source initiatives', async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/#bandar-pintar');
    const catalog = page.getByRole('region', { name: 'Domain Bandar Pintar', exact: true });
    for (const [domain, count] of [['Smart Governance', 9], ['Smart Economy', 4], ['Smart Community', 8], ['Smart Living', 13], ['Smart Mobility', 16], ['Smart Environment', 30], ['Smart Digital Infrastructure', 5]] as const) {
        const button = catalog.getByRole('button', { name: `Pilih domain ${domain}`, exact: true });
        await expect(button).toContainText(`${count} indikator`);
        await button.click();
        await expect(catalog.getByText(`1–${Math.min(10, count)} daripada ${count} indikator`, { exact: true })).toBeVisible();
        await expect(catalog.getByText('Pemetaan sementara · menunggu JPB', { exact: false }).first()).toBeVisible();
    }
    await catalog.getByRole('button', { name: 'Semua domain', exact: true }).click();
    await catalog.getByRole('searchbox').fill('Electrical & thermal energy');
    await catalog.getByRole('button', { name: /Electrical & thermal energy/ }).click();
    await expect(catalog.getByText(/Tiada inisiatif dirujuk dalam Excel\./)).toBeVisible();
    await expect(catalog.getByText('Tiada inisiatif dipautkan setakat ini.', { exact: true })).toBeVisible();
});

test('search and pagination expose the last indicator and unresolved source references', async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/#bandar-pintar');
    const catalog = page.getByRole('region', { name: 'Domain Bandar Pintar', exact: true });
    await openAllIndicators(page);
    await catalog.getByRole('button', { name: 'Seterusnya', exact: true }).click();
    await expect(catalog.getByText('11–20 daripada 85 indikator', { exact: true })).toBeVisible();
    await catalog.getByRole('searchbox').fill('Water Distribution Network');
    await catalog.getByRole('button', { name: /Water Distribution Network/ }).click();
    await expect(catalog.getByRole('link', { name: /www.airselangor.com/ })).toHaveAttribute('href', 'https://www.airselangor.com/?lang=en');
    await catalog.getByRole('searchbox').fill(source.data.indicators[37].name);
    await catalog.getByRole('button', { name: /Real-time Online Traffic/i }).click();
    await expect(catalog.getByText('Rujukan inisiatif 433 dalam Excel belum dikenal pasti dan menunggu semakan.')).toBeVisible();
});

test('API failure displays a labelled source snapshot and complete failure can be retried', async ({ page }) => {
    await mockCatalog(page);
    await page.route('**/api/v1/smart-city/catalog?*', (route) => route.fulfill({ status: 503 }));
    await page.goto('/#bandar-pintar');
    await expect(page.getByText(/^Salinan rujukan Excel\./)).toBeVisible();
    await openAllIndicators(page);
    await expect(page.getByRole('button', { name: 'Belum dipetakan (0)' })).toBeVisible();
    await page.route('**/smart-city-catalog.json', (route) => route.fulfill({ status: 503 }));
    await page.reload();
    await expect(page.getByRole('button', { name: 'Cuba semula katalog' })).toBeVisible();
    const report = structuredClone(source); report.meta.live = true;
    await page.route('**/api/v1/smart-city/catalog?*', (route) => route.fulfill({ json: report }));
    await page.getByRole('button', { name: 'Cuba semula katalog' }).click();
    await openAllIndicators(page);
    await expect(page.getByRole('button', { name: 'Belum dipetakan (0)' })).toBeVisible();
});

test('staff can publish mapping and link ownership and the public homepage reflects them', async ({ page }, info) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    const report = await mockCatalog(page, true);
    await page.route('**/api/v1/smart-city/indicators/1', async (route) => {
        expect(route.request().headers()['x-csrf-token']).toBe('catalog-csrf');
        const input = route.request().postDataJSON();
        Object.assign(report.data.indicators[0], input);
        await route.fulfill({ json: { data: report.data.indicators[0] } });
    });
    await page.goto('/smart-city');
    await page.getByRole('button', { name: /City Services Requested Online/ }).click();
    await page.getByRole('button', { name: 'Kemaskini pemetaan & pautan' }).click();
    const form = page.getByRole('form', { name: 'Kemaskini pemetaan indikator 1', exact: true });
    await form.getByRole('combobox', { name: 'Domain indikator', exact: true }).selectOption('governance');
    await form.getByLabel('Asas pemetaan domain (pilihan)').fill('Semakan sementara berdasarkan perkhidmatan PBT.');
    await form.getByRole('button', { name: 'Tambah pautan' }).click();
    await form.getByLabel('Nama pautan 1', { exact: true }).fill('Platform interaksi digital');
    await form.getByLabel('URL pautan 1', { exact: true }).fill('https://www.mbdk.gov.my/');
    await form.getByRole('combobox', { name: 'Inisiatif pemilik pautan 1', exact: true }).selectOption('37');
    await form.screenshot({ path: info.outputPath('staff-mapping-editor.png') });
    await form.getByRole('button', { name: 'Simpan pemetaan' }).click();
    await expect(page.getByText('Pemetaan indikator 1 berjaya disimpan.')).toBeVisible();
    await page.goto('/#bandar-pintar');
    await page.getByRole('button', { name: 'Pilih domain Smart Governance' }).click();
    await page.getByRole('button', { name: /City Services Requested Online/ }).click();
    const catalog = page.getByRole('region', { name: 'Domain Bandar Pintar', exact: true });
    await expect(catalog).toContainText('Pemetaan sementara · menunggu JPB');
    await expect(catalog).toContainText('Semakan sementara berdasarkan perkhidmatan PBT.');
    await expect(catalog.getByRole('link', { name: 'Platform interaksi digital (tab baharu)', exact: true })).toHaveAttribute('href', 'https://www.mbdk.gov.my/');
    await expect(catalog.getByRole('button', { name: 'Kemaskini pemetaan & pautan' })).toHaveCount(0);
});

test('a failed mapping save keeps staff input available for correction', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    await mockCatalog(page, true);
    await page.route('**/api/v1/smart-city/indicators/1', (route) => route.fulfill({ status: 422, json: { errors: { domain: ['Domain belum sah.'] } } }));
    await page.goto('/smart-city');
    await page.getByRole('button', { name: /City Services Requested Online/ }).click();
    await page.getByRole('button', { name: 'Kemaskini pemetaan & pautan' }).click();
    await page.getByRole('combobox', { name: 'Domain indikator', exact: true }).selectOption('governance');
    await page.getByRole('button', { name: 'Simpan pemetaan' }).click();
    await expect(page.getByRole('alert')).toHaveText('Domain belum sah.');
    await expect(page.getByRole('combobox', { name: 'Domain indikator', exact: true })).toHaveValue('governance');
    await expect(page.getByRole('button', { name: 'Simpan pemetaan' })).toBeEnabled();
});

test('staff status key-in retains the annual reference and becomes visible on the public homepage', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    const report = await mockCatalog(page, true);
    const initiative = report.data.initiatives[0];
    const annual = { ...initiative, id: 7, year, source: 'Laporan JTM', status: 'planned' };
    await page.route('**/api/v1/executive-indicators/smart-city?*', (route) => route.fulfill({ json: {
        data: [annual], meta: { catalog: {}, canWrite: true },
    } }));
    await page.route('**/api/v1/executive-indicators/smart-city', async (route) => {
        expect(route.request().headers()['x-csrf-token']).toBe('catalog-csrf');
        const input = route.request().postDataJSON();
        expect(input.code).toBe('1'); expect(input.year).toBe(year); expect(input.source).toBe('Laporan JTM');
        Object.assign(annual, input);
        report.data.initiatives[0].status = input.status;
        await route.fulfill({ json: { data: annual } });
    });
    await page.goto('/smart-city');
    await page.getByRole('button', { name: 'Senarai inisiatif', exact: true }).click();
    await page.getByRole('button', { name: 'Kemaskini status 1', exact: true }).click();
    const form = page.getByRole('form', { name: 'Borang key-in indikator' });
    await expect(form.getByLabel('Rujukan sumber (pilihan)')).toHaveValue('Laporan JTM');
    await form.getByRole('combobox', { name: 'Status pelaksanaan', exact: true }).selectOption('completed');
    await form.getByRole('button', { name: 'Simpan rekod', exact: true }).click();
    await expect(page.getByText('Status pelaksanaan berjaya disimpan.')).toBeVisible();
    await page.goto('/#bandar-pintar');
    await openAllIndicators(page);
    await page.getByRole('button', { name: /City Services Requested Online/ }).click();
    const firstInitiative = page.getByRole('region', { name: 'Domain Bandar Pintar' }).locator('article').first().getByRole('listitem').first();
    await expect(firstInitiative).toContainText('Selesai');
    await expect(firstInitiative.getByRole('button')).toHaveCount(0);
});
