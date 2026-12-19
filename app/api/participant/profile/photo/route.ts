import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

async function relay(upstreamRequest: Request, backendUrl: URL) {
  try {
    const upstream = await fetch(backendUrl, {
      method: upstreamRequest.method,
      headers: {
        cookie: upstreamRequest.headers.get('cookie') || '',
        ...(upstreamRequest.headers.get('content-type')
          ? { 'content-type': upstreamRequest.headers.get('content-type')! }
          : {}),
      },
      ...(upstreamRequest.method === 'POST' ? { body: await upstreamRequest.arrayBuffer() } : {}),
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['content-type', 'x-content-type-options']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express participant profile photo service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan foto profil peserta tidak dapat dijangkau.' }, { status: 502 });
  }
}

export function GET(request: NextRequest) {
  const backendUrl = new URL('/api/participant/profile/photo', process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000');
  backendUrl.search = request.nextUrl.search;
  return relay(request, backendUrl);
}

export function POST(request: NextRequest) {
  const backendUrl = new URL('/api/participant/profile/photo', process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000');
  return relay(request, backendUrl);
}
