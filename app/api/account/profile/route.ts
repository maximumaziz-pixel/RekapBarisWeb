import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const upstream = await fetch(new URL('/api/profile', process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000'), {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express profile service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan profil tidak dapat dijangkau.' }, { status: 502 });
  }
}

export async function PATCH(request: Request) {
  try {
    const upstream = await fetch(new URL('/api/profile', process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000'), {
      method: 'PATCH',
      headers: {
        cookie: request.headers.get('cookie') || '',
        'content-type': request.headers.get('content-type') || 'application/json',
      },
      body: await request.arrayBuffer(),
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express profile service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan profil tidak dapat dijangkau.' }, { status: 502 });
  }
}
