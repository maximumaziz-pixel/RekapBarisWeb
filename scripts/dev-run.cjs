const { spawn } = require('node:child_process');
const { applyMemoryCap, resolveCommand } = require('./dev-env.cjs');

function usage() {
  console.error('Penggunaan: node scripts/dev-run.cjs <max-old-space-MB> <perintah> [argumen...]');
}

const [maxOldSpaceArg, ...commandParts] = process.argv.slice(2);
const parsedMaxOldSpaceMb = Number(maxOldSpaceArg);

if (!commandParts.length || !Number.isFinite(parsedMaxOldSpaceMb) || parsedMaxOldSpaceMb <= 0) {
  usage();
  process.exit(1);
}

const [command, args] = resolveCommand(commandParts);

console.log(`[dev-run] NODE_OPTIONS=${applyMemoryCap(parsedMaxOldSpaceMb)}`);

const child = spawn(command, args, {
  stdio: 'inherit',
  env: process.env,
  shell: false,
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    child.kill(signal);
  });
}

child.on('error', (error) => {
  console.error(`[dev-run] Gagal menjalankan ${command}: ${error.message}`);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
