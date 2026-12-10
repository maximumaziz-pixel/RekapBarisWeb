const { spawn } = require('node:child_process');
const path = require('node:path');

const { applyMemoryCap } = require('./dev-env.cjs');

const projectRoot = path.resolve(__dirname, '..');
const nextBinary = path.join(projectRoot, 'node_modules', 'next', 'dist', 'bin', 'next');
const viteBinary = path.join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');
const nodemonBinary = path.join(projectRoot, 'node_modules', 'nodemon', 'bin', 'nodemon.js');

const SINGLE_PORT = Number(process.env.DEV_PORT || 5173);
const VITE_INTERNAL_PORT = Number(process.env.VITE_INTERNAL_PORT || 5174);
const NEXT_PORT = Number(process.env.NEXT_DEV_PORT || 3001);

const childEnv = {
  ...process.env,
  DEV_PORT: String(SINGLE_PORT),
  VITE_INTERNAL_PORT: String(VITE_INTERNAL_PORT),
  NEXT_DEV_PORT: String(NEXT_PORT),
};

const watchers = [
  'dev-server.js',
  'server.js',
  'backend',
  'auth-password.js',
  'phone.js',
  'email.js',
  'whatsapp.js',
  'scoring.js',
  'midtrans-notification.js',
];

const expressArgs = [];
for (const target of watchers) expressArgs.push('--watch', target);
expressArgs.push('dev-server.js');

const plan = [
  { name: 'express', label: 'Express API (3000)', command: process.execPath, args: [nodemonBinary, ...expressArgs] },
  {
    name: 'vite',
    label: `Vite (internal ${VITE_INTERNAL_PORT})`,
    command: process.execPath,
    args: [
      viteBinary,
      '--host', '127.0.0.1',
      '--port', String(VITE_INTERNAL_PORT),
      '--strictPort',
      '--clearScreen', 'false',
    ],
  },
  {
    name: 'next',
    label: `Next.js (${NEXT_PORT})`,
    // Lewat launcher agar NODE_PATH dan cache dev lokal Next.js tetap disiapkan.
    command: process.execPath,
    args: [path.join(__dirname, 'next-dev-launcher.cjs')],
  },
  {
    name: 'proxy',
    label: `Proxy satu-port (${SINGLE_PORT})`,
    command: process.execPath,
    args: [path.join(__dirname, 'dev-proxy.cjs')],
  },
];

const children = new Map();
let shuttingDown = false;

function stopAll(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\n[dev-single] Menghentikan semua layanan...');
  for (const child of children.values()) child.kill();
  setTimeout(() => process.exit(exitCode), 300);
}

function start(service) {
  const child = spawn(service.command, service.args, {
    cwd: projectRoot,
    env: childEnv,
    stdio: 'inherit',
  });
  child.on('error', (error) => {
    console.error(`[dev-single] Gagal menjalankan ${service.label}: ${error.message}`);
    children.delete(service.name);
    stopAll(1);
  });
  child.on('exit', (code, signal) => {
    children.delete(service.name);
    if (shuttingDown) return;
    console.error(`[dev-single] ${service.label} berhenti (${signal ?? code}). Menghentikan seluruh stack.`);
    stopAll(code ?? 1);
  });
  children.set(service.name, child);
  return child;
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => stopAll(0));
}

console.log(`[dev-single] NODE_OPTIONS=${applyMemoryCap()}`);
console.log('[dev-single] Menyalakan Express, Vite, Next.js, dan proxy satu-port...');

for (const service of plan) start(service);

console.log(`\n[dev-single] Buka SATU alamat ini setelah semua siap sekitar 1 menit: http://localhost:${SINGLE_PORT}\n`);
