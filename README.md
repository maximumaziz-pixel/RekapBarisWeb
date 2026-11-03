# Rekap Baris

Rekap Baris adalah aplikasi manajemen event perlombaan: pendaftaran peserta, penilaian dan klasemen, e-voting, e-ticketing, serta merchandise. Frontend memakai React dan Vite; backend memakai Express; database memakai PostgreSQL melalui Prisma.

README ini menjelaskan struktur repository, setup lokal, pemeriksaan, serta catatan konfigurasi deployment. Beberapa nilai port pada konfigurasi server, PM2, dan Nginx saat ini belum seragam; periksa bagian deployment sebelum menjalankan aplikasi di VPS.

## Ringkasan Proyek

- `server.js` menjalankan API Express, autentikasi, OAuth, pembayaran, unggahan, dan Socket.IO. Default port server adalah `5000`; development memakai `PORT=3000` dari template environment.
- `src/` berisi aplikasi React. Dalam development, Vite berjalan di port `5173` dan meneruskan `/api` ke Express di port `3000`.
- `prisma/schema.prisma` adalah skema PostgreSQL saat ini.
- `npm run db:deploy` menjalankan `prisma db push`; perintah ini menyinkronkan skema Prisma ke database dan bukan `prisma migrate deploy`.
- Folder `prisma/migrations/` berisi SQL historis. Scripts proyek saat ini tidak menjalankan folder itu. Jangan menjalankan migrasi historis secara manual pada database aktif tanpa rencana dan backup.
- `npm run db:seed` membuat atau memperbarui akun Admin dan Tim dari environment.
- `.env` menyimpan rahasia dan tidak boleh masuk Git. `ttdj/.env.example` adalah template lokal.
- `uploads/` menyimpan poster dan berkas unggahan; folder ini terpisah dari database dan harus dibackup sendiri.

## Struktur Repository

```text
.
├── server.js                    # API Express, Socket.IO, static files, upload
├── auth-password.js             # Hash, validasi, dan verifikasi password
├── auth-rate-limit.js           # Kunci rate limit percobaan login
├── midtrans-notification.js     # Verifikasi signature dan status notifikasi
├── phone.js                     # Normalisasi nomor telepon/WhatsApp
├── whatsapp.js                  # Integrasi reset password Fonnte
├── scoring.js                   # Ringkasan nilai dan ranking
├── src/                          # Aplikasi React dan komponen UI
│   └── components/               # Modal auth, scoring, WhatsApp
├── public/                       # Aset publik, termasuk logo.svg
├── .github/workflows/deploy.yml  # Deploy SSH otomatis pada push ke main
├── .vscode/settings.json         # Pengaturan validasi Markdown workspace
├── prisma/
│   ├── schema.prisma             # Model PostgreSQL dan Prisma
│   ├── seed.js                   # Seed akun Admin dan Tim
│   └── migrations/               # SQL historis; tidak dijalankan npm scripts
├── tests/                        # Unit test Node.js
├── docs/                         # Catatan changelog pengembangan
├── deploy/nginx/                 # Konfigurasi reverse proxy HTTPS
├── ttdj/.env.example             # Template environment lokal
├── uploads/                      # File unggahan runtime, diabaikan Git
├── dist/                         # Hasil build Vite, dibuat oleh npm run build
├── vite.config.js                # Vite dan proxy API development
├── tailwind.config.js            # Tema dan content Tailwind
├── postcss.config.js             # Tailwind dan Autoprefixer
├── ecosystem.config.js           # Proses PM2 dan konfigurasi deploy
└── package.json                  # Scripts dan dependency proyek
```

### Cakupan Aplikasi

- Frontend React menyediakan direktori dan detail event, pendaftaran peserta, e-voting, e-ticketing, merchandise, autentikasi, serta dashboard berdasarkan role.
- Dashboard staf mengelola akun, event, peserta, pembayaran, produk, konfigurasi format penilaian, input nilai juri, dan ranking.
- API dikelompokkan di bawah `/api/auth`, `/api/events`, `/api/payments`, `/api/admin`, serta endpoint publik `/api/merch` dan `/api/health`.
- Midtrans menangani checkout dan notifikasi pembayaran; Google OAuth dan reset password WhatsApp/Fonnte bersifat opsional sesuai environment.
- `tests/` menguji password, rate limit login, notifikasi Midtrans, normalisasi telepon/Fonnte, dan scoring. Tes tersebut bukan pengujian end-to-end aplikasi/browser.
- `docs/CHANGELOG_DEVELOPMENT.md` berisi catatan perubahan pengembangan, bukan dokumentasi API yang selalu lengkap.
- `.github/workflows/deploy.yml` menjalankan deploy SSH saat ada push ke `main`; file workflow dan secrets GitHub perlu ditinjau sebelum diaktifkan.

## Konfigurasi Port

Konfigurasi production diselaraskan ke port `5000` dan IP VPS `139.190.103.51`. Port development tetap `3000` dan tidak perlu dibuka ke internet.

| Lokasi | Port/upstream saat ini |
| --- | --- |
| Default `server.js` | `5000` |
| `ttdj/.env.example` untuk lokal | `3000` |
| Proxy development Vite | `3000` |
| `ecosystem.config.js` pada `env_production` | `5000` (nama proses `rekapbaris-web`) |
| `deploy/nginx/rekapbaris.conf` | upstream `127.0.0.1:5000` |
| `.github/workflows/deploy.yml` | SSH ke `139.190.103.51`, deploy ke `/var/www/RekapBarisWeb` |

Untuk development, template mengatur backend ke `3000`, sesuai proxy Vite. Production memakai `5000` untuk PM2, health check, dan upstream Nginx. `APP_URL` production harus `https://rekapbaris.com` agar cookie, OAuth, dan Socket.IO memakai origin yang sesuai.

