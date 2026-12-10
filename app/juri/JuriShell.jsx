'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardCheck, LayoutDashboard, LogOut, UserRound } from 'lucide-react';

export default function JuriShell({ user, children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const isScoring = usePathname()?.startsWith('/juri/scoring/');
  return <div className={`participant-app${collapsed ? ' has-collapsed-sidebar' : ''}${isScoring ? ' is-scoring-route' : ''}`}>
    <aside className="participant-sidebar">
      <div className="participant-sidebar-heading">
        <Link href="/juri/dashboard" className="participant-brand" title="Simpaskor">
          <img src="/assets/logo.png" alt="Simpaskor" />
          <span>Simpaskor</span>
        </Link>
        <button className="participant-sidebar-toggle" type="button" aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)}>
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </div>
      <div className="participant-side-user">
        <span className="participant-avatar"><UserRound size={19} /></span>
        <span><strong>{user.name || 'Dewan Juri'}</strong><small>Area Penilaian</small></span>
      </div>
      <nav aria-label="Navigasi Dewan Juri">
        <Link href="/juri/dashboard" title="Dashboard" className="is-active" aria-current="page"><LayoutDashboard size={19} /><span>Dashboard</span></Link>
        <Link href="/juri/dashboard#penugasan" title="Event & Peserta"><ClipboardCheck size={19} /><span>Event & Peserta</span></Link>
      </nav>
      <button className="participant-sidebar-profile" type="button" title="Profil" onClick={() => setProfileOpen(true)}><UserRound size={18} /><span>Profil</span></button>
      <button className="participant-logout" type="button" title="Logout" onClick={() => signOut({ callbackUrl: '/login' })}><LogOut size={18} /><span>Logout</span></button>
    </aside>
    <main className="participant-main">
      <header className="participant-topbar">
        <div><span className="participant-topbar-label">REKAP BARIS / DEWAN JURI</span><strong>Dashboard Penilaian</strong></div>
        <span className="participant-top-user">{user.name || 'Dewan Juri'}</span>
      </header>
      <div className="participant-page-content">{children}</div>
    </main>
    {profileOpen && <div className="participant-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileOpen(false); }}>
      <section className="participant-modal" role="dialog" aria-modal="true" aria-labelledby="judge-profile-title">
        <button className="participant-modal-close" type="button" aria-label="Tutup profil" onClick={() => setProfileOpen(false)}>×</button>
        <span className="participant-eyebrow">PROFIL DEWAN JURI</span>
        <h2 id="judge-profile-title">{user.name || 'Dewan Juri'}</h2>
        {user.username && <p>Username: {user.username}</p>}
        {user.email && <p>Email: {user.email}</p>}
      </section>
    </div>}
  </div>;
}
