# Gate 1E — Evaluasi Kelayakan Infrastruktur Testing Lokal Tanpa Biaya Tambahan

## Ruang lingkup dan batas audit

Audit read-only atas kebutuhan runtime repository, tool lokal, pilihan isolasi, dan persyaratan Gate Stage 3G-S/S1. File `.env`, kredensial, URL koneksi, token, dan rahasia lain tidak dibaca. Perintah inventaris hanya meminta versi atau status; tidak ada koneksi PostgreSQL, server, test suite, container, migrasi, seed, build, browser, atau endpoint yang dijalankan.

Tidak ada software dipasang/diperbarui, konfigurasi OS/firewall/WSL/Docker yang diubah, atau koneksi VPS/production dilakukan. Satu-satunya file yang dibuat adalah laporan ini. Hasil komputer adalah snapshot saat audit dan nilai RAM tersedia dapat berubah sesuai beban sistem.

## 1. Kebutuhan runtime repository

### Aplikasi dan versi

| Area | Fakta dari repository | Catatan kelayakan |
|---|---|---|
| Node.js/npm | README deployment meminta Node.js v24.x. `package.json` tidak menetapkan `engines`; metadata dependency Next.js yang terpasang meminta Node `>=20.9.0`, Prisma meminta `>=18.18`. | Node.js v24 adalah target yang paling konsisten dengan dokumentasi proyek. Versi Node lokal v24.22.0 cocok. npm lokal v11.19.1. |
| PostgreSQL/Prisma | `prisma/schema.prisma` memakai provider `postgresql`; dependency Prisma dan adapter PostgreSQL dipatok pada 6.19.3. README memberi petunjuk PostgreSQL lokal, tetapi repository tidak menetapkan minimum/maksimum major PostgreSQL. | PostgreSQL client/server lokal ada; service PostgreSQL 18.6 sedang berjalan. Kompatibilitas versi dengan semua migrasi tidak dibuktikan hanya dari keberadaan service. Jangan menghubunginya atau menganggap cluster/database yang ada aman untuk test. |
| Ekstensi database | Pencarian schema/migrations tidak menemukan pernyataan `CREATE EXTENSION` atau requirement ekstensi non-core yang eksplisit. Schema menggunakan tipe UUID/TEXT bawaan PostgreSQL. | Tidak ada ekstensi opsional yang teridentifikasi dari pemeriksaan statis ini. |
| Express | `npm run start` memuat `server.js`, yang mengimpor `backend/server.cjs`. `npm run dev:server` memakai nodemon dan `dev-server.js`. Express membuat Prisma client sendiri melalui adapter bersama. | Express bisa dijalankan terpisah, tetapi menginisialisasi DB; tidak aman dijalankan sebelum target `DATABASE_URL` dipastikan test-only. |
| Next.js | Script terpisah tersedia: `dev:next`, `start:next`, `build:next`. Ada Next Prisma client pada `lib/prisma.ts`; handler pembayaran juga menggunakannya. | Sebagian handler Next memerlukan Express dan/atau Prisma. `next start` bukan backend test yang terisolasi dengan sendirinya. |
| Vite | Script: `dev:client`, `build:client`; Vite dev proxy memakai `API_TARGET` dan default ke Express localhost. | Perlu diarahkan ke Express test yang sama dengan Next. |
| Stack lokal | `npm run dev` menjalankan Express, Vite, Next, dan proxy satu-port. `npm run dev:all` menjalankan ketiganya secara terpisah. `scripts/dev-single.cjs` menyalin seluruh `process.env` ke child processes. | Ini launcher development, bukan test isolation: environment proses diwariskan, tanpa bukti guard terhadap DB/provider/storage production. Jangan anggap fallback localhost sebagai validasi keamanan. |
| Test | `npm run test:auth` menggunakan `node --test`; repo berisi banyak unit/contract tests, beberapa memakai mocks/in-memory. Tidak ditemukan Playwright, Cypress, atau script browser E2E pada manifest yang diperiksa. | Unit test yang tidak menginisialisasi aplikasi dapat berjalan tanpa DB, tetapi tidak membuktikan runtime parity, login, proxy, atau akses DB/storage. Tidak ada E2E runner yang terkonfigurasi. |
| Redis/layanan pendukung | Tidak teridentifikasi dependency atau penggunaan Redis dalam manifest/source utama yang dicari. | Tidak ada kebutuhan Redis yang terbukti. |

