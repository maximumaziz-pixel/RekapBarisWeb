import { headers } from 'next/headers';
import { ExpressAuthorizationError, getExpressUser } from '../../../lib/express-auth';
import { redirect } from 'next/navigation';
import JuriDashboard from './JuriDashboard';

export default async function JuriDashboardPage() {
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
    return <p className="participant-alert">Layanan dashboard Juri tidak dapat dijangkau.</p>;
  }

  const contentType = response.headers.get('content-type') || '';
  const result = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    return <p className="participant-alert">{result?.error || 'Data dashboard Juri tidak dapat dimuat.'}</p>;
  }
  if (!Array.isArray(result?.events)) {
    throw new Error('Express mengembalikan format dashboard Juri yang tidak valid.');
  }

  return (
    <JuriDashboard
      judgeName={user?.name || 'Dewan Juri'}
      judgeImage={user?.avatarUrl}
      events={result.events}
    />
  );
}
