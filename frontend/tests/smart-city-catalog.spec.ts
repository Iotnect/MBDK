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

const region = (page: Page) => page.getByRole('region', { name: 'Bandar Pintar Klang', exact: true });
const domainButton = (page: Page, name: string) => region(page).getByRole('button', { name: `Pilih domain ${name}`, exact: true });

test('choosing a domain brings its indicators into view and back returns to the domains', async ({ page }, info) => {
    await mockCatalog(page);
    await page.goto('/#bandar-pintar');
    await expect(region(page).getByRole('button', { name: /^Pilih domain / })).toHaveCount(8);
    await expect(region(page).getByRole('button', { name: /^Indikator/ })).toHaveCount(0);
    await region(page).screenshot({ path: info.outputPath('domains.png') });
    await domainButton(page, 'Smart Governance').click();
    const title = region(page).getByRole('heading', { name: 'Smart Governance', exact: true });
    await expect(title).toBeInViewport();
    await expect(title).toBeFocused();
    await expect(region(page).getByRole('button', { name: 'Indikator (9)', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(region(page).getByRole('article')).toHaveCount(9);
    await expect(page).toHaveURL(/\?domain=governance#bandar-pintar$/);
    await page.screenshot({ path: info.outputPath('domain-after-tap.png') });
    await region(page).getByRole('button', { name: 'Tukar domain' }).click();
    await expect(domainButton(page, 'Smart Governance')).toBeInViewport();
    await domainButton(page, 'Smart Living').click();
    await expect(region(page).getByRole('article')).toHaveCount(13);
    await page.goBack();
    await expect(region(page).getByRole('article')).toHaveCount(9);
    await page.goBack();
    await expect(region(page).getByRole('article')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`choosing a domain scrolls ${reducedMotion === 'reduce' ? 'at once with reduced motion' : 'gradually'}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion });
        await mockCatalog(page);
        await page.goto('/#bandar-pintar');
        await domainButton(page, 'Smart Governance').scrollIntoViewIfNeeded();
        await page.evaluate(() => {
            const positions = new Set<number>();
            (window as unknown as { positions: Set<number> }).positions = positions;
            window.addEventListener('scroll', () => positions.add(Math.round(window.scrollY)));
        });
        await domainButton(page, 'Smart Governance').click();
        const panelTop = () => region(page).getByRole('heading', { name: 'Smart Governance', exact: true })
            .evaluate((title) => Math.round(title.closest('.scroll-mt-24')!.getBoundingClientRect().top));
        await expect.poll(panelTop).toBeGreaterThanOrEqual(95);
        await expect.poll(panelTop).toBeLessThanOrEqual(97);
        const steps = await page.evaluate(() => (window as unknown as { positions: Set<number> }).positions.size);
        if (reducedMotion === 'reduce') { expect(steps).toBeLessThanOrEqual(2); } else { expect(steps).toBeGreaterThan(4); }
    });
}

test('an indicator explains itself and leads to its initiatives and named links', async ({ page }, info) => {
    await mockCatalog(page);
    await page.goto('/#bandar-pintar');
    await domainButton(page, 'Smart Governance').click();
    await region(page).getByRole('button', { name: /City Services Requested Online/ }).click();
    const service = region(page).getByRole('article').filter({ hasText: 'City Services Requested Online' });
    await expect(service).toContainText('Bahagian perkhidmatan majlis yang boleh dimohon dalam talian.');
    await expect(service.getByRole('listitem')).toHaveCount(5);
    await expect(service.getByRole('listitem').filter({ hasText: 'iBantu' })).toContainText('Smart Community');
    await region(page).getByRole('button', { name: /E-Submission/ }).click();
    const submission = region(page).getByRole('article').filter({ hasText: 'E-Submission' });
    const link = submission.getByRole('listitem').filter({ hasText: 'Penggunaan Sistem OSC' }).getByRole('link', { name: /OSC 3.0 Plus Online · log masuk pegawai/ });
    await expect(link).toHaveAttribute('href', 'https://osc3plus.kpkt.gov.my/staff/login');
    await expect(link).toHaveAttribute('target', '_blank');
    await submission.getByText('Cara indikator ini diukur').click();
    await expect(submission).toContainText('Bilangan permohonan permit pemajuan secara online');
    await expect(submission).not.toContainText('Sila nyatakan');
    await region(page).screenshot({ path: info.outputPath('indicator-open.png') });
});

test('the public page leaves out staff review wording and controls', async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/?domain=all#bandar-pintar');
    await expect(region(page).getByRole('article')).toHaveCount(20);
    await region(page).getByRole('button', { name: /IT Infra Downtime/ }).click();
    await expect(region(page)).toContainText('cadangan awal yang masih disemak oleh MBDK');
    for (const text of ['JPB', 'Status belum direkodkan', 'Excel', 'NUMERATOR', 'Asas domain']) {
        await expect(region(page)).not.toContainText(text);
    }
    await expect(region(page).getByRole('combobox')).toHaveCount(0);
    await region(page).getByRole('button', { name: 'Tunjuk 20 lagi' }).click();
    await expect(region(page).getByRole('article')).toHaveCount(40);
});

test('all 85 indicators are grouped under the seven domains', async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/#bandar-pintar');
    for (const [domain, count] of [['Smart Governance', 9], ['Smart Economy', 4], ['Smart Community', 8], ['Smart Living', 13], ['Smart Mobility', 16], ['Smart Environment', 30], ['Smart Digital Infrastructure', 5]] as const) {
        await expect(domainButton(page, domain)).toContainText(`${count} indikator`);
        await domainButton(page, domain).click();
        await expect(region(page).getByRole('article')).toHaveCount(count);
    }
});

test('search covers every domain with everyday Malay words and opens the right tab', async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/?domain=economy#bandar-pintar');
    const search = region(page).getByRole('searchbox', { name: 'Cari dalam semua domain' });
    await search.fill('letak kereta');
    await expect(region(page).getByRole('article').filter({ hasText: 'Parking e-Payment' })).toContainText('Smart Mobility');
    await search.fill('Smart BRT');
    await expect(region(page).getByRole('button', { name: 'Inisiatif (1)', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(region(page)).toContainText('Cadangan Smart BRT');
    await search.fill('tiada rekod seperti ini');
    await expect(region(page).getByText(/^Tiada padanan\./)).toBeVisible();
    await region(page).getByRole('button', { name: 'Padam carian' }).click();
    await expect(region(page).getByRole('article')).toHaveCount(4);
});

test('links tab lists each address once and opens the indicator it supports', async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/?domain=mobility#bandar-pintar');
    await region(page).getByRole('button', { name: /^Pautan/ }).click();
    await expect(region(page).getByRole('link', { name: /PULSE Rapid KL/ })).toHaveCount(1);
    await expect(region(page).getByRole('link').last()).toContainText('log masuk pegawai');
    await region(page).getByRole('listitem').filter({ hasText: 'PULSE Rapid KL' }).getByRole('button', { name: 'Public Transport Unified Payment System', exact: true }).click();
    await expect(page).toHaveURL(/domain=mobility&indikator=40/);
    await expect(region(page).getByRole('button', { name: /Public Transport Unified Payment System/, expanded: true })).toBeInViewport();
});

test('a shared address opens its indicator, even beyond the first rows', async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/?domain=all&indikator=85#bandar-pintar');
    const last = region(page).getByRole('button', { name: /Water Distribution Network/, expanded: true });
    await expect(last).toBeInViewport();
    await expect(last).toBeFocused();
    await page.goto('/?domain=tiada#bandar-pintar');
    await expect(domainButton(page, 'Smart Economy')).toBeVisible();
    await expect(region(page).getByRole('article')).toHaveCount(0);
});

test('back and forward bring the restored indicator into view with focus', async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/?domain=all&indikator=85#bandar-pintar');
    const last = region(page).getByRole('button', { name: /Water Distribution Network/, expanded: true });
    await expect(last).toBeFocused();
    await region(page).getByRole('button', { name: 'Tukar domain' }).click();
    await domainButton(page, 'Smart Governance').click();
    const title = region(page).getByRole('heading', { name: 'Smart Governance', exact: true });
    await expect(title).toBeFocused();
    await region(page).getByRole('button', { name: /^Pautan/ }).click();
    await page.goBack();
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport();
    await page.goForward();
    await expect(title).toBeFocused();
    await expect(title).toBeInViewport();
});

test('a missing API falls back to the published catalog and a complete failure recovers by itself', async ({ page }) => {
    await mockCatalog(page);
    await page.route('**/api/v1/smart-city/catalog?*', (route) => route.fulfill({ status: 503 }));
    await page.goto('/#bandar-pintar');
    await domainButton(page, 'Smart Economy').click();
    await expect(region(page).getByRole('article')).toHaveCount(4);
    await page.route('**/smart-city-catalog.json', (route) => route.fulfill({ status: 503 }));
    await page.goto('/');
    await expect(region(page).getByRole('alert')).toBeVisible();
    await page.route('**/api/v1/smart-city/catalog?*', (route) => route.fulfill({ json: source }));
    await expect(region(page).getByRole('button', { name: 'Cuba semula' })).toHaveCount(0);
    await expect(domainButton(page, 'Smart Economy')).toBeVisible({ timeout: 15_000 });
});

test('staff see what blocks JPB confirmation, confirm the rest and download a review sheet', async ({ page }, info) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    const report = await mockCatalog(page, true);
    await page.route('**/api/v1/smart-city/indicators/confirmation', async (route) => {
        expect(route.request().method()).toBe('PATCH');
        expect(route.request().headers()['x-csrf-token']).toBe('catalog-csrf');
        const { codes, confirmed } = route.request().postDataJSON() as { codes: number[]; confirmed: boolean };
        const updated = report.data.indicators.filter((indicator) => codes.includes(indicator.code));
        updated.forEach((indicator) => { indicator.domain_confirmed = confirmed; });
        await route.fulfill({ json: { data: updated } });
    });
    await page.goto('/smart-city');
    await expect(region(page).getByRole('heading', { name: 'Semakan JPB: 0 daripada 85 indikator disahkan' })).toBeVisible();
    await region(page).screenshot({ path: info.outputPath('staff-review.png') });
    const download = page.waitForEvent('download');
    await region(page).getByRole('button', { name: 'Muat turun borang semakan' }).click();
    const csv = readFileSync(await (await download).path(), 'utf8');
    expect(csv).toContain('Keputusan JPB (Setuju / Pinda)');
    expect(csv).toContain('Smart Energy Meter (Houses)');

    await region(page).getByLabel('Status semakan').selectOption('decision');
    await expect(region(page).getByRole('button', { name: /^Sahkan/ })).toHaveCount(0);
    await region(page).getByRole('button', { name: /IT Infra Downtime/ }).click();
    await expect(region(page)).toContainText('Indikator 18 dan 19 nampaknya tertukar dalam Excel.');
    await region(page).screenshot({ path: info.outputPath('staff-decision.png') });

    await domainButton(page, 'Smart Economy').click();
    await region(page).getByLabel('Status semakan').selectOption('all');
    page.once('dialog', (dialog) => void dialog.accept());
    await region(page).getByRole('button', { name: 'Sahkan 4 indikator yang sedia' }).click();
    await expect(region(page).getByText('4 indikator ditandakan disahkan JPB.')).toBeVisible();
    await expect(region(page).getByRole('heading', { name: 'Semakan JPB: 4 daripada 85 indikator disahkan' })).toBeVisible();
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
    await domainButton(page, 'Smart Governance').click();
    await region(page).getByRole('button', { name: /City Services Requested Online/ }).click();
    const catalog = region(page);
    await expect(catalog.getByRole('link', { name: 'Platform interaksi digital (tab baharu)', exact: true })).toHaveAttribute('href', 'https://www.mbdk.gov.my/');
    await expect(catalog.getByRole('button', { name: 'Kemaskini pemetaan & pautan' })).toHaveCount(0);
});

test('changing links on a confirmed indicator needs a fresh JPB confirmation', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    const report = await mockCatalog(page, true);
    report.data.indicators[1].domain_confirmed = true;
    let saved: { domain_confirmed: boolean } | undefined;
    await page.route('**/api/v1/smart-city/indicators/2', async (route) => {
        saved = route.request().postDataJSON();
        await route.fulfill({ json: { data: { ...report.data.indicators[1], ...saved } } });
    });
    await page.goto('/smart-city?domain=governance&indikator=2');
    const form = page.getByRole('form', { name: 'Kemaskini pemetaan indikator 2', exact: true });
    const confirmation = form.getByRole('checkbox', { name: 'Domain, inisiatif dan pautan telah disahkan JPB' });
    const edit = page.getByRole('button', { name: 'Kemaskini pemetaan & pautan' });
    for (const button of ['Buang pautan 1', 'Tambah pautan']) {
        await edit.click();
        await expect(confirmation).toBeChecked();
        await form.getByRole('button', { name: button }).click();
        await expect(confirmation).not.toBeChecked();
        await form.getByRole('button', { name: 'Batal' }).click();
    }
    await edit.click();
    await form.getByLabel('URL pautan 1', { exact: true }).fill('https://example.test/changed');
    await expect(confirmation).not.toBeChecked();
    await form.getByRole('button', { name: 'Simpan pemetaan' }).click();
    await expect(page.getByText('Pemetaan indikator 2 berjaya disimpan.')).toBeVisible();
    expect(saved?.domain_confirmed).toBe(false);
});

test('searching keeps an unsaved mapping draft while its indicator still matches', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    await mockCatalog(page, true);
    await page.goto('/smart-city?domain=all&indikator=1');
    await page.getByRole('button', { name: 'Kemaskini pemetaan & pautan' }).click();
    const note = page.getByRole('textbox', { name: 'Asas pemetaan domain' });
    await note.fill('Draf belum disimpan');
    const search = region(page).getByRole('searchbox', { name: 'Cari dalam semua domain' });
    await search.fill('City Services');
    await expect(region(page).getByRole('heading', { name: /^Hasil carian/ })).toBeVisible();
    await expect(note).toHaveValue('Draf belum disimpan');
    await search.fill('');
    await expect(region(page).getByRole('heading', { name: 'Semua domain', exact: true })).toBeVisible();
    await expect(note).toHaveValue('Draf belum disimpan');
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
    await region(page).getByRole('button', { name: /^Inisiatif \(/ }).click();
    await page.getByRole('button', { name: 'Kemaskini status 1', exact: true }).click();
    const form = page.getByRole('form', { name: 'Borang key-in indikator' });
    await expect(form.getByLabel('Rujukan sumber (pilihan)')).toHaveValue('Laporan JTM');
    await form.getByRole('combobox', { name: 'Status pelaksanaan', exact: true }).selectOption('completed');
    await form.getByRole('button', { name: 'Simpan rekod', exact: true }).click();
    await expect(page.getByText('Status pelaksanaan berjaya disimpan.')).toBeVisible();
    await page.goto('/#bandar-pintar');
    await domainButton(page, 'Semua domain').click();
    await page.getByRole('button', { name: /City Services Requested Online/ }).click();
    const firstInitiative = region(page).locator('article').first().getByRole('listitem').first();
    await expect(firstInitiative).toContainText('Selesai');
    await expect(firstInitiative.getByRole('button')).toHaveCount(0);
});
