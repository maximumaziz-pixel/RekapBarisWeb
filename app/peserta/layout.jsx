import { ExpressAuthorizationError, getExpressUser } from '../../lib/express-auth';
import { redirect } from 'next/navigation';
import ParticipantShell from '../../src/components/ParticipantShell.jsx';

export default async function PesertaLayout({ children }) {
  let user;
  try {
    user = await getExpressUser('PARTICIPANT');
  } catch (error) {
    if (error instanceof ExpressAuthorizationError) redirect('/');
    throw error;
  }
  if (!user) redirect('/login');
  return <ParticipantShell user={user}>{children}</ParticipantShell>;
}
