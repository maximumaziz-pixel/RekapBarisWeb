import { NextRequest, NextResponse } from 'next/server';
import { requireParticipant } from '@/lib/participant-api';

export const runtime = 'nodejs';
const maxBodyBytes = 32 * 1024 * 1024;

async function readBoundedBody(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { response } = await requireParticipant();
  if (response) return response;
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > maxBodyBytes) {
    return NextResponse.json({ error: 'Ukuran seluruh berkas pendaftaran maksimal 32 MB.' }, { status: 413 });
  }
  if (!request.body) {
    return NextResponse.json({ error: 'Data pendaftaran tidak tersedia.' }, { status: 400 });
  }
  const body = await readBoundedBody(request);
  if (!body) return NextResponse.json({ error: 'Ukuran seluruh berkas pendaftaran maksimal 32 MB.' }, { status: 413 });

  const { eventId } = await params;
  const backendBase = process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000';
  try {
    const upstream = await fetch(new URL(`/api/events/${encodeURIComponent(eventId)}/register`, backendBase), {
      method: 'POST',
      headers: {
        cookie: request.headers.get('cookie') || '',
        'content-type': request.headers.get('content-type') || 'multipart/form-data',
      },
      body,
      cache: 'no-store',
    });
    const responseBody = await upstream.arrayBuffer();
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    return new NextResponse(responseBody, { status: upstream.status, headers });
  } catch (error) {
    console.error('Participant event registration service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan pendaftaran event tidak dapat dijangkau.' }, { status: 502 });
  }
}
