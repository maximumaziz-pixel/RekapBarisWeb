import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ registrationId: string }> }) {
  const { registrationId } = await params;
  try {
    const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';
    const upstream = await fetch(new URL(
      `/api/participant/registrations/${encodeURIComponent(registrationId)}/receipt`,
      backendBase,
    ), {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['content-type', 'content-disposition', 'x-content-type-options']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express participant receipt service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan kwitansi tidak dapat dijangkau.' }, { status: 502 });
  }
}