Workflow GitHub berjalan saat push ke `main`, menjalankan validasi/generate Prisma, build, lalu memulai atau reload PM2. Buat repository secrets `VPS_USER` dan `VPS_SSH_KEY` di **Settings > Secrets and variables > Actions**; gunakan user VPS yang memiliki akses SSH dan dapat menjalankan proses PM2. Host VPS dikonfigurasi sebagai `139.190.103.51`. Workflow tidak menjalankan `db:deploy` atau backup database. Buat backup dan sinkronkan skema secara terpisah bila schema berubah.

`start.sh` menyalin `ttdj/.env.example` jika `.env` belum ada. Isi kredensial dan `DATABASE_URL` lalu jalankan ulang script; jangan menimpa `.env` yang sudah ada.

## Tema Tailwind Royal Sapphire & Gold

Bagian ini adalah referensi styling, bukan konfigurasi aktif yang perlu ditempelkan apa adanya. Source of truth frontend adalah `src/styles.css` dan `tailwind.config.js`; konfigurasi aktif memakai token `brand-sky` dan tidak mendefinisikan token Tailwind `brand-gold` seperti contoh di bawah. Sesuaikan contoh sebelum menggunakannya.

Gunakan palette semantik ini untuk tampilan frontend. Nilai warna didefinisikan sebagai channel RGB sehingga Tailwind dapat mengontrol opacity dengan sintaks `rgb(var(--brand-blue) / <alpha-value>)`.

Tambahkan variabel berikut pada `globals.css` atau `input.css`:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --brand-bg: 248 250 252;
  --brand-surface: 255 255 255;
  --brand-card: 255 255 255;
  --brand-text: 15 23 42;
  --brand-muted: 71 85 105;
  --brand-border: 226 232 240;
  --brand-blue: 30 64 175;
  --brand-gold: 217 119 6;
}

.dark {
  --brand-bg: 15 23 42;
  --brand-surface: 23 31 50;
  --brand-card: 30 41 59;
  --brand-text: 248 250 252;
  --brand-muted: 148 163 184;
  --brand-border: 51 65 85;
  --brand-blue: 59 130 246;
  --brand-gold: 245 158 11;
}

@layer base {
  html {
    @apply bg-brand-bg text-brand-text antialiased;
    color-scheme: light;
  }

  html.dark {
    color-scheme: dark;
  }

  body {
    @apply min-h-screen bg-brand-bg text-brand-text transition-colors duration-200;
  }

  button,
  a {
    @apply transition-colors duration-150;
  }
}

@layer utilities {
  .shadow-gold {
    box-shadow: 0 6px 18px rgb(var(--brand-gold) / 0.18);
  }
}
```

Aktifkan mode kelas dan warna semantik pada `tailwind.config.js`:

```js
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'brand-bg': 'rgb(var(--brand-bg) / <alpha-value>)',
        'brand-surface': 'rgb(var(--brand-surface) / <alpha-value>)',
        'brand-card': 'rgb(var(--brand-card) / <alpha-value>)',
        'brand-text': 'rgb(var(--brand-text) / <alpha-value>)',
        'brand-muted': 'rgb(var(--brand-muted) / <alpha-value>)',
        'brand-border': 'rgb(var(--brand-border) / <alpha-value>)',
        'brand-blue': 'rgb(var(--brand-blue) / <alpha-value>)',
        'brand-gold': 'rgb(var(--brand-gold) / <alpha-value>)',
      },
      boxShadow: {
        gold: '0 6px 18px rgb(var(--brand-gold) / 0.18)',
      },
    },
  },
  plugins: [],
};
```

### Contoh komponen responsif

Navigasi tetap ringkas dan tanpa `backdrop-blur`; grid konten dimulai satu kolom pada mobile, dua kolom pada tablet, lalu tiga kolom pada desktop:

```jsx
export function RoyalNavbar() {
  return (
    <nav className="border-b border-brand-border bg-brand-surface">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <a href="/" className="font-bold text-brand-text">
          Rekap Baris
        </a>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-md border border-brand-border px-3 py-2 text-sm font-semibold text-brand-text hover:bg-brand-card"
          >
            Tema
          </button>
          <button
            type="button"
            className="rounded-md bg-brand-gold px-3 py-2 text-sm font-bold text-slate-950 shadow-gold hover:bg-brand-gold/90"
          >
            Masuk
          </button>
        </div>
      </div>
    </nav>
  );
}

