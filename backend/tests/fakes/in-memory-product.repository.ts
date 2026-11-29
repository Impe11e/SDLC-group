import type {
    IProductRepository,
    Product,
    ProductFilters,
    ProductInput,
} from '../../src/types/product.js';

export function makeProduct(overrides: Partial<Product> = {}): Product {
    return {
        id: 1,
        name: 'Whey Protein 1 кг',
        description: 'Сироватковий протеїн',
        category: 'Протеїн',
        price: 1250,
        stock: 25,
        manufacturer: 'SportLab Nutrition',
        composition: 'Концентрат сироваткового білка',
        imageUrl: '/images/products/protein.jpeg',
        ...overrides,
    };
}

export class InMemoryProductRepository implements IProductRepository {
    products: Product[];
    lastFilters: ProductFilters | undefined;

    constructor(products: Product[] = []) {
        this.products = structuredClone(products);
    }

    async findAll(filters?: ProductFilters): Promise<Product[]> {
        this.lastFilters = filters;
        const search = filters?.search?.toLowerCase();
        return this.products.filter(
            (p) =>
                (!search || p.name.toLowerCase().includes(search)) &&
                (!filters?.category || p.category === filters.category)
        );
    }

    async findById(id: number): Promise<Product | null> {
        return this.products.find((p) => p.id === id) ?? null;
    }

    async create(input: ProductInput): Promise<Product> {
        const id = Math.max(0, ...this.products.map((p) => p.id)) + 1;
        const product = { id, ...input };
        this.products.push(product);
        return product;
    }

    async update(id: number, input: ProductInput): Promise<Product | null> {
        const index = this.products.findIndex((p) => p.id === id);
        if (index === -1) return null;
        this.products[index] = { id, ...input };
        return this.products[index];
    }

    async remove(id: number): Promise<boolean> {
        const before = this.products.length;
        this.products = this.products.filter((p) => p.id !== id);
        return this.products.length < before;
    }
}
