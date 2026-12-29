import { NextRequest } from 'next/server';
import { forwardMemberRequest } from '../../proxy';

export const runtime = 'nodejs';
const maxUploadBytes = 2 * 1024 * 1024 + 64 * 1024;

async function memberPhotoPath(request: NextRequest, params: Promise<{ memberId: string }>) {
  const { memberId } = await params;
  const backendUrl = new URL(
    `/api/participant/members/${encodeURIComponent(memberId)}/photo`,
    process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000',
  );
  backendUrl.search = request.nextUrl.search;
  return `${backendUrl.pathname}${backendUrl.search}`;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ memberId: string }> }) {
  return forwardMemberRequest(request, await memberPhotoPath(request, params));
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ memberId: string }> }) {
  return forwardMemberRequest(request, await memberPhotoPath(request, params), maxUploadBytes);
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ memberId: string }> }) {
  return forwardMemberRequest(request, await memberPhotoPath(request, params));
}
