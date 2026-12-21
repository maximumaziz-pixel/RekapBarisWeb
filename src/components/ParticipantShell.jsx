'use client';

import { CalendarDays, ClipboardList, LayoutDashboard, Receipt, UserRound } from 'lucide-react';
import ResponsivePortalShell from './ResponsivePortalShell.jsx';

const dashboardItem = {
  href: '/peserta/dashboard',
  label: 'Dashboard',
  shortLabel: 'Dashboard',
  icon: LayoutDashboard,
};
const eventsItem = {
  href: '/peserta/events',
  label: 'Event Lomba',
  shortLabel: 'Event',
  icon: CalendarDays,
};
const registrationsItem = {
  href: '/peserta/registrations',
  label: 'Pendaftaran Saya',
  shortLabel: 'Pendaftaran',
  icon: ClipboardList,
};
const historyItem = {
  href: '/peserta/history',
  label: 'Riwayat Penilaian',
  shortLabel: 'Riwayat',
  icon: Receipt,
  active: (pathname) => pathname.startsWith('/peserta/history') || pathname.startsWith('/peserta/assessment-history'),
  key: 'participant-history',
};
const profileItem = {
  href: '/peserta/profile',
  label: 'Profil',
  shortLabel: 'Profil',
  icon: UserRound,
};
const primaryItems = [dashboardItem, eventsItem, registrationsItem, historyItem];
const sidebarItems = primaryItems;

export default function ParticipantShell({ user, children }) {
  return <ResponsivePortalShell
    user={user}
    roleLabel="Peserta"
    storageKey="rb-dashboard-sidebar-collapsed:PARTICIPANT"
    homeHref="/peserta/dashboard"
    primaryItems={primaryItems}
    secondaryItems={[]}
    sidebarItems={sidebarItems}
    profileHref={profileItem.href}
  >
    {children}
  </ResponsivePortalShell>;
}
