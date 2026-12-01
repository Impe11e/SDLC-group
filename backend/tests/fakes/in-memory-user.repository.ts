import type { User } from '../../src/types/auth.js';
import type { IUserRepository, UserProfile } from '../../src/types/user.js';

const toProfile = ({ id, nickname, email }: User): UserProfile => ({ id, nickname, email });

// повторює PgUserRepository: у таблиці зберігається хеш пароля,
// але назовні віддаються лише id, nickname і email
export class InMemoryUserRepository implements IUserRepository {
    readonly users: User[];

    constructor(users: User[] = []) {
        this.users = structuredClone(users);
    }

    async findById(id: number): Promise<UserProfile | null> {
        const user = this.users.find((u) => u.id === id);
        return user ? toProfile(user) : null;
    }

    async isNicknameTaken(nickname: string, exceptUserId: number): Promise<boolean> {
        return this.users.some(
            (u) => u.nickname.toLowerCase() === nickname.toLowerCase() && u.id !== exceptUserId
        );
    }

    async updateNickname(id: number, nickname: string): Promise<UserProfile | null> {
        const user = this.users.find((u) => u.id === id);
        if (!user) return null;
        user.nickname = nickname;
        return toProfile(user);
    }
}
