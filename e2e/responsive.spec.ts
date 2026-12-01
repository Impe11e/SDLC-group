import { expect, test, type Page } from '@playwright/test';

// NFR Usability: інтерфейс працює на екранах від 360 px без горизонтальної прокрутки
test.use({ viewport: { width: 360, height: 800 } });

const scrollWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

test.describe('Адаптивність 360 px', () => {
    test('каталог без горизонтальної прокрутки', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'Whey Protein 1 кг' })).toBeVisible();

        expect(await scrollWidth(page)).toBeLessThanOrEqual(360);
    });

    test('картка товару без горизонтальної прокрутки', async ({ page }) => {
        await page.goto('/products/1');
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.getByRole('img').first()).toBeVisible();

        expect(await scrollWidth(page)).toBeLessThanOrEqual(360);
    });
});
