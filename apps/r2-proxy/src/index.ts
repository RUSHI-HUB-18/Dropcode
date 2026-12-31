export interface Env {
  R2_BUCKET: R2Bucket;
  DOWNLOAD_TOKEN_SECRET: string;
  WORKER_CALLBACK_SECRET: string;
  API_ORIGIN: string;
}

interface DownloadTokenClaims {
  sessionId: string;
  fileId: string;
  objectKey: string;
  safeFilename: string;
  mimeType: string;
  sizeBytes: number;
  exp: number;
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifyToken(token: string, secret: string): Promise<DownloadTokenClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );

  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    base64UrlToBytes(sigB64),
    new TextEncoder().encode(payloadB64),
  );
  if (!valid) return null;

  const claims = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64))) as DownloadTokenClaims;
  if (typeof claims.exp !== 'number' || claims.exp <= Math.floor(Date.now() / 1000)) {
    return null;
  }
  return claims;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({ status: 'ok', service: 'dropcode-r2-proxy' });
    }

    if (request.method !== 'GET' || !url.pathname.startsWith('/d/')) {
      return new Response('Not Found', { status: 404 });
    }

    const token = url.searchParams.get('token');
    if (!token || !env.DOWNLOAD_TOKEN_SECRET) {
      return new Response('Unauthorized', { status: 401 });
    }

    const claims = await verifyToken(token, env.DOWNLOAD_TOKEN_SECRET);
    if (!claims) {
      return new Response('Invalid or expired download token', { status: 403 });
    }

    const rangeHeader = request.headers.get('range');
    const object = await env.R2_BUCKET.get(
      claims.objectKey,
      rangeHeader ? { range: request.headers } : undefined,
    );
    if (!object) {
      return new Response('File not found or deleted', { status: 404 });
    }

    const headers = new Headers();
    headers.set('Content-Type', claims.mimeType || 'application/octet-stream');
    headers.set('Content-Disposition', `attachment; filename="${claims.safeFilename.replace(/"/g, '_')}"`);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Cache-Control', 'private, no-store');
    headers.set('Accept-Ranges', 'bytes');

    if (!rangeHeader && object.size !== undefined) {
      headers.set('Content-Length', String(object.size));
    }

    // Phase 5 will wire live revocation check & signed completion callback to /internal/downloads/complete.
    if (!rangeHeader && env.API_ORIGIN && env.WORKER_CALLBACK_SECRET) {
      ctx.waitUntil(Promise.resolve());
    }

    return new Response(object.body, {
      status: rangeHeader ? 206 : 200,
      headers,
    });
  },
};
