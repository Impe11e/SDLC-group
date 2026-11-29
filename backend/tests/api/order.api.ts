import { beforeEach, describe, expect, it } from 'vitest';
import { pool } from '../../src/db/pool.js';
import { api, bearer, createUser, resetDb } from './helpers.js';

const VALID_ORDER = {
    fullName: 'Іван Жила',
    deliveryAddress: 'Київ, вул. Хрещатик 1',
    paymentMethod: 'CASH_ON_DELIVERY',
};

let token: string;

beforeEach(async () => {
    await resetDb();
    token = await createUser('buyer');
});

const addToCart = (productId: number, quantity: number) =>
    api().post('/api/cart').set(bearer(token)).send({ productId, quantity }).expect(201);

const stockOf = async (productId: number) =>
    (await pool.query('SELECT stock FROM products WHERE id = $1', [productId])).rows[0].stock;

describe('POST /api/orders', () => {
    it('401: без токена', async () => {
        expect((await api().post('/api/orders').send(VALID_ORDER)).status).toBe(401);
    });

    it('400: порожній кошик', async () => {
        const res = await api().post('/api/orders').set(bearer(token)).send(VALID_ORDER);
        expect(res.status).toBe(400);
        expect(res.body.error).toContain('Кошик порожній');
    });

    it.each([
        ['ПІБ з одного слова', { ...VALID_ORDER, fullName: 'Іван' }],
        ['коротка адреса', { ...VALID_ORDER, deliveryAddress: 'Київ' }],
        ['невідомий спосіб оплати', { ...VALID_ORDER, paymentMethod: 'BITCOIN' }],
    ])('400: %s', async (_case, body) => {
        await addToCart(1, 1);
        const res = await api().post('/api/orders').set(bearer(token)).send(body);
        expect(res.status).toBe(400);
    });

    it('201: оформлює замовлення, списує залишок і очищує кошик', async () => {
        await addToCart(1, 2);
        await addToCart(3, 1);

        const res = await api().post('/api/orders').set(bearer(token)).send(VALID_ORDER);

        expect(res.status).toBe(201);
        expect(res.body).toMatchObject({
            fullName: 'Іван Жила',
            paymentMethod: 'CASH_ON_DELIVERY',
            totalAmount: 2 * 1250 + 650,
        });
        expect(res.body.items).toHaveLength(2);

        expect(await stockOf(1)).toBe(23);
        expect(await stockOf(3)).toBe(39);
        const cart = await api().get('/api/cart').set(bearer(token));
        expect(cart.body.items).toEqual([]);
    });

    it('сума рахується на сервері, а не береться з тіла запиту', async () => {
        await addToCart(1, 1);
        const res = await api()
            .post('/api/orders')
            .set(bearer(token))
            .send({ ...VALID_ORDER, totalAmount: 1 });
        expect(res.body.totalAmount).toBe(1250);
    });

    it('409: залишок зменшився після додавання в кошик — нічого не змінюється', async () => {
        await addToCart(6, 5);
        await pool.query('UPDATE products SET stock = 2 WHERE id = 6');

        const res = await api().post('/api/orders').set(bearer(token)).send(VALID_ORDER);

        expect(res.status).toBe(409);
        expect(await stockOf(6)).toBe(2);
        const cart = await api().get('/api/cart').set(bearer(token));
        expect(cart.body.items).toHaveLength(1);
    });
});

describe('Історія замовлень', () => {
    let orderId: number;

    beforeEach(async () => {
        await addToCart(1, 1);
        const res = await api().post('/api/orders').set(bearer(token)).send(VALID_ORDER);
        orderId = res.body.id;
    });

    it('200: GET /api/orders повертає замовлення користувача', async () => {
        const res = await api().get('/api/orders').set(bearer(token));
        expect(res.status).toBe(200);
        expect(res.body.map((o: { id: number }) => o.id)).toEqual([orderId]);
    });

    it('200: GET /api/orders/:id повертає деталі', async () => {
        const res = await api().get(`/api/orders/${orderId}`).set(bearer(token));
        expect(res.status).toBe(200);
        expect(res.body.items[0]).toMatchObject({ productId: 1, quantity: 1 });
    });

    it('404: чуже замовлення недоступне іншому користувачу', async () => {
        const otherToken = await createUser('other');
        const res = await api().get(`/api/orders/${orderId}`).set(bearer(otherToken));
        expect(res.status).toBe(404);
        const list = await api().get('/api/orders').set(bearer(otherToken));
        expect(list.body).toEqual([]);
    });
});
