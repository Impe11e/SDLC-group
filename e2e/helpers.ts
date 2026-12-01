import { expect, type APIRequestContext, type Page } from '@playwright/test';
import pg from 'pg';

export const PASSWORD = 'password123';

// унікальний нікнейм, щоб сценарії не залежали один від одного
export const uniqueNickname = (prefix: string) =>
    `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;

export async function registerViaApi(request: APIRequestContext, nickname: string) {
    const res = await request.post('/api/auth/register', {
        data: { nickname, email: `${nickname}@test.com`, password: PASSWORD },
    });
    expect(res.status()).toBe(201);
}

export async function makeAdmin(nickname: string) {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
        await client.query("UPDATE users SET role = 'ADMIN' WHERE nickname = $1", [nickname]);
    } finally {
        await client.end();
    }
}

export async function login(page: Page, loginValue: string, password = PASSWORD) {
    await page.goto('/login');
    await page.getByLabel('Нікнейм або email').fill(loginValue);
    await page.getByLabel('Пароль').fill(password);
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: 'Вийти' })).toBeVisible();
}

export const productCard = (page: Page, name: string) =>
    page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });

// позиція кошика (на відміну від картки каталогу має кнопку «Видалити»)
export const cartItem = (page: Page, name: string) =>
    page
        .getByRole('listitem')
        .filter({ hasText: name })
        .filter({ has: page.getByRole('button', { name: 'Видалити' }) });

export async function stockOnProductPage(page: Page, productId: number): Promise<number> {
    await page.goto(`/products/${productId}`);
    const text = await page.getByText(/^В наявності: \d+$/).textContent();
    return Number(text?.match(/\d+/)?.[0]);
}
