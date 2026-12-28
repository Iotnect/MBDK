import { expect, test } from '@playwright/test';

test('enforcement demo uses synthetic data without any EIS API request', async ({ page }, testInfo) => {
    let eisRequests = 0;
    page.on('request', (request) => { if (request.url().includes('/api/v1/eis')) { eisRequests++; } });
    await page.goto('/login');
    await page.getByRole('button', { name: /Pegawai Penguat Kuasa/ }).click();
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await page.getByLabel('Kod pengesahan').fill('111111');
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();
    await expect(page.getByRole('alert')).toHaveText('Kod demo ialah 246810.');
    await page.getByLabel('Kod pengesahan').fill('246810');
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();
    const result = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Kompaun dan bayaran', exact: true }) });
    await expect(result.locator('.recharts-wrapper')).toHaveCount(0);
    for (const text of ['Dikeluarkan', '420', 'Dibayar', '180', 'Peratus dibayar', '42.9%']) {
        await expect(result.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(result.getByRole('table')).toHaveCount(0);
    await expect(result.locator('form')).toHaveCount(0);
    await result.screenshot({ path: testInfo.outputPath('eis-demo.png') });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByLabel('Tukar persona demo').selectOption('management');
    await expect(page.getByRole('heading', { name: 'Kompaun dan bayaran', exact: true })).toBeVisible();
    expect(eisRequests).toBe(0);
});

test('management can view compound trends while IT cannot view financial records', async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem('mbdk-demo-auth', 'true');
        localStorage.setItem('mbdk-demo-role', 'management');
    });
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Kompaun dan bayaran', exact: true })).toBeVisible();
    await page.getByLabel('Tukar persona demo').selectOption('it');
    await expect(page.getByRole('button', { name: 'Log masuk eKompaun', exact: true })).toHaveCount(0);
    await expect(page.getByRole('table', { name: /Kompaun dikeluarkan dan bayaran/ })).toHaveCount(0);
});
