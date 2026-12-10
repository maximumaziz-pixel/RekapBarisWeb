import { auth } from '../../../auth';
import { redirect } from 'next/navigation';

export default async function AuthRedirectPage() {
  const session = await auth();

  if (!session?.user?.id) redirect('/login');
  if (!session.user.isVerified) redirect('/login?status=verification-pending');
  if (session.user.role === 'DEWAN_JURI') redirect('/juri/dashboard');

  redirect('/');
}
