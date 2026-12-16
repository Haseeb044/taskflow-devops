import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuth } from '../src/auth.js';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db.js';

const baseConfig = {
  NODE_ENV: 'test',
  PORT: 5000,
  DATABASE_URL: 'postgres://user:pass@localhost:5432/test',
  JWT_SECRET: 'unit-test-jwt-secret-that-is-long-enough-12345',
  JWT_EXPIRES_IN: '1h',
  BCRYPT_ROUNDS: 10,
};

describe('loadConfig', () => {
  it('applies defaults and coerces numeric values', () => {
    const config = loadConfig({
      DATABASE_URL: baseConfig.DATABASE_URL,
      JWT_SECRET: baseConfig.JWT_SECRET,
      PORT: '8080',
      BCRYPT_ROUNDS: '11',
    });
    expect(config).toEqual({
      NODE_ENV: 'development',
      PORT: 8080,
      DATABASE_URL: baseConfig.DATABASE_URL,
      JWT_SECRET: baseConfig.JWT_SECRET,
      JWT_EXPIRES_IN: '2h',
      BCRYPT_ROUNDS: 11,
    });
  });

  it('fails fast without leaking secret values', () => {
    expect(() => loadConfig({ DATABASE_URL: '', JWT_SECRET: 'short-secret-value' })).toThrow(
      'Invalid configuration:',
    );
    try {
      loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: 'too-short' });
    } catch (err) {
      expect(err.message).toContain('JWT_SECRET');
      expect(err.message).not.toContain('too-short');
    }
  });
});

describe('createPool', () => {
  it('applies pool options and logs idle client errors instead of crashing', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pool = createPool('postgres://user:pass@127.0.0.1:1/none', { max: 2 });
    expect(pool.options.max).toBe(2);
    expect(pool.options.idleTimeoutMillis).toBe(30000);
    expect(pool.options.connectionTimeoutMillis).toBe(5000);

    pool.emit('error', new Error('idle client failed'));
    expect(errorSpy).toHaveBeenCalledWith('Unexpected PostgreSQL pool error:', 'idle client failed');

    await pool.end();
    errorSpy.mockRestore();
  });
});

describe('database failure handling', () => {
  it('reports readiness failure but keeps liveness healthy', async () => {
    const failingDb = { query: vi.fn().mockRejectedValue(new Error('connection refused')) };
    const app = createApp({ db: failingDb, config: baseConfig });

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(503);
    expect(ready.body).toEqual({ status: 'unavailable' });

    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
  });

  it('returns a generic 500 when a route hits an unexpected database error', async () => {
    const query = vi.fn().mockRejectedValue(new Error('relation "users" does not exist'));
    const app = createApp({ db: { query }, config: baseConfig });
    const token = createAuth(baseConfig).signToken({ id: 'user-1', email: 'a@example.com' });

    const res = await request(app).get('/api/tasks').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
    expect(JSON.stringify(res.body)).not.toContain('users');
  });
});

describe('JWT authentication edge cases', () => {
  const app = createApp({ db: { query: vi.fn() }, config: baseConfig });

  it('rejects an expired token', async () => {
    const expired = jwt.sign({ sub: 'user-1', email: 'a@example.com' }, baseConfig.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: -10,
    });
    const res = await request(app).get('/api/tasks').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid or expired token');
  });

  it('rejects a token signed with another secret or algorithm', async () => {
    const wrongSecret = jwt.sign({ sub: 'user-1' }, 'another-secret-that-is-long-enough-000000', {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
    const wrongAlg = jwt.sign({ sub: 'user-1' }, baseConfig.JWT_SECRET, { algorithm: 'HS384' });
    for (const token of [wrongSecret, wrongAlg]) {
      const res = await request(app).get('/api/tasks').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    }
  });

  it('rejects a token without a subject claim', async () => {
    const noSub = jwt.sign({ email: 'a@example.com' }, baseConfig.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
    const res = await request(app).get('/api/tasks').set('Authorization', `Bearer ${noSub}`);
    expect(res.status).toBe(401);
  });

  it('rejects an Authorization header with extra spaces', async () => {
    const res = await request(app).get('/api/tasks').set('Authorization', 'Bearer  abc');
    expect(res.status).toBe(401);
  });
});
