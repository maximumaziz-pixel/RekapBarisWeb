import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function GET(request, { params }) {
  const { registrationId } = await params;
  try {
    const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';
    const upstream = await fetch(new URL(
      `/api/participant/assessment-history/${encodeURIComponent(registrationId)}`,
      backendBase,
    ), {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express participant assessment history service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan riwayat nilai tidak dapat dijangkau.' }, { status: 502 });
  }
}
