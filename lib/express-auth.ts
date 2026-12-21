import 'server-only';
import { headers } from 'next/headers';

export type ExpressUser = {
  id: string;
  name: string | null;
  username: string | null;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  institution: string | null;
  eventName: string | null;
  role: string;
  status: string;
  isSuperAdmin: boolean;
  canDeleteUsers: boolean;
};

export class ExpressAuthorizationError extends Error {}

function backendUrl(path: string) {
  const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';
  return new URL(path, backendBase);
}

export async function getExpressUser(requiredRole?: 'PARTICIPANT' | 'DEWAN_JURI'): Promise<ExpressUser | null> {
  const requestHeaders = await headers();
  const endpoint = backendUrl('/api/auth/me');
  if (requiredRole) endpoint.searchParams.set('requiredRole', requiredRole);
  const response = await fetch(endpoint, {
    headers: { cookie: requestHeaders.get('cookie') || '' },
    cache: 'no-store',
  });

  if (response.status === 401) return null;
  if (response.status === 403) throw new ExpressAuthorizationError('Akun tidak memiliki akses ke halaman ini.');
  if (!response.ok) {
    throw new Error(`Layanan autentikasi gagal memeriksa sesi (HTTP ${response.status}).`);
  }

  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('user' in payload)
    || !payload.user || typeof payload.user !== 'object'
    || !('id' in payload.user) || typeof payload.user.id !== 'string') {
    throw new Error('Express mengembalikan respons sesi yang tidak valid.');
  }

  return payload.user as ExpressUser;
}
