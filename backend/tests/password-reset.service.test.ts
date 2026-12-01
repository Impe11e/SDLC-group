import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../src/errors/http-error.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { PasswordResetService } from '../src/modules/auth/password-reset.service.js';
import { FakeEmailSender } from './fakes/fake-email-sender.js';
import { InMemoryAuthRepository } from './fakes/in-memory-auth.repository.js';
import { InMemoryPasswordResetRepository } from './fakes/in-memory-password-reset.repository.js';

const APP_URL = 'http://localhost:5173';
const OLD_PASSWORD = 'old-password-1';
const NEW_PASSWORD = 'new-password-2';
const TTL_MS = 30 * 60 * 1000;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

async function expectHttpError(promise: Promise<unknown>, status: number, message?: string) {
    const error = await promise.then(
        () => null,
        (err: unknown) => err
    );
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(status);
    if (message) expect((error as HttpError).message).toContain(message);
}

describe('PasswordResetService', () => {
    let users: InMemoryAuthRepository;
    let resets: InMemoryPasswordResetRepository;
    let email: FakeEmailSender;
    let auth: AuthService;
    let service: PasswordResetService;

    // токен, який користувач отримав би в листі
    const tokenFromEmail = () => new URL(email.sent[0].link).searchParams.get('token') ?? '';

    beforeEach(async () => {
        users = new InMemoryAuthRepository();
        resets = new InMemoryPasswordResetRepository(users);
        email = new FakeEmailSender();
        auth = new AuthService(users);
        service = new PasswordResetService(users, resets, email, APP_URL);
        await auth.register('maria', 'maria@test.com', OLD_PASSWORD);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('requestReset', () => {
        it('для неіснуючого email лист не надсилається і помилки немає', async () => {
            await expect(service.requestReset('nobody@test.com')).resolves.toBeUndefined();

            expect(email.sent).toHaveLength(0);
            expect(resets.tokens).toHaveLength(0);
        });

        it('надсилає один лист на email користувача', async () => {
            await service.requestReset('maria@test.com');

            expect(email.sent).toHaveLength(1);
            expect(email.sent[0].to).toBe('maria@test.com');
        });

        it('знаходить користувача за email у будь-якому регістрі та з пробілами', async () => {
            await service.requestReset('  MARIA@Test.com ');

            expect(email.sent).toHaveLength(1);
        });

        it('посилання веде на APP_URL/reset-password з токеном', async () => {
            await service.requestReset('maria@test.com');

            const link = email.sent[0].link;
            expect(link.startsWith(`${APP_URL}/reset-password?token=`)).toBe(true);
            expect(tokenFromEmail()).toMatch(/^[0-9a-f]{64}$/);
        });

        it('у сховище потрапляє лише SHA-256 хеш токена', async () => {
            await service.requestReset('maria@test.com');

            const token = tokenFromEmail();
            expect(resets.tokens).toHaveLength(1);
            expect(resets.tokens[0].tokenHash).toBe(sha256(token));
            expect(JSON.stringify(resets.tokens)).not.toContain(token);
        });

        it('токен діє 30 хвилин', async () => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));

            await service.requestReset('maria@test.com');

            expect(resets.tokens[0].expiresAt).toEqual(new Date('2026-12-01T10:30:00Z'));
        });

        it('кожен запит генерує новий токен', async () => {
            await service.requestReset('maria@test.com');
            await service.requestReset('maria@test.com');

            expect(email.sent[0].link).not.toBe(email.sent[1].link);
        });
    });

    describe('resetPassword', () => {
        beforeEach(async () => {
            await service.requestReset('maria@test.com');
        });

        it('новий пароль працює, старий - ні', async () => {
            await service.resetPassword(tokenFromEmail(), NEW_PASSWORD);

            await expect(auth.login('maria', NEW_PASSWORD)).resolves.toEqual(expect.any(String));
            await expectHttpError(auth.login('maria', OLD_PASSWORD), 401);
        });

        it('новий пароль зберігається як bcrypt-хеш', async () => {
            await service.resetPassword(tokenFromEmail(), NEW_PASSWORD);

            expect(users.users[0].passwordHash).toMatch(/^\$2[aby]\$10\$/);
            expect(users.users[0].passwordHash).not.toContain(NEW_PASSWORD);
        });

        it('повторне використання токена → 400', async () => {
            const token = tokenFromEmail();
            await service.resetPassword(token, NEW_PASSWORD);

            await expectHttpError(service.resetPassword(token, 'another-password'), 400);
            await expect(auth.login('maria', NEW_PASSWORD)).resolves.toEqual(expect.any(String));
        });

        it('невідомий токен → 400', async () => {
            await expectHttpError(service.resetPassword('0'.repeat(64), NEW_PASSWORD), 400);
        });
    });

    describe('термін дії токена', () => {
        const START = new Date('2026-12-01T10:00:00Z').getTime();

        beforeEach(async () => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(START);
            email.sent.length = 0;
            await service.requestReset('maria@test.com');
        });

        it('за 29 хвилин токен ще дійсний', async () => {
            vi.setSystemTime(START + 29 * 60 * 1000);

            await expect(
                service.resetPassword(tokenFromEmail(), NEW_PASSWORD)
            ).resolves.toBeUndefined();
        });

        it('прострочений токен (> 30 хв) → 400, пароль не змінюється', async () => {
            vi.setSystemTime(START + TTL_MS + 1000);

            await expectHttpError(service.resetPassword(tokenFromEmail(), NEW_PASSWORD), 400);
            await expect(auth.login('maria', OLD_PASSWORD)).resolves.toEqual(expect.any(String));
        });
    });
});
