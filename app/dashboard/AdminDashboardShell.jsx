'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Ticket,
  Trophy,
  UserRound,
  Users,
  Vote,
  X,
} from 'lucide-react';
import DashboardWelcomeBanner from '../../src/components/DashboardWelcomeBanner.jsx';

const sections = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'registrations', label: 'Pendaftaran', icon: ClipboardList },
  { id: 'scoring-config', label: 'Konfigurasi Nilai', icon: SlidersHorizontal },
  { id: 'participant-config', label: 'Konfigurasi Peserta Lomba', icon: Users },
  { id: 'score-edit', label: 'Edit Nilai & Penalti', icon: ShieldCheck },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'ranking-config', label: 'Konfigurasi Peringkat', icon: BadgeCheck },
  { id: 'announcement', label: 'Konfigurasi Pengumuman', icon: Megaphone },
  { id: 'users', label: 'Manajemen Akun', icon: Users },
  { id: 'events', label: 'Manajemen Event', icon: CalendarDays },
  { id: 'event-summary', label: 'Rekap Event', icon: ClipboardList },
  { id: 'voting-config', label: 'Konfigurasi E-Voting', icon: Vote },
  { id: 'ticketing-config', label: 'Konfigurasi E-Ticketing', icon: Ticket },
  { id: 'scanner', label: 'QR Scanner', icon: ScanLine },
  { id: 'payments', label: 'Rekap Transaksi', icon: CreditCard },
  { id: 'merch', label: 'Katalog', icon: ShoppingBag },
];

const primaryMenuIds = ['overview', 'registrations', 'events', 'scoring-config'];
const shortLabels = {
  overview: 'Home',
  registrations: 'Daftar',
  events: 'Event',
  'scoring-config': 'Nilai',
};
const menuGroups = [
  {
    title: 'Manajemen Event & Pendaftaran',
    icon: CalendarDays,
    sections: ['events', 'registrations', 'participant-config', 'event-summary'],
  },
  {
    title: 'Konfigurasi & Operasional Penilaian',
    icon: SlidersHorizontal,
    sections: ['scoring-config', 'score-edit', 'leaderboard', 'ranking-config'],
  },
  {
    title: 'E-Voting, E-Ticketing & QR Scanner',
    icon: Vote,
    sections: ['voting-config', 'ticketing-config', 'scanner', 'payments'],
  },
  {
    title: 'Katalog, Akun & Pengumuman',
    icon: ShoppingBag,
    sections: ['merch', 'users', 'announcement'],
  },
];

function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

function Metric({ label, value, icon: Icon, tone = '' }) {
  const formattedValue = typeof value === 'number' ? value.toLocaleString('id-ID') : value;
  return (
    <div className={`metric-card ${tone ? `metric-${tone}` : ''}`}>
      <div className="metric-top"><span>{label}</span><Icon size={17} /></div>
      <strong>{formattedValue}</strong>
      <span className="metric-caption">Data seluruh periode</span>
    </div>
  );
}

