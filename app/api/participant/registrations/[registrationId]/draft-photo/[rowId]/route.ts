import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ registrationId: string; rowId: string }> },
) {
  const { registrationId, rowId } = await params;
  const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';

  try {
    const upstream = await fetch(new URL(
      `/api/participant/registrations/${encodeURIComponent(registrationId)}/draft-photo/${encodeURIComponent(rowId)}`,
      backendBase,
    ), {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Participant draft-photo lookup could not be reached:', error);
    return NextResponse.json({ error: 'Layanan foto draf tidak dapat dijangkau.' }, { status: 502 });
  }
}
