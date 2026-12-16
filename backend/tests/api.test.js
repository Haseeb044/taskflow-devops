import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { setupTestDatabase } from './helpers/testDb.js';

const config = {
  NODE_ENV: 'test',
  PORT: 5000,
  DATABASE_URL: process.env.TEST_DATABASE_URL,
  JWT_SECRET: 'test-only-jwt-secret-that-is-long-enough-123456',
  JWT_EXPIRES_IN: '1h',
  BCRYPT_ROUNDS: 10,
};

let pool;
let app;

const validUser = {
  email: 'alice@example.com',
  password: 'correct-horse-battery',
  name: 'Alice',
};

async function registerUser(overrides = {}) {
  return request(app)
    .post('/api/register')
    .send({ ...validUser, ...overrides });
}

async function loginUser(email = validUser.email, password = validUser.password) {
  return request(app).post('/api/login').send({ email, password });
}

async function tokenFor(email = validUser.email, password = validUser.password) {
  const res = await loginUser(email, password);
  expect(res.status).toBe(200);
  return res.body.token;
}

async function createTask(token, body = { title: 'Write report' }) {
  return request(app)
    .post('/api/tasks')
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

beforeAll(async () => {
  pool = await setupTestDatabase();
  app = createApp({ db: pool, config });
});

afterAll(async () => {
  if (pool) {
    await pool.end();
  }
});

beforeEach(async () => {
  await pool.query('TRUNCATE tasks, users CASCADE');
});

describe('health and operational endpoints', () => {
  it('returns liveness, readiness and the metrics alias', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: 'ok', service: 'taskflow-backend' });

    const alias = await request(app).get('/api/health');
    expect(alias.status).toBe(200);
    expect(alias.body.status).toBe('ok');

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body).toEqual({ status: 'ready' });
  });

  it('exposes Prometheus metrics including custom HTTP series', async () => {
    await request(app).get('/health');
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('taskflow_http_requests_total');
    expect(res.text).toContain('taskflow_http_request_duration_seconds_bucket');
    expect(res.text).toContain('taskflow_process_cpu_user_seconds_total');
    expect(res.text).toContain('route="/health"');
  });

  it('returns 404 JSON for unknown routes and 400 for malformed JSON', async () => {
    const notFound = await request(app).get('/does-not-exist');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error).toBe('Not found');

    const malformed = await request(app)
      .post('/api/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error).toBe('Invalid JSON body');
  });
});