### Entry point database dan konfigurasi target

- Prisma client digunakan pada `backend/server.cjs` (Express), `lib/prisma.ts` (Next server handlers), dan `prisma/seed.js`. Prisma CLI juga menyediakan validasi/generate/status/migrate/push/seed melalui package scripts. Jalur yang diperiksa menggunakan `DATABASE_URL` lewat `backend/prisma-adapter.cjs`; adapter melempar error jika variabel itu tidak ada. Tidak ada test-specific database guard atau mode isolasi yang ditemukan.
- `backend/server.cjs` menjalankan `dotenv.config()`; `prisma/seed.js` mengimpor `dotenv/config`. Next juga membaca environment sesuai konvensi Next. Audit tidak membaca nilai file environment.
- Seed aplikasi mendefinisikan akun default dengan alamat `@rekapbaris.com` dan nama pengguna aplikasi, bukan namespace sintetis khusus seperti `.test`. Seed bersifat operasi tulis dan tidak dijalankan. Jangan memakai seed generik untuk Gate 1E tanpa review terpisah dan target test yang sudah diverifikasi.
- Vite memakai `API_TARGET`, default `http://localhost:3000`. Next rewrites juga memakai `API_TARGET` dengan fallback ke `http://127.0.0.1:3000`. Banyak Next Route Handler memilih `BACKEND_INTERNAL_URL`, lalu `API_TARGET`, lalu localhost; sebagian handler hanya memakai `BACKEND_INTERNAL_URL` lalu localhost. `lib/express-auth.ts` juga memiliki fallback localhost.
- Proxy dev memetakan target Express, Next, dan Vite dari environment/default localhost. Launcher satu-port meneruskan environment parent ke seluruh child. Redirect/callback dan URL aplikasi juga dipengaruhi `APP_URL`, `PUBLIC_APP_URL`, konfigurasi OAuth, serta beberapa default URL production di source.
- Provider/egress yang perlu dinonaktifkan atau dikendalikan meliputi Midtrans, Google OAuth, SMTP/Nodemailer, WhatsApp/Fonnte, dan URL media HTTPS eksternal. Source mengandung jalur provider; sekadar mengosongkan input UI atau memakai localhost tidak membuktikan bahwa egress diblokir.
- Storage upload ditentukan oleh `UPLOAD_DIR` dan `PRIVATE_UPLOAD_DIR`; default backend adalah direktori `uploads/` dan `private-uploads/` relatif terhadap root source. Testing perlu memberikan direktori terpisah dan memastikan tidak ada symlink/mount/shared path.

### Kebutuhan resource yang dapat dinyatakan dari bukti

- README/changelog membahas optimasi development untuk laptop RAM 4 GB: pembatasan heap Node dan pengurangan worker Next. Launcher dev menerapkan cap heap per child process, tetapi cap bukan total RAM dan semua service tetap berjalan bersama.
- Repo tidak menetapkan minimum CPU, RAM, disk, throughput, atau batas resource E2E. Karena itu tidak ada angka sizing resmi yang bisa disimpulkan.
- Kondisi lokal saat audit: mesin 2 core/2 logical processor, RAM sekitar 3.83 GiB total dengan sekitar 0.81 GiB available saat snapshot, dan ruang kosong disk C sekitar 120.2 GiB. Resource lain dapat berubah; RAM available yang relatif rendah dan CPU 2 core merupakan batas praktis untuk menjalankan PostgreSQL + Express + Next + Vite sekaligus.

## 2. Inventaris komputer lokal (read-only)

