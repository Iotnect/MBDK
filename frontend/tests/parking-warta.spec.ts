import { expect, test } from '@playwright/test';

test('staff can open the parking register from the dashboard and find gazetted locations', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    await page.clock.install({ time: '2030-01-01T00:00:00Z' });

    const north = { region: 'Klang Utara', zone: 1, areaCode: 17, area: 'Pekan Kapar', gazetteDates: ['2014-04-10'] };
    const south = { region: 'Klang Selatan', zone: 5, areaCode: 6, area: 'Pusat Bandar', gazetteDates: ['2007-07-19', '2015-06-18'] };
    const rows = [
        { ...north, id: 1, location: 'Jalan Padang' },
        ...Array.from({ length: 19 }, (_, index) => ({ ...north, id: index + 2, location: `Jalan Kapar ${index + 1}` })),
        { ...south, id: 21, location: 'Jalan Padang' },
    ];
    const summary = {
        total: rows.length, sourceUpdatedOn: '2025-12-31', areaCount: 2,
        regions: [{ name: 'Klang Selatan', total: 1, areaCount: 1 }, { name: 'Klang Utara', total: 20, areaCount: 1 }],
        zones: [{ number: 1, total: 20 }, { number: 5, total: 1 }],
    };
    let summaryRequests = 0;
    let failSummary = true;
    let releaseSummary!: () => void;
    const summaryReady = new Promise<void>((resolve) => { releaseSummary = resolve; });
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pegawai Ujian', email: 'fixture@example.test', role: 'enforcement' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/dashboard/parking-warta/summary', async (route) => {
        await summaryReady;
        summaryRequests += 1;
        return failSummary ? route.fulfill({ status: 500 }) : route.fulfill({ json: { data: summary } });
    });
    await page.route('**/api/v1/dashboard/parking-warta', (route) => route.fulfill({ json: { data: rows, meta: summary } }));
    await page.route('**/api/v1/portal-forms/parking-warta', (route) => route.fulfill({ json: { data: { form: null } } }));

    await page.goto('/dashboard');

    const panelTitle = page.getByRole('heading', { name: 'Lokasi Parkir Berbayar' });
    const panel = page.locator('section').filter({ has: panelTitle });
    await expect(panelTitle).toBeVisible();
    await page.clock.pauseAt('2030-01-01T00:01:00Z');
    releaseSummary();
    await expect(panel.getByRole('status')).toHaveText('Rekod warta parkir belum dapat dimuatkan. Mencuba semula secara automatik setiap 10 saat.');
    const failedRequests = summaryRequests;
    await expect(panel.getByRole('button', { name: 'Cuba semula' })).toHaveCount(0);
    failSummary = false;
    await page.clock.fastForward(9_999);
    expect(summaryRequests).toBe(failedRequests);
    await page.clock.fastForward(1);
    await expect(panel.getByText('21 rekod lokasi diwartakan')).toBeVisible();
    expect(summaryRequests).toBe(failedRequests + 1);
    await page.clock.fastForward(30_000);
    expect(summaryRequests).toBe(failedRequests + 1);
    await page.clock.resume();
    await expect(panel.getByRole('article')).toHaveCount(3);
    await expect(panel.getByRole('article', { name: 'Bahagian' })).toContainText('20 lokasi');
    await expect(panel.getByRole('article', { name: 'Zon' })).toContainText('Zon 5');
    await expect(panel.getByRole('article', { name: 'Kawasan' })).toContainText('1 kawasan');
    await expect(panel.getByRole('button', { name: 'Cuba semula' })).toHaveCount(0);
    await panel.getByRole('link', { name: 'Lihat senarai' }).click();
    await expect(page).toHaveURL(/\/parking$/);
    const register = panel.getByRole('table', { name: 'Lokasi parkir berbayar dan tarikh warta' });
    await expect(register).toBeVisible({ timeout: 15_000 });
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

