import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const backendUrl = new URL('/api/account/profile/photo', process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000');
  backendUrl.search = request.nextUrl.search;
  try {
    const upstream = await fetch(backendUrl, {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['content-type', 'x-content-type-options']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express account profile photo service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan foto profil tidak dapat dijangkau.' }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const file = (await request.formData()).get('photo');
    if (!(file instanceof File) || !file.size || !file.type) {
      return NextResponse.json({ error: 'Pilih foto profil sebelum mengunggah.' }, { status: 400 });
    }
    const upstream = await fetch(new URL('/api/profile/photo', process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000'), {
      method: 'POST',
      headers: {
        cookie: request.headers.get('cookie') || '',
        'content-type': file.type,
      },
      body: await file.arrayBuffer(),
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express profile photo service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan foto profil tidak dapat dijangkau.' }, { status: 502 });
  }
}
