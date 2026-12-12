import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

async function getAccountId() {
  const session = await auth();
  return session?.user?.id || '';
}

export async function GET(request: NextRequest) {
  const accountId = await getAccountId();
  if (!accountId) return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
  const requestedKey = request.nextUrl.searchParams.get('key') || '';
  const prefix = '/api/account/profile/photo?key=';
  const current = await prisma.user.findUnique({
    where: { id: accountId },
    select: { image: true, avatarUrl: true },
  });
  const currentImage = current?.avatarUrl || current?.image;
  if (!currentImage?.startsWith(prefix)
    || currentImage !== `${prefix}${encodeURIComponent(requestedKey)}`
    || path.basename(requestedKey) !== requestedKey
    || !/^[a-z0-9-]{20,100}\.(jpg|png|webp)$/i.test(requestedKey)) {
    return NextResponse.json({ error: 'Foto profil tidak ditemukan.' }, { status: 404 });
  }
  const directory = path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), 'private-uploads'), 'profile-photos');
  try {
    const bytes = await readFile(path.join(directory, requestedKey));
    const extension = path.extname(requestedKey).slice(1).toLowerCase();
    const contentType = ({ jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as Record<string, string>)[extension];
    return new NextResponse(bytes, {
      headers: { 'Content-Type': contentType, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return NextResponse.json({ error: 'Foto profil tidak ditemukan.' }, { status: 404 });
    }
    console.error('Failed to read account profile photo:', error);
    return NextResponse.json({ error: 'Foto profil tidak dapat dimuat.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const accountId = await getAccountId();
  if (!accountId) return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
  const file = (await request.formData()).get('photo');
  if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024 || !extensions[file.type]) {
    return NextResponse.json({ error: 'Pilih foto JPG, PNG, atau WebP maksimal 5 MB.' }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const valid = file.type === 'image/jpeg'
    ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : file.type === 'image/png'
      ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) return NextResponse.json({ error: 'Konten file tidak cocok dengan format gambar.' }, { status: 415 });

  const directory = path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), 'private-uploads'), 'profile-photos');
  await mkdir(directory, { recursive: true });
  const filename = `${accountId}-${randomUUID()}.${extensions[file.type]}`;
  const image = `/api/account/profile/photo?key=${encodeURIComponent(filename)}`;
  await writeFile(path.join(directory, filename), bytes, { flag: 'wx', mode: 0o600 });
  try {
    await prisma.user.update({
      where: { id: accountId },
      data: { image, avatarUrl: image },
    });
    return NextResponse.json({ image, avatarUrl: image });
  } catch (error) {
    console.error('Failed to save account profile photo:', error);
    await unlink(path.join(directory, filename)).catch(() => undefined);
    return NextResponse.json({ error: 'Foto profil tidak dapat disimpan.' }, { status: 500 });
  }
}
