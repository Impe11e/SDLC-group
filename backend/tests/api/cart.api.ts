import { beforeEach, describe, expect, it } from 'vitest';
import { api, bearer, createUser, resetDb } from './helpers.js';

let token: string;

beforeEach(async () => {
    await resetDb();
    token = await createUser('buyer');
});

const addToCart = (productId: number, quantity: number, t = token) =>
    api().post('/api/cart').set(bearer(t)).send({ productId, quantity });

describe('Доступ до кошика', () => {
    it('401: без токена', async () => {
        expect((await api().get('/api/cart')).status).toBe(401);
    });

    it('200: новий користувач має порожній кошик', async () => {
        const res = await api().get('/api/cart').set(bearer(token));
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ items: [], totalAmount: 0 });
    });

    it('кошики різних користувачів ізольовані', async () => {
        await addToCart(1, 2).expect(201);
        const otherToken = await createUser('other');
        const res = await api().get('/api/cart').set(bearer(otherToken));
        expect(res.body.items).toEqual([]);
    });
});

describe('POST /api/cart', () => {
    it('201: додає товар і рахує суму на сервері', async () => {
        const res = await addToCart(1, 2);
        expect(res.status).toBe(201);
        expect(res.body.items).toEqual([
            {
                productId: 1,
                productName: 'Whey Protein 1 кг',
                price: 1250,
                quantity: 2,
                stock: 25,
            },
        ]);
        expect(res.body.totalAmount).toBe(2500);
    });

    it('повторне додавання збільшує кількість', async () => {
        await addToCart(1, 2).expect(201);
        const res = await addToCart(1, 1);
        expect(res.body.items[0].quantity).toBe(3);
    });

    it('409: кількість більша за залишок на складі', async () => {
        const res = await addToCart(6, 6);
        expect(res.status).toBe(409);
        expect(res.body.error).toContain('Недостатньо товару');
    });

    it('404: неіснуючий товар', async () => {
        expect((await addToCart(999, 1)).status).toBe(404);
    });

    it.each([
        ['кількість 0', { productId: 1, quantity: 0 }],
        ['дробова кількість', { productId: 1, quantity: 1.5 }],
        ['кількість понад 99', { productId: 1, quantity: 100 }],
        ['без productId', { quantity: 1 }],
    ])('400: %s', async (_case, body) => {
        const res = await api().post('/api/cart').set(bearer(token)).send(body);
        expect(res.status).toBe(400);
    });
});

describe('PUT і DELETE /api/cart', () => {
    beforeEach(async () => {
        await addToCart(1, 1).expect(201);
        await addToCart(6, 1).expect(201);
    });

    it('200: змінює кількість', async () => {
        const res = await api().put('/api/cart/1').set(bearer(token)).send({ quantity: 4 });
        expect(res.status).toBe(200);
        expect(res.body.items.find((i: { productId: number }) => i.productId === 1).quantity).toBe(
            4
        );
        expect(res.body.totalAmount).toBe(4 * 1250 + 920);
    });

    it('кількість 0 видаляє позицію', async () => {
        const res = await api().put('/api/cart/1').set(bearer(token)).send({ quantity: 0 });
        expect(res.body.items.map((i: { productId: number }) => i.productId)).toEqual([6]);
    });

    it('409: нова кількість більша за залишок', async () => {
        const res = await api().put('/api/cart/6').set(bearer(token)).send({ quantity: 6 });
        expect(res.status).toBe(409);
    });

    it('404: зміна товару, якого немає в кошику', async () => {
        const res = await api().put('/api/cart/3').set(bearer(token)).send({ quantity: 1 });
        expect(res.status).toBe(404);
    });

    it('200: видаляє одну позицію', async () => {
        const res = await api().delete('/api/cart/1').set(bearer(token));
        expect(res.status).toBe(200);
        expect(res.body.items).toHaveLength(1);
    });

    it('200: очищує весь кошик', async () => {
        const res = await api().delete('/api/cart').set(bearer(token));
        expect(res.body).toEqual({ items: [], totalAmount: 0 });
    });
});
