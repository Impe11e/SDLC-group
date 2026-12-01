import { expect, test } from '@playwright/test';
import { login, makeAdmin, productCard, registerViaApi, uniqueNickname } from './helpers';

test.describe('Адміністрування товарів (FR-7)', () => {
    test('адмін додає товар, змінює ціну і видаляє його', async ({ page, request }) => {
        const admin = uniqueNickname('admin');
        const productName = `E2E Протеїн ${Date.now()}`;
        await registerViaApi(request, admin);
        await makeAdmin(admin);
        await login(page, admin);

        const row = page.getByRole('row').filter({ hasText: productName });

        await test.step('перейти в адмінку', async () => {
            await page.getByRole('link', { name: 'Адмінка' }).click();
            await expect(page).toHaveURL('/admin/products');
            await expect(page.getByRole('heading', { name: 'Керування товарами' })).toBeVisible();
        });

        await test.step('додати товар', async () => {
            await page.getByLabel('Назва').fill(productName);
            await page.getByLabel('Категорія').fill('E2E');
            await page.getByLabel('Ціна, грн').fill('999');
            await page.getByLabel('Кількість на складі').fill('7');
            await page.getByLabel('Виробник').fill('Test Lab');
            await page.getByLabel('Опис').fill('Товар, створений E2E-тестом');
            await page.getByRole('button', { name: 'Додати товар' }).click();

            await expect(page.getByRole('status')).toHaveText('Товар додано');
            await expect(row).toContainText(/999/);
        });

        await test.step('товар з’явився в каталозі', async () => {
            await page.goto('/');
            await expect(productCard(page, productName)).toBeVisible();
            await expect(productCard(page, productName)).toContainText('В наявності: 7');
        });

        await test.step('змінити ціну', async () => {
            await page.goto('/admin/products');
            await row.getByRole('button', { name: 'Редагувати' }).click();
            await expect(page.getByRole('heading', { name: 'Редагування товару' })).toBeVisible();
            await page.getByLabel('Ціна, грн').fill('1111');
            await page.getByRole('button', { name: 'Зберегти зміни' }).click();

            await expect(page.getByRole('status')).toHaveText('Товар оновлено');
            await expect(row).toContainText(/1\s111/);

            await page.goto('/');
            await expect(productCard(page, productName)).toContainText(/1\s111/);
        });

        await test.step('видалити товар', async () => {
            await page.goto('/admin/products');
            await row.getByRole('button', { name: 'Видалити' }).click();
            await row.getByRole('button', { name: 'Так, видалити' }).click();

            await expect(page.getByRole('status')).toHaveText('Товар видалено');
            await expect(row).toHaveCount(0);

            await page.goto('/');
            await expect(page.getByRole('heading', { name: 'Каталог' })).toBeVisible();
            await expect(productCard(page, productName)).toHaveCount(0);
        });
    });

    test('звичайний користувач не потрапляє на /admin/products', async ({ page, request }) => {
        const user = uniqueNickname('user');
        await registerViaApi(request, user);
        await login(page, user);

        await expect(page.getByRole('link', { name: 'Адмінка' })).toHaveCount(0);

        await page.goto('/admin/products');
        await expect(page).toHaveURL('/');
        await expect(page.getByRole('heading', { name: 'Керування товарами' })).toHaveCount(0);
    });

    test('гість на /admin/products перенаправляється на вхід', async ({ page }) => {
        await page.goto('/admin/products');
        await expect(page).toHaveURL('/login');
    });
});
