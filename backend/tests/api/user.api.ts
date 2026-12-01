import { beforeEach, describe, expect, it } from 'vitest';
import { api, bearer, createUser, PASSWORD, resetDb } from './helpers.js';

let token: string;

beforeEach(async () => {
    await resetDb();
    token = await createUser('maria');
});

const updateNickname = (nickname: unknown, t = token) =>
    api().patch('/api/users/me').set(bearer(t)).send({ nickname });

describe('GET /api/users/me', () => {
    it('200: повертає профіль поточного користувача без хеша пароля', async () => {
        const res = await api().get('/api/users/me').set(bearer(token));
        expect(res.status).toBe(200);
        expect(res.body).toEqual({
            id: expect.any(Number),
            nickname: 'maria',
            email: 'maria@test.com',
        });
        expect(res.body).not.toHaveProperty('passwordHash');
        expect(res.body).not.toHaveProperty('password_hash');
    });

    it('користувач бачить лише власний профіль', async () => {
        const otherToken = await createUser('ivan');
        const res = await api().get('/api/users/me').set(bearer(otherToken));
        expect(res.body.nickname).toBe('ivan');
    });
});

describe('PATCH /api/users/me', () => {
    it('200: змінює нікнейм і повертає оновлений профіль', async () => {
        const res = await updateNickname('  maria_new  ');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({
            id: expect.any(Number),
            nickname: 'maria_new',
            email: 'maria@test.com',
        });
    });

    it('FR-9: новий нікнейм видно після повторного входу, старий більше не працює', async () => {
        await updateNickname('maria_new').expect(200);

        const login = await api()
            .post('/api/auth/login')
            .send({ login: 'maria_new', password: PASSWORD });
        expect(login.status).toBe(200);

        const profile = await api().get('/api/users/me').set(bearer(login.body.token));
        expect(profile.body.nickname).toBe('maria_new');

        const oldLogin = await api()
            .post('/api/auth/login')
            .send({ login: 'maria', password: PASSWORD });
        expect(oldLogin.status).toBe(401);
    });

    it('409: нікнейм зайнятий іншим користувачем (без урахування регістру)', async () => {
        await createUser('ivan');

        const res = await updateNickname('IVAN');
        expect(res.status).toBe(409);
        expect(res.body.error).toBe('Цей нікнейм уже зайнятий');

        const profile = await api().get('/api/users/me').set(bearer(token));
        expect(profile.body.nickname).toBe('maria');
    });

    it('200: можна змінити регістр власного нікнейму', async () => {
        const res = await updateNickname('Maria');
        expect(res.status).toBe(200);
        expect(res.body.nickname).toBe('Maria');
    });

    it.each([
        [undefined, 'Вкажіть нікнейм'],
        ['ab', 'щонайменше 3 символи'],
        ['x'.repeat(31), 'занадто довгий'],
    ])('400: некоректний нікнейм %#', async (nickname, message) => {
        const res = await updateNickname(nickname);
        expect(res.status).toBe(400);
        expect(res.body.error).toContain(message);
    });

    it('401: без токена', async () => {
        const res = await api().patch('/api/users/me').send({ nickname: 'hacker' });
        expect(res.status).toBe(401);
    });
});
