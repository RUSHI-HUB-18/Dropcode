import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import type { DropCodeDb } from '@dropcode/db';
import { oauthStates } from '@dropcode/db';
import type { AppEnv } from '../env.js';
import { decryptSecret, encryptSecret, hashOpaqueToken } from './crypto.js';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export const LOGIN_SCOPES = ['openid', 'email', 'profile'] as const;
export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file', 'email'] as const;

export type OAuthFlow = 'login' | 'google_drive';

export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  token_type: string;
  id_token?: string;
}

export interface GoogleUserInfo {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

export function generatePkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

function getActiveEncryptionKey(env: AppEnv): string {
  if (env.ENCRYPTION_KEY_V1 && env.ENCRYPTION_KEY_V1.length === 64) {
    return env.ENCRYPTION_KEY_V1;
  }
  // Deterministic dev-only fallback key derived from SESSION_SECRET or static label.
  // Production startup enforces ENCRYPTION_KEY_V1 in env.ts.
  return createHash('sha256')
    .update(env.SESSION_SECRET || 'dropcode-dev-only-encryption-key')
    .digest('hex');
}

export async function createGoogleAuthUrl(
  db: DropCodeDb,
  env: AppEnv,
  options: {
    flow: OAuthFlow;
    redirectUri: string;
    userId?: string;
    redirectPath?: string;
  },
): Promise<string> {
  const state = randomBytes(24).toString('base64url');
  const stateHash = hashOpaqueToken(state, env.SESSION_SECRET || 'dev-only-state-secret');
  const { verifier, challenge } = generatePkcePair();
  const encKey = getActiveEncryptionKey(env);
  const codeVerifierEncrypted = encryptSecret(verifier, encKey);

  await db.insert(oauthStates).values({
    stateHash,
    flow: options.flow,
    userId: options.userId ?? null,
    codeVerifierEncrypted,
    redirectPath: options.redirectPath ?? '/dashboard',
    expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
  });

  const scopes = options.flow === 'login' ? LOGIN_SCOPES : DRIVE_SCOPES;
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: options.redirectUri,
    response_type: 'code',
    scope: scopes.join(' '),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    include_granted_scopes: 'false',
  });

  if (options.flow === 'google_drive') {
    params.set('access_type', 'offline');
    params.set('prompt', 'consent');
  } else {
    params.set('prompt', 'select_account');
  }

  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

export async function consumeOAuthState(
  db: DropCodeDb,
  env: AppEnv,
  state: string,
  expectedFlow: OAuthFlow,
): Promise<{ userId: string | null; codeVerifier: string; redirectPath: string } | null> {
  const stateHash = hashOpaqueToken(state, env.SESSION_SECRET || 'dev-only-state-secret');
  const now = new Date();

  const [row] = await db
    .delete(oauthStates)
    .where(
      and(
        eq(oauthStates.stateHash, stateHash),
        eq(oauthStates.flow, expectedFlow),
        gt(oauthStates.expiresAt, now),
      ),
    )
    .returning();

  if (!row) return null;

  const encKey = getActiveEncryptionKey(env);
  return {
    userId: row.userId,
    codeVerifier: decryptSecret(row.codeVerifierEncrypted, encKey),
    redirectPath: row.redirectPath,
  };
}

export async function exchangeGoogleCode(
  env: AppEnv,
  input: { code: string; codeVerifier: string; redirectUri: string },
): Promise<GoogleTokenResponse> {
  const body = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    code: input.code,
    code_verifier: input.codeVerifier,
    redirect_uri: input.redirectUri,
    grant_type: 'authorization_code',
  });

  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!res.ok) {
    throw new Error(`Google token exchange failed with status ${res.status}`);
  }
  return (await res.json()) as GoogleTokenResponse;
}

export async function refreshGoogleAccessToken(
  env: AppEnv,
  refreshToken: string,
): Promise<GoogleTokenResponse> {
  const body = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!res.ok) {
    throw new Error(`Google token refresh failed with status ${res.status}`);
  }
  return (await res.json()) as GoogleTokenResponse;
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const res = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error(`Google userinfo fetch failed with status ${res.status}`);
  }
  return (await res.json()) as GoogleUserInfo;
}

export function getEncryptionKeyForVersion(env: AppEnv, version: number): string {
  if (version === 1) {
    return getActiveEncryptionKey(env);
  }
  throw new Error(`Unsupported encryption key version: ${version}`);
}
