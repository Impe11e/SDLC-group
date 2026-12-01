import type { IPasswordResetRepository } from '../../src/types/auth.js';
import type { InMemoryAuthRepository } from './in-memory-auth.repository.js';

export interface StoredResetToken {
    id: number;
    userId: number;
    tokenHash: string;
    expiresAt: Date;
    usedAt: Date | null;
}

// повторює PgPasswordResetRepository: дійсний токен - не використаний і не прострочений
export class InMemoryPasswordResetRepository implements IPasswordResetRepository {
    readonly tokens: StoredResetToken[] = [];
    private readonly users: InMemoryAuthRepository;

    constructor(users: InMemoryAuthRepository) {
        this.users = users;
    }

    async create(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
        this.tokens.push({
            id: this.tokens.length + 1,
            userId,
            tokenHash,
            expiresAt,
            usedAt: null,
        });
    }

    async findValid(tokenHash: string): Promise<{ id: number; userId: number } | null> {
        const now = Date.now();
        const token = this.tokens.find(
            (t) => t.tokenHash === tokenHash && t.usedAt === null && t.expiresAt.getTime() > now
        );
        return token ? { id: token.id, userId: token.userId } : null;
    }

    async consume(id: number, userId: number, passwordHash: string): Promise<void> {
        this.users.setPasswordHash(userId, passwordHash);
        const token = this.tokens.find((t) => t.id === id);
        if (token) token.usedAt = new Date();
    }
}
