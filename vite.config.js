import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Folder berat yang tidak perlu dipantau ulang saat mode dev.
const heavyWatchPaths = [
  '**/.next/**',
  '**/dist/**',
  '**/build/**',
  '**/coverage/**',
  '**/vendor/**',
  '**/.turbo/**',
  '**/uploads/**',
  '**/private-uploads/**',
  '**/ttdj/**',
];

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.API_TARGET || `http://localhost:${env.PORT || '3000'}`;
  const isDev = command === 'serve';

  return {
    plugins: [react()],
    server: {
      strictPort: true,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/socket.io': {
          target: apiTarget,
          changeOrigin: true,
          ws: true,
        },
      },
      // Hanya berlaku untuk dev server; konfigurasi build production tidak berubah.
      ...(isDev ? { watch: { ignored: heavyWatchPaths }, preTransformRequests: false } : {}),
    },
    ...(isDev ? { dev: { sourcemap: false, preTransformRequests: false } } : {}),
  };
});