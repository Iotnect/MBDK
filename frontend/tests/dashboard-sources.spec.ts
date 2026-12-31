import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

test('Dashboard Utama shows eKompaun cards, Command Centre its chart and Dashboard Eksekutif both', async ({ page }, testInfo) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' },
        permissions: ['view-eis'],
    } } }));
    await page.route('**/api/v1/eis/dashboard**', (route) => route.fulfill({ json: { data: {
        year: 2026, paymentMonthsThrough: 2, receivedAt: '2026-12-22T00:00:00Z',
        issued: [{ type: 'compound', department: 'MBDK', month: 1, year: 2026, count: 12 }, { type: 'compound', department: 'MBDK', month: 3, year: 2026, count: 1000 }],
        paid: [{ type: 'payment', department: 'MBDK', month: 1, year: 2026, count: 5, amount: '125.00' }],
    }, meta: { degraded: false, freshness: 'recent' } } }));

    await page.goto('/dashboard');
    const dashboardPanel = page.getByRole('heading', { name: 'Kompaun dan bayaran' }).locator('xpath=ancestor::section[1]');
    const expectCards = async (panel: typeof dashboardPanel) => {
        const cards = panel.getByLabel('Ringkasan kompaun').locator('> div');
        await expect(cards).toHaveCount(3);
        await expect(cards.nth(0)).toContainText('Dikeluarkan1,012');
        await expect(cards.nth(1)).toContainText('Dibayar5RM 125.00 diterima');
        // March has no payment data yet, so its compounds stay out of the percentage.
        await expect(cards.nth(2)).toContainText('Peratus dibayar41.7%');
    };
    await expectCards(dashboardPanel);
    await dashboardPanel.screenshot({ path: testInfo.outputPath('eis-cards.png') });
    await expect(dashboardPanel.locator('.recharts-wrapper')).toHaveCount(0);
    await expect(dashboardPanel.getByRole('table')).toHaveCount(0);
    await expect(dashboardPanel.getByRole('button', { name: 'Segerakkan sumber eKompaun' })).toHaveCount(0);

    await page.goto('/command-centre');
    const commandPanel = page.getByRole('heading', { name: 'Kompaun dan bayaran' }).locator('xpath=ancestor::section[1]');
    await expect(commandPanel.locator('.recharts-wrapper')).toBeVisible();
    await expect(commandPanel.getByRole('table')).toHaveCount(0);
    await expect(commandPanel.getByRole('button', { name: 'Segerakkan sumber eKompaun' })).toHaveCount(0);
    await expect(commandPanel.getByText('12 kompaun dikeluarkan')).toHaveCount(0);

    await page.goto('/executive');
    await page.getByRole('button', { name: 'eKompaun', exact: true }).click();
    const detailPanel = page.getByRole('heading', { name: 'Kompaun 2026' }).locator('xpath=ancestor::section[1]');
    await expectCards(detailPanel);
    await expect(detailPanel.locator('.recharts-wrapper')).toBeVisible();
    await expect(detailPanel.locator('.recharts-yAxis-tick-labels, .recharts-yAxis').getByText('1,000', { exact: true }).first()).toBeVisible();
    await expect(detailPanel.getByRole('table')).toBeVisible();
    await detailPanel.screenshot({ path: testInfo.outputPath('eis-detail.png') });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(detailPanel.getByText('Data disegerakkan secara automatik daripada sumber eKompaun setiap 5 minit.')).toBeVisible();
    await expect(detailPanel.getByRole('button', { name: 'Segerakkan sumber eKompaun' })).toHaveCount(0);
});

