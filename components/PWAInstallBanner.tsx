'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import usePWAInstall from '../hooks/usePWAInstall';

const DISMISSED_SESSION_KEY = 'rekapbaris-pwa-dismissed-session';

export default function PWAInstallBanner() {
  const { isInstallable, isStandalone, isIOS, handleInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      setDismissed(window.sessionStorage.getItem(DISMISSED_SESSION_KEY) === '1');
    } catch (storageError) {
      console.error('Status penutupan dialog instalasi tidak dapat dibaca.', storageError);
      setDismissed(false);
    }
  }, []);

  const dismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISSED_SESSION_KEY, '1');
    } catch (storageError) {
      console.error('Status penutupan dialog instalasi tidak dapat disimpan.', storageError);
    }
  };

  const install = async () => {
    setInstalling(true);
    setError('');
    try {
      if (isIOS || !isInstallable) {
        setShowGuide(true);
        return;
      }
      const choice = await handleInstall();
      if (choice?.outcome === 'accepted') setDismissed(true);
      else setShowGuide(true);
    } catch (installError) {
      console.error('Prompt instalasi aplikasi tidak dapat dibuka.', installError);
      setError('Aplikasi belum dapat dipasang. Ikuti panduan browser atau coba lagi.');
      setShowGuide(true);
    } finally {
      setInstalling(false);
    }
  };

  if (isStandalone || dismissed) return null;

  const guide = isIOS
    ? 'Ketuk ikon Bagikan (Share), lalu pilih Tambahkan ke Layar Utama (Add to Home Screen).'
    : 'Buka menu browser (⋮) → Install app / Tambahkan ke layar utama.';

  return (
    <div className="pwa-install-overlay" role="presentation">
      <section
        className="pwa-install-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-title"
        aria-describedby="pwa-install-description"
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label="Nanti saja, tutup dialog pemasangan"
          className="pwa-install-close"
        >
          <X size={20} aria-hidden="true" />
        </button>

        <img
          src="/branding/rekap-baris-symbol.png"
          alt=""
          aria-hidden="true"
          className="pwa-install-logo"
          decoding="async"
        />
        <h2 id="pwa-install-title">Pasang Aplikasi RekapBaris</h2>
        <p id="pwa-install-description">
          Akses lebih cepat, ringan, dan siap pakai langsung dari layar utama.
        </p>

        {((isIOS || !isInstallable) || showGuide) && (
          <p className="pwa-install-guide" role="note">{guide}</p>
        )}
        {error && <p className="pwa-install-error" role="alert">{error}</p>}

        <div className="pwa-install-actions">
          <button
            type="button"
            onClick={install}
            disabled={installing}
            className="pwa-install-primary"
          >
            <Download size={17} aria-hidden="true" />
            {installing ? 'Memproses...' : 'Pasang Aplikasi'}
          </button>
          <button type="button" onClick={dismiss} className="pwa-install-secondary">
            Nanti Saja
          </button>
        </div>
      </section>
    </div>
  );
}
