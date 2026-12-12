'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, LayoutDashboard, LogOut, Receipt, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';

const links = [
  { href: '/peserta/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/peserta/events', label: 'Daftar Event', icon: CalendarDays },
  { href: '/peserta/registrations', label: 'Pendaftaran', icon: ClipboardList },
  { href: '/peserta/history', label: 'Riwayat & Transaksi', icon: Receipt },
];

export default function ParticipantShell({ user, children }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || user.image || '');
  useEffect(() => {
    const updateAvatar = (event) => setAvatarUrl(event.detail?.image || '');
    window.addEventListener('profile-image-updated', updateAvatar);
    return () => window.removeEventListener('profile-image-updated', updateAvatar);
  }, []);
  return <div className={`participant-app${collapsed ? ' has-collapsed-sidebar' : ''}`}>
    <aside className="participant-sidebar">
      <div className="participant-sidebar-heading">
        <Link href="/peserta/dashboard" className="participant-brand" title="Simpaskor">
          <img src="/branding/logo-icon.png" alt="" decoding="async" />
          <strong>Simpaskor</strong>
        </Link>
        <button className="participant-sidebar-toggle" type="button" aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)}>
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </div>
      <div className="participant-side-user">
        <span className="participant-avatar">{avatarUrl ? <img src={avatarUrl} alt="" decoding="async" loading="lazy" /> : <UserRound size={19} />}</span>
        <span><strong>{user.name || 'Peserta'}</strong><small>Area Peserta</small></span>
      </div>
      <nav aria-label="Navigasi peserta">
        {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} title={label} className={pathname === href ? 'is-active' : ''} aria-current={pathname === href ? 'page' : undefined}>
          <Icon size={19} /><span>{label}</span>
        </Link>)}
      </nav>
      <div className="participant-sidebar-footer">
        <Link href="/peserta/profile" title="Profil" className={pathname === '/peserta/profile' ? 'is-active' : ''} aria-current={pathname === '/peserta/profile' ? 'page' : undefined}>
          <UserRound size={19} /><span>Profil</span>
        </Link>
        <button className="participant-logout" type="button" title="Logout" onClick={() => signOut({ callbackUrl: '/login' })}><LogOut size={18} /><span>Logout</span></button>
      </div>
    </aside>
    <main className="participant-main">
      <div className="participant-page-content">{children}</div>
    </main>
  </div>;
}
