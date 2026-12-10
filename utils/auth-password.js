import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';

export const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
const BCRYPT_ROUNDS = 12;

export function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

export function hashResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function verifyResetToken(token, tokenHash) {
  if (typeof token !== 'string' || typeof tokenHash !== 'string') return false;
  if (!/^[a-f\d]{64}$/i.test(tokenHash)) return false;

  return timingSafeEqual(
    Buffer.from(hashResetToken(token), 'hex'),
    Buffer.from(tokenHash, 'hex'),
  );
}

export function createPasswordResetToken(method) {
  if (method !== 'email' && method !== 'whatsapp') {
    throw new TypeError('Metode reset password tidak valid.');
  }

  const token = method === 'whatsapp'
    ? String(randomInt(0, 1_000_000)).padStart(6, '0')
    : randomBytes(32).toString('base64url');

  return {
    token,
    tokenHash: hashResetToken(token),
    expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
  };
}