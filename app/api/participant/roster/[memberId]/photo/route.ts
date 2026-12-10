import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireParticipant } from '@/lib/participant-api';

const rosterDirectory = path.join(process.cwd(), 'uploads', 'private', 'registration-rosters');
const mimeTypes: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ memberId: string }> },
) {
  const { user, response } = await requireParticipant();
  if (response) return response;
  const { memberId } = await params;
  const member = await prisma.registrationMember.findFirst({
    where: { id: memberId, registration: { userId: user!.id } },
    select: { photoKey: true },
  });
  if (!member || !/^[a-f0-9-]+\.(jpg|png|webp)$/.test(member.photoKey)) {
    return NextResponse.json({ error: 'Foto personil tidak ditemukan.' }, { status: 404 });
  }

  const photoPath = path.resolve(rosterDirectory, member.photoKey);
  if (!photoPath.startsWith(`${path.resolve(rosterDirectory)}${path.sep}`)) {
    return NextResponse.json({ error: 'Foto personil tidak ditemukan.' }, { status: 404 });
  }
  try {
    const image = await readFile(photoPath);
    const extension = path.extname(member.photoKey).slice(1);
    return new NextResponse(image, {
      headers: {
        'Content-Type': mimeTypes[extension],
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return NextResponse.json({ error: 'File foto personil tidak ditemukan.' }, { status: 404 });
    }
    console.error('Failed to read participant roster photo:', error);
    return NextResponse.json({ error: 'Foto personil tidak dapat dibuka.' }, { status: 500 });
  }
}
