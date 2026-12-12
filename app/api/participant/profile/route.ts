import bcrypt from 'bcryptjs';
import { scrypt, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireParticipant } from '@/lib/participant-api';
import { normalizeIndonesianPhone, getIndonesianPhoneLookupVariants } from '@/utils/phone.js';

async function matchesPassword(password: string, stored: string) {
  if (stored.startsWith('$2')) return bcrypt.compare(password, stored);
  const [algorithm, saltValue, keyValue] = stored.split('$');
  if (algorithm !== 'scrypt' || !saltValue || !keyValue) return false;
  const salt = Buffer.from(saltValue, 'base64url');
  const expected = Buffer.from(keyValue, 'base64url');
  if (salt.length !== 16 || expected.length !== 64) return false;
  const actual = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, expected.length, (error, key) => error ? reject(error) : resolve(key));
  });
  return timingSafeEqual(actual, expected);
}

export async function GET() {
  const { user, response } = await requireParticipant();
  if (response) return response;
  const profile = await prisma.user.findUnique({
    where: { id: user!.id },
    select: { name: true, email: true, phone: true, institution: true, image: true, avatarUrl: true, password: true, passwordHash: true },
  });
  if (!profile) return NextResponse.json({ error: 'Profil tidak ditemukan.' }, { status: 404 });
  const { password, passwordHash, ...publicProfile } = profile;
  return NextResponse.json({ profile: { ...publicProfile, hasPassword: Boolean(password || passwordHash) } });
}

export async function PATCH(request: NextRequest) {
  const { user, response } = await requireParticipant();
  if (response) return response;
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(8).max(30),
    institution: z.string().trim().max(120).optional().default(''),
    currentPassword: z.string().max(128).optional().default(''),
    newPassword: z.string().max(128).optional().default(''),
  }).superRefine((value, context) => {
    if (value.newPassword && (value.newPassword.length < 8
      || !/[A-Za-z]/.test(value.newPassword)
      || !/\d/.test(value.newPassword)
      || !/[^A-Za-z0-9\s]/.test(value.newPassword))) {
      context.addIssue({ code: 'custom', path: ['newPassword'], message: 'Password baru harus mengandung huruf, angka, dan simbol (minimal 8 karakter).' });
    }
  });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Data profil tidak valid.' }, { status: 400 });
  }

  let phone: string;
  try {
    phone = normalizeIndonesianPhone(parsed.data.phone);
  } catch {
    return NextResponse.json({ error: 'Nomor WhatsApp Indonesia tidak valid.' }, { status: 400 });
  }

  const current = await prisma.user.findUnique({
    where: { id: user!.id },
    select: { password: true, passwordHash: true },
  });
  if (!current) return NextResponse.json({ error: 'Profil tidak ditemukan.' }, { status: 404 });
  const storedPassword = current.password || current.passwordHash;
  if (parsed.data.newPassword && storedPassword
    && (!parsed.data.currentPassword || !await matchesPassword(parsed.data.currentPassword, storedPassword))) {
    return NextResponse.json({ error: 'Password saat ini tidak sesuai.' }, { status: 403 });
  }
  const duplicatePhone = await prisma.user.findFirst({
    where: { id: { not: user!.id }, phone: { in: getIndonesianPhoneLookupVariants(phone) } },
    select: { id: true },
  });
  if (duplicatePhone) return NextResponse.json({ error: 'Nomor WhatsApp sudah digunakan akun lain.' }, { status: 409 });

  const nextPassword = parsed.data.newPassword ? await bcrypt.hash(parsed.data.newPassword, 12) : undefined;
  const profile = await prisma.user.update({
    where: { id: user!.id },
    data: {
      name: parsed.data.name,
      phone,
      institution: parsed.data.institution || null,
      ...(nextPassword ? { password: nextPassword, passwordHash: nextPassword, authVersion: { increment: 1 } } : {}),
    },
    select: { name: true, email: true, phone: true, institution: true, image: true, avatarUrl: true },
  });
  return NextResponse.json({ profile: { ...profile, hasPassword: Boolean(nextPassword || storedPassword) }, message: 'Profil berhasil diperbarui.' });
}
