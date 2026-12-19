# Audit Repository Rekap Baris

## Status dan ruang lingkup

Audit ini adalah **pemeriksaan statis terhadap isi repository**, bukan pengujian runtime atau audit terhadap instance produksi. Bukti di bawah berasal dari source code dan konfigurasi yang diperiksa. Istilah status:

- **Terverifikasi melalui kode**: perilaku atau struktur tampak langsung di implementasi.
- **Terindikasi**: disimpulkan dari referensi, routing, atau ketidakadaan implementasi yang ditemukan; perlu konfirmasi tambahan.
- **Perlu pengujian runtime**: tidak dapat dipastikan hanya dengan membaca source.
- **Tidak dapat dipastikan dari repository**: bergantung pada konfigurasi, data, atau layanan eksternal yang tidak ada di repository.

Dokumen ini tidak mengubah aplikasi, konfigurasi, schema, atau database. Worktree saat audit sudah memiliki perubahan pada `README.md` dan `.github/workflows/deploy.yml`; perubahan tersebut bukan bagian dari audit ini dan dipertahankan. Folder `docs/audit/` belum ada sebelum dokumen audit dibuat.

**Cakupan statis yang diperiksa:** konfigurasi dan scripts utama, entry point Express, endpoint Express (106 deklarasi termasuk fallback), route handler Next.js yang ditemukan, sejumlah alur UI Vite/Next, autentikasi/otorisasi, model Prisma, konfigurasi Nginx/PM2, dan daftar test. Pemeriksaan tidak menjalankan aplikasi, test suite, build, migrasi, atau query ke database.

**Batas penyelesaian:** bukti kode dan daftar pemeriksaan lanjutan telah didokumentasikan, tetapi audit ini **tidak menyatakan seluruh perilaku terverifikasi**. Penggunaan setiap endpoint oleh client, konfigurasi produksi aktual, isi database, dan hasil integrasi layanan eksternal memerlukan verifikasi runtime/operasional. Untuk detail endpoint lihat [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md), role lihat [ROLE_PERMISSION_MATRIX.md](./ROLE_PERMISSION_MATRIX.md), fitur lihat [FEATURE_PARITY_MATRIX.md](./FEATURE_PARITY_MATRIX.md), dan schema lihat [DATABASE_AUDIT.md](./DATABASE_AUDIT.md).

## Ringkasan eksekutif

### Kondisi aktual

