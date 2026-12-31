import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatAccessCode,
  generateAccessCode,
  isValidAccessCodeFormat,
  normalizeAccessCode,
} from './access-code.js';
import { sanitizeFilename } from './filename.js';
import { createTransferSchema, numericPinSchema } from './schemas.js';
import { LIMITS } from './constants.js';

test('generateAccessCode creates 80-bit formatted Crockford Base32 code', () => {
  const code = generateAccessCode();
  assert.match(code, /^DC-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.equal(isValidAccessCodeFormat(code), true);
  assert.notEqual(code, generateAccessCode());
});

test('normalizeAccessCode accepts lowercase, spaces, omitted prefix, and Crockford aliases', () => {
  const normalized = normalizeAccessCode('dc 7k4m-92qx-4b8p-oilw');
  assert.equal(normalized, '7K4M92QX4B8P011W');
  assert.equal(formatAccessCode(normalized), 'DC-7K4M-92QX-4B8P-011W');
  assert.equal(normalizeAccessCode('7K4M92QX4B8P011W'), '7K4M92QX4B8P011W');
  assert.equal(normalizeAccessCode('DRP-8492'), null);
});

test('sanitizeFilename blocks path traversal and control characters', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeFilename('C:\\temp\\hello\nworld?.txt'), 'hello_world_.txt');
  assert.equal(sanitizeFilename('...hidden'), 'hidden');
  assert.equal(sanitizeFilename('///'), 'file');
});

test('numericPinSchema enforces 4-8 digits only', () => {
  assert.equal(numericPinSchema.safeParse('1234').success, true);
  assert.equal(numericPinSchema.safeParse('12345678').success, true);
  assert.equal(numericPinSchema.safeParse('123').success, false);
  assert.equal(numericPinSchema.safeParse('12a4').success, false);
});

test('createTransferSchema rejects transfers above 5 GB or missing PIN when enabled', () => {
  const overSize = createTransferSchema.safeParse({
    provider: 'r2',
    receiverLimit: 2,
    files: [{ originalFilename: 'big.bin', sizeBytes: LIMITS.MAX_TRANSFER_BYTES + 1 }],
  });
  assert.equal(overSize.success, false);

  const missingPin = createTransferSchema.safeParse({
    provider: 'r2',
    pinEnabled: true,
    noLimit: true,
    files: [{ originalFilename: 'ok.pdf', sizeBytes: 1024 }],
  });
  assert.equal(missingPin.success, false);

  const valid = createTransferSchema.safeParse({
    provider: 'google_drive',
    pinEnabled: true,
    pin: '4829',
    receiverLimit: 3,
    files: [{ originalFilename: 'ok.pdf', sizeBytes: 1024 }],
  });
  assert.equal(valid.success, true);
});
