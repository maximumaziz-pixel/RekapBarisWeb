import { auth } from '../auth';
import { NextResponse } from 'next/server';

export async function requireParticipant() {
  const session = await auth();
  const user = session?.user;
  if (!user?.id) {
    return { user: null, response: NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 }) };
  }
  if (!['PARTICIPANT', 'PESERTA'].includes(user.role)) {
    return { user: null, response: NextResponse.json({ error: 'Halaman ini hanya untuk akun peserta.' }, { status: 403 }) };
  }
  if (!user.isVerified) {
    return { user: null, response: NextResponse.json({ error: 'Akun Anda sedang dalam proses verifikasi oleh Admin.' }, { status: 403 }) };
  }
  return { user, response: null };
}
