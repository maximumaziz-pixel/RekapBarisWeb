const DEFAULT_MAX_OLD_SPACE_MB = 512;

function withMemoryCap(maxOldSpaceMb, currentOptions) {
  const trimmed = (currentOptions || '').trim();
  if (/--max-old-space-size(?:=|\s)/.test(trimmed)) return trimmed;
  const cap = `--max-old-space-size=${maxOldSpaceMb}`;
  return trimmed ? `${cap} ${trimmed}` : cap;
}

/**
 * Terapkan batas keras heap Node.js untuk proses ini dan anak-anaknya.
 * Dipakai semua skrip dev agar tidak ada proses yang tumbuh tanpa batas di RAM kecil.
 */
function applyMemoryCap(maxOldSpaceMb = DEFAULT_MAX_OLD_SPACE_MB) {
  process.env.NODE_OPTIONS = withMemoryCap(maxOldSpaceMb, process.env.NODE_OPTIONS);
  if (!process.env.NEXT_TELEMETRY_DISABLED) process.env.NEXT_TELEMETRY_DISABLED = '1';
  return process.env.NODE_OPTIONS;
}

/** `node` dipetakan ke binary Node aktif agar tetap berjalan tanpa shell di Windows. */
function resolveCommand([command, ...args]) {
  return [command === 'node' ? process.execPath : command, args];
}

module.exports = {
  DEFAULT_MAX_OLD_SPACE_MB,
  applyMemoryCap,
  resolveCommand,
  withMemoryCap,
};
