import { and, count, eq, gte, lt } from 'drizzle-orm';
import type { DropCodeDb } from '@dropcode/db';
import { rateLimitEvents } from '@dropcode/db';
import { hashOpaqueToken } from './crypto.js';

export interface RateLimitRule {
  bucket: string;
  key: string;
  maxRequests: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * PostgreSQL-backed sliding-window rate limiter (no Redis needed in V1).
 */
export async function checkRateLimit(
  db: DropCodeDb | null,
  hmacSecret: string,
  rule: RateLimitRule,
): Promise<RateLimitResult> {
  if (!db) {
    return { allowed: true, remaining: rule.maxRequests, retryAfterSeconds: 0 };
  }

  const keyHash = hashOpaqueToken(`${rule.bucket}:${rule.key}`, hmacSecret);
  const windowStart = new Date(Date.now() - rule.windowSeconds * 1000);

  const [row] = await db
    .select({ total: count() })
    .from(rateLimitEvents)
    .where(
      and(
        eq(rateLimitEvents.bucket, rule.bucket),
        eq(rateLimitEvents.keyHash, keyHash),
        gte(rateLimitEvents.createdAt, windowStart),
      ),
    );

  const currentCount = Number(row?.total ?? 0);
  if (currentCount >= rule.maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: rule.windowSeconds,
    };
  }

  await db.insert(rateLimitEvents).values({
    bucket: rule.bucket,
    keyHash,
  });

  return {
    allowed: true,
    remaining: Math.max(0, rule.maxRequests - currentCount - 1),
    retryAfterSeconds: 0,
  };
}

export async function pruneExpiredRateLimits(
  db: DropCodeDb | null,
  olderThanHours = 24,
): Promise<void> {
  if (!db) return;
  const cutoff = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);
  await db.delete(rateLimitEvents).where(lt(rateLimitEvents.createdAt, cutoff));
}
