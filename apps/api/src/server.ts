import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import type { DropCodeDb } from '@dropcode/db';
import type { AppEnv } from './env.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerStorageRoutes } from './routes/storage.js';

export async function buildServer(env: AppEnv, db: DropCodeDb | null = null) {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
      redact: [
        'req.headers.authorization',
        'req.headers.cookie',
        'body.pin',
        'body.accessCode',
      ],
    },
    trustProxy: true,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(cors, {
    origin: env.APP_ORIGIN,
    credentials: true,
  });

  await app.register(cookie, {
    secret: env.SESSION_SECRET || 'dev-only-insecure-cookie-secret',
  });

  await registerHealthRoutes(app, env);
  await registerAuthRoutes(app, env, db);
  await registerStorageRoutes(app, env, db);

  return app;
}
