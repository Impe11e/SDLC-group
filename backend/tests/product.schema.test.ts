import { describe, expect, it } from 'vitest';
import {
    parseProductFilters,
    toProductInput,
    validateProductInput,
} from '../src/modules/product/product.schema.js';

describe('parseProductFilters', () => {
    it('без параметрів повертає порожні фільтри', () => {
        expect(parseProductFilters({})).toEqual({ search: undefined, category: undefined });
    });

    it('обрізає пробіли в пошуку і категорії', () => {
        expect(parseProductFilters({ search: '  whey ', category: ' Креатин ' })).toEqual({
            search: 'whey',
            category: 'Креатин',
        });
    });

    it('ігнорує порожні рядки', () => {
        expect(parseProductFilters({ search: '   ', category: '' })).toEqual({
            search: undefined,
            category: undefined,
        });
    });

    it('ігнорує нерядкові значення (наприклад, масив з ?search=a&search=b)', () => {
        expect(parseProductFilters({ search: ['a', 'b'] })).toEqual({
            search: undefined,
            category: undefined,
        });
    });

    it('обмежує довжину пошуку 100 символами', () => {
        const result = parseProductFilters({ search: 'a'.repeat(150) });
        expect(result.search).toHaveLength(100);
    });
});

describe('validateProductInput', () => {
    const valid = { name: 'Casein', category: 'Протеїн', price: 100, stock: 5 };

    it('приймає коректні дані', () => {
        expect(validateProductInput(valid)).toBeNull();
    });

    it.each([
        ['без назви', { ...valid, name: '  ' }],
        ['без категорії', { ...valid, category: '' }],
        ['з від’ємною ціною', { ...valid, price: -1 }],
        ['з ціною-рядком', { ...valid, price: '100' }],
        ['з дробовою кількістю', { ...valid, stock: 1.5 }],
        ['з від’ємною кількістю', { ...valid, stock: -1 }],
    ])('відхиляє товар %s', (_name, data) => {
        expect(validateProductInput(data)).toEqual(expect.any(String));
    });
});

describe('toProductInput', () => {
    it('обрізає пробіли і підставляє порожні необов’язкові поля', () => {
        expect(
            toProductInput({ name: ' Casein ', category: 'Протеїн', price: 100, stock: 5 })
        ).toEqual({
            name: 'Casein',
            description: '',
            category: 'Протеїн',
            price: 100,
            stock: 5,
            manufacturer: '',
            composition: '',
            imageUrl: '',
        });
    });
});
