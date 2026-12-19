export async function proxyExpressAuthRequest(request, authPath, backendBase) {
  const path = Array.isArray(authPath) ? authPath.join('/') : '';
  const allowedMethods = {
    login: 'POST',
    me: 'GET',
    logout: 'POST',
    'forgot-password': 'POST',
    'reset-password': 'POST',
    google: 'GET',
    'google/callback': 'GET',
    register: 'POST',
  };
  if (!Object.hasOwn(allowedMethods, path) || request.method.toUpperCase() !== allowedMethods[path]) {
    throw new Error('Rute autentikasi Express tidak tersedia.');
  }

  const sourceUrl = new URL(request.url);
  const targetUrl = new URL(
    `/api/auth/${authPath.map((segment) => encodeURIComponent(segment)).join('/')}${sourceUrl.search}`,
    backendBase,
  );
  const headers = new Headers();

  for (const name of ['accept', 'content-type', 'cookie']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const method = request.method.toUpperCase();
  const upstream = await fetch(targetUrl, {
    method,
    headers,
    ...(method === 'GET' || method === 'HEAD' ? {} : { body: await request.arrayBuffer() }),
    redirect: 'manual',
    cache: 'no-store',
  });
  const responseHeaders = new Headers({ 'Cache-Control': 'no-store' });

  for (const name of ['content-type', 'location', 'retry-after', 'www-authenticate']) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  for (const cookie of upstream.headers.getSetCookie()) {
    responseHeaders.append('set-cookie', cookie);
  }

  const responseBody = [204, 205, 304].includes(upstream.status) ? null : upstream.body;
  return new Response(responseBody, { status: upstream.status, headers: responseHeaders });
}
