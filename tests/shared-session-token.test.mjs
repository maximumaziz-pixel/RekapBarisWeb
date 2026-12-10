import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { decodeSharedSessionToken, encodeSharedSessionToken } from '../utils/shared-session-token.js';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');
const secret = 'a-shared-session-secret-with-at-least-32-characters';

test('NextAuth session JWTs are verifiable by the Express session verifier', () => {
  const token = encodeSharedSessionToken({
    sub: 'user-1',
    id: 'user-1',
    ver: 4,
    iss: 'previous-issuer',
    iat: 1,
    exp: 2,
  }, secret, 60);
  const payload = jwt.verify(token, secret, {
    algorithms: ['HS256'],
    issuer: 'rekapbaris.com',
  });

  assert.equal(payload.sub, 'user-1');
  assert.equal(payload.ver, 4);
  assert.ok(payload.exp > Math.floor(Date.now() / 1000));
});

test('Express session JWTs can be decoded by NextAuth', () => {
  const token = jwt.sign({ sub: 'user-2', ver: 7 }, secret, {
    expiresIn: '7d',
    issuer: 'rekapbaris.com',
  });

  assert.deepEqual(decodeSharedSessionToken(token, secret), jwt.verify(token, secret, {
    algorithms: ['HS256'],
    issuer: 'rekapbaris.com',
  }));
});

test('invalid signatures, expired tokens, and malformed tokens are rejected', () => {
  const validToken = encodeSharedSessionToken({ sub: 'user-3', ver: 1 }, secret, 60);
  const expiredToken = jwt.sign({ sub: 'user-3', ver: 1 }, secret, {
    expiresIn: -1,
    issuer: 'rekapbaris.com',
  });

  assert.equal(decodeSharedSessionToken(validToken, 'a-different-but-long-enough-secret-value'), null);
  assert.equal(decodeSharedSessionToken(expiredToken, secret), null);
  assert.equal(decodeSharedSessionToken('not-a-jwt', secret), null);
  assert.throws(() => encodeSharedSessionToken({}, 'short-secret'), /minimal 32 karakter/);
});