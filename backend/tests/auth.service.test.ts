import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { HttpError } from '../src/errors/http-error.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { verifyToken } from '../src/modules/auth/token.js';
import { InMemoryAuthRepository } from './fakes/in-memory-auth.repository.js';

const PASSWORD = 'password123';

async function expectHttpError(promise: Promise<unknown>, status: number, message?: string) {
    const error = await promise.then(
        () => null,
        (err: unknown) => err
    );
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(status);
    if (message) expect((error as HttpError).message).toContain(message);
    return error as HttpError;
}

describe('AuthService.register', () => {
    let repo: InMemoryAuthRepository;
    let service: AuthService;

    beforeEach(() => {
        repo = new InMemoryAuthRepository();
        service = new AuthService(repo);
    });

    it('створює користувача з роллю USER', async () => {
        const user = await service.register('maria', 'maria@test.com', PASSWORD);

        expect(user).toMatchObject({ id: 1, nickname: 'maria', email: 'maria@test.com' });
        expect(user.role).toBe('USER');
        expect(repo.users).toHaveLength(1);
    });

    it('зберігає bcrypt-хеш, а не пароль у відкритому вигляді', async () => {
        await service.register('maria', 'maria@test.com', PASSWORD);

        const stored = repo.users[0].passwordHash;
        expect(stored).not.toBe(PASSWORD);
        expect(stored).not.toContain(PASSWORD);
        expect(stored).toMatch(/^\$2[aby]\$10\$/);
        expect(await bcrypt.compare(PASSWORD, stored)).toBe(true);
    });

    it('обрізає пробіли в нікнеймі та приводить email до нижнього регістру', async () => {
        const user = await service.register('  maria  ', '  Maria@Test.COM ', PASSWORD);

        expect(user.nickname).toBe('maria');
        expect(user.email).toBe('maria@test.com');
    });

    describe('конфлікти', () => {
        beforeEach(async () => {
            await service.register('maria', 'maria@test.com', PASSWORD);
        });

        it('зайнятий email → 409', async () => {
            await expectHttpError(
                service.register('other', 'maria@test.com', PASSWORD),
                409,
                'email'
            );
        });

        it('зайнятий email в іншому регістрі → 409', async () => {
            await expectHttpError(
                service.register('other', 'MARIA@Test.com', PASSWORD),
                409,
                'email'
            );
        });

        it('зайнятий нікнейм → 409', async () => {
            await expectHttpError(
                service.register('maria', 'other@test.com', PASSWORD),
                409,
                'нікнейм'
            );
        });

        it('зайнятий нікнейм в іншому регістрі → 409', async () => {
            await expectHttpError(
                service.register('MaRiA', 'other@test.com', PASSWORD),
                409,
                'нікнейм'
            );
        });

        it('при конфлікті новий користувач не створюється', async () => {
            await service.register('MARIA', 'other@test.com', PASSWORD).catch(() => undefined);

            expect(repo.users).toHaveLength(1);
        });
    });
});

describe('AuthService.login', () => {
    let repo: InMemoryAuthRepository;
    let service: AuthService;

    beforeEach(async () => {
        repo = new InMemoryAuthRepository();
        service = new AuthService(repo);
        await service.register('maria', 'maria@test.com', PASSWORD);
    });

    it('вхід за email повертає JWT з id і роллю користувача', async () => {
        const token = await service.login('maria@test.com', PASSWORD);

        expect(verifyToken(token)).toEqual({ sub: 1, role: 'USER' });
    });

    it('вхід за нікнеймом повертає JWT', async () => {
        const token = await service.login('maria', PASSWORD);

        expect(verifyToken(token).sub).toBe(1);
    });

    it('логін не залежить від регістру та пробілів', async () => {
        const byEmail = await service.login('  MARIA@test.com ', PASSWORD);
        const byNickname = await service.login('Maria', PASSWORD);

        expect(verifyToken(byEmail).sub).toBe(1);
        expect(verifyToken(byNickname).sub).toBe(1);
    });

    it('роль ADMIN потрапляє в токен', async () => {
        repo.users[0].role = 'ADMIN';

        const token = await service.login('maria', PASSWORD);

        expect(verifyToken(token).role).toBe('ADMIN');
    });

    it('неправильний пароль → 401', async () => {
        await expectHttpError(service.login('maria', 'wrong-password'), 401);
    });

    it('неіснуючий користувач → 401', async () => {
        await expectHttpError(service.login('nobody', PASSWORD), 401);
    });

    it('неправильний пароль і неіснуючий користувач дають однакову помилку', async () => {
        const wrongPassword = await expectHttpError(service.login('maria', 'wrong-password'), 401);
        const unknownUser = await expectHttpError(service.login('nobody', PASSWORD), 401);

        expect(wrongPassword.message).toBe(unknownUser.message);
    });
});
