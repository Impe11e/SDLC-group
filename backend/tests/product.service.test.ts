import { beforeEach, describe, expect, it } from 'vitest';
import { HttpError } from '../src/errors/http-error.js';
import { ProductService } from '../src/modules/product/product.service.js';
import type { ProductInput } from '../src/types/product.js';
import { InMemoryProductRepository, makeProduct } from './fakes/in-memory-product.repository.js';

const whey = makeProduct({ id: 1, name: 'Whey Protein 1 кг', category: 'Протеїн' });
const creatine = makeProduct({ id: 3, name: 'Creatine Monohydrate 300 г', category: 'Креатин' });

const NEW_PRODUCT: ProductInput = {
    name: 'Casein 1 кг',
    description: 'Казеїн на ніч',
    category: 'Протеїн',
    price: 1400,
    stock: 12,
    manufacturer: 'SportLab Nutrition',
    composition: 'Міцелярний казеїн',
    imageUrl: '',
};

async function expectHttpError(promise: Promise<unknown>, status: number) {
    const error = await promise.then(
        () => null,
        (err: unknown) => err
    );
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(status);
}

describe('ProductService', () => {
    let repo: InMemoryProductRepository;
    let service: ProductService;

    beforeEach(() => {
        repo = new InMemoryProductRepository([whey, creatine]);
        service = new ProductService(repo);
    });

    describe('читання', () => {
        it('getAll без фільтрів повертає всі товари', async () => {
            expect(await service.getAll()).toHaveLength(2);
        });

        it('getAll передає фільтри пошуку й категорії в репозиторій', async () => {
            const result = await service.getAll({ search: 'whey', category: 'Протеїн' });
            expect(repo.lastFilters).toEqual({ search: 'whey', category: 'Протеїн' });
            expect(result.map((p) => p.id)).toEqual([1]);
        });

        it('getById повертає товар', async () => {
            expect(await service.getById(3)).toMatchObject({ name: creatine.name });
        });

        it('getById повертає 404 для неіснуючого товару', async () => {
            await expectHttpError(service.getById(999), 404);
        });
    });

    describe('керування товарами (адмін)', () => {
        it('create додає товар і повертає його з id', async () => {
            const created = await service.create(NEW_PRODUCT);
            expect(created).toMatchObject({ id: 4, ...NEW_PRODUCT });
            expect(await service.getAll()).toHaveLength(3);
        });

        it('update змінює товар', async () => {
            const updated = await service.update(1, { ...NEW_PRODUCT, price: 999 });
            expect(updated).toMatchObject({ id: 1, price: 999, name: 'Casein 1 кг' });
        });

        it('update повертає 404 для неіснуючого товару', async () => {
            await expectHttpError(service.update(999, NEW_PRODUCT), 404);
        });

        it('remove видаляє товар', async () => {
            await service.remove(1);
            await expectHttpError(service.getById(1), 404);
        });

        it('remove повертає 404 для неіснуючого товару', async () => {
            await expectHttpError(service.remove(999), 404);
        });
    });
});
