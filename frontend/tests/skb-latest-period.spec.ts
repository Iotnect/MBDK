import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

test('latest SKB report uses the previous available cutoff and matches its details', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-22T04:00:00Z') });
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'csrf-test', user: { id: 12, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' }, permissions: ['view-skb'],
    } } }));
    await page.route('**/api/v1/eis/dashboard**', (route) => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/v1/finance/entries**', (route) => route.fulfill({ json: { data: [], recent: [] } }));
    const calls: string[] = [];
    await page.route('**/api/v1/skb/**', (route) => {
        const url = new URL(route.request().url());
        const dataset = url.pathname.split('/').pop();
        const date = url.searchParams.get('dateto');
        calls.push(`${dataset}:${date}`);
        if (dataset === 'summary') {
            return route.fulfill({ json: { data: date === '2026-12-22'
                ? [{ anggaranJumlahHasil: [], anggaranJumlahBelanja: [] }]
                : [{ anggaranJumlahHasil: [{ json: [{ allocation: 400, total: 300 }] }], anggaranJumlahBelanja: [{ json: [{ total_budget: 250, total_expenditure: 200 }] }] }] } });
        }
        if (dataset === 'compound') { return route.fulfill({ json: { data: [{ dataCard: [{ total: date === '2026-12-21' ? 10 : 99 }] }] } }); }
        return route.fulfill({ json: { data: [] } });
    });

    await page.goto('/executive?tab=finance');
    await expect(page.getByText('Ringkasan SKB bagi 2026-12-22 belum tersedia.', { exact: false })).toBeVisible();
    await expect(page.getByText('Sumber:', { exact: false }).filter({ hasText: '2026-12-21' })).toBeVisible();
    await expect(page.getByText('Kutipan kompaun (', { exact: false })).toContainText('RM 10.00');
    expect(calls).toContain('summary:2026-12-21');
    expect(calls).toContain('receipts:2026-12-21');
    expect(calls).toContain('compound:2026-12-21');

    await page.getByLabel('Data sehingga', { exact: true }).fill('2026-12-20');
    await expect(page.getByText('Ringkasan SKB bagi 2026-12-22 belum tersedia.', { exact: false })).toHaveCount(0);
    await expect(page.getByText('Sumber:', { exact: false }).filter({ hasText: '2026-12-20' })).toBeVisible();
});