function DashboardSidebar({ roleLabel, menus, activeSection, collapsed, onToggleCollapsed, onSelect, onProfile, onLogout }) {
  return (
    <aside className="dashboard-app-sidebar" aria-label={`Menu ${roleLabel}`}>
      <div className="dashboard-app-sidebar-header">
        <div className="dashboard-app-brand" title="RekapBaris">
          <span className="dashboard-app-brand-mark">RB</span>
          <span className="dashboard-app-brand-copy">
            <strong>REKAPBARIS</strong><small>{roleLabel.toLocaleUpperCase('id-ID')}</small>
          </span>
        </div>
        <button
          type="button"
          className="dashboard-app-collapse"
          aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          onClick={onToggleCollapsed}
        >
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </div>
      <nav className="dashboard-app-sidebar-nav">
        {menus.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-current={id === activeSection ? 'page' : undefined}
            className={id === activeSection ? 'is-active' : ''}
            onClick={() => onSelect(id)}
          >
            <Icon size={19} aria-hidden="true" /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="dashboard-app-sidebar-footer">
        <button type="button" title="Profil" aria-label="Profil" onClick={onProfile}>
          <UserRound size={18} aria-hidden="true" /><span>Profil</span>
        </button>
        <button type="button" title="Logout" aria-label="Logout" onClick={onLogout}>
          <LogOut size={18} aria-hidden="true" /><span>Logout</span>
        </button>
      </div>
    </aside>
  );
}

function MobileNavigation({ user, roleLabel, menus, activeSection, drawerOpen, setDrawerOpen, onSelect, onProfile, onLogout }) {
  const [mounted, setMounted] = useState(false);
  const primaryMenus = menus
    .filter(({ id }) => primaryMenuIds.includes(id))
    .map((item) => ({ ...item, shortLabel: shortLabels[item.id] }));
  const secondaryMenus = menus.filter(({ id }) => !primaryMenuIds.includes(id));

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [drawerOpen]);

  const selectMenu = (id) => {
    onSelect(id);
    setDrawerOpen(false);
  };

  return (
    <>
      <nav className="dashboard-mobile-bottom-nav" aria-label={`Navigasi ${roleLabel}`}>
        {primaryMenus.map(({ id, shortLabel, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={id === activeSection ? 'is-active' : ''}
            aria-current={id === activeSection ? 'page' : undefined}
            onClick={() => selectMenu(id)}
          >
            <Icon size={19} aria-hidden="true" /><span>{shortLabel || label}</span>
          </button>
        ))}
        <button type="button" aria-expanded={drawerOpen} aria-controls="admin-mobile-drawer" onClick={() => setDrawerOpen(true)}>
          <SlidersHorizontal size={19} aria-hidden="true" /><span>Lainnya</span>
        </button>
      </nav>
      {mounted && drawerOpen && createPortal(
        <div className="dashboard-mobile-drawer-layer">
          <button
            type="button"
            className="dashboard-mobile-drawer-backdrop"
            aria-label="Tutup menu"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            id="admin-mobile-drawer"
            className="dashboard-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={`Menu lainnya ${roleLabel}`}
          >
            <div className="dashboard-mobile-drawer-header">
              <div className="dashboard-mobile-account">
                <span className="dashboard-mobile-account-avatar">
                  {user?.avatarUrl || user?.image ? <img src={user.avatarUrl || user.image} alt="" /> : <UserRound size={20} />}
                </span>
                <span><strong>{user?.name || roleLabel}</strong><small>{roleLabel}{user?.email ? ` · ${user.email}` : ''}</small></span>
              </div>
              <button type="button" className="dashboard-mobile-drawer-close" aria-label="Tutup menu" onClick={() => setDrawerOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <nav className="dashboard-mobile-drawer-links" aria-label="Menu sekunder">
              {secondaryMenus.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" className={id === activeSection ? 'is-active' : ''} aria-current={id === activeSection ? 'page' : undefined} onClick={() => selectMenu(id)}>
                  <Icon size={18} aria-hidden="true" /><span>{label}</span>
                </button>
              ))}
            </nav>
            <div className="dashboard-mobile-drawer-account-actions">
              <button type="button" onClick={() => { onProfile(); setDrawerOpen(false); }}>
                <UserRound size={18} aria-hidden="true" />Profil
              </button>
              <button type="button" onClick={onLogout}><LogOut size={18} aria-hidden="true" />Logout</button>
            </div>
          </aside>
        </div>,
        document.body,
      )}
    </>
  );
}

