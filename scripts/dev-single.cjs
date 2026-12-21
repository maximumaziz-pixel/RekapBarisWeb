const { spawn } = require('node:child_process');
const path = require('node:path');

const { applyMemoryCap } = require('./dev-env.cjs');

const projectRoot = path.resolve(__dirname, '..');
const nodemonBinary = path.join(projectRoot, 'node_modules', 'nodemon', 'bin', 'nodemon.js');
const NEXT_PORT = Number(process.env.NEXT_DEV_PORT || 3001);

const childEnv = {
  ...process.env,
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
    name: 'next',
    label: `Next.js (${NEXT_PORT})`,
    // Lewat launcher agar NODE_PATH dan cache dev lokal Next.js tetap disiapkan.
    command: process.execPath,
    args: [path.join(__dirname, 'next-dev-launcher.cjs')],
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
console.log('[dev-single] Menyalakan Express API (port 3000) dan Next.js (port 3001)...');

for (const service of plan) start(service);

console.log('\n[dev-single] Buka http://localhost:3001 untuk web; API Express tersedia di http://localhost:3000.\n');
