import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session-auth frontend.');

test('staff key in a disaster complaint and keep their input when saving fails', async ({ page }, testInfo) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'csrf-test',
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'enforcement' }, permissions: [],
    } } }));
    await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ status: 503, json: {} }));
    let attempts = 0;
    await page.route('**/api/v1/disaster-complaints', (route) => {
        attempts++;
        expect(route.request().method()).toBe('POST');
        expect(route.request().headers()['x-csrf-token']).toBe('csrf-test');
        expect(route.request().postDataJSON()).toMatchObject({ category: 'flood', occurred_at: '2026-12-01T07:30', location: 'Taman Sri Muda', description: 'Air naik.' });
        return attempts === 1 ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ status: 201, json: { data: { id: 7, reference: 'BCN-000007' } } });
    });

    await page.goto('/disaster');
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
    await page.getByRole('button', { name: 'Aduan', exact: true }).click();
    await expect(dialog.getByLabel('Lokasi kejadian')).toHaveValue('');
});
