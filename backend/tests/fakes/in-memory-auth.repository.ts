import type { IAuthRepository, User } from '../../src/types/auth.js';

// повторює поведінку PgAuthRepository: email зберігається в нижньому регістрі,
// нікнейм порівнюється без урахування регістру
export class InMemoryAuthRepository implements IAuthRepository {
    readonly users: User[] = [];

    async findByEmail(email: string): Promise<User | null> {
        return this.users.find((u) => u.email === email.toLowerCase()) ?? null;
    }

    async findByNickname(nickname: string): Promise<User | null> {
        return this.users.find((u) => u.nickname.toLowerCase() === nickname.toLowerCase()) ?? null;
    }

    async findByLogin(login: string): Promise<User | null> {
        return (await this.findByEmail(login)) ?? (await this.findByNickname(login));
    }

    async create(nickname: string, email: string, passwordHash: string): Promise<User> {
        const user: User = {
            id: this.users.length + 1,
            nickname,
            email: email.toLowerCase(),
            passwordHash,
            role: 'USER',
        };
        this.users.push(user);
        return { ...user };
    }

    setPasswordHash(userId: number, passwordHash: string): void {
        const user = this.users.find((u) => u.id === userId);
        if (!user) throw new Error(`Користувач ${userId} відсутній у фейковому репозиторії`);
        user.passwordHash = passwordHash;
    }
}
