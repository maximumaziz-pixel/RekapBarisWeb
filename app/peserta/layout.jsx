import { auth } from '../../auth';
import { redirect } from 'next/navigation';
import ParticipantShell from '../../src/components/ParticipantShell.jsx';

export default async function PesertaLayout({ children }) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  if (!['PARTICIPANT', 'PESERTA'].includes(session.user.role)) redirect('/');
  if (!session.user.isVerified) redirect('/login?status=verification-pending');
  return <ParticipantShell user={session.user}>{children}</ParticipantShell>;
}
