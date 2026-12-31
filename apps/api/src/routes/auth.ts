import { eq } from 'drizzle-orm';
import type { DropCodeDb } from '@dropcode/db';
import { users } from '@dropcode/db';
import type { FastifyInstance } from 'fastify';
import { isGoogleAuthConfigured, type AppEnv } from '../env.js';
import { recordSecurityEvent } from '../lib/audit.js';
import {
  consumeOAuthState,
  createGoogleAuthUrl,
  exchangeGoogleCode,
  fetchGoogleUserInfo,
} from '../lib/google-oauth.js';
import { checkRateLimit } from '../lib/rate-limit.js';
import {
  createSession,
  destroySession,
  getAuthenticatedUser,
  sanitizeRedirectPath,
} from '../lib/session.js';

export async function registerAuthRoutes(
  app: FastifyInstance,
  env: AppEnv,
  db: DropCodeDb | null,
) {
  const hmacSecret = env.SESSION_SECRET || 'dev-only-hmac-secret';

  app.get('/auth/google/start', async (request, reply) => {
    if (!db || !isGoogleAuthConfigured(env)) {
      return reply.status(503).send({
        error: 'Google Sign-In is not configured yet (missing DATABASE_URL or Google OAuth credentials).',
      });
    }

    const query = request.query as { redirect?: string };
    const redirectPath = sanitizeRedirectPath(query.redirect, '/dashboard');

    const authUrl = await createGoogleAuthUrl(db, env, {
      flow: 'login',
      redirectUri: env.GOOGLE_AUTH_REDIRECT_URI,
      redirectPath,
    });

    return reply.redirect(authUrl);
  });

  app.get('/auth/google/callback', async (request, reply) => {
    if (!db || !isGoogleAuthConfigured(env)) {
      return reply.status(503).send({ error: 'Google Sign-In is not configured.' });
    }

    const rate = await checkRateLimit(db, hmacSecret, {
      bucket: 'oauth_callback',
      key: request.ip,
      maxRequests: 20,
      windowSeconds: 300,
    });
    if (!rate.allowed) {
      return reply.status(429).send({ error: 'Too many login attempts. Please wait and try again.' });
    }

    const query = request.query as { code?: string; state?: string; error?: string };
    if (query.error || !query.code || !query.state) {
      return reply.redirect(`${env.APP_ORIGIN}/?auth=cancelled`);
    }

    const stateData = await consumeOAuthState(db, env, query.state, 'login');
    if (!stateData) {
      return reply.status(400).send({ error: 'Invalid or expired OAuth state.' });
    }

    try {
      const tokens = await exchangeGoogleCode(env, {
        code: query.code,
        codeVerifier: stateData.codeVerifier,
        redirectUri: env.GOOGLE_AUTH_REDIRECT_URI,
      });

      const profile = await fetchGoogleUserInfo(tokens.access_token);
      if (!profile.sub || !profile.email) {
        return reply.status(400).send({ error: 'Google account did not provide required profile claims.' });
      }

      const [existing] = await db
        .select()
        .from(users)
        .where(eq(users.googleSubjectId, profile.sub))
        .limit(1);

      let userId: string;
      const now = new Date();

      if (existing) {
        userId = existing.id;
        await db
          .update(users)
          .set({
            email: profile.email,
            displayName: profile.name || profile.email,
            avatarUrl: profile.picture ?? null,
            updatedAt: now,
          })
          .where(eq(users.id, existing.id));
      } else {
        const [inserted] = await db
          .insert(users)
          .values({
            googleSubjectId: profile.sub,
            email: profile.email,
            displayName: profile.name || profile.email,
            avatarUrl: profile.picture ?? null,
          })
          .returning({ id: users.id });
        if (!inserted) {
          throw new Error('Failed to insert user record');
        }
        userId = inserted.id;
      }

      await createSession(db, env, userId, reply);
      await recordSecurityEvent(db, hmacSecret, {
        eventType: 'auth.google_login',
        userId,
        request,
      });

      return reply.redirect(`${env.APP_ORIGIN}${stateData.redirectPath}`);
    } catch (err) {
      app.log.error({ err: err instanceof Error ? err.message : 'oauth_error' }, 'Google login callback failed');
      await recordSecurityEvent(db, hmacSecret, {
        eventType: 'auth.google_login_failed',
        request,
      });
      return reply.redirect(`${env.APP_ORIGIN}/?auth=failed`);
    }
  });

  app.post('/auth/logout', async (request, reply) => {
    const user = await getAuthenticatedUser(db, env, request);
    await destroySession(db, env, request, reply);

    if (user) {
      await recordSecurityEvent(db, hmacSecret, {
        eventType: 'auth.logout',
        userId: user.id,
        request,
      });
    }

    return { ok: true };
  });

  app.get('/api/me', async (request, reply) => {
    const user = await getAuthenticatedUser(db, env, request);
    if (!user) {
      return reply.status(401).send({ error: 'Authentication required' });
    }
    return { user };
  });
}
