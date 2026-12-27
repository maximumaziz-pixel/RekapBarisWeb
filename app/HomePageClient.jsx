'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { CalendarDays, House, LayoutDashboard, LogIn, Ticket, Trophy, UserRound, Vote } from 'lucide-react';
import ThemeSwitcher from '../components/ThemeSwitcher';
import ProfileSettingsModal from '../src/components/ProfileSettingsModal.jsx';
import { logoutWithExpress } from '../utils/express-auth-client.js';

const SourceHomePage = dynamic(
  () => import('../src/AppShared.jsx').then((module) => module.HomePage),
  { ssr: false, loading: () => <main className="min-h-screen bg-brand-bg p-8 text-brand-muted">Memuat beranda...</main> },
);
const SourceFooter = dynamic(
  () => import('../src/AppShared.jsx').then((module) => module.Footer),
  { ssr: false },
);
const WhatsAppFloat = dynamic(
  () => import('../src/components/WhatsAppFloat.jsx'),
  { ssr: false },
);

const navigation = [
  { id: 'home', href: '/', label: 'Home', mobileLabel: 'Home', icon: House },
  { id: 'event', href: '/events', label: 'Event', mobileLabel: 'Event', icon: CalendarDays },
  { id: 'result', href: '/results', label: 'Result', mobileLabel: 'Result', icon: Trophy },
  { id: 'e-voting', href: '/e-voting', label: 'E-Voting', mobileLabel: 'E-Voting', icon: Vote },
  { id: 'e-ticketing', href: '/ticketing', label: 'E-Ticketing', mobileLabel: 'E-Tiket', icon: Ticket },
];

const authResultMessages = {
  success: 'Berhasil masuk dengan akun Google.',
  pending: 'Akun masih menunggu persetujuan tim Rekap Baris.',
  blocked: 'Akun tidak dapat digunakan. Silakan hubungi Admin Rekap Baris.',
  cancelled: 'Proses masuk dengan Google dibatalkan.',
  account_conflict: 'Email ini sudah terhubung ke akun Google lain.',
  google_error: 'Login Google tidak berhasil. Silakan coba kembali.',
};

async function request(path) {
  const response = await fetch(path, { credentials: 'include', cache: 'no-store' });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) throw new Error(data?.error || `Permintaan gagal (HTTP ${response.status}).`);
  if (!data) throw new Error('Server mengembalikan respons yang tidak valid.');
  return data;
}

function dashboardPath(role) {
  if (['PARTICIPANT', 'PESERTA'].includes(role)) return '/peserta/dashboard';
  if (role === 'DEWAN_JURI') return '/juri/dashboard';
  return '/dashboard';
}

function isNavigationActive(pathname, href) {
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
}