| Item | Hasil pengamatan | Status/interpretasi |
|---|---|---|
| Windows | Windows 11 Home Single Language, 64-bit, version `10.0.26300`, build `26300` | Terverifikasi dari metadata OS. |
| CPU | Intel Celeron N4000 @ 1.10 GHz; 2 core, 2 logical processor | Terverifikasi; kapasitas terbatas untuk build dan stack gabungan. |
| RAM | Total `4,012,944 KiB` (sekitar 3.83 GiB); free saat snapshot `851,552 KiB` (sekitar 0.81 GiB) | Terverifikasi pada saat pemeriksaan; free memory bersifat dinamis. |
| Disk | C: sekitar 237.4 GiB total, 120.2 GiB free; D:, E:, F: juga terdeteksi dengan ruang free masing-masing sekitar 122.8, 65.7, dan 164.5 GiB | Terverifikasi dari kapasitas volume; file proyek berada di C:. |
| Node.js/npm | Node `v24.22.0`, npm `11.19.1` | Terverifikasi; cocok dengan target Node v24.x di README. |
| Git | Git `2.56.1.windows.2` | Terverifikasi. |
| PostgreSQL | Windows service `postgresql-x64-18` berstatus **Running**, start mode Automatic; metadata binary dan client `psql` menunjukkan PostgreSQL `18.6`. `psql` tidak ada di PATH, namun tersedia pada instalasi PostgreSQL. | Terverifikasi hanya dari service/binary metadata dan `psql --version`. Tidak ada koneksi, pemeriksaan database, isi cluster, role, port, atau tujuan aktual. Service yang aktif membuatnya sangat penting untuk tidak memulai aplikasi dengan environment yang belum diverifikasi. |
| WSL2 | `wsl.exe` tersedia, tetapi output status/list menyatakan Windows Subsystem for Linux tidak terpasang | WSL2 tidak tersedia. |
| Docker | `docker.exe` tidak ditemukan; tidak ditemukan service Docker | Docker CLI/Engine tidak tersedia menurut pemeriksaan ini. Tidak ada container dijalankan. |
| Browser | Chrome `159.0.8154.58`, Edge `159.0.4402.55`, Firefox `162.0` ditemukan pada lokasi instalasi standar | Browser terpasang; tidak diluncurkan. |
| Browser E2E | Tidak ditemukan dependency/config/script Playwright, Cypress, atau Puppeteer pada manifest/source aplikasi yang diperiksa | Browser ada, tetapi automation runner belum terbukti tersedia. |
| Build/tool tambahan | Python `3.15.0` ditemukan; tidak ada tool compiler native khusus yang teridentifikasi sebagai requirement eksplisit untuk alur ini. | Node/ npm adalah tool build utama yang ditunjukkan manifest. Tidak ada build dijalankan. |
| Windows Firewall | Domain dan Private profiles `Enabled=False`; Public `Enabled=True`. Default inbound/outbound action ketiganya `NotConfigured`. | Tidak ada bukti deny-by-default egress. Pada Windows, outbound secara umum diizinkan kecuali ada rule/policy block yang berlaku; audit ini tidak menginventaris semua effective rule atau mengubah firewall. |

**Batas penting:** service PostgreSQL yang sedang berjalan tidak diuji dan isi/tujuan databasenya tidak diketahui. Kehadiran server lokal bukan izin untuk menggunakannya, bukan bukti database test, dan bukan bukti bahwa aplikasi akan mengarah kepadanya.

## 3. Perbandingan pilihan lingkungan

Biaya berikut membahas biaya tambahan berbayar. Memakai komputer yang sudah dimiliki tidak menambah biaya VPS; software/runner yang belum ada mungkin membutuhkan waktu atau kapasitas tambahan. Tidak ada pemasangan/konfigurasi dilakukan.

