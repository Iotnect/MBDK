import { expect, test, type Page } from '@playwright/test';

/** Matches both the dev server modules and the hashed production chunks. */
const loginModule = /\/(pages|assets)\/LoginPage(-[^/.]+)?\.(tsx|js)/;
const publicMapModule = /\/(pages|assets)\/PublicMapPage(-[^/.]+)?\.(tsx|js)/;
const missingChunk = { contentType: 'text/html', body: '<!doctype html>' };

/** Counts page loads, because the browser may request one chunk twice: as a preload and as an import. */
function countDocuments(page: Page): () => number {
    let documents = 0;
    page.on('request', (request) => { if (request.isNavigationRequest()) { documents++; } });
    return () => documents;
}

test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: { authorized: false, user: null, permissions: [], csrfToken: 'test-csrf' } } }));
});

test('a page chunk missing after a deployment reloads the page automatically', async ({ page }) => {
    const documents = countDocuments(page);
    await page.route(loginModule, (route) => documents() === 1 ? route.fulfill(missingChunk) : route.continue());

    await page.goto('/login');

    await expect.poll(documents).toBe(2);
    await expect(page.getByRole('heading', { name: 'Log masuk' })).toBeVisible();
    expect(documents()).toBe(2);
    expect(await page.evaluate(() => sessionStorage.getItem('mbdk-page-reload:LoginPage'))).toBeNull();
});

test('a page chunk that stays missing shows a recovery screen without a reload loop', async ({ page }) => {
    const documents = countDocuments(page);
    let available = false;
    await page.route(loginModule, (route) => available ? route.continue() : route.fulfill(missingChunk));

    await page.goto('/login');

    await expect(page.getByRole('heading', { name: 'Halaman gagal dimuatkan' })).toBeVisible();
    await page.waitForTimeout(1_000);
    expect(documents()).toBe(2);

    available = true;
    await page.getByRole('button', { name: 'Muat semula' }).click();
    await expect(page.getByRole('heading', { name: 'Log masuk' })).toBeVisible();
});

test('a page abandoned while loading never reloads the page now in use', async ({ page }) => {
    const documents = countDocuments(page);
    let failMap = () => {};
    let requested = false;
    const held = new Promise<void>((resolve) => { failMap = resolve; });
    await page.route(publicMapModule, async (route) => {
        if (documents() > 1) { return route.continue(); }
        requested = true;
        await held;
        return route.fulfill(missingChunk);
    });
    await page.goto('/login');
    const email = page.getByLabel('Nama pengguna');
    await expect(email).toBeVisible();

    const abandoned = page.waitForEvent('requestfinished', (request) => publicMapModule.test(request.url()));
    await page.evaluate(() => { history.pushState({}, '', '/peta-interaktif'); dispatchEvent(new PopStateEvent('popstate')); });
    await expect.poll(() => requested).toBe(true);
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await email.fill('draf@mbdk.com');
    failMap();
    await abandoned;
    await page.waitForTimeout(1_000);

    await expect(email).toHaveValue('draf@mbdk.com');
    expect(documents()).toBe(1);

    await page.goForward();
    await expect.poll(documents).toBe(2);
    await expect(page.locator('#root main')).toBeVisible();
    expect(documents()).toBe(2);
});
