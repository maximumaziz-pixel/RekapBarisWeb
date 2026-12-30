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

function MenuSearch({ query, onChange, onClear, label }) {
  return <div className="relative mb-2 px-1">
    <input
      type="search"
      value={query}
      onChange={(event) => onChange(event.target.value)}
      placeholder="Cari menu..."
      aria-label={label}
      className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 pr-10 text-sm text-slate-900 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/30 dark:border-white/15 dark:bg-slate-900 dark:text-white"
    />
    {query && <button type="button" onClick={onClear} aria-label="Hapus pencarian menu" className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10">
      <X size={16} aria-hidden="true" />
    </button>}
  </div>;
}

function renderMenuItems(items, { pathname, hash, onClick, collapsed = false }) {
  if (!items.length) return <p className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">Tidak ada menu yang cocok.</p>;
  return items.flatMap((item, index) => {
    const startsGroup = item.group && item.group !== items[index - 1]?.group;
    return [
      startsGroup
        ? collapsed
          ? <div key={`group-${item.group}-${item.key || item.href || index}`} className="mx-auto my-2 h-px w-8 bg-slate-300/70 dark:bg-white/15" aria-hidden="true" />
          : <div key={`group-${item.group}-${item.key || item.href || index}`} className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">{item.group}</div>
        : null,
      <MenuLink key={item.key || item.href || item.label} item={item} pathname={pathname} hash={hash} onClick={onClick} />,
    ];
  });
}