| Pilihan | Biaya tambahan | Isolasi dari VPS production | Isolasi PostgreSQL/storage | Egress dan risiko salah target | Express/Next/Vite/E2E | Resource/operasi | Penilaian |
|---|---|---|---|---|---|---|---|
| Runtime langsung di Windows (komputer ini) | Tidak perlu biaya VPS baru jika memakai software yang tersedia. | Mesin fisik berbeda dari VPS production menurut konteks; hubungan ke staging dan jalur jaringan belum diverifikasi. | PostgreSQL service lokal tersedia, tetapi cluster/database/isi belum diketahui. Harus dibuat/dikonfirmasi target test tersendiri. Folder upload khusus dapat diarahkan terpisah, namun nilai runtime belum diset. | Firewall saat ini tidak menunjukkan outbound deny-by-default; aplikasi dapat memiliki route/credential untuk koneksi keluar. Launcher dev mewarisi environment dan mempunyai localhost fallback; ini membuat salah target mungkin terjadi. | Node cocok; browser terpasang. Stack dev tersedia. E2E automation tidak terkonfigurasi. | RAM 4 GB dengan <1 GiB available saat snapshot dan CPU 2 core; menjalankan empat service plus DB berpotensi berat. Operasi mudah tetapi boundary proses/env perlu diperkuat. | **Kandidat paling realistis tanpa biaya VPS**, tetapi belum layak dipakai runtime test sampai fail-closed, DB khusus, storage khusus, dan egress dibuktikan. |
| WSL2 Linux terpisah | Tidak ada biaya lisensi tambahan, tetapi komponen tidak terpasang; perlu pemasangan/konfigurasi yang tidak disetujui dalam audit ini. | VM/Linux namespace menambah pemisahan proses/filesystem dari Windows, tetapi tetap berada pada komputer dan jaringan host yang sama; bukan isolasi jaringan otomatis dari production. | Dapat menyediakan PostgreSQL/path Linux terpisah jika kelak disiapkan; belum tersedia. Mount Windows dapat membagikan file sehingga harus dihindari/dibatasi. | Egress tetap mengikuti jaringan host kecuali dibatasi. WSL2 sendiri bukan firewall deny-by-default dan tidak mencegah URL prod. | Secara teknis cocok untuk stack Node dan browser, tetapi E2E masih memerlukan runner. | Berbagi 4 GB RAM/2 core; menambah overhead VM dan kompleksitas. | Bukan opsi saat ini; pemasangan saja tidak memenuhi Stage 3G-S1. |
| Docker lokal | Tidak ada biaya VPS baru, tetapi Docker tidak tersedia. | Isolasi container dapat mengisolasi proses/filesystem sebagian, tidak otomatis memisahkan host/network atau mencegah egress/akses production. | Volume dan jaringan dapat dibuat terpisah bila dikonfigurasi dengan benar; belum ada file Compose/image/database test. Volume bind dapat tanpa sengaja menunjuk folder bersama. | Default Docker network umumnya tetap memiliki egress; perlu policy host/network eksplisit. Tidak ada bukti kebijakan tersebut di komputer ini. | Dapat menjalankan PostgreSQL dan app/test runner, tetapi setup belum ada. Browser E2E perlu runner/browser tersendiri atau integrasi host. | Image/container menambah overhead disk/RAM; terbatas oleh hardware. Butuh konfigurasi dan lifecycle tambahan. | Tidak tersedia; bukan solusi tanpa kerja/pemasangan dan tidak otomatis memenuhi egress isolation. |
| Windows lokal tanpa Docker/WSL2 | Tidak perlu tool virtualisasi baru atau layanan berbayar. | Tetap menggunakan host fisik terpisah dari VPS, tetapi semua proses berada dalam host Windows yang sama dan network aktif. | Bisa memakai direktori lokal terpisah; DB yang ada belum boleh diasumsikan aman. Pemisahan database dalam cluster yang sama hanya logical isolation dan menambah risiko jika target/env salah. | Firewall saat ini tidak deny egress; dapat menjangkau jaringan/provider sesuai policy yang berlaku. Vars inherited/default localhost menambah risiko salah arah. | Ini adalah pendekatan aktual yang tersedia untuk Node stack; browser bisa digunakan kemudian, tetapi tidak ada E2E runner. | Paling sedikit overhead tambahan dari WSL/Docker; resource tetap sangat terbatas untuk stack penuh. | Opsi lokal yang paling mudah, namun hanya kandidat bersyarat. Keterbatasan firewall dan runtime guard tetap blocker. |

## 4. Analisis database dan storage

### Database

- Database produksi berada di VPS menurut konteks yang diberikan; PostgreSQL lokal pada komputer Windows secara fisik berada di host berbeda. Ini merupakan pemisahan mesin yang berguna, tetapi **belum** membuktikan target test lokal, status cluster, pemisahan jaringan, atau ketiadaan akses production.
- Server PostgreSQL lokal v18.6 sudah running otomatis. Audit tidak membuka database, tidak memastikan apakah ada database/role test, tidak memeriksa listen address, dan tidak menguji konektivitas.
- Source Express/Next/seed bergantung pada `DATABASE_URL`, tanpa test-mode guard atau verifikasi identitas database. Adapter hanya memastikan variabel ada, bukan memastikan DB adalah test.
- `npm run dev` bukan bukti target aman: Express memuat `.env` melalui dotenv, Next mengonsumsi environment, dan launcher menyebarkan seluruh environment parent. Nilai-nilai tersebut sengaja tidak diperiksa. Perintah migrate/seed/push/status dapat berinteraksi dengan target DB dan karenanya tidak dijalankan.
- Gunakan database dan role khusus test pada instance/cluster lokal yang targetnya dapat diverifikasi secara independen. Jangan menyimpulkan aman hanya dari nama `test`, localhost, port, atau keberadaan server lokal. Jangan pernah mengisi environment test dengan credential production.

