'use client';

import { CalendarDays, ClipboardList, LayoutDashboard } from 'lucide-react';
import ResponsivePortalShell from './ResponsivePortalShell.jsx';

const dashboardItem = {
  href: '/peserta/dashboard',
  label: 'Dashboard',
  shortLabel: 'Dashboard',
  group: 'Area Peserta',
  icon: LayoutDashboard,
};
const eventsItem = {
  href: '/peserta/events',
  label: 'Event Lomba',
  shortLabel: 'Event',
  group: 'Area Peserta',
  icon: CalendarDays,
};
const registrationsItem = {
  href: '/peserta/registrations',
  label: 'Tim & Riwayat',
  shortLabel: 'Tim & Riwayat',
  group: 'Area Peserta',
  icon: ClipboardList,
  active: (pathname) => pathname.startsWith('/peserta/registrations')
    || pathname.startsWith('/peserta/history')
    || pathname.startsWith('/peserta/assessment-history'),
};
const primaryItems = [dashboardItem, eventsItem, registrationsItem];
const sidebarItems = primaryItems;

export default function ParticipantShell({ user, children }) {
  return <ResponsivePortalShell
    user={user}
    roleLabel="Peserta"
    storageKey="rb-dashboard-sidebar-collapsed:PARTICIPANT"
    primaryItems={primaryItems}
    secondaryItems={[]}
    sidebarItems={sidebarItems}
    profileHref="/peserta/profile"
  >
    {children}
  </ResponsivePortalShell>;
}
