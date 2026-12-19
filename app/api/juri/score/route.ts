import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

function backendUrl(path: string) {
  const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';
  return new URL(path, backendBase);
}

async function relay(upstream: Response) {
  const body = await upstream.arrayBuffer();
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  const contentType = upstream.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);
  return new NextResponse(body, { status: upstream.status, headers });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const eventId = url.searchParams.get('eventId');
  const participantId = url.searchParams.get('participantId');
  const tierId = url.searchParams.get('tierId');
  if (!eventId || !participantId) {
    return NextResponse.json({ error: 'eventId dan participantId wajib diisi.' }, { status: 400 });
  }
  const upstreamPath = `/api/juri/scoring/${encodeURIComponent(eventId)}/${encodeURIComponent(participantId)}`
    + (tierId ? `?tierId=${encodeURIComponent(tierId)}` : '');
  try {
    return await relay(await fetch(backendUrl(upstreamPath), {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store',
    }));
  } catch (error) {
    console.error('Express scoring service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan penilaian tidak dapat dijangkau.' }, { status: 502 });
  }
}

export async function POST(request: Request) {
  let eventId: string;
  let participantId: string;
  let tierId: string;
  let forwardedBody: BodyInit;
  let contentType: string | null = null;
  try {
    if (request.headers.get('content-type')?.includes('multipart/form-data')) {
      const formData = await request.formData();
      const event = formData.get('eventId');
      const participant = formData.get('participantId');
      const tier = formData.get('tierId');
      const scores = formData.get('scores');
      const voiceNote = formData.get('voiceNote');
      if (typeof event !== 'string' || typeof participant !== 'string'
        || typeof tier !== 'string' || !tier || typeof scores !== 'string' || !(voiceNote instanceof File)) {
        return NextResponse.json({ error: 'Data penilaian atau voice note tidak lengkap.' }, { status: 400 });
      }
      eventId = event;
      participantId = participant;
      tierId = tier;
      const forwardedForm = new FormData();
      forwardedForm.set('scores', scores);
      forwardedForm.set('voiceNote', voiceNote, voiceNote.name);
      forwardedBody = forwardedForm;
    } else {
      const body: unknown = await request.json();
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return NextResponse.json({ error: 'Data penilaian tidak valid.' }, { status: 400 });
      }
      const payload = body as Record<string, unknown>;
      if (typeof payload.eventId !== 'string' || typeof payload.participantId !== 'string'
        || typeof payload.tierId !== 'string' || !payload.tierId) {
        return NextResponse.json({ error: 'eventId, participantId, dan tierId wajib diisi.' }, { status: 400 });
      }
      eventId = payload.eventId;
      participantId = payload.participantId;
      tierId = payload.tierId;
      forwardedBody = JSON.stringify({ scores: payload.scores });
      contentType = 'application/json';
    }
  } catch {
    return NextResponse.json({ error: 'Format data penilaian tidak valid.' }, { status: 400 });
  }

  if (!eventId || !participantId || !tierId) {
    return NextResponse.json({ error: 'eventId, participantId, dan tierId wajib diisi.' }, { status: 400 });
  }
  try {
    const upstreamUrl = backendUrl(
      `/api/juri/scoring/${encodeURIComponent(eventId)}/${encodeURIComponent(participantId)}`,
    );
    upstreamUrl.searchParams.set('tierId', tierId);
    const upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        cookie: request.headers.get('cookie') || '',
        ...(contentType ? { 'content-type': contentType } : {}),
      },
      body: forwardedBody,
      cache: 'no-store',
    });
    const response = await relay(upstream);
    if (upstream.ok) revalidatePath('/juri/dashboard');
    return response;
  } catch (error) {
    console.error('Express scoring service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan penilaian tidak dapat dijangkau.' }, { status: 502 });
  }
}
