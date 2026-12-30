import { expect, test, type Page } from '@playwright/test';

test('back to top appears after the hero and returns the visitor to it', async ({ page }, testInfo) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Selamat Datang ke/ })).toBeVisible();
    const backToTop = page.getByRole('button', { name: 'Kembali ke atas' });
    await expect(backToTop).toHaveCount(0);

    await page.evaluate(() => document.querySelector('#bandar-pintar')!.scrollIntoView());
    await expect(backToTop).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath('catalog.png') });
    await page.evaluate(() => document.querySelector('#hebahan')!.scrollIntoView());
    await page.screenshot({ path: testInfo.outputPath('hebahan.png') });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(backToTop).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath('footer.png') });

    await backToTop.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(backToTop).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Selamat Datang ke Bandaraya Diraja Klang' })).toBeFocused();
});

/** Works in both auth modes: demo ignores the mocked session and any credentials are accepted. */
async function openMfaStep(page: Page): Promise<void> {
    await page.getByLabel('Nama pengguna').fill('staff@example.test');
    await page.getByLabel('Kata laluan', { exact: true }).fill('test-password');
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await expect(page.getByRole('heading', { name: 'Pengesahan MFA' })).toBeVisible();
}

test.describe('staff login', () => {
    test.beforeEach(async ({ page }) => {
        await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: route.request().method() === 'POST'
            ? { mfaRequired: true, otpDelivery: 'demo', csrfToken: 'csrf-test' }
            : { authorized: false, csrfToken: 'csrf-test', user: null, permissions: [] } } }));
        await page.goto('/login');
    });

    for (const step of ['credentials', 'MFA'] as const) {
        test(`returns to the public portal from the ${step} step`, async ({ page }, testInfo) => {
            if (step === 'MFA') { await openMfaStep(page); }
            await page.screenshot({ path: testInfo.outputPath('dark.png') });
            await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
            await page.screenshot({ path: testInfo.outputPath('light.png') });

            await page.getByRole('link', { name: 'Kembali ke Portal Awam' }).click();
            await expect(page).toHaveURL(/\/$/);
            await expect(page.getByRole('heading', { name: /Selamat Datang ke/ })).toBeVisible();
        });
    }

    test('a late verification response does not pull the visitor off the public portal', async ({ page }) => {
        test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Only session auth verifies the code over the network.');
        let release = () => {};
        const held = new Promise<void>((resolve) => { release = resolve; });
        await page.route('**/api/v1/auth/verify', async (route) => {
            await held;
            await route.fulfill({ json: { data: { authorized: true, csrfToken: 'csrf-test', user: { id: 12, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' }, permissions: [] } } });
        });
        await openMfaStep(page);
        await page.getByLabel('Kod pengesahan').fill('123456');
        const verifying = page.waitForRequest('**/api/v1/auth/verify');
        await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();
        await verifying;

        await page.getByRole('link', { name: 'Kembali ke Portal Awam' }).click();
        await expect(page.getByRole('heading', { name: /Selamat Datang ke/ })).toBeVisible();
        const verified = page.waitForEvent('requestfinished', (request) => request.url().endsWith('/api/v1/auth/verify'));
        release();
        await verified;
        await page.waitForTimeout(500);
        await expect(page).toHaveURL(/\/$/);
    });
});
