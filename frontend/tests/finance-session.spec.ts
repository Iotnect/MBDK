import { expect, test, type Page } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');
const entry = { id: 1, category: 'tax', report_date: '2024-10-31', estimate: '100', actual: '80', source: 'Laporan ujian', author: 'Pegawai Ujian', created_at: '2024-10-31T00:00:00Z' };
async function session(page: Page, permissions = ['view-eis', 'view-skb', 'write-finance'], role = 'management') {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: { authorized: true, csrfToken: 'csrf-test', user: { id: 12, name: 'Pegawai Ujian', email: 'staff@example.test', role }, permissions } } }));
    await page.route('**/api/v1/eis/dashboard**', (route) => route.fulfill({ status: 503, json: { message: 'Snapshot belum tersedia' } }));
    await page.route('**/api/v1/finance/entries**', (route) => route.fulfill({ json: { data: [entry], recent: [entry] } }));
}

test('dashboard finance summary fills its row and explains missing records', async ({ page }) => {
    await session(page);
    await page.route('**/api/v1/finance/entries**', (route) => route.fulfill({ json: { data: [], recent: [] } }));
    await page.route('**/api/v1/skb/**', (route) => route.fulfill({ status: 503, json: { message: 'SKB disabled' } }));

    await page.goto('/dashboard');
    const card = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Hasil & Belanja', exact: true }) });
    await expect(card.getByRole('status')).toContainText('SKB belum tersedia. Tiada rekod kewangan manual setakat');
    await expect(card.getByText('Tidak tersedia', { exact: true })).toHaveCount(0);
    await expect(card.getByRole('link', { name: 'Buka butiran kewangan' })).toHaveAttribute('href', '/executive?tab=finance');
    await expect.poll(() => card.evaluate((element) => (
        Math.abs(element.offsetWidth - (element.parentElement?.clientWidth ?? 0))
    ))).toBeLessThan(2);
});

test('SKB report refreshes automatically and source failure uses explicitly labelled manual fallback', async ({ page }) => {
    await page.clock.install();
    await session(page);
    let requests = 0;
    let failed = false;
    await page.route('**/api/v1/skb/**', (route) => {
        requests++;
        if (failed) { return route.fulfill({ status: 502, json: { message: 'Provider unavailable' } }); }
        const data = route.request().url().includes('/summary?') ? [{ anggaranJumlahHasil: [{ json: [{ total: 349384883.47, allocation: 315755900 }] }], anggaranJumlahBelanja: [{ json: [{ total_expenditure: 358999525.53, total_budget: 369623590 }] }] }] : [];
        return route.fulfill({ json: { data } });
    });
    await page.goto('/executive?tab=finance');
    await expect(page.getByText('Hasil sebenar', { exact: true }).locator('..').getByText('RM 349.38 Juta')).toBeVisible();
    await expect(page.getByTitle('RM 349,384,883.47', { exact: true })).toBeVisible();
    const before = requests;
    await page.clock.fastForward(300_000);
    await expect.poll(() => requests).toBeGreaterThan(before);
    failed = true;
    await page.getByLabel('Data sehingga', { exact: true }).fill('2024-10-31');
    await expect(page.getByText('SKB tidak tersedia. Paparan menggunakan rekod manual berasingan:', { exact: false })).toBeVisible();
    await expect(page.getByRole('rowheader', { name: 'Hasil Cukai' }).locator('..').getByText('RM 80.00')).toBeVisible();
    const stoppedAt = requests;
    await page.getByRole('combobox', { name: 'Sumber data', exact: true }).selectOption('manual');
    await page.clock.fastForward(300_000);
    expect(requests).toBe(stoppedAt);
});

