'use client';

import {
  ArrowRight,
  CalendarDays,
  ClipboardList,
  CreditCard,
  ShoppingBag,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import ResponsivePortalShell from '../../src/components/ResponsivePortalShell.jsx';
import {
  getAdminMenus,
  getAdminMobileMenus,
  ADMIN_MOBILE_PRIMARY_IDS,
  ADMIN_MOBILE_SECONDARY_IDS,
  resolveAdminSection,
} from '../../src/config/adminMenu.js';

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
  const menus = getAdminMenus(user?.role);
  const activeSelection = resolveAdminSection(activeSection, user?.role);
  const activeMenuId = activeSelection.menuId;
  const dashboardMenus = menus.map((item) => ({
    ...item,
    key: item.id,
    active: () => item.id === activeMenuId,
    onSelect: () => onSelect(item.id, item.tabs[0]?.id),
  }));
  const primaryItems = getAdminMobileMenus(user?.role, ADMIN_MOBILE_PRIMARY_IDS)
    .map(({ id }) => dashboardMenus.find((item) => item.id === id));
  const secondaryItems = getAdminMobileMenus(user?.role, ADMIN_MOBILE_SECONDARY_IDS)
    .map(({ id }) => dashboardMenus.find((item) => item.id === id));

  return (
    <ResponsivePortalShell
      user={user}
      roleLabel={roleLabel}
      storageKey={collapseKey}
      sidebarItems={dashboardMenus}
      primaryItems={primaryItems}
      secondaryItems={secondaryItems}
      onProfile={onEditProfile}
      onLogout={onLogout}
      pageContentClassName="!max-w-none"
    >
        <div className="dashboard-content">
          {activeMenuId === 'dashboard' && menus.find(({ id }) => id === 'dashboard')?.tabs.length > 1 && (
            <nav className="member-dashboard-tabs admin-menu-tabs" aria-label="Tab Dashboard">
              {menus.find(({ id }) => id === 'dashboard').tabs.map((tab) => (
                <button key={tab.id} type="button" className={activeSelection.tabId === tab.id ? 'is-active' : ''} aria-current={activeSelection.tabId === tab.id ? 'page' : undefined} onClick={() => onSelect('dashboard', tab.id)}>
                  {tab.label}
                </button>
              ))}
            </nav>
          )}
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
          <div className="dashboard-panels">
            <div className="dashboard-panel">
              <div className="panel-heading">
                <div><span className="eyebrow">PERLU TINDAKAN</span><h3>Verifikasi akun</h3></div>
                <button className="text-link" type="button" onClick={() => onSelect('akun', 'users')}>Buka Manajemen Akun <ArrowRight size={14} /></button>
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
