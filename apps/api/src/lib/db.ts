import { createDb } from '@dropcode/db';
import type { AppEnv } from '../env.js';

export type DbHandle = ReturnType<typeof createDb>;

export function initDatabase(env: AppEnv): DbHandle | null {
  if (!env.DATABASE_URL) {
    return null;
  }
  return createDb(env.DATABASE_URL);
}
