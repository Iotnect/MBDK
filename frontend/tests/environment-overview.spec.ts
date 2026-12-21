import { expect, test } from '@playwright/test';

test('command centre groups current weather and IPU while leaving METS empty', async ({ page }) => {
    test.skip(process.env.E2E_SESSION_MODE !== 'true', 'Requires session frontend.');
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' });
    const today = date.format(new Date());
    const tomorrow = date.format(new Date(Date.now() + 86_400_000));
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: {
        authorized: true, csrfToken: 'test-token', permissions: [],
        user: { id: 1, name: 'Pegawai Ujian', email: 'staff@example.test', role: 'management' },
    } } }));
    await page.route('**/api/v1/dashboard/weather', (route) => route.fulfill({ json: { data: [
        { date: tomorrow, summary: 'Hujan esok', minTemp: 22, maxTemp: 28 },
        { date: today, summary: 'Cerah hari ini', minTemp: 25, maxTemp: 32 },
    ] } }));
    await page.route('**/api/v1/dashboard/air-quality', (route) => route.fulfill({ json: { data: [
        { station: 'Klang', index: 42, category: 'Baik', observedAt: new Date().toISOString() },
    ] } }));

    await page.goto('/command-centre');

    const panel = page.getByRole('heading', { name: 'Cuaca, IPU & METS' }).locator('xpath=ancestor::section[1]');
    await expect(panel.getByText('Cerah hari ini')).toBeVisible();
    await expect(panel.getByText('25–32°C')).toBeVisible();
    await expect(panel.getByText('Hujan esok')).toHaveCount(0);
    await expect(panel.getByText('42', { exact: true })).toBeVisible();
    await expect(panel.getByText('API belum tersedia')).toBeVisible();
});
