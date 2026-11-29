import { describe, expect, it } from 'vitest';
import { api } from './helpers.js';

describe('GET /api/health', () => {
    it('200: сервер і база даних працюють', async () => {
        const res = await api().get('/api/health');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: 'ok', database: 'up' });
    });

    it('відповідає швидше ніж за 1 секунду', async () => {
        const started = performance.now();
        await api().get('/api/health').expect(200);
        expect(performance.now() - started).toBeLessThan(1000);
    });
});
