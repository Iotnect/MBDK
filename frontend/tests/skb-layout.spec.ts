import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

test('SKB keeps its own space while loading and after its report arrives', async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture', user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' }, permissions: ['view-skb', 'view-eis'],
    } } }));
    await page.route('**/api/v1/eis/dashboard**', (route) => route.fulfill({ status: 503, json: { message: 'Tiada snapshot' } }));
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/api/v1/finance/entries**', async (route) => { await waiting; await route.fulfill({ json: { data: [], recent: [] } }); });
    await page.route('**/api/v1/skb/**', (route) => {
        const isSummary = new URL(route.request().url()).pathname.endsWith('/summary');
        const data = isSummary ? [{ anggaranJumlahHasil: [{ json: [{ allocation: 400, total: 300 }] }], anggaranJumlahBelanja: [{ json: [{ total_budget: 250, total_expenditure: 200 }] }] }] : [];
        return route.fulfill({ json: { data } });
    });

    await page.goto('/executive?tab=finance');
    const finance = page.getByRole('region', { name: 'Ruang laporan kewangan' });
    const eis = page.getByRole('heading', { name: /Kompaun dan bayaran|Kompaun 20/ });
    await expect(finance.getByRole('status')).toContainText('Memuatkan laporan kewangan');
    await expect(finance.getByText('Anggaran hasil tahunan')).toBeVisible();
    await expect(finance.getByRole('heading', { name: 'Hasil: Anggaran vs Sebenar' })).toBeVisible();
    const before = (await eis.boundingBox())!.y;
    release();
    await expect(finance.getByText('RM 300.00', { exact: true }).first()).toBeVisible();
    const after = (await eis.boundingBox())!.y;
    expect(Math.abs(after - before)).toBeLessThan(10);
});

test('dashboard summary shows the requested SKB cutoff without the extra notice', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-22T04:00:00Z') });
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'fixture', user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' }, permissions: ['view-skb'],
    } } }));
    await page.route('**/api/v1/finance/entries**', (route) => route.fulfill({ json: { data: [], recent: [] } }));
    await page.route('**/api/v1/skb/**', (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith('/summary')) {
            const data = url.searchParams.get('dateto') === '2026-12-22'
                ? [{ anggaranJumlahHasil: [], anggaranJumlahBelanja: [] }]
                : [{ anggaranJumlahHasil: [{ json: [{ allocation: 400, total: 300 }] }], anggaranJumlahBelanja: [{ json: [{ total_budget: 250, total_expenditure: 200 }] }] }];
            return route.fulfill({ json: { data } });
        }
        return route.fulfill({ json: { data: [] } });
    });
    await page.goto('/dashboard');
    const card = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Hasil & Belanja', exact: true }) });
    await expect(card.getByText('SKB EIS · Data sehingga 2026-12-21')).toBeVisible();
    await expect(card.getByText('Ringkasan bagi 2026-12-22 belum tersedia.', { exact: false })).toHaveCount(0);
});
