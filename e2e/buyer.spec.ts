import { expect, test } from '@playwright/test';
import { cartItem, PASSWORD, productCard, stockOnProductPage, uniqueNickname } from './helpers';

const WHEY = 'Whey Protein 1 кг';
const CREATINE = 'Creatine Monohydrate 300 г';
const CREATINE_ID = 3;

test('Покупець: реєстрація → вхід → кошик → замовлення (FR-1, FR-4, FR-5)', async ({ page }) => {
    const nickname = uniqueNickname('buyer');
    const stockBefore = await stockOnProductPage(page, CREATINE_ID);

    await test.step('гість намагається додати товар у кошик → редирект на вхід', async () => {
        await page.goto('/');
        await productCard(page, WHEY).getByRole('button', { name: 'В кошик' }).click();
        await expect(page).toHaveURL('/login');
    });

    await test.step('реєстрація', async () => {
        await page.getByRole('link', { name: 'Реєстрація' }).click();
        await expect(page).toHaveURL('/register');
        await page.getByLabel('Нікнейм').fill(nickname);
        await page.getByLabel('Email').fill(`${nickname}@test.com`);
        await page.getByLabel('Пароль').fill(PASSWORD);
        await page.getByRole('button', { name: 'Зареєструватися' }).click();
        await expect(page).toHaveURL('/login');
    });

    await test.step('вхід за нікнеймом', async () => {
        await page.getByLabel('Нікнейм або email').fill(nickname);
        await page.getByLabel('Пароль').fill(PASSWORD);
        await page.getByRole('button', { name: 'Увійти' }).click();
        await expect(page).toHaveURL('/');
        await expect(page.getByText('Ваш кошик порожній')).toBeVisible();
    });

    await test.step('додати 2 товари в кошик', async () => {
        await productCard(page, WHEY).getByRole('button', { name: 'В кошик' }).click();
        await expect(cartItem(page, WHEY)).toBeVisible();
        await productCard(page, CREATINE).getByRole('button', { name: 'В кошик' }).click();
        await expect(cartItem(page, CREATINE)).toBeVisible();
        await expect(productCard(page, CREATINE)).toContainText('В кошику: 1');
    });

    await test.step('змінити кількість', async () => {
        await cartItem(page, CREATINE).getByRole('button', { name: 'Збільшити кількість' }).click();
        await expect(cartItem(page, CREATINE)).toContainText('2');
        await expect(productCard(page, CREATINE)).toContainText('В кошику: 2');
    });

    await test.step('видалити один товар', async () => {
        await cartItem(page, WHEY).getByRole('button', { name: 'Видалити' }).click();
        await expect(cartItem(page, WHEY)).toHaveCount(0);
        await expect(cartItem(page, CREATINE)).toBeVisible();
        // 2 × 650 грн
        await expect(page.getByRole('heading', { name: /Загальна сума/ })).toContainText(/1\s300/);
    });

    await test.step('оформити замовлення → сторінка підтвердження', async () => {
        await page.getByLabel('ПІБ отримувача').fill('Іваненко Марія Петрівна');
        await page.getByLabel('Адреса доставки').fill('Київ, вул. Хрещатик, 1');
        await page.getByLabel('Спосіб оплати').selectOption('CARD_ON_DELIVERY');
        await page.getByRole('button', { name: 'Підтвердити замовлення' }).click();

        await expect(page).toHaveURL('/order-success');
        await expect(page.getByRole('heading', { name: 'Дякуємо за замовлення!' })).toBeVisible();
        await expect(page.getByText(/Замовлення №\d+ на суму 1\s300/)).toBeVisible();
    });

    await test.step('кошик порожній, залишок товару зменшився', async () => {
        await page.getByRole('link', { name: 'Повернутися до каталогу' }).click();
        await expect(page.getByText('Ваш кошик порожній')).toBeVisible();

        expect(await stockOnProductPage(page, CREATINE_ID)).toBe(stockBefore - 2);
    });
});
