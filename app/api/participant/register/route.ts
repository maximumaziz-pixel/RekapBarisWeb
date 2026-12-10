import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashPassword } from '../../../../utils/auth-password.js';
import { normalizeIndonesianPhone } from '../../../../utils/phone.js';
import { prisma } from '../../../../lib/prisma';

export const runtime = 'nodejs'; // Registration validates uploaded file signatures with Node buffers.

const windowMs = 15 * 60 * 1000;
const limit = 10;
const maxRequestBytes = 6 * 1024 * 1024;
const attempts = new Map<string, { count: number; resetAt: number }>();
const registrationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128).refine(
    (value) => /[A-Za-z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9\s]/.test(value),
    'Password minimal 8 karakter dan harus mengandung huruf, angka, serta simbol.',
  ),
  phone: z.string().trim().min(8).max(30),
  role: z.enum(['PARTICIPANT', 'ORGANIZER', 'DEWAN_JURI']),
  institution: z.string().trim().max(120).optional().default(''),
  eventName: z.string().trim().max(150).optional().default(''),
});

class RequestTooLargeError extends Error {}

async function boundedFormData(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Data formulir pendaftaran tidak tersedia.');
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxRequestBytes) {
      await reader.cancel();
      throw new RequestTooLargeError();
    }
    chunks.push(Buffer.from(value));
  }
  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  return new Request(request.url, {
    method: 'POST',
    headers,
    body: Buffer.concat(chunks),
  }).formData();
}

function rateLimitKey(request: NextRequest) {
  return request.headers.get('x-real-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown';
}

function rateLimited(request: NextRequest) {
  const now = Date.now();
  for (const [key, bucket] of attempts) {
    if (bucket.resetAt <= now) attempts.delete(key);
  }
  const key = rateLimitKey(request);
  const existing = attempts.get(key);
  if (!existing || existing.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  existing.count += 1;
  return existing.count > limit;
}

function supportedIdentityFile(file: File) {
  if (!file.size || file.size > 5 * 1024 * 1024) return null;
  const extensions: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'application/pdf': 'pdf',
  };
  return extensions[file.type] || null;
}

function validFileSignature(type: string, bytes: Buffer) {
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === 'image/webp') return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (type === 'application/pdf') return bytes.toString('ascii', 0, 5) === '%PDF-';
  return false;
}

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > 6 * 1024 * 1024) {
    return NextResponse.json({ error: 'Ukuran permintaan pendaftaran maksimal 6 MB.' }, { status: 413 });
  }
  if (rateLimited(request)) {
    return NextResponse.json({ error: 'Terlalu banyak permintaan pendaftaran. Silakan coba lagi beberapa saat.' }, { status: 429 });
  }

  let uploadedPath = '';
  try {
    const formData = await boundedFormData(request);
    const parsed = registrationSchema.safeParse({
      name: formData.get('name'),
      email: formData.get('email'),
      password: formData.get('password'),
      phone: formData.get('phone'),
      role: formData.get('role'),
      institution: formData.get('institution') || '',
      eventName: formData.get('eventName') || '',
    });
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Data pendaftaran tidak valid.' }, { status: 400 });
    }

    const input = parsed.data;
    let phone: string;
    try {
      phone = normalizeIndonesianPhone(input.phone);
    } catch {
      return NextResponse.json({ error: 'Nomor WhatsApp Indonesia tidak valid.' }, { status: 400 });
    }
    if (input.role === 'ORGANIZER' && (!input.institution || !input.eventName)) {
      return NextResponse.json({ error: 'Penyelenggara wajib mengisi instansi dan nama event.' }, { status: 400 });
    }
    if (input.role === 'DEWAN_JURI' && !input.institution) {
      return NextResponse.json({ error: 'Dewan Juri wajib mengisi asosiasi atau instansi juri.' }, { status: 400 });
    }

    const identityDocument = formData.get('identityDocument');
    if (!(identityDocument instanceof File)) {
      return NextResponse.json({ error: 'Berkas identitas wajib diunggah.' }, { status: 400 });
    }
    const extension = supportedIdentityFile(identityDocument);
    if (!extension) {
      return NextResponse.json({ error: 'Berkas harus berupa JPG, PNG, WebP, atau PDF maksimal 5 MB.' }, { status: 415 });
    }
    const bytes = Buffer.from(await identityDocument.arrayBuffer());
    if (!validFileSignature(identityDocument.type, bytes)) {
      return NextResponse.json({ error: 'Berkas identitas tidak valid atau formatnya tidak sesuai.' }, { status: 415 });
    }

    const duplicate = await prisma.user.findFirst({
      where: { OR: [{ email: input.email }, { phone }] },
      select: { email: true, phone: true },
    });
    if (duplicate) {
      return NextResponse.json({
        error: duplicate.email === input.email
          ? 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.'
          : 'Nomor WhatsApp sudah digunakan oleh akun lain.',
      }, { status: 409 });
    }

    const directory = path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), 'private-uploads'), 'identity-documents');
    await mkdir(directory, { recursive: true });
    const identityDocumentKey = `${randomUUID()}.${extension}`;
    uploadedPath = path.join(directory, identityDocumentKey);
    await writeFile(uploadedPath, bytes, { flag: 'wx', mode: 0o600 });

    const passwordHash = await hashPassword(input.password);
    const approvalRequired = input.role === 'DEWAN_JURI';
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          phone,
          passwordHash,
          role: input.role,
          institution: input.institution || null,
          eventName: input.role === 'ORGANIZER' ? input.eventName : null,
          identityDocumentKey,
          status: approvalRequired ? 'PENDING' : 'ACTIVE',
          isVerified: false,
          isApproved: false,
          approvalStatus: 'PENDING',
        },
        select: { id: true, name: true, email: true, role: true, status: true },
      });
      if (input.role === 'ORGANIZER') {
        await tx.event.create({
          data: {
            organizerId: created.id,
            name: input.eventName,
            institution: input.institution,
          },
        });
      }
      return created;
    });

    const isActive = user.status === 'ACTIVE';
    return NextResponse.json({
      status: isActive ? 'active' : 'pending',
      user,
      message: isActive
        ? input.role === 'ORGANIZER'
          ? 'Akun penyelenggara berhasil dibuat dan langsung aktif. Event Anda tetap menunggu verifikasi Admin.'
          : 'Akun peserta berhasil dibuat dan langsung aktif. Silakan masuk untuk melanjutkan.'
        : 'Pendaftaran Dewan Juri berhasil dikirim dan menunggu persetujuan Admin.',
    }, { status: 201 });
  } catch (error) {
    if (uploadedPath) await unlink(uploadedPath).catch(() => undefined);
    if (error instanceof RequestTooLargeError) {
      return NextResponse.json({ error: 'Ukuran permintaan pendaftaran maksimal 6 MB.' }, { status: 413 });
    }
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({ error: 'Email atau nomor WhatsApp sudah terdaftar.' }, { status: 409 });
    }
    console.error('Registration request failed:', error);
    return NextResponse.json({ error: 'Pendaftaran tidak dapat diproses saat ini.' }, { status: 500 });
  }
}
