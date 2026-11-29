import { beforeEach, describe, expect, it } from 'vitest';
import { pool } from '../../src/db/pool.js';
import { api, bearer, createUser, resetDb } from './helpers.js';

const NEW_PRODUCT = {
    name: 'Casein 1 кг',
    description: 'Казеїн на ніч',
    category: 'Протеїн',
    price: 1400,
    stock: 12,
    manufacturer: 'SportLab Nutrition',
    composition: 'Міцелярний казеїн',
    imageUrl: '',
};

beforeEach(resetDb);

describe('Каталог (GET /api/products)', () => {
    it('200: доступний без входу, повертає 8 товарів з усіма полями', async () => {
        const res = await api().get('/api/products');
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/application\/json/);
        expect(res.body).toHaveLength(8);
        expect(res.body[0]).toEqual({
            id: 1,
            name: 'Whey Protein 1 кг',
            description: expect.any(String),
            category: 'Протеїн',
            price: 1250,
            stock: 25,
            manufacturer: expect.any(String),
            composition: expect.any(String),
            imageUrl: '/images/products/protein.jpeg',
        });
    });

    it('пошук за назвою без урахування регістру (?search=WHEY)', async () => {
        const res = await api().get('/api/products').query({ search: 'WHEY' });
        expect(res.body.map((p: { name: string }) => p.name)).toEqual([
            'Whey Protein 1 кг',
            'Whey Isolate 900 г',
        ]);
    });

    it('фільтр за категорією (?category=Креатин)', async () => {
        const res = await api().get('/api/products').query({ category: 'Креатин' });
        expect(res.body).toHaveLength(1);
        expect(res.body[0].category).toBe('Креатин');
    });

    it('пошук і фільтр разом, без збігів → порожній список', async () => {
        const res = await api().get('/api/products').query({ search: 'whey', category: 'Креатин' });
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });

    it('символи % і _ у пошуку не працюють як шаблони SQL', async () => {
        const res = await api().get('/api/products').query({ search: '%' });
        expect(res.body).toEqual([]);
    });
});

describe('Картка товару (GET /api/products/:id)', () => {
    it('200: повертає товар із виробником і складом', async () => {
        const res = await api().get('/api/products/3');
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ id: 3, name: 'Creatine Monohydrate 300 г' });
        expect(res.body.manufacturer).not.toBe('');
    });

    it('404: неіснуючий товар', async () => {
        const res = await api().get('/api/products/999');
        expect(res.status).toBe(404);
        expect(res.body.error).toBe('Товар не знайдено');
    });

    it('400: некоректний id', async () => {
        expect((await api().get('/api/products/abc')).status).toBe(400);
    });
});

describe('Керування товарами (CRUD, лише ADMIN)', () => {
    let adminToken: string;
    let userToken: string;

    beforeEach(async () => {
        adminToken = await createUser('admin', { admin: true });
        userToken = await createUser('buyer');
    });

    it('401: створення без токена', async () => {
        expect((await api().post('/api/products').send(NEW_PRODUCT)).status).toBe(401);
    });

    it('403: створення звичайним користувачем', async () => {
        const res = await api().post('/api/products').set(bearer(userToken)).send(NEW_PRODUCT);
        expect(res.status).toBe(403);
    });

    it('201: адмін створює товар, і він з’являється в каталозі', async () => {
        const res = await api().post('/api/products').set(bearer(adminToken)).send(NEW_PRODUCT);
        expect(res.status).toBe(201);
        expect(res.body).toMatchObject({ id: 9, ...NEW_PRODUCT });

        const catalog = await api().get('/api/products');
        expect(catalog.body).toHaveLength(9);
    });

    it('400: некоректні дані товару', async () => {
        const res = await api()
            .post('/api/products')
            .set(bearer(adminToken))
            .send({ ...NEW_PRODUCT, price: -5 });
        expect(res.status).toBe(400);
    });

    it('200: адмін змінює товар', async () => {
        const res = await api()
            .put('/api/products/1')
            .set(bearer(adminToken))
            .send({ ...NEW_PRODUCT, price: 999 });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ id: 1, name: 'Casein 1 кг', price: 999 });
    });

    it('404: зміна неіснуючого товару', async () => {
        const res = await api().put('/api/products/999').set(bearer(adminToken)).send(NEW_PRODUCT);
        expect(res.status).toBe(404);
    });

    it('403: звичайний користувач не може видаляти', async () => {
        const res = await api().delete('/api/products/1').set(bearer(userToken));
        expect(res.status).toBe(403);
    });

    it('200: адмін видаляє товар, після чого він недоступний', async () => {
        await api().delete('/api/products/8').set(bearer(adminToken)).expect(200);
        expect((await api().get('/api/products/8')).status).toBe(404);
    });

    it('409: не можна видалити товар, який уже є в замовленні', async () => {
        await api()
            .post('/api/cart')
            .set(bearer(userToken))
            .send({ productId: 1, quantity: 1 })
            .expect(201);
        await api()
            .post('/api/orders')
            .set(bearer(userToken))
            .send({
                fullName: 'Іван Жила',
                deliveryAddress: 'Київ, вул. Хрещатик 1',
                paymentMethod: 'CASH_ON_DELIVERY',
            })
            .expect(201);

        const res = await api().delete('/api/products/1').set(bearer(adminToken));
        expect(res.status).toBe(409);
        const { rows } = await pool.query('SELECT id FROM products WHERE id = 1');
        expect(rows).toHaveLength(1);
    });
});
