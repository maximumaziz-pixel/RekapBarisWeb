'use client';

import { usePathname } from 'next/navigation';
import ThemeSwitcher from './ThemeSwitcher';

const routesWithInlineThemeControls = ['/e-voting', '/ticketing', '/login', '/register', '/dashboard', '/admin', '/juri', '/peserta'];

export default function GlobalThemeSwitcher() {
  const pathname = usePathname() || '/';
  const hasInlineThemeControl = pathname === '/'
    || routesWithInlineThemeControls.some((route) => pathname === route || pathname.startsWith(`${route}/`));

  return hasInlineThemeControl ? null : <ThemeSwitcher className="hud-theme-switcher--global" />;
}
