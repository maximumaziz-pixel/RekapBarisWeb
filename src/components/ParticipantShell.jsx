'use client';

import { CalendarDays, ClipboardList, LayoutDashboard, UserRound, UsersRound } from 'lucide-react';
import { usePathname } from 'next/navigation';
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
const profileItem = {
  href: '/peserta/profile',
  label: 'Profil',
  shortLabel: 'Profil',
  group: 'Area Peserta',
  icon: UserRound,
};
const membersItem = {
  href: '/peserta/anggota',
  label: 'Data Anggota',
  shortLabel: 'Data Anggota',
  group: 'Area Peserta',
  icon: UsersRound,
};
const primaryItems = [dashboardItem, eventsItem, registrationsItem, profileItem];
const sidebarItems = [dashboardItem, eventsItem, registrationsItem, membersItem];

export default function ParticipantShell({ user, children }) {
  const pathname = usePathname() || '';
  const isAssessmentHistory = pathname.startsWith('/peserta/assessment-history');
  const visiblePrimaryItems = isAssessmentHistory
    ? [dashboardItem, eventsItem, registrationsItem]
    : primaryItems;

  return <ResponsivePortalShell
    user={user}
    roleLabel="Peserta"
    shellClassName={isAssessmentHistory ? '' : 'participant-portal-shell'}
    storageKey="rb-dashboard-sidebar-collapsed:PARTICIPANT"
    primaryItems={visiblePrimaryItems}
    secondaryItems={[membersItem]}
    sidebarItems={sidebarItems}
    profileHref="/peserta/profile"
  >
    {children}
  </ResponsivePortalShell>;
}
