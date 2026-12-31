import { z } from 'zod';
import { LIMITS } from '@dropcode/shared';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ORIGIN: z.string().url().default('http://localhost:3000'),
  API_ORIGIN: z.string().url().default('http://localhost:4000'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_HOST: z.string().default('0.0.0.0'),

  DATABASE_URL: z.string().optional().default(''),

  SESSION_SECRET: z.string().optional().default(''),
  ACCESS_CODE_HMAC_SECRET: z.string().optional().default(''),
  ENCRYPTION_KEY_V1: z.string().optional().default(''),
  ACTIVE_ENCRYPTION_KEY_VERSION: z.coerce.number().int().min(1).default(1),
  DOWNLOAD_TOKEN_SECRET: z.string().optional().default(''),
  WORKER_CALLBACK_SECRET: z.string().optional().default(''),

  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_AUTH_REDIRECT_URI: z
    .string()
    .optional()
    .default('http://localhost:4000/auth/google/callback'),
  GOOGLE_DRIVE_REDIRECT_URI: z
    .string()
    .optional()
    .default('http://localhost:4000/api/storage/google/callback'),

  R2_ACCOUNT_ID: z.string().optional().default(''),
  R2_ACCESS_KEY_ID: z.string().optional().default(''),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(''),
  R2_BUCKET_NAME: z.string().optional().default('dropcode-transfers'),
  R2_PUBLIC_PROXY_URL: z.string().optional().default('http://localhost:8787'),

  MAX_TRANSFER_BYTES: z.coerce.number().int().positive().default(LIMITS.MAX_TRANSFER_BYTES),
  MAX_FILES_PER_TRANSFER: z.coerce.number().int().positive().default(LIMITS.MAX_FILES_PER_TRANSFER),
  R2_GLOBAL_CAP_BYTES: z.coerce.number().int().positive().default(LIMITS.R2_GLOBAL_CAP_BYTES),
  MAX_CONCURRENT_STREAMS_PER_TRANSFER: z.coerce
    .number()
    .int()
    .positive()
    .default(LIMITS.MAX_CONCURRENT_STREAMS_PER_TRANSFER),
  MAX_CONCURRENT_DRIVE_STREAMS_GLOBAL: z.coerce
    .number()
    .int()
    .positive()
    .default(LIMITS.MAX_CONCURRENT_DRIVE_STREAMS_GLOBAL),
  NO_LIMIT_DAILY_DOWNLOAD_CAP: z.coerce
    .number()
    .int()
    .positive()
    .default(LIMITS.NO_LIMIT_DAILY_DOWNLOAD_CAP),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.parse(raw);

  if (parsed.NODE_ENV === 'production') {
    const requiredInProd: Array<keyof AppEnv> = [
      'DATABASE_URL',
      'SESSION_SECRET',
      'ACCESS_CODE_HMAC_SECRET',
      'ENCRYPTION_KEY_V1',
      'DOWNLOAD_TOKEN_SECRET',
      'WORKER_CALLBACK_SECRET',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
    ];
    for (const key of requiredInProd) {
      if (!parsed[key]) {
        throw new Error(`Missing required production environment variable: ${key}`);
      }
    }
  }

  return parsed;
}

export function isGoogleAuthConfigured(env: AppEnv): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function isR2Configured(env: AppEnv): boolean {
  return Boolean(env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET_NAME);
}
