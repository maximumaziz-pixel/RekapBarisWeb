import { NextResponse } from 'next/server';

const backendBase = () => process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';

async function readBoundedBody(request: Request, maxBytes: number) {
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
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

export async function forwardMemberRequest(
  request: Request,
  backendPath: string,
  maxBodyBytes = 64 * 1024,
) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > maxBodyBytes) {
    return NextResponse.json({ error: 'Ukuran permintaan Data Anggota terlalu besar.' }, { status: 413 });
  }

  const body = ['GET', 'HEAD', 'DELETE'].includes(request.method)
    ? undefined
    : await readBoundedBody(request, maxBodyBytes);
  if (body === null) {
    return NextResponse.json({ error: 'Ukuran permintaan Data Anggota terlalu besar.' }, { status: 413 });
  }

  try {
    const upstream = await fetch(new URL(backendPath, backendBase()), {
      method: request.method,
      headers: {
        cookie: request.headers.get('cookie') || '',
        ...(request.headers.get('content-type')
          ? { 'content-type': request.headers.get('content-type')! }
          : {}),
      },
      ...(body ? { body } : {}),
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['content-type', 'x-content-type-options']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    console.error('Express participant members service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan Data Anggota tidak dapat dijangkau.' }, { status: 502 });
  }
}
