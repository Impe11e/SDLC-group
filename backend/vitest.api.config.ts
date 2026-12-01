import { defineConfig } from 'vitest/config';

const DATABASE_URL =
    process.env.TEST_DATABASE_URL ?? 'postgresql://shop:shop@localhost:5432/shop_test';

process.env.DATABASE_URL = DATABASE_URL;
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.APP_URL = 'http://localhost:5173';

export default defineConfig({
    test: {
        include: ['tests/api/**/*.api.ts'],
        environment: 'node',
        globalSetup: ['tests/api/setup/global-setup.ts'],
        setupFiles: ['tests/api/setup/close-pool.ts'],
        fileParallelism: false,
        coverage: {
            provider: 'v8',
            reporter: ['text', 'html', 'json-summary'],
            reportsDirectory: 'coverage/api',
            include: ['src/**/*.ts'],
            exclude: ['src/server.ts', 'src/db/migrate.ts', 'src/types/**'],
        },
        env: {
            DATABASE_URL,
            JWT_SECRET: 'test-jwt-secret',
            APP_URL: 'http://localhost:5173',
        },
    },
});
