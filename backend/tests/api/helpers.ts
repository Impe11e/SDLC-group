import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import app from '../../src/app.js';
import { pool } from '../../src/db/pool.js';

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../db');

export const PASSWORD = 'password123';

export const api = () => request(app);

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function resetDb(): Promise<void> {
    await pool.query(
        `TRUNCATE reviews, password_reset_tokens, order_items, orders, cart_items, users, products
         RESTART IDENTITY CASCADE`
    );
    for (const file of ['02_seed.sql', '03_product_details.sql']) {
        await pool.query(await readFile(path.join(dbDir, file), 'utf8'));
    }
}

export async function createUser(nickname: string, { admin = false } = {}): Promise<string> {
    await api()
        .post('/api/auth/register')
        .send({ nickname, email: `${nickname}@test.com`, password: PASSWORD })
        .expect(201);
    if (admin) {
        await pool.query("UPDATE users SET role = 'ADMIN' WHERE nickname = $1", [nickname]);
    }
    const res = await api()
        .post('/api/auth/login')
        .send({ login: nickname, password: PASSWORD })
        .expect(200);
    return res.body.token as string;
}
