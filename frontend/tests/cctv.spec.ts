import { expect, test } from '@playwright/test';

async function staffSession(page: import('@playwright/test').Page, permissions: string[] = []) {
    await page.addInitScript(() => {
        localStorage.setItem('mbdk-demo-auth', 'true');
        localStorage.setItem('mbdk-demo-role', 'it');
    });
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pegawai Ujian', email: 'fixture@example.test', role: 'it' }, permissions,
    } } }));
}

const cameras = [
    { id: 'cam1', name: 'Krematorium · CAM 1', channel: '1000004$1$0$0', source: null },
    { id: 'cam2', name: 'Krematorium · CAM 2', channel: '1000004$1$0$1', source: null },
];

test('Dashboard Utama shows one CCTV stream and navigates between cameras', async ({ page }, testInfo) => {
    test.skip(process.env.VITE_AUTH_MODE !== 'session' || process.env.VITE_DSS_LIVE !== 'true', 'Requires staff DSS mode.');
    await staffSession(page);
    if (testInfo.project.name === 'desktop-chrome') {
        await page.setViewportSize({ width: 1600, height: 900 });
        await page.addInitScript(() => localStorage.setItem('mbdk-theme', 'light'));
    }
    const connectedIds: string[] = [];
    await page.route('**/api/v1/staff/cctv**', (route) => {
        const path = new URL(route.request().url()).pathname;
        const cameraId = path.split('/').at(-2);
        if (path.endsWith('/connect')) {
            connectedIds.push(cameraId!);
            return route.fulfill({ json: { data: { source: `/api/v1/staff/cctv/${cameraId}/media` } } });
        }
        if (path.endsWith('/media')) { return route.fulfill({ status: 502, json: { message: 'Video belum tersedia.' } }); }
        return route.fulfill({ json: { automatic: true, data: [...cameras, { id: 'cam3', name: 'Kamera DSS 3', channel: 'fixture-3', source: null }] } });
    });
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    await page.route('**/api/v1/dashboard/**', (route) => {
        const resource = new URL(route.request().url()).pathname.split('/dashboard/')[1];
        const records: Record<string, unknown[]> = {
            'flood-cameras': Array.from({ length: 18 }, (_, index) => ({ id: `${index + 1}`, name: `Kamera ${index + 1}`, online: index < 12 })),
            traffic: [{ id: '1', name: 'S4 Jalan Batu Nilam 1 KS10', status: 'active' }],
            weather: [{ date: today, summary: 'Ribut petir di beberapa tempat', minTemp: 24, maxTemp: 33 }],
            'air-quality': [{ station: 'Klang', index: 56, category: 'Sederhana', observedAt: new Date().toISOString() }],
        };
        return route.fulfill({ json: { data: records[resource] ?? [], meta: { receivedAt: new Date().toISOString() } } });
    });

    await page.goto('/dashboard');
    const panel = page.getByRole('heading', { name: 'Paparan CCTV langsung' }).locator('xpath=ancestor::section[1]');
    const viewer = panel.getByRole('region', { name: 'CCTV DSS langsung' });
    const activeCamera = viewer.getByRole('article');
    await expect(panel.getByText('CCTV', { exact: true })).toBeVisible();
    await expect(activeCamera).toHaveCount(1);
    await expect(activeCamera).toHaveAttribute('aria-label', 'Krematorium · CAM 1');
    await expect.poll(() => connectedIds.includes('cam1')).toBe(true);
    expect(connectedIds).not.toContain('cam2');
    const cardBounds = (await panel.boundingBox())!;
    const cameraBounds = (await activeCamera.boundingBox())!;
    const flood = page.getByRole('heading', { name: 'Kamera banjir daerah Klang' }).locator('xpath=ancestor::section[1]');
    await expect(flood.getByText('18 kamera, 12 dalam talian')).toBeVisible();
    await expect(page.getByText('Ribut petir di beberapa tempat')).toBeVisible();
    const floodBounds = (await flood.boundingBox())!;
    expect(cardBounds.height).toBeLessThan(350);
    expect(cameraBounds.width / cameraBounds.height).toBeCloseTo(16 / 9, 1);
    expect(floodBounds.y).toBeGreaterThanOrEqual(cardBounds.y + cardBounds.height);
    if (testInfo.project.name === 'desktop-chrome') {
        const mapBounds = (await page.getByRole('heading', { name: 'Peta GIS Bandar Klang' }).locator('xpath=ancestor::section[1]').boundingBox())!;
        const trafficBounds = (await page.getByRole('heading', { name: 'Status persimpangan' }).locator('xpath=ancestor::section[1]').boundingBox())!;
        const environmentBounds = (await page.getByRole('heading', { name: 'Cuaca, IPU & METS' }).locator('xpath=ancestor::section[1]').boundingBox())!;
        expect(Math.abs(mapBounds.y - cardBounds.y)).toBeLessThan(2);
        expect(Math.abs(mapBounds.y + mapBounds.height - floodBounds.y - floodBounds.height)).toBeLessThan(2);
        expect(environmentBounds.y).toBeGreaterThan(mapBounds.y + mapBounds.height);
        expect(Math.abs(environmentBounds.y - trafficBounds.y)).toBeLessThan(2);
        expect(Math.abs(environmentBounds.y + environmentBounds.height - trafficBounds.y - trafficBounds.height)).toBeLessThan(2);
        expect(Math.abs(environmentBounds.x - mapBounds.x)).toBeLessThan(2);
    }
    await panel.screenshot({ path: testInfo.outputPath('dashboard-cctv-carousel.png') });
    await page.screenshot({ path: testInfo.outputPath('dashboard-aligned.png'), fullPage: true });
    await viewer.getByRole('button', { name: 'Kamera seterusnya' }).click();
    await expect(activeCamera).toHaveAttribute('aria-label', 'Krematorium · CAM 2');
    await expect(viewer.getByText('2 / 3')).toBeVisible();
    await expect.poll(() => connectedIds.includes('cam2')).toBe(true);
    expect(connectedIds).not.toContain('cam3');
    await viewer.getByRole('button', { name: 'Kamera sebelumnya' }).click();
    await expect(activeCamera).toHaveAttribute('aria-label', 'Krematorium · CAM 1');
    await viewer.getByRole('button', { name: 'Kamera sebelumnya' }).click();
    await expect(activeCamera).toHaveAttribute('aria-label', 'Kamera DSS 3');
    await expect(activeCamera).toHaveCount(1);
    await expect(viewer.getByText('3 / 3')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('CCTV shows a clear failure while it retries a connection', async ({ page }) => {
    test.skip(process.env.VITE_AUTH_MODE !== 'session' || process.env.VITE_DSS_LIVE !== 'true', 'Requires staff DSS mode.');
    await staffSession(page);
    await page.route('**/api/v1/staff/cctv**', (route) => {
        if (new URL(route.request().url()).pathname.endsWith('/connect')) {
            return route.fulfill({ status: 502, json: { message: 'Sambungan API DSS gagal.' } });
        }
        return route.fulfill({ json: { automatic: true, data: [cameras[0]] } });
    });
    await page.goto('/cctv');
    await expect(page.getByText('Sambungan kamera gagal. Mencuba semula…')).toBeVisible();
});

test('staff CCTV connects with the session and CSRF token', async ({ page }) => {
    test.skip(process.env.VITE_AUTH_MODE !== 'session' || process.env.VITE_DSS_LIVE !== 'true', 'Requires staff DSS mode.');
    await staffSession(page);
    let connected = false;
    let requestedMedia = false;
    await page.route('**/api/v1/staff/cctv**', async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        expect(request.headers()['authorization']).toBeUndefined();
        if (path.endsWith('/connect')) {
            expect(request.method()).toBe('POST');
            expect(request.headers()['x-csrf-token']).toBe('fixture-csrf');
            connected = true;
            await route.fulfill({ json: { data: { source: '/api/v1/staff/cctv/cam1/media' } } });
        } else if (path.endsWith('/media')) {
            requestedMedia = true;
            await route.fulfill({ status: 502, json: { message: 'Video belum tersedia.' } });
        } else {
            await route.fulfill({ json: { automatic: true, data: [cameras[0]] } });
        }
    });

    await page.goto('/cctv');
    await expect(page.getByRole('heading', { name: 'Pemantauan CCTV & Amaran AI' })).toBeVisible();
    await expect.poll(() => connected && requestedMedia).toBe(true);
    await expect(page.getByText('URL daripada Postman', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Video belum tersedia' })).toBeVisible();
});

test('Command Centre displays six staff cameras in two columns and three rows', async ({ page }, testInfo) => {
    test.skip(process.env.VITE_AUTH_MODE !== 'session' || process.env.VITE_DSS_LIVE !== 'true', 'Requires staff DSS mode.');
    await staffSession(page);
    if (testInfo.project.name === 'desktop-chrome') {
        await page.setViewportSize({ width: 1920, height: 900 });
    }
    const cameraCatalog = Array.from({ length: 8 }, (_, index) => ({
        id: `cam${index + 1}`, name: `Kamera DSS ${index + 1}`, channel: `fixture-${index + 1}`, source: null,
    }));
    await page.route('**/api/v1/staff/cctv', (route) => route.fulfill({ json: { automatic: false, data: cameraCatalog } }));
    await page.route('**/api/v1/dashboard/*', (route) => route.fulfill({ json: { data: [] } }));

    await page.goto('/command-centre');
    const tiles = page.getByRole('region', { name: 'CCTV DSS langsung' }).getByRole('article');
    await expect(tiles).toHaveCount(6);
    const positions = await tiles.evaluateAll((items) => items.map((item) => {
        const { x, y } = item.getBoundingClientRect();
        return { x, y };
    }));
    const columns = [...new Set(positions.map(({ x }) => x))];
    const rows = [...new Set(positions.map(({ y }) => y))];
    expect(columns).toHaveLength(2);
    expect(rows).toHaveLength(3);
    expect(positions).toEqual(rows.flatMap((y) => columns.map((x) => ({ x, y }))));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('Command Centre previews the video wall on desktop and fits it at 7680 × 1800', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chrome' || process.env.VITE_AUTH_MODE !== 'session' || process.env.VITE_DSS_LIVE !== 'true', 'Requires desktop staff DSS mode.');
    await page.setViewportSize({ width: 1920, height: 1080 });
    await staffSession(page, ['view-eis', 'view-skb']);
    await page.route('**/api/v1/staff/cctv', (route) => route.fulfill({ json: { automatic: false, data: Array.from({ length: 6 }, (_, index) => ({
        id: `cam${index + 1}`, name: `Kamera DSS ${index + 1}`, channel: `fixture-${index + 1}`, source: null,
    })) } }));
    await page.route('**/api/v1/dashboard/*', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/dashboard/traffic', (route) => route.fulfill({ json: { data: Array.from({ length: 40 }, (_, index) => ({
        id: `${index + 1}`, name: `Persimpangan ${index + 1}`, status: 'active',
    })) } }));
    await page.route('**/api/v1/eis/dashboard**', (route) => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/v1/skb/**', (route) => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/v1/finance/entries**', (route) => route.fulfill({ json: { data: [], recent: [] } }));

    await page.goto('/command-centre');
    const map = page.getByRole('heading', { name: 'Peta GIS Bandar Klang' });
    const cctv = page.getByRole('heading', { name: 'Paparan CCTV Langsung' });
    const weather = page.getByRole('heading', { name: 'Ramalan cuaca Klang' });
    const traffic = page.getByRole('heading', { name: 'Status persimpangan' }).locator('xpath=ancestor::section[1]');
    const lastJunction = traffic.getByText('Persimpangan 40', { exact: true });
    const cameras = page.getByRole('region', { name: 'CCTV DSS langsung' }).getByRole('article');
    const preview = page.getByRole('button', { name: 'Video Wall 7680 × 1800' });

    await expect(preview).toHaveAttribute('aria-pressed', 'false');
    expect((await weather.boundingBox())!.y).toBeGreaterThan((await cctv.boundingBox())!.y + 400);
    await preview.click();
    await expect(preview).toHaveAttribute('aria-pressed', 'true');
    expect((await weather.boundingBox())!.x).toBeGreaterThan((await cctv.boundingBox())!.x);
    const previewBounds = (await page.locator('.command-centre-content').boundingBox())!;
    expect(previewBounds.width / previewBounds.height).toBeCloseTo(7680 / 1800, 1);
    await expect(page.getByRole('navigation', { name: 'Pautan perkhidmatan bandar Command Centre' })).toBeInViewport({ ratio: 1 });
    await preview.click();
    await expect(preview).toHaveAttribute('aria-pressed', 'false');
    expect((await weather.boundingBox())!.y).toBeGreaterThan((await cctv.boundingBox())!.y + 400);

    for (const { width, height } of [{ width: 7680, height: 1800 }, { width: 3840, height: 900 }]) {
        await page.setViewportSize({ width, height });
        await expect(preview).toBeHidden();
        await expect(cameras.last()).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('heading', { name: 'Hasil & Belanja' })).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('navigation', { name: 'Pautan perkhidmatan bandar Command Centre' })).toBeInViewport({ ratio: 1 });

        const mapBounds = (await map.boundingBox())!;
        const cctvBounds = (await cctv.boundingBox())!;
        const weatherBounds = (await weather.boundingBox())!;
        expect(cctvBounds.y).toBeCloseTo(mapBounds.y, 0);
        expect(weatherBounds.x).toBeGreaterThan(cctvBounds.x);
        expect(Math.abs(weatherBounds.y - mapBounds.y)).toBeLessThan(40);
        const { scrollWidth, scrollHeight } = await page.locator('html').evaluate((element) => ({ scrollWidth: element.scrollWidth, scrollHeight: element.scrollHeight }));
        expect(scrollWidth).toBeLessThanOrEqual(width);
        expect(scrollHeight).toBeLessThanOrEqual(height);
    }

    await expect(lastJunction).not.toBeInViewport();
    await lastJunction.scrollIntoViewIfNeeded();
    await expect(lastJunction).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('both cameras connect on opening and reload and recover without visible controls', async ({ page }, testInfo) => {
    await staffSession(page);
    await page.clock.install();
    const starts: Record<string, number> = { cam1: 0, cam2: 0 };
    await page.route('**/api/v1/cctv**', async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        const id = path.includes('/cam2') ? 'cam2' : 'cam1';
        if (path.endsWith('/media')) {
            await route.fulfill({ status: 502, json: { message: 'Playlist atau video tidak tersedia pada DSS.' } });
        } else if (path.endsWith('/connect')) {
            starts[id]++;
            expect(request.postData()).toBeNull();
            await route.fulfill({ json: { data: { source: `/api/v1/cctv/${id}/media` } } });
        } else if (request.method() === 'DELETE') {
            await route.fulfill({ status: 204 });
        } else {
            await route.fulfill({ json: { automatic: true, data: cameras } });
        }
    });
    await page.goto('/cctv');
    const first = page.getByRole('heading', { name: 'Krematorium · CAM 1', exact: true }).locator('xpath=ancestor::section[1]');
    const second = page.getByRole('heading', { name: 'Krematorium · CAM 2', exact: true }).locator('xpath=ancestor::section[1]');
    await expect.poll(() => [starts.cam1, starts.cam2]).toEqual([1, 1]);
    await expect(first.getByRole('status')).toContainText('Video belum tersedia');
    await expect(second.getByRole('status')).toContainText('Video belum tersedia');
    await expect(first.getByRole('alert')).toContainText('Playlist atau video tidak tersedia');
    await expect(first.getByRole('status')).toHaveClass('sr-only');
    await expect(first.getByRole('alert')).toHaveClass('sr-only');
    await expect(first.locator('video')).toHaveJSProperty('autoplay', true);
    await expect(first.locator('video')).toHaveJSProperty('muted', true);
    await expect(page.getByRole('button', { name: 'Sambung DSS', exact: true })).toHaveCount(0);
    await expect(first.getByRole('button')).toHaveCount(0);
    await expect(first.locator('details, time, input')).toHaveCount(0);
    await page.clock.fastForward(5_001);
    await expect.poll(() => [starts.cam1, starts.cam2]).toEqual([2, 2]);
    await page.reload();
    await expect.poll(() => [starts.cam1, starts.cam2]).toEqual([3, 3]);
    await expect(page.locator('body')).not.toContainText('CCTV_API_KEY');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath('cctv-autoplay-dark.png'), fullPage: true });
    await page.getByRole('button', { name: 'Aktifkan light mode', exact: true }).click();
    await expect(page.locator('.app-shell')).toHaveAttribute('data-theme', 'light');
    await page.screenshot({ path: testInfo.outputPath('cctv-autoplay-light.png'), fullPage: true });
    await expect(page.getByRole('button', { name: 'Paparan demo', exact: true })).toHaveCount(0);
});

