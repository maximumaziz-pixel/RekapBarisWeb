'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, LogOut, MoreHorizontal, UserRound, X } from 'lucide-react';
import ThemeSwitcher from '../../components/ThemeSwitcher';
import { logoutWithExpress } from '../../utils/express-auth-client.js';
import ActionButton from './ActionButton.jsx';

function readCollapsedPreference(storageKey) {
  try {
    return window.localStorage.getItem(storageKey) === 'true';
  } catch (error) {
    console.warn('Preferensi sidebar tidak dapat dibaca.', error);
    return false;
  }
}

function MenuLink({ item, pathname, hash = '', onClick, compact = false }) {
  const active = item.active
    ? item.active(pathname, hash)
    : item.href
      ? pathname === item.href.split('#')[0]
      : false;
  const Icon = item.icon;
  const className = `portal-shell-link${active ? ' is-active' : ''}${compact ? ' is-compact' : ''}`;
  if (item.onSelect) return <button
    type="button"
    title={item.label}
    aria-label={item.label}
    aria-current={active ? 'page' : undefined}
    className={className}
    onClick={() => { onClick?.(); item.onSelect(); }}
  >
    <Icon size={19} aria-hidden="true" />
    <span>{item.label}</span>
  </button>;
  return <Link
    href={item.href}
    title={item.label}
    aria-label={item.label}
    aria-current={active ? 'page' : undefined}
    className={className}
    onClick={onClick}
  >
    <Icon size={19} aria-hidden="true" />
    <span>{item.label}</span>
  </Link>;
}

