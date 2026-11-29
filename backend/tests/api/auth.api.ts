import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pool } from '../../src/db/pool.js';
import { PASSWORD, api, createUser, resetDb } from './helpers.js';

beforeEach(resetDb);

describe('POST /api/auth/register', () => {
    it('201: реєструє користувача, email зберігається в нижньому регістрі, пароль не повертається', async () => {
        const res = await api()
            .post('/api/auth/register')
            .send({ nickname: 'ivan', email: 'Ivan@Test.com', password: PASSWORD });

        expect(res.status).toBe(201);
        expect(res.body).toEqual({ id: 1, nickname: 'ivan', email: 'ivan@test.com' });
    });

    it('пароль у БД зберігається лише як bcrypt-хеш', async () => {
        await createUser('ivan');
        const { rows } = await pool.query('SELECT password_hash FROM users WHERE nickname = $1', [
            'ivan',
        ]);
        expect(rows[0].password_hash).toMatch(/^\$2[aby]\$10\$/);
        expect(rows[0].password_hash).not.toContain(PASSWORD);
    });

    it('409: email уже зайнятий', async () => {
        await createUser('ivan');
        const res = await api()
            .post('/api/auth/register')
            .send({ nickname: 'other', email: 'ivan@test.com', password: PASSWORD });
        expect(res.status).toBe(409);
    });

    it('409: нікнейм зайнятий (без урахування регістру)', async () => {
        await createUser('ivan');
        const res = await api()
            .post('/api/auth/register')
            .send({ nickname: 'IVAN', email: 'new@test.com', password: PASSWORD });
        expect(res.status).toBe(409);
    });

    it.each([
        ['короткий пароль', { nickname: 'ivan', email: 'ivan@test.com', password: 'short' }],
        ['email без @', { nickname: 'ivan', email: 'ivan.test.com', password: PASSWORD }],
        ['короткий нікнейм', { nickname: 'iv', email: 'ivan@test.com', password: PASSWORD }],
    ])('400: %s', async (_case, body) => {
        const res = await api().post('/api/auth/register').send(body);
        expect(res.status).toBe(400);
        expect(res.body.error).toEqual(expect.any(String));
    });
});

describe('POST /api/auth/login', () => {
    beforeEach(async () => {
        await createUser('ivan');
    });

    it.each([
        ['за нікнеймом', 'ivan'],
        ['за email', 'ivan@test.com'],
        ['за нікнеймом в іншому регістрі', 'IVAN'],
    ])('200: вхід %s повертає JWT', async (_case, login) => {
        const res = await api().post('/api/auth/login').send({ login, password: PASSWORD });
        expect(res.status).toBe(200);
        expect(res.body.token.split('.')).toHaveLength(3);
    });

    it('401: неправильний пароль', async () => {
        const res = await api()
            .post('/api/auth/login')
            .send({ login: 'ivan', password: 'wrong-password' });
        expect(res.status).toBe(401);
        expect(res.body.error).toBe('Невірний логін або пароль');
    });

    it('401: неіснуючий користувач (та сама відповідь, що й для пароля)', async () => {
        const res = await api()
            .post('/api/auth/login')
            .send({ login: 'nobody', password: PASSWORD });
        expect(res.status).toBe(401);
        expect(res.body.error).toBe('Невірний логін або пароль');
    });

    it('400: не вказано пароль', async () => {
        const res = await api().post('/api/auth/login').send({ login: 'ivan' });
        expect(res.status).toBe(400);
    });
});

describe('Відновлення пароля', () => {
    beforeEach(async () => {
        await createUser('ivan');
    });

    async function requestResetToken(email: string): Promise<string | null> {
        const spy = vi.spyOn(console, 'info').mockImplementation(() => {});
        try {
            await api().post('/api/auth/forgot-password').send({ email }).expect(200);
            const line = spy.mock.calls
                .map((args) => String(args[0]))
                .find((l) => l.includes('token='));
            return line?.match(/token=([a-f0-9]+)/)?.[1] ?? null;
        } finally {
            spy.mockRestore();
        }
    }

    it('для неіснуючого email відповідь та сама, але лист не створюється', async () => {
        const res = await api()
            .post('/api/auth/forgot-password')
            .send({ email: 'nobody@test.com' });
        expect(res.status).toBe(200);
        const { rows } = await pool.query(
            'SELECT COUNT(*)::int AS count FROM password_reset_tokens'
        );
        expect(rows[0].count).toBe(0);
    });

    it('у БД зберігається лише хеш токена, а не сам токен', async () => {
        const token = await requestResetToken('ivan@test.com');
        const { rows } = await pool.query('SELECT token_hash FROM password_reset_tokens');
        expect(rows).toHaveLength(1);
        expect(rows[0].token_hash).not.toBe(token);
    });

    it('повний сценарій: новий пароль працює, старий — ні, посилання одноразове', async () => {
        const token = await requestResetToken('ivan@test.com');
        expect(token).not.toBeNull();

        await api()
            .post('/api/auth/reset-password')
            .send({ token, password: 'new-password-1' })
            .expect(200);

        await api()
            .post('/api/auth/login')
            .send({ login: 'ivan', password: 'new-password-1' })
            .expect(200);
        await api().post('/api/auth/login').send({ login: 'ivan', password: PASSWORD }).expect(401);

        const reuse = await api()
            .post('/api/auth/reset-password')
            .send({ token, password: 'another-password' });
        expect(reuse.status).toBe(400);
    });

    it('400: прострочене посилання (старше 30 хвилин)', async () => {
        const token = await requestResetToken('ivan@test.com');
        await pool.query(
            "UPDATE password_reset_tokens SET expires_at = NOW() - INTERVAL '1 minute'"
        );
        const res = await api()
            .post('/api/auth/reset-password')
            .send({ token, password: 'new-password-1' });
        expect(res.status).toBe(400);
    });

    it('400: вигаданий токен', async () => {
        const res = await api()
            .post('/api/auth/reset-password')
            .send({ token: 'abc123', password: 'new-password-1' });
        expect(res.status).toBe(400);
    });
});
