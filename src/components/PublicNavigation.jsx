'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { CalendarDays, House, LogIn, Ticket, Trophy, Vote } from 'lucide-react';
import ThemeSwitcher from '../../components/ThemeSwitcher';

const publicLinks = [
  { href: '/', label: 'Beranda', icon: House },
  { href: '/events', label: 'Event', icon: CalendarDays },
  { href: '/results', label: 'Result', icon: Trophy },
  { href: '/e-voting', label: 'E-Voting', icon: Vote },
  { href: '/ticketing', label: 'E-Ticketing', mobileLabel: 'E-Tiket', icon: Ticket },
];

function isActivePath(pathname, href) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

export default function PublicNavigation() {
  const pathname = usePathname() || '/';
  const isEvoting = pathname === '/e-voting' || pathname.startsWith('/e-voting/');

  useEffect(() => {
    if (!isEvoting) return undefined;
    document.documentElement.dataset.evotingActive = 'true';
    return () => {
      delete document.documentElement.dataset.evotingActive;
    };
  }, [isEvoting]);

  return (
    <>
      <header className={`public-route-topbar${isEvoting ? ' is-evoting' : ''}`}>
        <div className="public-route-topbar-inner">
          <Link className="public-route-brand" href="/" aria-label="Rekap Baris, ke beranda">
            <img src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" />
            <span>RekapBaris</span>
          </Link>
          <nav className="public-route-links" aria-label="Navigasi utama">
            {publicLinks.map(({ href, label, icon: Icon }) => {
              const active = isActivePath(pathname, href);
              return (
                <Link
                  className={`public-route-link${active ? ' is-active' : ''}`}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  onClick={href === '/e-voting' ? () => window.scrollTo(0, 0) : undefined}
                  key={href}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="public-route-actions">
            <ThemeSwitcher compact className="hud-theme-switcher--nav" />
            <Link className="public-route-login" href="/login">
              <LogIn size={15} aria-hidden="true" />
              <span>Masuk</span>
            </Link>
          </div>
        </div>
      </header>
      <nav className={`public-route-bottom-nav${isEvoting ? ' is-evoting' : ''}`} aria-label="Navigasi utama">
        {publicLinks.map(({ href, label, mobileLabel, icon: Icon }) => {
          const active = isActivePath(pathname, href);
          return (
            <Link
              className={`public-route-bottom-link${active ? ' is-active' : ''}`}
              href={href}
              aria-current={active ? 'page' : undefined}
              onClick={href === '/e-voting' ? () => window.scrollTo(0, 0) : undefined}
              key={href}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{mobileLabel || label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
