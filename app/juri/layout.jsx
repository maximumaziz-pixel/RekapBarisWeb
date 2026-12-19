import { ExpressAuthorizationError, getExpressUser } from '../../lib/express-auth';
import { redirect } from 'next/navigation';
import JuriShell from './JuriShell';

export default async function JuriLayout({ children }) {
  let user;
  try {
    user = await getExpressUser('DEWAN_JURI');
  } catch (error) {
    if (error instanceof ExpressAuthorizationError) redirect('/');
    throw error;
  }
  if (!user) redirect('/login');

  return <JuriShell user={user}>{children}</JuriShell>;
}
