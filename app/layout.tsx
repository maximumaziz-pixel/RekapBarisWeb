import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans, Rajdhani } from 'next/font/google';
import PWAInstallBanner from '../components/PWAInstallBanner';
import ServiceWorkerRegistration from '../components/ServiceWorkerRegistration';
import GlobalThemeSwitcher from '../components/GlobalThemeSwitcher';
import '../src/styles.css';
import './globals.css';
import '../hud-theme.css';

const rajdhani = Rajdhani({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--next-font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--next-font-sans',
  display: 'swap',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--next-font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Rekap Baris',
  description: 'REKAPBARIS — Solusi Data dan Pelaporan Digital untuk kompetisi.',
  icons: {
    icon: '/branding/rekap-baris-symbol.png',
    apple: '/branding/rekap-baris-symbol.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1d4ed8',
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning className={`${rajdhani.variable} ${plusJakartaSans.variable} ${jetBrainsMono.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try {
  const theme = localStorage.getItem('rb-theme') === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark', theme === 'dark');
} catch {
  document.documentElement.dataset.theme = 'light';
  document.documentElement.classList.remove('dark');
}`,
          }}
        />
      </head>
      <body>
        {children}
        <PWAInstallBanner />
        <ServiceWorkerRegistration />
        <GlobalThemeSwitcher />
      </body>
    </html>
  );
}
