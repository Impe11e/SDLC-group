import { beforeEach, describe, expect, it } from 'vitest';
import { HttpError } from '../src/errors/http-error.js';
import { CartService, calculateTotal } from '../src/modules/cart/cart.service.js';
import { InMemoryCartRepository } from './fakes/in-memory-cart.repository.js';
import { InMemoryProductRepository, makeProduct } from './fakes/in-memory-product.repository.js';

const USER_ID = 1;
const OTHER_USER_ID = 2;

const whey = makeProduct({ id: 1, name: 'Whey Protein 1 кг', price: 1250, stock: 25 });
const preWorkout = makeProduct({ id: 6, name: 'Pre-Workout 300 г', price: 920, stock: 5 });

async function expectHttpError(promise: Promise<unknown>, status: number) {
    const error = await promise.then(
        () => null,
        (err: unknown) => err
    );
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(status);
}

describe('calculateTotal', () => {
    it('повертає 0 для порожнього кошика', () => {
        expect(calculateTotal([])).toBe(0);
    });

    it('множить ціну на кількість і додає позиції', () => {
        expect(
            calculateTotal([
                { price: 1250, quantity: 2 },
                { price: 650, quantity: 3 },
            ])
        ).toBe(4450);
    });

    it('рахує копійки без похибки float (0.1 × 3 = 0.3)', () => {
        expect(calculateTotal([{ price: 0.1, quantity: 3 }])).toBe(0.3);
    });
});

describe('CartService', () => {
    let products: InMemoryProductRepository;
    let service: CartService;

    beforeEach(() => {
        products = new InMemoryProductRepository([whey, preWorkout]);
        service = new CartService(new InMemoryCartRepository(products), products);
    });

    it('новий користувач має порожній кошик', async () => {
        expect(await service.getCart(USER_ID)).toEqual({ items: [], totalAmount: 0 });
    });

    describe('addItem', () => {
        it('додає товар і перераховує суму', async () => {
            const cart = await service.addItem(USER_ID, whey.id, 2);
            expect(cart.items).toHaveLength(1);
            expect(cart.items[0]).toMatchObject({ productId: 1, quantity: 2, price: 1250 });
            expect(cart.totalAmount).toBe(2500);
        });

        it('повторне додавання збільшує кількість, а не дублює позицію', async () => {
            await service.addItem(USER_ID, whey.id, 2);
            const cart = await service.addItem(USER_ID, whey.id, 3);
            expect(cart.items).toHaveLength(1);
            expect(cart.items[0].quantity).toBe(5);
        });

        it('дозволяє додати рівно весь залишок', async () => {
            const cart = await service.addItem(USER_ID, preWorkout.id, 5);
            expect(cart.items[0].quantity).toBe(5);
        });

        it('відхиляє кількість більшу за залишок (409) і не змінює кошик', async () => {
            await service.addItem(USER_ID, preWorkout.id, 4);
            await expectHttpError(service.addItem(USER_ID, preWorkout.id, 2), 409);
            const cart = await service.getCart(USER_ID);
            expect(cart.items[0].quantity).toBe(4);
        });

        it('повертає 404 для неіснуючого товару', async () => {
            await expectHttpError(service.addItem(USER_ID, 999, 1), 404);
        });

        it('кошики різних користувачів не перетинаються', async () => {
            await service.addItem(USER_ID, whey.id, 1);
            expect((await service.getCart(OTHER_USER_ID)).items).toEqual([]);
        });
    });

    describe('updateQuantity', () => {
        it('встановлює нову кількість', async () => {
            await service.addItem(USER_ID, whey.id, 1);
            const cart = await service.updateQuantity(USER_ID, whey.id, 4);
            expect(cart.items[0].quantity).toBe(4);
            expect(cart.totalAmount).toBe(5000);
        });

        it('кількість 0 видаляє позицію', async () => {
            await service.addItem(USER_ID, whey.id, 1);
            const cart = await service.updateQuantity(USER_ID, whey.id, 0);
            expect(cart.items).toEqual([]);
        });

        it('повертає 409, якщо нова кількість більша за залишок', async () => {
            await service.addItem(USER_ID, preWorkout.id, 1);
            await expectHttpError(service.updateQuantity(USER_ID, preWorkout.id, 6), 409);
        });

        it('повертає 404, якщо товару немає в кошику', async () => {
            await expectHttpError(service.updateQuantity(USER_ID, whey.id, 2), 404);
        });
    });

    describe('removeItem і clear', () => {
        it('видаляє одну позицію', async () => {
            await service.addItem(USER_ID, whey.id, 1);
            await service.addItem(USER_ID, preWorkout.id, 1);
            const cart = await service.removeItem(USER_ID, whey.id);
            expect(cart.items.map((i) => i.productId)).toEqual([preWorkout.id]);
        });

        it('повертає 404 при видаленні товару, якого немає в кошику', async () => {
            await expectHttpError(service.removeItem(USER_ID, whey.id), 404);
        });

        it('clear очищує лише кошик цього користувача', async () => {
            await service.addItem(USER_ID, whey.id, 1);
            await service.addItem(OTHER_USER_ID, whey.id, 2);
            expect(await service.clear(USER_ID)).toEqual({ items: [], totalAmount: 0 });
            expect((await service.getCart(OTHER_USER_ID)).items).toHaveLength(1);
        });
    });
});
