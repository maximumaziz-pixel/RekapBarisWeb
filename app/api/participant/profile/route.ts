import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

async function relay(request: Request, method: 'GET' | 'PATCH') {
  try {
    const upstream = await fetch(new URL('/api/participant/profile', process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000'), {
      method,
      headers: {
        cookie: request.headers.get('cookie') || '',
        ...(method === 'PATCH' ? { 'content-type': request.headers.get('content-type') || 'application/json' } : {}),
      },
      ...(method === 'PATCH' ? { body: await request.arrayBuffer() } : {}),
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express participant profile service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan profil peserta tidak dapat dijangkau.' }, { status: 502 });
  }
}

export function GET(request: Request) {
  return relay(request, 'GET');
}

export function PATCH(request: Request) {
  return relay(request, 'PATCH');
}
