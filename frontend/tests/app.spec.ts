import { expect, test } from '@playwright/test';

test('public portal presents the URS civic landing content', async ({ page }, testInfo) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: /Selamat Datang ke/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Urusan dalam talian', exact: true })).toBeVisible();
    await expect(page.getByText('Lampu isyarat, kamera banjir dan IPU dalam satu peta.')).toBeVisible();
    await expect(page.getByText('Keadaan bandar hari ini')).toHaveCount(0);
    const quickLinks = page.getByRole('navigation', { name: 'Pautan perkhidmatan bandar awam' });
    await expect(page.getByRole('heading', { name: 'Pautan Perkhidmatan Bandar' })).toBeVisible();
    await expect(quickLinks.getByRole('link')).toHaveCount(8);
    await expect(quickLinks.getByRole('link', { name: 'SISPA (tab baharu)' })).toHaveAttribute('href', 'https://mbdk.spab.gov.my/eApps/system/index.do');
    await expect(quickLinks.getByRole('link', { name: 'Jabatan Meteorologi Malaysia (tab baharu)' })).toHaveAttribute('target', '_blank');
    await expect(page.getByRole('link', { name: /Log Masuk Kakitangan/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Buat Aduan', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Aduan Awam/ })).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveCSS('overflow-x', 'scroll');

    const mapLink = page.getByRole('link', { name: 'Peta Interaktif Klang' });
    await page.getByRole('link', { name: /Pemantauan Awam/ }).focus();
    await page.keyboard.press('Tab');
    await expect(mapLink).toBeFocused();
    await expect(mapLink).toHaveCSS('outline-color', 'rgb(249, 194, 60)');
    await expect(mapLink).toHaveCSS('outline-offset', '-8px');
    await page.screenshot({ path: testInfo.outputPath('map-focus.png') });
    const services = await page.locator('#services').boundingBox();
    const smartCity = await page.locator('#bandar-pintar').boundingBox();
    expect(services!.y).toBeLessThan(smartCity!.y);
    for (const width of testInfo.project.name.startsWith('mobile') ? [320, 390, 768] : [1024, 1440, 2560]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        const map = (await page.getByRole('img', { name: /laluan utama Klang/ }).boundingBox())!;
        for (const label of ['Lebuhraya Persekutuan', 'Jambatan Kota', 'Pusat Bandar Klang', 'Sungai Klang']) {
            const bounds = (await page.getByText(label, { exact: true }).boundingBox())!;
            expect(bounds.x).toBeGreaterThanOrEqual(map.x);
            expect(bounds.x + bounds.width).toBeLessThanOrEqual(map.x + map.width);
            expect(bounds.y).toBeGreaterThanOrEqual(map.y);
            expect(bounds.y + bounds.height).toBeLessThanOrEqual(map.y + map.height);
        }
    }

    await page.screenshot({ fullPage: true, path: testInfo.outputPath('public-portal.png') });
});

test('login theme follows the chosen mode through MFA and into the dashboard', async ({ page }) => {
    await page.goto('/login');

    const login = page.locator('main');
    await expect(login).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
    await expect(login).toHaveCSS('background-color', 'rgb(241, 245, 249)');
    await expect(page.getByRole('heading', { name: 'Log masuk' })).toHaveCSS('color', 'oklch(0.208 0.042 265.755)');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Aktifkan dark mode' })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await expect(page.getByRole('heading', { name: 'Pengesahan MFA' })).toBeVisible();
    await expect(login).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();
    await expect(page.locator('.app-shell')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'Aktifkan dark mode' }).click();
    await page.reload();
    await expect(page.locator('.app-shell')).toHaveAttribute('data-theme', 'dark');
});

test('staff can complete the demo MFA flow and open the dashboard', async ({ page }, testInfo) => {
    await page.goto('/login');
    await expect(page.getByRole('img', { name: 'Jata MBDK' })).toHaveAttribute('src', /\/logo\.mbdk\.png$/);
    await page.getByRole('button', { name: /Jabatan Teknologi Maklumat/ }).click();
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();

    await expect(page.getByRole('heading', { name: 'Pengesahan MFA' })).toBeVisible();
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Dashboard Pemantauan Bersepadu' })).toBeVisible();
    await expect(page.getByText('Situasi bandar semasa')).toBeVisible();

    await page.screenshot({ fullPage: true, path: testInfo.outputPath('dashboard.png') });
});

test('command centre opens from the dashboard header and presents the operational wallboard', async ({ page }, testInfo) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Jabatan Teknologi Maklumat/ }).click();
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();
    await expect(page.getByRole('navigation', { name: 'Navigasi modul' }).getByText('Command Centre')).toHaveCount(0);
    await page.getByRole('button', { name: 'Buka Command Centre' }).click();

    await expect(page).toHaveURL(/\/command-centre$/);
    await expect(page.getByRole('heading', { name: 'Command Centre' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Peta GIS Bandar Klang' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Paparan CCTV Langsung' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Status Sistem Penting' })).toBeVisible();
    await expect(page.locator('body')).not.toHaveCSS('overflow-x', 'scroll');

    const shortcuts = page.getByRole('navigation', { name: 'Pautan perkhidmatan bandar Command Centre' });
    const destinations = [
        ['Dashboard Majlis Bandaraya Diraja Klang', 'https://dashboard.mbdk.gov.my/'],
        ['Laman Web Majlis Bandaraya Diraja Klang', 'https://www.mbdk.gov.my/ms'],
        ['SISPA', 'https://mbdk.spab.gov.my/eApps/system/index.do'],
        ['Sistem Geospatial Majlis Bandaraya Diraja Klang', 'https://gesweb.mpklang.gov.my/mpk/'],
        ['Portal Kerajaan Negeri Selangor', 'https://www.selangor.gov.my/'],
        ['Jabatan Pengairan dan Saliran Selangor', 'https://water.selangor.gov.my/'],
        ['Jabatan Alam Sekitar', 'https://www.doe.gov.my/'],
        ['Jabatan Meteorologi Malaysia', 'https://www.met.gov.my/'],
    ];
    await expect(shortcuts.getByRole('link')).toHaveCount(destinations.length);
    for (const [name, href] of destinations) {
        const link = shortcuts.getByRole('link', { name: `${name} (tab baharu)`, exact: true });
        await expect(link).toHaveAttribute('href', href);
        await expect(link).toHaveAttribute('target', '_blank');
    }
    await expect.poll(() => shortcuts.locator('img').evaluateAll((images: HTMLImageElement[]) =>
        images.filter((image) => image.complete && image.naturalWidth > 0).length,
    )).toBe(destinations.length);

    const smartPanel = page.getByRole('heading', { name: '7 Komponen Bandar Pintar' }).locator('xpath=ancestor::section[1]');
    const enforcementPanel = page.getByRole('heading', { name: 'eKompaun & Penguatkuasaan' }).locator('xpath=ancestor::section[1]');
    const smartBounds = (await smartPanel.boundingBox())!;
    const enforcementBounds = (await enforcementPanel.boundingBox())!;
    const shortcutsBounds = (await shortcuts.locator('..').boundingBox())!;
    if (page.viewportSize()!.width >= 1024) {
        expect(enforcementBounds.y).toBeCloseTo(smartBounds.y, 0);
        expect(enforcementBounds.height).toBeCloseTo(smartBounds.height, 0);
    }
    if (page.viewportSize()!.width >= 1280) {
        const financePanel = page.getByRole('heading', { name: 'Hasil & Belanja' }).locator('xpath=ancestor::section[1]');
        const financeBounds = (await financePanel.boundingBox())!;
        expect(shortcutsBounds.y + shortcutsBounds.height).toBeCloseTo(financeBounds.y + financeBounds.height, 0);
    }
    expect(shortcutsBounds.y).toBeGreaterThanOrEqual(enforcementBounds.y + enforcementBounds.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

    await page.screenshot({ fullPage: true, path: testInfo.outputPath('command-centre.png') });

    if (testInfo.project.name === 'desktop-chrome') {
        await page.setViewportSize({ width: 7680, height: 1800 });
        await expect(shortcuts).toBeInViewport({ ratio: 1 });
        const { scrollWidth, scrollHeight } = await page.locator('html').evaluate((element) => ({ scrollWidth: element.scrollWidth, scrollHeight: element.scrollHeight }));
        expect(scrollWidth).toBeLessThanOrEqual(7680);
        expect(scrollHeight).toBeLessThanOrEqual(1800);
    }

    await page.getByRole('button', { name: 'Kembali ke Dashboard Utama' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
});

test('IT persona can navigate every protected URS module', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Jabatan Teknologi Maklumat/ }).click();
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();

    const modules = [
        ['/command-centre', 'Command Centre'],
        ['/executive', 'Dashboard Eksekutif'],
        ['/cctv', 'Pemantauan CCTV & Amaran AI'],
        ['/drone', 'Pemantauan Operasi Dron'],
        ['/traffic', 'Trafik & Lampu Isyarat Pintar'],
        ['/disaster', 'Pengurusan Bencana'],
        ['/gis', 'Perancangan Bandar & GIS'],
        ['/parking', 'Pemantauan Parkir Awam'],
        ['/ai-analytics', 'Fungsi Integrasi & Analitik AI'],
        ['/smart-city', 'Smart City · Bandar Pintar Klang 2035'],
        ['/admin', 'Pentadbiran Sistem'],
    ] as const;

    for (const [path, heading] of modules) {
        await page.goto(path);
        await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    }
});

test('management persona is redirected away from restricted modules', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Pengurusan Atasan/ }).click();
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Dashboard Pemantauan Bersepadu' })).toBeVisible();
});

