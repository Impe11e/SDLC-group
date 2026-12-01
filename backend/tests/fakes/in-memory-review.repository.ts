import type { IReviewRepository, Review, ReviewInput } from '../../src/types/review.js';

// повторює PgReviewRepository: нікнейм автора підтягується з користувачів,
// відгуки товару повертаються від найновіших до найстаріших
export class InMemoryReviewRepository implements IReviewRepository {
    readonly reviews: Review[] = [];
    private readonly nicknames: Record<number, string>;

    constructor(nicknames: Record<number, string> = {}) {
        this.nicknames = nicknames;
    }

    async findByProduct(productId: number): Promise<Review[]> {
        return this.reviews
            .filter((r) => r.productId === productId)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id)
            .map((r) => ({ ...r }));
    }

    async exists(productId: number, userId: number): Promise<boolean> {
        return this.reviews.some((r) => r.productId === productId && r.userId === userId);
    }

    async create(productId: number, userId: number, input: ReviewInput): Promise<Review> {
        const review: Review = {
            id: this.reviews.length + 1,
            productId,
            userId,
            nickname: this.nicknames[userId] ?? `user${userId}`,
            rating: input.rating,
            text: input.text,
            createdAt: new Date(),
        };
        this.reviews.push(review);
        return { ...review };
    }
}
