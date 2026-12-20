'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { CalendarDays, House, LogIn, Ticket, Trophy, UserRound, Vote } from 'lucide-react';
import ProfileSettingsModal from '../src/components/ProfileSettingsModal.jsx';
import { logoutWithExpress } from '../utils/express-auth-client.js';

const SourceHomePage = dynamic(
  () => import('../src/App.jsx').then((module) => module.HomePage),
  { ssr: false, loading: () => <main className="min-h-screen bg-brand-bg p-8 text-brand-muted">Memuat beranda...</main> },
);
const SourceFooter = dynamic(
  () => import('../src/App.jsx').then((module) => module.Footer),
  { ssr: false },
);
const WhatsAppFloat = dynamic(
  () => import('../src/components/WhatsAppFloat.jsx'),
  { ssr: false },
);

const navigation = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', icon: House, href: '/' },
  { id: 'events', label: 'Event', mobileLabel: 'Event', icon: CalendarDays, href: '/events' },
  { id: 'results', label: 'Result', mobileLabel: 'Result', icon: Trophy, href: '/result' },
  { id: 'voting', label: 'E-Voting', mobileLabel: 'E-Voting', icon: Vote, href: '/e-voting' },
  { id: 'tickets', label: 'E-Ticketing', mobileLabel: 'E-Tiket', icon: Ticket, href: '/ticketing' },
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

function eventState(event) {
  if (event.isCompleted || event.status === 'COMPLETED') return 'Selesai';
  const now = Date.now();
  if (event.endsAt && new Date(event.endsAt).getTime() < now) return 'Selesai';
  if (event.startsAt && new Date(event.startsAt).getTime() <= now) return 'Berlangsung';
  return 'Tersedia';
}

function dashboardPath(role) {
  if (['PARTICIPANT', 'PESERTA'].includes(role)) return '/peserta/dashboard';
  if (role === 'DEWAN_JURI') return '/juri/dashboard';
  return '/dashboard';
}

