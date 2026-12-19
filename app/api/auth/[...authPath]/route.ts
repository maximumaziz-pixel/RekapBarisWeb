import { NextResponse } from 'next/server';
import { proxyExpressAuthRequest } from '../../../../utils/express-auth-proxy.js';

export const runtime = 'nodejs';

type AuthRouteContext = { params: Promise<{ authPath: string[] }> };

async function relay(request: Request, context: AuthRouteContext) {
  const { authPath } = await context.params;
  const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';

  try {
    return await proxyExpressAuthRequest(request, authPath, backendBase);
  } catch (error) {
    console.error('Express authentication service could not be reached:', error);
    return NextResponse.json({ error: 'Layanan autentikasi tidak dapat dijangkau.' }, { status: 502 });
  }
}

export function GET(request: Request, context: AuthRouteContext) {
  return relay(request, context);
}

export function POST(request: Request, context: AuthRouteContext) {
  return relay(request, context);
}
