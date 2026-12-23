import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ExpressAuthorizationError, getExpressUser } from '../../lib/express-auth';

export async function loadJuriAssignments() {
  let user;
  try {
    user = await getExpressUser('DEWAN_JURI');
  } catch (error) {
    if (error instanceof ExpressAuthorizationError) redirect('/');
    throw error;
  }
  const requestHeaders = await headers();
  const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || 'http://127.0.0.1:3000';
  let response;
  try {
    response = await fetch(new URL('/api/dashboard', backendBase), {
      headers: { cookie: requestHeaders.get('cookie') || '' },
      cache: 'no-store',
    });
  } catch (error) {
    console.error('Express judge dashboard service could not be reached:', error);
    return { user, events: [], error: 'Layanan dashboard Juri tidak dapat dijangkau.' };
  }

  const contentType = response.headers.get('content-type') || '';
  let result = null;
  if (contentType.includes('application/json')) result = await response.json();
  if (!response.ok) {
    return {
      user,
      events: [],
      error: result?.error || 'Data dashboard Juri tidak dapat dimuat.',
    };
  }
  if (!Array.isArray(result?.events)) {
    throw new Error('Express mengembalikan format dashboard Juri yang tidak valid.');
  }
  return { user, events: result.events, error: '' };
}