export default function ResponsivePortalShell({
  user,
  roleLabel,
  storageKey,
  shellClassName = '',
  primaryItems,
  secondaryItems,
  sidebarItems,
  profileHref,
  hideSidebarProfile = false,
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
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || user?.image || '');
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [drawerQuery, setDrawerQuery] = useState('');
  const [failedAvatarUrl, setFailedAvatarUrl] = useState('');
  const hideBottomNavigation = primaryItems.length <= 1 && secondaryItems.length === 0;
  const searchableMenus = sidebarItems.length >= 6;
  const filterMenus = (items, query) => {
    const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');
    if (!normalizedQuery) return items;
    return items.filter((item) => `${item.label || ''} ${item.group || ''}`.toLocaleLowerCase('id-ID').includes(normalizedQuery));
  };
  const filteredSidebarItems = filterMenus(sidebarItems, sidebarQuery);
  const filteredSecondaryItems = filterMenus(secondaryItems, drawerQuery);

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
    setAvatarUrl(user?.avatarUrl || user?.image || '');
  }, [user?.avatarUrl, user?.image]);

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

  useEffect(() => {
    setDrawerOpen(false);
    setAccountMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) {
      setDrawerQuery('');
      return undefined;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        setAccountMenuOpen(false);
      }
    };
    const closeOnOutsideClick = (event) => {
      if (!event.target?.closest?.('.portal-shell-account-control')) setAccountMenuOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOnOutsideClick);
    };
  }, []);

  const closeDrawer = () => setDrawerOpen(false);
  const openProfile = () => {
    closeDrawer();
    setAccountMenuOpen(false);
    onProfile?.();
  };
  const logout = async () => {
    if (loggingOut) return;
    setLogoutError('');
    if (onLogoutAction) {
      closeDrawer();
      setAccountMenuOpen(false);
      setLoggingOut(true);
      try {
        await onLogoutAction();
      } catch (error) {
        setLogoutError(error instanceof Error ? error.message : 'Logout tidak dapat diproses.');
        setAccountMenuOpen(true);
      } finally {
        setLoggingOut(false);
      }
      return;
    }
    closeDrawer();
    setAccountMenuOpen(false);
    setLoggingOut(true);
    try {
      await logoutWithExpress();
      window.location.assign('/login');
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Logout tidak dapat diproses.');
      setLoggingOut(false);
      setAccountMenuOpen(true);
    }
  };
  const profileControl = profileHref
    ? <Link href={profileHref} title="Profil" aria-label="Profil" className={`portal-shell-link${pathname === profileHref ? ' is-active' : ''}`} onClick={closeDrawer}><UserRound size={19} aria-hidden="true" /><span>Profil</span></Link>
    : <button type="button" className="portal-shell-link" title="Profil" aria-label="Profil" onClick={openProfile}><UserRound size={19} aria-hidden="true" /><span>Profil</span></button>;
  const userName = user?.name?.trim() || '';
  const profileAvatar = avatarUrl
    ? failedAvatarUrl === avatarUrl
      ? userName
        ? userName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('id-ID')
        : <UserRound size={18} aria-hidden="true" />
      : <img src={avatarUrl} alt="" decoding="async" loading="lazy" onError={() => setFailedAvatarUrl(avatarUrl)} />
    : userName
      ? userName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('id-ID')
      : <UserRound size={18} aria-hidden="true" />;
  const accountMenu = <div className="portal-shell-account-menu absolute right-0 top-full z-[70] mt-2 w-[min(20rem,calc(100vw_-_1rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl dark:border-amber-400/25 dark:bg-slate-900 dark:text-slate-100" role="menu" aria-label="Menu akun">
    <div className="border-b border-slate-200 px-4 py-3 dark:border-white/10">
      <strong className="block truncate text-sm">{user?.name || roleLabel}</strong>
      {user?.email && <small className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</small>}
      <span className="mt-2 inline-flex rounded-full border border-amber-500/50 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-amber-900 dark:border-amber-400/45 dark:text-amber-300">{roleLabel}</span>
    </div>
    {profileHref
      ? <Link href={profileHref} role="menuitem" className="block px-4 py-3 text-sm hover:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 dark:hover:bg-white/5" onClick={() => { closeDrawer(); setAccountMenuOpen(false); }}>Pengaturan Profil</Link>
      : <button type="button" role="menuitem" className="block w-full px-4 py-3 text-left text-sm hover:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 dark:hover:bg-white/5" onClick={openProfile}>Pengaturan Profil</button>}
    <Link href="/" role="menuitem" className="block px-4 py-3 text-sm hover:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 dark:hover:bg-white/5" onClick={() => { closeDrawer(); setAccountMenuOpen(false); }}>Kembali ke Beranda</Link>
    {logoutError && <p className="mx-3 my-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">{logoutError}</p>}
    <button type="button" role="menuitem" className="m-2 flex min-h-11 w-[calc(100%-1rem)] items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-4 text-left text-sm font-semibold text-red-700 hover:bg-red-500/20 disabled:opacity-60 dark:text-red-300" onClick={logout} disabled={loggingOut}>
      <LogOut size={17} aria-hidden="true" />{loggingOut ? 'Keluar...' : 'Logout'}
    </button>
  </div>;
  const topProfileControl = <div className="portal-shell-account-control relative">
    <button
      type="button"
      className="portal-shell-header-avatar ring-2 ring-amber-400/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
      title="Menu akun"
      aria-label="Menu akun"
      aria-haspopup="menu"
      aria-expanded={accountMenuOpen}
      onClick={() => setAccountMenuOpen((open) => !open)}
    >{profileAvatar}</button>
    {accountMenuOpen && accountMenu}
  </div>;

  return <div className={`participant-app responsive-portal-shell${shellClassName ? ` ${shellClassName}` : ''}${hideBottomNavigation ? ' has-no-bottom-nav' : ''}${collapsed ? ' is-collapsed' : ''}${isScoringRoute ? ' is-scoring-route' : ''}`}>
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
        {searchableMenus && !collapsed && <MenuSearch query={sidebarQuery} onChange={setSidebarQuery} onClear={() => setSidebarQuery('')} label="Cari menu sidebar" />}
        {renderMenuItems(filteredSidebarItems, { pathname, hash, collapsed })}
      </nav>
      <div className="portal-shell-sidebar-footer">
        {logoutError && <p className="participant-alert" role="alert">{logoutError}</p>}
        {!hideSidebarProfile && profileControl}
        <button type="button" className="portal-shell-link portal-shell-logout" title="Logout" aria-label="Logout" onClick={logout} disabled={loggingOut}><LogOut size={19} aria-hidden="true" /><span>{loggingOut ? 'Keluar...' : 'Logout'}</span></button>
      </div>
    </aside>

    <header className={`portal-shell-mobile-header glass-nav${accountMenuOpen ? ' !z-[70]' : ''}`}>
      <Link href="/" className="portal-shell-mobile-brand" aria-label="REKAPBARIS">
        <img className="portal-shell-brand-mark" src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" /><strong className="font-brand-nav">RekapBaris</strong>
      </Link>
      <span className="portal-shell-role-badge min-w-0 shrink-0 rounded-full !border-amber-500/50 !bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold tracking-wide !text-amber-900 dark:!border-amber-400/45 dark:!bg-amber-400/15 dark:!text-amber-300 whitespace-nowrap">{roleLabel.toLocaleUpperCase('id-ID')}</span>
      <ThemeSwitcher compact className="portal-shell-theme-switcher hud-theme-switcher--nav" />
      {topProfileControl}
    </header>

    <main className={`portal-shell-main${hideBottomNavigation ? '' : ' pb-[calc(env(safe-area-inset-bottom)+88px)] md:pb-8'}`}>
      <div className={`portal-shell-topbar glass-nav${accountMenuOpen ? ' !z-[70]' : ''}`}>
        <span className="portal-shell-role-badge mr-auto rounded-full border border-amber-500/50 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-amber-900 dark:border-amber-400/45 dark:bg-amber-400/15 dark:text-amber-300 whitespace-nowrap shrink-0">{roleLabel}</span>
        <ThemeSwitcher compact className="portal-shell-theme-switcher hud-theme-switcher--nav" />
        {topProfileControl}
      </div>
      <div className={`portal-shell-page-content${pageContentClassName ? ` ${pageContentClassName}` : ''}`}>{children}</div>
    </main>

    {!hideBottomNavigation && <nav className={`portal-shell-bottom-nav glass-nav${primaryItems.length === 2 && secondaryItems.length === 0 ? ' has-two-primary' : ''}${primaryItems.length === 3 && secondaryItems.length === 0 ? ' has-three-primary' : ''}${primaryItems.length === 4 && secondaryItems.length === 0 ? ' has-four-primary' : ''}`} aria-label={`Navigasi ${roleLabel}`}>
      {primaryItems.map((item) => {
        const Icon = item.icon;
        const active = item.active ? item.active(pathname, hash) : pathname === (item.href || '').split('#')[0];
        const itemClassName = `${active ? 'is-active' : ''}${item.accent ? ' ring-1 ring-amber-400/60 !text-amber-800 dark:!text-amber-300' : ''}`;
        if (item.onSelect || item.onClick) return <button key={item.key || item.href || item.label} type="button" title={item.label} aria-label={item.label} aria-current={active ? 'page' : undefined} className={itemClassName} onClick={() => { closeDrawer(); (item.onSelect || item.onClick)(); }}>
          <Icon size={19} aria-hidden="true" /><span>{item.shortLabel || item.mobileLabel || item.label}</span>
        </button>;
        return <Link key={item.key || item.href || item.label} href={item.href || '#'} title={item.label} aria-label={item.label} aria-current={active ? 'page' : undefined} className={itemClassName}>
          <Icon size={19} aria-hidden="true" /><span>{item.shortLabel || item.mobileLabel || item.label}</span>
        </Link>;
      })}
      {secondaryItems.length > 0 && <button type="button" className={drawerOpen || secondaryItems.some((item) => item.active ? item.active(pathname, hash) : pathname === (item.href || '').split('#')[0]) ? 'is-active' : ''} aria-expanded={drawerOpen} aria-controls="portal-shell-mobile-drawer" onClick={() => setDrawerOpen(true)}>
        <MoreHorizontal size={19} aria-hidden="true" /><span>Lainnya</span>
      </button>}
    </nav>}

    {drawerOpen && <div className="portal-shell-drawer-layer">
      <button type="button" className="portal-shell-drawer-backdrop backdrop-blur-sm" aria-label="Tutup menu lainnya" onClick={closeDrawer} />
      <aside id="portal-shell-mobile-drawer" className="portal-shell-drawer" role="dialog" aria-modal="true" aria-label={`Menu lainnya ${roleLabel}`}>
        <div className="portal-shell-drawer-header">
          <div className="portal-shell-drawer-account">
            <span className="portal-shell-avatar">{profileAvatar}</span>
            <span className="min-w-0"><strong>{user?.name || roleLabel}</strong><small>{user?.email || ''}</small><span className="inline-flex w-fit rounded-full border border-amber-500/50 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:border-amber-400/45 dark:bg-amber-400/15 dark:text-amber-300">{roleLabel}</span></span>
          </div>
          <button type="button" className="portal-shell-drawer-close modal-close-button" aria-label="Tutup menu" onClick={closeDrawer}><X size={20} /></button>
        </div>
        {searchableMenus && <MenuSearch query={drawerQuery} onChange={setDrawerQuery} onClear={() => setDrawerQuery('')} label="Cari menu drawer" />}
        <nav className="portal-shell-drawer-nav" aria-label="Menu sekunder">
          {renderMenuItems(filteredSecondaryItems, { pathname, hash, onClick: closeDrawer })}
        </nav>
        <div className="portal-shell-drawer-footer">
          {logoutError && <p className="participant-alert" role="alert">{logoutError}</p>}
          {!hideSidebarProfile && profileControl}
          <ActionButton variant="danger" size="lg" type="button" onClick={logout} loading={loggingOut} disabled={loggingOut} className="w-full !justify-start">
            <LogOut size={19} aria-hidden="true" />{loggingOut ? 'Keluar...' : 'Logout'}
          </ActionButton>
        </div>
      </aside>
    </div>}
  </div>;
}
