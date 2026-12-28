import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Runs against the session-auth frontend configuration.');

test('session login with the fixed demo code requires all fields to be entered manually', async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: route.request().method() === 'POST'
        ? { mfaRequired: true, otpDelivery: 'demo', csrfToken: 'csrf-test' }
        : { authorized: false, csrfToken: 'csrf-test', user: null, permissions: [] } } }));

    await page.goto('/login');
    const email = page.getByLabel('Nama pengguna');
    const password = page.getByLabel('Kata laluan', { exact: true });
    await expect(email).toHaveValue('');
    await expect(password).toHaveValue('');
    await email.fill('admin@example.test');
    await password.fill('test-password');
    await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();

    await expect(page.getByText('Masukkan kod pengesahan demo 6 digit.')).toBeVisible();
    await expect(page.getByLabel('Kod pengesahan')).toHaveValue('');
});

test('SKB shows the available compound amount when the two financial summaries are empty', async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true,
        csrfToken: 'csrf-test',
        user: { id: 12, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' },
        permissions: ['view-skb'],
    } } }));
    await page.route('**/api/v1/finance/entries**', (route) => route.fulfill({ json: { data: [], recent: [] } }));
    await page.route('**/api/v1/skb/**', (route) => route.fulfill({ json: {
        data: route.request().url().includes('/compound?')
            ? [{ dataCard: [{ total: 123.45 }] }]
            : [{ anggaranJumlahHasil: [], anggaranJumlahBelanja: [] }],
    } }));

    await page.goto('/dashboard');
    const finance = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Hasil & Belanja', exact: true }) });
    await expect(finance.getByText(/^SKB EIS · Data sehingga/)).toBeVisible();
    await expect(finance.getByTitle('RM 123.45', { exact: true })).toBeVisible();
    await expect(finance.getByText('Hasil sebenar', { exact: true }).locator('..').getByText('Tidak tersedia', { exact: true })).toBeVisible();
});

test('a verified demo superadmin can open the restricted modules', async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true,
        csrfToken: 'csrf-test',
        user: { id: 12, name: 'Superadmin Demo MBDK', email: 'superadmin@example.test', role: 'superadmin' },
        permissions: ['view-eis', 'view-skb', 'write-finance'],
    } } }));

    for (const path of ['/cctv', '/drone', '/traffic', '/disaster', '/gis', '/parking', '/ai-analytics', '/admin']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page).toHaveURL(new RegExp(`${path}$`));
    }
    await expect(page.locator('a[href="/complaints"]')).toHaveCount(0);
    await page.goto('/complaints');
    await expect(page).toHaveURL(/\/$/);
});

for (const role of ['enforcement', 'management', 'it']) {
    test(`one staff login applies the server ${role} role`, async ({ page }, testInfo) => {
        let signedIn = false;
        let snapshotRequests = 0;
        const session = () => ({ data: {
            authorized: signedIn,
            csrfToken: 'csrf-test',
            user: signedIn ? { id: 12, name: 'Pegawai Ujian', email: 'staff@example.test', role } : null,
            permissions: signedIn && role === 'enforcement' ? ['view-eis'] : [],
        } });
        await page.addInitScript(() => {
            localStorage.setItem('mbdk-demo-auth', 'true');
            localStorage.setItem('mbdk-demo-role', 'enforcement');
        });
        await page.route('**/api/v1/auth/session', async (route) => {
            const request = route.request();
            if (request.method() === 'POST') {
                expect(request.postDataJSON()).toEqual({ email: 'staff@example.test', password: 'test-password' });
                expect(request.headers()['x-csrf-token']).toBe('csrf-test');
                await route.fulfill({ json: { data: { mfaRequired: true, otpDelivery: 'email', csrfToken: 'csrf-test' } } });
            } else {
                if (request.method() === 'DELETE') { signedIn = false; }
                await route.fulfill({ json: session() });
            }
        });
        await page.route('**/api/v1/auth/verify', async (route) => {
            expect(route.request().postDataJSON()).toEqual({ code: '123456' });
            signedIn = true;
            await route.fulfill({ json: session() });
        });
        await page.route('**/api/v1/eis/dashboard', async (route) => {
            snapshotRequests++;
            expect(signedIn).toBe(true);
            expect(role).toBe('enforcement');
            await route.fulfill({ json: {
                data: { year: 2026, paymentMonthsThrough: 1, receivedAt: '2026-10-31T09:00:00+08:00', issued: [{ month: 1, count: 7 }], paid: [{ month: 1, count: 2, amount: '50.00' }] },
                meta: { degraded: false },
            } });
        });

        await page.goto('/dashboard');
        await expect(page).toHaveURL(/\/login$/);
        await expect(page.getByText('Persona demonstrasi')).toHaveCount(0);
        await page.getByLabel('Nama pengguna').fill('staff@example.test');
        await page.getByLabel('Kata laluan', { exact: true }).fill('test-password');
        await page.getByRole('button', { name: 'Teruskan dengan MFA' }).click();
        await expect(page.getByLabel('Kod pengesahan')).toHaveValue('');
        await page.getByLabel('Kod pengesahan').fill('123456');
        await page.getByRole('button', { name: 'Sahkan & buka dashboard' }).click();
        await expect(page).toHaveURL(/\/dashboard$/);
        await expect(page.getByRole('heading', { name: 'Dashboard Pemantauan Bersepadu', exact: true })).toBeVisible();
        await expect(page.getByLabel('Tukar persona demo')).toHaveCount(0);
        if (role === 'enforcement') {
            const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Kompaun dan bayaran', exact: true }) });
            await expect(panel.locator('.recharts-wrapper')).toHaveCount(0);
            await expect(panel.getByText('28.6%', { exact: true })).toBeVisible();
            await expect(panel.getByRole('table')).toHaveCount(0);
            await expect(panel.locator('form')).toHaveCount(0);
            await panel.screenshot({ path: testInfo.outputPath('eis-session-rbac.png') });
            await page.reload();
            await expect(page.getByRole('heading', { name: 'Kompaun dan bayaran', exact: true })).toBeVisible();
        } else {
            await expect(page.getByRole('heading', { name: 'Kompaun dan bayaran', exact: true })).toHaveCount(0);
            expect(snapshotRequests).toBe(0);
        }
        const menu = page.getByRole('button', { name: 'Buka menu', exact: true });
        if ((page.viewportSize()?.width ?? 1280) < 1024) { await menu.click(); }
        await page.getByRole('button', { name: 'Log keluar', exact: true }).filter({ visible: true }).click();
        await expect(page).toHaveURL(/\/login$/);
        expect(signedIn).toBe(false);
    });
}
