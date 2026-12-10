const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function exists(targetPath) {
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function prepareNextDevCache({
  projectRoot = path.resolve(__dirname, '..'),
  localCacheRoot = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'RekapBarisWeb', 'next-dev-cache'),
  platform = process.platform,
  log = console.log,
  renameDirectory = fs.renameSync,
} = {}) {
  if (platform !== 'win32') {
    return null;
  }

  const resolvedProjectRoot = path.resolve(projectRoot);
  const devDirectory = path.join(resolvedProjectRoot, '.next', 'dev');
  const projectId = crypto
    .createHash('sha256')
    .update(resolvedProjectRoot.toLowerCase())
    .digest('hex')
    .slice(0, 12);
  const projectName = path.basename(resolvedProjectRoot).replace(/[^a-zA-Z0-9._-]/g, '-');
  const cacheDirectory = path.join(path.resolve(localCacheRoot), `${projectName}-${projectId}`);

  if (exists(devDirectory)) {
    const currentStat = fs.lstatSync(devDirectory);
    if (currentStat.isSymbolicLink()) {
      const currentTarget = fs.realpathSync(devDirectory);
      const expectedTarget = exists(cacheDirectory) ? fs.realpathSync(cacheDirectory) : path.resolve(cacheDirectory);
      if (currentTarget.toLowerCase() !== expectedTarget.toLowerCase()) {
        throw new Error(`Next dev cache sudah diarahkan ke lokasi lain: ${currentTarget}`);
      }
      log(`Next dev cache memakai penyimpanan lokal: ${cacheDirectory}`);
      return cacheDirectory;
    }

    if (!currentStat.isDirectory()) {
      throw new Error(`Lokasi cache Next bukan direktori: ${devDirectory}`);
    }
    if (exists(path.join(devDirectory, 'lock'))) {
      throw new Error('Server Next.js masih aktif. Hentikan server dengan Ctrl+C, lalu jalankan ulang npm run dev.');
    }
  }

  fs.mkdirSync(path.dirname(devDirectory), { recursive: true });
  fs.mkdirSync(path.dirname(cacheDirectory), { recursive: true });

  if (exists(devDirectory) && exists(cacheDirectory)) {
    throw new Error(`Cache lama dan tujuan lokal sama-sama ada. Periksa dengan aman: ${devDirectory} dan ${cacheDirectory}`);
  }

  const cacheAlreadyExists = exists(cacheDirectory);
  if (!cacheAlreadyExists) {
    if (exists(devDirectory)) {
      fs.cpSync(devDirectory, cacheDirectory, { recursive: true, errorOnExist: true, force: false });
    } else {
      fs.mkdirSync(cacheDirectory, { recursive: true });
    }
  }

  const backupDirectory = `${devDirectory}.before-local-cache`;
  if (exists(devDirectory) && exists(backupDirectory)) {
    if (!cacheAlreadyExists) fs.rmSync(cacheDirectory, { recursive: true, force: true });
    throw new Error(`Direktori cadangan sudah ada; tidak ada perubahan dilakukan: ${backupDirectory}`);
  }

  let movedExistingCache = false;
  let createdJunction = false;
  try {
    if (exists(devDirectory)) {
      renameDirectory(devDirectory, backupDirectory);
      movedExistingCache = true;
    }
    fs.symlinkSync(cacheDirectory, devDirectory, 'junction');
    createdJunction = true;
    const linkedTarget = fs.realpathSync(devDirectory);
    const actualTarget = fs.realpathSync(cacheDirectory);
    if (linkedTarget.toLowerCase() !== actualTarget.toLowerCase()) {
      throw new Error(`Junction Next.js mengarah ke lokasi tak terduga: ${linkedTarget}`);
    }
  } catch (error) {
    if (createdJunction && exists(devDirectory) && fs.lstatSync(devDirectory).isSymbolicLink()) {
      fs.rmdirSync(devDirectory);
    }
    if (movedExistingCache && exists(backupDirectory) && !exists(devDirectory)) {
      fs.renameSync(backupDirectory, devDirectory);
    }
    if (!cacheAlreadyExists && exists(cacheDirectory)) fs.rmSync(cacheDirectory, { recursive: true, force: true });
    if (!movedExistingCache && exists(devDirectory)) {
      log(`Next dev cache lokal tidak dapat disiapkan (${error.message}); cache bawaan tetap digunakan.`);
      return null;
    }
    throw new Error(`Gagal menyiapkan cache lokal Next.js: ${error.message}`);
  }

  if (movedExistingCache) {
    try {
      fs.rmSync(backupDirectory, { recursive: true, force: true });
    } catch (error) {
      log(`Cache lama tetap tersimpan sebagai cadangan di ${backupDirectory}: ${error.message}`);
    }
  }

  log(`Next dev cache dialihkan ke penyimpanan lokal: ${cacheDirectory}`);
  return cacheDirectory;
}

if (require.main === module) {
  try {
    prepareNextDevCache();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { prepareNextDevCache };
