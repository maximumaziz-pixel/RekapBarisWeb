'use client';

import { useEffect } from 'react';

export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator) || !window.isSecureContext) return;

    navigator.serviceWorker.register('/service-worker.js').catch((error: unknown) => {
      console.error('Service worker Rekap Baris gagal didaftarkan.', error);
    });
  }, []);

  return null;
}