test('ten different cameras open ten independent video streams without duplicated preview tiles', async ({ page }) => {
    await staffSession(page);
    const tenCameras = [...cameras, ...Array.from({ length: 8 }, (_, index) => ({
        id: `cam${index + 3}`, name: `Lokasi Ujian ${index + 3} · Kamera`, channel: `fixture-${index + 3}`, source: null,
    }))];
    const starts = new Set<string>();
    const media = new Set<string>();
    await page.route('**/api/v1/cctv**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        const id = path.split('/').at(-2)!;
        if (path.endsWith('/connect')) {
            starts.add(id);
            await route.fulfill({ json: { data: { source: `/api/v1/cctv/${id}/media` } } });
        } else if (path.endsWith('/media')) {
            media.add(id);
            await route.fulfill({ status: 502, json: { message: 'Stream ujian belum tersedia.' } });
        } else {
            await route.fulfill({ json: { automatic: true, data: tenCameras } });
        }
    });

    await page.goto('/cctv');

    await expect(page.locator('video')).toHaveCount(10);
    await expect.poll(() => starts.size).toBe(10);
    await expect.poll(() => media.size).toBe(10);
    const names = await page.locator('video').evaluateAll((videos) => videos.map((video) => video.getAttribute('aria-label')));
    expect(new Set(names).size).toBe(10);
    await expect(page.locator('canvas[aria-label^="Frame terakhir"]')).toHaveCount(10);
    await expect(page.getByRole('img', { name: /Frame terakhir/ })).toHaveCount(0);
    await expect(page.getByText('Suapan langsung 10 kamera berbeza', { exact: false })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('buffering retains the last decoded frame and reconnects automatically without a control panel', async ({ page }) => {
    await staffSession(page);
    await page.clock.install();
    let starts = 0;
    let releaseConnection: (() => void) | undefined;
    await page.route('**/api/v1/cctv**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith('/connect')) {
            starts++;
            if (starts === 2) { await new Promise<void>((resolve) => { releaseConnection = resolve; }); }
            await route.fulfill({ json: { data: { source: '/api/v1/cctv/cam1/media' } } });
        } else if (path.endsWith('/media')) {
            await route.fulfill({ status: 502, json: { message: 'Playlist tidak tersedia.' } });
        } else {
            await route.fulfill({ json: { automatic: true, data: [{ ...cameras[0], source: null }] } });
        }
    });
    await page.goto('/cctv');
    await expect(page.getByRole('status')).toContainText('Video belum tersedia');
    await expect(page.getByText('Sedang menyambung kamera…', { exact: true })).toBeVisible();
    await page.locator('video').evaluate(async (video: HTMLVideoElement) => {
        const source = document.createElement('canvas');
        source.width = 320; source.height = 180;
        const context = source.getContext('2d')!;
        context.fillStyle = '#00a040'; context.fillRect(0, 0, 320, 180);
        video.srcObject = source.captureStream(5);
        await video.play();
    });
    await expect(page.getByRole('status')).toContainText('Langsung');
    await expect(page.getByText('Sedang menyambung kamera…', { exact: true })).toHaveCount(0);
    await expect(page.locator('video')).toHaveJSProperty('controls', false);
    const card = page.getByRole('heading', { name: cameras[0].name, exact: true }).locator('xpath=ancestor::section[1]');
    await expect(card.getByRole('button')).toHaveCount(0);
    await expect(card.locator('details, time, input')).toHaveCount(0);
    await page.locator('video').evaluate((video: HTMLVideoElement) => { video.pause(); video.dispatchEvent(new Event('waiting')); });
    const still = page.getByRole('img', { name: 'Frame terakhir Krematorium · CAM 1', exact: true });
    await expect(still).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Menunggu data baharu');
    const pixels = await still.evaluate((canvas: HTMLCanvasElement) => Array.from(canvas.getContext('2d')!.getImageData(10, 10, 1, 1).data));
    expect(pixels[0]).toBeLessThan(5);
    expect(pixels[1]).toBeGreaterThanOrEqual(155);
    expect(pixels[1]).toBeLessThanOrEqual(165);
    expect(pixels[2]).toBeGreaterThanOrEqual(60);
    expect(pixels[3]).toBe(255);

    await page.clock.fastForward(31_001);
    await expect.poll(() => starts).toBe(2);
    await expect(still).toBeVisible();
    releaseConnection!();
    await expect(page.getByRole('status')).toContainText('Menunggu data baharu');
    await expect(still).toBeVisible();
    expect(await still.evaluate((canvas: HTMLCanvasElement) => Array.from(canvas.getContext('2d')!.getImageData(10, 10, 1, 1).data))).toEqual(pixels);
});

