import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { createMetrics } from './metrics.js';
import { createAuth } from './auth.js';
import {
  registerSchema,
  loginSchema,
  createTaskSchema,
  updateTaskSchema,
  formatZodError,
} from './validation.js';

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const TASK_COLUMNS = 'id, title, description, completed, created_at, updated_at';
const taskIdSchema = z.string().uuid('Invalid task id');

export function createApp({ db, config, metrics = createMetrics(), auth = createAuth(config) }) {
  const app = express();

  app.disable('x-powered-by');
  // Frontend nginx is the only reverse proxy in front of the API.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(express.json({ limit: '32kb' }));

  // HTTP metrics with bounded label cardinality (unmatched routes share one label).
  app.use((req, res, next) => {
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const route = req.route ? `${req.baseUrl}${req.route.path}` : 'unmatched';
      const labels = {
        method: req.method,
        route,
        status_code: String(res.statusCode),
      };
      metrics.httpRequestsTotal.inc(labels);
      metrics.httpRequestDurationSeconds.observe(
        labels,
        Number(process.hrtime.bigint() - startedAt) / 1e9,
      );
    });
    next();
  });

  // Liveness (process is up) and readiness (database reachable) are separate so
  // a database outage does not cause an endless liveness restart loop.
  // Registered separately so metric route labels stay low-cardinality and exact.
  const livenessHandler = (_req, res) => {
    res.json({ status: 'ok', service: 'taskflow-backend' });
  };
  app.get('/health', livenessHandler);
  app.get('/api/health', livenessHandler);

  app.get(
    '/ready',
    asyncHandler(async (_req, res) => {
      try {
        await db.query('SELECT 1');
        res.json({ status: 'ready' });
      } catch {
        res.status(503).json({ status: 'unavailable' });
      }
    }),
  );

  app.get(
    '/metrics',
    asyncHandler(async (_req, res) => {
      res.set('Content-Type', metrics.registry.contentType);
      res.send(await metrics.registry.metrics());
    }),
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many attempts, please try again later' },
  });

  app.post(
    '/api/register',
    authLimiter,
    asyncHandler(async (req, res, next) => {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json(formatZodError(parsed.error));
      }

      const { email, password, name } = parsed.data;
      try {
        const passwordHash = await auth.hashPassword(password);
        const result = await db.query(
          `INSERT INTO users (email, name, password_hash)
           VALUES ($1, $2, $3)
           RETURNING id, email, name, created_at`,
          [email, name ?? null, passwordHash],
        );
        return res.status(201).json({ user: result.rows[0] });
      } catch (err) {
        if (err && err.code === '23505') {
          return res.status(409).json({ error: 'Email is already registered' });
        }
        return next(err);
      }
    }),
  );

  app.post(
    '/api/login',
    authLimiter,
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json(formatZodError(parsed.error));
      }

      const { email, password } = parsed.data;
      const result = await db.query(
        'SELECT id, email, name, password_hash FROM users WHERE lower(email) = lower($1)',
        [email],
      );
      const user = result.rows[0];
      const valid = user ? await auth.verifyPassword(password, user.password_hash) : false;
      if (!user || !valid) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const token = auth.signToken(user);
      return res.json({
        token,
        user: { id: user.id, email: user.email, name: user.name },
      });
    }),
  );

  app.get(
    '/api/tasks',
    auth.authenticate,
    asyncHandler(async (req, res) => {
      const result = await db.query(
        `SELECT ${TASK_COLUMNS} FROM tasks WHERE user_id = $1 ORDER BY created_at DESC, id DESC`,
        [req.user.id],
      );
      res.json({ tasks: result.rows });
    }),
  );

  app.post(
    '/api/tasks',
    auth.authenticate,
    asyncHandler(async (req, res) => {
      const parsed = createTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json(formatZodError(parsed.error));
      }

      const { title, description } = parsed.data;
      const result = await db.query(
        `INSERT INTO tasks (user_id, title, description)
         VALUES ($1, $2, $3)
         RETURNING ${TASK_COLUMNS}`,
        [req.user.id, title, description],
      );
      return res.status(201).json({ task: result.rows[0] });
    }),
  );

  app.put(
    '/api/tasks/:id',
    auth.authenticate,
    asyncHandler(async (req, res) => {
      const idParsed = taskIdSchema.safeParse(req.params.id);
      if (!idParsed.success) {
        return res.status(400).json(formatZodError(idParsed.error));
      }
      const bodyParsed = updateTaskSchema.safeParse(req.body);
      if (!bodyParsed.success) {
        return res.status(400).json(formatZodError(bodyParsed.error));
      }

      const { title, description, completed } = bodyParsed.data;
      const fields = [];
      const values = [];
      let index = 1;
      if (title !== undefined) {
        fields.push(`title = $${index++}`);
        values.push(title);
      }
      if (description !== undefined) {
        fields.push(`description = $${index++}`);
        values.push(description);
      }
      if (completed !== undefined) {
        fields.push(`completed = $${index++}`);
        values.push(completed);
      }
      fields.push('updated_at = NOW()');
      values.push(idParsed.data, req.user.id);

      const result = await db.query(
        `UPDATE tasks SET ${fields.join(', ')}
         WHERE id = $${index++} AND user_id = $${index}
         RETURNING ${TASK_COLUMNS}`,
        values,
      );
      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Task not found' });
      }
      return res.json({ task: result.rows[0] });
    }),
  );

  app.delete(
    '/api/tasks/:id',
    auth.authenticate,
    asyncHandler(async (req, res) => {
      const parsed = taskIdSchema.safeParse(req.params.id);
      if (!parsed.success) {
        return res.status(400).json(formatZodError(parsed.error));
      }

      const result = await db.query(
        'DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING id',
        [parsed.data, req.user.id],
      );
      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Task not found' });
      }
      return res.status(204).send();
    }),
  );

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Central error handler: never leak stack traces or database details to clients.
  app.use((err, _req, res, _next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body too large' });
    }
    if (config.NODE_ENV !== 'test') {
      console.error('Unhandled error:', err?.message ?? err);
    }
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
