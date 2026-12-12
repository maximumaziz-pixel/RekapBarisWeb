import QRCode from 'qrcode';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireParticipant } from '@/lib/participant-api';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ registrationId: string }> },
) {
  const { user, response } = await requireParticipant();
  if (response) return response;
  const { registrationId } = await params;
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: registrationId, userId: user!.id },
    select: { reRegistrationQrToken: true, reregisteredAt: true },
  });
  if (!registration?.reRegistrationQrToken || !registration.reregisteredAt) {
    return NextResponse.json({ error: 'QR daftar ulang belum tersedia atau belum terverifikasi.' }, { status: 404 });
  }
  const image = await QRCode.toBuffer(registration.reRegistrationQrToken, {
    type: 'png',
    errorCorrectionLevel: 'H',
    margin: 1,
    width: 360,
  });
  const imageBody = new Uint8Array(image.byteLength);
  imageBody.set(image);
  return new NextResponse(imageBody, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
