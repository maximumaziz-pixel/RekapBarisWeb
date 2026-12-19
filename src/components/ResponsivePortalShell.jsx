'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, LogOut, MoreHorizontal, UserRound, X } from 'lucide-react';
import ThemeSwitcher from '../../components/ThemeSwitcher';
import { logoutWithExpress } from '../../utils/express-auth-client.js';

function readCollapsedPreference(storageKey) {
  try {
    return window.localStorage.getItem(storageKey) === 'true';
  } catch (error) {
    console.warn('Preferensi sidebar tidak dapat dibaca.', error);
    return false;
  }
}

function MenuLink({ item, pathname, hash = '', onClick, compact = false }) {
  const active = item.active ? item.active(pathname, hash) : pathname === item.href.split('#')[0];
  const Icon = item.icon;
  return <Link
    href={item.href}
    title={item.label}
    aria-label={item.label}
    aria-current={active ? 'page' : undefined}
    className={`portal-shell-link${active ? ' is-active' : ''}${compact ? ' is-compact' : ''}`}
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
  isScoringRoute = false,
  children,
}) {
  const pathname = usePathname() || '';
  const [hash, setHash] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || user.image || '');
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setCollapsed(readCollapsedPreference(storageKey));
  }, [storageKey]);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, String(collapsed));
    } catch (error) {
      console.warn('Preferensi sidebar tidak dapat disimpan.', error);
    }
  }, [collapsed, storageKey]);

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

  return <div className={`participant-app responsive-portal-shell${collapsed ? ' is-collapsed' : ''}${isScoringRoute ? ' is-scoring-route' : ''}`}>
    <aside className="portal-shell-sidebar" aria-label={`Menu ${roleLabel}`}>
      <div className="portal-shell-sidebar-heading">
        <Link href={sidebarItems[0]?.href || '/'} className="portal-shell-brand" title="RekapBaris">
          <span className="portal-shell-brand-mark">RB</span>
          <span className="portal-shell-brand-copy"><strong>REKAPBARIS</strong><small>{roleLabel}</small></span>
        </Link>
        <button type="button" className="portal-shell-collapse" aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'} aria-expanded={!collapsed} title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'} onClick={() => setCollapsed((value) => !value)}>
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </div>
      <div className="portal-shell-account">
        <span className="portal-shell-avatar">{avatarUrl ? <img src={avatarUrl} alt="" decoding="async" loading="lazy" /> : <UserRound size={19} />}</span>
        <span><strong>{user.name || roleLabel}</strong><small>{roleLabel}</small></span>
      </div>
        <nav className="portal-shell-nav" aria-label={`Menu utama ${roleLabel}`}>
          {sidebarItems.map((item) => <MenuLink key={item.href} item={item} pathname={pathname} hash={hash} />)}
      </nav>
      <div className="portal-shell-sidebar-footer">
        {logoutError && <p className="participant-alert" role="alert">{logoutError}</p>}
        {profileControl}
        <button type="button" className="portal-shell-link portal-shell-logout" title="Logout" aria-label="Logout" onClick={logout} disabled={loggingOut}><LogOut size={19} aria-hidden="true" /><span>{loggingOut ? 'Keluar...' : 'Logout'}</span></button>
      </div>
    </aside>

    <header className="portal-shell-mobile-header">
      <Link href={sidebarItems[0]?.href || '/'} className="portal-shell-mobile-brand" aria-label="REKAPBARIS">
        <span className="portal-shell-brand-mark">RB</span><strong>REKAPBARIS</strong>
      </Link>
      <span className="portal-shell-role-badge">{roleLabel}</span>
      <ThemeSwitcher compact className="portal-shell-theme-switcher hud-theme-switcher--nav" />
    </header>

    <main className="portal-shell-main">
      <div className="portal-shell-page-content">{children}</div>
    </main>

    <nav className={`portal-shell-bottom-nav${primaryItems.length === 3 ? ' has-three-primary' : ''}`} aria-label={`Navigasi ${roleLabel}`}>
      {primaryItems.map((item) => {
        const Icon = item.icon;
        const active = item.active ? item.active(pathname, hash) : pathname === item.href.split('#')[0];
        return <Link key={item.key || item.href} href={item.href} title={item.label} aria-label={item.label} aria-current={active ? 'page' : undefined} className={active ? 'is-active' : ''}>
          <Icon size={19} aria-hidden="true" /><span>{item.shortLabel || item.label}</span>
        </Link>;
      })}
      <button type="button" className={drawerOpen ? 'is-active' : ''} aria-expanded={drawerOpen} aria-controls="portal-shell-mobile-drawer" onClick={() => setDrawerOpen(true)}>
        <MoreHorizontal size={19} aria-hidden="true" /><span>Lainnya</span>
      </button>
    </nav>

    {drawerOpen && <div className="portal-shell-drawer-layer">
      <button type="button" className="portal-shell-drawer-backdrop" aria-label="Tutup menu lainnya" onClick={closeDrawer} />
      <aside id="portal-shell-mobile-drawer" className="portal-shell-drawer" role="dialog" aria-modal="true" aria-label={`Menu lainnya ${roleLabel}`}>
        <div className="portal-shell-drawer-header">
          <div className="portal-shell-drawer-account">
            <span className="portal-shell-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : <UserRound size={19} />}</span>
            <span><strong>{user.name || roleLabel}</strong><small>{user.email || roleLabel}</small></span>
          </div>
          <button type="button" className="portal-shell-drawer-close" aria-label="Tutup menu" onClick={closeDrawer}><X size={20} /></button>
        </div>
        <nav className="portal-shell-drawer-nav" aria-label="Menu sekunder">
          {secondaryItems.map((item) => <MenuLink key={item.href} item={item} pathname={pathname} hash={hash} onClick={closeDrawer} />)}
        </nav>
        <div className="portal-shell-drawer-footer">
          {profileControl}
          <button type="button" className="portal-shell-link portal-shell-logout" onClick={logout} disabled={loggingOut}><LogOut size={19} aria-hidden="true" /><span>{loggingOut ? 'Keluar...' : 'Logout'}</span></button>
        </div>
      </aside>
    </div>}
  </div>;
}
