import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { normalizeAccessCode } from '@dropcode/shared';

const AES_ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

export function hashOpaqueToken(token: string, secret: string): string {
  return createHmac('sha256', secret).update(token).digest('hex');
}

export function hashAccessCode(rawCode: string, secret: string): string {
  const normalized = normalizeAccessCode(rawCode);
  if (!normalized) {
    throw new Error('Cannot hash invalid access code format');
  }
  return createHmac('sha256', secret).update(normalized).digest('hex');
}

export function deriveKeyBytes(hexKey: string): Buffer {
  const buf = Buffer.from(hexKey, 'hex');
  if (buf.length !== 32) {
    throw new Error('Encryption key must be a 64-character hex string (32 bytes)');
  }
  return buf;
}

/**
 * Encrypts sensitive strings (active access codes, Google Drive refresh tokens)
 * with AES-256-GCM. Returns `iv:authTag:ciphertext` (base64url segments).
 */
export function encryptSecret(plaintext: string, hexKey: string): string {
  const key = deriveKeyBytes(hexKey);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(AES_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecret(payload: string, hexKey: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  const [ivB64, tagB64, dataB64] = parts as [string, string, string];
  const key = deriveKeyBytes(hexKey);
  const decipher = createDecipheriv(AES_ALGORITHM, key, Buffer.from(ivB64, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export async function hashPin(pin: string): Promise<string> {
  return hash(pin, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPin(pinHash: string, candidatePin: string): Promise<boolean> {
  try {
    return await verify(pinHash, candidatePin);
  } catch {
    return false;
  }
}

export function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export interface DownloadTokenClaims {
  sessionId: string;
  fileId: string;
  objectKey: string;
  safeFilename: string;
  mimeType: string;
  sizeBytes: number;
  exp: number;
}

export function signDownloadToken(claims: DownloadTokenClaims, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
