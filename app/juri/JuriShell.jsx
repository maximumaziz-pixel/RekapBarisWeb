'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, ClipboardList, LayoutDashboard, LogOut, UserRound, Users, X } from 'lucide-react';
import { compressImageFile } from '../../src/utils/compress-image.js';
import ResponsivePortalShell from '../../src/components/ResponsivePortalShell.jsx';
import ActionButton from '../../src/components/ActionButton.jsx';
import { logoutWithExpress } from '../../utils/express-auth-client.js';

export default function JuriShell({ user, children }) {
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || user?.image || '');
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [institution, setInstitution] = useState(user?.institution || '');
  const [photo, setPhoto] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileLogoutBusy, setProfileLogoutBusy] = useState(false);
  const pathname = usePathname() || '/juri/dashboard';
  const isScoring = pathname.startsWith('/juri/scoring/');

  useEffect(() => {
    if (!profileOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [profileOpen]);

  useEffect(() => {
    if (!profileOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape' && !profileBusy) setProfileOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [profileOpen, profileBusy]);

  const openProfile = () => {
    setProfileError('');
    setProfileSuccess('');
    setProfileOpen(true);
  };
  const dashboardItem = {
    href: '/juri/dashboard',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    group: 'Utama',
    icon: LayoutDashboard,
    active: (currentPath) => currentPath === '/juri/dashboard',
  };
  const assessmentItem = {
    href: '/juri/penilaian',
    label: 'Penilaian',
    shortLabel: 'Penilaian',
    group: 'Penilaian',
    icon: ClipboardList,
    active: (currentPath) => currentPath.startsWith('/juri/penilaian') || currentPath.startsWith('/juri/scoring/'),
  };
  const eventItem = {
    href: '/juri/penilaian/event',
    label: 'Event',
    shortLabel: 'Event',
    group: 'Penilaian',
    icon: CalendarDays,
    active: (currentPath) => currentPath === '/juri/penilaian/event' || currentPath.startsWith('/juri/scoring/'),
  };
  const participantItem = {
    href: '/juri/penilaian/peserta',
    label: 'Peserta',
    group: 'Penilaian',
    icon: Users,
    active: (currentPath) => currentPath === '/juri/penilaian/peserta',
  };
  const profileItem = {
    label: 'Profil',
    shortLabel: 'Profil',
    group: 'Akun',
    icon: UserRound,
    onSelect: openProfile,
  };
  const navigationItems = [dashboardItem, assessmentItem, eventItem, participantItem];

  const logoutFromProfile = async () => {
    setProfileError('');
    setProfileLogoutBusy(true);
    try {
      await logoutWithExpress();
      router.replace('/login');
      router.refresh();
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Logout tidak dapat diproses.');
      setProfileLogoutBusy(false);
    }
  };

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
      const nextAvatar = result.avatarUrl || result.image || '';
      setAvatarUrl(nextAvatar);
      window.dispatchEvent(new CustomEvent('profile-image-updated', { detail: { image: nextAvatar } }));
      setPhoto(null);
      setProfileSuccess('Foto profil berhasil disimpan.');
    } catch (error) {
      setProfileSuccess('');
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
      setProfileSuccess('Profil berhasil disimpan.');
    } catch (error) {
      setProfileSuccess('');
      setProfileError(error instanceof Error ? error.message : 'Profil tidak dapat diperbarui.');
    } finally {
      setProfileBusy(false);
    }
  };

  return <ResponsivePortalShell
    user={{ ...user, name, avatarUrl }}
    roleLabel="Dewan Juri"
    shellClassName="juri-portal-shell"
    storageKey="rb-dashboard-sidebar-collapsed:DEWAN_JURI"
    primaryItems={[dashboardItem, assessmentItem, eventItem, profileItem]}
    secondaryItems={[]}
    sidebarItems={navigationItems}
    onProfile={openProfile}
    isScoringRoute={isScoring}
  >
    {children}
    {profileOpen && <div className="participant-modal-backdrop" onMouseDown={(event) => { if (!profileBusy && event.target === event.currentTarget) setProfileOpen(false); }}>
      <section className="participant-modal" role="dialog" aria-modal="true" aria-labelledby="judge-profile-title">
        <button className="participant-modal-close min-h-11 min-w-11" type="button" aria-label="Tutup profil" disabled={profileBusy} onClick={() => setProfileOpen(false)}><X size={18} aria-hidden="true" /></button>
        <h2 id="judge-profile-title">{name || 'Dewan Juri'}</h2>
        {profileError && <p role="alert">{profileError}</p>}
        {profileSuccess && <p role="status">{profileSuccess}</p>}
        <form onSubmit={savePhoto}>
          <label className="participant-photo-picker">Unggah foto profil
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={profileBusy} onChange={(event) => setPhoto(event.target.files?.[0] || null)} />
            <small>JPG, PNG, atau WebP · maksimal 5 MB</small>
          </label>
          {photo && <p className="text-sm text-slate-600 dark:text-slate-300">{photo.name}</p>}
          <ActionButton variant="gold" type="submit" disabled={profileBusy || !photo} loading={profileBusy}>{profileBusy ? 'Menyimpan...' : 'Simpan foto'}</ActionButton>
        </form>
        <form className="participant-profile-form" onSubmit={saveProfile}>
          <label>Nama<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Email<input value={user?.email || ''} readOnly /></label>
          <label>Nomor telepon<input type="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label>Institusi<input maxLength={120} value={institution} onChange={(event) => setInstitution(event.target.value)} /></label>
          <ActionButton variant="gold" type="submit" disabled={profileBusy} loading={profileBusy}>{profileBusy ? 'Menyimpan...' : 'Simpan profil'}</ActionButton>
        </form>
        <ActionButton variant="danger" fullWidth className="mt-4" type="button" onClick={logoutFromProfile} loading={profileLogoutBusy}>
          <LogOut size={16} aria-hidden="true" />{profileLogoutBusy ? 'Keluar...' : 'Logout'}
        </ActionButton>
      </section>
    </div>}
  </ResponsivePortalShell>;
}
