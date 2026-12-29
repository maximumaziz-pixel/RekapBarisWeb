import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
const maxRequestBytes = 32 * 1024 * 1024;

async function readBoundedBody(request: Request, maxBytes = maxRequestBytes) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}

export async function POST(request: Request, { params }: { params: Promise<{ registrationId: string }> }) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > maxRequestBytes) {
    return NextResponse.json({ error: 'Ukuran seluruh data personil maksimal 32 MB.' }, { status: 413 });
  }
  const contentType = request.headers.get('content-type');
  if (!contentType?.toLowerCase().startsWith('multipart/form-data;')) {
    return NextResponse.json({ error: 'Format data personil tidak valid.' }, { status: 400 });
  }
  const body = await readBoundedBody(request);
  if (!body) {
    return NextResponse.json({ error: 'Ukuran seluruh data personil maksimal 32 MB.' }, { status: 413 });
  }
  const { registrationId } = await params;
  try {
    const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';
    const upstream = await fetch(new URL(
      `/api/participant/registrations/${encodeURIComponent(registrationId)}/roster`,
      backendBase,
    ), {
      method: 'POST',
      headers: {
        cookie: request.headers.get('cookie') || '',
        'content-type': contentType,
      },
      body,
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const responseContentType = upstream.headers.get('content-type');
    if (responseContentType) headers.set('Content-Type', responseContentType);
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express participant roster service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan daftar personil tidak dapat dijangkau.' }, { status: 502 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ registrationId: string }> }) {
  const maxDraftBytes = 128 * 1024;
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > maxDraftBytes) {
    return NextResponse.json({ error: 'Ukuran draf data personil terlalu besar.' }, { status: 413 });
  }
  const contentType = request.headers.get('content-type');
  if (!contentType?.toLowerCase().includes('application/json')) {
    return NextResponse.json({ error: 'Format draf data personil tidak valid.' }, { status: 400 });
  }
  const body = await readBoundedBody(request, maxDraftBytes);
  if (!body) {
    return NextResponse.json({ error: 'Ukuran draf data personil terlalu besar.' }, { status: 413 });
  }
  const { registrationId } = await params;
  try {
    const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';
    const upstream = await fetch(new URL(
      `/api/participant/registrations/${encodeURIComponent(registrationId)}/roster`,
      backendBase,
    ), {
      method: 'PATCH',
      headers: {
        cookie: request.headers.get('cookie') || '',
        'content-type': 'application/json',
      },
      body,
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const responseContentType = upstream.headers.get('content-type');
    if (responseContentType) headers.set('Content-Type', responseContentType);
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
  } catch (error) {
    console.error('Express participant roster service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan daftar personil tidak dapat dijangkau.' }, { status: 502 });
  }
}
