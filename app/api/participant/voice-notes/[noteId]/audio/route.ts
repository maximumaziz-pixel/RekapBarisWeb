import { NextRequest, NextResponse } from 'next/server';
import { requireParticipant } from '@/lib/participant-api';

export const runtime = 'nodejs';

export async function GET(request: NextRequest, { params }: { params: Promise<{ noteId: string }> }) {
  const { response } = await requireParticipant();
  if (response) return response;
  const { noteId } = await params;
  const download = new URL(request.url).searchParams.get('download') === '1' ? '?download=1' : '';
  const range = request.headers.get('range');
  const backendBase = process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000';

  try {
    const upstream = await fetch(new URL(
      `/api/participant/voice-notes/${encodeURIComponent(noteId)}/audio${download}`,
      backendBase
    ), {
      headers: {
        cookie: request.headers.get('cookie') || '',
        ...(range ? { range } : {})
      },
      cache: 'no-store'
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['accept-ranges', 'content-disposition', 'content-length', 'content-range', 'content-type', 'x-content-type-options']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    console.error('Participant voice note audio service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan pemutaran voice note koreksian tidak dapat dijangkau.' }, { status: 502 });
  }
}