test('staff can switch themes and retain their choice across navigation and reloads', async ({ page }, testInfo) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Jabatan Teknologi Maklumat/ }).click();
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();

    const shell = page.locator('.app-shell');
    await expect(shell).toHaveCSS('background-color', 'rgb(5, 11, 22)');
    await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
    await expect(shell).toHaveCSS('background-color', 'rgb(241, 245, 249)');
    await expect(page.getByRole('heading', { name: 'Dashboard Pemantauan Bersepadu' })).toHaveCSS('color', 'oklch(0.208 0.042 265.755)');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Aktifkan dark mode' })).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ fullPage: true, animations: 'disabled', path: testInfo.outputPath('dashboard-light.png') });

    await page.getByRole('button', { name: 'Buka Command Centre' }).click();
    await expect(page).toHaveURL(/\/command-centre$/);
    await expect(page.getByRole('heading', { name: 'Pautan Perkhidmatan Bandar' })).toBeVisible();
    await expect(shell).toHaveCSS('background-color', 'rgb(241, 245, 249)');
    await page.getByRole('navigation', { name: 'Pautan perkhidmatan bandar Command Centre' }).locator('img').evaluateAll((images: HTMLImageElement[]) =>
        Promise.all(images.map((image) => image.decode())),
    );
    await page.screenshot({ fullPage: true, animations: 'disabled', path: testInfo.outputPath('command-centre-light.png') });
    await page.getByRole('button', { name: 'Aktifkan dark mode' }).click();
    await expect(shell).toHaveCSS('background-color', 'rgb(5, 11, 22)');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Aktifkan light mode' })).toHaveAttribute('aria-pressed', 'false');
});

