import { and, eq, inArray, sql } from 'drizzle-orm';
import type { DropCodeDb } from '@dropcode/db';
import { storageConnections, transfers } from '@dropcode/db';
import type { StorageStatusResponse } from '@dropcode/shared';
import type { FastifyInstance } from 'fastify';
import { isGoogleAuthConfigured, isR2Configured, type AppEnv } from '../env.js';
import { recordSecurityEvent } from '../lib/audit.js';
import { decryptSecret, encryptSecret } from '../lib/crypto.js';
import {
  consumeOAuthState,
  createGoogleAuthUrl,
  exchangeGoogleCode,
  fetchGoogleUserInfo,
  getEncryptionKeyForVersion,
  refreshGoogleAccessToken,
} from '../lib/google-oauth.js';
import { getAuthenticatedUser } from '../lib/session.js';

const R2_ACTIVE_STATUSES = ['draft', 'uploading', 'verifying', 'active', 'limit_reached'] as const;

export async function getR2UsedBytes(db: DropCodeDb | null): Promise<number> {
  if (!db) return 0;
  const [row] = await db
    .select({
      used: sql<string>`COALESCE(SUM(GREATEST(${transfers.reservedSizeBytes}, ${transfers.totalSizeBytes})), 0)`,
    })
    .from(transfers)
    .where(and(eq(transfers.provider, 'r2'), inArray(transfers.status, [...R2_ACTIVE_STATUSES])));

  return Number(row?.used ?? 0);
}

