import pg from 'pg';

const { Pool } = pg;

export function createPool(connectionString, options = {}) {
  const pool = new Pool({
    connectionString,
    max: options.max ?? 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  pool.on('error', (err) => {
    // Idle client errors should not crash the process.
    console.error('Unexpected PostgreSQL pool error:', err.message);
  });

  return pool;
}
