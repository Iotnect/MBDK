import { expect, test } from '@playwright/test';

async function staffSession(page: import('@playwright/test').Page) {
    await page.addInitScript(() => {
        localStorage.setItem('mbdk-demo-auth', 'true');
        localStorage.setItem('mbdk-demo-role', 'it');
    });
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture-csrf', user: { id: 1, name: 'Pegawai Ujian', email: 'fixture@example.test', role: 'it' }, permissions: [],
    } } }));
}

const cameras = [
    { id: 'cam1', name: 'Krematorium · CAM 1', channel: '1000004$1$0$0', source: '/stale-cached-stream.m3u8' },
    { id: 'cam2', name: 'Krematorium · CAM 2', channel: '1000004$1$0$1', source: null },
];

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
    await expect(page.getByRole('button', { name: 'DSS · Live' })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => connected && requestedMedia).toBe(true);
    await expect(page.getByText('URL daripada Postman', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Video belum tersedia.' })).toBeVisible();
});

test('both cameras connect on opening and reload; recovery renews DSS URLs and respects Stop', async ({ page }, testInfo) => {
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
    await expect(first.getByRole('status')).toContainText('Playlist atau video tidak tersedia');
    await expect(second.getByRole('status')).toContainText('Playlist atau video tidak tersedia');
    await expect(first.locator('video')).toHaveJSProperty('autoplay', true);
    await expect(first.locator('video')).toHaveJSProperty('muted', true);
    await expect(page.getByRole('button', { name: 'Sambung DSS', exact: true })).toHaveCount(0);
    await first.getByRole('button', { name: 'Putuskan kamera' }).click();
    await expect(first.getByRole('status')).toHaveText('Belum disambungkan');
    await page.clock.fastForward(5_001);
    await expect.poll(() => starts.cam2).toBe(2);
    expect(starts.cam1).toBe(1);
    await second.getByRole('button', { name: 'Putuskan kamera' }).click();
    await first.getByRole('button', { name: 'Sambung semula', exact: true }).click();
    await expect.poll(() => starts.cam1).toBe(2);
    await page.reload();
    await expect.poll(() => [starts.cam1, starts.cam2]).toEqual([3, 3]);
    await expect(page.locator('body')).not.toContainText('CCTV_API_KEY');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath('cctv-autoplay-dark.png'), fullPage: true });
    await page.getByRole('button', { name: 'Aktifkan light mode', exact: true }).click();
    await expect(page.locator('.app-shell')).toHaveAttribute('data-theme', 'light');
    await page.screenshot({ path: testInfo.outputPath('cctv-autoplay-light.png'), fullPage: true });
    await page.getByRole('button', { name: 'Paparan demo', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Pengesanan terkini' })).toBeVisible();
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
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByText('Suapan langsung 10 kamera berbeza', { exact: false })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('a failed automatic DSS connection retries without a click and stops retrying after Stop', async ({ page }) => {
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
    await page.getByRole('button', { name: 'Putuskan kamera' }).click();
    await expect(page.getByRole('status')).toHaveText('Belum disambungkan');
    await page.clock.fastForward(30_000);
    expect(starts).toBe(2);
});

test('manual URL fallback remains available without automatic credentials', async ({ page }) => {
    await staffSession(page);
    let postedUrl = '';
    let starts = 0;
    await page.route('**/api/v1/cctv**', async (route) => {
        const request = route.request();
        if (new URL(request.url()).pathname.endsWith('/connect')) { starts++; await route.abort(); }
        else if (request.method() === 'POST') {
            postedUrl = request.postDataJSON().url;
            await route.fulfill({ status: 422, json: { errors: { url: ['Gunakan URL untuk kamera yang dipilih.'] } } });
        } else {
            await route.fulfill({ json: { automatic: false, data: [{ ...cameras[0], source: null }] } });
        }
    });
    await page.goto('/cctv');
    const input = page.getByLabel('streamUrl Krematorium · CAM 1');
    await expect(input).toHaveAttribute('type', 'password');
    await input.fill('https://192.0.2.10:7096/example.m3u8?token=test-only');
    await page.getByRole('button', { name: 'Sambung kamera', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('Gunakan URL untuk kamera yang dipilih.');
    expect(postedUrl).toContain('test-only');
    expect(starts).toBe(0);
});

test('anonymous users cannot open the local CCTV page or request streams', async ({ page }) => {
    let cameraRequests = 0;
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: { authorized: false, csrfToken: 'fixture-csrf', user: null, permissions: [] } } }));
    await page.route('**/api/v1/cctv**', async (route) => { cameraRequests++; await route.abort(); });
    await page.goto('/cctv');
    await expect(page).toHaveURL(/\/login$/);
    expect(cameraRequests).toBe(0);
});
