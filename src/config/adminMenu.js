import {
  BadgeCheck,
  ClipboardCheck,
  CalendarDays,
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
} from "lucide-react";

export const ADMIN_MENU_ITEMS = [
  {
    id: "dashboard",
    label: "Dashboard",
    group: "Ringkasan",
    icon: LayoutDashboard,
    tabs: [
      { id: "overview", label: "Ringkasan Platform", section: "overview" },
      { id: "event-summary", label: "Rekap Event", section: "event-summary" },
    ],
  },
  {
    id: "event",
    label: "Event",
    group: "Event & Peserta",
    icon: CalendarDays,
    tabs: [{ id: "event-management", label: "Manajemen Event", section: "events" }],
  },
  {
    id: "peserta",
    label: "Peserta",
    group: "Event & Peserta",
    icon: Users,
    tabs: [
      { id: "registrations", label: "Pendaftaran", section: "registrations" },
      { id: "participant-config", label: "Konfigurasi Peserta", section: "participant-config" },
      { id: "attendance", label: "Absensi", section: "attendance", adminOnly: true },
    ],
  },
  {
    id: "aturan-penilaian",
    label: "Aturan Penilaian",
    group: "Penilaian & Hasil",
    icon: SlidersHorizontal,
    tabs: [
      { id: "scoring-config", label: "Konfigurasi Nilai", section: "scoring-config" },
      { id: "ranking-config", label: "Konfigurasi Peringkat", section: "ranking-config" },
    ],
  },
  {
    id: "hasil-lomba",
    label: "Hasil Lomba",
    group: "Penilaian & Hasil",
    icon: Trophy,
    tabs: [
      { id: "score-edit", label: "Edit Nilai & Penalti", section: "score-edit", icon: ShieldCheck },
      { id: "leaderboard", label: "Leaderboard", section: "leaderboard", icon: Trophy },
      { id: "announcement", label: "Pengumuman", section: "announcement", icon: Megaphone },
    ],
  },
  {
    id: "voting-tiket",
    label: "Voting & Tiket",
    group: "Layanan & Sistem",
    icon: Vote,
    tabs: [
      { id: "voting-config", label: "E-Voting", section: "voting-config", icon: Vote },
      { id: "ticketing-config", label: "E-Ticketing", section: "ticketing-config", icon: Ticket },
      { id: "manual-payment-verification", label: "Verifikasi Vote & Tiket", section: "manual-payment-verification", icon: ClipboardCheck },
      { id: "payments", label: "Rekap Transaksi", section: "payments", icon: CreditCard, adminOnly: true },
    ],
  },
  {
    id: "qr-scanner",
    label: "QR Scanner",
    group: "Layanan & Sistem",
    accent: true,
    icon: ScanLine,
    tabs: [{ id: "scan", label: "Pemindai QR", section: "scanner" }],
  },
  {
    id: "katalog",
    label: "Katalog",
    group: "Layanan & Sistem",
    icon: ShoppingBag,
    tabs: [
      { id: "catalog", label: "Katalog Layanan", section: "catalog" },
      { id: "merchandise", label: "Produk & PO Merch", section: "merch" },
    ],
  },
  {
    id: "akun",
    label: "Akun",
    group: "Layanan & Sistem",
    icon: BadgeCheck,
    tabs: [{ id: "users", label: "Manajemen Akun", section: "users" }],
  },
];

export const ADMIN_MENU_ALIASES = {
  overview: { menu: "dashboard", tab: "overview" },
  "event-summary": { menu: "dashboard", tab: "event-summary" },
  events: { menu: "event", tab: "event-management" },
  registrations: { menu: "peserta", tab: "registrations" },
  "participant-config": { menu: "peserta", tab: "participant-config" },
  attendance: { menu: "peserta", tab: "attendance" },
  "scoring-config": { menu: "aturan-penilaian", tab: "scoring-config" },
  "ranking-config": { menu: "aturan-penilaian", tab: "ranking-config" },
  "score-edit": { menu: "hasil-lomba", tab: "score-edit" },
  leaderboard: { menu: "hasil-lomba", tab: "leaderboard" },
  announcement: { menu: "hasil-lomba", tab: "announcement" },
  "voting-config": { menu: "voting-tiket", tab: "voting-config" },
  "ticketing-config": { menu: "voting-tiket", tab: "ticketing-config" },
  "manual-payment-verification": { menu: "voting-tiket", tab: "manual-payment-verification" },
  payments: { menu: "voting-tiket", tab: "payments" },
  scanner: { menu: "qr-scanner", tab: "scan" },
  users: { menu: "akun", tab: "users" },
  merch: { menu: "katalog", tab: "merchandise" },
};

export const ADMIN_MOBILE_PRIMARY_IDS = ["dashboard", "event", "peserta", "hasil-lomba"];
export const ADMIN_MOBILE_SECONDARY_IDS = ["aturan-penilaian", "voting-tiket", "qr-scanner", "katalog", "akun"];

const mobileLabels = {
  dashboard: "Dashboard",
  event: "Event",
  peserta: "Peserta",
  "hasil-lomba": "Hasil",
  "qr-scanner": "Scan",
};

export function getAdminMenus(role) {
  return ADMIN_MENU_ITEMS.map((menu) => ({
    ...menu,
    shortLabel: mobileLabels[menu.id] || menu.label,
    tabs: menu.tabs.filter((tab) => !tab.adminOnly || role === "ADMIN"),
  }));
}

export function getAdminDefaultSelection(menuId, role) {
  const menu = getAdminMenus(role).find((item) => item.id === menuId);
  const tab = menu?.tabs[0];
  return menu && tab ? { menuId: menu.id, tabId: tab.id, section: tab.section } : null;
}

export function resolveAdminMenuSelection(menuValue, tabValue, role) {
  const menus = getAdminMenus(role);
  const menu = menus.find((item) => item.id === menuValue);
  if (menu) {
    const tab = menu.tabs.find((item) => item.id === tabValue)
      || (tabValue && ADMIN_MENU_ALIASES[tabValue]?.menu === menu.id
        ? menu.tabs.find((item) => item.id === ADMIN_MENU_ALIASES[tabValue].tab)
        : null)
      || menu.tabs[0];
    return tab ? { menuId: menu.id, tabId: tab.id, section: tab.section } : getAdminDefaultSelection("dashboard", role);
  }

  const legacy = ADMIN_MENU_ALIASES[menuValue] || ADMIN_MENU_ALIASES[tabValue];
  if (legacy) {
    const aliasMenu = menus.find((item) => item.id === legacy.menu);
    const aliasTab = aliasMenu?.tabs.find((item) => item.id === legacy.tab) || aliasMenu?.tabs[0];
    if (aliasTab) return { menuId: aliasMenu.id, tabId: aliasTab.id, section: aliasTab.section };
  }
  return getAdminDefaultSelection("dashboard", role);
}

export function resolveAdminSection(section, role) {
  const menu = getAdminMenus(role).find((item) => item.tabs.some((tab) => tab.section === section));
  const tab = menu?.tabs.find((item) => item.section === section);
  if (menu && tab) return { menuId: menu.id, tabId: tab.id, section: tab.section };
  return resolveAdminMenuSelection(section, "", role);
}

export function isAdminMenuTabAllowed(menuId, tabId, role) {
  const menu = getAdminMenus(role).find((item) => item.id === menuId);
  return Boolean(menu?.tabs.some((tab) => tab.id === tabId));
}

export function getAdminMobileMenus(role, ids) {
  const menus = getAdminMenus(role);
  return ids.map((id) => menus.find((menu) => menu.id === id)).filter(Boolean);
}
