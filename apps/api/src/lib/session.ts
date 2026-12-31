import { randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import type { DropCodeDb } from '@dropcode/db';
import { sessions, users } from '@dropcode/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppEnv } from '../env.js';
import { hashOpaqueToken } from './crypto.js';

export const SESSION_COOKIE_NAME = 'dropcode_session';
const SESSION_TTL_DAYS = 14;

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
}

export async function createSession(
  db: DropCodeDb,
  env: AppEnv,
  userId: string,
  reply: FastifyReply,
): Promise<void> {
  const rawToken = randomBytes(32).toString('base64url');
  const tokenHash = hashOpaqueToken(rawToken, env.SESSION_SECRET || 'dev-only-session-secret');
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
  });

  reply.setCookie(SESSION_COOKIE_NAME, rawToken, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    expires: expiresAt,
  });
}

export async function destroySession(
  db: DropCodeDb | null,
  env: AppEnv,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const rawToken = request.cookies[SESSION_COOKIE_NAME];
  if (db && rawToken) {
    const tokenHash = hashOpaqueToken(rawToken, env.SESSION_SECRET || 'dev-only-session-secret');
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }

  reply.clearCookie(SESSION_COOKIE_NAME, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
  });
}

export async function getAuthenticatedUser(
  db: DropCodeDb | null,
  env: AppEnv,
  request: FastifyRequest,
): Promise<AuthenticatedUser | null> {
  if (!db) return null;
  const rawToken = request.cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = hashOpaqueToken(rawToken, env.SESSION_SECRET || 'dev-only-session-secret');
  const now = new Date();

  const [row] = await db
    .select({
      sessionId: sessions.id,
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  if (!row) return null;

  // Best-effort lastSeenAt update (non-blocking).
  db.update(sessions)
    .set({ lastSeenAt: now })
    .where(eq(sessions.id, row.sessionId))
    .catch(() => {});

  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
  };
}

export function sanitizeRedirectPath(input: unknown, fallback = '/dashboard'): string {
  if (typeof input !== 'string') return fallback;
  if (!input.startsWith('/') || input.startsWith('//') || input.includes('\\')) {
    return fallback;
  }
  return input;
}
