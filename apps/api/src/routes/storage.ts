import type { FastifyInstance } from 'fastify';
import type { StorageStatusResponse } from '@dropcode/shared';
import type { AppEnv } from '../env.js';
import { isGoogleAuthConfigured, isR2Configured } from '../env.js';

export async function registerStorageRoutes(app: FastifyInstance, env: AppEnv) {
  app.get('/api/storage', async (): Promise<StorageStatusResponse> => {
    const r2Configured = isR2Configured(env);
    // Phase 3 will sum reserved/active R2 transfer bytes from Postgres.
    const usedBytes = 0;

    return {
      googleDrive: {
        configured: isGoogleAuthConfigured(env),
        connected: false,
        status: null,
        email: null,
      },
      r2: {
        configured: r2Configured,
        available: r2Configured && usedBytes < env.R2_GLOBAL_CAP_BYTES,
        usedBytes,
        capBytes: env.R2_GLOBAL_CAP_BYTES,
      },
    };
  });
}
