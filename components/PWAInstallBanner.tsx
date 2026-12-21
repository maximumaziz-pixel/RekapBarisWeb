'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import usePWAInstall from '../hooks/usePWAInstall';

export default function PWAInstallBanner() {
  const { isInstallable, isStandalone, isIOS, isMobileOrTablet, handleInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const dismissedUntil = Number(window.localStorage.getItem('rekapbaris-pwa-dismissed-until') || 0);
      setDismissed(dismissedUntil > Date.now());
    } catch (storageError) {
      console.error('Status penutupan banner instalasi tidak dapat dibaca.', storageError);
      setDismissed(false);
    }
  }, []);

  if (isStandalone || !isMobileOrTablet || (!isInstallable && !isIOS) || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem('rekapbaris-pwa-dismissed-until', String(Date.now() + 5 * 24 * 60 * 60 * 1000));
    } catch (storageError) {
      console.error('Status penutupan banner instalasi tidak dapat disimpan.', storageError);
    }
  };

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
      aria-label="Instal aplikasi Rekap Baris"
    >
      <img
        src="/branding/rekap-baris-symbol.png"
        alt=""
        aria-hidden="true"
        className="h-12 w-12 shrink-0 object-contain" decoding="async" />

      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-bold text-white sm:text-base">Pasang Aplikasi Rekap Baris</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/80">
          {isIOS
            ? "Ketuk ikon Bagikan (Share), lalu pilih 'Tambah ke Layar Utama' (Add to Home Screen)."
            : 'Pasang di layar utama agar lebih cepat dan ringan.'}
        </p>
        {error && <p className="mt-1 text-xs font-medium text-amber-200" role="alert">{error}</p>}
      </div>

      <div className="flex shrink-0 flex-col items-center gap-1.5">
        {!isIOS && <button
          type="button"
          onClick={install}
          disabled={installing}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#D97706] to-[#F59E0B] px-3 text-xs font-bold text-slate-950 shadow-md transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold disabled:cursor-wait disabled:opacity-70 sm:px-4"
        >
          <Download size={15} aria-hidden="true" />
          {installing ? 'Memproses...' : 'Install / Download App'}
        </button>}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Tutup banner instalasi"
          className="pwa-install-dismiss absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full text-white/70 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-gold sm:static"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
