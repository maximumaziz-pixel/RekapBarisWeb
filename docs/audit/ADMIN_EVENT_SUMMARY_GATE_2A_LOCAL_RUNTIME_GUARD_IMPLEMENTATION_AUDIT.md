# Gate 2A — Audit Rencana Implementasi Local Runtime Guard

## Executive summary

**Keputusan: NOT READY untuk implementasi runtime guard/launcher atau menjalankan parity test.**

Repository menyediakan cara menjalankan Express, Next.js, Vite, dan proxy development, tetapi jalur tersebut bukan batas keamanan testing:

- Prisma dibuat pada Express, Next.js, dan seed; semua memakai adapter bersama yang mengambil `DATABASE_URL` dari environment tanpa memverifikasi identitas database.
- Launcher development meneruskan `process.env` ke child process, memuat `.env` pada jalur tertentu, dan memakai fallback localhost untuk beberapa target.
- Vite dan Next memiliki konfigurasi proxy/rewrite yang berbeda; helper Next memiliki beberapa variasi target/fallback. Next Admin Dashboard meminta ringkasan melalui `/api/admin/events/:id/summary`, tetapi rewrite eksplisit untuk `/api/admin/*` tidak ditemukan pada `next.config.mjs` yang diperiksa. Alur aktual tidak diuji.
- Express `/api/health` menjalankan query database; health check tersebut bukan endpoint identitas test non-DB.
- Source masih memiliki integrasi Midtrans, Google OAuth, email, WhatsApp/Fonnte, dan URL eksternal. Environment allowlist saja tidak dapat membuktikan egress diblokir.
- Bukti Gate 1A–1E menyatakan identitas database test, staging/network boundary, credential test, egress deny, storage test, fixture, dan E2E runner belum terbukti. PostgreSQL lokal Windows terdeteksi berjalan tetapi target/isi tidak diperiksa; firewall lokal tidak menunjukkan bukti deny-by-default.

Laporan ini hanya menyusun rancangan dan gap. Tidak ada persetujuan untuk implementasi, provisioning, DB access, perubahan firewall, atau runtime test.

## Ruang lingkup dan metode read-only

Audit statis dilakukan pada entry point Express/Next/Prisma, script launcher/proxy, konfigurasi Vite/Next, route API terkait, upload, Socket.IO, redirect/callback, provider, dan laporan lokal sebelumnya, khususnya Gate 1A, 1D, 1E, Stage 3G-S, Stage 3G-R, dan Stage 3G-S1.

- Referensi baris di laporan ini mengarah pada working tree saat audit, bukan menjamin isi tersebut telah di-commit atau aktif di server.
- `.env` dan file credential tidak dibuka; nilai secret, token, password, URL koneksi, private key, dan credential tidak dibaca atau dicatat.
- Tidak ada Next/Vite/Express, Prisma, browser, test, database, migrasi, seed, endpoint, VPS, atau layanan eksternal yang dijalankan/diakses.
- Tidak ada source, konfigurasi, dependency, schema, data, akun, file upload, firewall, WSL, Docker, atau layanan yang diubah. Satu-satunya file yang dibuat adalah laporan audit ini.

## Fakta dari audit Gate 1A–1E dan Stage 3G

### Terverifikasi dari repository/laporan lokal

- Gate 1A mendapati dokumentasi deployment production dan development lokal, tetapi tidak membuktikan infrastruktur test terpisah.
- Gate 1D mendapati upload Express ke filesystem melalui `UPLOAD_DIR`/`PRIVATE_UPLOAD_DIR`; `/uploads` publik dan berkas privat disajikan melalui route API. Binary produksi tidak boleh digunakan/disalin untuk testing.
- Gate 1E menginventaris Windows 11 Home 64-bit, Node v24.22.0/npm 11.19.1, PostgreSQL service 18.6 **Running**, Chrome/Edge/Firefox tersedia, Docker tidak ditemukan, dan WSL tidak terpasang. PostgreSQL tidak dihubungkan dan target/isi cluster tidak diperiksa.
- Gate 1E mencatat Windows Firewall Public aktif dengan outbound default `NotConfigured`; Domain/Private tidak aktif. Itu bukan bukti egress deny-by-default.
- Dokumen Stage 3G-S menyebut isolasi masih desain; Stage 3G-R berstatus **NOT READY**; Stage 3G-S1 meminta startup fail-closed dan approval terpisah untuk tahap runtime/provisioning.
- Package scripts memuat unit tests Node dan launcher development. Browser automation E2E tidak teridentifikasi di manifest/config yang diperiksa.

### Belum terbukti

