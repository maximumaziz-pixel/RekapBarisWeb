const net = require('node:net');

const services = [
  { key: 'express', name: 'Express API', port: 3000, url: 'http://127.0.0.1:3000/' },
  { key: 'next', name: 'Next.js', port: 3001, url: 'http://127.0.0.1:3001/_next/static/development/_buildManifest.js' },
  { key: 'vite', name: 'Vite', port: 5173, url: 'http://localhost:5173/' },
];

function isPortInUse(port) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        resolve(true);
        return;
      }
      reject(error);
    });
    server.once('listening', () => server.close(() => resolve(false)));
    server.listen(port);
  });
}

function selectServices(requested) {
  const keys = requested
    .join(',')
    .split(',')
    .map((key) => key.trim().toLowerCase())
    .filter(Boolean);

  if (!keys.length || keys.includes('all')) return services;

  const selected = services.filter((service) => keys.includes(service.key));
  if (!selected.length) {
    console.error(`Pemeriksaan port tidak mengenal service: ${keys.join(', ')}. Pilihan: ${services.map((service) => service.key).join(', ')}, all.`);
    process.exit(1);
  }
  return selected;
}

async function main() {
  const scriptName = process.env.npm_lifecycle_event || 'npm run dev';
  const checkedServices = selectServices(process.argv.slice(2));
  const occupied = await Promise.all(checkedServices.map(async (service) => ({
    ...service,
    occupied: await isPortInUse(service.port),
  })));
  const conflicts = occupied.filter((service) => service.occupied);
  if (!conflicts.length) return;

  if (conflicts.length === checkedServices.length) {
    console.log('Semua port development yang diperiksa sudah digunakan; proses baru tidak akan membuat stack duplikat.');
    console.log('Gunakan layanan yang sedang berjalan. Jika tidak merespons, hentikan proses lama dengan Ctrl+C lalu jalankan ulang.');
    return;
  }

  console.error(`Tidak dapat memulai ${scriptName} karena sebagian port aplikasi sudah digunakan:`);
  conflicts.forEach((service) => console.error(`  ${service.name} (port ${service.port})`));
  console.error(`Hentikan proses yang memakai port tersebut dengan Ctrl+C, lalu jalankan ${scriptName} kembali.`);
  process.exitCode = 1;
}

main().catch((error) => {
  console.error('Pemeriksaan port development gagal:', error);
  process.exitCode = 1;
});
