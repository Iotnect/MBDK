import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: { authorized: false, user: null, permissions: [], csrfToken: 'test-csrf' } } }));
});

test('home page shows sourced population cards inside the map hero', async ({ page }) => {
    await page.route('**/api/v1/district-population-years', (route) => route.fulfill({ status: 404 }));
    await page.route('**/api/v1/population-profiles', (route) => route.fulfill({ status: 404 }));

    await page.goto('/');

    const stats = page.getByRole('region', { name: 'Statistik penduduk' });
    await expect(stats.locator('article')).toHaveCount(3);
    await expect(stats.locator('article').filter({ has: page.getByRole('heading', { name: 'Jumlah penduduk' }) })).toContainText('1,174,900Daerah Klang · 2024');
    await expect(stats.locator('article').filter({ has: page.getByRole('heading', { name: 'Perempuan' }) })).toContainText('477,969Kawasan pentadbiran MBDK · 2020');
    await expect(stats.locator('article').filter({ has: page.getByRole('heading', { name: 'Lelaki' }) })).toContainText('543,331Kawasan pentadbiran MBDK · 2020');
    await expect(stats).toContainText('Pecahan jantina daripada set data berasingan, bukan pecahan jumlah penduduk Daerah Klang 2024.');
    const hero = page.locator('[data-map-state]');
    await expect(hero.getByRole('region', { name: 'Statistik penduduk' })).toBeVisible();

    const cards = (await stats.boundingBox())!;
    for (const neighbour of [page.getByRole('heading', { level: 1 }), page.getByRole('link', { name: 'Pemantauan Awam' }), hero.getByRole('link', { name: 'Peta Interaktif Klang' })]) {
        const box = (await neighbour.boundingBox())!;
        const apart = box.x + box.width <= cards.x || cards.x + cards.width <= box.x || box.y + box.height <= cards.y || cards.y + cards.height <= box.y;
        expect(apart).toBe(true);
    }
});

test('home page uses keyed-in gender counts for the latest district year', async ({ page }) => {
    await page.route('**/api/v1/district-population-years', (route) => route.fulfill({ json: { data: [
        { year: 2024, residents: 1174900, women: 550000, men: 624900 },
    ] } }));
    await page.route('**/api/v1/population-profiles', (route) => route.fulfill({ json: { data: [
        { year: 2020, residents: 1021300, women: 477969, men: 543331 },
    ] } }));

    await page.goto('/');

    const stats = page.getByRole('region', { name: 'Statistik penduduk' });
    await expect(stats.locator('article').filter({ has: page.getByRole('heading', { name: 'Perempuan' }) })).toContainText('550,000Daerah Klang · 2024');
    await expect(stats.locator('article').filter({ has: page.getByRole('heading', { name: 'Lelaki' }) })).toContainText('624,900Daerah Klang · 2024');
    await expect(stats).not.toContainText('set data berasingan');
});
