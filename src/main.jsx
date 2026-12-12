import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import '../hud-theme.css';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const reloadKey = 'rb-vite-preload-reload-at';
  const lastReload = Number(sessionStorage.getItem(reloadKey) || 0);
  if (Date.now() - lastReload < 15000) {
    console.error('Modul dashboard gagal dimuat kembali setelah refresh. Silakan muat ulang halaman.');
    return;
  }
  sessionStorage.setItem(reloadKey, String(Date.now()));
  window.location.reload();
});

if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/service-worker.js').catch((error) => {
    console.error('Service worker Rekap Baris gagal didaftarkan.', error);
  });
}

createRoot(document.getElementById('app')).render(
  <App />,
);