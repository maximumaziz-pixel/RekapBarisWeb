'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { CalendarDays, ClipboardCheck, LayoutDashboard, UserRound } from 'lucide-react';
import { compressImageFile } from '../../src/utils/compress-image.js';
import ResponsivePortalShell from '../../src/components/ResponsivePortalShell.jsx';

export default function JuriShell({ user, children }) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || user.image || '');
  const [name, setName] = useState(user.name || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [institution, setInstitution] = useState(user.institution || '');
  const [photo, setPhoto] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const pathname = usePathname() || '/juri/dashboard';
  const isScoring = pathname.startsWith('/juri/scoring/');
  const dashboardItem = {
    href: '/juri/dashboard',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    icon: LayoutDashboard,
    active: (currentPath, hash) => currentPath === '/juri/dashboard' && !hash,
  };
  const assignmentsItem = {
    href: '/juri/dashboard#penugasan',
    label: 'Event & Peserta',
    shortLabel: 'Event',
    icon: CalendarDays,
    active: (currentPath, hash) => currentPath === '/juri/dashboard' && hash === '#penugasan',
  };
  const scoringItem = {
    href: isScoring ? pathname : '/juri/dashboard#penugasan',
    label: 'Form Penilaian',
    shortLabel: 'Nilai',
    icon: ClipboardCheck,
    active: () => isScoring,
    key: 'judge-scoring',
  };
  const profileItem = {
    label: 'Profil',
    shortLabel: 'Profil',
    icon: UserRound,
    key: 'judge-profile',
    onClick: () => setProfileOpen(true),
  };
  const navigationItems = [dashboardItem, assignmentsItem, scoringItem];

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

  return <ResponsivePortalShell
    user={{ ...user, name, avatarUrl }}
    roleLabel="Dewan Juri"
    storageKey="rb-dashboard-sidebar-collapsed:DEWAN_JURI"
    homeHref="/juri/dashboard"
    primaryItems={[dashboardItem, assignmentsItem, scoringItem, profileItem]}
    secondaryItems={[]}
    sidebarItems={navigationItems}
    onProfile={() => setProfileOpen(true)}
    isScoringRoute={isScoring}
  >
    {children}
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
  </ResponsivePortalShell>;
}