test('dashboard cards show searchable location details for the selected category', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

    const north = { region: 'Klang Utara', zone: 1, areaCode: 17, area: 'Pekan Kapar', gazetteDates: ['2014-04-10'] };
    const rows = [
        { ...north, id: 1, location: 'Jalan Kapar 1' },
        { ...north, id: 2, location: 'Jalan Kapar 2' },
        { ...north, id: 3, zone: 2, areaCode: 18, area: 'Pusat Bandar', location: 'Jalan Utara' },
        { ...north, id: 4, zone: 2, areaCode: 6, area: 'Pusat Bandar', region: 'Klang Selatan', location: 'Jalan Selatan', gazetteDates: ['2007-07-19', '2015-06-18'] },
    ];
    const summary = {
        total: 4, sourceUpdatedOn: '2025-12-31', areaCount: 3,
        regions: [{ name: 'Klang Selatan', total: 1, areaCount: 1 }, { name: 'Klang Utara', total: 3, areaCount: 2 }],
        zones: [{ number: 1, total: 2 }, { number: 2, total: 2 }],
    };
    let detailRequests = 0;
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pengurusan Ujian', email: 'fixture@example.test', role: 'management' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/dashboard/parking-warta/summary', (route) => route.fulfill({ json: { data: summary } }));
    await page.route('**/api/v1/dashboard/parking-warta', (route) => {
        detailRequests += 1;
        return route.fulfill({ json: { data: rows, meta: summary } });
    });
    await page.goto('/dashboard');

    const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lokasi Parkir Berbayar' }) });
    const regionCard = panel.getByRole('button', { name: 'Lihat senarai Bahagian' });
    await expect(regionCard).toHaveAttribute('aria-expanded', 'false');
    expect(detailRequests).toBe(0);
    await regionCard.focus();
    await page.keyboard.press('Enter');
    await expect(regionCard).toHaveAttribute('aria-expanded', 'true');
    const register = panel.getByRole('table');
    await expect(panel.getByRole('heading', { name: 'Senarai mengikut Bahagian' })).toBeVisible();
    await expect(register.getByRole('rowheader')).toHaveText(['Jalan Selatan']);
    await expect(register.locator('time')).toHaveCount(2);
    const loadedRequests = detailRequests;
    await panel.getByLabel('Pilih bahagian').selectOption('Klang Utara');
    await expect(register.getByRole('rowheader')).toHaveCount(3);
    await panel.getByRole('searchbox').fill('jalan kapar 2');
    await expect(register.getByRole('rowheader')).toHaveText(['Jalan Kapar 2']);

    await panel.getByRole('button', { name: 'Lihat senarai Zon' }).click();
    await expect(panel.getByRole('heading', { name: 'Senarai mengikut Zon' })).toBeVisible();
    await expect(panel.getByRole('searchbox')).toHaveValue('');
    await expect(register.getByRole('rowheader')).toHaveText(['Jalan Kapar 1', 'Jalan Kapar 2']);
    await panel.getByLabel('Pilih zon').selectOption('2');
    await expect(register.getByRole('rowheader')).toHaveText(['Jalan Utara', 'Jalan Selatan']);

    const areaCard = panel.getByRole('button', { name: 'Lihat senarai Kawasan' });
    await areaCard.click();
    await expect(panel.getByRole('heading', { name: 'Senarai mengikut Kawasan' })).toBeVisible();
    await expect(panel.getByLabel('Pilih kawasan').getByRole('option')).toHaveCount(3);
    await panel.getByLabel('Pilih kawasan').selectOption('6/Pusat Bandar');
    await expect(register.getByRole('rowheader')).toHaveText(['Jalan Selatan']);
    await panel.getByLabel('Pilih kawasan').selectOption('18/Pusat Bandar');
    await expect(register.getByRole('rowheader')).toHaveText(['Jalan Utara']);
    await panel.getByRole('searchbox').fill('tiada lokasi ini');
    await expect(panel.getByRole('status')).toHaveText('Tiada lokasi sepadan dengan carian atau tapisan.');
    await panel.getByRole('searchbox').fill('');
    expect(detailRequests).toBe(loadedRequests);
    await expect(page).toHaveURL(/\/dashboard$/);
    await panel.screenshot({ path: test.info().outputPath('parking-category-details-dark.png') });
    await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
    await panel.screenshot({ path: test.info().outputPath('parking-category-details-light.png') });
    await panel.getByRole('button', { name: 'Tutup butiran', exact: true }).click();
    await expect(register).toHaveCount(0);
    await expect(areaCard).toHaveAttribute('aria-expanded', 'false');
    expect(pageErrors).toEqual([]);
});

