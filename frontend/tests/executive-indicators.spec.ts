import { expect, test, type Page } from '@playwright/test';

const catalogs: Record<string, object> = {
    'smart-city': {
        domains: Object.fromEntries(['Governance', 'Economy', 'Community', 'Living', 'Mobility', 'Environment', 'Digital Infrastructure'].map((name) => [name.toLowerCase().replaceAll(' ', '-'), `Smart ${name}`])),
        statuses: { planned: 'Dirancang', completed: 'Selesai' },
        indicators: { 1: 'City Services Requested Online', 4: 'Online Booking' },
    },
    'safe-city': {
        areas: Object.fromEntries(['Bandar Baru Klang', 'Bandar Sultan Suleiman', 'Bandar Bukit Raja', 'Kapar', 'Meru', 'Sungai Kapar', 'Klang', 'Pandamaran', 'Pelabuhan Klang', 'Pulau Ketam'].map((label, index) => [label.toLowerCase().replaceAll(' ', '-'), { label, district: index < 6 ? 'Klang Utara' : 'Klang Selatan' }])),
        categories: {
            theft: { label: 'Curi', group: 'property' },
            ...Object.fromEntries(['Bunuh', 'Rogol', 'Samun Berkawan Bersenjata Api', 'Samun Berkawan Tanpa Senjata Api', 'Samun Bersenjata Api', 'Samun Tanpa Senjata Api', 'Mencederakan', 'Curi Kereta', 'Curi Motosikal', 'Curi Van / Lori / Jentera Berat', 'Pecah Rumah'].map((label, index) => [`category-${index}`, { label, group: index < 7 ? 'violent' : 'property' }])),
        },
    },
    'low-carbon-city': {
        sectors: { energy: { label: 'Tenaga', unit: 'kWh', methods: { actual: 'Penggunaan elektrik sebenar' } } },
    },
};

async function routeReports(page: Page, canWrite = true) {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', permissions: [],
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: canWrite ? 'management' : 'superadmin' },
    } } }));
    const records = new Map<string, object>();
    await page.route('**/api/v1/executive-indicators/**', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const program = url.pathname.split('/').at(-1)!;
        if (request.method() === 'PUT') {
            expect(request.headers()['x-csrf-token']).toBe('test-token');
            const input = request.postDataJSON();
            const identity = program === 'smart-city' ? input.code : program === 'safe-city' ? `${input.area}/${input.category}` : `${input.zone.toLowerCase()}/${input.sector}`;
            const key = `${program}/${input.year}/${identity}`;
            const previous = records.get(key) as { id: number } | undefined;
            const record = { ...input, id: previous?.id ?? records.size + 1, source: input.source || null };
            if (program === 'safe-city') { record.cases = Number(input.cases); }
            if (program === 'low-carbon-city') {
                record.zone_key = input.zone.toLowerCase();
                record.activity_value = Number(input.activity_value);
                record.carbon_tonnes = Number(input.carbon_tonnes);
            }
            records.set(key, record);
            return route.fulfill({ json: { data: record } });
        }
        const data = Array.from(records).filter(([key]) => key.startsWith(`${program}/${url.searchParams.get('year')}/`)).map(([, record]) => record);
        return route.fulfill({ json: { data, meta: { canWrite, catalog: catalogs[program] } } });
    });
}

