import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ registrationId: string; fileKey: string }> },
) {
  const { registrationId, fileKey } = await params;
  const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';

  try {
    const upstream = await fetch(new URL(
      `/api/participant/registrations/${encodeURIComponent(registrationId)}/draft-files/${encodeURIComponent(fileKey)}`,
      backendBase,
    ), {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['content-type', 'x-content-type-options']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    console.error('Participant draft-photo service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan foto draf tidak dapat dijangkau.' }, { status: 502 });
  }
}
