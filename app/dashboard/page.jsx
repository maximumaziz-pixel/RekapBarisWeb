import { getExpressUser } from '../../lib/express-auth';
import { redirect } from 'next/navigation';
import AdminDashboardClient from './AdminDashboardClient';
import MemberDashboardClient from './MemberDashboardClient';
import Link from 'next/link';

export default async function DashboardPageRoute() {
  const user = await getExpressUser();
  if (!user) redirect('/login');
  if (['ADMIN', 'TEAM', 'TIM_REKAP'].includes(user.role)) return <AdminDashboardClient />;
  if (['ORGANIZER', 'PENYELENGGARA', 'EVENT_STAFF'].includes(user.role)) return <MemberDashboardClient />;
  if (['PARTICIPANT', 'PESERTA'].includes(user.role)) redirect('/peserta/dashboard');
  if (user.role === 'DEWAN_JURI') redirect('/juri/dashboard');
  return (
    <main className="flex min-h-screen items-center justify-center bg-brand-bg px-4 py-12">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-white/10 dark:bg-zinc-900 md:p-8">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Akses dashboard tidak tersedia</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Akun ini belum memiliki peran yang dapat membuka dashboard. Silakan kembali ke beranda atau masuk dengan akun lain.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/20 dark:text-white dark:hover:bg-white/5" href="/">
            Kembali ke beranda
          </Link>
          <Link className="inline-flex min-h-11 items-center justify-center rounded-full bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800" href="/login">
            Masuk dengan akun lain
          </Link>
        </div>
      </section>
    </main>
  );
}
