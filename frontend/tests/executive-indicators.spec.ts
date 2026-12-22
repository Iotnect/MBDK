import { expect, test, type Page } from '@playwright/test';

const catalogs: Record<string, object> = {
    'smart-city': {
        domains: { governance: 'Smart Governance' },
        statuses: { planned: 'Dirancang', completed: 'Selesai' },
        indicators: { 1: 'City Services Requested Online', 4: 'Online Booking' },
    },
    'safe-city': {
        areas: { kapar: { label: 'Kapar', district: 'Klang Utara' } },
        categories: { theft: { label: 'Curi', group: 'property' } },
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
            const record = { ...input, id: 1, source: input.source || null };
            if (program === 'safe-city') { record.cases = Number(input.cases); }
            if (program === 'low-carbon-city') {
                record.zone_key = input.zone.toLowerCase();
                record.activity_value = Number(input.activity_value);
                record.carbon_tonnes = Number(input.carbon_tonnes);
            }
            records.set(`${program}/${input.year}`, record);
            return route.fulfill({ json: { data: record } });
        }
        const record = records.get(`${program}/${url.searchParams.get('year')}`);
        return route.fulfill({ json: { data: record ? [record] : [], meta: { canWrite, catalog: catalogs[program] } } });
    });
}

test('staff key in the three annual reports and their graphs update from zero', async ({ page }) => {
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
    await expect(page.getByRole('table', { name: 'Rekod tersimpan' }).getByRole('columnheader', { name: 'Indikator' })).toBeVisible();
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
    await expect(page.getByText('SG6 · Tempahan atas talian')).toBeVisible();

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
    await page.getByRole('button', { name: 'Kemaskini Kapar · Curi' }).click();
    await page.getByLabel('Bilangan kes setahun').fill('3');
    await save();
    await expect(metric('Jenayah indeks').getByText('3', { exact: true })).toBeVisible();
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

    await page.reload();
    await openTab('Bandar Rendah Karbon');
    await expect(metric('Pelepasan karbon direkodkan').getByText('12.5', { exact: true })).toBeVisible();
});

test('a view-only staff session sees zero totals and no Key-in button', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    await routeReports(page, false);
    await page.goto('/executive');
    await page.getByRole('button', { name: 'Bandar Selamat', exact: true }).click();
    await expect(page.getByText('Belum ada rekod bagi tahun ini.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toHaveCount(0);
});
