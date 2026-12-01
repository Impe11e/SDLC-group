import { expect, test } from '@playwright/test';
import { login, PASSWORD, registerViaApi, uniqueNickname } from './helpers';

test('Профіль: зміна нікнейму зберігається після повторного входу (FR-9)', async ({
    page,
    request,
}) => {
    const oldNickname = uniqueNickname('old');
    const newNickname = uniqueNickname('new');
    await registerViaApi(request, oldNickname);
    await login(page, oldNickname);

    await test.step('змінити нікнейм у профілі', async () => {
        await page.getByRole('link', { name: 'Профіль' }).click();
        await expect(page).toHaveURL('/profile');
        await expect(page.getByText(`Email: ${oldNickname}@test.com`)).toBeVisible();
        await expect(page.getByLabel('Нікнейм')).toHaveValue(oldNickname);

        await page.getByLabel('Нікнейм').fill(newNickname);
        await page.getByRole('button', { name: 'Зберегти' }).click();
        await expect(page.getByRole('status')).toHaveText('Збережено');
    });

    await test.step('вийти', async () => {
        await page.getByRole('link', { name: '← До каталогу' }).click();
        await page.getByRole('button', { name: 'Вийти' }).click();
        await expect(page).toHaveURL('/login');
    });

    await test.step('старий нікнейм більше не підходить для входу', async () => {
        await page.getByLabel('Нікнейм або email').fill(oldNickname);
        await page.getByLabel('Пароль').fill(PASSWORD);
        await page.getByRole('button', { name: 'Увійти' }).click();
        await expect(page.getByRole('alert')).toHaveText('Невірний логін або пароль');
    });

    await test.step('увійти з новим нікнеймом → новий нікнейм відображається', async () => {
        await login(page, newNickname);
        await page.getByRole('link', { name: 'Профіль' }).click();
        await expect(page.getByLabel('Нікнейм')).toHaveValue(newNickname);
    });
});