test('staff key in the three annual reports and their graphs update from zero', async ({ page }, testInfo) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    await routeReports(page);
    await page.goto('/executive');
    const metric = (label: string) => page.locator('article').filter({ hasText: label });
    const openTab = (label: string) => page.getByRole('button', { name: label, exact: true }).click();
    const openForm = () => page.getByRole('button', { name: 'Key-in', exact: true }).click();
    const save = () => page.getByRole('button', { name: 'Simpan rekod' }).click();
    const panel = (name: string) => page.locator('section').filter({ has: page.getByRole('heading', { name, exact: true }) });

    await openTab('Bandar Pintar');
    await expect(metric('Inisiatif siap').getByText('0', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pelaksanaan mengikut domain Bandar Pintar' })).toBeVisible();
    await expect(panel('Inisiatif mengikut status').getByText('0 inisiatif', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('table', { name: 'Rekod tersimpan' })).toBeHidden();
    await openForm();
    await page.getByLabel('Kod inisiatif').fill('SG6');
    await page.getByLabel('Nama inisiatif').fill('Tempahan atas talian');
    await page.getByLabel('Domain', { exact: true }).selectOption('governance');
    await page.getByLabel('Status pelaksanaan').selectOption('completed');
    await page.getByLabel('Cari indikator mengikut kod atau nama').fill('booking');
    await page.getByRole('checkbox', { name: '4. Online Booking' }).check();
    await save();
    await expect(metric('Inisiatif siap').getByText('1', { exact: true })).toBeVisible();
    await expect(panel('Inisiatif mengikut status').getByRole('listitem').filter({ hasText: 'Selesai' })).toContainText('1 inisiatif');
    await expect(page.getByRole('table', { name: 'Data Pelaksanaan mengikut domain Bandar Pintar' }).getByRole('row').filter({ hasText: 'Governance' })).toContainText('1');
    await page.getByText('Rekod & kemas kini', { exact: true }).click();
    if (page.viewportSize()!.width >= 640) { await expect(page.getByRole('table', { name: 'Rekod tersimpan' }).getByRole('columnheader', { name: 'Indikator' })).toBeVisible(); }
    await expect(page.getByText('SG6 · Tempahan atas talian').and(page.locator(':visible'))).toBeVisible();
    await openForm();
    await page.getByLabel('Kod inisiatif').fill('SG7');
    await page.getByLabel('Nama inisiatif').fill('Ujian inisiatif kedua');
    await page.getByLabel('Domain', { exact: true }).selectOption('governance');
    await page.getByLabel('Status pelaksanaan').selectOption('planned');
    await save();
    await expect(metric('Inisiatif direkodkan').getByText('2', { exact: true })).toBeVisible();
    await expect(panel('Inisiatif mengikut status').getByRole('listitem').filter({ hasText: 'Dirancang' })).toContainText('1 inisiatif');
    await expect(page.getByRole('table', { name: 'Data Pelaksanaan mengikut domain Bandar Pintar' }).getByRole('row').filter({ hasText: 'Governance' }).getByRole('cell')).toHaveText(['1', '0', '1']);

    await openTab('Bandar Selamat');
    await expect(metric('Jenayah indeks').getByText('0', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Jenis jenayah mengikut daerah' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kes mengikut kawasan' })).toBeVisible();
    await openForm();
    await page.getByLabel('Kawasan', { exact: true }).selectOption('kapar');
    await page.getByLabel('Kategori jenayah').selectOption('theft');
    await page.getByLabel('Bilangan kes setahun').fill('7');
    await save();
    await expect(metric('Jenayah indeks').getByText('7', { exact: true })).toBeVisible();
    await expect(panel('Trend jumlah kes jenayah').getByText('7 kes', { exact: true })).toBeVisible();
    await expect(panel('Pecahan jenayah indeks').getByRole('listitem').filter({ hasText: 'Jenayah harta benda' })).toContainText('7 kes');
    await expect(page.getByRole('table', { name: 'Data Kes mengikut kawasan' }).getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Kapar', exact: true }) })).toContainText('7');
    await page.getByText('Rekod & kemas kini', { exact: true }).click();
    await page.getByRole('button', { name: 'Kemaskini Kapar · Curi' }).click();
    await page.getByLabel('Bilangan kes setahun').fill('3');
    await save();
    await expect(metric('Jenayah indeks').getByText('3', { exact: true })).toBeVisible();
    await expect(panel('Trend jumlah kes jenayah').getByText('3 kes', { exact: true })).toBeVisible();
    await expect(panel('Pecahan jenayah indeks').getByRole('listitem').filter({ hasText: 'Jenayah harta benda' })).toContainText('3 kes');
    if (page.viewportSize()!.width >= 1280) {
        for (const title of ['Trend jumlah kes jenayah', 'Pecahan jenayah indeks', 'Jenis jenayah mengikut daerah', 'Kes mengikut kawasan']) {
            await expect(page.getByRole('region', { name: title, exact: true })).toBeInViewport({ ratio: 1 });
        }
        await page.screenshot({ path: testInfo.outputPath('safe-city-after-key-in.png') });
    }
    await page.getByLabel('Tahun laporan').selectOption('2000');
    await expect(metric('Jenayah indeks').getByText('0', { exact: true })).toBeVisible();

    await openTab('Bandar Rendah Karbon');
    await expect(metric('Pelepasan karbon direkodkan').getByText('0', { exact: true })).toBeVisible();
    await expect(panel('Trend pelepasan karbon tahunan').getByText('0 tCO₂e', { exact: true }).first()).toBeVisible();
    await openForm();
    await page.getByRole('textbox', { name: 'Zon LCC / PBT' }).fill('Bandar Klang');
    await page.getByLabel('Sektor', { exact: true }).selectOption('energy');
    await page.getByLabel('Penggunaan elektrik sebenar (kWh)').fill('1250');
    await page.getByLabel('Pelepasan karbon (tCO₂e)').fill('12.5');
    await save();
    await expect(metric('Pelepasan karbon direkodkan').getByText('12.5', { exact: true })).toBeVisible();
    await expect(panel('Trend pelepasan karbon tahunan').getByText('12.5 tCO₂e', { exact: true })).toBeVisible();
    await expect(panel('Pelepasan karbon mengikut sektor').getByRole('listitem').filter({ hasText: 'Tenaga' })).toContainText('12.5 tCO₂e');
    await expect(page.getByRole('combobox', { name: 'Zon LCC / PBT' })).toHaveValue('bandar klang');
    await page.getByText('Rekod & kemas kini', { exact: true }).click();
    await page.getByRole('button', { name: 'Kemaskini Tenaga', exact: true }).click();
    await page.getByLabel('Pelepasan karbon (tCO₂e)').fill('20.5');
    await save();
    await expect(metric('Pelepasan karbon direkodkan').getByText('20.5', { exact: true })).toBeVisible();
    await expect(panel('Trend pelepasan karbon tahunan').getByText('20.5 tCO₂e', { exact: true })).toBeVisible();
    await expect(panel('Pelepasan karbon mengikut sektor').getByRole('listitem').filter({ hasText: 'Tenaga' })).toContainText('20.5 tCO₂e');

    await page.reload();
    await openTab('Bandar Rendah Karbon');
    await expect(metric('Pelepasan karbon direkodkan').getByText('20.5', { exact: true })).toBeVisible();
});

test('a view-only staff session sees zero totals and no Key-in button', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    await routeReports(page, false);
    await page.goto('/executive');
    await page.getByRole('button', { name: 'Bandar Selamat', exact: true }).click();
    await page.getByText('Rekod & kemas kini', { exact: true }).click();
    await expect(page.getByText('Belum ada rekod bagi tahun ini.').and(page.locator(':visible'))).toBeVisible();
    await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toHaveCount(0);
});

test('all three executive summaries fit the desktop viewport with full catalogs', async ({ page }, testInfo) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true' || testInfo.project.name !== 'desktop-chrome', 'Requires desktop session frontend.');
    await routeReports(page);
    await page.goto('/executive');

    for (const viewport of [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
        await page.setViewportSize(viewport);
        for (const tab of ['Bandar Pintar', 'Bandar Selamat', 'Bandar Rendah Karbon']) {
            await page.getByRole('button', { name: tab, exact: true }).click();
            await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toBeVisible();
            await expect(page.locator('article')).toHaveCount(4);
            await page.evaluate(() => window.scrollTo(0, 0));
            for (const card of await page.locator('article').all()) { await expect(card).toBeInViewport({ ratio: 1 }); }
            const charts = page.getByRole('region').filter({ has: page.getByRole('heading', { level: 3 }) });
            await expect(charts).toHaveCount(tab === 'Bandar Selamat' ? 4 : 2);
            for (const chart of await charts.all()) { await expect(chart).toBeInViewport({ ratio: 1 }); }
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
            await page.screenshot({ path: testInfo.outputPath(`${tab}-${viewport.width}.png`) });
        }
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
    for (const tab of ['Bandar Pintar', 'Bandar Selamat', 'Bandar Rendah Karbon']) {
        await page.getByRole('button', { name: tab, exact: true }).click();
        await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 0));
        for (const chart of await page.getByRole('region').filter({ has: page.getByRole('heading', { level: 3 }) }).all()) { await expect(chart).toBeInViewport({ ratio: 1 }); }
        await page.screenshot({ path: testInfo.outputPath(`${tab}-light.png`) });
    }
});
