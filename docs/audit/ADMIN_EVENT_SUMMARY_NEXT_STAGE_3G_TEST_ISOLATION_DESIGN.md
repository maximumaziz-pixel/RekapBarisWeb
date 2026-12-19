# Stage 3G-S — Audit dan Desain Isolasi Environment Testing

## Status

**DESAIN SAJA — belum diterapkan.** Rancangan ini mengusulkan lingkungan testing terisolasi untuk parity browser Ringkasan Per Event Vite vs Next.js. Source, test, konfigurasi, schema, dependency, akun, database, dan data tidak diubah atau dibuat.

## 1. Ringkasan keputusan

Runtime parity belum aman dijalankan dari konfigurasi repository yang tersedia:

- Express membuat Prisma adapter dari `DATABASE_URL` tanpa pemilihan database khusus test.
- Stack development mewarisi environment proses bersama; script development tidak menetapkan koneksi database test.
- `.env` lokal ada, tetapi targetnya tidak diperiksa. Nilainya tidak dibaca.
- Dokumentasi mencontohkan PostgreSQL lokal dan seed umum, bukan mengonfirmasi instance test fisik yang terisolasi.
- Tidak ada konfigurasi container/database testing, browser E2E, akun test login, atau event fixture non-produksi yang terkonfirmasi.
- Source mendukung payment gateway, OAuth, email, WhatsApp, serta upload file. Target aktifnya tidak diketahui.

Rekomendasi: sediakan **instance PostgreSQL ephemeral khusus testing** (container/VM/cluster terpisah secara fisik dari production dan staging bersama), satu backend Express test, serta Vite dan Next yang diarahkan ke backend yang sama. Jalankan hanya fixture sintetis dengan jaringan database/egress dibatasi. Tolak startup jika mode, identitas instance, credential, upload path, atau endpoint layanan belum secara eksplisit diizinkan.

**Tidak cukup:** hanya memakai database/schema bernama `test` pada cluster production atau staging bersama.

## 2. Source dan bukti yang diperiksa

- `package.json`
- `next.config.mjs`
- `vite.config.js`
- `scripts/dev-proxy.cjs`
- `scripts/dev-single.cjs`
- `scripts/dev-preflight.cjs`
- `backend/prisma-adapter.cjs`
- `backend/server.cjs`
- `prisma/schema.prisma`
- `.env.example` (hanya nama variabel yang dibaca)
- `ttdj/.env.example`
- `ecosystem.config.js`
- `server.js`, `dev-server.js`
- `utils/email.js`, `utils/whatsapp.js`
- `lib/express-auth.ts`
- `README.md`, `docs/CHANGELOG_DEVELOPMENT.md`
- `tests/admin-event-summary-panel.test.cjs`
- `tests/admin-financial-access.test.cjs`
- Laporan Stage 3G, 3G-V, dan 3G-R.

Keadaan repository pada pemeriksaan:

- Branch `audit/master-repository`, HEAD `78801e3`.
- Worktree memuat 109 perubahan tracked (42 modified, 67 deleted) dan 31 untracked.
- Beberapa file lokal yang relevan untuk deployment/configuration juga telah berubah; asal dan maksud perubahan tidak diasumsikan.
- Perubahan lokal dipertahankan. Laporan ini satu-satunya file yang dibuat pada tahap desain ini.

## 3. Arsitektur environment saat ini

### Cara aplikasi mendapatkan environment/API

- `backend/prisma-adapter.cjs` membaca `DATABASE_URL` dari `process.env`; Prisma schema mendeklarasikan datasource PostgreSQL yang sama. Tidak ditemukan penggunaan `DIRECT_URL`.
- `server.js` adalah entry point Express; `dev-server.js` menetapkan default port dan mode development. Server Express menginisialisasi Prisma dan memakai `UPLOAD_DIR` serta `PRIVATE_UPLOAD_DIR`, dengan fallback ke direktori dalam project.
- Vite memakai `API_TARGET`, atau fallback ke host/port Express lokal, untuk `/api` dan Socket.IO.
- Next memakai `API_TARGET` untuk sejumlah rewrite. `lib/express-auth.ts` memakai `BACKEND_INTERNAL_URL`, lalu `API_TARGET`, lalu default lokal saat mengambil user Express.
- `scripts/dev-single.cjs` memulai Express, Vite, Next, dan proxy; variabel API/target diteruskan melalui environment proses. `scripts/dev-proxy.cjs` merutekan request ke Express, Next, atau Vite.
- Express dan Next berbagi mekanisme cookie sesi yang memakai `JWT_SECRET`. Karena itu testing memerlukan secret lokal khusus test dan tidak boleh meminjam secret development/production.
- `next.config.mjs` mengekspos kontak WhatsApp publik melalui konfigurasi `VITE_ADMIN_WHATSAPP`; nilai publik bukan tempat menyimpan secret.

