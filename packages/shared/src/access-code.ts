import { randomBytes } from 'node:crypto';
import { LIMITS } from './constants.js';

/**
 * Crockford Base32 alphabet (32 unambiguous characters => 5 bits per char).
 * 16 random characters = 80 bits of entropy.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const ALPHABET_SET = new Set(ALPHABET);

export function generateAccessCode(): string {
  const bytes = randomBytes(LIMITS.ACCESS_CODE_RANDOM_LENGTH);
  let raw = '';
  for (let i = 0; i < LIMITS.ACCESS_CODE_RANDOM_LENGTH; i++) {
    const byte = bytes[i] ?? 0;
    // 256 is an exact multiple of 32 (8 * 32), so modulo 32 has zero bias.
    raw += ALPHABET[byte & 31];
  }
  return formatAccessCode(raw);
}

export function formatAccessCode(normalizedBody: string): string {
  const cleaned = normalizedBody.toUpperCase();
  const groups = cleaned.match(/.{1,4}/g) ?? [];
  return `${LIMITS.ACCESS_CODE_PREFIX}-${groups.join('-')}`;
}

/**
 * Normalizes user-typed access codes (case-insensitive, ignores spaces/hyphens,
 * accepts optional DC prefix, maps Crockford lookalikes I/L->1 and O->0).
 * Returns null if the normalized code does not have exactly 16 valid chars.
 */
export function normalizeAccessCode(input: string): string | null {
  let cleaned = input.trim().toUpperCase().replace(/[\s-]+/g, '');
  if (cleaned.startsWith(LIMITS.ACCESS_CODE_PREFIX) && cleaned.length === LIMITS.ACCESS_CODE_RANDOM_LENGTH + 2) {
    cleaned = cleaned.slice(LIMITS.ACCESS_CODE_PREFIX.length);
  }
  if (cleaned.length !== LIMITS.ACCESS_CODE_RANDOM_LENGTH) {
    return null;
  }

  let normalized = '';
  for (const ch of cleaned) {
    const mapped = ch === 'O' ? '0' : ch === 'I' || ch === 'L' ? '1' : ch;
    if (!ALPHABET_SET.has(mapped)) {
      return null;
    }
    normalized += mapped;
  }
  return normalized;
}

export function isValidAccessCodeFormat(input: string): boolean {
  return normalizeAccessCode(input) !== null;
}