export default function AdminDashboardShell({ user, summary, activeSection = 'overview', children, onSelect, onLogout, onEditProfile }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const roleLabel = user?.role === 'ADMIN' ? 'Admin' : 'Tim Rekap';
  const menus = sections.filter(({ id }) => id !== 'payments' || user?.role === 'ADMIN');

  useEffect(() => {
    try {
      setSidebarCollapsed(window.localStorage.getItem(`rb-dashboard-sidebar-collapsed:${user?.role || 'ADMIN'}`) === 'true');
    } catch (error) {
      console.warn('Preferensi sidebar dashboard tidak dapat dibaca.', error);
    }
  }, [user?.role]);

  useEffect(() => {
    try {
      window.localStorage.setItem(`rb-dashboard-sidebar-collapsed:${user?.role || 'ADMIN'}`, String(sidebarCollapsed));
    } catch (error) {
      console.warn('Preferensi sidebar dashboard tidak dapat disimpan.', error);
    }
  }, [sidebarCollapsed, user?.role]);

  return (
    <section className={`dashboard-app-shell-active dashboard-page dashboard-app-page admin-dashboard-page${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
      <header className="topbar border-b border-brand-border bg-brand-bg text-brand-text transition-colors duration-150 dashboard-mobile-header">
        <div className="topbar-inner dashboard-mobile-topbar-inner">
          <a className="brand" href="/dashboard" aria-label="Rekap Baris, ke dashboard">
            <img src="/assets/logo.png" alt="Rekap Baris" decoding="async" />
            <span>rekap<span className="brand-light">baris</span><small>.com</small></span>
          </a>
          <span className="dashboard-mobile-role-badge">{user?.name || roleLabel}</span>
          <button type="button" className="icon-button" aria-label="Buka navigasi" onClick={() => setDrawerOpen(true)}>
            <Menu size={19} aria-hidden="true" />
          </button>
        </div>
      </header>
      <DashboardSidebar
        roleLabel={roleLabel}
        menus={menus}
        activeSection={activeSection}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((value) => !value)}
        onSelect={onSelect}
        onProfile={onEditProfile}
        onLogout={onLogout}
      />
      <main className="dashboard-app-main">
        <div className="dashboard-heading dashboard-heading-banner">
          <DashboardWelcomeBanner
            variant="blue"
            name={user?.name || roleLabel}
            role={roleLabel}
            image={user?.avatarUrl || user?.image}
            message="Kelola event, penilaian, akun, dan transaksi dari satu tempat."
          />
        </div>
        <div className="dashboard-content">
          {children ? children : <>
          <div className="dashboard-welcome">
            <div><span className="eyebrow">RINGKASAN PLATFORM</span><h2>Aktivitas Rekap Baris</h2></div>
            <span className="live-pill"><i /> DATA TERBARU</span>
          </div>
          <div className="dashboard-metric-grid">
            <Metric label="Jumlah akun" value={summary.users} icon={Users} />
            <Metric label="Akun menunggu verifikasi" value={summary.pendingUsers} icon={ClipboardList} tone="yellow" />
            <Metric label="Jumlah event" value={summary.events} icon={CalendarDays} />
            <Metric label="Event menunggu verifikasi" value={summary.pendingEvents || 0} icon={ClipboardList} tone="yellow" />
            <Metric label="Suara E-Voting masuk" value={summary.votingVotes} icon={Trophy} />
            <Metric label="Tiket terjual" value={summary.ticketSales} icon={Ticket} />
            <Metric label="Produk katalog" value={summary.merchProducts} icon={ShoppingBag} />
            <Metric label="Pendapatan produk" value={formatCurrency(summary.merchRevenue)} icon={CreditCard} />
          </div>
          <section className="dashboard-menu-groups" aria-label="Kategori menu pengelolaan">
            {menuGroups.map(({ title, icon: GroupIcon, sections: sectionIds }) => (
              <article className="dashboard-menu-group" key={title}>
                <div className="dashboard-menu-group-heading"><GroupIcon size={20} aria-hidden="true" /><h3>{title}</h3></div>
                <div className="dashboard-menu-group-links">
                  {sectionIds.map((id) => {
                    const item = menus.find((candidate) => candidate.id === id);
                    if (!item) return null;
                    const ItemIcon = item.icon;
                    return (
                      <button type="button" key={item.id} onClick={() => onSelect(item.id)}>
                        <ItemIcon size={15} aria-hidden="true" /><span>{item.label}</span><ArrowRight size={14} />
                      </button>
                    );
                  })}
                </div>
              </article>
            ))}
          </section>
          <div className="dashboard-panels">
            <div className="dashboard-panel">
              <div className="panel-heading">
                <div><span className="eyebrow">PERLU TINDAKAN</span><h3>Verifikasi akun</h3></div>
                <button className="text-link" type="button" onClick={() => onSelect('users')}>Buka Manajemen Akun <ArrowRight size={14} /></button>
              </div>
              <p className="empty-inline">
                {summary.pendingUsers
                  ? `${summary.pendingUsers} akun menunggu verifikasi. Buka Manajemen Akun untuk meninjau seluruh pengajuan.`
                  : 'Tidak ada akun yang menunggu verifikasi.'}
              </p>
            </div>
            <div className="dashboard-panel revenue-panel">
              <span className="eyebrow">PEMBAYARAN TERVERIFIKASI</span>
              <strong>{formatCurrency(summary.revenue)}</strong>
              <p>{summary.settledPayments} transaksi berhasil tercatat.</p>
              <div className="revenue-decoration"><CreditCard size={27} /></div>
            </div>
          </div>
          </>}
          </div>
      </main>
      <MobileNavigation
        user={user}
        roleLabel={roleLabel}
        menus={menus}
        activeSection={activeSection}
        drawerOpen={drawerOpen}
        setDrawerOpen={setDrawerOpen}
        onSelect={onSelect}
        onProfile={onEditProfile}
        onLogout={onLogout}
      />
    </section>
  );
}