describe('POST /api/register', () => {
  it('creates a user with a hashed password', async () => {
    const res = await registerUser();
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('alice@example.com');
    expect(res.body.user.name).toBe('Alice');
    expect(res.body.user.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.user.password_hash).toBeUndefined();

    const row = await pool.query('SELECT password_hash FROM users WHERE email = $1', ['alice@example.com']);
    expect(row.rows[0].password_hash).toMatch(/^\$2[aby]\$/);
    expect(row.rows[0].password_hash).not.toContain(validUser.password);
  });

  it('normalises email to lowercase and trims it', async () => {
    const res = await registerUser({ email: '  Alice@Example.COM ', name: '  Alice  ' });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('alice@example.com');
    expect(res.body.user.name).toBe('Alice');
  });

  it('rejects duplicate emails case-insensitively', async () => {
    expect((await registerUser()).status).toBe(201);
    const duplicate = await registerUser({ email: 'ALICE@example.com' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBe('Email is already registered');
  });

  it.each([
    [{ email: 'not-an-email' }, 'Enter a valid email address'],
    [{ password: 'short' }, 'Password must be at least 8 characters'],
    [{ password: 'a'.repeat(73) }, 'Password must be at most 72 characters'],
    [{ name: '' }, 'Name cannot be empty'],
    [{ role: 'admin' }, 'Unknown fields are not allowed'],
  ])('rejects invalid payload %j', async (overrides, message) => {
    const res = await registerUser(overrides);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(message);
    expect(res.body.details.length).toBeGreaterThan(0);
  });

  it('rejects missing body with a 400', async () => {
    const res = await request(app).post('/api/register').send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Email is required');
  });
});

describe('POST /api/login', () => {
  beforeEach(async () => {
    await registerUser();
  });

  it('returns a JWT and user for valid credentials', async () => {
    const res = await loginUser('ALICE@example.com');
    expect(res.status).toBe(200);
    expect(res.body.token.split('.')).toHaveLength(3);
    expect(res.body.user).toMatchObject({ email: 'alice@example.com', name: 'Alice' });
    expect(res.body.user.password_hash).toBeUndefined();
  });

  it('rejects a wrong password and unknown email with the same message', async () => {
    const wrong = await loginUser(validUser.email, 'wrong-password');
    expect(wrong.status).toBe(401);
    expect(wrong.body.error).toBe('Invalid email or password');

    const unknown = await loginUser('nobody@example.com', validUser.password);
    expect(unknown.status).toBe(401);
    expect(unknown.body.error).toBe('Invalid email or password');
  });

  it('rejects malformed login payloads', async () => {
    const badEmail = await loginUser('nope', 'whatever');
    expect(badEmail.status).toBe(400);
    const missingPassword = await request(app).post('/api/login').send({ email: validUser.email });
    expect(missingPassword.status).toBe(400);
    expect(missingPassword.body.error).toBe('Password is required');
  });
});

describe('task CRUD and authorization', () => {
  let aliceToken;
  let bobToken;

  beforeEach(async () => {
    await registerUser();
    await registerUser({ email: 'bob@example.com', name: 'Bob' });
    aliceToken = await tokenFor();
    bobToken = await tokenFor('bob@example.com');
  });

  it('requires a valid bearer token', async () => {
    const missing = await request(app).get('/api/tasks');
    expect(missing.status).toBe(401);

    const wrongScheme = await request(app).get('/api/tasks').set('Authorization', 'Basic abc');
    expect(wrongScheme.status).toBe(401);

    const invalid = await request(app).get('/api/tasks').set('Authorization', 'Bearer not-a-jwt');
    expect(invalid.status).toBe(401);
    expect(invalid.body.error).toBe('Invalid or expired token');
  });

  it('creates and lists tasks for the authenticated user only', async () => {
    const created = await createTask(aliceToken, {
      title: '  Write report  ',
      description: '  Final chapter  ',
    });
    expect(created.status).toBe(201);
    expect(created.body.task).toMatchObject({
      title: 'Write report',
      description: 'Final chapter',
      completed: false,
    });
    expect(created.body.task.id).toMatch(/^[0-9a-f-]{36}$/);

    const emptyDescription = await createTask(aliceToken, { title: 'Second task' });
    expect(emptyDescription.status).toBe(201);
    expect(emptyDescription.body.task.description).toBe('');

    await createTask(bobToken, { title: 'Bob private task' });

    const aliceList = await request(app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(aliceList.status).toBe(200);
    expect(aliceList.body.tasks).toHaveLength(2);
    expect(aliceList.body.tasks.map((task) => task.title).sort()).toEqual(['Second task', 'Write report']);

    const bobList = await request(app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobList.body.tasks).toHaveLength(1);
    expect(bobList.body.tasks[0].title).toBe('Bob private task');
  });

  it.each([
    [{}, 'Title is required'],
    [{ title: '   ' }, 'Title is required'],
    [{ title: 'x'.repeat(201) }, 'Title must be at most 200 characters'],
    [{ title: 'Valid', description: 'x'.repeat(2001) }, 'Description must be at most 2000 characters'],
    [{ title: 'Valid', completed: true }, 'Unknown fields are not allowed'],
  ])('rejects invalid task payload %j', async (payload, message) => {
    const res = await createTask(aliceToken, payload);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(message);
  });

  it('updates title, description and completion state', async () => {
    const created = await createTask(aliceToken);
    const id = created.body.task.id;

    const renamed = await request(app)
      .put(`/api/tasks/${id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: 'Updated title' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.task.title).toBe('Updated title');
    expect(renamed.body.task.description).toBe('');
    expect(renamed.body.task.completed).toBe(false);

    const described = await request(app)
      .put(`/api/tasks/${id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ description: 'More detail' });
    expect(described.status).toBe(200);
    expect(described.body.task.description).toBe('More detail');

    const completed = await request(app)
      .put(`/api/tasks/${id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ completed: true });
    expect(completed.status).toBe(200);
    expect(completed.body.task.completed).toBe(true);
    expect(completed.body.task.title).toBe('Updated title');
  });

  it('validates update payloads, ids and ownership', async () => {
    const created = await createTask(aliceToken);
    const id = created.body.task.id;

    const empty = await request(app)
      .put(`/api/tasks/${id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({});
    expect(empty.status).toBe(400);
    expect(empty.body.error).toBe('Provide at least one field to update');

    const badCompleted = await request(app)
      .put(`/api/tasks/${id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ completed: 'yes' });
    expect(badCompleted.status).toBe(400);

    const badId = await request(app)
      .put('/api/tasks/not-a-uuid')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ completed: true });
    expect(badId.status).toBe(400);
    expect(badId.body.error).toBe('Invalid task id');

    const missing = await request(app)
      .put('/api/tasks/00000000-0000-4000-8000-000000000000')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ completed: true });
    expect(missing.status).toBe(404);

    const notOwner = await request(app)
      .put(`/api/tasks/${id}`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ completed: true });
    expect(notOwner.status).toBe(404);
  });

  it('deletes only tasks owned by the caller', async () => {
    const created = await createTask(aliceToken);
    const id = created.body.task.id;

    const bobDelete = await request(app)
      .delete(`/api/tasks/${id}`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobDelete.status).toBe(404);

    const aliceDelete = await request(app)
      .delete(`/api/tasks/${id}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(aliceDelete.status).toBe(204);

    const again = await request(app)
      .delete(`/api/tasks/${id}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(again.status).toBe(404);

    const badId = await request(app)
      .delete('/api/tasks/123')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(badId.status).toBe(400);

    const list = await request(app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(list.body.tasks).toHaveLength(0);
  });
});
