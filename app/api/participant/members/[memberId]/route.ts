import { NextRequest } from 'next/server';
import { forwardMemberRequest } from '../proxy';

export const runtime = 'nodejs';

async function memberPath(params: Promise<{ memberId: string }>) {
  const { memberId } = await params;
  return `/api/participant/members/${encodeURIComponent(memberId)}`;
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ memberId: string }> }) {
  return forwardMemberRequest(request, await memberPath(params));
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ memberId: string }> }) {
  return forwardMemberRequest(request, await memberPath(params));
}