### Upload dan storage

- Default storage pengguna adalah filesystem proyek (`uploads/` dan `private-uploads/`); production menggunakan filesystem lokal VPS menurut konteks dan desain PM2. Binary production tidak boleh disalin atau dipakai.
- Untuk kandidat lokal, kedua variabel path perlu diset eksplisit ke direktori test yang berbeda dan tidak berbagi folder, junction, symlink, backup, atau mount dengan production. Struktur publik dan privat harus tetap berbeda; `uploads` publik bukan tempat menyimpan file sensitif.
- Data DB test harus merujuk hanya pada file sintetis yang dibuat khusus test. Menyalin DB metadata tanpa file atau sebaliknya dapat menghasilkan broken references. Jangan memakai poster, bukti transfer, dokumen peserta, atau audio production.
- Tidak ada Object Storage atau S3 dependency yang terbukti diperlukan dari manifest/source. Ini bukan bukti bahwa tidak ada layanan di luar repository; konfigurasi aktif tidak diperiksa.

## 5. Pembatasan egress dan API routing

### Status host saat ini

- Windows Firewall Public profile aktif, tetapi default outbound action berstatus `NotConfigured`; Domain dan Private profiles tidak aktif. Ini **bukan bukti network deny-by-default**. Effective block rules, policy organisasi, router, DNS, VPN, proxy, dan jalur ke provider/VPS tidak diaudit sepenuhnya.
- Tidak ada firewall rule yang diubah dan tidak ada probe jaringan dilakukan. Karena batasan ini, tidak dapat dinyatakan bahwa koneksi ke production, staging, payment, email, WhatsApp, atau OAuth saat ini diblokir.

### Risiko routing yang terlihat dari source

- Vite `API_TARGET` default ke `http://localhost:3000`.
- Next shared rewrites `API_TARGET` default ke `http://127.0.0.1:3000`.
- Handler Next server-side memilih `BACKEND_INTERNAL_URL`/`API_TARGET`, tetapi beragam handler memiliki fallback localhost; tidak semua memakai urutan env yang sama.
- `lib/express-auth.ts` mempunyai fallback localhost; dev proxy menyusun Express, Next, Vite melalui environment/default.
- `scripts/dev-single.cjs` menurunkan seluruh `process.env` kepada semua child process. Ini dapat membawa target/credential yang tidak dimaksud ke proses development.
- URL OAuth/callback, webhook URL publik, dan integrasi provider harus turut ditinjau. Beberapa callback/default source dapat mengarah ke domain aplikasi/production jika tidak diatur khusus.

Karena itu pengamanan test memerlukan launcher/kontrak konfigurasi tersendiri yang membangun allowlisted environment baru, memvalidasi semua API/proxy/redirect/backend target sebelum startup, menolak fallback, serta memiliki egress restriction yang terverifikasi pada host/network. Mengosongkan credential provider mengurangi risiko, tetapi tidak setara dengan pemblokiran network.

## 6. Kesesuaian dengan Stage 3G-S dan Stage 3G-S1

