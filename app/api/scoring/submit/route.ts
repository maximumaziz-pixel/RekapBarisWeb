import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST() {
  return NextResponse.json({
    error: 'Endpoint penilaian lama sudah dinonaktifkan. Gunakan formulir penilaian Juri untuk submission event.'
  }, { status: 410 });
}
