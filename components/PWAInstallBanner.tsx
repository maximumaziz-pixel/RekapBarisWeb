'use client';

import { useState } from 'react';
import { Download, X } from 'lucide-react';
import usePWAInstall from '../hooks/usePWAInstall';

export default function PWAInstallBanner() {
  const { isInstallable, isStandalone, handleInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState('');

  if (isStandalone || !isInstallable || dismissed) return null;

  const install = async () => {
    setInstalling(true);
    setError('');
    try {
      await handleInstall();
    } catch {
      setError('Aplikasi belum dapat dipasang. Silakan coba lagi.');
    } finally {
      setInstalling(false);
    }
  };

  return (
    <aside
      className="pwa-install-banner hud-card fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-[120] mx-auto flex max-w-xl items-center gap-3 border border-brand-gold/40 bg-brand-blue p-3 text-white shadow-2xl sm:inset-x-5 sm:bottom-[calc(env(safe-area-inset-bottom)+20px)] sm:gap-4 sm:p-4"
      aria-label="Instal aplikasi REKAPBARIS"
    >
      <img
        src="/branding/logo-icon.png"
        alt=""
        aria-hidden="true"
        className="h-12 w-12 shrink-0 object-contain"
      />

      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-bold text-white sm:text-base">Instal Aplikasi REKAPBARIS</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/80">
          Akses cepat dan fiturnya lebih stabil langsung dari layar HP kamu
        </p>
        {error && <p className="mt-1 text-xs font-medium text-amber-200" role="alert">{error}</p>}
      </div>

      <div className="flex shrink-0 flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={install}
          disabled={installing}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-gradient-to-r from-[#D97706] to-[#F59E0B] px-3 text-xs font-bold text-slate-950 shadow-md transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold disabled:cursor-wait disabled:opacity-70 sm:px-4"
        >
          <Download size={15} aria-hidden="true" />
          {installing ? 'Memproses...' : 'Instal Sekarang'}
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Tutup banner instalasi"
          className="pwa-install-dismiss absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-full text-white/70 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-gold sm:static sm:h-7 sm:w-7"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