test('parking details retry every ten seconds while unavailable or empty and stop after success or closing', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    await page.clock.install({ time: '2030-01-01T00:00:00Z' });

    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pengurusan Ujian', email: 'fixture@example.test', role: 'management' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/dashboard/parking-warta/summary', (route) => route.fulfill({ json: { data: {
        total: 1, sourceUpdatedOn: '2025-12-31', areaCount: 1,
        regions: [{ name: 'Klang Utara', total: 1, areaCount: 1 }], zones: [{ number: 1, total: 1 }],
    } } }));
    let failDetails = true;
    let emptyDetails = true;
    let detailRequests = 0;
    await page.route('**/api/v1/dashboard/parking-warta', (route) => {
        detailRequests += 1;
        return failDetails ? route.fulfill({ status: 503 }) : route.fulfill({ json: { data: emptyDetails ? [] : [{
            id: 1, region: 'Klang Utara', zone: 1, areaCode: 17, area: 'Pekan Kapar', location: 'Jalan Kapar', gazetteDates: ['2014-04-10'],
        }] } });
    });
    await page.goto('/dashboard');

    const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lokasi Parkir Berbayar' }) });
    const card = panel.getByRole('button', { name: 'Lihat senarai Bahagian' });
    await expect(card).toBeVisible();
    await page.clock.pauseAt('2030-01-01T00:01:00Z');
    await card.click();
    await expect(panel.getByRole('status')).toHaveText('Butiran warta parkir belum dapat dimuatkan. Mencuba semula secara automatik setiap 10 saat.');
    const failedRequests = detailRequests;
    await expect(panel.getByRole('button', { name: 'Cuba semula' })).toHaveCount(0);
    failDetails = false;
    await page.clock.fastForward(9_999);
    expect(detailRequests).toBe(failedRequests);
    await page.clock.fastForward(1);
    await expect(panel.getByRole('status')).toHaveText('Tiada rekod warta parkir tersedia. Mencuba semula secara automatik setiap 10 saat.');
    emptyDetails = false;
    await page.clock.fastForward(10_000);
    await expect(panel.getByRole('rowheader')).toHaveText(['Jalan Kapar']);
    const loadedRequests = detailRequests;
    await page.clock.fastForward(30_000);
    expect(detailRequests).toBe(loadedRequests);
    await panel.getByRole('button', { name: 'Tutup butiran', exact: true }).click();
    failDetails = true;
    await card.click();
    await expect(panel.getByRole('status')).toContainText('Butiran warta parkir belum dapat dimuatkan.');
    await card.click();
    await expect(card).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.getByRole('heading', { name: 'Senarai mengikut Bahagian' })).toHaveCount(0);
    const closedRequests = detailRequests;
    await page.clock.fastForward(30_000);
    expect(detailRequests).toBe(closedRequests);
});

test('management sees three parking summary cards without a link to the restricted module', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pengurusan Ujian', email: 'fixture@example.test', role: 'management' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/dashboard/parking-warta/summary', (route) => route.fulfill({ json: { data: {
        total: 576, sourceUpdatedOn: '2025-12-31', areaCount: 47,
        regions: [
            { name: 'Klang Selatan', total: 224, areaCount: 19 },
            { name: 'Klang Utara', total: 260, areaCount: 21 },
            { name: 'Pelabuhan Klang', total: 92, areaCount: 7 },
        ],
        zones: [
            { number: 1, total: 29 }, { number: 2, total: 238 }, { number: 3, total: 72 },
            { number: 4, total: 76 }, { number: 5, total: 141 }, { number: 6, total: 20 },
        ],
    } } }));

    await page.goto('/dashboard');

    const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lokasi Parkir Berbayar' }) });
    await expect(panel.getByText('576 rekod lokasi diwartakan')).toBeVisible();
    await expect(panel.getByRole('article')).toHaveCount(3);
    await expect(panel.getByRole('article', { name: 'Bahagian' }).locator('p')).toHaveText('3');
    await expect(panel.getByRole('article', { name: 'Zon' }).locator('p')).toHaveText('6');
    await expect(panel.getByRole('article', { name: 'Kawasan' }).locator('p')).toHaveText('47');
    await expect(panel.getByRole('link', { name: 'Lihat senarai' })).toHaveCount(0);
    await panel.scrollIntoViewIfNeeded();
    const cards = await panel.getByRole('article').evaluateAll((elements) => elements.map((element) => {
        const bounds = element.getBoundingClientRect();
        return { x: bounds.x, y: bounds.y, right: bounds.right };
    }));
    if (page.viewportSize()!.width < 768) {
        expect(cards[1].y).toBeGreaterThan(cards[0].y);
        expect(cards.every((card) => card.x >= 0 && card.right <= page.viewportSize()!.width)).toBe(true);
    } else {
        expect(cards[0].y).toBe(cards[2].y);
    }
    await panel.screenshot({ path: test.info().outputPath('parking-summary-dark.png') });
    await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
    await panel.screenshot({ path: test.info().outputPath('parking-summary-light.png') });
});

