import {
  ClipboardCheck,
  CalendarDays,
  ScanLine,
  Ticket,
  Trophy,
  Users,
} from "lucide-react";

export const ORGANIZER_MENU_ITEMS = [
  {
    id: "event",
    label: "Event",
    mobileLabel: "Event",
    shortLabel: "Event",
    group: "Manajemen Event",
    icon: CalendarDays,
    tabs: [
      { id: "summary", label: "Ringkasan", section: "summary" },
      { id: "events", label: "Kelola Event", section: "events" },
      { id: "create", label: "Ajukan Event", section: "create" },
      { id: "staff", label: "Staf Panitia", section: "staff" },
    ],
  },
  {
    id: "peserta",
    label: "Peserta",
    mobileLabel: "Peserta",
    shortLabel: "Peserta",
    group: "Manajemen Event",
    icon: Users,
    tabs: [
      { id: "registrations", label: "Pendaftaran", section: "registrations" },
      { id: "participant-config", label: "Konfigurasi Peserta", section: "participant-config" },
      { id: "attendance", label: "Absensi", section: "attendance" },
    ],
  },
  {
    id: "hasil",
    label: "Hasil",
    mobileLabel: "Hasil",
    shortLabel: "Hasil",
    group: "Penilaian & Hasil",
    icon: Trophy,
    tabs: [{ id: "leaderboard", label: "Leaderboard", section: "leaderboard" }],
  },
  {
    id: "voting-tiket",
    label: "Tiket",
    mobileLabel: "Tiket",
    shortLabel: "Tiket",
    group: "Layanan & Hari-H",
    icon: Ticket,
    tabs: [
      { id: "ticketing-config", label: "E-Tiketing", section: "ticketing-config", icon: Ticket },
      { id: "manual-payment-verification", label: "Verifikasi Tiket", section: "manual-payment-verification", icon: ClipboardCheck },
    ],
  },
  {
    id: "qr-scanner",
    label: "QR Scanner",
    mobileLabel: "Scan",
    shortLabel: "Scan",
    group: "Layanan & Hari-H",
    accent: true,
    icon: ScanLine,
    tabs: [{ id: "scan", label: "Pemindai QR", section: "scanner" }],
  },
];

export const ORGANIZER_MENU_ALIASES = {
  dashboard: { menu: "event", tab: "summary" },
  events: { menu: "event", tab: "events" },
  create: { menu: "event", tab: "create" },
  staff: { menu: "event", tab: "staff" },
  registrations: { menu: "peserta", tab: "registrations" },
  "participant-config": { menu: "peserta", tab: "participant-config" },
  attendance: { menu: "peserta", tab: "attendance" },
  leaderboard: { menu: "hasil", tab: "leaderboard" },
  "voting-config": { menu: "voting-tiket", tab: "ticketing-config" },
  "ticketing-config": { menu: "voting-tiket", tab: "ticketing-config" },
  "manual-payment-verification": { menu: "voting-tiket", tab: "manual-payment-verification" },
  scanner: { menu: "qr-scanner", tab: "scan" },
};

export const ORGANIZER_MOBILE_PRIMARY_IDS = ["event", "peserta", "hasil", "voting-tiket", "qr-scanner"];
export const ORGANIZER_MOBILE_SECONDARY_IDS = [];

export function getOrganizerDefaultSelection(menuId = "event") {
  const menu = ORGANIZER_MENU_ITEMS.find((item) => item.id === menuId);
  const tab = menu?.tabs[0];
  return menu && tab ? { menuId: menu.id, tabId: tab.id, section: tab.section } : null;
}

export function resolveOrganizerMenuSelection(menuValue, tabValue) {
  const menu = ORGANIZER_MENU_ITEMS.find((item) => item.id === menuValue);
  if (menu) {
    const aliasTab = ORGANIZER_MENU_ALIASES[tabValue];
    const tab = menu.tabs.find((item) => item.id === tabValue)
      || (aliasTab?.menu === menu.id ? menu.tabs.find((item) => item.id === aliasTab.tab) : null)
      || menu.tabs[0];
    return tab ? { menuId: menu.id, tabId: tab.id, section: tab.section } : getOrganizerDefaultSelection();
  }

  const legacy = ORGANIZER_MENU_ALIASES[menuValue] || ORGANIZER_MENU_ALIASES[tabValue];
  if (legacy) {
    const aliasMenu = ORGANIZER_MENU_ITEMS.find((item) => item.id === legacy.menu);
    const aliasTab = aliasMenu?.tabs.find((item) => item.id === legacy.tab) || aliasMenu?.tabs[0];
    if (aliasTab) return { menuId: aliasMenu.id, tabId: aliasTab.id, section: aliasTab.section };
  }
  return getOrganizerDefaultSelection();
}

export function getOrganizerMenuSelection(menuId, tabId) {
  const menu = ORGANIZER_MENU_ITEMS.find((item) => item.id === menuId);
  const tab = menu?.tabs.find((item) => item.id === tabId);
  return menu && tab ? { menuId: menu.id, tabId: tab.id, section: tab.section } : getOrganizerDefaultSelection(menuId);
}