export default function HomePageClient() {
  const router = useRouter();
  const [events, setEvents] = useState([]);
  const [products, setProducts] = useState([]);
  const [catalogEntries, setCatalogEntries] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [sortBy, setSortBy] = useState('Default');
  const [loading, setLoading] = useState(true);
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
      const [eventsResult, productsResult, catalogResult] = await Promise.allSettled([
        request('/api/events'),
        request('/api/merch'),
        request('/api/catalog'),
      ]);
      if (!active) return;
      if (eventsResult.status === 'fulfilled') setEvents(eventsResult.value.events || []);
      if (productsResult.status === 'fulfilled') setProducts(productsResult.value.products || []);
      if (catalogResult.status === 'fulfilled') setCatalogEntries(catalogResult.value.entries || []);
      setContentErrors({
        events: eventsResult.status === 'rejected',
        products: productsResult.status === 'rejected',
        catalog: catalogResult.status === 'rejected',
      });
      setLoading(false);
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

  const visibleEvents = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = events.filter((event) => {
      const searchable = `${event.name || ''} ${event.institution || ''} ${event.location || ''}`.toLowerCase();
      const matchesQuery = !query || searchable.includes(query);
      const matchesStatus = statusFilter === 'Semua' || eventState(event) === statusFilter;
      return matchesQuery && matchesStatus;
    });
    if (sortBy === 'Terbaru' || sortBy === 'Default') {
      return filtered.sort((left, right) => new Date(right.startsAt || 0).getTime() - new Date(left.startsAt || 0).getTime());
    }
    if (sortBy === 'Populer') {
      return filtered.sort((left, right) => (
        (Number(right.votes) || 0) + (Number(right.participants) || 0)
        - (Number(left.votes) || 0) - (Number(left.participants) || 0)
      ));
    }
    if (sortBy === 'Terdekat') {
      return filtered.sort((left, right) => (
        new Date(left.startsAt || '2999-01-01').getTime() - new Date(right.startsAt || '2999-01-01').getTime()
      ));
    }
    return filtered;
  }, [events, search, sortBy, statusFilter]);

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
      result: '/result',
      results: '/result',
      'e-voting': '/e-voting',
      'e-ticketing': '/ticketing',
      voting: '/e-voting',
      tickets: '/ticketing',
      merch: '/katalog',
      terms: '/terms',
      privacy: '/privacy',
      refund: '/refund-policy',
    })[tab] || '/';
    router.push(target);
  };

  return <div className="app-shell min-h-screen public-site-shell">
    <style jsx global>{`
      .public-site-shell .home-scroll-reveal {
        opacity: 1;
        transform: none;
        transition: none;
      }
    `}</style>
    <header className="topbar border-b border-brand-border bg-brand-bg text-brand-text">
      <div className="topbar-inner">
        <Link className="brand" href="/" aria-label="Rekap Baris, ke beranda">
          <img src="/assets/logo.png" alt="Rekap Baris" decoding="async" />
          <span>rekap<span className="brand-light">baris</span><small>.com</small></span>
        </Link>
        <nav className="desktop-nav" aria-label="Navigasi utama">
          {navigation.map(({ id, label, icon: Icon, href }) => <Link className={`nav-link capitalize${id === 'home' ? ' is-active' : ''}`} key={id} href={href}>
            <Icon size={18} strokeWidth={1.8} />{label}
          </Link>)}
        </nav>
        <div className="top-actions">
          {accountError && <span className="auth-page-alert" role="status">{accountError}</span>}
          {user ? <>
            <button className="user-avatar" type="button" aria-label="Edit profil" onClick={() => setProfileOpen(true)}>
              {user.avatarUrl || user.image
                ? <img src={user.avatarUrl || user.image} alt="" decoding="async" loading="lazy" />
                : <UserRound size={16} />}
            </button>
            <span className="user-name">{user.name?.split(' ')[0] || 'Akun'}</span>
            <Link className="button button-quiet button-small" href={dashboardPath(user.role)}>Dashboard</Link>
            <button className="button button-outline button-small" type="button" onClick={logout} disabled={loggingOut}>{loggingOut ? 'Keluar...' : 'Keluar'}</button>
          </> : <>
            <Link className="button button-quiet login-button" href="/login"><LogIn size={15} />Masuk</Link>
            <Link className="button button-primary header-signup" href="/register"><UserRound size={15} />Daftar</Link>
          </>}
        </div>
      </div>
    </header>
    {authNotice && <div className="section-wrap form-alert" role="status">{authNotice}</div>}
    <SourceHomePage
      events={events}
      directoryEvents={visibleEvents}
      search={search}
      setSearch={setSearch}
      statusFilter={statusFilter}
      setStatusFilter={setStatusFilter}
      sortBy={sortBy}
      setSortBy={setSortBy}
      products={products}
      catalogEntries={catalogEntries}
      contentErrors={contentErrors}
      loading={loading}
      onSelect={(event) => router.push(`/events/${encodeURIComponent(event.id)}`)}
      onRegister={() => router.push('/register')}
      onLogin={() => router.push('/login')}
      onExplore={() => document.getElementById('event')?.scrollIntoView({ behavior: 'smooth' })}
      onOpenVoting={() => router.push('/e-voting')}
      onOpenTicketing={() => router.push('/ticketing')}
      onOpenCatalog={() => router.push('/katalog')}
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
    <nav className="public-bottom-nav" aria-label="Navigasi utama">
      {navigation.map(({ id, mobileLabel, icon: Icon, href }) => <Link className={`public-bottom-nav-link${id === 'home' ? ' is-active' : ''}`} href={href} key={id}>
        <Icon size={19} strokeWidth={1.8} aria-hidden="true" /><span>{mobileLabel}</span>
      </Link>)}
    </nav>
  </div>;
}