test('legacy parking summaries are rebuilt from the register and keep category details available', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

    const north = { region: 'Klang Utara', zone: 1, areaCode: 17, area: 'Pekan Kapar', gazetteDates: ['2014-04-10'] };
    const rows = [
        { ...north, id: 1, location: 'Jalan Kapar 1' },
        { ...north, id: 2, location: 'Jalan Kapar 2' },
        { ...north, id: 3, zone: 2, areaCode: 18, area: 'Pusat Bandar', location: 'Jalan Utara' },
        { ...north, id: 4, zone: 2, areaCode: 6, area: 'Pusat Bandar', region: 'Klang Selatan', location: 'Jalan Selatan' },
    ];
    const legacySummary = { total: 4, sourceUpdatedOn: '2025-12-31' };
    let registerRequests = 0;
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pengurusan Ujian', email: 'fixture@example.test', role: 'management' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/dashboard/parking-warta/summary', (route) => route.fulfill({ json: { data: legacySummary } }));
    await page.route('**/api/v1/dashboard/parking-warta', (route) => {
        registerRequests += 1;
        return route.fulfill({ json: { data: rows, meta: legacySummary } });
    });
    await page.goto('/dashboard');

    const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lokasi Parkir Berbayar' }) });
    await expect(panel.getByText('4 rekod lokasi diwartakan')).toBeVisible();
    await expect(panel.getByRole('article', { name: 'Bahagian' }).locator('p')).toHaveText('2');
    await expect(panel.getByRole('article', { name: 'Bahagian' }).locator('dd')).toHaveText(['1 lokasi', '3 lokasi']);
    await expect(panel.getByRole('article', { name: 'Zon' }).locator('p')).toHaveText('2');
    await expect(panel.getByRole('article', { name: 'Zon' }).locator('dd')).toHaveText(['2 lokasi', '2 lokasi']);
    await expect(panel.getByRole('article', { name: 'Kawasan' }).locator('p')).toHaveText('3');
    await expect(panel.getByRole('article', { name: 'Kawasan' }).locator('dd')).toHaveText(['1 kawasan', '2 kawasan']);
    await expect(panel.getByText('Dikemas kini 31/12/2025')).toBeVisible();
    const loadedRequests = registerRequests;
    expect(loadedRequests).toBeGreaterThan(0);
    await panel.getByRole('button', { name: 'Lihat senarai Zon' }).click();
    await panel.getByLabel('Pilih zon').selectOption('2');
    await expect(panel.getByRole('table').getByRole('rowheader')).toHaveText(['Jalan Utara', 'Jalan Selatan']);
    await panel.getByRole('button', { name: 'Lihat senarai Kawasan' }).click();
    await panel.getByLabel('Pilih kawasan').selectOption('6/Pusat Bandar');
    await expect(panel.getByRole('table').getByRole('rowheader')).toHaveText(['Jalan Selatan']);
    expect(registerRequests).toBe(loadedRequests);
    await expect(panel.getByText('Format ringkasan warta parkir tidak dapat dibaca.')).toHaveCount(0);
});

test('legacy parking register errors and empty summaries recover automatically when data becomes available', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
    await page.clock.install({ time: '2030-01-01T00:00:00Z' });

    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pengurusan Ujian', email: 'fixture@example.test', role: 'management' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: { data: [] } }));
    const summary = { total: 0, sourceUpdatedOn: null };
    await page.route('**/api/v1/dashboard/parking-warta/summary', (route) => route.fulfill({ json: { data: summary } }));
    let failRegister = true;
    let emptyRegister = true;
    let registerRequests = 0;
    let releaseRegister!: () => void;
    const registerReady = new Promise<void>((resolve) => { releaseRegister = resolve; });
    await page.route('**/api/v1/dashboard/parking-warta', async (route) => {
        await registerReady;
        registerRequests += 1;
        return failRegister ? route.fulfill({ status: 503 }) : route.fulfill({ json: {
            data: emptyRegister ? [] : [{ id: 1, region: 'Klang Utara', zone: 1, areaCode: 17, area: 'Pekan Kapar', location: 'Jalan Kapar', gazetteDates: ['2014-04-10'] }],
            meta: { total: emptyRegister ? 0 : 1, sourceUpdatedOn: '2025-12-31' },
        } });
    });
    await page.goto('/dashboard');

    const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lokasi Parkir Berbayar' }) });
    await expect(panel.getByRole('heading', { name: 'Lokasi Parkir Berbayar' })).toBeVisible();
    await page.clock.pauseAt('2030-01-01T00:01:00Z');
    releaseRegister();
    await expect(panel.getByRole('status')).toHaveText('Rekod warta parkir belum dapat dimuatkan. Mencuba semula secara automatik setiap 10 saat.');
    failRegister = false;
    await page.clock.fastForward(10_000);
    await expect(panel.getByRole('article')).toHaveCount(3);
    await expect(panel.getByRole('article').locator('p')).toHaveText(['0', '0', '0']);
    await expect(panel.getByRole('status')).toHaveText('Tiada rekod warta parkir tersedia. Mencuba semula secara automatik setiap 10 saat.');
    await panel.getByRole('button', { name: 'Lihat senarai Bahagian' }).click();
    await expect(panel.getByRole('status')).toHaveCount(2);
    emptyRegister = false;
    await page.clock.fastForward(10_000);
    await expect(panel.getByRole('article').locator('p')).toHaveText(['1', '1', '1']);
    await expect(panel.getByRole('rowheader')).toHaveText(['Jalan Kapar']);
    const loadedRequests = registerRequests;
    await page.clock.fastForward(30_000);
    expect(registerRequests).toBe(loadedRequests);
});
