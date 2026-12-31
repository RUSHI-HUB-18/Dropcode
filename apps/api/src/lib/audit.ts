import type { DropCodeDb } from '@dropcode/db';
import { securityEvents } from '@dropcode/db';
import type { FastifyRequest } from 'fastify';
import { hashOpaqueToken } from './crypto.js';

export interface AuditEventInput {
  eventType: string;
  userId?: string | null;
  transferId?: string | null;
  request?: FastifyRequest;
  metadata?: Record<string, unknown>;
}

const REDACTED_KEYS = new Set([
  'pin',
  'pinHash',
  'accessCode',
  'access_code',
  'token',
  'refreshToken',
  'refresh_token',
  'clientSecret',
  'authorization',
  'cookie',
]);

function scrubMetadata(input: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!input) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.has(key)) continue;
    clean[key] = value;
  }
  return clean;
}

export async function recordSecurityEvent(
  db: DropCodeDb | null,
  hmacSecret: string,
  input: AuditEventInput,
): Promise<void> {
  if (!db) return;

  const ip = input.request?.ip;
  const userAgent = input.request?.headers['user-agent'];

  try {
    await db.insert(securityEvents).values({
      userId: input.userId ?? null,
      transferId: input.transferId ?? null,
      eventType: input.eventType,
      ipHash: ip ? hashOpaqueToken(ip, hmacSecret) : null,
      userAgentHash:
        typeof userAgent === 'string' && userAgent.length > 0
          ? hashOpaqueToken(userAgent, hmacSecret)
          : null,
      metadata: scrubMetadata(input.metadata),
    });
  } catch (err) {
    // Audit failures should never crash user-facing requests, but should be visible in server logs.
    console.error('[audit] failed to write security_events row:', err instanceof Error ? err.message : err);
  }
}
