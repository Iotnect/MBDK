import { expect, test } from '@playwright/test';

test('staff can open the parking register from the dashboard and find gazetted locations', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

    const north = { region: 'Klang Utara', zone: 1, areaCode: 17, area: 'Pekan Kapar', gazetteDates: ['2014-04-10'] };
    const south = { region: 'Klang Selatan', zone: 5, areaCode: 6, area: 'Pusat Bandar', gazetteDates: ['2007-07-19', '2015-06-18'] };
    const rows = [
        { ...north, id: 1, location: 'Jalan Padang' },
        ...Array.from({ length: 19 }, (_, index) => ({ ...north, id: index + 2, location: `Jalan Kapar ${index + 1}` })),
        { ...south, id: 21, location: 'Jalan Padang' },
    ];
    const summary = { total: rows.length, sourceUpdatedOn: '2025-12-31' };
    let summaryRequests = 0;
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pegawai Ujian', email: 'fixture@example.test', role: 'enforcement' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/dashboard/parking-warta/summary', (route) => {
        summaryRequests += 1;
        return summaryRequests <= 2 ? route.fulfill({ status: 500 }) : route.fulfill({ json: { data: summary } });
    });
    await page.route('**/api/v1/dashboard/parking-warta', (route) => route.fulfill({ json: { data: rows, meta: summary } }));
    await page.route('**/api/v1/portal-forms/parking-warta', (route) => route.fulfill({ json: { data: { form: null } } }));

    await page.goto('/dashboard');

    const panelTitle = page.getByRole('heading', { name: 'Lokasi Parkir Berbayar' });
    const panel = page.locator('section').filter({ has: panelTitle });
    await expect(panel.getByText('21 rekod lokasi diwartakan')).toBeVisible();
    expect(summaryRequests).toBe(3);
    await expect(panel.getByRole('button', { name: 'Cuba semula' })).toHaveCount(0);
    await panel.getByRole('link', { name: 'Lihat senarai' }).click();
    await expect(page).toHaveURL(/\/parking$/);
    const register = panel.getByRole('table', { name: 'Lokasi parkir berbayar dan tarikh warta' });
    await expect(register.getByRole('row')).toHaveCount(21);
    await panel.getByRole('button', { name: 'Seterusnya' }).click();
    await expect(register.getByRole('row')).toHaveCount(2);

    await panel.getByRole('searchbox', { name: 'Cari nama jalan atau lokasi' }).fill('  Jalan  Padang ');
    await expect(register.getByRole('rowheader', { name: 'Jalan Padang' })).toHaveCount(2);
    await panel.getByLabel('Bahagian').selectOption('Klang Selatan');
    await panel.getByLabel('Zon', { exact: true }).selectOption('5');
    await panel.getByLabel('Kawasan', { exact: true }).selectOption({ label: 'Pusat Bandar · 6' });
    await expect(register.getByRole('rowheader', { name: 'Jalan Padang' })).toHaveCount(1);
    await expect(register.locator('time')).toHaveCount(2);

    await panel.getByRole('searchbox').fill('tiada lokasi ini');
    await expect(panel.getByRole('status')).toHaveText('Tiada lokasi sepadan dengan carian atau tapisan.');
    expect(pageErrors).toEqual([]);
});

test('management sees the parking total without a link to the restricted module', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pengurusan Ujian', email: 'fixture@example.test', role: 'management' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/dashboard/parking-warta/summary', (route) => route.fulfill({ json: { data: { total: 576, sourceUpdatedOn: '2025-12-31' } } }));

    await page.goto('/dashboard');

    const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lokasi Parkir Berbayar' }) });
    await expect(panel.getByText('576 rekod lokasi diwartakan')).toBeVisible();
    await expect(panel.getByRole('link', { name: 'Lihat senarai' })).toHaveCount(0);
});
