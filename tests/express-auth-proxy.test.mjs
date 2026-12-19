import assert from 'node:assert/strict';
import test from 'node:test';
import { proxyExpressAuthRequest } from '../utils/express-auth-proxy.js';

const backendBase = 'http://127.0.0.1:3000';

test('forwards credentials login body and existing Express session cookie', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamRequest;
  globalThis.fetch = async (url, options) => {
    upstreamRequest = { url: String(url), options };
    return new Response(JSON.stringify({ user: { id: 'user-1' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    const request = new Request('http://next.local/api/auth/login?source=web', {
      method: 'POST',
      headers: { cookie: 'rb_session=existing-token', 'content-type': 'application/json' },
      body: JSON.stringify({ identifier: 'person@example.com', password: 'password' }),
    });
    const response = await proxyExpressAuthRequest(request, ['login'], backendBase);

    assert.equal(upstreamRequest.url, 'http://127.0.0.1:3000/api/auth/login?source=web');
    assert.equal(upstreamRequest.options.method, 'POST');
    assert.equal(upstreamRequest.options.headers.get('cookie'), 'rb_session=existing-token');
    assert.deepEqual(JSON.parse(Buffer.from(upstreamRequest.options.body).toString()), {
      identifier: 'person@example.com',
      password: 'password',
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { user: { id: 'user-1' } });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('preserves Google OAuth redirect and every Set-Cookie header without following redirect', async () => {
  const originalFetch = globalThis.fetch;
  let redirectMode;
  globalThis.fetch = async (_url, options) => {
    redirectMode = options.redirect;
    const headers = new Headers({ location: 'https://accounts.google.com/o/oauth2/auth?state=state-1' });
    headers.append('set-cookie', 'rb_oauth=state-token; Path=/api/auth/google; HttpOnly');
    headers.append('set-cookie', 'tracking=1; Path=/');
    return new Response(null, { status: 302, headers });
  };

  try {
    const response = await proxyExpressAuthRequest(
      new Request('http://next.local/api/auth/google'),
      ['google'],
      backendBase,
    );

    assert.equal(redirectMode, 'manual');
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), 'https://accounts.google.com/o/oauth2/auth?state=state-1');
    assert.deepEqual(response.headers.getSetCookie(), [
      'rb_oauth=state-token; Path=/api/auth/google; HttpOnly',
      'tracking=1; Path=/',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects unknown auth paths and methods instead of proxying them', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('Unexpected upstream request');
  };

  try {
    await assert.rejects(
      proxyExpressAuthRequest(new Request('http://next.local/api/auth/../users'), ['..', 'users'], backendBase),
      /Rute autentikasi Express tidak tersedia/,
    );
    await assert.rejects(
      proxyExpressAuthRequest(new Request('http://next.local/api/auth/login'), ['login'], backendBase),
      /Rute autentikasi Express tidak tersedia/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
