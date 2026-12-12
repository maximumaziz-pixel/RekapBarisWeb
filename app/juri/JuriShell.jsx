'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardCheck, LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import { compressImageFile } from '../../src/utils/compress-image.js';

export default function JuriShell({ user, children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || user.image || '');
  const [name, setName] = useState(user.name || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [institution, setInstitution] = useState(user.institution || '');
  const [photo, setPhoto] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const isScoring = usePathname()?.startsWith('/juri/scoring/');
  const savePhoto = async (event) => {
    event.preventDefault();
    if (!photo) return;
    setProfileBusy(true);
    setProfileError('');
    try {
      const body = new FormData();
      body.set('photo', await compressImageFile(photo));
      const response = await fetch('/api/account/profile/photo', { method: 'POST', credentials: 'include', body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Foto profil tidak dapat disimpan.');
      setAvatarUrl(result.avatarUrl || result.image);
      setPhoto(null);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Foto profil tidak dapat disimpan.');
    } finally {
      setProfileBusy(false);
    }
  };
  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileBusy(true);
    setProfileError('');
    try {
      const response = await fetch('/api/account/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, institution }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Profil tidak dapat diperbarui.');
      setName(result.user.name || '');
      setPhone(result.user.phone || '');
      setInstitution(result.user.institution || '');
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Profil tidak dapat diperbarui.');
    } finally {
      setProfileBusy(false);
    }
  };
  return <div className={`participant-app${collapsed ? ' has-collapsed-sidebar' : ''}${isScoring ? ' is-scoring-route' : ''}`}>
    <aside className="participant-sidebar">
      <div className="participant-sidebar-heading">
        <Link href="/juri/dashboard" className="participant-brand" title="Simpaskor">
          <img src="/assets/logo.png" alt="Simpaskor" decoding="async" />
          <span>Simpaskor</span>
        </Link>
        <button className="participant-sidebar-toggle" type="button" aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)}>
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </div>
      <div className="participant-side-user">
        <span className="participant-avatar">{avatarUrl ? <img src={avatarUrl} alt="" decoding="async" loading="lazy" /> : <UserRound size={19} />}</span>
        <span><strong>{name || 'Dewan Juri'}</strong><small>Area Penilaian</small></span>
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
        <span className="participant-top-user">{avatarUrl && <img src={avatarUrl} alt="" decoding="async" loading="lazy" />}{name || 'Dewan Juri'}</span>
      </header>
      <div className="participant-page-content">{children}</div>
    </main>
    {profileOpen && <div className="participant-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileOpen(false); }}>
      <section className="participant-modal" role="dialog" aria-modal="true" aria-labelledby="judge-profile-title">
        <button className="participant-modal-close" type="button" aria-label="Tutup profil" onClick={() => setProfileOpen(false)}>×</button>
        <span className="participant-eyebrow">PROFIL DEWAN JURI</span>
        <h2 id="judge-profile-title">{name || 'Dewan Juri'}</h2>
        {profileError && <p role="alert">{profileError}</p>}
        <form onSubmit={savePhoto}>
          <label className="participant-photo-picker">Unggah foto profil
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={profileBusy} onChange={(event) => setPhoto(event.target.files?.[0] || null)} />
            <small>JPG, PNG, atau WebP · maksimal 5 MB</small>
          </label>
          <button className="button button-primary" type="submit" disabled={profileBusy || !photo}>{profileBusy ? 'Menyimpan...' : 'Simpan foto'}</button>
        </form>
        <form className="participant-profile-form" onSubmit={saveProfile}>
          <label>Nama<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Email<input value={user.email || ''} readOnly /></label>
          <label>Nomor telepon<input type="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label>Institusi<input maxLength={120} value={institution} onChange={(event) => setInstitution(event.target.value)} /></label>
          <button className="button button-primary" type="submit" disabled={profileBusy}>{profileBusy ? 'Menyimpan...' : 'Simpan profil'}</button>
        </form>
      </section>
    </div>}
  </div>;
}