export async function registerStorageRoutes(
  app: FastifyInstance,
  env: AppEnv,
  db: DropCodeDb | null,
) {
  const hmacSecret = env.SESSION_SECRET || 'dev-only-hmac-secret';

  app.get('/api/storage', async (request): Promise<StorageStatusResponse> => {
    const r2Configured = isR2Configured(env);
    const usedBytes = await getR2UsedBytes(db);
    const user = await getAuthenticatedUser(db, env, request);

    let driveConnected = false;
    let driveStatus: 'connected' | 'revoked' | 'error' | null = null;
    let driveEmail: string | null = null;

    if (db && user) {
      const [conn] = await db
        .select()
        .from(storageConnections)
        .where(
          and(
            eq(storageConnections.userId, user.id),
            eq(storageConnections.provider, 'google_drive'),
          ),
        )
        .limit(1);

      if (conn) {
        driveStatus = conn.status;
        driveConnected = conn.status === 'connected';
        const meta = conn.providerMetadata as { email?: string } | null;
        driveEmail = typeof meta?.email === 'string' ? meta.email : null;
      }
    }

    return {
      googleDrive: {
        configured: isGoogleAuthConfigured(env),
        connected: driveConnected,
        status: driveStatus,
        email: driveEmail,
      },
      r2: {
        configured: r2Configured,
        available: r2Configured && usedBytes < env.R2_GLOBAL_CAP_BYTES,
        usedBytes,
        capBytes: env.R2_GLOBAL_CAP_BYTES,
      },
    };
  });

  app.post('/api/storage/google/connect', async (request, reply) => {
    if (!db || !isGoogleAuthConfigured(env)) {
      return reply.status(503).send({ error: 'Google Drive OAuth is not configured yet.' });
    }

    const user = await getAuthenticatedUser(db, env, request);
    if (!user) {
      return reply.status(401).send({ error: 'Authentication required' });
    }

    const url = await createGoogleAuthUrl(db, env, {
      flow: 'google_drive',
      redirectUri: env.GOOGLE_DRIVE_REDIRECT_URI,
      userId: user.id,
      redirectPath: '/settings',
    });

    return { url };
  });

  app.get('/api/storage/google/callback', async (request, reply) => {
    if (!db || !isGoogleAuthConfigured(env)) {
      return reply.status(503).send({ error: 'Google Drive OAuth is not configured.' });
    }

    const query = request.query as { code?: string; state?: string; error?: string };
    if (query.error || !query.code || !query.state) {
      return reply.redirect(`${env.APP_ORIGIN}/settings?drive=cancelled`);
    }

    const stateData = await consumeOAuthState(db, env, query.state, 'google_drive');
    if (!stateData || !stateData.userId) {
      return reply.status(400).send({ error: 'Invalid or expired Google Drive OAuth state.' });
    }

    try {
      const tokens = await exchangeGoogleCode(env, {
        code: query.code,
        codeVerifier: stateData.codeVerifier,
        redirectUri: env.GOOGLE_DRIVE_REDIRECT_URI,
      });

      if (!tokens.refresh_token) {
        return reply.redirect(`${env.APP_ORIGIN}/settings?drive=missing_refresh_token`);
      }

      const profile = await fetchGoogleUserInfo(tokens.access_token).catch(() => null);
      const keyVersion = env.ACTIVE_ENCRYPTION_KEY_VERSION;
      const encKey = getEncryptionKeyForVersion(env, keyVersion);
      const encryptedRefreshToken = encryptSecret(tokens.refresh_token, encKey);
      const now = new Date();

      await db
        .insert(storageConnections)
        .values({
          userId: stateData.userId,
          provider: 'google_drive',
          encryptedRefreshToken,
          encryptionKeyVersion: keyVersion,
          providerAccountId: profile?.sub ?? null,
          providerMetadata: { email: profile?.email ?? null, scope: tokens.scope ?? null },
          status: 'connected',
          lastCheckedAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [storageConnections.userId, storageConnections.provider],
          set: {
            encryptedRefreshToken,
            encryptionKeyVersion: keyVersion,
            providerAccountId: profile?.sub ?? null,
            providerMetadata: { email: profile?.email ?? null, scope: tokens.scope ?? null },
            status: 'connected',
            lastCheckedAt: now,
            updatedAt: now,
          },
        });

      await recordSecurityEvent(db, hmacSecret, {
        eventType: 'storage.google_drive_connected',
        userId: stateData.userId,
        request,
      });

      return reply.redirect(`${env.APP_ORIGIN}/settings?drive=connected`);
    } catch (err) {
      app.log.error({ err: err instanceof Error ? err.message : 'drive_oauth_error' }, 'Drive connect callback failed');
      await recordSecurityEvent(db, hmacSecret, {
        eventType: 'storage.google_drive_connect_failed',
        userId: stateData.userId,
        request,
      });
      return reply.redirect(`${env.APP_ORIGIN}/settings?drive=failed`);
    }
  });

  app.delete('/api/storage/google', async (request, reply) => {
    if (!db) return reply.status(503).send({ error: 'Database unavailable' });
    const user = await getAuthenticatedUser(db, env, request);
    if (!user) return reply.status(401).send({ error: 'Authentication required' });

    await db
      .delete(storageConnections)
      .where(
        and(
          eq(storageConnections.userId, user.id),
          eq(storageConnections.provider, 'google_drive'),
        ),
      );

    await recordSecurityEvent(db, hmacSecret, {
      eventType: 'storage.google_drive_disconnected',
      userId: user.id,
      request,
    });

    return { ok: true };
  });

  app.post('/api/storage/google/test', async (request, reply) => {
    if (!db || !isGoogleAuthConfigured(env)) {
      return reply.status(503).send({ error: 'Google Drive is not configured.' });
    }
    const user = await getAuthenticatedUser(db, env, request);
    if (!user) return reply.status(401).send({ error: 'Authentication required' });

    const [conn] = await db
      .select()
      .from(storageConnections)
      .where(
        and(
          eq(storageConnections.userId, user.id),
          eq(storageConnections.provider, 'google_drive'),
        ),
      )
      .limit(1);

    if (!conn) {
      return reply.status(404).send({ connected: false, status: 'not_connected' });
    }

    try {
      const encKey = getEncryptionKeyForVersion(env, conn.encryptionKeyVersion);
      const refreshToken = decryptSecret(conn.encryptedRefreshToken, encKey);
      await refreshGoogleAccessToken(env, refreshToken);

      await db
        .update(storageConnections)
        .set({ status: 'connected', lastCheckedAt: new Date(), updatedAt: new Date() })
        .where(eq(storageConnections.id, conn.id));

      return { connected: true, status: 'connected' };
    } catch {
      await db
        .update(storageConnections)
        .set({ status: 'revoked', lastCheckedAt: new Date(), updatedAt: new Date() })
        .where(eq(storageConnections.id, conn.id));

      return reply.status(401).send({ connected: false, status: 'revoked' });
    }
  });
}