Konsekuensi: seluruh komponen harus memperoleh konfigurasi dari satu sumber test yang eksplisit dan tervalidasi. Memulai script lokal biasa tidak dengan sendirinya mengisolasi database atau layanan.

### Variabel terkait menurut source/template

Nama variabel di bawah merupakan nama konfigurasi saja, tanpa nilai:

| Area | Nama yang ditemukan | Catatan desain untuk testing |
|---|---|---|
| Database | `DATABASE_URL`, `DATABASE_POOL_MAX`, `DATABASE_IDLE_TIMEOUT_MS`, `DATABASE_CONNECTION_TIMEOUT_MS` | URL harus menunjuk satu instance PostgreSQL test yang sudah di-allowlist. Pool test dibatasi. `DIRECT_URL` tidak ditemukan/digunakan. |
| Session/auth | `JWT_SECRET`, `NEXTAUTH_URL`, `AUTH_TRUST_HOST`, `COOKIE_SECURE`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Secret JWT unik untuk test. OAuth dinonaktifkan kecuali ada provider sandbox dan callback test yang disetujui. Cookie host-only untuk test. |
| Target/routing | `API_TARGET`, `BACKEND_INTERNAL_URL`, `PORT`, `DEV_PORT`, `NEXT_DEV_PORT`, `VITE_INTERNAL_PORT`, `NEXT_DEV_TARGET`, `VITE_DEV_TARGET` | Browser kedua frontend harus mencapai backend test yang sama. Target eksternal/ambigu ditolak. |
| URL/callback | `APP_URL`, `PUBLIC_APP_URL`, `CORS_ORIGINS`, `TRUST_PROXY_HOPS` | URL hanya loopback/domain test. CORS dibatasi. Variabel `CORS_ORIGINS` ada di template, namun penggunaannya tidak ditemukan pada source Express yang dicari; perlu diverifikasi/didesain secara terpisah sebelum mengandalkannya. |
| Upload/storage | `UPLOAD_DIR`, `PRIVATE_UPLOAD_DIR` | Gunakan direktori sementara terpisah per run; jangan mount direktori production/shared. `PRIVATE_UPLOAD_DIR` didukung source walaupun tidak tercantum pada template root yang diperiksa. |
| Pembayaran | `MIDTRANS_IS_PRODUCTION`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_SERVER_KEY` | Ringkasan event tidak perlu membuat transaksi. Provider live harus tidak dapat dijangkau; jika diperlukan pada tes lain, wajib sandbox terpisah. |
| Notifikasi/email | `FONNTE_API_URL`, `FONNTE_TOKEN`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Tidak diperlukan untuk parity panel; harus kosong/tidak tersedia dan egress ditolak. |
| Internal/identitas | `SCORING_INTERNAL_TOKEN`, `SUPER_ADMIN_EMAIL`, `ADMIN_PHONE`, `TEAM_PHONE`, `VITE_ADMIN_WHATSAPP` | Nilai khusus test saja; jangan ubah predicate atau kebijakan role/Super Admin. Kontak bukan credential. |
| Runtime/build | `NODE_ENV`, `NEXT_TELEMETRY_DISABLED` | Bedakan konfigurasi server test dan build. Jangan menganggap `NODE_ENV=development` menjamin resource aman. |

`.env.example` menyediakan template dan nama variabel, bukan bukti nilai runtime. `.env` root terdeteksi ada, tetapi isinya, URL, host, kredensial, dan target layanan tidak dibaca. `.env.local`/`.env.test` bukan bukti keamanan otomatis. Nama environment lain dapat muncul dari proses deployment; seluruh variabel aktual harus ditentukan lewat kontrak konfigurasi test yang disetujui.

## 4. Rancangan database testing

### Pilihan arsitektur

1. Buat PostgreSQL test sebagai **instance terpisah** (misalnya container/VM/cluster ephemeral) pada network test terisolasi. Jangan berbagi host/cluster, storage volume, role, atau credential dengan production; jangan memakai staging bersama.
2. Jalankan satu Express test yang terhubung hanya ke instance tersebut. Vite dan Next mengarah ke Express yang sama agar membaca response identik.
3. Terapkan migrasi aplikasi yang telah ditinjau ke instance disposable saat provisioning test. Jangan memakai data production dump atau menyalin PII/transaksi.
4. Batasi jaringan database: hanya backend test/provisioner yang dapat menjangkau instance tersebut; tidak ada route dari aplikasi test ke DB production atau staging. Batasi egress aplikasi dari host test agar tidak dapat menghubungi provider pembayaran, SMTP, Fonnte, OAuth, atau endpoint deployment.

Schema test harus sesuai versi `prisma/schema.prisma` dan migrasi aplikasi yang disetujui. Tidak perlu mengubah provider/schema untuk menguji parity.

### Credential dan verifikasi target

- Gunakan credential database khusus untuk instance testing. Jangan memakai user database production atau staging bersama.
- Pisahkan credential runtime dengan credential provisioning/migrasi: runtime hanya hak minimum untuk operasi aplikasi yang dibutuhkan; hak DDL hanya tersedia dalam proses provisioning yang disetujui.
- Jangan menaruh credential di repository, test fixture, browser bundle, command line, log, atau laporan.
- Verifikasi non-production melalui beberapa kontrol sekaligus: identitas instance/cluster dari provisioning, project/account infra test, allowlist endpoint immutable, network policy, dan credential yang tidak memiliki akses ke DB lain. Nama database saja bukan validasi.
- Startup test harus **fail closed** apabila mode test eksplisit tidak ada, instance identity tidak cocok dengan allowlist test, target/credential hilang atau ambigu, atau target resolve ke jaringan/akun terlarang. Hindari fallback otomatis ke `.env`, default localhost, dev, staging, maupun production.
- Rancangan source-guard/startup validation adalah usulan perubahan mendatang, bukan implementasi pada audit ini. Pemeriksaan URL/hostname sendirian tidak membuktikan physical isolation; enforcement utama harus di lapisan infrastruktur dan privilege database.

### Fixture, backup, pemulihan, dan pembersihan

- Gunakan dataset sintetis reproducible dan versioned, lalu materialisasikan hanya ke instance ephemeral yang telah diverifikasi.
- Backup/restore hanya snapshot test sintetis. Simpan akses terbatas; tidak ada snapshot produksi atau PII di fixture.
- Pemulihan dengan membuang dan membuat ulang **instance test yang identitasnya sudah dikonfirmasi**, lalu menerapkan migrasi dan fixture dari awal.
- Pembersihan dilakukan dengan penghentian/penghapusan resource ephemeral yang telah di-allowlist, bukan `TRUNCATE`, `DELETE`, reset, atau wildcard terhadap database/host bersama.
- Jika identitas target tidak dapat diverifikasi, jangan melakukan cleanup otomatis.
- Bila bukti hasil test perlu dipertahankan, ekspor hanya screenshot/log teredaksi dan payload agregat sintetis. Jangan mengekspor cookies, token, credential, email/telepon nyata, atau data pengguna.

## 5. Rancangan environment terpisah

| Environment | Database dan jaringan | Auth/URL | Integrasi dan storage |
|---|---|---|---|
| Development | DB lokal personal; bukan endpoint/shared credential production. Jika target tidak diketahui, jangan jalankan backend. | Secret sesi development personal; callback localhost; akun lokal yang disetujui. | Provider non-live atau tidak dikonfigurasi. Upload lokal privat yang tidak dipakai bersama. |
| Testing | Instance Postgres test ephemeral yang terisolasi secara fisik, identitas allowlist, credential runtime terbatas, dan network policy deny ke DB lain. | Secret sesi test sementara; akun sintetis; origin/callback test loopback atau domain test terisolasi. Tidak mewarisi `.env` development. | Tidak ada email/WhatsApp/OAuth/pembayaran live. Egress diblokir; file test disimpan pada temp storage terisolasi. |
| Production | Resource/credential produksi terkelola; tidak dapat dirujuk proses test. | Secret production terpisah; domain/callback production. | Integrasi/storage produksi hanya untuk aplikasi production sesuai kebijakan operasional. Tidak digunakan untuk parity testing. |

Pembuatan environment test sebaiknya melalui launcher/orchestrator khusus yang menyuntikkan allowlisted environment secara eksplisit, tidak memuat `.env` generik secara tidak sengaja, memvalidasi konfigurasi sebelum Express/Next/Vite mulai, dan menghentikan semua proses jika salah satu validasi gagal. Jangan memakai `dev-single` yang berjalan dengan environment tak dikenal untuk tes runtime.

## 6. Rancangan akun dan data fixture minimum

Semua identitas dan data di bawah adalah rancangan sintetis; tidak dibuat dalam audit ini.

### Akun

- `ADMIN` aktif khusus testing, untuk login ke Vite dan Next serta membuka ringkasan.
- `TEAM` aktif khusus testing dan `TIM_REKAP` aktif khusus testing untuk verifikasi batas akses yang relevan.
- Username/email menggunakan namespace dummy/test-only (`.test`), tanpa alamat atau nomor nyata; password dihasilkan per run dan disimpan sementara di secret store test, tidak di repository/laporan.
- Tidak perlu akun production, Super Admin nyata, Organizer, atau role baru untuk parity panel. Bila pemeriksaan tambahan finansial dilakukan, gunakan akun fixture yang sudah ada dan middleware Express existing; jangan mengubah `isSuperAdminUser` atau role.

### Event/pendaftaran/skor/agregat

1. **Event populated** yang disetujui dan memiliki tier/konfigurasi penilaian minimal untuk membentuk ranking `overall`.
2. Dua pendaftaran sintetis yang memadai untuk mencocokkan tabel, status, skor/nilai, peringkat, institusi, dan urutan response.
3. Data skor sintetis yang menghasilkan ranking dengan kondisi lengkap dan belum lengkap (bila kontrak scoring memungkinkan tanpa mengubah business logic).
4. Payment rows sintetis yang terkait hanya dengan event tersebut: satu kelompok settled TICKET, satu kelompok settled VOTE, serta opsional status non-settled untuk memastikan agregat sesuai response. Gunakan identifier internal dummy dan jangan memanggil checkout/webhook/provider. Tidak menyimpan `midtransTransactionId` nyata.
5. **Event empty** yang valid dan tidak memiliki pendaftaran/skor/payment; dipakai untuk empty state.
6. ID event acak yang tidak ada untuk respons 404.

Fixture harus menggunakan schema dan relasi yang diwajibkan aplikasi; validasi seluruh field wajib pada test database saat provisioning. Hindari data privat seperti dokumen identitas, bukti pembayaran, suara Juri, email/telepon nyata, dan file upload karena tidak dibutuhkan panel.

### Identik lintas frontend

Vite dan Next dijalankan terhadap satu Express test dan satu snapshot dataset yang sama. Catat fingerprint versi migrasi + fixture (bukan credential) untuk memastikan kedua run memakai baseline sama. Untuk skenario race/network/error, gunakan response stub deterministik pada test browser, bukan mutasi DB atau mengubah endpoint aplikasi.

## 7. Kontrol layanan eksternal dan file

- **Midtrans:** panel hanya membutuhkan hasil agregat baca. Jangan buat checkout/refund/webhook; kredensial live tidak tersedia pada environment browser test dan egress ke provider ditolak. Jika ada tes terpisah provider, hanya sandbox dengan akun sandbox khusus dan persetujuan berbeda.
- **Fonnte/SMTP:** tidak dibutuhkan panel; jangan set credential, jangan kirim pesan/email, blokir egress.
- **Google OAuth:** tidak dibutuhkan jika akun fixture memakai alur login lokal. Provider/callback live jangan diaktifkan.
- **Uploads:** panel hanya menampilkan poster jika `posterUrl` tersedia. Gunakan asset statis sintetis lokal atau tidak ada poster; jangan menulis ke storage bersama. `UPLOAD_DIR` dan `PRIVATE_UPLOAD_DIR` diarahkan ke temp storage khusus run.
- **Proxy/API target:** allowlist hanya Express test dan proses lokal Vite/Next. Tolak hostname/IP publik/production, redirect lintas origin, dan target yang tidak ditentukan sebelum browser test dimulai.

## 8. Rencana implementasi isolasi (belum dilakukan)

1. Dapatkan persetujuan pemilik repo/environment untuk membuat instance dan akun test; tentukan operator yang bertanggung jawab atas provisioning.
2. Desain dan review perubahan terpisah untuk launcher/env schema test-only, fail-closed identity guard, isolated Postgres/container, kredensial terpisah, network policy, dan temp storage. Tidak mengubah `schema.prisma`/API/role/business logic kecuali ada persetujuan baru.
3. Buat DB instance test dengan identitas terverifikasi; provision schema dari migrasi ter-review dan jalankan fixture sintetis deterministik.
4. Validasi bahwa test app tidak mempunyai route/credential ke DB produksi/staging dan tidak punya egress ke payment/email/WhatsApp/OAuth/live storage.
5. Buat akun fixture aman; login verifikasi lokal hanya di environment test.
6. Jalankan satu Express dengan DB test, arahkan Vite dan Next ke backend yang sama, lalu browser parity test menggunakan event/response sama.
7. Catat hasil, snapshot dan bukti non-sensitif; setelah disetujui, hancurkan hanya resource ephemeral yang terkonfirmasi.

Langkah 1–7 di atas adalah rencana; tidak ada yang dijalankan.

## 9. Rencana browser parity setelah isolasi siap

1. Verifikasi akses Vite dan Next ke response event yang sama; cocokkan payload agregat dan fingerprint fixture.
2. Bandingkan peserta/status/skor/ranking dan urutan.
3. Bandingkan kuantitas tiket/vote, transaksi lunas, revenue, serta total pendapatan agregat.
4. Uji event populated dan empty.
5. Pindah cepat dari event A ke B dengan response A tertunda; pastikan stale response tidak menggantikan B.
6. Uji event 404, API error, network failure, dan pemulihan navigasi tanpa mengubah dashboard lain.
7. Bandingkan kembali ke daftar event, masuk panel lain, dan kembali pada Vite/Next.
8. Rekam screenshot dan overflow pada desktop, tablet, mobile.
9. Periksa console dan request network; redaksi seluruh cookie/header/token dan data sensitif.
10. Dengan akun TEAM/TIM_REKAP test, pastikan GET detail pembayaran global tetap ditolak. Pastikan akses agregat existing tidak berubah. Tidak melakukan transaksi atau mutasi data.

## 10. Risiko yang tersisa

- Identitas `.env` aktif tidak diketahui dan tidak boleh digunakan sebagai basis runtime.
- Tidak ada database test fisik/container, akun login test, atau fixture browser yang terbukti.
- `dev-single` menyalakan tiga frontend/backend dan mengambil target dari environment yang diwarisi; tanpa guard tambahan, konfigurasi salah dapat tetap mengarahkan ke resource yang bukan test.
- Adapter Prisma hanya membaca `DATABASE_URL`; source saat ini tidak memverifikasi identitas/allowlist test sebelum menggunakan target.
- Payment, email, notifikasi, OAuth, dan storage dapat berdampak eksternal jika diaktifkan atau diarahkan ke resource bersama.
- Beberapa file config/deployment lokal berubah dan asalnya tidak terkonfirmasi.

## 11. Rekomendasi

Jangan menjalankan browser parity dan jangan menjalankan script development sampai pemilik environment menyediakan bukti isolasi database serta endpoint/credential test, akun fixture, dan kebijakan egress/storage. Lanjutkan hanya setelah desain ini ditinjau dan perubahan provisioning/guard yang diperlukan disetujui secara terpisah.

**Kesimpulan:** rancangan isolasi dapat disiapkan dengan resource ephemeral tersendiri, tetapi environment sekarang tetap **NOT READY**. Dokumen ini tidak mengotorisasi pembuatan environment, akun, database, atau eksekusi runtime.