test('a failed automatic DSS connection retries without a click and stops after leaving the live view', async ({ page }) => {
    await staffSession(page);
    await page.clock.install();
    let starts = 0;
    await page.route('**/api/v1/cctv**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith('/connect')) {
            starts++;
            await route.fulfill({ status: 503, json: { message: 'DSS sedang diperbaharui.' } });
        } else if (route.request().method() === 'DELETE') {
            await route.fulfill({ status: 204 });
        } else {
            await route.fulfill({ json: { automatic: true, data: [cameras[0]] } });
        }
    });
    await page.goto('/cctv');
    await expect(page.getByRole('alert')).toHaveText('DSS sedang diperbaharui.');
    expect(starts).toBe(1);
    await page.clock.fastForward(10_001);
    await expect.poll(() => starts).toBe(2);
    await expect(page.getByRole('alert')).toHaveText('DSS sedang diperbaharui.');
    await page.goto('/smart-city');
    await page.clock.fastForward(30_000);
    expect(starts).toBe(2);
});

test('a previously connected camera plays without credentials and does not expose URL entry controls', async ({ page }) => {
    await staffSession(page);
    let starts = 0;
    await page.route('**/api/v1/cctv**', async (route) => {
        const request = route.request();
        if (new URL(request.url()).pathname.endsWith('/connect')) { starts++; await route.abort(); }
        else if (new URL(request.url()).pathname.endsWith('/media')) {
            await route.fulfill({ status: 502, json: { message: 'Video belum tersedia.' } });
        } else {
            await route.fulfill({ json: { automatic: false, data: [{ ...cameras[0], source: '/api/v1/cctv/cam1/media' }] } });
        }
    });
    await page.goto('/cctv');
    await expect(page.locator('video')).toHaveCount(1);
    await expect(page.getByRole('status')).toContainText('Video belum tersedia');
    await expect(page.getByLabel('streamUrl Krematorium · CAM 1')).toHaveCount(0);
    expect(starts).toBe(0);
});

test('preview cameras remain restricted to roles with CCTV access', async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 2, name: 'Pengurusan', email: 'manager@example.test', role: 'management' }, permissions: [],
    } } }));
    let requests = 0;
    await page.route(/\/api\/v1\/(?:staff\/)?cctv(?:\/|$)/, (route) => { requests++; return route.abort(); });
    for (const path of ['/dashboard', '/command-centre']) {
        await page.goto(path);
        await expect(page.getByText('Akses CCTV memerlukan kebenaran pemantauan kamera.')).toBeVisible();
        await expect(page.locator('video')).toHaveCount(0);
    }
    expect(requests).toBe(0);
});

test('anonymous users cannot open the local CCTV page or request streams', async ({ page }) => {
    let cameraRequests = 0;
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: { authorized: false, csrfToken: 'fixture-csrf', user: null, permissions: [] } } }));
    await page.route('**/api/v1/cctv**', async (route) => { cameraRequests++; await route.abort(); });
    await page.goto('/cctv');
    await expect(page).toHaveURL(/\/login$/);
    expect(cameraRequests).toBe(0);
});