| Persyaratan | Status | Alasan |
|---|---|---|
| Infrastructure isolation | **PARTIALLY MET** | Laptop secara fisik berbeda dari production VPS berdasarkan konteks. Staging, route/peering, shared network, dan boundary control belum dibuktikan. |
| Database isolation | **PARTIALLY MET / UNKNOWN target** | Local PostgreSQL 18.6 tersedia pada host berbeda, tetapi database/cluster khusus test tidak diverifikasi. Source tidak mengikat koneksi ke DB test. |
| Runtime guard fail-closed | **NOT MET** | Tidak ditemukan `TEST_RUNTIME_MODE`, identity allowlist, guard Prisma/startup, atau launcher isolasi. Launcher dev mewarisi env dan fallback localhost. |
| Synthetic fixture | **PARTIALLY MET** | Unit tests/mocks in-memory tersedia. Seed bukan fixture run-scoped yang terbukti sintetis dan memiliki akun default domain aplikasi; tidak ada setup fixture DB khusus test yang dikonfirmasi. |
| Network/egress isolation | **NOT MET / UNKNOWN outside host** | Windows tidak menunjukkan outbound deny-by-default pada snapshot; policy/router/network luar tidak diperiksa. Provider aktif di source. |
| Runtime parity Vite dan Next pada Express sama | **PARTIALLY MET** | Source dan script dev dapat menjalankan ketiganya/proxy, namun belum dibuktikan kedua frontend menggunakan satu Express test dan satu DB/storage test. |
| Browser E2E | **PARTIALLY MET** | Browser tersedia, tetapi framework/script E2E tidak ditemukan dan E2E tidak dijalankan. |
| Role dan financial access tanpa mengubah policy | **PARTIALLY MET** | Ada unit/authorization tests yang mencakup area akses; belum ada fixture/login browser test isolated untuk parity dan role. Tidak ada perubahan policy yang diusulkan atau dilakukan. |
| Storage test terpisah | **UNKNOWN / belum dikonfigurasi** | Path dapat diatur, tetapi nilai aktif tidak dibaca dan tidak ada direktori test yang diverifikasi. Production upload tidak boleh dipakai/disalin. |

Arsitektur lokal dapat mendukung beberapa bagian rencana Stage 3G-S, tetapi pada keadaan saat audit **belum memenuhi acceptance criteria fail-closed Stage 3G-S1**.

## 7. Risiko dan keterbatasan

1. **Salah target DB:** adapter tidak memverifikasi identitas DB; startup dapat memakai nilai yang diwariskan atau dimuat dari konfigurasi lokal.
2. **Launcher development bukan isolasi:** child processes mewarisi parent environment; fallback target localhost mungkin menunjuk proses yang tidak sesuai.
3. **Egress belum dibatasi:** source menyertakan jalur payment, WhatsApp, OAuth, email, dan webhook/provider lain; firewall snapshot tidak membuktikan default outbound deny.
4. **PostgreSQL lokal sudah berjalan:** target dan isi tidak diketahui. Menggunakan service ini tanpa pemeriksaan terpisah dapat berisiko terhadap database personal lain, walaupun bukan production VPS.
5. **Tidak ada staging isolation evidence:** informasi production menyebut satu VPS, tetapi hubungan/keberadaan staging tidak dibuktikan melalui inspeksi operator.
6. **Keterbatasan resource:** 2 core dan sekitar 0.81 GiB RAM available pada saat snapshot memberi headroom tipis untuk Express, Vite, Next, PostgreSQL, browser, dan E2E sekaligus. Build/test penuh dapat lambat, gagal karena memori, atau mengganggu pekerjaan lain.
7. **Seed bukan disposable fixture siap pakai:** seed dapat menulis akun DB dan berisi default identitas berdomain aplikasi; tanpa target test dan review, jangan dijalankan.
8. **E2E runner belum tersedia:** browser terpasang saja tidak menyediakan browser automation atau baseline test.
9. **Observasi read-only terbatas:** tidak ada pemeriksaan `.env`, database contents, Windows effective rule inventory, DNS/routes/proxy, proses aplikasi aktif selain status PostgreSQL service, atau network connection. Karena itu beberapa aspek tetap UNKNOWN.

## 8. Opsi paling layak tanpa biaya tambahan

**Kandidat terbaik adalah Windows lokal langsung**, karena Node.js v24, npm, browser, PostgreSQL server/client sudah ada, disk C memiliki ruang kosong, dan komputer secara fisik terpisah dari production VPS. Kandidat ini lebih ringan daripada menambah virtualisasi pada hardware 4 GB/2-core.

Namun ini adalah rekomendasi kelayakan awal, **bukan persetujuan untuk menjalankan aplikasi/test**. PostgreSQL yang berjalan belum diverifikasi sebagai test database; firewall tidak membuktikan egress deny; source belum mempunyai runtime guard; dan launcher dev tidak menyaring environment. Penggunaan runtime baru layak dipertimbangkan setelah pemilik/operator menyetujui hardening lokal serta target/resource test yang spesifik.

