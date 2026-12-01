import { beforeEach, describe, expect, it } from 'vitest';
import { HttpError } from '../src/errors/http-error.js';
import { ReviewService } from '../src/modules/review/review.service.js';
import { InMemoryProductRepository, makeProduct } from './fakes/in-memory-product.repository.js';
import { InMemoryReviewRepository } from './fakes/in-memory-review.repository.js';

const MARIA = 1;
const IVAN = 2;
const WHEY = 1;
const CREATINE = 3;

async function expectHttpError(promise: Promise<unknown>, status: number, message?: string) {
    const error = await promise.then(
        () => null,
        (err: unknown) => err
    );
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(status);
    if (message) expect((error as HttpError).message).toContain(message);
}

describe('ReviewService', () => {
    let reviews: InMemoryReviewRepository;
    let service: ReviewService;

    beforeEach(() => {
        const products = new InMemoryProductRepository([
            makeProduct({ id: WHEY }),
            makeProduct({ id: CREATINE, name: 'Creatine Monohydrate 300 г', category: 'Креатин' }),
        ]);
        reviews = new InMemoryReviewRepository({ [MARIA]: 'maria', [IVAN]: 'ivan' });
        service = new ReviewService(reviews, products);
    });

    describe('getForProduct', () => {
        it('товар без відгуків → порожній список', async () => {
            await expect(service.getForProduct(WHEY)).resolves.toEqual([]);
        });

        it('повертає лише відгуки обраного товару', async () => {
            await service.add(WHEY, MARIA, { rating: 5, text: 'Чудовий смак' });
            await service.add(WHEY, IVAN, { rating: 4, text: 'Добре розчиняється' });
            await service.add(CREATINE, MARIA, { rating: 3, text: 'Нормально' });

            const list = await service.getForProduct(WHEY);

            expect(list).toHaveLength(2);
            expect(list.every((r) => r.productId === WHEY)).toBe(true);
            expect(list.map((r) => r.nickname).sort()).toEqual(['ivan', 'maria']);
        });

        it('неіснуючий товар → 404', async () => {
            await expectHttpError(service.getForProduct(999), 404, 'Товар не знайдено');
        });
    });

    describe('add', () => {
        it('створює відгук з оцінкою, текстом і нікнеймом автора', async () => {
            const review = await service.add(WHEY, MARIA, { rating: 5, text: 'Чудовий смак' });

            expect(review).toMatchObject({
                productId: WHEY,
                userId: MARIA,
                nickname: 'maria',
                rating: 5,
                text: 'Чудовий смак',
            });
            expect(reviews.reviews).toHaveLength(1);
        });

        it('неіснуючий товар → 404, відгук не зберігається', async () => {
            await expectHttpError(service.add(999, MARIA, { rating: 5, text: 'Текст' }), 404);

            expect(reviews.reviews).toHaveLength(0);
        });

        it('повторний відгук того самого користувача на той самий товар → 409', async () => {
            await service.add(WHEY, MARIA, { rating: 5, text: 'Перший' });

            await expectHttpError(
                service.add(WHEY, MARIA, { rating: 1, text: 'Другий' }),
                409,
                'вже залишили'
            );
            expect(reviews.reviews).toHaveLength(1);
            expect(reviews.reviews[0].text).toBe('Перший');
        });

        it('той самий користувач може залишити відгук на інший товар', async () => {
            await service.add(WHEY, MARIA, { rating: 5, text: 'Протеїн' });

            await expect(
                service.add(CREATINE, MARIA, { rating: 4, text: 'Креатин' })
            ).resolves.toMatchObject({ productId: CREATINE });
        });

        it('інший користувач може залишити відгук на той самий товар', async () => {
            await service.add(WHEY, MARIA, { rating: 5, text: 'Від Марії' });

            await expect(
                service.add(WHEY, IVAN, { rating: 4, text: 'Від Івана' })
            ).resolves.toMatchObject({ userId: IVAN });
        });
    });
});
