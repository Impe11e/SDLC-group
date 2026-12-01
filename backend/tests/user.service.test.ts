import { beforeEach, describe, expect, it } from 'vitest';
import { HttpError } from '../src/errors/http-error.js';
import { UserService } from '../src/modules/user/user.service.js';
import type { User } from '../src/types/auth.js';
import { InMemoryUserRepository } from './fakes/in-memory-user.repository.js';

const maria: User = {
    id: 1,
    nickname: 'maria',
    email: 'maria@test.com',
    passwordHash: '$2b$10$hash-of-maria-password',
    role: 'USER',
};

const ivan: User = {
    id: 2,
    nickname: 'ivan',
    email: 'ivan@test.com',
    passwordHash: '$2b$10$hash-of-ivan-password',
    role: 'ADMIN',
};

async function expectHttpError(promise: Promise<unknown>, status: number, message?: string) {
    const error = await promise.then(
        () => null,
        (err: unknown) => err
    );
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(status);
    if (message) expect((error as HttpError).message).toContain(message);
}

describe('UserService', () => {
    let repo: InMemoryUserRepository;
    let service: UserService;

    beforeEach(() => {
        repo = new InMemoryUserRepository([maria, ivan]);
        service = new UserService(repo);
    });

    describe('getProfile', () => {
        it('повертає id, нікнейм і email користувача', async () => {
            const profile = await service.getProfile(1);

            expect(profile).toEqual({ id: 1, nickname: 'maria', email: 'maria@test.com' });
        });

        it('профіль не містить хеша пароля і ролі', async () => {
            const profile = await service.getProfile(1);

            expect(profile).not.toHaveProperty('passwordHash');
            expect(JSON.stringify(profile)).not.toContain('$2b$');
        });

        it('неіснуючий користувач → 404', async () => {
            await expectHttpError(service.getProfile(999), 404, 'Користувача не знайдено');
        });
    });

    describe('updateName', () => {
        it('змінює нікнейм і повертає оновлений профіль', async () => {
            const profile = await service.updateName(1, 'maria_new');

            expect(profile).toEqual({ id: 1, nickname: 'maria_new', email: 'maria@test.com' });
            expect((await service.getProfile(1)).nickname).toBe('maria_new');
        });

        it('обрізає пробіли навколо нового нікнейму', async () => {
            const profile = await service.updateName(1, '  maria_new  ');

            expect(profile.nickname).toBe('maria_new');
        });

        it('можна змінити регістр власного нікнейму', async () => {
            const profile = await service.updateName(1, 'Maria');

            expect(profile.nickname).toBe('Maria');
        });

        it('зайнятий нікнейм → 409', async () => {
            await expectHttpError(service.updateName(1, 'ivan'), 409, 'нікнейм');
        });

        it('зайнятий нікнейм в іншому регістрі → 409, нікнейм не змінюється', async () => {
            await expectHttpError(service.updateName(1, '  IVAN '), 409);

            expect((await service.getProfile(1)).nickname).toBe('maria');
        });

        it('неіснуючий користувач → 404', async () => {
            await expectHttpError(service.updateName(999, 'ghost'), 404, 'Користувача не знайдено');
        });
    });
});
