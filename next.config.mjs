import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

const backendUrl = (process.env.API_TARGET || 'http://127.0.0.1:3000').replace(/\/$/, '');

/** Konfigurasi bersama; juga dipakai production tanpa perubahan. */
const sharedConfig = {
  env: {
    NEXT_PUBLIC_ADMIN_WHATSAPP: process.env.NEXT_PUBLIC_ADMIN_WHATSAPP || process.env.VITE_ADMIN_WHATSAPP || '',
    VITE_ADMIN_WHATSAPP: process.env.VITE_ADMIN_WHATSAPP || '',
  },
  async rewrites() {
    return {
      afterFiles: [
        { source: '/api/events/:path*', destination: `${backendUrl}/api/events/:path*` },
        { source: '/api/merch/:path*', destination: `${backendUrl}/api/merch/:path*` },
        { source: '/api/catalog', destination: `${backendUrl}/api/catalog` },
        { source: '/api/auth/me', destination: `${backendUrl}/api/auth/me` },
        { source: '/api/payments/:path*', destination: `${backendUrl}/api/payments/:path*` },
      ],
      fallback: [
        { source: '/api/:path*', destination: `${backendUrl}/api/:path*` },
      ],
    };
  },
};

/**
 * Penyesuaian khusus `next dev` untuk laptop RAM kecil + akses satu port.
 * Semua opsi di bawah hanya dibaca saat mode development sehingga `next build`
 * dan `next start` tetap memakai perilaku production.
 */
const devRamSaverConfig = {
  onDemandEntries: { maxInactiveAge: 15000, pagesBufferLength: 1 },
  // Dev satu-port: browser mengakses Next.js lewat proxy di port 5173.
  allowedDevOrigins: ['localhost', '127.0.0.1'],
  experimental: {
    cpus: 1,
    preloadEntriesOnStart: false,
    serverSourceMaps: false,
    devValidationWorker: false,
    turbopackSourceMaps: false,
    turbopackMemoryEviction: 'full',
    turbopackGc: true,
    turbopackLazyDynamicImports: true,
    turbopackLazyDynamicImportsSSR: true,
    webpackMemoryOptimizations: true,
  },
};

/** @type {(phase: string) => import('next').NextConfig} */
export default function nextConfig(phase) {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return {
      ...sharedConfig,
      ...devRamSaverConfig,
      experimental: { ...devRamSaverConfig.experimental },
    };
  }
  return sharedConfig;
}
