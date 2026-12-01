import { defineConfig, devices } from '@playwright/test';

// E2E-тести очищують базу, тому працюють лише з тестовою БД (shop_test)
const DATABASE_URL =
    process.env.TEST_DATABASE_URL ?? 'postgresql://shop:shop@localhost:5432/shop_test';
process.env.DATABASE_URL = DATABASE_URL;

const PORT = 3000;

export default defineConfig({
    testDir: 'e2e',
    globalSetup: './e2e/global-setup.ts',
    // сценарії працюють з однією БД, тому виконуються послідовно
    fullyParallel: false,
    workers: 1,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 1 : 0,
    timeout: 30_000,
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: {
        // збираємо фронтенд і бекенд; у production бекенд сам віддає зібраний фронтенд
        command: 'npm run build && node backend/dist/server.js',
        url: `http://localhost:${PORT}/api/health`,
        // ніколи не підключаємося до вже запущеного сервера: він може працювати з робочою БД
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
            NODE_ENV: 'production',
            PORT: String(PORT),
            DATABASE_URL,
            JWT_SECRET: 'e2e-jwt-secret',
            APP_URL: `http://localhost:${PORT}`,
        },
    },
});
