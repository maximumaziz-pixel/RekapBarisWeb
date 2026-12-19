'use client';

import dynamic from 'next/dynamic';

const LegacyApp = dynamic(() => import('../../src/App.jsx'), {
  ssr: false,
  loading: () => <main className="min-h-screen bg-brand-bg p-8 text-brand-muted">Memuat aplikasi...</main>,
});

export default function LegacyAppClient() {
  return <LegacyApp />;
}
