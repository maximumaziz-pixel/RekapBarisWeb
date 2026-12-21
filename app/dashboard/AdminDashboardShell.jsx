'use client';

import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Megaphone,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Ticket,
  Trophy,
  Users,
  Vote,
} from 'lucide-react';
import DashboardWelcomeBanner from '../../src/components/DashboardWelcomeBanner.jsx';
import ResponsivePortalShell from '../../src/components/ResponsivePortalShell.jsx';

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

export default function AdminDashboardShell({ user, summary, activeSection = 'overview', children, onSelect, onLogout, onEditProfile }) {
  const collapseKey = `rb-dashboard-sidebar-collapsed:${user?.role || 'ADMIN'}`;
  const roleLabel = user?.role === 'ADMIN' ? 'Admin' : 'Tim Rekap';
  const menus = sections.filter(({ id }) => id !== 'payments' || user?.role === 'ADMIN');
  const dashboardMenus = menus.map((item) => ({
    ...item,
    key: item.id,
    shortLabel: shortLabels[item.id] || item.label,
    active: () => item.id === activeSection,
    onSelect: () => onSelect(item.id),
  }));
  const primaryItems = dashboardMenus.filter(({ id }) => primaryMenuIds.includes(id));
  const secondaryItems = dashboardMenus.filter(({ id }) => !primaryMenuIds.includes(id));

  return (
    <ResponsivePortalShell
      user={user}
      roleLabel={roleLabel}
      storageKey={collapseKey}
      homeHref="/dashboard"
      homeAction={() => onSelect('overview')}
      sidebarItems={dashboardMenus}
      primaryItems={primaryItems}
      secondaryItems={secondaryItems}
      onProfile={onEditProfile}
      onLogout={onLogout}
      pageContentClassName="!max-w-none"
    >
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
    </ResponsivePortalShell>
  );
}
