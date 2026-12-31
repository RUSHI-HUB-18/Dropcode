import type { FastifyInstance } from 'fastify';
import type { AppEnv } from '../env.js';
import { isGoogleAuthConfigured, isR2Configured } from '../env.js';

export async function registerHealthRoutes(app: FastifyInstance, env: AppEnv) {
  app.get('/health', async () => ({
    status: 'ok',
    service: 'dropcode-api',
    timestamp: new Date().toISOString(),
    configured: {
      database: Boolean(env.DATABASE_URL),
      googleAuth: isGoogleAuthConfigured(env),
      r2: isR2Configured(env),
    },
  }));
}
