import { createHmac, timingSafeEqual } from 'node:crypto';

const SESSION_ISSUER = 'rekapbaris.com';
const MAX_TOKEN_LENGTH = 8192;
const DEFAULT_SESSION_MAX_AGE = 7 * 24 * 60 * 60;

function configuredSecrets(secret) {
  const secrets = (Array.isArray(secret) ? secret : [secret])
    .filter((value) => typeof value === 'string' && value.length >= 32);
  if (!secrets.length) {
    throw new Error('JWT_SECRET harus berisi minimal 32 karakter untuk sesi Rekap Baris.');
  }
  return secrets;
}

/**
 * @param {Record<string, unknown> | undefined} token
 * @param {string | string[]} secret
 * @param {number} [maxAge]
 */
export function encodeSharedSessionToken(token, secret, maxAge) {
  if (!token) throw new Error('Token sesi tidak tersedia.');
  const secrets = configuredSecrets(secret);
  const { exp, iat, nbf, iss, ...claims } = token;
  const issuedAt = Math.floor(Date.now() / 1000);
  const lifetime = typeof maxAge === 'number' && Number.isSafeInteger(maxAge) && maxAge > 0
    ? maxAge
    : DEFAULT_SESSION_MAX_AGE;
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    ...claims,
    iat: issuedAt,
    exp: issuedAt + lifetime,
    iss: SESSION_ISSUER,
  })).toString('base64url');
  const unsignedToken = `${header}.${payload}`;
  const signature = createHmac('sha256', secrets[0]).update(unsignedToken).digest('base64url');
  return `${unsignedToken}.${signature}`;
}

/**
 * @param {string | undefined} token
 * @param {string | string[]} secret
 * @returns {Record<string, unknown> | null}
 */
export function decodeSharedSessionToken(token, secret) {
  if (!token || token.length > MAX_TOKEN_LENGTH) return null;
  const [encodedHeader, encodedPayload, encodedSignature, ...extraParts] = token.split('.');
  if (!encodedHeader || !encodedPayload || !encodedSignature || extraParts.length) return null;

  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!header || typeof header !== 'object' || header.alg !== 'HS256'
    || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null;

  const now = Math.floor(Date.now() / 1000);
  if (payload.iss !== SESSION_ISSUER || typeof payload.exp !== 'number' || payload.exp <= now
    || ('nbf' in payload && (typeof payload.nbf !== 'number' || payload.nbf > now))) return null;

  const actualSignature = Buffer.from(encodedSignature, 'base64url');
  const unsignedToken = `${encodedHeader}.${encodedPayload}`;
  for (const value of configuredSecrets(secret)) {
    const expectedSignature = createHmac('sha256', value).update(unsignedToken).digest();
    if (actualSignature.length === expectedSignature.length
      && timingSafeEqual(actualSignature, expectedSignature)) return payload;
  }
  return null;
}