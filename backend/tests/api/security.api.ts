import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it } from 'vitest';
import { api, bearer, createUser, resetDb } from './helpers.js';

beforeEach(resetDb);

const PROTECTED = [
    ['GET', '/api/cart'],
    ['GET', '/api/orders'],
    ['GET', '/api/users/me'],
    ['POST', '/api/products/1/reviews'],
] as const;

const call = (method: string, url: string) =>
    method === 'GET' ? api().get(url) : api().post(url).send({});

describe('401 без токена', () => {
    it.each(PROTECTED)('%s %s', async (method, url) => {
        const res = await call(method, url);
        expect(res.status).toBe(401);
        expect(res.body.error).toBe('Потрібна авторизація');
    });
});

describe('401 з недійсним токеном', () => {
    it('токен, підписаний чужим секретом (підробка ролі ADMIN)', async () => {
        const forged = jwt.sign({ sub: 1, role: 'ADMIN' }, 'not-our-secret');
        const res = await api()
            .post('/api/products')
            .set(bearer(forged))
            .send({ name: 'x', category: 'y', price: 1, stock: 1 });
        expect(res.status).toBe(401);
    });

    it('прострочений токен', async () => {
        const expired = jwt.sign(
            { sub: 1, role: 'USER', exp: Math.floor(Date.now() / 1000) - 60 },
            process.env.JWT_SECRET as string
        );
        const res = await api().get('/api/cart').set(bearer(expired));
        expect(res.status).toBe(401);
    });

    it('довільний рядок замість токена', async () => {
        const res = await api().get('/api/cart').set(bearer('abc.def.ghi'));
        expect(res.status).toBe(401);
    });
});

describe('403 для звичайного користувача на адмін-ендпоінтах', () => {
    it.each([
        ['POST', '/api/products'],
        ['PUT', '/api/products/1'],
        ['DELETE', '/api/products/1'],
    ])('%s %s', async (method, url) => {
        const token = await createUser('buyer');
        const body = { name: 'x', category: 'y', price: 1, stock: 1 };
        const req =
            method === 'POST'
                ? api().post(url).send(body)
                : method === 'PUT'
                  ? api().put(url).send(body)
                  : api().delete(url);
        const res = await req.set(bearer(token));
        expect(res.status).toBe(403);
        expect(res.body.error).toBe('Недостатньо прав доступу');
    });
});

describe('Захист даних', () => {
    it('профіль не повертає хеш пароля', async () => {
        const token = await createUser('ivan');
        const res = await api().get('/api/users/me').set(bearer(token));
        expect(res.status).toBe(200);
        expect(Object.keys(res.body).sort()).toEqual(['email', 'id', 'nickname']);
    });

    it('SQL-ін’єкція в пошуку не спрацьовує', async () => {
        const res = await api().get('/api/products').query({ search: "' OR '1'='1" });
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });
});
