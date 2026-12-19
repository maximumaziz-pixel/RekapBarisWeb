import { getExpressUser } from '../../lib/express-auth';
import { redirect } from 'next/navigation';
import AdminDashboardClient from './AdminDashboardClient';
import MemberDashboardClient from './MemberDashboardClient';
import LegacyAppClient from '../legacy-vite/LegacyAppClient.jsx';

export default async function DashboardPageRoute() {
  const user = await getExpressUser();
  if (!user) redirect('/login');
  if (['ADMIN', 'TEAM', 'TIM_REKAP'].includes(user.role)) return <AdminDashboardClient />;
  if (['ORGANIZER', 'PENYELENGGARA', 'EVENT_STAFF'].includes(user.role)) return <MemberDashboardClient />;
  if (['PARTICIPANT', 'PESERTA'].includes(user.role)) redirect('/peserta/dashboard');
  if (user.role === 'DEWAN_JURI') redirect('/juri/dashboard');
  return <LegacyAppClient />;
}
