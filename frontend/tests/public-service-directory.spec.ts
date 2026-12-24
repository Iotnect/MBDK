import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { data: { authorized: false, user: null, permissions: [], csrfToken: 'test-csrf' } } }));
    await page.route('**/api/v1/district-population-years', (route) => route.fulfill({ status: 404 }));
    await page.route('**/api/v1/population-profiles', (route) => route.fulfill({ status: 404 }));
    await page.goto('/');
});

test('homepage Hebahan stays compact until a category is opened and preserves all source groups', async ({ page }, testInfo) => {
    const directory = page.getByRole('region', { name: 'Hebahan', exact: true });
    const categories = directory.getByRole('group', { name: 'Kategori pautan MBDK' });
    await expect(categories.getByRole('button')).toHaveCount(6);
    await expect(directory.getByRole('link')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Navigasi utama awam' }).getByRole('link', { name: 'Hebahan', exact: true })).toHaveAttribute('href', '#hebahan');
    await expect(page.getByRole('link', { name: 'Lihat hebahan', exact: true })).toHaveAttribute('href', '#hebahan');
    await page.getByRole('navigation', { name: 'Navigasi utama awam' }).getByRole('link', { name: 'Hebahan', exact: true }).click();
    await expect(page).toHaveURL(/#hebahan$/);
    const compactBounds = await directory.boundingBox();
    expect(compactBounds!.height).toBeLessThan(testInfo.project.name.startsWith('mobile') ? 650 : 500);
    await directory.screenshot({ path: testInfo.outputPath('hebahan-compact.png') });
    const sourceCategories = [
        { label: 'Laman Utama', count: 21, subgroup: 'Pautan Pantas', link: 'SISPAA', href: 'https://mbdk.spab.gov.my/eApps/system/index.do' },
        { label: 'MBDK', count: 20, subgroup: 'Pengurusan', link: 'Ketua Pegawai Digital (CDO)', href: 'https://www.mbdk.gov.my/ms/ketua-pegawai-digital-cdo' },
        { label: 'Perkhidmatan', count: 6, subgroup: 'Perkhidmatan', link: 'Kemudahan dan Kadar Sewaan', href: 'https://www.mbdk.gov.my/ms/perkhidmatan/kemudahan-dan-kadar-sewaan' },
        { label: 'Media', count: 10, subgroup: 'Galeri', link: 'Siaran Langsung', href: 'https://www.mbdk.gov.my/ms/pusat-media/galeri/siaran-langsung/siaran-langsung' },
        { label: 'Info Klang', count: 12, subgroup: 'Perubatan', link: 'Hospital & Klinik', href: 'https://www.mbdk.gov.my/ms/perubatan/hospital-klinik' },
        { label: 'Komuniti', count: 2, subgroup: 'Penyertaan Awam', link: 'Undian', href: 'https://www.mbdk.gov.my/ms#paragraph_41' },
    ];
    for (const category of sourceCategories) {
        await categories.getByRole('button', { name: category.label, exact: true }).click();
        await expect(categories.getByRole('button', { name: category.label, exact: true })).toHaveAttribute('aria-pressed', 'true');
        await expect(directory.getByRole('link')).toHaveCount(category.count);
        await expect(directory.getByRole('heading', { level: 4, name: category.subgroup, exact: true })).toBeVisible();
        const link = directory.getByRole('link', { name: `${category.link} (tab baharu)`, exact: true });
        await expect(link).toHaveAttribute('href', category.href);
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await categories.getByRole('button', { name: 'Laman Utama', exact: true }).click();
    await expect(directory.getByRole('link', { name: 'Semak Cukai (tab baharu)' })).toHaveAttribute('href', 'https://ipay.mpklang.gov.my/home/cukai');
    await expect(directory.getByRole('link', { name: 'Semak Kompaun (tab baharu)' })).toHaveAttribute('href', 'https://ipay.mpklang.gov.my/home/direct');
    await expect(directory.getByRole('link', { name: 'Permohonan Lesen (tab baharu)', exact: true })).toHaveAttribute('href', 'https://mylesen.mbdk.gov.my/login');
    await expect(directory.getByRole('link', { name: 'Pembaharuan Lesen (tab baharu)', exact: true })).toHaveAttribute('href', 'https://ilesen.mpklang.gov.my/');
    await expect(directory.getByRole('link', { name: 'Aduan Awam (tab baharu)' })).toHaveAttribute('href', 'https://aduan.mbdk.gov.my/');
    await expect(directory.getByRole('link', { name: 'Permohonan Tender (tab baharu)' })).toHaveAttribute('href', 'https://tender.selangor.my/');
    await directory.screenshot({ path: testInfo.outputPath('directory-categories.png') });
    await directory.getByRole('button', { name: 'Tutup senarai pautan' }).click();
    await expect(directory.getByRole('link')).toHaveCount(0);
    await expect(directory.getByRole('searchbox')).toBeFocused();
});

test('search finds tasks across categories regardless of case, spacing and word order', async ({ page }) => {
    const directory = page.getByRole('region', { name: 'Hebahan', exact: true });
    await directory.getByRole('button', { name: 'Info Klang', exact: true }).click();
    const search = directory.getByRole('searchbox', { name: 'Cari semua pautan MBDK' });
    await search.fill('  ANJING   lesen  ');
    await expect(directory.getByRole('status')).toHaveText('1 pautan ditemui merentas semua kategori');
    await expect(directory.getByRole('link', { name: 'Lesen Anjing (tab baharu)' })).toHaveAttribute('href', 'https://mylesen.mbdk.gov.my/login');
    await expect(directory.getByRole('heading', { level: 3, name: 'Laman Utama' })).toBeVisible();
    await search.fill('warisan');
    await expect(directory.getByRole('status')).toHaveText('2 pautan ditemui merentas semua kategori');
    await expect(directory.getByRole('link', { name: 'Warta Warisan (tab baharu)' })).toBeVisible();
    await expect(directory.getByRole('link', { name: 'Jejak Warisan (tab baharu)' })).toBeVisible();
    await directory.getByRole('button', { name: 'Kosongkan carian' }).click();
    await expect(search).toBeFocused();
    await expect(directory.getByRole('button', { name: 'Info Klang', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(directory.getByRole('link')).toHaveCount(12);
    await search.fill('borang');
    await directory.getByRole('button', { name: 'Komuniti', exact: true }).click();
    await expect(search).toHaveValue('');
    await expect(directory.getByRole('link')).toHaveCount(2);
});

test('empty search results offer recovery and all controls work with a keyboard', async ({ page }) => {
    const directory = page.getByRole('region', { name: 'Hebahan', exact: true });
    await directory.getByRole('button', { name: 'Laman Utama', exact: true }).click();
    const search = directory.getByRole('searchbox', { name: 'Cari semua pautan MBDK' });
    await search.fill('<script>alert("missing")</script>');
    await expect(directory.getByRole('status')).toHaveText('0 pautan ditemui merentas semua kategori');
    await expect(directory.getByText('Tiada pautan ditemui', { exact: true })).toBeVisible();
    await expect(directory.getByRole('link')).toHaveCount(0);
    await directory.getByRole('button', { name: 'Lihat semula kategori' }).focus();
    await page.keyboard.press('Enter');
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');
    await expect(directory.getByRole('link')).toHaveCount(21);
    await directory.getByRole('button', { name: 'Perkhidmatan', exact: true }).focus();
    await page.keyboard.press('Space');
    await expect(directory.getByRole('button', { name: 'Perkhidmatan', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(directory.getByRole('link')).toHaveCount(6);
    await page.keyboard.press('Space');
    await expect(directory.getByRole('link')).toHaveCount(0);
    await expect(directory.getByRole('button', { name: 'Perkhidmatan', exact: true })).toHaveAttribute('aria-expanded', 'false');
});

test('Hebahan categories remain usable at narrow and wide viewport sizes', async ({ page }, testInfo) => {
    for (const width of testInfo.project.name.startsWith('mobile') ? [320, 360, 380, 393, 768] : [1280, 1536]) {
        await page.setViewportSize({ width, height: 900 });
        const directory = page.getByRole('region', { name: 'Hebahan', exact: true });
        await expect(directory.getByRole('searchbox')).toBeVisible();
        for (const button of await directory.getByRole('group', { name: 'Kategori pautan MBDK' }).getByRole('button').all()) {
            await expect(button).toBeVisible();
            const bounds = await button.boundingBox();
            expect(bounds!.height).toBeGreaterThanOrEqual(44);
            expect(await button.locator('span').first().evaluate((label) => label.scrollWidth <= label.clientWidth)).toBe(true);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await page.screenshot({ fullPage: true, path: testInfo.outputPath('homepage-services.png') });
});