test('staff dashboard groups current weather and IPU with the Command Centre GIS legend', async ({ page }, testInfo) => {
    const receivedAt = '2026-11-30T04:00:00Z';
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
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
            : route.fulfill({ json: { data: [{ date: today, summary: 'Hujan', minTemp: 24, maxTemp: 31 }], meta: { receivedAt } } });
    });
    await page.route('**/api/v1/dashboard/traffic', (route) => route.fulfill({
        json: { data: [{ id: '104000', name: 'Jalan Batu Nilam', status: 'inactive', latitude: 3.01, longitude: 101.43, alarmStatus: 'No Recent Alarm', alarmDate: null }], meta: { receivedAt } },
    }));
    await page.route('**/api/v1/dashboard/flood-cameras', (route) => route.fulfill({
        json: { data: [{ id: '17', name: 'Bandar Klang', online: true }], meta: { receivedAt } },
    }));
    await page.route('**/api/v1/dashboard/air-quality', (route) => route.fulfill({
        json: { data: [{ station: 'Klang', index: 51, category: 'Sederhana', observedAt: '2026-11-30T11:00:00+08:00' }], meta: { receivedAt } },
    }));

    await page.clock.install();
    await page.goto('/dashboard');

    const environment = page.getByRole('heading', { name: 'Cuaca, IPU & METS' }).locator('xpath=ancestor::section[1]');
    await expect(environment.getByText('Belum tersedia', { exact: true })).toBeVisible();
    await expect(environment.getByText('51', { exact: true })).toBeVisible();
    await expect(environment.getByText('Sederhana', { exact: true })).toBeVisible();
    await expect(environment.getByText('API belum tersedia')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ramalan cuaca Klang' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Indeks Pencemar Udara Klang' })).toHaveCount(0);
    // The clock must not run past the map's loading limit while it still loads.
    await expect(page.locator('[data-map-state]')).toHaveAttribute('data-map-state', 'ready', { timeout: 20_000 });
    forecastUnavailable = false;
    await page.clock.fastForward(300_000);
    await expect(environment.getByText('24–31°C')).toBeVisible();
    await expect(environment.getByText('Hujan', { exact: true })).toBeVisible();

    const flood = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Kamera banjir daerah Klang' }) });
    await flood.getByText('1 kamera, 1 dalam talian').click();
    await expect(flood.getByText('Bandar Klang', { exact: true })).toBeVisible();
    await expect(flood.getByRole('link', { name: 'Lihat imej kamera di portal JPS' })).toHaveAttribute('href', /districtId=6/);
    const map = page.getByRole('heading', { name: 'Peta GIS Bandar Klang' }).locator('xpath=ancestor::section[1]');
    const layerMenu = map.getByRole('button', { name: 'Pilih lapisan peta' });
    await expect(layerMenu).toContainText('Legenda');
    await expect(map.getByRole('group', { name: 'Lapisan GIS MBDK' })).toHaveCount(0);
    await layerMenu.click();
    await expect(map.getByRole('group', { name: 'Lapisan GIS MBDK' }).getByRole('checkbox')).toHaveCount(8);
    await layerMenu.click();
    await expect(page.getByRole('heading', { name: 'Katalog lapisan GIS' })).toHaveCount(0);
    await expect(page.getByText('Jalan Batu Nilam', { exact: true })).toBeVisible();
    await expect(page.getByText('Tidak aktif', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Buka portal PPK' })).toHaveAttribute('href', 'https://mbdk.ppktechnology.org/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(testInfo.project.use.viewport!.width);

    forecastUnavailable = true;
    await page.clock.fastForward(300_000);
    await expect(environment.getByText('24–31°C')).toBeVisible();

    await page.goto('/traffic');
    await expect(page.getByRole('heading', { name: 'Lampu Jalan', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Status persimpangan' })).toBeVisible();
    await expect(page.getByText('Alarm: Tiada alarm terkini')).toBeVisible();
    await expect(page.getByText('Koordinat: 3.01, 101.43')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Buka portal PPK' })).toHaveCount(0);
    await expect(page.getByText('Peta asas', { exact: true })).toBeVisible();

    await page.goto('/gis');
    await expect(page.getByRole('heading', { name: 'Peta GIS MBDK' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Katalog lapisan GIS' })).toHaveCount(0);

    await page.goto('/disaster');
    await expect(page.getByRole('heading', { name: 'Indeks Pencemar Udara Klang' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kamera banjir daerah Klang' })).toBeVisible();
});

test('staff see operational cards and pending feeds on their respective pages', async ({ page }, testInfo) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'it' },
        permissions: ['view-eis', 'view-skb'],
    } } }));
    await page.route('**/api/v1/dashboard/*', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/eis/dashboard**', (route) => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/v1/skb/**', (route) => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/v1/finance/entries**', (route) => route.fulfill({ json: { data: [], recent: [] } }));

    await page.route('**/api/v1/portal-forms/parking-warta', route => route.fulfill({ json: { data: { form: null } } }));
    for (const [path, message, heading] of [
        ['/drone', 'Menunggu sambungan API Flight Hub', 'Unit dron MBDK'],
        ['/parking', 'Kemasukan maklumat warta TLK', 'Contoh ketersediaan'],
        ['/ai-analytics', 'Menunggu peristiwa analitik', 'Log analitik simulasi'],
        ['/admin', 'Menunggu sambungan direktori', 'Kesihatan integrasi'],
    ]) {
        await page.goto(path);
        const pending = page.getByText(message);
        const demoData = page.getByRole('heading', { name: heading, exact: true });
        await expect(pending).toBeVisible();
        await expect(page.getByText('Data demonstrasi', { exact: true })).toBeVisible();
        await expect(demoData).toBeVisible();
        await expect(page.locator('section.panel').filter({ has: demoData }).locator('header').getByRole('img', { name: 'Data statik atau simulasi' })).toBeVisible();
        expect((await demoData.boundingBox())!.y).toBeGreaterThan((await pending.boundingBox())!.y);
        await expect(page.getByRole('heading', { name: 'Ramalan cuaca Klang' })).toHaveCount(0);
    }
    await page.getByRole('button', { name: 'Log audit', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Log audit sistem' })).toBeVisible();

    await page.route('**/api/v1/portal-forms/smart-city', route => route.fulfill({ json: { data: {
        form: null, workbook: true, carbon: true, safe: true, folder: true,
    } } }));
    await page.goto('/smart-city');
    await expect(page.getByRole('heading', { name: 'Lampu Jalan', exact: true })).toBeVisible();
    await expect(page.getByText('Kemajuan keseluruhan', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Bandar Pintar Klang', exact: true })).toBeVisible();
    const lastIndicatorPanel = page.getByText(/^Sumber: BANDAR PINTAR.xlsx/);
    const portalPanel = page.getByRole('heading', { name: 'Program pelaksanaan Smart City', exact: true });
    await expect(lastIndicatorPanel).toBeVisible();
    await expect(portalPanel).toBeVisible();
    expect((await portalPanel.boundingBox())!.y).toBeGreaterThan((await lastIndicatorPanel.boundingBox())!.y);
    await expect(page.getByRole('button', { name: /Buka portal Bandar Pintar/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Buka portal Bandar Rendah Karbon/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Buka portal Bandar Selamat/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Buka folder/ })).toHaveCount(0);
    await page.getByRole('button', { name: /Buka portal Bandar Pintar/ }).click();
    await expect(page.getByText('Sahkan akaun dashboard')).toBeVisible();
    await page.getByLabel('Nama pengguna').fill('staff@example.test');
    await page.getByLabel('Kata laluan').fill('incorrect');
    await page.route('**/api/v1/portal-forms/smart-city/open', route => route.fulfill({ status: 422, json: {} }));
    await page.getByRole('button', { name: 'Sahkan dan buka portal' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Nama pengguna atau kata laluan tidak sah.' })).toBeVisible();
    await expect(page.getByLabel('Kata laluan')).toHaveValue('');
    await page.route('**/api/v1/portal-forms/smart-city/open', route => route.fulfill({ json: { url: '/login' } }));
    await page.getByLabel('Kata laluan').fill('correct-password');
    const popup = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Sahkan dan buka portal' }).click();
    const opened = await popup;
    await expect(opened).toHaveURL(/\/login$/);
    await expect(page.getByText('Sahkan akaun dashboard')).toHaveCount(0);
    await opened.close();
    await page.goto('/parking');
    await expect(page.getByRole('heading', { name: 'Kompaun parkir · PPJ TLK 2007' })).toBeVisible();
    await page.route('**/api/v1/eis/dashboard**', route => route.fulfill({ json: { data: {
        year: 2026, paymentMonthsThrough: 1, receivedAt: '2026-12-02T08:00:00Z', issued: [], paid: [], hasDetails: true,
        issuedDetails: [{ actDescription: 'PPJ TLK 2007', month: 1, count: 2 }, { actDescription: 'Akta lain', month: 1, count: 50 }],
        paidDetails: [{ actDescription: 'PPJ TLK 2007', month: 1, count: 1, amount: '12.00' }],
    }, meta: { freshness: 'recent' } } }));
    await page.reload();
    const compoundPanel = page.locator('section.panel').filter({ has: page.getByRole('heading', { name: 'Kompaun parkir · PPJ TLK 2007' }) });
    await expect(compoundPanel.getByLabel('Ringkasan kompaun')).toContainText('Dikeluarkan2');
    await expect(compoundPanel.getByLabel('Ringkasan kompaun')).toContainText('RM 12.00 diterima');
    await expect(compoundPanel.getByLabel('Ringkasan kompaun')).toContainText('Peratus dibayar50%');
    await expect(compoundPanel.getByRole('img', { name: 'Data statik atau simulasi' })).toHaveCount(0);
    await page.route('**/api/v1/eis/dashboard**', (route) => route.fulfill({ status: 503, json: {} }));
    await page.goto('/cctv');
    await expect(page.getByRole('heading', { name: 'Pemantauan CCTV & Amaran AI' })).toBeVisible();
    if (testInfo.project.name === 'desktop-chrome') { await page.setViewportSize({ width: 1600, height: 900 }); }
    await page.goto('/command-centre');
    for (const name of ['Paparan CCTV Langsung', 'Cuaca, IPU & METS', 'Kamera banjir daerah Klang', 'Status persimpangan', 'Hasil & Belanja', 'Kompaun dan bayaran']) {
        await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: 'Katalog lapisan GIS' })).toHaveCount(0);
    const layerMenu = page.getByRole('button', { name: 'Pilih lapisan peta' });
    await expect(layerMenu).toContainText('Legenda');
    await expect(page.getByRole('group', { name: 'Lapisan GIS MBDK' })).toHaveCount(0);
    await layerMenu.click();
    const officialLayers = page.getByRole('group', { name: 'Lapisan GIS MBDK' });
    await expect(officialLayers.getByRole('checkbox')).toHaveCount(8);
    for (const name of ['Sempadan Daerah Klang', 'Sempadan MBDK', 'Lampu isyarat', 'Hotspot banjir']) {
        await expect(officialLayers.getByRole('checkbox', { name, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('checkbox', { name: 'Peta asas OSM berwarna' })).toHaveCount(0);
    await layerMenu.click();
    for (const name of ['Peta GIS Bandar Klang', 'Paparan CCTV Langsung', 'Status Sistem Penting', 'Notifikasi Terkini', 'Status persimpangan', 'Kamera banjir daerah Klang']) {
        await expect(page.getByRole('heading', { name, exact: true }).locator('xpath=ancestor::section[1]').locator('header svg')).toHaveCount(1);
    }
    await expect(page.getByRole('heading', { name: 'Cuaca, IPU & METS' }).locator('xpath=ancestor::section[1]').locator('svg')).toHaveCount(3);
    // The camera grid sets the row's height once its list has loaded.
    await expect(page.getByRole('region', { name: 'CCTV DSS langsung' }).getByRole('article')).toHaveCount(6);
    const map = (await page.getByRole('heading', { name: 'Peta GIS Bandar Klang' }).locator('xpath=ancestor::section[1]').boundingBox())!;
    const cameras = (await page.getByRole('heading', { name: 'Paparan CCTV Langsung' }).locator('xpath=ancestor::section[1]').boundingBox())!;
    const status = (await page.getByRole('heading', { name: 'Status Sistem Penting' }).locator('xpath=ancestor::section[1]').boundingBox())!;
    const notifications = (await page.getByRole('heading', { name: 'Notifikasi Terkini' }).locator('xpath=ancestor::section[1]').boundingBox())!;
    const traffic = (await page.getByRole('heading', { name: 'Status persimpangan' }).locator('xpath=ancestor::section[1]').boundingBox())!;
    const environment = (await page.getByRole('heading', { name: 'Cuaca, IPU & METS' }).locator('xpath=ancestor::section[1]').boundingBox())!;
    const flood = (await page.getByRole('heading', { name: 'Kamera banjir daerah Klang' }).locator('xpath=ancestor::section[1]').boundingBox())!;
    if (page.viewportSize()!.width >= 1536) {
        expect(map.x).toBeLessThan(cameras.x);
        expect(cameras.x).toBeLessThan(status.x);
        expect(map.y).toBeCloseTo(cameras.y, 0);
        const bottom = (box: typeof map) => box.y + box.height;
        expect(Math.abs(bottom(map) - bottom(cameras))).toBeLessThanOrEqual(1);
        expect(Math.abs(bottom(map) - bottom(notifications))).toBeLessThanOrEqual(1);
        expect(Math.abs(traffic.y - environment.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(traffic.y - flood.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(bottom(traffic) - bottom(environment))).toBeLessThanOrEqual(1);
        expect(Math.abs(bottom(traffic) - bottom(flood))).toBeLessThanOrEqual(1);
    }
    await page.screenshot({ fullPage: true, path: testInfo.outputPath('command-centre-session.png') });
    await page.goto('/executive?tab=finance');
    await expect(page.getByRole('heading', { name: 'Hasil & Belanja', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aduan', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Populasi Penduduk', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Populasi daerah Klang' })).toBeVisible();
    await page.getByRole('button', { name: 'eKompaun', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Kompaun dan bayaran' })).toBeVisible();
    await expect(page.getByText('Data belum tersedia', { exact: true })).toBeVisible();
    await expect(page.getByText('Data demonstrasi', { exact: true })).toHaveCount(0);
});

test('a failed panel recovers by itself, and an ended session is not retried', async ({ page }) => {
    let status = 500;
    let requests = 0;
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'it' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/flood-cameras', (route) => {
        requests++;
        return status === 200
            ? route.fulfill({ json: { data: [{ id: '17', name: 'Bandar Klang', online: true }], meta: { receivedAt: '2026-11-30T04:00:00Z' } } })
            : route.fulfill({ status, json: {} });
    });
    await page.clock.install();
    await page.goto('/disaster');
    const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Kamera banjir daerah Klang' }) });
    await expect(panel.getByRole('status')).toHaveText('Ralat pelayan HTTP 500. Mencuba semula secara automatik…');
    await expect(page.getByRole('button', { name: /Cuba semula/ })).toHaveCount(0);

    status = 200;
    await page.clock.fastForward(12_000);
    await expect(panel.getByText('1 kamera, 1 dalam talian')).toBeVisible();
    await expect(panel.getByRole('status')).toHaveCount(0);

    status = 401;
    await page.clock.fastForward(300_000);
    await expect(panel.getByRole('status')).toHaveText('Sesi telah tamat. Sila log masuk semula.');
    const before = requests;
    await page.clock.fastForward(60_000);
    expect(requests).toBe(before);
});
