import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function openFinance(page: Page) {
    await page.goto('/login');
    await page.getByRole('button', { name: /Pengurusan Atasan/ }).click();
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
    await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();
    await page.getByRole('link', { name: 'Buka butiran kewangan' }).click();
    await expect(page).toHaveURL(/executive\?tab=finance/);
    await expect(page.getByRole('button', { name: 'Eksport laporan HTML' })).toBeVisible();
    await page.getByLabel('Data sehingga', { exact: true }).fill('2024-10-31');
}

test('URS finance supports manual entry, charts, revisions, persistence and document export', async ({ page }, testInfo) => {
    let requests = 0;
    page.on('request', (request) => { if (/\/api\/v1\/(skb|finance)\//.test(request.url())) { requests++; } });
    await openFinance(page);
    await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Sumber data', exact: true }).selectOption('manual');
    await page.getByRole('button', { name: 'Key-in', exact: true }).click();
    for (const [category, estimate, actual] of [['tax', '100', '80'], ['non_tax', '70', '50'], ['operating', '90', '60'], ['development', '20', '10'], ['compound', '30', '20']]) {
        await page.getByRole('combobox', { name: 'Kategori', exact: true }).selectOption(category);
        await page.getByLabel('Anggaran tahunan (RM)', { exact: true }).fill(estimate);
        await page.getByLabel('Sebenar terkumpul (RM)', { exact: true }).fill(actual);
        await page.getByLabel('Rujukan laporan rasmi').fill('Ujian demo <script>alert(1)</script>');
        await page.getByRole('button', { name: 'Simpan rekod kewangan' }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Rekod demo disimpan' })).toBeVisible();
    }
    await expect(page.getByText('Hasil sebenar', { exact: true }).locator('..').getByText('RM 130.00')).toBeVisible();
    await expect(page.getByText('Baki peruntukan', { exact: true }).locator('..').getByText('RM 40.00')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Hasil: Anggaran vs Sebenar' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Hasil & Belanja', exact: true }).locator('xpath=ancestor::section[1]').locator('.recharts-wrapper')).toHaveCount(2);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Eksport laporan HTML' }).click();
    const download = await downloadPromise;
    const content = await readFile((await download.path())!, 'utf8');
    expect(content).toContain('RM 130.00');
    expect(content).toContain('&lt;script&gt;');
    expect(content).not.toContain('<script>alert(1)</script>');
    await page.getByRole('button', { name: 'Set semula', exact: true }).click();
    await expect(page.getByLabel('Anggaran tahunan (RM)', { exact: true })).toHaveValue('');
    await page.getByRole('combobox', { name: 'Sumber data', exact: true }).selectOption('auto');
    await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Kemasukan Data Hasil & Belanja (Key-in)' })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Sumber data', exact: true }).selectOption('manual');
    await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toHaveAttribute('aria-expanded', 'false');
    await page.reload();
    await page.getByLabel('Data sehingga', { exact: true }).fill('2024-10-31');
    await expect(page.getByText('Hasil sebenar', { exact: true }).locator('..').getByText('RM 130.00')).toBeVisible();
    await page.getByRole('button', { name: 'Aktifkan light mode' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('urs-finance-light.png'), fullPage: true });
    await page.getByRole('button', { name: 'Aktifkan dark mode' }).click();
    await page.screenshot({ path: testInfo.outputPath('urs-finance-dark.png'), fullPage: true });
    expect(requests).toBe(0);
});

test('large local snapshot history renders without double counting in under five seconds', async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem('mbdk-demo-auth', 'true');
        localStorage.setItem('mbdk-demo-role', 'management');
        const rows = Array.from({ length: 10000 }, (_, id) => ({ id, category: ['tax', 'non_tax', 'operating', 'development', 'compound'][id % 5], report_date: '2024-10-31', estimate: '100.00', actual: '80.00', source: 'Fixture prestasi sintetik', author: 'Demo', created_at: '2024-10-31T00:00:00Z' }));
        localStorage.setItem('mbdk-demo-finance-entries-v1', JSON.stringify(rows));
    });
    await page.goto('/executive?tab=finance');
    const started = Date.now();
    await page.getByLabel('Data sehingga', { exact: true }).fill('2024-10-31');
    await expect(page.getByText('Hasil sebenar', { exact: true }).locator('..').getByText('RM 160.00')).toBeVisible();
    expect(Date.now() - started).toBeLessThan(5000);
    await page.getByLabel('Data sehingga', { exact: true }).fill('2023-10-31');
    await expect(page.getByText('Hasil sebenar', { exact: true }).locator('..').getByText('Tidak tersedia')).toBeVisible();
});
