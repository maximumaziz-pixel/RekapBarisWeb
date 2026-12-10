const Module = require('node:module');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const projectNodeModules = path.join(projectRoot, 'node_modules');
const configuredPaths = (process.env.NODE_PATH || '')
  .split(path.delimiter)
  .filter(Boolean);

if (!configuredPaths.some((modulePath) => path.resolve(modulePath) === projectNodeModules)) {
  process.env.NODE_PATH = [projectNodeModules, ...configuredPaths].join(path.delimiter);
}

Module._initPaths();
require('./prepare-next-dev-cache.cjs').prepareNextDevCache({ projectRoot });

// Dev satu-port: arahkan NextAuth ke pintu tunggal (DEV_PORT) hanya untuk sesi
// dev ini. Tidak mengubah .env maupun file apa pun, sehingga production tetap aman.
if (process.env.DEV_PORT && !process.env.NEXTAUTH_URL) {
  process.env.NEXTAUTH_URL = `http://localhost:${process.env.DEV_PORT}`;
  console.log(`[next-dev] NEXTAUTH_URL=${process.env.NEXTAUTH_URL} (dev satu-port)`);
}

const nextCli = path.join(projectNodeModules, 'next', 'dist', 'bin', 'next');
process.argv = [
  process.execPath,
  nextCli,
  'dev',
  '-p',
  process.env.NEXT_DEV_PORT || '3001',
  // Mode hemat RAM: jangan aktifkan Node --enable-source-maps saat dev.
  '--disable-source-maps',
];
require(nextCli);
