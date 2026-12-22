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

function Metric({ label, value, icon: Icon, tone = '', caption = 'Data seluruh periode' }) {
  const formattedValue = typeof value === 'number' ? value.toLocaleString('id-ID') : value;
  return (
    <div className={`metric-card min-w-0 ${tone ? `metric-${tone}` : ''}${tone === 'yellow' ? ' !border-amber-400/50 dark:!border-amber-400/40' : ''}`}>
      <div className="metric-top"><span>{label}</span><Icon size={17} /></div>
      <strong className="!tabular-nums">{formattedValue}</strong>
      <span className="metric-caption">{caption}</span>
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
    .map(({ id }) => dashboardMenus.find((item) => item.id === id))
    .filter(Boolean);
  const secondaryItems = getAdminMobileMenus(user?.role, ADMIN_MOBILE_SECONDARY_IDS)
    .map(({ id }) => dashboardMenus.find((item) => item.id === id))
    .filter(Boolean);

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
            <nav className="member-dashboard-tabs admin-menu-tabs flex !flex-nowrap gap-2 overflow-x-auto pb-1" aria-label="Tab Dashboard">
              {menus.find(({ id }) => id === 'dashboard').tabs.map((tab) => (
                <button key={tab.id} type="button" className={`!min-h-11 shrink-0 whitespace-nowrap rounded-full !px-4 sm:!min-h-10 ${activeSelection.tabId === tab.id ? 'is-active !border !border-amber-400 !bg-blue-700 !text-white' : 'border border-slate-300 bg-transparent text-slate-700 hover:border-amber-400/70 hover:bg-slate-100 dark:border-white/20 dark:text-slate-100 dark:hover:bg-white/10'}`} aria-current={activeSelection.tabId === tab.id ? 'page' : undefined} onClick={() => onSelect('dashboard', tab.id)}>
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
            <Metric label="Jumlah akun" value={summary?.users ?? 0} icon={Users} />
            <Metric label="Akun menunggu verifikasi" value={summary?.pendingUsers ?? 0} icon={ClipboardList} tone="yellow" />
            <Metric label="Jumlah event" value={summary?.events ?? 0} icon={CalendarDays} />
            <Metric label="Event menunggu verifikasi" value={summary?.pendingEvents ?? 0} icon={ClipboardList} tone="yellow" />
            <Metric label="Suara E-Voting masuk" value={summary?.votingVotes ?? 0} icon={Trophy} />
            <Metric label="Tiket terjual" value={summary?.ticketSales ?? 0} icon={Ticket} />
            <Metric label="Produk katalog" value={summary?.merchProducts ?? 0} icon={ShoppingBag} />
            <Metric label="Pendapatan produk" value={formatCurrency(summary?.merchRevenue ?? 0)} icon={CreditCard} />
          </div>
          <div className="dashboard-panels">
            <div className="dashboard-panel">
              <div className="panel-heading">
                <div><span className="eyebrow">PERLU TINDAKAN</span><h3>Verifikasi akun</h3></div>
                <button className="text-link" type="button" onClick={() => onSelect('akun', 'users')}>Buka Manajemen Akun <ArrowRight size={14} /></button>
              </div>
              <p className="empty-inline">
                {summary?.pendingUsers
                  ? `${summary.pendingUsers} akun menunggu verifikasi. Buka Manajemen Akun untuk meninjau seluruh pengajuan.`
                  : 'Tidak ada akun yang menunggu verifikasi.'}
              </p>
            </div>
            <div className="dashboard-panel revenue-panel">
              <span className="eyebrow">PEMBAYARAN TERVERIFIKASI</span>
              <strong>{formatCurrency(summary?.revenue ?? 0)}</strong>
              <p>{summary?.settledPayments ?? 0} transaksi berhasil tercatat.</p>
              <div className="revenue-decoration"><CreditCard size={27} /></div>
            </div>
          </div>
          </>}
          </div>
    </ResponsivePortalShell>
  );
}
