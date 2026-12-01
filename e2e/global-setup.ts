import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../backend/db');

// перед запуском E2E створює чисту схему і заповнює її тестовими товарами
export default async function globalSetup() {
    const url = process.env.DATABASE_URL ?? '';
    const dbName = new URL(url).pathname.slice(1);
    if (!dbName.includes('test')) {
        throw new Error(
            `E2E-тести очищують базу, тому запускаються лише на тестовій БД (у назві має бути "test"), а не на "${dbName}"`
        );
    }

    const client = new pg.Client({ connectionString: url });
    await client.connect();
    try {
        await client.query('DROP SCHEMA public CASCADE');
        await client.query('CREATE SCHEMA public');
        const files = (await readdir(dbDir)).filter((f) => f.endsWith('.sql')).sort();
        for (const file of files) {
            await client.query(await readFile(path.join(dbDir, file), 'utf8'));
        }
    } finally {
        await client.end();
    }
}
