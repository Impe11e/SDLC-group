import { beforeEach, describe, expect, it } from 'vitest';
import { api, bearer, createUser, resetDb } from './helpers.js';

let token: string;

beforeEach(async () => {
    await resetDb();
    token = await createUser('reviewer');
});

const postReview = (productId: number | string, body: object, t = token) =>
    api().post(`/api/products/${productId}/reviews`).set(bearer(t)).send(body);

describe('GET /api/products/:id/reviews', () => {
    it('200: доступно без входу, товар без відгуків → порожній масив', async () => {
        const res = await api().get('/api/products/1/reviews');
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });

    it('200: повертає відгуки товару з нікнеймом автора, без чужих товарів', async () => {
        await postReview(1, { rating: 5, text: 'Чудовий смак' }).expect(201);
        await postReview(2, { rating: 3, text: 'Інший товар' }).expect(201);

        const res = await api().get('/api/products/1/reviews');
        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(1);
        expect(res.body[0]).toMatchObject({
            productId: 1,
            nickname: 'reviewer',
            rating: 5,
            text: 'Чудовий смак',
        });
    });

    it('404: неіснуючий товар', async () => {
        const res = await api().get('/api/products/99999/reviews');
        expect(res.status).toBe(404);
        expect(res.body.error).toBe('Товар не знайдено');
    });

    it('400: некоректний ідентифікатор товару', async () => {
        const res = await api().get('/api/products/abc/reviews');
        expect(res.status).toBe(400);
    });
});

describe('POST /api/products/:id/reviews', () => {
    it('201: створює відгук, повертає JSON з полями відгуку', async () => {
        const res = await postReview(1, { rating: 4, text: '  Добре розчиняється  ' });
        expect(res.status).toBe(201);
        expect(res.body).toMatchObject({
            id: expect.any(Number),
            productId: 1,
            nickname: 'reviewer',
            rating: 4,
            text: 'Добре розчиняється',
        });
        expect(Date.parse(res.body.createdAt)).not.toBeNaN();
    });

    it('401: без токена', async () => {
        const res = await api()
            .post('/api/products/1/reviews')
            .send({ rating: 5, text: 'Без входу' });
        expect(res.status).toBe(401);
    });

    it.each([0, 6, -1, 4.5, '5', null])('400: оцінка %s поза межами 1–5', async (rating) => {
        const res = await postReview(1, { rating, text: 'Текст відгуку' });
        expect(res.status).toBe(400);
        expect(res.body.error).toBe('Оцінка має бути цілим числом від 1 до 5');
    });

    it('400: занадто короткий текст', async () => {
        const res = await postReview(1, { rating: 5, text: '  ok ' });
        expect(res.status).toBe(400);
        expect(res.body.error).toContain('щонайменше 3 символи');
    });

    it('409: повторний відгук того самого користувача на той самий товар', async () => {
        await postReview(1, { rating: 5, text: 'Перший відгук' }).expect(201);

        const res = await postReview(1, { rating: 1, text: 'Другий відгук' });
        expect(res.status).toBe(409);
        expect(res.body.error).toBe('Ви вже залишили відгук на цей товар');

        const list = await api().get('/api/products/1/reviews');
        expect(list.body).toHaveLength(1);
        expect(list.body[0].text).toBe('Перший відгук');
    });

    it('201: інший користувач може залишити відгук на той самий товар', async () => {
        await postReview(1, { rating: 5, text: 'Перший відгук' }).expect(201);
        const otherToken = await createUser('other');

        const res = await postReview(1, { rating: 4, text: 'Мій відгук' }, otherToken);
        expect(res.status).toBe(201);
    });

    it('404: неіснуючий товар', async () => {
        const res = await postReview(99999, { rating: 5, text: 'Такого товару немає' });
        expect(res.status).toBe(404);
        expect(res.body.error).toBe('Товар не знайдено');
    });
});
