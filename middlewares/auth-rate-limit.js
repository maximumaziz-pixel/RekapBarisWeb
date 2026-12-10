const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_BUCKETS = 10000;
const buckets = new Map();
let requestCount = 0;

function bucketKeys(request, scope) {
  const keys = [`${scope}:ip:${request.ip || request.socket.remoteAddress || 'unknown'}`];
  const identifier = request.body?.identifier;
  if (typeof identifier === 'string' && identifier.trim()) {
    keys.push(`${scope}:identifier:${identifier.trim().toLowerCase()}`);
  }
  return keys;
}

function cleanExpiredBuckets(now) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  while (buckets.size > MAX_BUCKETS) buckets.delete(buckets.keys().next().value);
}

export function createAuthRateLimit({ scope = 'auth', maxAttempts = MAX_ATTEMPTS, windowMs = WINDOW_MS } = {}) {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || !Number.isInteger(windowMs) || windowMs < 1) {
    throw new TypeError('Konfigurasi rate limit tidak valid.');
  }

  return (request, response, next) => {
    const now = Date.now();
    requestCount += 1;
    if (requestCount % 100 === 0) cleanExpiredBuckets(now);

    const keys = bucketKeys(request, scope);
    const blockedBucket = keys
      .map((key) => buckets.get(key))
      .find((bucket) => bucket && bucket.resetAt > now && bucket.count >= maxAttempts);

    if (blockedBucket) {
      const retryAfterSeconds = Math.max(1, Math.ceil((blockedBucket.resetAt - now) / 1000));
      response.set('Retry-After', String(retryAfterSeconds));
      return response.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Banyak percobaan. Coba lagi setelah beberapa menit.',
          retryAfterSeconds,
        },
      });
    }

    for (const key of keys) {
      const bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= now) buckets.set(key, { count: 1, resetAt: now + windowMs });
      else bucket.count += 1;
    }

    if (buckets.size > MAX_BUCKETS) cleanExpiredBuckets(now);
    return next();
  };
}

export const loginRateLimit = createAuthRateLimit({ scope: 'login' });
export const forgotPasswordRateLimit = createAuthRateLimit({ scope: 'forgot-password' });
export const resetPasswordRateLimit = createAuthRateLimit({ scope: 'reset-password' });