Identitas cluster/instance dan role PostgreSQL lokal; environment dan target `.env`; database test-only; target staging; pemisahan network/route/peering; kebijakan egress efektif; credential runtime test; storage path test; akun/event fixture; owner/TTL resource; identitas/health check backend yang tidak menyentuh DB; dan route parity Next/Vite terhadap satu Express test.

### Inferensi terbatas

Komputer Windows secara fisik berbeda dari production VPS berdasarkan konteks Gate 1E, tetapi keadaan tersebut tidak membuktikan bahwa proses lokal tak dapat mengakses production/staging atau provider melalui jaringan. Localhost, nama database `test`, TLS, file env bernama `.env.test`, firewall profile aktif, maupun keberadaan PostgreSQL lokal tidak cukup sebagai bukti isolasi.

## Peta entry point dan koneksi runtime

| Jalur | Bukti pada working tree | Implikasi untuk guard |
|---|---|---|
| Express startup dan Prisma | [server.js](../../server.js#L1) mengimpor backend; [dev-server.js](../../dev-server.js#L1) memberi default port/mode. [backend/server.cjs](../../backend/server.cjs#L75) membuat `PrismaClient` saat modul dimuat, membentuk root/upload path dan membaca konfigurasi auth/provider; [listen](../../backend/server.cjs#L7806) memulai server. | Guard Express harus dieksekusi sebelum import modul yang membuat client, side effect cleanup, atau listen. Tidak cukup dipanggil dari handler setelah startup. Bind host/port juga harus eksplisit dan khusus test. |
| Prisma adapter | [backend/prisma-adapter.cjs](../../backend/prisma-adapter.cjs#L23) mengambil `DATABASE_URL`; tidak mengidentifikasi host/account/instance atau menolak target yang salah. | Sumber koneksi perlu divalidasi sebelum setiap Prisma client dibuat. Kehadiran URL saja tidak cukup. |
| Next Prisma | [lib/prisma.ts](../../lib/prisma.ts#L1) membuat Prisma client untuk Next server handlers melalui adapter yang sama. [app/api/payments/webhook/route.ts](../../app/api/payments/webhook/route.ts#L1) mengimpor Prisma dan memproses webhook langsung. | Direct DB access dari Next tidak memenuhi model satu Express backend. Untuk parity scope, jalur ini harus diblokir/dinonaktifkan atau ditangani melalui desain terpisah yang disetujui; menyamakan `DATABASE_URL` saja tidak membuktikan permintaan melewati Express. |
| Seed/Prisma CLI | [prisma/seed.js](../../prisma/seed.js#L1) memuat dotenv dan membuat client di sekitar line 158; package scripts menyediakan migrate/status/push/seed. | Seed/CLI berada di luar launcher runtime, tetapi tetap jalur DB berisiko. Guard/aturan operasi harus menolak penggunaan di testing kecuali gate terpisah secara eksplisit menyetujui target dan migrasi/fixture. Audit ini tidak menjalankannya. |
| Vite proxy | [vite.config.js](../../vite.config.js#L17) memakai `API_TARGET`, fallback `http://localhost:${PORT || 3000}`, untuk `/api` dan `/socket.io`. | Vite test wajib memakai target backend yang disediakan launcher; fallback dibuang pada mode test. |
| Next rewrite | [next.config.mjs](../../next.config.mjs#L1) membangun rewrites dari `API_TARGET` dengan fallback `127.0.0.1:3000`; daftar route yang terlihat mencakup event, merch, catalog, auth/me, payments. Rewrite `/api/admin/*` tidak terlihat. | Setiap rewrite harus diperiksa saat build/runtime dan dibatasi ke Express test. Routing Ringkasan Event Next perlu dipastikan secara khusus sebelum parity diklaim. |
| Admin Event Summary | Vite memanggil `/admin/events/:id/summary` melalui `api()` pada [src/App.jsx](../../src/App.jsx#L2513); Next memanggil path sepadan melalui `request()` pada [AdminDashboardClient.jsx](../../app/dashboard/AdminDashboardClient.jsx#L163). Express menyediakan route staff-only pada [backend/server.cjs](../../backend/server.cjs#L7285). | Desired parity adalah kedua browser request berakhir di route Express yang sama dan dataset/response yang sama. `next.config.mjs` tidak menunjukkan rewrite admin tersebut; flow belum diuji dan tidak boleh diasumsikan berfungsi. |
| Next helper/fetch server-side | [lib/express-auth.ts](../../lib/express-auth.ts#L21) memakai `BACKEND_INTERNAL_URL`, `API_TARGET`, lalu localhost. Berbagai `app/api/participant/*`, `app/api/account/*`, `app/api/juri/*`, dan [app/api/auth/[...authPath]/route.ts](../../app/api/auth/[...authPath]/route.ts#L8) memakai variasi fallback serupa; [app/juri/dashboard/page.jsx](../../app/juri/dashboard/page.jsx#L14) juga fetch backend langsung. | Buat inventaris target per helper/route. Tidak boleh ada fallback tersembunyi atau satu helper tertinggal di jalur test. |
| Proxy dev | [scripts/dev-proxy.cjs](../../scripts/dev-proxy.cjs#L1) membaca dotenv, membuat tiga URL target dari environment/default, membagi route Next/Express/Vite, dan mengarahkan `/socket.io/` serta `/uploads/` ke Express. [listen](../../scripts/dev-proxy.cjs#L152) tidak menentukan host eksplisit. | Test proxy harus menerima konfigurasi immutable dari launcher, memakai origin allowlist, tidak load dotenv, dan bind loopback secara eksplisit. Uji semua pola dan fallback yang gagal. |
| Child process/environment | [scripts/dev-single.cjs](../../scripts/dev-single.cjs#L14) membangun `childEnv` dari `...process.env` dan `spawn`s service; [scripts/dev-run.cjs](../../scripts/dev-run.cjs#L19) juga mengoper `env: process.env`. [next-dev-launcher.cjs](../../scripts/next-dev-launcher.cjs#L18) menetapkan `NEXTAUTH_URL` berdasarkan dev port bila kosong. | Launcher existing adalah developer convenience, bukan security boundary. Test launcher harus membuat env baru, tanpa parent inheritance dan tanpa launcher dev sebagai parent. |
| Upload | [backend/server.cjs](../../backend/server.cjs#L78) menyelesaikan `UPLOAD_DIR`/`PRIVATE_UPLOAD_DIR`; default ke root proyek. Upload/serve publik berada di [mount `/uploads`](../../backend/server.cjs#L7749); route privat dan Next proxy tercatat di [Gate 1D](./ADMIN_EVENT_SUMMARY_GATE_1D_FILE_STORAGE_AUDIT.md). | Guard perlu path absolut, terisolasi per run, canonical path + pemeriksaan link/mount; tidak menggunakan direktori production/default workspace. `private-uploads` tidak boleh dipasang sebagai static route. |
| Socket.IO | Express membuat Socket.IO server pada [backend/server.cjs](../../backend/server.cjs#L125); browser memakai relative `io()` di [ScoreEntry.jsx](../../app/juri/scoring/[eventId]/[participantId]/ScoreEntry.jsx#L199) dan `/socket.io` di [peserta dashboard](../../app/peserta/dashboard/page.jsx#L69). | Origin/path efektif ditentukan routing browser/proxy. Harus terbukti satu host/origin test dan tidak ada socket ke VPS atau origin lain. |
| Redirect/callback/origin | Express membentuk `APP_URL` dan callback Google di [backend/server.cjs](../../backend/server.cjs#L86); server melakukan OAuth redirects sekitar lines 842–922. QR/callback/webhook juga memakai APP/PUBLIC_APP_URL; [payment webhook](../../app/api/payments/webhook/route.ts#L76) memiliki fallback ke domain aplikasi. | OAuth dan webhook dinonaktifkan untuk parity; URL/callback harus diuji statis untuk host allowlist. Redirect test ke URL yang tidak di-allowlist harus ditolak. |
| Provider/outbound | Midtrans client/config di [backend/server.cjs](../../backend/server.cjs#L273), panggilan Fonnte di [backend/whatsapp.cjs](../../backend/whatsapp.cjs#L1), Google OAuth di Express, serta webhook Next. Email/SMTP juga dikonfigurasi source. | Nonaktifkan permukaan provider pada mode test, tetapi gunakan network egress deny sebagai enforcement independen. Hanya env yang kosong bukan bukti pemblokiran. |
| Health | [backend/server.cjs](../../backend/server.cjs#L461) `/api/health` mengeksekusi `SELECT 1` dan hanya mengembalikan nama service generik. | Health check ini menyentuh DB dan tidak mengidentifikasi instance/run. Jangan gunakan sebelum target DB diverifikasi secara independen; ia bukan bukti bahwa backend adalah test. |

Tabel merangkum jalur utama untuk scope Admin Event Summary dan entry point yang dapat membentuk koneksi. Implementasi guard harus melakukan inventaris ulang seluruh repository dan setiap direct `fetch`, Prisma client, proxy, redirect, Socket.IO, serta spawn sebelum menerima perubahan.

## Rancangan kontrak Runtime Guard

**Prinsip:** validasi dilakukan fail-closed sebelum Prisma client dibuat, child process dimulai, port dibuka, upload directory disentuh, atau provider diinisialisasi. Jika satu bukti wajib tidak tersedia, proses berakhir non-zero dengan pesan aman yang tidak menyertakan nilai secret/URL.

### Attestation dan konfigurasi minimum

1. **Mode dan run** — mode test harus dinyatakan eksplisit; run/resource ID harus terdaftar, berlaku, memiliki owner dan expiry. Mode tidak boleh dipilih secara implisit dari `NODE_ENV`.
2. **Identitas host/environment** — operator memberikan attestation non-secret dan dapat diaudit atas identitas host lokal, trust boundary, serta lingkungan test yang disetujui. Environment/local label saja bukan bukti independen.
3. **Database** — operator/control plane membuktikan provider/account/project/instance/cluster, network identity, lokasi, role dan hak akses. URL disuplai dari secret store test yang disetujui; guard mengikat URL yang dipakai kepada attestation immutable/allowlist tanpa mencetak URL. Nama DB, localhost, port, TLS, maupun URL parsing saja tidak membuktikan physical/network separation.
4. **Tidak ada jalur DB/API alternatif** — semua `PrismaClient`, `pg`, migration/seed CLI, `DIRECT_URL`, URL kedua, dan direct data-access route di Next harus tercatat. Selama parity, akses data aplikasi harus melalui satu Express test backend; direct Next-to-DB route harus ditolak/dinonaktifkan atau ditangani oleh desain yang mendapat approval tersendiri. Jalur yang tidak dapat divalidasi ditolak. Guard berlaku pada seluruh entry point; tidak cukup menempatkannya di satu server.
5. **API dan origin** — `API_TARGET`, `BACKEND_INTERNAL_URL`, Vite proxy, Next rewrites/Route Handlers, Socket.IO, browser origin, callbacks, QR/webhook URL, dan host redirect harus tervalidasi terhadap manifest launcher. Test meminta semua UI memakai satu Express test. Target asing/ambiguous, redirect, DNS answer, proxy, atau fallback tidak diizinkan.
6. **Environment allowlist** — gunakan daftar variabel minimal per proses. Jangan load `.env`/dotenv generik atau mewarisi shell/npm `process.env`. Tolak variabel tak dikenal/duplikat yang dapat mengubah DB, API, callback, provider, upload, TLS, proxy, atau mode. Rahasia tidak pernah masuk browser bundle/log.
7. **Storage** — `UPLOAD_DIR` publik dan `PRIVATE_UPLOAD_DIR` harus berupa path absolut run-scoped pada lokasi yang disetujui. Verifikasi canonical path, tidak mengandung symlink/junction/reparse point atau shared mount, berada di luar storage production, dan privat tidak dapat disajikan static. Jika bukti filesystem/volume tidak tersedia, tolak.
8. **Auth** — `JWT_SECRET`/session secret khusus test dari sumber yang disetujui, terpisah dari production; URL/cookie/origin dibatasi ke test. Akun fixture sintetis saja.
9. **Provider** — Midtrans, Google OAuth, SMTP/email, Fonnte/WhatsApp, webhook dan provider lain yang tidak diperlukan harus dinonaktifkan oleh kontrak/config yang eksplisit. Setiap call path yang tidak bisa dinonaktifkan harus dilindungi egress network.
10. **Network enforcement** — owner/operator membuktikan outbound deny-by-default pada host/jaringan dan allowlist minimum untuk test. Source code/env flag tidak dapat membuktikan atau menggantikan kontrol ini. Tanpa evidence yang cukup dan independen, runtime ditolak.
11. **Bukti/expiry** — konfigurasi/attestation mencantumkan owner, run ID, resource identity non-secret, waktu verifikasi, TTL/expiry, versi source yang disetujui, dan status policy. Kedaluwarsa atau mismatch membatalkan preflight.

### Kriteria reject wajib

Reject sebelum spawn ketika: mode/attestation hilang; identity DB tidak cocok; DB/role/url alternatif ada atau ambigu; target API/origin tidak tepat; route Next tidak dapat dipastikan menuju backend test; upload path bukan run-scoped atau merupakan link/shared path; secret test hilang/production-reused; provider aktif; egress proof tidak tersedia/expired; resolver/proxy/redirect menyimpang; atau versi source/dependency test tidak disetujui.

Guard aplikasi hanya dapat memvalidasi konfigurasi yang diterimanya. Ia tidak dapat sendirian membuktikan bahwa database berada pada cluster/host fisik terpisah, tidak ada route/peering ke prod/staging, credential tidak valid di lingkungan lain, atau egress benar-benar diblokir. Kriteria tersebut memerlukan bukti operator/platform independen.

## Rancangan Test Launcher (belum dibuat)

### Preflight dan startup

1. Baca satu konfigurasi test eksplisit dari sumber yang disetujui; tidak membaca dotenv/file `.env`, shell profile, atau mewarisi parent environment.
2. Bentuk environment bersih untuk launcher/tiap child dari allowlist yang diketik/ditinjau. Sediakan target unik port/origin, DB attestation reference, run ID, secret test, path temp publik/privat, dan flag provider-off; jangan menaruh DB URL/secret di argumen/log.
3. Jalankan pure validation atas mode, attestation/expiry, DB identity and role binding, variabel URL/host, seluruh direct DB entry, route map, ports, auth secret, storage path/link, provider-off, dan external egress evidence. Belum ada filesystem write, spawn, DB connection, DNS/network probe, atau listen pada tahap validasi awal.
4. Jika policy operator menghendaki pemeriksaan runtime tambahan, jalankan hanya setelah approval tersendiri dan setelah credential/target diverifikasi. Jangan gunakan Express `/api/health` sebelum gate DB karena endpoint tersebut melakukan query.
5. Start tepat satu Express test dengan environment dan DB test yang diikat ke run manifest. Bind loopback saja. Startup harus gagal jika target identitas/runtime berbeda.
6. Setelah Express test melaporkan readiness/identity melalui endpoint health khusus yang tidak mengakses database, launcher memeriksa nonce/run ID/origin yang ditetapkan. Jika DB readiness dibutuhkan, lakukan sebagai tahap yang disetujui terpisah setelah identity verification; target mesti sama dengan DB attestation.
7. Start Next dan Vite dengan target tepat Express yang sama. Verifikasi Next rewrites/API routes, browser requests, server-side auth fetch, `/api/admin/events/:id/summary`, Socket.IO, callback/origin, dan file-route routing. Semua request yang menyentuh data harus berakhir pada Express/DB/storage test yang sama; tidak ada akses langsung ke host lain.
8. Jalankan test hanya setelah izin runtime/browser khusus diberikan. Launcher tidak melakukan migrate, seed, push, cleanup, atau menghapus resource otomatis.

### Shutdown

- Catat handle/PID child yang dibuat oleh launcher sendiri; shutdown graceful hanya pada child tersebut.
- Tunggu exit dan laporkan PID/run ID yang gagal berhenti; jangan gunakan process-name kill/global kill.
- Tidak menghapus database, upload, direktori, temp volume, atau bukti otomatis. Cleanup hanya lewat approval terpisah dengan resource ID/path eksplisit dan verifikasi ownership.
- Sanitasi log agar tidak menyimpan env, URL credential, cookie, authorization header, payload peserta, atau fixture rahasia.

## Test plan Guard — pure unit/mock, tanpa DB atau layanan

Implementasi kelak harus menguji fungsi validator dan orchestrator dengan fake filesystem, fake process-spawn, fake health responses, dan data dummy. Tidak ada test case di bawah ini yang meminta koneksi DB, server nyata, migrasi, browser, atau egress probe.

| Kasus | Setup mock | Hasil yang diwajibkan |
|---|---|---|
| Mode tidak eksplisit/salah/expired | Hapus/ubah mode atau attestation/expiry | Preflight menolak; spawn/listen/db factory dipanggil nol kali. |
| DB URL hilang atau tidak ada identity evidence | URL kosong, attestation kosong, atau metadata tak cocok | Reject sebelum `PrismaClient` factory dan spawn. |
| DB production/staging/ambiguous | Fake identity pada denylist, shared cluster, host tak dikenal, atau alias ambiguous | Reject; nama database `test` tidak mengubah hasil. |
| `DIRECT_URL`/koneksi alternatif | Tambahkan env/metadata kedua tanpa attestation; mock scan entrypoint | Reject jika jalur tambahan tidak tervalidasi; pastikan Express, Next, seed/CLI factory tercakup. |
| URL parse/redirect/DNS/proxy bypass | Target URL ke host asing, IP tidak allowlisted, hostname dengan redirect atau resolver result tak sesuai | Reject; tidak melakukan fetch/network request nyata. |
| API target salah atau frontend berbeda Express | Vite dan Next targets berbeda; one target localhost fallback; target Express di luar manifest | Reject sebelum spawn; jika keduanya disamakan ke Express yang diizinkan, dapat melewati unit check. |
| Rewrite/Route Handler tak tercakup | Hapus rewrite/admin route binding atau fake helper memakai fallback | Reject coverage/route manifest; test khusus `/api/admin/events/:id/summary` harus memastikan backend yang sama. |
| Socket.IO/redirect/callback host asing | Fake origin/socket target/callback eksternal | Reject; jangan memulai socket atau redirect. |
| Upload path salah/link/shared | Path relatif, project `uploads`, parent escape, canonical target di luar temp root, symlink/junction/reparse/shared-volume attestation | Reject tanpa membuat/menghapus directory. Pemeriksaan implementasi memakai fake fs. |
| JWT/session secret kosong/lemah/reuse | Missing, test placeholder, identity sama dengan forbidden value reference (tanpa membandingkan/mencetak secret nyata) | Reject; diagnostics hanya menyebut field; tidak mengeluarkan nilai. |
| Provider aktif/credential/provider URL tak kosong | Toggle Midtrans, Google, SMTP, Fonnte, webhook atau unknown outbound var aktif | Reject, kecuali provider-specific sandbox di-allowlist pada gate tersendiri. |
| Egress attestation missing/expired | Tidak ada signed/approved evidence atau policy state unknown | Reject tanpa network call. Environment flag `EGRESS_DISABLED=1` saja tidak diterima. |
| Environment inheritance/unknown keys | Parent env memuat dummy key DB/API/provider yang tidak diizinkan | Assert child receives hanya allowlist; secret dummy dan key tak dikenal tidak ikut. |
| Health/readiness mismatch | Fake endpoint meminta DB sebelum attestation atau mengembalikan run/backend identity beda | DB query/health fetch ditolak sebelum gate; setelah mock approval, mismatch membatalkan Vite/Next spawn. |
| Startup/child failure & shutdown | Fake child error, timeout, signal/exit | Shutdown teratur hanya ke child IDs yang dibuat; tidak ada remove/reset/cleanup path yang dipanggil. |
| Logging/redaction | Inject dummy secret/cookie/url pada errors | Assert tidak muncul pada logs atau error output. |

Tes guard harus menegaskan semua negative cases berhenti **sebelum efek samping pertama**: Prisma construction, socket creation, filesystem mutation, network access, child spawn, port bind. Test sendiri harus berjalan sebagai unit yang tidak import server module yang membuat Prisma saat import.

## Prasyarat dan bukti yang belum tersedia

| Prasyarat | Status sekarang | Bukti yang perlu disediakan |
|---|---|---|
| Approval pemilik atas implementasi guard, launcher, serta batas scope source | Belum diberikan | Persetujuan eksplisit terpisah; audit Gate 2A bukan persetujuan. |
| Identitas host/network lokal dan status production/staging boundary | UNKNOWN | Attestation pemilik/operator dan diagram/resource identity non-secret; bukti jalur/peering tidak ada. |
| Database test-only terpisah fisik/jaringan | UNKNOWN | Provider/account/project/instance/cluster ID dan network evidence dari control plane, owner, TTL; bukan hanya localhost/database name. |
| Runtime DB role/credential khusus | UNKNOWN | Secret-store reference dan hak role non-secret yang dibuktikan operator; jangan kirim credential ke laporan/chat. |
| Egress deny-by-default terverifikasi | Belum terbukti | Policy effective dari endpoint/network control plane dan allowlist yang disetujui; Windows audit sebelumnya tidak membuktikan deny. |
| Storage temp test terpisah | UNKNOWN | Canonical roots dan bukti no symlink/junction/mount/shared storage, owner/TTL. |
| Provider nonaktif | Belum dibuktikan untuk runtime | Inventory seluruh provider/config dan mekanisme isolasi; egress tetap wajib. |
| All Prisma/API target map complete | Parsial dari static review | Inventaris ulang every Prisma/fetch/proxy/redirect/socket/CLI pada revision yang disetujui dan uji pure-route manifest. |
| Admin summary Next routing ke Express yang sama | Belum dibuktikan; rewrite `/api/admin/*` tidak terlihat pada config yang diperiksa | Keputusan routing/implementation tersendiri; static/build route map dan mocked route tests harus membuktikan same backend. |
| Health/readiness identity | Endpoint ada tetapi melakukan SQL `SELECT 1`, bukan identity test | Desain/approval endpoint readiness non-DB atau mekanisme launcher; tidak dibuat di audit ini. |
| Synthetic fixture dan migration approval | Tidak tersedia/UNKNOWN; Gate 1E melarang penggunaan data/file production | Fixture specification, source/schema revision, review migrasi dan approval database terpisah. |
| Browser E2E tooling | Tidak terkonfigurasi pada manifest yang diperiksa | Framework/runner/browser matrix dan approval dependency install; jangan pasang dalam audit. |
| Resource feasibility | Windows 2 core, 4 GB RAM; <1 GiB available pada snapshot Gate 1E | Rencana komponen minimal, kapasitas/headroom, jadwal dan batas memory; angka threshold perlu disetujui berdasarkan pengukuran test non-production. |
| Source/dependency revision untuk parity | Worktree berisi banyak perubahan lokal, termasuk perubahan terkait source/config | Pemilik menentukan snapshot/commit yang disetujui. Jangan revert atau menganggap perubahan lokal baseline. |

Informasi fisik/network, egress, credential scope, ownership, dan expiry tidak dapat dipastikan hanya melalui source-code guard. Perlu bukti dan kontrol operator/infrastruktur independen.

## Risiko dan mitigasi

1. **Guard dipanggil terlambat:** import Express/Next membuat Prisma sebelum preflight. Mitigasi: preflight di entrypoint terluar sebelum import dinamis server modules; unit test menegaskan urutan efek.
2. **Direct Prisma bypass:** Next `lib/prisma.ts`, webhook, seed/CLI atau module baru melewati Express guard. Mitigasi: seluruh konstruktor/adaptor memiliki enforcement serta static coverage tests; blokir entry yang tak dikenal.
3. **False identity confidence:** nama DB/hostname/localhost/TLS tidak menjamin instance fisik test. Mitigasi: control-plane attestation dan network identity independen; reject jika operator tak dapat membuktikan.
4. **Fallback/proxy mismatch:** Vite, Next rewrites, Next Route Handlers, Socket.IO, callback, dan helper memiliki cara routing berbeda. Mitigasi: explicit route manifest, no defaults on test mode, tests untuk setiap target dan audit anti-fallback.
5. **Next summary tidak mengikuti jalur sama:** browser Next request memakai `/api/admin/...`; config rewrite yang diperiksa tidak mencantumkan admin route. Mitigasi: jangan klaim parity sampai path diuji secara statis/mocked dan terbukti tiba pada Express test; setiap perubahan routing perlu approval/implementation gate.
6. **Outbound side effect:** provider source tetap ada meski UI/provider credential kosong. Mitigasi: disable config plus network-level deny-by-default, dan test validator hanya menerima attestation policy valid.
7. **File leakage:** default path berada di root proyek; symlink/junction dapat mengarah ke storage bersama. Mitigasi: absolute run-scoped directories, canonical path checks/control-plane evidence, upload synthetic-only, no automatic cleanup.
8. **Health-check side effect:** health saat ini menjalankan SQL; menggunakannya terlalu dini menghubungi DB. Mitigasi: non-DB identity/readiness sebelum DB gate; koneksi health baru pada approval/gate yang membolehkan DB.
9. **Environment secret leakage:** launcher existing menyebarkan seluruh env dan beberapa log menampilkan config/target. Mitigasi: child env minimal, redacted structured logs, no credentials in CLI/browser or logs.
10. **Dampak host/resource:** Windows PostgreSQL service sudah berjalan dan hardware terbatas. Mitigasi: jangan gunakan/ubah service tanpa target confirmation; jangan mulai runtime sebelum resource owner menyetujui dan sizing/egress gate lulus.
11. **Aksi cleanup salah target:** automatic reset/delete/seed dapat menghantam DB atau folder salah. Mitigasi: launcher tidak melakukan migrasi/seed/delete; cleanup resource/file hanya approval terpisah dengan exact run ID/path.

## Tahapan implementasi aman dan approval gate terpisah

Semua tahap di bawah adalah usulan; **tidak ada yang dilakukan oleh audit ini**. Approval tiap gate harus jelas dan tidak diwariskan otomatis dari gate sebelumnya.

| Tahap | Cakupan | Prasyarat dan batas | Kriteria lanjut |
|---|---|---|---|
| 1. Unit test guard tanpa menjalankan aplikasi | Implementasikan hanya pure validator/orchestrator tests dengan mocks, tanpa import server/Prisma initialization dan tanpa DB/network/child process nyata. | Persetujuan implementasi unit-test code; tak memasang dependency baru dan tak menjalankan aplikasi. | Seluruh reject cases pass; efek side effect spy = nol. |
| 2. Implementasi guard dan preflight | Perubahan source/entrypoint untuk mode test, env allowlist, route/DB/storage/provider validation. | Approval implementasi terpisah; belum menjalankan app/DB. Tinjau diff source dan failure behavior. | Tests membuktikan preflight mendahului Prisma/listen/spawn; entrypoint coverage lengkap. |
| 3. Verifikasi independen identitas DB test-only | Operator mengonfirmasi resource identity/network/role dan credential scope tanpa membagikan secret. | Belum membuat database atau menghubungkannya dari app; evidence non-secret serta owner/TTL wajib. | Identitas exact match allowlist dan tidak ada route/credential ke production/staging. |
| 4. Provisioning database test terisolasi | Pembuatan resource DB test pada lokasi/network yang telah disetujui. | Gate approval provisioning sendiri dengan resource ID, owner, TTL dan prosedur teardown. | Operator membuktikan cluster/network/role baru dan isolate; tanpa prod data/backup. |
| 5. Persetujuan migrasi schema | Review migrasi terhadap snapshot source yang disetujui dan schema disposable. | Approval migration tersendiri; account DDL terpisah, target identity diverifikasi ulang. | Migrasi hanya berlaku pada DB test dan hasil tervalidasi; destructive/ambiguous migration menghentikan proses. |
| 6. Pembuatan fixture sintetis | Fixture akun/role/event/registration/sales/scoring sintetis dan storage files baru. | Approval fixture write tersendiri setelah Gate 4–5; bukan seed umum kecuali sudah direview. | Data dapat diidentifikasi sebagai sintetis dan sesuai acceptance criteria; tidak ada data/file production. |
| 7. Validasi egress dan integrasi eksternal | Operator membuktikan network deny policy dan provider-off behavior. | Approval pemeriksaan network terpisah; jangan menghubungi provider untuk “menguji” blok. | Evidence policy efektif tersedia, allowlist hanya minimum yang disetujui; bila unknown, stop. |
| 8. Runtime test Vite dan Next | Launcher dan browser menjalankan kedua UI menuju Express/DB/storage test yang sama. | Approval runtime/browser tersendiri setelah gates 1–7; confirm run ID/identity/headroom tepat sebelum start. | Semua parity/role cases pass; target fingerprint sama, tidak ada egress/error yang tidak dijelaskan. |
| 9. Laporan parity dan keputusan kelayakan | Rekam hasil teredaksi dan review acceptance. | Approval pengumpulan artifact; tanpa cookie/token/PII atau data lain yang tidak perlu. | Bukti traceable pada source/run ID; putuskan next gate secara eksplisit. |

Tidak ada auto-provisioning, auto-migration, auto-seed, reset, atau cleanup destruktif dalam launcher yang diusulkan.

## Rekomendasi keputusan

**NOT READY untuk implementasi** (terutama perubahan guard/launcher production-adjacent) sampai pemilik menyetujui scope implementasi dan menyediakan bukti identitas DB/network, egress policy, storage, owner/TTL, serta source revision yang menjadi baseline.

Tahap yang aman untuk dipertimbangkan kemudian adalah approval khusus **unit-test-only** untuk validator murni tanpa server, DB, jaringan, atau dependency baru. Tahap itu tetap belum disetujui oleh laporan ini. Implementasi runtime guard/preflight memerlukan approval berikutnya, sedangkan database provisioning, migrasi, fixture writes, egress validation, dan runtime/browser test memiliki gate terpisah sebagaimana tabel.

## Verifikasi akhir dan status Git

- **Sebelum audit:** branch `audit/master-repository`; HEAD `78801e3f8760a05be8b73da7f6cd8de622d6f84b`; worktree berisi 42 modified, 67 deleted, dan 31 untracked. Semua file/perubahan lokal dipertahankan, termasuk 67 file deleted. File laporan target belum ada.
- **Sesudah audit:** branch dan HEAD tetap sama; laporan ini satu-satunya file yang dibuat. Ringkasan Git akhir dibandingkan dengan baseline; karena direktori `docs/audit/` sudah untracked sebelumnya, file laporan muncul di bawah direktori tersebut tanpa mengubah file lain.
- Tidak ada `.env` atau secret dibaca; tidak ada database, server, browser, VPS, production, staging, payment gateway, OAuth, email, WhatsApp, atau layanan eksternal diakses.
- Tidak ada `git reset`, `git clean`, `git checkout`, `git restore`, stash, atau perintah destruktif/operasi pemulihan dijalankan. Tidak ada ZIP yang dihapus, ditimpa, dipindahkan, atau diekstrak.
- Tidak ada source, test, konfigurasi, dependency, schema, database, data, akun, firewall, runtime, atau layanan yang diubah.

**Gate 2A berakhir pada audit/rencana. Tidak dimulai implementasi. Menunggu review dan persetujuan pengguna.**
