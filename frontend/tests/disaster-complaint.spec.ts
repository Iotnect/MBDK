import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

test('staff key in a disaster complaint and keep their input when saving fails', async ({ page }, testInfo) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'csrf-test',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'enforcement' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ status: 503, json: {} }));
    let attempts = 0;
    let saved = false;
    const complaint = {
        id: 7, reference: 'BCN-000007', category: 'flood', severity: 'high', occurred_at: '2026-11-30T23:30:00Z', created_at: '2026-12-01T00:00:00Z',
        location: 'Taman Sri Muda', description: 'Air naik.', victims: 0, complainant_name: 'Pengadu Ujian', author: 'Pegawai Ujian',
    };
    await page.route('**/api/v1/disaster-complaints**', (route) => {
        if (route.request().method() === 'GET') {
            return route.fulfill({ json: { data: saved ? [complaint] : [], meta: { page: 1, hasMore: false } } });
        }
        attempts++;
        saved = attempts > 1;
        expect(route.request().headers()['x-csrf-token']).toBe('csrf-test');
        expect(route.request().postDataJSON()).toMatchObject({ category: 'flood', occurred_at: '2026-12-01T07:30', location: 'Taman Sri Muda', description: 'Air naik.' });
        return attempts === 1 ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ status: 201, json: { data: { id: 7, reference: 'BCN-000007' } } });
    });

    await page.goto('/disaster');
    await expect(page.getByText('Belum ada aduan direkodkan.')).toBeVisible();
    await page.getByRole('button', { name: 'Aduan', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Borang Aduan Bencana' });
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('form.png') });
    await dialog.getByRole('button', { name: 'Simpan aduan' }).click();
    expect(attempts).toBe(0);

    await dialog.getByLabel('Jenis bencana').selectOption('flood');
    await dialog.getByLabel('Tarikh dan masa kejadian').fill('2026-12-01T07:30');
    await dialog.getByLabel('Lokasi kejadian').fill('Taman Sri Muda');
    await dialog.getByLabel('Keterangan kejadian').fill('Air naik.');
    await dialog.getByRole('button', { name: 'Simpan aduan' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Aduan gagal disimpan');
    await expect(dialog.getByLabel('Lokasi kejadian')).toHaveValue('Taman Sri Muda');

    await dialog.getByRole('button', { name: 'Simpan aduan' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: 'BCN-000007' })).toBeVisible();
    const row = page.getByRole('listitem').filter({ hasText: 'BCN-000007' });
    await expect(row).toContainText('Banjir · Taman Sri Muda');
    await row.getByText('BCN-000007').click();
    await expect(row.getByText('Pengadu Ujian')).toBeVisible();
    await expect(row.getByText('0', { exact: true })).toBeVisible();
    await expect(row.getByText(/1\/12\/26, 7:30/)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('list.png') });
    await page.getByRole('button', { name: 'Aduan', exact: true }).click();
    await expect(dialog.getByLabel('Lokasi kejadian')).toHaveValue('');
});

test('complaint list pages through records and recovers from a failed load', async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'csrf-test',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'it' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ status: 503, json: {} }));
    let available = false;
    await page.route('**/api/v1/disaster-complaints**', (route) => {
        if (!available) { return route.fulfill({ status: 500, json: {} }); }
        const number = Number(new URL(route.request().url()).searchParams.get('page'));
        return route.fulfill({ json: { data: [{
            id: number, reference: `BCN-00000${number}`, category: 'storm', severity: null, occurred_at: '2026-12-01T00:00:00Z',
            created_at: '2026-12-01T00:00:00Z', location: `Lokasi ${number}`, description: 'Ujian', author: 'Pegawai Ujian',
        }], meta: { page: number, hasMore: number === 1 } } });
    });

    await page.goto('/disaster');
    const list = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Senarai aduan bencana' }) });
    await expect(list.getByRole('alert')).toContainText('Mencuba semula secara automatik');
    available = true;
    await expect(list.getByRole('button', { name: 'Cuba semula' })).toHaveCount(0);
    await expect(list.getByText('BCN-000001')).toBeVisible({ timeout: 15_000 });
    await list.getByRole('button', { name: 'Seterusnya' }).click();
    await expect(list.getByText('BCN-000002')).toBeVisible();
    await expect(list.getByRole('button', { name: 'Seterusnya' })).toBeDisabled();
    await list.getByRole('button', { name: 'Sebelumnya' }).click();
    await expect(list.getByText('BCN-000001')).toBeVisible();
});

test('automatic retries continue when every attempt fails instantly', async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'csrf-test',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'it' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ status: 503, json: {} }));
    await page.addInitScript(() => {
        const original = window.fetch.bind(window);
        let reads = 0;
        window.fetch = async (input, init) => {
            if (!String(input).includes('/api/v1/disaster-complaints')) { return original(input, init); }
            // Development mode starts every load twice and cancels the first one at once.
            await Promise.resolve();
            init?.signal?.throwIfAborted();
            reads++;
            document.documentElement.dataset.reads = String(reads);
            return reads < 4
                ? new Response('{}', { status: 500 })
                : new Response(JSON.stringify({ data: [], meta: { page: 1, hasMore: false } }), { status: 200 });
        };
    });
    await page.clock.install();
    await page.goto('/disaster');
    const list = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Senarai aduan bencana' }) });
    await expect(list.getByRole('alert')).toBeVisible();
    // Each wait is longer than the last, up to a minute.
    for (const [reads, wait] of [[2, 12_000], [3, 23_000], [4, 45_000]]) {
        await page.clock.fastForward(wait);
        await expect(page.locator('html')).toHaveAttribute('data-reads', String(reads));
    }
    await expect(list.getByText('Belum ada aduan direkodkan.')).toBeVisible();
    await expect(list.getByRole('alert')).toHaveCount(0);
});