export function EventGrid({ events }) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {events.map((event) => (
          <article
            key={event.id}
            className="rounded-lg border border-brand-border bg-brand-card p-5 shadow-sm"
          >
            <span className="inline-flex rounded-full border border-brand-gold/30 bg-brand-gold/10 px-2.5 py-1 text-xs font-semibold text-brand-gold">
              {event.status}
            </span>
            <h2 className="mt-3 text-lg font-bold text-brand-text">{event.title}</h2>
            <p className="mt-2 text-sm text-brand-muted">{event.description}</p>
            <button
              type="button"
              className="mt-4 inline-flex min-h-10 items-center justify-center rounded-md bg-brand-blue px-4 py-2 font-semibold text-white shadow-sm hover:bg-brand-blue/90"
            >
              Lihat Detail
            </button>
          </article>
        ))}
      </div>
    </main>
  );
}
```

Contoh action button dapat dipakai ulang dengan variasi primer dan emas:

```jsx
export function ActionButton({ children, variant = 'primary', ...props }) {
  const variants = {
    primary: 'bg-brand-blue text-white hover:bg-brand-blue/90',
    gold: 'bg-brand-gold text-slate-950 shadow-gold hover:bg-brand-gold/90',
  };

  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center rounded-md px-5 py-2.5 font-semibold shadow-sm ${variants[variant]} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 focus-visible:ring-offset-brand-bg`}
      {...props}
    >
      {children}
    </button>
  );
}
```

Perubahan tema dapat dipicu dengan menambahkan atau menghapus kelas `dark` pada elemen `<html>`. Hindari animasi mahal, gradient besar, dan `backdrop-blur` pada komponen mobile; gunakan transisi 150–200 ms dan bayangan ringan agar tetap responsif.

## Persiapan Komputer Lokal

Untuk Windows, gunakan PowerShell atau terminal VS Code.

1. Pasang Node.js 20 LTS. `package.json` mendukung Node.js `>=20 <25`.
2. Pasang Git.
3. Pasang PostgreSQL 15 atau 16 dan pastikan layanan PostgreSQL berjalan. pgAdmin boleh digunakan untuk membuat database.
4. Pasang VS Code bila belum tersedia.

Periksa instalasi:

```powershell
node --version
npm --version
git --version
psql --version
```

Jika perintah `psql --version` error di Windows ("psql : The term 'psql' is not recognized..."), berarti PostgreSQL belum terinstall dengan benar atau PATH belum diatur. Solusi:

- Cari file `psql.exe` di `C:\Program Files\PostgreSQL\[versi]\bin`.
- Jalankan: `& "C:\Program Files\PostgreSQL\[versi]\bin\psql.exe" --version`
- Jika berhasil, tambahkan folder tersebut ke Environment Variables → Path, lalu restart terminal.
- Jika tetap tidak ditemukan, install ulang PostgreSQL dan pastikan opsi Command Line Tools dicentang.

Lanjutkan ke langkah berikutnya setelah `psql --version` berhasil.

## Mulai dari Clone Baru

Jika repository belum ada di komputer:

```powershell
git clone https://github.com/maximumaziz-pixel/RekapBarisWeb.git
Set-Location .\RekapBarisWeb
code .
```

Jika folder proyek sudah tersedia, buka folder itu dan lanjutkan. Jangan menghapus folder lama sebelum membackup perubahan kode, `.env`, dan `uploads/` yang masih diperlukan.

### 1. Buat database lokal

Di pgAdmin, buat user PostgreSQL dan database, atau jalankan di SQL Shell/psql sebagai user yang memiliki hak membuat role dan database:

```sql
CREATE USER rekapbaris WITH PASSWORD 'GANTI_DENGAN_PASSWORD_LOKAL';
CREATE DATABASE rekapbaris OWNER rekapbaris;
```

Gunakan password database yang berbeda dari password akun aplikasi. Jangan membuka port PostgreSQL ke internet. Jika user atau database sudah ada, jangan menjalankan perintah `CREATE` lagi; periksa database yang tersedia terlebih dahulu.

### 2. Buat environment lokal

Di PowerShell, salin template hanya jika `.env` belum ada:

```powershell
if (!(Test-Path .\.env)) { Copy-Item .\ttdj\.env.example .\.env } else { Write-Error ".env sudah ada; jangan menimpanya." }
```

Buka `.env` dan ganti placeholder. Untuk development lokal, pertahankan:

```dotenv
PORT=3000
APP_URL=http://localhost:3000
COOKIE_SECURE=false
DATABASE_URL=postgresql://rekapbaris:PASSWORD_LOKAL@localhost:5432/rekapbaris?schema=public
MIDTRANS_IS_PRODUCTION=false
```

`JWT_SECRET` wajib berisi rahasia acak minimal 32 karakter. `DATABASE_URL` harus mengarah ke database lokal yang baru dibuat. Encode karakter khusus pada password database sebagai URL encoding, atau gunakan password yang aman dan mudah direpresentasikan dalam URL.

| Environment | Wajib | Catatan |
| --- | --- | --- |
| `DATABASE_URL` | Ya | PostgreSQL lokal; periksa nama host dan database sebelum reset atau seed. |
| `JWT_SECRET` | Ya | Minimal 32 karakter acak. Jangan gunakan nilai contoh di production. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_PASSWORD` | Ya untuk seed | Data akun Admin. |
| `TEAM_NAME`, `TEAM_EMAIL`, `TEAM_PHONE`, `TEAM_PASSWORD` | Ya untuk seed | Harus berbeda dari akun Admin. Nomor telepon juga harus berbeda dan valid. Password minimal 8 karakter dengan huruf, angka, dan simbol. |
| `APP_URL`, `COOKIE_SECURE` | Ya untuk login lokal yang benar | Lokal: `http://localhost:3000` dan `false`. Production HTTPS: URL domain dan `true`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Opsional | Untuk Google OAuth. Callback lokal: `http://localhost:3000/api/auth/google/callback`. Daftarkan URL yang sama persis di Google Cloud. |
| `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_IS_PRODUCTION` | Opsional | Gunakan key Sandbox dan `false` untuk pengujian. |
| `FONNTE_TOKEN` | Opsional | Diperlukan agar reset password dapat dikirim melalui Fonnte. Simpan hanya di `.env` server. |
| `ADMIN_PHONE`, `TEAM_PHONE` | Seed dan kontak | Nomor staf dalam format internasional. Masing-masing harus berbeda. |
| `VITE_ADMIN_WHATSAPP` | Opsional | Nomor tombol chat publik, digit dengan kode negara tanpa tanda `+`. |
| `UPLOAD_DIR` | Opsional | Default-nya folder `uploads/` pada root proyek. Pastikan dapat ditulis oleh proses Node. |

Jangan menaruh secret server di variabel `VITE_*`; variabel tersebut dapat dimasukkan ke bundle frontend. Jangan mengunggah `.env`, key pembayaran, token Fonnte, atau backup database ke Git.

### 3. Install dan jalankan

Gunakan lockfile repository untuk instalasi yang konsisten:

```powershell
npm ci
npm run db:validate
npm run db:setup
npm run dev
```

`db:setup` menjalankan generate Prisma Client, `prisma db push`, lalu seed akun staf. Gunakan pada database lokal kosong atau database yang memang sudah dibackup dan disetujui untuk disinkronkan. Seed akan membuat/memperbarui akun Admin dan Tim sesuai `.env`.

Saat `npm run dev` berjalan, buka `http://localhost:5173`. API Express berjalan di `http://localhost:3000`; pemeriksaan health tersedia di `http://localhost:3000/api/health`. Hentikan proses development dengan `Ctrl+C`.

Perintah pemeriksaan lain:

```powershell
npm run build
npm run check
npm run test:auth
```

`npm start` menjalankan Express dan membutuhkan build frontend (`npm run build`) serta database yang dapat diakses.

`start.sh` adalah wrapper shell untuk setup/start Linux: script menjalankan install, generate, `db push`, seed, build, lalu prune development dependencies dan memulai PM2 atau `npm start`. Script ini bukan reset dan bukan deployment yang aman untuk dijalankan tanpa meninjau target `DATABASE_URL`; jangan gunakan sebagai shortcut pada database production yang belum dibackup.

### Jika instalasi npm lama atau gagal

`prisma` dan `@prisma/client` dipatok di `package.json` pada versi yang sama, yaitu `6.19.0`. Clone baru cukup memakai `npm ci`; jangan menambahkan Prisma lagi dengan versi terbaru secara bebas. Instalasi pertama dapat mengunduh engine Prisma sehingga lamanya dipengaruhi koneksi registry npm, akses ke server unduhan engine, cache, dan pemindaian antivirus Windows.

Jika tidak ada kemajuan selama beberapa menit, buka terminal lain dan periksa apakah masih ada proses npm aktif. Setelah memastikan proses install yang macet sudah dihentikan, coba:

```powershell
npm ping
npm cache verify
npm ci --verbose
```

Jangan hapus `package-lock.json` untuk mengatasi install lambat. `npm ci` membangun ulang `node_modules` sesuai lockfile dan dapat menghapus folder `node_modules` lama, tetapi tidak menghapus database, `.env`, atau `uploads/`. Saat meminta bantuan, bagikan bagian akhir error; hapus token, URL database, dan credential dari log terlebih dahulu.

## Integrasi Opsional

### Google OAuth

Buat OAuth Client ID bertipe **Web application** di Google Cloud. Daftarkan callback yang persis sama dengan `GOOGLE_CALLBACK_URL`:

```text
Lokal:      http://localhost:3000/api/auth/google/callback
Production: https://rekapbaris.com/api/auth/google/callback
```

Isi Client ID dan Client Secret di `.env`, kemudian restart server. Google OAuth tidak diperlukan untuk login email/password.

### Midtrans

Mulai dengan Server Key dan Client Key Sandbox serta `MIDTRANS_IS_PRODUCTION=false`. Setelah domain publik memakai HTTPS, pasang URL notifikasi berikut di dashboard Midtrans:

```text
https://rekapbaris.com/api/payments/midtrans/notification
```

Gunakan key production hanya setelah akun production aktif dan pengujian selesai. Jangan mencampur key Sandbox dan Production. Server memvalidasi signature notifikasi sebelum menyimpan status pembayaran berhasil.

### Reset password WhatsApp

Fitur ini menggunakan Fonnte. Isi `FONNTE_TOKEN` di `.env` server dan pastikan perangkat/akun pengirim aktif. Jangan memakai token pada frontend atau membagikannya. Pengiriman dan kebijakan layanan bergantung pada akun Fonnte.

## Deploy ke VPS dan Domain Hostinger

Instruksi ini menggunakan VPS `139.190.103.51`, domain `rekapbaris.com` yang DNS-nya dikelola di Hostinger, Ubuntu 22.04, PostgreSQL lokal di VPS, Nginx, dan PM2. Hostinger mengelola DNS domain; aplikasi berjalan di VPS. Simpan `.env` dan backup database hanya di lokasi privat.

### 1. Arahkan DNS Hostinger

Di hPanel Hostinger, buka pengaturan DNS domain `rekapbaris.com`. Buat atau perbarui record web berikut:

| Type | Name | Points to | TTL |
| --- | --- | --- | --- |
| `A` | `@` | `139.190.103.51` | Default |
| `A` | `www` | `139.190.103.51` | Default |

Jika `www` sudah memakai `CNAME` ke domain apex, record itu boleh dipertahankan sebagai pengganti record A `www`. Hapus hanya record A/AAAA web lama yang bertentangan; jangan hapus record MX, TXT, SPF, DKIM, atau DMARC yang dipakai email. Pastikan tidak ada record AAAA lama yang mengarahkan pengunjung ke server IPv6 lain. Propagasi DNS dapat memerlukan waktu.

Periksa dari PowerShell:

```powershell
Resolve-DnsName rekapbaris.com -Type A
Resolve-DnsName www.rekapbaris.com -Type A
```

Keduanya harus mengembalikan `139.190.103.51` sebelum meminta sertifikat HTTPS. Jangan mengubah nameserver jika DNS domain memang tetap dikelola di Hostinger.

### 2. Siapkan VPS

Masuk ke `139.190.103.51` melalui SSH, lalu pasang paket dasar:

```bash
apt update && apt upgrade -y
apt install -y git curl nginx postgresql postgresql-contrib build-essential
```

Pasang Node.js 20 dan PM2:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
npm install --global pm2
node --version
npm --version
```

Buat user database dan database aplikasi sekali saja:

```bash
sudo -u postgres createuser --pwprompt rekapbaris
sudo -u postgres createdb --owner=rekapbaris rekapbaris
```

Jangan membuka port PostgreSQL `5432` atau port aplikasi `5000` ke internet. Firewall publik cukup membuka SSH, HTTP, dan HTTPS setelah aturan SSH dipastikan:

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
```

### 3. Ambil kode dan konfigurasi production

Clone repository dan install dependencies:

```bash
mkdir -p /var/www
cd /var/www
git clone https://github.com/maximumaziz-pixel/RekapBarisWeb.git RekapBarisWeb
cd /var/www/RekapBarisWeb
npm ci
cp ttdj/.env.example .env
nano .env
```

Ganti semua placeholder. Minimal, environment production harus setara dengan konfigurasi berikut:

```dotenv
PORT=5000
APP_URL=https://rekapbaris.com
COOKIE_SECURE=true
JWT_SECRET=GANTI_DENGAN_SECRET_ACAK_MINIMAL_32_KARAKTER
DATABASE_URL=postgresql://rekapbaris:PASSWORD_DATABASE@localhost:5432/rekapbaris?schema=public
GOOGLE_CALLBACK_URL=https://rekapbaris.com/api/auth/google/callback
MIDTRANS_IS_PRODUCTION=false
UPLOAD_DIR=/var/www/RekapBarisWeb/uploads
```

Isi juga data Admin dan Tim yang berbeda, key Midtrans Sandbox, nomor WhatsApp, `VITE_ADMIN_WHATSAPP`, serta `FONNTE_TOKEN` bila fitur terkait digunakan. Simpan password database dengan URL encoding bila mengandung karakter khusus. Jangan menyalin nilai lokal `COOKIE_SECURE=false` ke production. PM2 mengatur `NODE_ENV=production` lewat `ecosystem.config.js`.

Batasi akses file dan siapkan direktori unggahan:

```bash
chmod 600 .env
mkdir -p uploads
```

### 4. Siapkan database dan build aplikasi

Jalankan hanya pada database baru atau setelah backup dan peninjauan perubahan skema:

```bash
npm run db:validate
npm run db:generate
npm run db:deploy
npm run db:seed
npm run build
```

`db:deploy` memakai `prisma db push`. Periksa `prisma/schema.prisma` dan dampak perubahan sebelum menjalankannya terhadap database yang berisi data. `db:seed` mengatur dua akun staf dari environment; jangan memakai placeholder, email/nomor yang sama, atau password yang sama.

### 5. Jalankan dengan PM2

```bash
pm2 startOrReload ecosystem.config.js --env production --update-env
pm2 status
pm2 save
pm2 startup
```

Jalankan perintah `sudo ...` yang dicetak oleh `pm2 startup`, lalu jalankan `pm2 save` lagi. Periksa API langsung di VPS:

```bash
curl -fsS http://127.0.0.1:5000/api/health
```

### 6. Nginx dan HTTPS

Konfigurasi HTTPS di `deploy/nginx/rekapbaris.conf` mengharapkan sertifikat Let's Encrypt sudah tersedia. Untuk permintaan sertifikat pertama, buat site HTTP sementara:

```bash
cat > /etc/nginx/sites-available/rekapbaris <<'NGINX'
server {
    listen 80;
    listen [::]:80;
    server_name rekapbaris.com www.rekapbaris.com;
    client_max_body_size 10m;
    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGINX
ln -s /etc/nginx/sites-available/rekapbaris /etc/nginx/sites-enabled/rekapbaris
nginx -t
systemctl reload nginx
```

Jika site default Nginx bentrok, periksa konfigurasi sebelum menonaktifkan symlink default. Lalu pasang sertifikat:

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d rekapbaris.com -d www.rekapbaris.com
```

Setelah sertifikat terbit, salin konfigurasi HTTPS dari repository (sesuaikan `server_name`, path sertifikat, dan upstream ke `http://127.0.0.1:5000` agar cocok dengan PM2), lalu periksa dan reload Nginx:

```bash
cp deploy/nginx/rekapbaris.conf /etc/nginx/sites-available/rekapbaris
nginx -t
systemctl reload nginx
certbot renew --dry-run
```

Buka `https://rekapbaris.com` dan `https://www.rekapbaris.com`, lalu cek `https://rekapbaris.com/api/health`. Nginx meneruskan request ke Express di `127.0.0.1:5000`; port `5000` tidak perlu dibuka secara publik.

## Pembaruan Tanpa Menimpa Perubahan

Gunakan Git untuk memperbarui source. Jangan menyalin seluruh folder proyek lama ke folder baru atau mengekstrak ZIP di atas checkout yang sudah ada. File `.env` dan `uploads/` diabaikan Git; simpan keduanya di folder project dan jangan menghapusnya saat memperbarui kode.

### Pembaruan lokal melalui VS Code

1. Simpan pekerjaan yang sedang berjalan. Di setiap terminal VS Code yang menjalankan aplikasi (`npm run dev`, Vite, atau server), tekan `Ctrl+C` dan tunggu sampai proses berhenti. Tutup terminal lain yang masih menjalankan server dari folder project ini. Ini mencegah file dependency Windows seperti `esbuild.exe` terkunci saat `npm ci`.
2. Buka **Source Control** di VS Code dan tinjau semua perubahan, termasuk file baru. Commit perubahan yang ingin dipertahankan, atau buat backup/stash yang sudah dipastikan aman. Jangan lanjut bila ada perubahan yang belum dipahami atau belum diamankan.
3. Buka terminal **PowerShell** baru di root project. Periksa branch dan status:

    ```powershell
    git status --short
    git branch --show-current
    ```

   Lanjut hanya jika branch adalah `main` dan `git status --short` tidak menampilkan apa pun. Jika branch berbeda atau status menampilkan file, berhenti dan tinjau perubahan itu terlebih dahulu. Jangan gunakan `git reset`, force pull, atau menghapus file untuk memaksa proses.
4. Ambil pembaruan. Jika perintah gagal atau menampilkan konflik, berhenti dan selesaikan penyebabnya sebelum melanjutkan:

    ```powershell
    git pull --ff-only origin main
    ```

   `--ff-only` mencegah Git membuat merge yang tidak diharapkan. Jika gagal karena branch lokal tertinggal dengan commit lokal atau riwayat berbeda, jangan paksa; minta bantuan untuk meninjau riwayatnya.
5. Setelah pull berhasil, pasang dependency dan jalankan pemeriksaan satu per satu. Lanjut ke perintah berikutnya hanya bila perintah sebelumnya berhasil:

    ```powershell
    npm ci
    ```

    ```powershell
    npm run db:validate
    ```

    ```powershell
    npm run db:generate
    ```

    ```powershell
    npm run build
    ```

   Jika `npm ci` gagal dengan `EPERM` atau pesan bahwa file sedang dipakai (sering pada `node_modules\\@esbuild\\win32-x64\\esbuild.exe`), jangan langsung menjalankannya sebagai Administrator atau menghapus file secara manual. Pastikan semua server/terminal project sudah berhenti, tutup proses Vite/Node project yang masih aktif melalui VS Code atau Task Manager, tunggu antivirus menyelesaikan pemindaian bila sedang berlangsung, lalu coba `npm ci` lagi. Jika tetap gagal, restart Windows dan ulangi `npm ci` sebelum membuka server development. Untuk error lain, baca file log yang ditunjukkan npm dan selesaikan penyebabnya sebelum lanjut.

`npm ci` memasang dependency sesuai `package-lock.json` dan mengganti isi `node_modules`; perintah ini tidak mengubah `.env`, database PostgreSQL, atau `uploads/`. Jangan menghapus `package-lock.json` atau menggantinya dengan `npm install` sebagai jalan pintas.

Jika pembaruan mengubah `prisma/schema.prisma`, tinjau perubahan skema dahulu dan backup database lokal lewat pgAdmin sebelum menjalankan `npm run db:deploy`. `db:deploy` menjalankan `prisma db push` dan dapat mengubah struktur database; pastikan `.env` menunjuk ke database lokal sebelum menjalankannya. Jangan jalankan `npm run db:setup` untuk pembaruan rutin karena perintah itu juga menjalankan seed akun staf.

1. Setelah semua pemeriksaan berhasil, jalankan kembali `npm run dev` dari terminal VS Code dan periksa aplikasi di `http://localhost:5173`. Biarkan terminal itu tetap terbuka selama aplikasi digunakan.

### Commit perubahan lokal ke GitHub

Ulangi alur ini dari folder repository **setiap project** yang ingin diperbarui. Pastikan terminal berada di root repository yang benar; satu commit hanya berisi perubahan pada repository tersebut. Commit menyimpan perubahan di komputer lokal, `git push` mengirim commit ke GitHub, dan langkah deploy VPS di bawah mengambil commit tersebut ke server.

1. Pastikan folder, branch, dan remote yang dituju sudah benar:

    ```powershell
    Get-Location
    git remote -v
    git branch --show-current
    git status --short
    ```

   Pastikan `Get-Location` menunjukkan folder project yang dimaksud dan remote `origin` menunjuk ke repository GitHub yang benar. Perintah berikut mengasumsikan branch target bernama `main`. Jika branch berbeda, ganti `main` dengan nama branch yang benar di seluruh langkah.
2. Tinjau semua perubahan yang akan dimasukkan, termasuk file baru dan file yang dihapus. Jangan lanjut bila ada perubahan yang tidak Anda kenali:

    ```powershell
    git diff
    git status --short
    ```

   Periksa juga file baru yang belum dilacak dari daftar `git status --short`. Jangan commit `.env`, token/password, backup database, log, atau data pribadi. `.env` dan `uploads/` seharusnya diabaikan Git.
3. Jika memang ingin memasukkan **semua perubahan dalam repository ini**, stage semuanya dari root project:

    ```powershell
    git add -A
    git status --short
    git diff --cached --stat
    git diff --cached
    ```

   `git add -A` memasukkan perubahan file terlacak, file baru, dan penghapusan; file yang diabaikan oleh `.gitignore` tidak ikut. Cermati `git diff --cached` sebelum commit. Jika ada file yang tidak ingin dikirim, keluarkan file tersebut dari staging, lalu tinjau ulang:

    ```powershell
    git restore --staged path\ke\file
    ```

4. Commit seluruh perubahan yang sudah ditinjau. Ubah pesan agar menjelaskan isi perubahan:

    ```powershell
    git commit -m "Jelaskan perubahan project"
    ```

   Jika Git menjawab `nothing to commit`, tidak ada perubahan staged untuk dibuat menjadi commit. Jika Git meminta identitas, atur nama dan email commit untuk repository ini lalu ulangi:

    ```powershell
    git config user.name "Nama Anda"
    git config user.email "email-anda@example.com"
    ```

5. Pastikan commit tercatat, lalu push semua commit lokal pada branch aktif ke branch `main` di GitHub:

    ```powershell
    git log -1 --oneline
    git status --short
    git push origin main
    ```

   Jika branch aktif bukan `main`, push branch tersebut dengan `git push -u origin nama-branch`, lalu buat Pull Request ke `main` di GitHub. VPS yang mengikuti `main` baru mendapat perubahan setelah Pull Request digabungkan. Jika push ditolak karena GitHub memiliki commit baru, jangan force-push; sinkronkan dan tinjau riwayat terlebih dahulu, lalu push kembali.

### Pembaruan VPS

Setelah push berhasil ke `main` (atau Pull Request sudah digabungkan), workflow `.github/workflows/deploy.yml` akan mencoba deploy otomatis ke VPS menggunakan repository secrets. Jika workflow belum disiapkan atau sengaja tidak digunakan, ikuti langkah manual di bawah. `git pull --ff-only` mengambil seluruh commit terbaru dari remote branch; semua file terlacak yang berubah dalam commit tersebut ikut diperbarui.

Login melalui SSH dan periksa checkout sebelum mengubah file:

```bash
cd /var/www/RekapBarisWeb
git status --short
git branch --show-current
git remote -v
```

Pastikan folder, remote `origin`, dan branch (`main`) cocok dengan project yang hendak dideploy. Jika `git status --short` menampilkan perubahan lokal, berhenti dan tinjau/simpan perubahan tersebut sebelum lanjut. Jangan menjalankan `git reset`, force pull, atau menyalin checkout baru di atas folder yang sedang dipakai.

Sebelum update, pastikan `.env` dan `uploads/` tetap berada di folder aplikasi. Buat backup database di luar folder project sebelum perubahan skema. Untuk update kode rutin yang tidak mengubah skema, jalankan perintah berikut melalui SSH:

```bash
set -e
git pull --ff-only origin main
npm ci
npm run db:validate
npm run db:generate
npm run build
pm2 restart rekapbaris-web --update-env
curl -fsS http://127.0.0.1:5000/api/health
```

Perintah di atas mengasumsikan perubahan sudah ada di `origin/main`, folder checkout VPS berada pada branch `main`, dan PM2 memakai nama proses `rekapbaris-web`. Ganti path folder dan nama proses jika project/VPS Anda berbeda. `npm ci` memasang ulang dependency tepat dari lockfile; `.env` dan `uploads/` yang tidak dilacak Git tetap ada. Jangan menjalankan rangkaian tersebut jika `git status --short` menunjukkan perubahan lokal. Sesuaikan health check dengan port yang benar-benar dipakai proses PM2.

Jika skema berubah, buat backup database terlebih dahulu, tinjau file `prisma/schema.prisma`, lalu jalankan `npm run db:deploy` secara terpisah sebelum build/restart. `db:deploy` memakai `prisma db push`, bukan migrasi terkontrol; jangan jalankan otomatis tanpa meninjau dampaknya dan memastikan `DATABASE_URL` di VPS menunjuk ke database production yang benar. Jalankan `npm run db:seed` hanya bila memang perlu memperbarui akun Admin/Tim dari environment. Jika health check gagal, periksa `pm2 status`, `pm2 logs rekapbaris-web --lines 100` (atau nama yang tampil di `pm2 status`), dan `journalctl -u nginx` sebelum mencoba update lagi.

### Ringkasan aman: commit, GitHub, lalu deploy VPS

Tidak ada rangkaian perintah yang dapat menjamin “anti gagal” untuk semua kondisi. Gunakan pemeriksaan di setiap tahap dan jangan lanjut bila perintah gagal. Screenshot yang menunjukkan **“Terjadi kesalahan pada server”** adalah error aplikasi/API, bukan pesan Git; setelah deploy, gunakan langkah diagnosis di bagian bawah.

#### 1. Commit dan push semua perubahan project dari PowerShell VS Code

Jalankan dari root repository project yang benar. Ulangi untuk setiap project/repository yang ingin diperbarui:

```powershell
Get-Location
git remote -v
git branch --show-current
git status --short
```

Pastikan folder dan `origin` benar, branch adalah `main`, dan tinjau setiap perubahan termasuk file baru. Jangan masukkan `.env`, secret, file backup, log, atau data pribadi. Bila semua perubahan memang ingin dirilis:

```powershell
git add -A
git diff --cached --check
git diff --cached --stat
git diff --cached
```

Berhenti dan perbaiki jika pemeriksaan menampilkan error. Pastikan staged diff hanya berisi file yang memang akan dirilis, lalu:

```powershell
git commit -m "Jelaskan perubahan yang dirilis"
git status --short
git push origin main
```

Pastikan `git status --short` kosong setelah commit. Jika branch bukan `main`, jangan jalankan perintah push di atas apa adanya: push branch aktif dengan `git push -u origin nama-branch`, lalu gabungkan Pull Request ke `main` sebelum deploy. Jangan force-push. Jika ada konflik atau penolakan push, berhenti dan tinjau riwayat; jangan menghapus perubahan untuk memaksa proses.

#### 2. Ambil semua commit GitHub dan build di VPS

SSH ke VPS yang melayani project tersebut. Sesuaikan path project bila berbeda:

```bash
cd /var/www/RekapBarisWeb
git status --short
git branch --show-current
git remote -v
```

Lanjut hanya jika status bersih, branch `main`, dan `origin` benar. Jika status tidak kosong, jangan pull atau menimpa file lokal; tinjau dan simpan perubahan itu dahulu. Kemudian jalankan satu per satu, dan lanjut hanya bila perintah sebelumnya berhasil:

```bash
git pull --ff-only origin main
npm ci
npm run db:validate
npm run db:generate
npm run build
pm2 describe rekapbaris-web
pm2 restart rekapbaris-web --update-env
curl -fsS http://127.0.0.1:5000/api/health
curl -fsS https://rekapbaris.com/api/health
```

`git pull --ff-only` mengambil seluruh commit terbaru dari `origin/main`, termasuk semua file terlacak yang berubah di commit tersebut. Ia tidak mengirim `.env` atau `uploads/` ke Git; file lokal itu harus tetap ada di VPS. `pm2 describe` memastikan nama proses yang dipakai benar sebelum restart. Jika nama proses berbeda, gunakan nama yang ditampilkan `pm2 status`. Pastikan upstream Nginx juga mengarah ke port backend yang sama.

Jika rilis mengubah `prisma/schema.prisma`, jangan langsung menjalankan `db:deploy` secara otomatis. Buat backup PostgreSQL production di lokasi aman, periksa isi perubahan skema, pastikan `.env` VPS menunjuk ke database yang benar, lalu jalankan `npm run db:deploy` secara sengaja sebelum build dan restart. `db:deploy` memakai `prisma db push` dan dapat mengubah database.

#### 3. Jika website menampilkan “Terjadi kesalahan pada server”

Jangan mengulang `git pull`, menghapus file, atau menjalankan `git reset` sebagai percobaan. Periksa kondisi server dan ambil log terbaru:

```bash
pm2 status
pm2 logs rekapbaris-web --lines 100
curl -i http://127.0.0.1:5000/api/health
curl -i https://rekapbaris.com/api/health
nginx -t
journalctl -u nginx --since "15 minutes ago" --no-pager
```

- Jika pemeriksaan health lokal gagal, periksa log PM2, status PostgreSQL, dan konfigurasi `.env`/`DATABASE_URL`; jangan tampilkan atau kirim nilai secret saat meminta bantuan.
- Jika health lokal berhasil tetapi URL publik gagal, periksa Nginx, DNS, sertifikat HTTPS, dan kecocokan upstream Nginx dengan port backend.
- Jika health lokal dan publik berhasil tetapi satu fitur masih menampilkan error, periksa log PM2 tepat saat fitur dicoba dan respons endpoint terkait. Toast umum di browser tidak menunjukkan akar masalah dengan sendirinya.
- Jika poster/gambar rusak tetapi halaman berjalan, periksa keberadaan file di `UPLOAD_DIR`, nilai `UPLOAD_DIR` di `.env`, dan izin baca/tulis user proses aplikasi. Folder `uploads/` tidak diperbarui oleh Git.

Jangan bagikan `.env`, token, password, URL database lengkap, atau isi data peserta di log/screenshot bantuan. Setelah masalah ditemukan dan diperbaiki, ulangi build/restart yang diperlukan dan verifikasi kedua URL health kembali.

### Troubleshooting VPS dan Hostinger

- **Domain belum membuka website:** dari PowerShell jalankan `Resolve-DnsName rekapbaris.com -Type A` dan `Resolve-DnsName www.rekapbaris.com -Type A`. Pastikan record Hostinger menunjuk ke `139.190.103.51`. Hapus hanya A/AAAA web lama yang salah; pertahankan MX/TXT email. Tunggu propagasi DNS lalu coba lagi.
- **HTTPS gagal atau sertifikat belum terbit:** pastikan DNS sudah mengarah ke IP VPS, port 80 dan 443 diizinkan firewall, lalu jalankan `sudo certbot certificates`. Jika belum ada sertifikat, gunakan konfigurasi HTTP sementara terlebih dahulu, kemudian jalankan `sudo certbot --nginx -d rekapbaris.com -d www.rekapbaris.com`.
- **Nginx menampilkan 502 Bad Gateway:** cek `pm2 status`, `pm2 logs rekapbaris-web --lines 100`, lalu `curl -i http://127.0.0.1:5000/api/health` di VPS. Pastikan proses hidup pada port `5000` dan `proxy_pass` di konfigurasi Nginx juga mengarah ke `127.0.0.1:5000`; setelah mengubah Nginx jalankan `sudo nginx -t` lalu `sudo systemctl reload nginx`.
- **Health lokal gagal atau PM2 terus restart:** periksa `sudo journalctl -u nginx --since "15 minutes ago" --no-pager`, log PM2, nilai `PORT=5000`, `JWT_SECRET`, dan `DATABASE_URL` pada `.env`. Periksa PostgreSQL dengan `sudo -u postgres pg_isready`. Jangan menyalin atau mengirim isi `.env`; pastikan database dan user sudah dibuat sebelum menjalankan `db:deploy` atau seed.
- **Workflow GitHub Actions gagal:** buka tab Actions pada repository dan baca langkah SSH yang gagal. Pastikan repository secrets `VPS_USER` dan `VPS_SSH_KEY` tersedia, public key pasangannya ada di `authorized_keys` user VPS, checkout berada di `/var/www/RekapBarisWeb`, dan PM2 dapat menjalankan `ecosystem.config.js`. Workflow tidak mengubah schema database.
- **Halaman sehat tetapi login/OAuth atau pembayaran gagal:** pastikan `APP_URL=https://rekapbaris.com`, `COOKIE_SECURE=true`, callback Google sama persis dengan URL production, serta key Midtrans dan URL notifikasi memakai lingkungan Sandbox/Production yang sesuai.

Jangan membuka port `3000`, `5000`, atau `5432` ke publik. Pengunjung hanya perlu mencapai port 80/443 Nginx; Nginx meneruskan request ke aplikasi pada loopback.

## Perintah Proyek

| Perintah | Fungsi |
| --- | --- |
| `npm ci` | Install persis berdasarkan `package-lock.json`. |
| `npm run dev` | Jalankan Vite dan Express untuk development. |
| `npm run build` | Build frontend ke `dist/`. |
| `npm start` | Jalankan Express untuk deployment/build lokal. |
| `npm run deploy` | Push branch `main`; push ini memicu workflow deploy GitHub bila workflow dan secrets sudah dikonfigurasi. |
| `npm run deploy` | Push branch `main` ke `origin`; tidak menjalankan deployment VPS. |
| `npm run check` | Pemeriksaan sintaks JavaScript yang ditentukan di package scripts. |
| `npm run test:auth` | Jalankan test Node untuk autentikasi, rate limit, Midtrans, WhatsApp, dan scoring. |
| `npm run db:validate` | Validasi skema Prisma. |
| `npm run db:generate` | Generate Prisma Client. |
| `npm run db:deploy` | Jalankan `prisma db push`; tinjau sebelum database berisi data. |
| `npm run db:seed` | Buat/perbarui akun Admin dan Tim dari environment. |
| `npm run db:setup` | Generate client, sinkronkan skema, lalu seed akun staf. Umumnya dipakai saat setup awal. |

## Upload dan File

Express menyajikan frontend hasil build dan `public/`. Poster event disimpan di `UPLOAD_DIR` (default `uploads/`) dan dilayani melalui `/uploads/`. Backup folder upload secara terpisah dari PostgreSQL. Jangan letakkan file backup atau `.env` di folder publik.

## Ringkasan Tutorial

1. Pasang Node.js 20, Git, PostgreSQL, dan VS Code; clone repository lalu buka foldernya di VS Code.
2. Buat database PostgreSQL lokal, salin `ttdj/.env.example` menjadi `.env`, lalu isi `DATABASE_URL`, `JWT_SECRET`, serta akun Admin dan Tim.
3. Jalankan `npm ci`, `npm run db:validate`, `npm run db:setup`, lalu `npm run dev`; buka `http://localhost:5173`.
4. Atur integrasi Google OAuth, Midtrans Sandbox, dan Fonnte hanya jika fitur tersebut akan digunakan.
5. Untuk deploy, siapkan VPS Ubuntu, PostgreSQL lokal, Node.js, PM2, domain, dan Nginx; isi `.env` production, jalankan generate/schema/seed/build, lalu aktifkan PM2 dan HTTPS.
6. Untuk update, tinjau `git status` dan branch terlebih dahulu, gunakan `git pull --ff-only`, install dari lockfile dengan `npm ci`, build, lalu restart aplikasi. Backup dan tinjau skema sebelum menjalankan `db:deploy`.
