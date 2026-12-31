import { expect, test, type Page } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

const overview = {
    total: 2189, enabled: 2021, inactive: 168, online: 89, offline: 1932, onlineRate: 4.4,
    lighting: { total: 89, lit: 40, rate: 44.9 },
    onlineControllers: { single: 89, dual: 0 }, offlineControllers: { off: 1839, unknown: 93, other: 0 },
};

type Reply = { status?: number; json: unknown };

async function openSmartCity(page: Page, reply: Reply | (() => Reply)) {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'enforcement' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/*', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/dashboard/street-lights', (route) => route.fulfill(typeof reply === 'function' ? reply() : reply));
    await page.goto('/smart-city');
    return page.getByRole('heading', { name: 'Lampu Jalan', exact: true }).locator('xpath=ancestor::section[1]');
}

test('street lights show the device overview', async ({ page }, testInfo) => {
    const panel = await openSmartCity(page, { json: { data: overview, meta: { source: 'SB Lighting', receivedAt: '2026-12-28T12:05:00Z' } } });

    const online = panel.getByRole('region', { name: 'Dalam talian' });
    await expect(online.getByText('89', { exact: true }).first()).toBeVisible();
    await expect(online).toContainText('4.4% pengawal aktif');
    await expect(online.getByRole('listitem').filter({ hasText: 'Lampu menyala' })).toContainText('44.9%');
    const offline = panel.getByRole('region', { name: 'Luar talian' });
    await expect(offline.getByText('1,932', { exact: true })).toBeVisible();
    await expect(offline).toContainText('95.6% pengawal aktif');
    await expect(offline.getByRole('listitem').filter({ hasText: 'Lampu padam' })).toContainText('1,839');
    await expect(offline.getByRole('listitem').filter({ hasText: 'Tidak diketahui' })).toContainText('93');
    await expect(offline.getByText('Status lain')).toHaveCount(0);
    await expect(panel.getByRole('region')).toHaveCount(2);
    for (const hidden of ['Tidak aktif', '168', '2,189']) {
        await expect(panel.getByText(hidden, { exact: true })).toHaveCount(0);
    }

    await panel.scrollIntoViewIfNeeded();
    for (const theme of ['dark', 'light']) {
        await page.locator('.app-shell').evaluate((shell, value) => shell.setAttribute('data-theme', value), theme);
        await panel.screenshot({ path: testInfo.outputPath(theme + '.png') });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(testInfo.project.use.viewport!.width);
});

test('unconfigured street lights show one waiting message without empty figures', async ({ page }) => {
    const panel = await openSmartCity(page, { status: 503, json: { code: 'not_configured' } });

    await expect(panel.getByText('Menunggu sambungan SB Lighting')).toBeVisible();
    await expect(panel.getByRole('region')).toHaveCount(0);
});

test('missing breakdowns are unavailable while the totals stay visible', async ({ page }) => {
    const panel = await openSmartCity(page, { json: { data: { ...overview, onlineControllers: null, offlineControllers: null }, meta: { receivedAt: '2026-12-28T12:05:00Z' } } });

    await expect(panel.getByRole('region', { name: 'Luar talian' })).toContainText('1,932');
    await expect(panel.getByText('Pecahan status tidak tersedia buat masa ini.')).toBeVisible();
});

test('a failed request is retried automatically', async ({ page }) => {
    await page.clock.install();
    let failing = true;
    const panel = await openSmartCity(page, () => failing ? { status: 502, json: {} } : { json: { data: overview } });

    await expect(panel.getByText('Pelayan gagal mendapatkan data daripada SB Lighting. Mencuba semula secara automatik…')).toBeVisible();
    failing = false;
    await page.clock.fastForward(11_500);
    await expect(panel.getByText('1,932', { exact: true })).toBeVisible();
    await expect(panel.getByText(/Mencuba semula/)).toHaveCount(0);
});
