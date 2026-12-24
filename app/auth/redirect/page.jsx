import { getExpressUser } from '../../../lib/express-auth';
import { redirect } from 'next/navigation';

export default async function AuthRedirectPage() {
  const user = await getExpressUser();
  if (!user) redirect('/login');
  if (user.role === 'DEWAN_JURI') redirect('/juri/dashboard');
  if (['PARTICIPANT', 'PESERTA'].includes(user.role)) redirect('/peserta/dashboard');

  redirect('/dashboard');
}
