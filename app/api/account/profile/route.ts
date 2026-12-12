import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getIndonesianPhoneLookupVariants, normalizeIndonesianPhone } from '@/utils/phone.js';

export async function PATCH(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(30).optional().default(''),
    institution: z.string().trim().max(120).optional().default(''),
  });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Data profil tidak valid.' }, { status: 400 });
  }
  let phone: string | null = null;
  if (parsed.data.phone) {
    try {
      phone = normalizeIndonesianPhone(parsed.data.phone);
    } catch {
      return NextResponse.json({ error: 'Nomor telepon Indonesia tidak valid.' }, { status: 400 });
    }
    const duplicatePhone = await prisma.user.findFirst({
      where: { id: { not: userId }, phone: { in: getIndonesianPhoneLookupVariants(phone) } },
      select: { id: true },
    });
    if (duplicatePhone) return NextResponse.json({ error: 'Nomor telepon sudah digunakan akun lain.' }, { status: 409 });
  }
  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        name: parsed.data.name,
        phone,
        institution: parsed.data.institution || null,
      },
      select: { name: true, phone: true, institution: true, image: true, avatarUrl: true },
    });
    return NextResponse.json({ user: { ...user, avatarUrl: user.avatarUrl || user.image } });
  } catch (error) {
    console.error('Failed to update account profile:', error);
    return NextResponse.json({ error: 'Profil tidak dapat diperbarui.' }, { status: 500 });
  }
}
