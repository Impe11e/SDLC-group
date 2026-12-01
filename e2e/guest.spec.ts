import { expect, test } from '@playwright/test';
import { productCard } from './helpers';

test.describe('Гість (FR-2, FR-3, FR-6)', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'Каталог' })).toBeVisible();
    });

    test('каталог видно без входу', async ({ page }) => {
        await expect(page.getByRole('link', { name: 'Увійти' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Вийти' })).toHaveCount(0);

        await expect(productCard(page, 'Whey Protein 1 кг')).toBeVisible();
        await expect(productCard(page, 'Creatine Monohydrate 300 г')).toBeVisible();
        await expect(productCard(page, 'Whey Protein 1 кг')).toContainText('В наявності');
    });

    test('пошук «whey» без урахування регістру', async ({ page }) => {
        await page.getByLabel('Пошук за назвою').fill('whey');

        await expect(productCard(page, 'Whey Protein 1 кг')).toBeVisible();
        await expect(productCard(page, 'Whey Isolate 900 г')).toBeVisible();
        await expect(productCard(page, 'Creatine Monohydrate 300 г')).toHaveCount(0);
    });

    test('пошук без результатів показує повідомлення', async ({ page }) => {
        await page.getByLabel('Пошук за назвою').fill('неіснуючий товар');

        await expect(page.getByText('За вашим запитом нічого не знайдено')).toBeVisible();
    });

    test('фільтр за категорією і скидання фільтрів', async ({ page }) => {
        await page.getByLabel('Категорія').selectOption('Креатин');

        await expect(productCard(page, 'Creatine Monohydrate 300 г')).toBeVisible();
        await expect(productCard(page, 'Whey Protein 1 кг')).toHaveCount(0);

        await page.getByRole('button', { name: 'Скинути' }).click();
        await expect(productCard(page, 'Whey Protein 1 кг')).toBeVisible();
    });

    test('картка товару: фото, склад, виробник, ціна, наявність, відгуки', async ({ page }) => {
        await productCard(page, 'Whey Protein 1 кг').getByRole('heading').getByRole('link').click();

        await expect(page).toHaveURL(/\/products\/\d+$/);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Whey Protein 1 кг');
        await expect(page.getByRole('img', { name: 'Whey Protein 1 кг' }).first()).toBeVisible();
        await expect(page.getByText('SportLab Nutrition (Україна)')).toBeVisible();
        await expect(page.getByText(/Концентрат сироваткового білка/)).toBeVisible();
        await expect(page.getByText(/1\s250/).first()).toBeVisible();
        await expect(page.getByText(/^В наявності: \d+$/)).toBeVisible();
        await expect(page.getByRole('heading', { name: /Відгуки/ })).toBeVisible();
    });
});