test('header keeps the theme toggle between Command Centre and weather without overflow', async ({ page }, testInfo) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Jabatan Teknologi Maklumat/ }).click();
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();

    const widths = testInfo.project.name.startsWith('mobile') ? [320, 393, 768] : [1280, 1536, 1920];
    for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        const command = await page.getByRole('button', { name: 'Buka Command Centre' }).boundingBox();
        const toggle = await page.getByRole('button', { name: 'Aktifkan light mode' }).boundingBox();
        expect(command).not.toBeNull();
        expect(toggle).not.toBeNull();
        expect(command!.x + command!.width).toBeLessThanOrEqual(toggle!.x);
        if (width >= 1280) {
            const weather = await page.locator('header').getByText(/28.*Klang/).boundingBox();
            expect(weather).not.toBeNull();
            expect(toggle!.x + toggle!.width).toBeLessThanOrEqual(weather!.x);
            expect(Math.abs(command!.y - toggle!.y)).toBeLessThan(8);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
});

test('CCTV views share the live catalog with one dashboard feed and six command centre feeds', async ({ page }, testInfo) => {
    await page.addInitScript(() => {
        localStorage.setItem('mbdk-demo-auth', 'true');
        localStorage.setItem('mbdk-demo-role', 'it');
    });
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pegawai Ujian', email: 'fixture@example.test', role: 'it' }, permissions: [],
    } } }));
    const cameras = Array.from({ length: 10 }, (_, index) => ({
        id: `cam${index + 1}`, name: `Kamera DSS ${index + 1}`, channel: `fixture-channel-${index + 1}`, source: null as string | null,
    }));
    const starts = new Map<string, number>();
    let startsBeforeLoad = new Map<string, number>();
    let loadedMedia = new Set<string>();
    let demoRequests = 0;
    page.on('request', (request) => { if (request.url().includes('.mp4')) { demoRequests++; } });
    await page.route(/\/api\/v1\/(?:staff\/)?cctv(?:\/|$)/, async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith('/connect')) {
            const id = path.split('/').at(-2)!;
            const camera = cameras.find((item) => item.id === id)!;
            starts.set(id, (starts.get(id) ?? 0) + 1);
            camera.source = path.replace('/connect', '/media');
            await route.fulfill({ json: { data: { source: camera.source } } });
        } else if (path.endsWith('/media')) {
            loadedMedia.add(path.split('/').at(-2)!);
            await route.fulfill({ status: 502, json: { message: 'Stream ujian belum tersedia.' } });
        } else {
            startsBeforeLoad = new Map(starts);
            loadedMedia = new Set();
            await route.fulfill({ json: { automatic: true, data: cameras } });
        }
    });

    for (const [path, count] of [['/dashboard', 1], ['/command-centre', 6], ['/cctv', 10]] as const) {
        if (path === '/cctv') { await page.getByRole('link', { name: 'Lihat semua', exact: true }).click(); }
        else { await page.goto(path); }
        await expect(page).toHaveURL(new RegExp(path + '$'));
        const videos = page.locator('video');
        await expect(videos).toHaveCount(count, { timeout: 15_000 });
        await expect.poll(() => loadedMedia.size, { timeout: 15_000 }).toBe(count);
        for (const camera of cameras.slice(0, count)) {
            expect(starts.get(camera.id) ?? 0).toBeGreaterThanOrEqual((startsBeforeLoad.get(camera.id) ?? 0) + 1);
        }
        expect(await videos.evaluateAll((items) => items.map((video) => video.getAttribute('aria-label'))))
            .toEqual(cameras.slice(0, count).map((camera) => `Suapan langsung ${camera.name}`));
        expect(await videos.evaluateAll((items) => items.every((video) => video.autoplay && video.muted && !video.controls && !video.loop))).toBe(true);
        await expect(page.getByRole('button', { name: 'Paparan demo', exact: true })).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
        await page.screenshot({ path: testInfo.outputPath(`live-${path.slice(1)}-dark.png`), fullPage: true });
        await page.getByRole('button', { name: 'Aktifkan light mode', exact: true }).click();
        await page.screenshot({ path: testInfo.outputPath(`live-${path.slice(1)}-light.png`), fullPage: true });
        await page.getByRole('button', { name: 'Aktifkan dark mode', exact: true }).click();
    }
    expect(demoRequests).toBe(0);
    expect(starts.size).toBe(10);
});