export default function HomePageClient() {
  const router = useRouter();
  const pathname = usePathname();
  const [products, setProducts] = useState([]);
  const [catalogEntries, setCatalogEntries] = useState([]);
  const [events, setEvents] = useState([]);
  const [contentErrors, setContentErrors] = useState({});
  const [user, setUser] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const resetToken = url.searchParams.get('resetToken');
    if (resetToken) {
      router.replace(`/login?resetToken=${encodeURIComponent(resetToken)}`);
      return;
    }

    const authResult = url.searchParams.get('auth');
    if (!authResult) return;
    setAuthNotice(authResultMessages[authResult] || 'Hasil login Google tidak dikenali.');
    let googleReturnTo = '';
    try {
      googleReturnTo = window.sessionStorage.getItem('rb-google-return-to') || '';
      window.sessionStorage.removeItem('rb-google-return-to');
    } catch {
      googleReturnTo = '';
    }
    url.searchParams.delete('auth');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    if (authResult === 'success' && googleReturnTo.startsWith('/') && !googleReturnTo.startsWith('//')) {
      router.replace(googleReturnTo);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    const loadPublicContent = async () => {
      const eventListRequest = request('/api/events').then((data) => {
        if (!Array.isArray(data.events)) throw new Error('Respons daftar event dari server tidak valid.');
        return data.events;
      });
      const [productsResult, catalogResult, eventsResult] = await Promise.allSettled([
        request('/api/merch'),
        request('/api/catalog'),
        eventListRequest,
      ]);
      if (!active) return;
      if (productsResult.status === 'fulfilled') setProducts(productsResult.value.products || []);
      if (catalogResult.status === 'fulfilled') setCatalogEntries(catalogResult.value.entries || []);
      if (eventsResult.status === 'fulfilled') setEvents(eventsResult.value);
      setContentErrors({
        products: productsResult.status === 'rejected',
        catalog: catalogResult.status === 'rejected',
      });
    };
    const loadAccount = async () => {
      try {
        const result = await request('/api/auth/me');
        if (active) setUser(result.user || null);
      } catch (error) {
        if (active && error.message !== 'Silakan masuk terlebih dahulu.') setAccountError(error.message);
      }
    };
    loadPublicContent();
    loadAccount();
    return () => { active = false; };
  }, []);

  const logout = async () => {
    setLoggingOut(true);
    setAccountError('');
    try {
      await logoutWithExpress();
      setUser(null);
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : 'Logout tidak dapat diproses.');
    } finally {
      setLoggingOut(false);
    }
  };

  const profileRequest = (path, options) => {
    const apiPath = path === '/profile' || path === '/profile/photo'
      ? `/api/account${path}`
      : path.startsWith('/api/')
        ? path
        : `/api${path}`;
    const headers = new Headers(options?.headers || {});
    const isFormData = typeof FormData !== 'undefined' && options?.body instanceof FormData;
    if (!isFormData && options?.body && !(options.body instanceof Blob) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(apiPath, { credentials: 'include', ...options, headers }).then(async (response) => {
      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await response.json() : null;
      if (!response.ok) throw new Error(data?.error || `Permintaan gagal (HTTP ${response.status}).`);
      return data;
    });
  };

  const navigateFooter = (tab) => {
    const target = ({
      home: '/',
      event: '/events',
      events: '/events',
      result: '/results',
      results: '/results',
      'e-voting': '/e-voting',
      'e-ticketing': '/ticketing',
      voting: '/e-voting',
      tickets: '/ticketing',
      merch: '/merch',
      terms: '/terms',
      privacy: '/privacy',
      refund: '/refund-policy',
    })[tab] || '/';
    router.push(target);
  };

  return <div className="app-shell min-h-screen pb-24 md:pb-0 public-site-shell">
    <style jsx global>{`
      .public-site-shell .home-scroll-reveal {
        opacity: 1;
        transform: none;
        transition: none;
      }
    `}</style>
    <header className="topbar glass-nav sticky top-0 z-40 !h-14 md:!h-16 border-b border-brand-border bg-brand-bg text-brand-text">
      <div className="topbar-inner mx-auto max-w-7xl px-4 md:px-6 lg:px-8">
        <Link className="brand" href="/" aria-label="Rekap Baris, ke beranda">
          <img className="h-9 w-9 object-contain" src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" />
          <span className="!inline font-brand-nav text-sm font-bold tracking-tight text-slate-900 dark:text-white">RekapBaris</span>
        </Link>
        <nav className="desktop-nav" aria-label="Navigasi utama">
          {navigation.map(({ id, href, label, icon: Icon }) => {
            const active = isNavigationActive(pathname, href);
            return <Link className={`nav-link${active ? ' is-active' : ''}`} key={id} href={href} aria-current={active ? 'page' : undefined}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            </Link>;
          })}
        </nav>
        <div className="top-actions">
          <ThemeSwitcher compact className="hud-theme-switcher--nav" />
          {accountError && <span className="auth-page-alert" role="status">{accountError}</span>}
          {user ? <div className="user-menu md:!flex">
            <button className="user-avatar" type="button" aria-label="Edit profil" onClick={() => setProfileOpen(true)}>
              {user.avatarUrl || user.image
                ? <img src={user.avatarUrl || user.image} alt="" decoding="async" loading="lazy" />
                : <UserRound size={16} />}
            </button>
            <span className="user-name">{user.name?.split(' ')[0] || 'Akun'}</span>
            <Link
              className="user-avatar user-dashboard-button"
              href={dashboardPath(user.role)}
              aria-label="Dashboard"
              title="Dashboard"
            >
              <LayoutDashboard size={16} aria-hidden="true" />
            </Link>
            <button className="button button-outline button-small" type="button" onClick={logout} disabled={loggingOut}>{loggingOut ? 'Keluar...' : 'Keluar'}</button>
          </div> : <>
            <Link className="button button-outline login-button" href="/login"><LogIn size={15} />Masuk</Link>
          </>}
          <Link
            className="mobile-account-button min-h-9 items-center gap-1.5 rounded-full border border-brand-border px-3 text-xs font-semibold text-brand-text"
            href={user ? dashboardPath(user.role) : '/login'}
            aria-label={user ? 'Dashboard' : undefined}
            title={user ? 'Dashboard' : undefined}
          >
            {user ? <LayoutDashboard size={16} aria-hidden="true" /> : <><LogIn size={15} aria-hidden="true" />Masuk</>}
          </Link>
        </div>
      </div>
    </header>
    {authNotice && <div className="section-wrap form-alert" role="status">{authNotice}</div>}
    <SourceHomePage
      products={products}
      catalogEntries={catalogEntries}
      events={events}
      contentErrors={contentErrors}
      onRegister={() => router.push('/register')}
      onExplore={() => (document.getElementById('katalog') || document.getElementById('tentang'))?.scrollIntoView({ behavior: 'smooth' })}
      onOpenCatalog={() => router.push('/merch')}
      onTerms={() => router.push('/terms')}
      onPrivacy={() => router.push('/privacy')}
      onRefund={() => router.push('/refund-policy')}
    />
    <SourceFooter onNavigate={navigateFooter} />
    <WhatsAppFloat />
    {user && profileOpen && <ProfileSettingsModal
      user={user}
      onRequest={profileRequest}
      onClose={() => setProfileOpen(false)}
      onSaved={(updatedUser) => setUser((current) => ({ ...current, ...updatedUser }))}
    />}
    <nav className="public-bottom-nav glass-nav pb-[env(safe-area-inset-bottom)]" aria-label="Navigasi utama">
      {navigation.map(({ id, href, mobileLabel, icon: Icon }) => {
        const active = isNavigationActive(pathname, href);
        return <Link className={`public-bottom-nav-link${active ? ' is-active' : ''}`} href={href} aria-current={active ? 'page' : undefined} key={id}>
          <Icon size={19} strokeWidth={1.8} aria-hidden="true" /><span>{mobileLabel}</span>
        </Link>;
      })}
    </nav>
  </div>;
}
