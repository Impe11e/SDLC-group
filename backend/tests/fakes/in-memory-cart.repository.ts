import type { CartItem, ICartRepository } from '../../src/types/cart.js';
import type { InMemoryProductRepository } from './in-memory-product.repository.js';

export class InMemoryCartRepository implements ICartRepository {
    private readonly quantities = new Map<string, number>();
    private readonly products: InMemoryProductRepository;

    constructor(products: InMemoryProductRepository) {
        this.products = products;
    }

    private key(userId: number, productId: number) {
        return `${userId}:${productId}`;
    }

    private async toItem(productId: number, quantity: number): Promise<CartItem> {
        const product = await this.products.findById(productId);
        if (!product) throw new Error(`Товар ${productId} відсутній у фейковому репозиторії`);
        return {
            productId,
            productName: product.name,
            price: product.price,
            quantity,
            stock: product.stock,
        };
    }

    async findByUserId(userId: number): Promise<CartItem[]> {
        const items: CartItem[] = [];
        for (const [key, quantity] of this.quantities) {
            const [owner, productId] = key.split(':').map(Number);
            if (owner === userId) items.push(await this.toItem(productId, quantity));
        }
        return items;
    }

    async findItem(userId: number, productId: number): Promise<CartItem | null> {
        const quantity = this.quantities.get(this.key(userId, productId));
        return quantity === undefined ? null : this.toItem(productId, quantity);
    }

    async setQuantity(userId: number, productId: number, quantity: number): Promise<void> {
        this.quantities.set(this.key(userId, productId), quantity);
    }

    async removeItem(userId: number, productId: number): Promise<boolean> {
        return this.quantities.delete(this.key(userId, productId));
    }

    async clear(userId: number): Promise<void> {
        for (const key of [...this.quantities.keys()]) {
            if (key.startsWith(`${userId}:`)) this.quantities.delete(key);
        }
    }
}