test('key-in submits authenticated provenance and csrf token then shows saved history', async ({ page }) => {
    await session(page);
    await page.route('**/api/v1/skb/**', (route) => route.fulfill({ status: 503, json: { message: 'SKB disabled' } }));
    let saved = false;
    await page.route('**/api/v1/finance/entries**', async (route) => {
        if (route.request().method() === 'POST') {
            expect(route.request().headers()['x-csrf-token']).toBe('csrf-test');
            expect(route.request().postDataJSON()).toMatchObject({ category: 'tax', actual: '80', source: 'Laporan rasmi ujian' });
            saved = true;
            return route.fulfill({ status: 201, json: { data: { id: 1 } } });
        }
        return route.fulfill({ json: { data: saved ? [entry] : [], recent: saved ? [entry] : [] } });
    });
    await page.goto('/executive?tab=finance');
    await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Sumber data', exact: true }).selectOption('manual');
    await page.getByRole('button', { name: 'Key-in', exact: true }).click();
    await page.getByLabel('Tarikh laporan', { exact: true }).fill('2024-10-31');
    await page.getByLabel('Anggaran tahunan (RM)', { exact: true }).fill('100');
    await page.getByLabel('Sebenar terkumpul (RM)', { exact: true }).fill('80');
    await page.getByLabel('Rujukan laporan rasmi').fill('Laporan rasmi ujian');
    await page.getByRole('button', { name: 'Simpan rekod kewangan' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Rekod disimpan oleh Pegawai Ujian.' })).toBeVisible();
    await expect(page.getByText('Hasil Cukai · 2024-10-31', { exact: true })).toBeVisible();
    expect(saved).toBe(true);
});

test('server permissions control financial UI even when role says management', async ({ page }) => {
    await session(page, []);
    let calls = 0;
    page.on('request', (request) => { if (/\/api\/v1\/(skb|finance)\//.test(request.url())) { calls++; } });
    await page.goto('/executive?tab=finance');
    await expect(page.getByRole('heading', { name: 'Dashboard Eksekutif', exact: true })).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Akses kewangan tidak dibenarkan.');
    await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toHaveCount(0);
    expect(calls).toBe(0);
});

test('IT administrator can view financial reports without key-in permission', async ({ page }) => {
    await session(page, ['view-skb'], 'it');
    await page.route('**/api/v1/skb/**', (route) => route.fulfill({ json: { data: route.request().url().includes('/summary?') ? [{ anggaranJumlahHasil: [{ json: [{ total: 349384883.47, allocation: 315755900 }] }], anggaranJumlahBelanja: [{ json: [{ total_expenditure: 358999525.53, total_budget: 369623590 }] }] }] : [] } }));

    await page.goto('/executive?tab=finance');
    await expect(page.getByText('Hasil sebenar', { exact: true }).locator('..').getByText('RM 349.38 Juta')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Eksport laporan HTML' })).toBeEnabled();
    await page.getByLabel('Data sehingga', { exact: true }).fill('2024-10-31');
    await page.getByRole('combobox', { name: 'Sumber data', exact: true }).selectOption('manual');
    await expect(page.getByRole('rowheader', { name: 'Hasil Cukai' }).locator('..').getByText('RM 80.00')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Key-in', exact: true })).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Akaun ini hanya boleh melihat laporan kewangan.' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Akses kewangan tidak dibenarkan.' })).toHaveCount(0);
});

test('eKompaun updates by itself, labels reconciliation and retains data on failure', async ({ page }) => {
    await session(page);
    let refreshed = false;
    let unavailable = false;
    const snapshot = () => ({ year: 2026, paymentMonthsThrough: 11, receivedAt: refreshed ? new Date().toISOString() : '2026-10-30T23:04:00Z', issued: [], paid: [{ type: 'TRAFIK', department: 'Ujian', month: 10, year: 2026, count: 1, amount: refreshed ? '110.00' : '120.00' }] });
    await page.route('**/api/v1/eis/dashboard**', (route) => unavailable ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: { data: snapshot(), meta: { freshness: refreshed ? 'recent' : 'stale', degraded: !refreshed } } }));
    await page.route('**/api/v1/skb/**', (route) => route.fulfill({ json: { data: route.request().url().includes('/summary?') ? [{ anggaranJumlahHasil: [{ json: [{ total: 130, allocation: 170 }] }], anggaranJumlahBelanja: [{ json: [{ total_expenditure: 70, total_budget: 110 }] }] }] : route.request().url().includes('/compound?') ? [{ dataCard: [{ total: 100 }] }] : [] } }));
    await page.clock.install();
    await page.goto('/executive?tab=finance');
    await page.getByLabel('Data sehingga', { exact: true }).fill('2026-11-01');
    await expect(page.getByText('Perbandingan sumber belum direkonsiliasi', { exact: true })).toBeVisible();
    await expect(page.getByText('Perbezaan jumlah: RM 20.00.', { exact: false })).toBeVisible();
    await expect(page.getByText('Paparan gabungan', { exact: false })).toBeVisible();
    await expect(page.getByText('Data operasi sintetik', { exact: false })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Segerakkan sumber eKompaun' })).toHaveCount(0);
    refreshed = true;
    await page.clock.fastForward(300_000);
    await expect(page.getByText('Perbezaan jumlah: RM 10.00.', { exact: false })).toBeVisible();
    unavailable = true;
    await page.clock.fastForward(300_000);
    await expect(page.getByRole('alert').filter({ hasText: 'Data eKompaun belum tersedia. Mencuba semula secara automatik…' })).toBeVisible();
    await expect(page.getByText('Kemas kini gagal', { exact: true })).toBeVisible();
    await expect(page.getByText('Perbezaan jumlah: RM 10.00.', { exact: false })).toBeVisible();
    unavailable = false;
    await page.clock.fastForward(12_000);
    await expect(page.getByText('Kemas kini gagal', { exact: true })).toHaveCount(0);
});

test('an earlier year of eKompaun data is fetched from the source when it is missing or old', async ({ page }) => {
    await session(page);
    let saved: { amount: string; freshness: string } | null = null;
    let refreshStatus = 503;
    const posts: unknown[] = [];
    const reply = ({ amount, freshness }: { amount: string; freshness: string }) => ({
        data: { year: 2025, paymentMonthsThrough: 12, receivedAt: '2026-11-01T00:00:00Z', issued: [], paid: [{ type: 'TRAFIK', department: 'Ujian', month: 10, year: 2025, count: 1, amount }] },
        meta: { freshness, degraded: freshness === 'stale' },
    });
    await page.route('**/api/v1/skb/**', (route) => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/eis/dashboard**', (route) => saved ? route.fulfill({ json: reply(saved) }) : route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/v1/eis/refresh', (route) => {
        expect(route.request().headers()['x-csrf-token']).toBe('csrf-test');
        posts.push(route.request().postDataJSON());
        if (refreshStatus !== 200) { return route.fulfill({ status: refreshStatus, json: {} }); }
        saved = { amount: '120.00', freshness: 'recent' };
        return route.fulfill({ json: reply(saved) });
    });
    await page.clock.install();
    await page.goto('/executive?tab=finance');
    const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: /^Kompaun (2025|dan bayaran)$/ }) }).last();
    await expect(panel.getByRole('alert')).toBeVisible();
    expect(posts).toEqual([]);

    await page.getByLabel('Data sehingga', { exact: true }).fill('2025-11-01');
    await expect.poll(() => posts).toEqual([{ year: 2025 }]);
    await expect(panel.getByRole('alert')).toContainText('Data eKompaun belum tersedia. Mencuba semula secara automatik…');
    refreshStatus = 200;
    await page.clock.fastForward(25_000);
    await expect(panel.getByText('RM 120.00', { exact: false }).first()).toBeVisible();
    await expect(panel.getByRole('alert')).toHaveCount(0);
    await expect(panel.getByText('Data tahun terdahulu dikemas kini secara automatik apabila dibuka.')).toBeVisible();
    expect(posts).toHaveLength(2);

    // Recent data is reused; old data stays on screen when the source cannot be reached.
    await page.clock.fastForward(300_000);
    expect(posts).toHaveLength(2);
    saved = { amount: '110.00', freshness: 'stale' };
    refreshStatus = 503;
    await page.clock.fastForward(300_000);
    await expect.poll(() => posts.length).toBe(3);
    await expect(panel.getByText('RM 110.00', { exact: false }).first()).toBeVisible();
    await expect(panel.getByText('Kemas kini melebihi 2 jam.', { exact: false })).toBeVisible();
});