- **Frontend:** Vite/React masih merupakan SPA operasional utama untuk publik dan dashboard Admin/Organizer/Panitia. Next.js juga memiliki route publik serta portal Peserta/Juri. `package.json` membangun Vite dan Next secara berurutan; Express menyajikan `dist` sebagai fallback. Referensi: [package.json](../../package.json), [backend/server.cjs](../../backend/server.cjs#L6859), [deploy/nginx/rekapbaris.conf](../../deploy/nginx/rekapbaris.conf#L92).
- **Backend:** Express adalah API operasional utama, tetapi sejumlah Next.js Route Handler melakukan akses Prisma dan logika bisnis secara langsung. Hal ini menyimpang dari target Express sebagai satu-satunya sumber business logic/otorisasi.
- **Database:** PostgreSQL/Prisma memiliki model aktif dan legacy paralel untuk scoring serta transaksi. Repository tidak membuktikan model mana yang masih berisi data produksi.
- **Role:** Prisma mendeklarasikan sembilan enum role/alias, bukan tepat tujuh role target. Backend memetakan sebagian alias melalui helper. Super Admin bukan nilai role terpisah; identifikasi Super Admin dilakukan lewat username/email dan terutama menambah hak hapus akun.
- **API:** ada 106 deklarasi route Express di `backend/server.cjs` dan route handlers Next. Nginx hanya mengarahkan `/api/auth/*` (dengan sejumlah exception) dan `/api/participant/*` ke Next; route Next lain jatuh ke Express. Route UI `/juri/*` juga tidak memiliki location Nginx khusus dan jatuh ke frontend Vite.
- **Deployment:** PM2 menjalankan Next dan Express terpisah, sementara Nginx mengarahkan fallback `/` ke Express. Script production build menjalankan Vite dan Next. Ini adalah arsitektur transisi, bukan Next.js-only.

### Temuan utama berprioritas

| ID | Prioritas | Temuan dan bukti | Dampak / rekomendasi |
|---|---|---|---|
| RB-P1-01 | P1 | `requireAdminOrOwnedEvent` mengizinkan Admin **atau pemilik Organizer**; handler `PUT /api/admin/events/:id/ticket-config` menerima `price`, dan UI mengaktifkan harga saat `organizerMode` true. [backend/server.cjs](../../backend/server.cjs#L371), [backend/server.cjs](../../backend/server.cjs#L6286), [TicketingConfigCard.jsx](../../src/components/TicketingConfigCard.jsx#L8) | Bertentangan dengan batas harga tiket target. Pisahkan mutasi harga dari mutasi nama/kuota/status di backend; jangan mengandalkan UI. |
| RB-P1-02 | P1 | Himpunan permission staf backend tidak memiliki `participant-config`; `requireStaffOrOwnedEvent` memakai `score-edit` sebagai izin umum kecuali route ranking. Endpoint tier, Grand Final, nomor dan rekap menggunakan helper tersebut. [backend/server.cjs](../../backend/server.cjs#L339), [backend/server.cjs](../../backend/server.cjs#L5073), [backend/server.cjs](../../backend/server.cjs#L5414) | Panitia dengan `score-edit` dapat melewati pemisahan permission yang diminta. Definisikan dan periksa permission per endpoint. |
| RB-P1-03 | P1 | Working tree kini memiliki location Nginx `/juri/` dan `/api/juri/` ke Next; `app/api/juri/score` mem-proxy ke Express. Dev/prod deployment aktif belum diuji. [rekapbaris.conf](../../deploy/nginx/rekapbaris.conf), [route.ts](../../app/api/juri/score/route.ts) | Routing sudah disiapkan secara lokal; verifikasi konfigurasi Nginx live dan dev proxy sebelum menyatakan portal Juri beroperasi di semua entry point. |
| RB-P1-04 | P1 | Lifecycle submission individual kini tersedia melalui helper backend, model Prisma, migration baru, dan regression tests. Migration belum diterapkan ke database; jangan mengasumsikan penyimpanan submission aktif di produksi. [judge-score-submissions.cjs](../../backend/judge-score-submissions.cjs), [schema.prisma](../../prisma/schema.prisma), [judge-score-submissions.test.cjs](../../tests/judge-score-submissions.test.cjs) | Kode dan 9 regression tests tersedia; review kompatibilitas lalu minta persetujuan terpisah sebelum menerapkan migration. Perubahan data produksi belum diverifikasi. |
| RB-P1-05 | P1 | Enum role memiliki sembilan nilai/alias (`ADMIN`, `TEAM`, `EVENT_STAFF`, `ORGANIZER`, `PARTICIPANT`, `PESERTA`, `PENYELENGGARA`, `DEWAN_JURI`, `TIM_REKAP`). [schema.prisma](../../prisma/schema.prisma#L11) | Ada lebih dari tujuh role konseptual dan pemetaan Admin/Super Admin tidak eksplisit di enum. Normalisasi role perlu menjadi keputusan migrasi terkontrol, bukan perubahan audit ini. |
| RB-P1-06 | P1 | Next API Juri scoring, pendaftaran Peserta, verifikasi kwitansi, dan dashboard Juri menggunakan Express. `/api/payments/webhook` tetap mempertahankan implementasi lama berbasis Prisma `Transaction`/`Order`; endpoint Express aktif `/api/payments/midtrans/notification` memproses model `Payment`. Legacy checkout/webhook terpisah ditemukan di `routes/payment.js` dan `controllers/midtrans-notification.js`, tetapi modul tersebut tidak tampak dipasang pada entrypoint aktif. [app/api/payments/webhook/route.ts](../../app/api/payments/webhook/route.ts), [backend/server.cjs](../../backend/server.cjs#L4722), [routes/payment.js](../../routes/payment.js), [controllers/midtrans-notification.js](../../controllers/midtrans-notification.js) | Kontrak legacy dan aktif tidak terbukti setara. Provider URL aktif tidak tersedia; jangan gabungkan atau alihkan sebelum verifikasi konfigurasi dan rencana kompatibilitas. |
| RB-P2-01 | P2 | `dev-proxy.cjs` mengarahkan path auth exact seperti `/api/auth/login` ke Next, sementara Nginx mengarahkannya ke Express; Next `[...nextauth]` hanya mengekspor handler NextAuth. [dev-proxy.cjs](../../scripts/dev-proxy.cjs#L12), [route.ts](../../app/api/auth/%5B...nextauth%5D/route.ts#L1), [rekapbaris.conf](../../deploy/nginx/rekapbaris.conf#L159) | Dev satu-port dan production berbeda untuk endpoint auth legacy. Uji login/register/reset pada kedua entry point; jangan menganggap smoke test satu lingkungan mewakili lainnya. |
| RB-P2-02 | P2 | Nginx mengarahkan `/api/account/*`, `/api/juri/*`, dan `/api/participant/*` ke Next. `/api/scoring/submit` dan `/api/payments/webhook` jatuh ke Express; Express tidak mendeklarasikan kedua route tersebut, sedangkan callback pembayaran aktif yang ditemukan adalah `/api/payments/midtrans/notification`. [rekapbaris.conf](../../deploy/nginx/rekapbaris.conf), [backend/server.cjs](../../backend/server.cjs#L4722), [README.md](../../README.md#L1674) | Verifikasi provider URL sebelum memindahkan callback legacy; route legacy Next tidak terjangkau melalui domain selama fallback Nginx mengirim API ke Express. |
| RB-P2-03 | P2 | `/events` Next kini memakai `EventsPage` sumber yang membaca daftar dari API; detail event Next juga memuat data melalui API. [app/events/page.jsx](../../app/events/page.jsx), [src/views/EventsPage.jsx](../../src/views/EventsPage.jsx), [app/events/%5BeventId%5D/EventDetails.jsx](../../app/events/%5BeventId%5D/EventDetails.jsx) | Data statis awal sudah diganti pada working tree; verifikasi API, navigasi, kuota, autentikasi dan pendaftaran saat runtime sebelum menutup parity. |
| RB-P2-04 | P2 | Laporan yang terlihat menjumlahkan amount pembayaran `SETTLED`; schema tidak memiliki nilai fee/potongan atau refund amount terpisah. [backend/server.cjs](../../backend/server.cjs#L6395), [schema.prisma](../../prisma/schema.prisma#L463) | Laporan Opsi C (gross, biaya, refund, net) belum dapat dihitung dengan jelas dari model yang diperiksa; definisi akuntansi dan sumber data harus disepakati. |
| RB-P2-05 | P2 | Terdapat model `Payment` dan model `Transaction`/`Order` paralel; file `routes/payment.js`, `routes/scoring.js`, controller terkait tidak terdaftar pada entry server aktif berdasarkan pencarian import. [server.js](../../server.js), [backend/server.cjs](../../backend/server.cjs), [schema.prisma](../../prisma/schema.prisma#L463) | Risiko implementasi dormant/legacy disalahgunakan atau salah dikira aktif. Jangan menganggapnya kerentanan live; tandai sebagai legacy dan verifikasi rute aktif. |
| RB-P2-06 | P2 | Super Admin/Admin memakai role `ADMIN`; `isSuperAdminUser` membedakan identitas dan mengisi `canDeleteUsers`. Dashboard Admin dan Super Admin pada Vite tampak shared. [super-admin.cjs](../../backend/super-admin.cjs#L1), [backend/server.cjs](../../backend/server.cjs#L296), [src/App.jsx](../../src/App.jsx#L2503) | UI/navigasi dan pembatasan kewenangan belum terbukti terpisah sepenuhnya sesuai target. |

Tidak ada temuan P0 yang dapat dipastikan dari bukti statis yang ditinjau. Ini **bukan** pernyataan bahwa aplikasi bebas kerentanan.

## Arsitektur dan alur data

### Frontend dan deployment

`package.json` menyediakan scripts Vite, Next, Express, dan `build` yang menjalankan build Vite lalu Next. PM2 mengelola proses Next port 3001 dan Express port 3000 ([ecosystem.config.js](../../ecosystem.config.js)). Nginx memetakan beberapa page/API ke Next, sementara `location /` menuju Express; Express menyajikan `public` dan `dist` lalu fallback SPA. Dengan demikian, Next bukan satu-satunya frontend pada konfigurasi yang diperiksa.

`scripts/dev-single.cjs` menjalankan Express, Vite, Next dan proxy satu-port. Pemilihan target di `scripts/dev-proxy.cjs` tidak sepenuhnya sama dengan Nginx. URL permukaan harus diuji di dev satu-port dan production.

### Backend dan database

Express aktif berada di `backend/server.cjs`; `server.js` menjadi wrapper. Request API Express berakhir pada operasi Prisma. Next memiliki handler API yang sebagian melakukan Prisma langsung, sehingga alur Next→database berjalan di luar backend Express. Skema lengkap beserta model legacy/relasi tersedia di [DATABASE_AUDIT.md](./DATABASE_AUDIT.md).

### Authentication/security yang terlihat

- Express memakai JWT dalam cookie `httpOnly`, `sameSite=lax`, dengan `authVersion`, pemeriksaan status akun dan issuer di `requireAuth` ([backend/server.cjs](../../backend/server.cjs#L300)).
- Login/reset memiliki rate limiter dan validasi schema; reset password menyimpan hash token dan menaikkan `authVersion` ([backend/server.cjs](../../backend/server.cjs#L559), [backend/server.cjs](../../backend/server.cjs#L604)).
- NextAuth memakai strategi JWT dengan shared session token dan mengecek status/versi akun; role masih berasal dari enum yang sama ([auth.ts](../../auth.ts#L18)).
- Beberapa endpoint Next tidak dilewatkan ke Next oleh konfigurasi reverse proxy; penilaian auth code tanpa mengecek jalur network produksi tidak cukup untuk menyatakan endpoint dapat dipakai.
- Penggunaan secret dan layanan eksternal aktual tidak diperiksa. Isi `.env` tidak dibaca atau disalin.

## Feature parity dan role

Matriks lengkap dan status A–E terdapat di [FEATURE_PARITY_MATRIX.md](./FEATURE_PARITY_MATRIX.md). Kesimpulan per role:

- **Super Admin:** tidak terpisah sebagai enum role; ada pemeriksaan identitas khusus untuk penghapusan akun. Belum ditemukan bukti dashboard/navigasi terpisah penuh.
- **Admin:** API staff mencakup user, event, scoring, judge assignments, transaksi dan katalog. `requireStaff` juga memasukkan `TEAM`/`TIM_REKAP`, sehingga cakupan tidak sama dengan istilah Admin target.
- **Organizer:** event milik sendiri difilter/ownership-check di sejumlah endpoint. Namun Organizer dapat mengubah harga tiket melalui endpoint ticket config; sejumlah ringkasan finansial hanya tersedia pada route staff.
- **Panitia:** akses berbasis `EventStaffAccess` dan permission string, tetapi tidak ada `participant-config`; score-edit mencakup lebih dari pengeditan skor.
- **Juri:** ada assignment/category checks pada alur scoring yang ditinjau; final lock yang terlihat adalah lock tier, bukan kunci final per penilaian.
- **Peserta:** portal Next dan route API `/api/participant/*` tersedia; Express/Vite juga memiliki alur registrasi/roster/proof. Kesetaraan fitur dan file upload perlu diuji end-to-end.
- **Pengunjung:** Vite memiliki event/voting/ticket/merch/result; Next memiliki route serupa, beberapa statis atau tidak terhubung. FAQ/Kebijakan/Kontak tidak dapat dipastikan sebagai satu alur Next parity dari daftar page yang ditemukan.

Matriks izin per role dan batas API terdapat di [ROLE_PERMISSION_MATRIX.md](./ROLE_PERMISSION_MATRIX.md).

## Modul bisnis dan status integrasi

| Modul | Bukti implementasi | Status statis / gap utama |
|---|---|---|
| Authentication/recovery | Express register/login/OAuth/reset; NextAuth credentials/Google; shared cookie/token | **B:** dua implementasi auth dan dev/prod proxy berbeda; uji sesi lintas server dan seluruh alur. |
| Event & registration | Express event CRUD, registration, roster, upload, status; Next participant routes | **B:** dua jalur; cek kepemilikan dan kesetaraan payload/runtime. |
| Scoring configuration | Prisma criteria/formats dan Express admin scoring routes | **B:** role staff dan Organizer memerlukan verifikasi granular; backend permission Panitia terlalu umum. |
| Judge management/scoring | assignment event/category dan Juri score endpoints di Express/Next | **B:** route Juri Next tidak diarahkan di Nginx; final lock/perubahan individual belum sesuai bukti target. |
| Score correction/audit | `ScoringAuditLog` menyimpan field, old/new, actor | **B/D:** audit trail umum ada; alasan koreksi khusus dan mekanisme Admin-only tidak terbukti. |
| Leaderboard/public results | `/api/results`, admin ranking/publication, Vite result view | **B:** visibility, cache invalidation, dan public data release perlu runtime test. |
| E-Voting | public Express checkout, event vote config, `Payment` rows | **B:** callback, refund and financial reconciliation unverified; Next duplicate route paths need routing validation. |
| E-Ticketing | ticket config, checkout, QR, scan, Midtrans callback | **B:** harga Organizer salah batas; ticket scan authorization/race behavior perlu runtime test. |
| Merchandise | catalog/order/payment API + Vite; Next `/merch` present | **B/C:** Next parity tidak terbukti dan transaksi menggunakan model paralel. |
| Keuangan | aggregate payment summaries dan admin payment list | **D:** komponen Opsi C tidak tersimpan terpisah; belum ada basis audit net revenue lengkap. |
| Notification | WhatsApp helpers, email/notification callback code | **C:** delivery provider, retries, secrets dan status aktual tidak dapat dipastikan tanpa runtime. |
| Audit logs | scoring audit model/log writes | **B:** tidak membuktikan audit menyeluruh untuk user, transaksi, izin, maupun koreksi. |
| Upload | multer/raw upload Express serta private profile upload Next | **B:** validasi berbeda antar-lajur; storage, file signatures, retention dan deployment volume perlu verifikasi. |

## Audit keuangan — Opsi C

Target laporan: **pemasukan kotor – total biaya/potongan – refund = pemasukan bersih**. Implementasi yang ditinjau mencatat nominal transaksi dan status; `PaymentStatus` menyediakan `REFUNDED`, tetapi tidak ditemukan amount refund/fee/commission tersendiri pada model `Payment`. Aggregate admin menjumlahkan amount `SETTLED`, bukan komponen Opsi C lengkap.

Tidak dapat dipastikan dari repository:

1. Apakah nilai `Payment.amount` selalu gross yang dibayar pelanggan atau sudah net.
2. Siapa menanggung biaya gateway dan apakah biaya dicatat di tempat lain.
3. Apakah refund penuh/sebagian ditangani provider dan dicatat terpisah.
4. Apakah model `Transaction` legacy menyimpan transaksi yang sama atau batch data lama.
5. Apakah ringkasan Organizer telah difilter per event dan apakah data individual tersembunyi di seluruh endpoint/UI.

Rekomendasi audit lanjutan: tetapkan kamus akun dan aturan status, telusuri semua callback Midtrans dan rekonsiliasi provider, lalu uji agregat per event melawan transaksi sampel yang sudah dianonimkan. Jangan menyimpulkan net revenue dari jumlah settled sekarang.

## Rekomendasi migrasi menuju target

1. **Fondasi Next.js dan Express:** tetapkan satu kontrak sesi, ownership/permission helper server-side, kontrak API, routing Nginx/dev yang identik, logging dan error shape. Pertahankan Express sebagai sumber business logic; route Next menjadi proxy tipis.
2. **Super Admin dan Admin:** definisikan tujuh role target dan kebijakan Super Admin/Admin terpisah; pisahkan dashboard/sidebar dan endpoint global vs event-scoped. Kriteria: negative authorization tests untuk setiap operasi lintas tenant.
3. **Organizer dan Panitia:** migrasikan operasional event ke Next, tambah permission terpisah (`registrations`, `registration-scanner`, `score-edit`, `participant-config`, `leaderboard`, `ticket-scanner`) dan validasi backend per action. Terapkan batas harga tiket dan finansial.
4. **Juri dan Scoring:** arahkan halaman/API Juri Next secara eksplisit; tambahkan status submit-final, lock immutability, koreksi Admin yang memerlukan alasan, audit before/after/actor/time. Uji concurrency dan role boundaries.
5. **Peserta dan Pengunjung:** portalkan fitur Vite wajib ke Next, ganti data demo dengan Express API, dan uji seluruh upload, registrasi, history, ticket/voting/merch serta URL publik. Jangan mempertahankan dua portal peserta.
6. **Transaksi dan Keuangan:** konsolidasikan sumber transaksi, definisikan gross/fee/refund/net, ownership agregat Organizer, transaksi detail Admin/Super Admin; rekonsiliasi dengan gateway.
7. **Verifikasi dan pensiunkan Vite:** parity test, route/API contract test, regression dan acceptance per role; observasi deployment paralel. Vite hanya dipensiunkan setelah setiap fitur wajib pindah dan lulus verifikasi.

**Jangan hapus atau nonaktifkan** frontend Vite, endpoint yang belum dipetakan pemanggilnya, model legacy, atau route handler Next sebelum call-site, data, webhook provider, dan rollback path diperiksa serta migrasi disetujui.

## Pengujian lanjutan wajib

- Jalankan test suite yang mencakup semua 24 file test yang ditemukan, bukan hanya script `test:auth` (yang memilih subset).
- Build Vite+Next dan verifikasi startup/healthcheck proses Express+Next; uji Nginx route matrix pada staging.
- Uji auth session lintas frontend, login/reset/OAuth, role/permission denial, IDOR lintas Organizer/event, file upload, dan direct API tanpa UI.
- Uji final score lock, correction reason/audit, duplicate webhook, partial/full refund, tiket double scan, quota race, dan laporan transaksi.
- Verifikasi DB migration status/schema drift dan data reconciliation pada salinan aman, tanpa menjalankan migrasi dari audit ini.
- Konfirmasi provider Midtrans/WhatsApp/email, environment configuration dan backup/restore melalui prosedur operasional (tanpa membagikan secret).

## Bagian yang belum dapat dipastikan

- Perilaku produksi sesungguhnya, status service, konfigurasi live Nginx/PM2, DNS, secrets, payment callbacks, rate-limit store dan storage mount.
- Data aktif di PostgreSQL, data legacy, constraint yang benar-benar diterapkan, dan migrasi yang pernah dieksekusi.
- Pemanggil runtime untuk setiap route API dan dampak seluruh file orphan.
- Responsive behavior dan aksesibilitas visual di device/browser target.
- Hasil test/build saat audit ini: tidak dijalankan agar audit tetap read-only dan tanpa efek samping.

## Dokumen audit yang dibuat

1. `MASTER_REPOSITORY_AUDIT.md`
2. `FEATURE_PARITY_MATRIX.md`
3. `API_ENDPOINT_MATRIX.md`
4. `ROLE_PERMISSION_MATRIX.md`
5. `DATABASE_AUDIT.md`
