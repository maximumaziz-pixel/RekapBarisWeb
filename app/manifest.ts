import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Rekap Baris',
    short_name: 'RekapBaris',
    description: 'Platform event, penilaian, dan klasemen REKAPBARIS.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0f172a',
    theme_color: '#1d4ed8',
    icons: [
      {
        src: '/branding/rekap-baris-symbol-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/branding/rekap-baris-symbol.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
