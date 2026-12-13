import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function GET(request: NextRequest, { params }: { params: Promise<{ noteId: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Silakan masuk untuk melanjutkan.' }, { status: 401 });
  }
  const judge = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, isVerified: true, isApproved: true, approvalStatus: true },
  });
  if (!judge || judge.role !== 'DEWAN_JURI') {
    return NextResponse.json({ error: 'Akses khusus Dewan Juri.' }, { status: 403 });
  }
  if (!judge.isVerified || !judge.isApproved || judge.approvalStatus !== 'APPROVED' || judge.status !== 'ACTIVE') {
    return NextResponse.json({ error: 'Akun Dewan Juri belum aktif atau belum disetujui.' }, { status: 403 });
  }

  const { noteId } = await params;
  const range = request.headers.get('range');
  const backendBase = process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000';
  try {
    const upstream = await fetch(new URL(
      `/api/juri/voice-notes/${encodeURIComponent(noteId)}/audio`,
      backendBase,
    ), {
      headers: {
        cookie: request.headers.get('cookie') || '',
        ...(range ? { range } : {}),
      },
      cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of [
      'accept-ranges',
      'content-disposition',
      'content-length',
      'content-range',
      'content-type',
      'x-content-type-options',
    ]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    console.error('Judge voice note audio service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan pemutaran voice note koreksian tidak dapat dijangkau.' }, { status: 502 });
  }
}
