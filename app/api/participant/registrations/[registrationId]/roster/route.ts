import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireParticipant } from '@/lib/participant-api';

export const runtime = 'nodejs';

const maxRequestBytes = 32 * 1024 * 1024;
const maxPhotoBytes = 2 * 1024 * 1024;
const maxMembers = 30;
const rosterDirectory = path.join(process.cwd(), 'uploads', 'private', 'registration-rosters');

type MemberInput = { id?: string; name: string; nisn?: string };
type StoredPhoto = { path: string; key: string };

function isImageSignature(buffer: Buffer, mimeType: string) {
  if (mimeType === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return mimeType === 'image/webp'
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WEBP';
}

function photoPath(key: string) {
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(key)) return null;
  const resolved = path.resolve(rosterDirectory, key);
  return resolved.startsWith(`${path.resolve(rosterDirectory)}${path.sep}`) ? resolved : null;
}

async function savePhoto(file: File): Promise<StoredPhoto> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw Object.assign(new Error('Foto personil harus berupa JPEG, PNG, atau WebP.'), { status: 415 });
  }
  if (file.size < 1 || file.size > maxPhotoBytes) {
    throw Object.assign(new Error('Ukuran setiap foto maksimal 2 MB.'), { status: 413 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!isImageSignature(buffer, file.type)) {
    throw Object.assign(new Error('Isi file foto tidak sesuai dengan formatnya.'), { status: 415 });
  }
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp';
  const key = `${randomUUID()}.${extension}`;
  const destination = photoPath(key);
  if (!destination) throw new Error('Lokasi penyimpanan foto tidak valid.');
  await mkdir(rosterDirectory, { recursive: true });
  await writeFile(destination, buffer, { flag: 'wx', mode: 0o600 });
  return { path: destination, key };
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ registrationId: string }> },
) {
  const { user, response } = await requireParticipant();
  if (response) return response;

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > maxRequestBytes) {
    return NextResponse.json({ error: 'Ukuran seluruh data personil maksimal 32 MB.' }, { status: 413 });
  }

  const { registrationId } = await params;
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: registrationId, userId: user!.id },
    select: { id: true, status: true },
  });
  if (!registration) return NextResponse.json({ error: 'Pendaftaran tidak ditemukan.' }, { status: 404 });
  if (registration.status !== 'APPROVED') {
    return NextResponse.json({ error: 'Daftar ulang personil dapat dilakukan setelah pendaftaran disetujui.' }, { status: 409 });
  }

  const savedPhotos: StoredPhoto[] = [];
  let databaseCommitted = false;
  try {
    const formData = await request.formData();
    const rawMembers = formData.get('members');
    if (typeof rawMembers !== 'string') {
      return NextResponse.json({ error: 'Daftar personil tidak valid.' }, { status: 400 });
    }

    let members: MemberInput[];
    try {
      members = JSON.parse(rawMembers);
    } catch {
      return NextResponse.json({ error: 'Daftar personil tidak valid.' }, { status: 400 });
    }
    if (!Array.isArray(members) || members.length < 1 || members.length > maxMembers) {
      return NextResponse.json({ error: `Daftar personil harus berisi 1 sampai ${maxMembers} orang.` }, { status: 400 });
    }
    if (members.some((member) => !member || typeof member.name !== 'string'
      || member.name.trim().length < 2 || member.name.trim().length > 120
      || (member.nisn !== undefined && (typeof member.nisn !== 'string' || member.nisn.length > 20 || !/^\d*$/.test(member.nisn)))
      || (member.id !== undefined && typeof member.id !== 'string'))) {
      return NextResponse.json({ error: 'Nama personil harus terdiri dari 2 sampai 120 karakter dan NISN maksimal 20 digit.' }, { status: 400 });
    }
    const existing = await prisma.registrationMember.findMany({
      where: { registrationId },
      select: { id: true, photoKey: true, nisn: true },
    });
    const existingById = new Map(existing.map((member) => [member.id, member]));
    const submittedIds = members.flatMap((member) => member.id ? [member.id] : []);
    if (new Set(submittedIds).size !== submittedIds.length || submittedIds.some((id) => !existingById.has(id))) {
      return NextResponse.json({ error: 'Personil yang akan diperbarui tidak sesuai dengan pendaftaran ini.' }, { status: 400 });
    }
    const totalPhotoBytes = members.reduce((total, _member, index) => {
      const photo = formData.get(`photo-${index}`);
      if (photo === null) return total;
      if (!(photo instanceof File)) {
        throw Object.assign(new Error('Format data foto tidak valid.'), { status: 400 });
      }
      return total + photo.size;
    }, 0);
    if (totalPhotoBytes > maxRequestBytes) {
      return NextResponse.json({ error: 'Ukuran seluruh data personil maksimal 32 MB.' }, { status: 413 });
    }

    const updates: Array<{ id?: string; name: string; nisn: string | null; photoKey: string; previousPhotoKey?: string }> = [];
    for (let index = 0; index < members.length; index += 1) {
      const member = members[index];
      const current = member.id ? existingById.get(member.id) : null;
      const photo = formData.get(`photo-${index}`);
      let photoKey = current?.photoKey || '';
      if (photo instanceof File && photo.size > 0) {
        const saved = await savePhoto(photo);
        savedPhotos.push(saved);
        photoKey = saved.key;
      } else if (!current) {
        throw Object.assign(new Error(`Foto untuk ${member.name.trim()} wajib diunggah.`), { status: 400 });
      } else if (photo !== null && !(photo instanceof File)) {
        throw Object.assign(new Error('Format data foto tidak valid.'), { status: 400 });
      }
      updates.push({
        ...(member.id ? { id: member.id } : {}),
        name: member.name.trim(),
        nisn: member.nisn?.trim() || null,
        photoKey,
        ...(current && current.photoKey !== photoKey ? { previousPhotoKey: current.photoKey } : {}),
      });
    }

    const keptIds = new Set(submittedIds);
    const removed = existing.filter((member) => !keptIds.has(member.id));
    await prisma.$transaction(async (tx) => {
      if (removed.length) {
        await tx.registrationMember.deleteMany({ where: { id: { in: removed.map((member) => member.id) }, registrationId } });
      }
      for (const member of updates) {
        if (member.id) {
          await tx.registrationMember.update({
            where: { id: member.id },
            data: { name: member.name, nisn: member.nisn, photoKey: member.photoKey },
          });
        } else {
          await tx.registrationMember.create({
            data: { registrationId, name: member.name, nisn: member.nisn, photoKey: member.photoKey },
          });
        }
      }
      await tx.eventRegistration.update({
        where: { id: registrationId },
        data: { reregisteredAt: null },
      });
    });
    databaseCommitted = true;

    const oldKeys = [
      ...removed.map((member) => member.photoKey),
      ...updates.flatMap((member) => member.previousPhotoKey ? [member.previousPhotoKey] : []),
    ];
    await Promise.all(oldKeys.map(async (key) => {
      const oldPath = photoPath(key);
      if (oldPath) await unlink(oldPath).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') console.error('Could not remove replaced roster photo:', error.message);
      });
    }));

    const rosterMembers = await prisma.registrationMember.findMany({
      where: { registrationId },
      select: { id: true, name: true, nisn: true, createdAt: true, updatedAt: true },
      orderBy: { createdAt: 'asc' },
    });
    return NextResponse.json({ message: 'Daftar personil berhasil disimpan.', rosterMembers });
  } catch (error) {
    if (!databaseCommitted) {
      await Promise.all(savedPhotos.map(({ path: savedPath }) => unlink(savedPath).catch(() => undefined)));
    }
    if (error instanceof Error && 'status' in error) {
      const status = Number((error as Error & { status: number }).status);
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error('Failed to save participant roster:', error);
    return NextResponse.json({ error: 'Daftar personil tidak dapat disimpan.' }, { status: 500 });
  }
}