WSL2 dan Docker bukan opsi yang tersedia pada snapshot ini. Mengaktifkan atau memasangnya akan berada di luar audit dan tidak otomatis menyelesaikan network egress maupun salah-target configuration.

## 9. Persyaratan sebelum runtime testing dipertimbangkan

1. Persetujuan eksplisit pemilik/operator untuk komputer dan waktu test, dengan konfirmasi batas network terhadap production serta staging.
2. Database lokal khusus test yang identitas/instance-nya terverifikasi, credential khusus test, dan tidak ada production credential. Jangan gunakan service/database lokal yang belum teridentifikasi.
3. Konfigurasi runtime test eksplisit; fail closed sebelum client Prisma dibuat atau port listen bila mode, DB identity, API targets, atau run identity tidak cocok.
4. Jangan memuat `.env` generik atau mewarisi `process.env` mentah. Semua URL, proxy, rewrite, auth fetch, websocket, redirect, callback, payment webhook, dan port harus allowlisted ke stack test.
5. Path `UPLOAD_DIR` dan `PRIVATE_UPLOAD_DIR` absolut dan terpisah khusus test; verifikasi tidak ada junction/symlink/mount/shared path menuju production. Gunakan hanya file sintetik.
6. Provider payment, OAuth, SMTP/email, WhatsApp/Fonnte dinonaktifkan kecuali provider sandbox terpisah disetujui; egress perlu diblokir atau dibatasi oleh policy yang terverifikasi, bukan diasumsikan dari localhost.
7. Fixture sintetis baru (akun ADMIN/TEAM/TIM_REKAP, event, registration, data finance sintetis) pada DB test; review seed terpisah sebelum digunakan. Tidak menyalin DB/file/backup production.
8. Rencana resource untuk 4 GB RAM/2 core: jalankan hanya komponen yang diperlukan, periksa headroom, dan jangan berasumsi build + browser E2E gabungan stabil. Jadwalkan pekerjaan agar tidak mengganggu host.
9. Framework browser E2E dan konfigurasi runner yang disetujui (belum ada di repo); pemasangan dependency/tool membutuhkan persetujuan implementasi tersendiri.
10. Bukti non-secret tentang egress/network policy, database identity, lokasi storage, owner, TTL, dan prosedur penghentian/cleanup yang tidak menyentuh production.

## 10. Status Git, rekomendasi, dan kesimpulan Gate 1E

- **Sebelum audit:** branch `audit/master-repository`; HEAD `78801e3f8760a05be8b73da7f6cd8de622d6f84b`; worktree telah berisi 42 modified, 67 deleted, dan 31 untracked. Semua perubahan lokal dipertahankan.
- **Sesudah audit:** branch `audit/master-repository` dan HEAD `78801e3f8760a05be8b73da7f6cd8de622d6f84b` tetap sama; hitungan status tetap 42 modified, 67 deleted, dan 31 untracked. Laporan ini adalah satu-satunya file yang dibuat, di dalam `docs/audit/` yang sudah berstatus untracked sebelum audit (`?? docs/audit/`).
- Tidak ada source, test, konfigurasi, schema, dependency, data, firewall, WSL, Docker, runtime, browser, database, VPS, atau layanan eksternal yang diubah atau diakses. Tidak ada `.env`/secret yang dibaca.

**Kesimpulan:** komputer Windows ini **layak menjadi kandidat** lingkungan testing lokal tanpa biaya VPS tambahan, terutama karena mesin fisiknya berbeda dari VPS production dan tool inti sudah tersedia. Namun komputer ini **belum layak dinyatakan siap atau disetujui untuk runtime testing**: egress belum deny-by-default, database lokal yang berjalan belum dikonfirmasi sebagai test-only, fallback dan environment inheritance masih ada pada launcher/source, staging/network separation belum dibuktikan, dan E2E runner belum terpasang/terkonfigurasi. Gate 1E selesai sebagai evaluasi read-only dengan status **CANDIDATE — NOT APPROVED / NOT READY TO RUN**. Penerapan apa pun memerlukan gate/approval berikutnya; tidak ada implementasi yang dilakukan di audit ini.