export default function ResponsivePortalShell({
  user,
  roleLabel,
  storageKey,
  primaryItems,
  secondaryItems,
  sidebarItems,
  profileHref,
  onProfile,
  onLogout: onLogoutAction,
  pageContentClassName = '',
  isScoringRoute = false,
  children,
}) {
  const pathname = usePathname() || '';
  const [hash, setHash] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [loadedStorageKey, setLoadedStorageKey] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || user.image || '');
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const hideBottomNavigation = primaryItems.length <= 1 && secondaryItems.length === 0;

  useEffect(() => {
    setCollapsed(readCollapsedPreference(storageKey));
    setLoadedStorageKey(storageKey);
  }, [storageKey]);

  useEffect(() => {
    if (loadedStorageKey !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, String(collapsed));
    } catch (error) {
      console.warn('Preferensi sidebar tidak dapat disimpan.', error);
    }
  }, [collapsed, loadedStorageKey, storageKey]);

  useEffect(() => {
    setAvatarUrl(user.avatarUrl || user.image || '');
  }, [user.avatarUrl, user.image]);

  useEffect(() => {
    const updateAvatar = (event) => setAvatarUrl(event.detail?.image || '');
    window.addEventListener('profile-image-updated', updateAvatar);
    return () => window.removeEventListener('profile-image-updated', updateAvatar);
  }, []);

  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    updateHash();
    window.addEventListener('hashchange', updateHash);
    return () => window.removeEventListener('hashchange', updateHash);
  }, [pathname]);

  const closeDrawer = () => setDrawerOpen(false);
  const openProfile = () => {
    closeDrawer();
    onProfile?.();
  };
  const logout = async () => {
    if (onLogoutAction) {
      closeDrawer();
      await onLogoutAction();
      return;
    }
    setLogoutError('');
    setLoggingOut(true);
    try {
      await logoutWithExpress();
      window.location.assign('/login');
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Logout tidak dapat diproses.');
      setLoggingOut(false);
    }
  };
  const profileControl = profileHref
    ? <Link href={profileHref} title="Profil" aria-label="Profil" className={`portal-shell-link${pathname === profileHref ? ' is-active' : ''}`} onClick={closeDrawer}><UserRound size={19} aria-hidden="true" /><span>Profil</span></Link>
    : <button type="button" className="portal-shell-link" title="Profil" aria-label="Profil" onClick={openProfile}><UserRound size={19} aria-hidden="true" /><span>Profil</span></button>;
  const profileAvatar = avatarUrl
    ? <img src={avatarUrl} alt="" decoding="async" loading="lazy" />
    : user.name?.trim()
      ? user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('id-ID')
      : <UserRound size={18} aria-hidden="true" />;
  const topProfileControl = profileHref
    ? <Link href={profileHref} className="portal-shell-header-avatar" title="Pengaturan profil" aria-label="Pengaturan profil" onClick={closeDrawer}>{profileAvatar}</Link>
    : <button type="button" className="portal-shell-header-avatar" title="Pengaturan profil" aria-label="Pengaturan profil" onClick={openProfile}>{profileAvatar}</button>;

  return <div className={`participant-app responsive-portal-shell${hideBottomNavigation ? ' has-no-bottom-nav' : ' pb-24 md:pb-8'}${collapsed ? ' is-collapsed' : ''}${isScoringRoute ? ' is-scoring-route' : ''}`}>
    <aside className="portal-shell-sidebar" aria-label={`Menu ${roleLabel}`}>
      <div className="portal-shell-sidebar-heading">
        <Link href="/" className="portal-shell-brand" title="RekapBaris">
          <img className="portal-shell-brand-mark" src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" />
          <span className="portal-shell-brand-copy font-brand-nav"><strong>RekapBaris</strong><small>{roleLabel}</small></span>
        </Link>
        <button type="button" className="portal-shell-collapse" aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'} aria-expanded={!collapsed} title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'} onClick={() => setCollapsed((value) => !value)}>
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </div>
      <nav className="portal-shell-nav" aria-label={`Menu utama ${roleLabel}`}>
        {sidebarItems.map((item) => <MenuLink key={item.key || item.href || item.label} item={item} pathname={pathname} hash={hash} />)}
      </nav>
      <div className="portal-shell-sidebar-footer">
        {logoutError && <p className="participant-alert" role="alert">{logoutError}</p>}
        {profileControl}
        <button type="button" className="portal-shell-link portal-shell-logout" title="Logout" aria-label="Logout" onClick={logout} disabled={loggingOut}><LogOut size={19} aria-hidden="true" /><span>{loggingOut ? 'Keluar...' : 'Logout'}</span></button>
      </div>
    </aside>

    <header className="portal-shell-mobile-header glass-nav">
      <Link href="/" className="portal-shell-mobile-brand" aria-label="REKAPBARIS">
        <img className="portal-shell-brand-mark" src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" /><strong className="font-brand-nav">RekapBaris</strong>
      </Link>
      <span className="portal-shell-role-badge">{roleLabel.toLocaleUpperCase('id-ID')}</span>
      <ThemeSwitcher compact className="portal-shell-theme-switcher hud-theme-switcher--nav" />
      {topProfileControl}
    </header>

    <main className={`portal-shell-main${hideBottomNavigation ? '' : ' pb-24 md:pb-8'}`}>
      <div className="portal-shell-topbar glass-nav">
        <ThemeSwitcher compact className="portal-shell-theme-switcher hud-theme-switcher--nav" />
        {topProfileControl}
      </div>
      <div className={`portal-shell-page-content${pageContentClassName ? ` ${pageContentClassName}` : ''}`}>{children}</div>
    </main>

    {!hideBottomNavigation && <nav className={`portal-shell-bottom-nav glass-nav${primaryItems.length === 3 && secondaryItems.length === 0 ? ' has-three-primary' : ''}`} aria-label={`Navigasi ${roleLabel}`}>
      {primaryItems.map((item) => {
        const Icon = item.icon;
        if (item.onSelect || item.onClick) return <button key={item.key || item.href || item.label} type="button" title={item.label} aria-label={item.label} aria-current={item.active?.(pathname, hash) ? 'page' : undefined} className={item.active?.(pathname, hash) ? 'is-active' : ''} onClick={() => { closeDrawer(); (item.onSelect || item.onClick)(); }}>
          <Icon size={19} aria-hidden="true" /><span>{item.shortLabel || item.label}</span>
        </button>;
        const active = item.active ? item.active(pathname, hash) : pathname === item.href.split('#')[0];
        return <Link key={item.key || item.href || item.label} href={item.href} title={item.label} aria-label={item.label} aria-current={active ? 'page' : undefined} className={active ? 'is-active' : ''}>
          <Icon size={19} aria-hidden="true" /><span>{item.shortLabel || item.label}</span>
        </Link>;
      })}
      {secondaryItems.length > 0 && <button type="button" className={drawerOpen ? 'is-active' : ''} aria-expanded={drawerOpen} aria-controls="portal-shell-mobile-drawer" onClick={() => setDrawerOpen(true)}>
        <MoreHorizontal size={19} aria-hidden="true" /><span>Lainnya</span>
      </button>}
    </nav>}

    {drawerOpen && <div className="portal-shell-drawer-layer">
      <button type="button" className="portal-shell-drawer-backdrop backdrop-blur-sm" aria-label="Tutup menu lainnya" onClick={closeDrawer} />
      <aside id="portal-shell-mobile-drawer" className="portal-shell-drawer" role="dialog" aria-modal="true" aria-label={`Menu lainnya ${roleLabel}`}>
        <div className="portal-shell-drawer-header">
          <div className="portal-shell-drawer-account">
            <span className="portal-shell-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : <UserRound size={19} />}</span>
            <span><strong>{user.name || roleLabel}</strong><small>{user.email || roleLabel}</small></span>
          </div>
          <button type="button" className="portal-shell-drawer-close" aria-label="Tutup menu" onClick={closeDrawer}><X size={20} /></button>
        </div>
        <nav className="portal-shell-drawer-nav" aria-label="Menu sekunder">
          {secondaryItems.map((item) => <MenuLink key={item.key || item.href || item.label} item={item} pathname={pathname} hash={hash} onClick={closeDrawer} />)}
        </nav>
        <div className="portal-shell-drawer-footer">
          {logoutError && <p className="participant-alert" role="alert">{logoutError}</p>}
          {profileControl}
          <ActionButton variant="danger" size="lg" type="button" onClick={logout} loading={loggingOut} className="w-full !justify-start">
            <LogOut size={19} aria-hidden="true" />{loggingOut ? 'Keluar...' : 'Logout'}
          </ActionButton>
        </div>
      </aside>
    </div>}
  </div>;
}
