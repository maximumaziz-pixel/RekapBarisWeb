import { NextRequest, NextResponse } from 'next/server';
import { requireParticipant } from '@/lib/participant-api';

export const runtime = 'nodejs';

export async function GET(request: NextRequest, { params }: { params: Promise<{ registrationId: string }> }) {
  const { response } = await requireParticipant();
  if (response) return response;
  const { registrationId } = await params;
  const backendBase = process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000';

  try {
    const upstream = await fetch(new URL(
      `/api/participant/registrations/${encodeURIComponent(registrationId)}/voice-notes`,
      backendBase
    ), {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store'
    });
    const body = await upstream.arrayBuffer();
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    return new NextResponse(body, { status: upstream.status, headers });
  } catch (error) {
    console.error('Participant voice notes service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan voice note koreksian tidak dapat dijangkau.' }, { status: 502 });
  }
}
