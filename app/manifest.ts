import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'REKAPBARIS - Event & Scoring Platform',
    short_name: 'REKAPBARIS',
    description: 'Platform event, penilaian, dan klasemen REKAPBARIS.',
    start_url: '/',
    display: 'standalone',
    background_color: '#092849',
    theme_color: '#1068C9',
    icons: [
      {
        src: '/assets/pwa-icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/favicon.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
