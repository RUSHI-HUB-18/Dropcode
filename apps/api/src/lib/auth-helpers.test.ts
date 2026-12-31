import assert from 'node:assert/strict';
import test from 'node:test';
import { generatePkcePair } from './google-oauth.js';
import { sanitizeRedirectPath } from './session.js';

test('generatePkcePair generates unique URL-safe verifier and challenge', () => {
  const pair1 = generatePkcePair();
  const pair2 = generatePkcePair();
  assert.ok(pair1.verifier.length >= 43);
  assert.ok(pair1.challenge.length >= 43);
  assert.notEqual(pair1.verifier, pair1.challenge);
  assert.notEqual(pair1.verifier, pair2.verifier);
});

test('sanitizeRedirectPath blocks open redirects', () => {
  assert.equal(sanitizeRedirectPath('/dashboard'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/settings?drive=connected'), '/settings?drive=connected');
  assert.equal(sanitizeRedirectPath('https://evil.example'), '/dashboard');
  assert.equal(sanitizeRedirectPath('//evil.example'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/\\evil'), '/dashboard');
  assert.equal(sanitizeRedirectPath(undefined, '/upload'), '/upload');
});
