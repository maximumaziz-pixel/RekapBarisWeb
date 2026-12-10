import { auth } from '../../auth';
import { redirect } from 'next/navigation';
import JuriShell from './JuriShell';

export default async function JuriLayout({ children }) {
  const session = await auth();

  if (!session?.user?.id) redirect('/login');
  if (session.user.role !== 'DEWAN_JURI') redirect('/');
  if (!session.user.isVerified) redirect('/login?status=verification-pending');

  return <JuriShell user={session.user}>{children}</JuriShell>;
}
