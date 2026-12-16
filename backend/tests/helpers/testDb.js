import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client, Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, '../../../db/init/001_schema.sql');

/**
 * Connect to the dedicated test database, creating it when necessary and
 * applying the idempotent schema. Never point TEST_DATABASE_URL at a database
 * holding real data: tests truncate tables.
 */
export async function setupTestDatabase() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is required for backend integration tests');
  }

  const target = new URL(url);
  const dbName = decodeURIComponent(target.pathname.replace(/^\//, ''));
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(dbName)) {
    throw new Error(`Invalid test database name: ${dbName}`);
  }

  let pool = new Pool({ connectionString: url });
  try {
    const client = await pool.connect();
    client.release();
  } catch (err) {
    await pool.end().catch(() => {});
    if (err.code !== '3D000') {
      throw err;
    }

    const adminUrl = new URL(url);
    adminUrl.pathname = '/postgres';
    const admin = new Client({ connectionString: adminUrl.toString() });
    await admin.connect();
    try {
      await admin.query(`CREATE DATABASE "${dbName}"`);
    } catch (createErr) {
      if (createErr.code !== '42P04') {
        throw createErr;
      }
    } finally {
      await admin.end();
    }
    pool = new Pool({ connectionString: url });
  }

  const schema = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(schema);
  return pool;
}
