import { NextRequest } from 'next/server';
import { forwardMemberRequest } from './proxy';

export const runtime = 'nodejs';

export function GET(request: NextRequest) {
  const backendUrl = new URL('/api/participant/members', process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000');
  backendUrl.search = request.nextUrl.search;
  return forwardMemberRequest(request, `${backendUrl.pathname}${backendUrl.search}`);
}

export function POST(request: NextRequest) {
  return forwardMemberRequest(request, '/api/participant/members');
}
