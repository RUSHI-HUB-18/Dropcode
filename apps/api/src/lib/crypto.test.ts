import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import {
  decryptSecret,
  encryptSecret,
  hashAccessCode,
  hashPin,
  safeEqualHex,
  verifyPin,
} from './crypto.js';

test('encryptSecret and decryptSecret round-trip with AES-256-GCM', () => {
  const key = randomBytes(32).toString('hex');
  const encrypted = encryptSecret('DC-7K4M-92QX-4B8P-N3TW', key);
  assert.notEqual(encrypted, 'DC-7K4M-92QX-4B8P-N3TW');
  assert.equal(decryptSecret(encrypted, key), 'DC-7K4M-92QX-4B8P-N3TW');
});

test('hashAccessCode normalizes case and separators before HMAC', () => {
  const secret = 'test-hmac-secret';
  const h1 = hashAccessCode('DC-7K4M-92QX-4B8P-N3TW', secret);
  const h2 = hashAccessCode('dc 7k4m 92qx 4b8p n3tw', secret);
  assert.equal(safeEqualHex(h1, h2), true);
});

test('hashPin and verifyPin use Argon2id correctly', async () => {
  const hashed = await hashPin('482910');
  assert.match(hashed, /^\$argon2id\$/);
  assert.equal(await verifyPin(hashed, '482910'), true);
  assert.equal(await verifyPin(hashed, '000000'), false);
});
