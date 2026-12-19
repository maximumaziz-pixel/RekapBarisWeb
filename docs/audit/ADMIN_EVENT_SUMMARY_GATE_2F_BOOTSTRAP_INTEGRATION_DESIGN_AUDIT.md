# Gate 2F — Bootstrap Integration Design Audit

**Jenis:** audit desain teknis read-only  
**Tanggal:** 16 Desember 2026  
**Status:** **NOT READY** untuk integrasi ke aplikasi atau runtime testing. Rancangan kontrak Gate 2G masih dapat dibahas setelah persetujuan terpisah.  
**Implementasi:** tidak ada.

## 1. Executive summary

Gate 2E membuktikan orkestrasi murni dengan mock: validator Gate 2B → verifier evidence → application loader; penolakan menghentikan tahap berikutnya; error validator disanitasi; dan static import-safety test lulus. Hasil Gate 2E yang tercatat adalah 10/10 test lulus. Bootstrap **belum** terhubung ke Express, Next.js, Vite, Prisma, maupun launcher.

Source aktual tetap memiliki beberapa jalur yang membuat integrasi langsung belum aman:

1. `server.js` mengimpor `backend/server.cjs` secara statis. Modul Express sendiri memuat dotenv, membuat Prisma client, membentuk Socket.IO dan timer pada evaluasi modul, lalu memanggil `listen`. Guard yang berjalan sesudah import tidak mendahului side effect tersebut.
2. `dev-single.cjs` menjalankan Express, Vite, Next, dan proxy sebagai empat child serta menyalin seluruh `process.env`. `dev-run.cjs` juga meneruskan `process.env`. `dev-proxy.cjs` memuat dotenv dan mulai listen ketika dieksekusi. `next-dev-launcher.cjs` mengubah environment dan memanggil helper yang mengubah cache/junction sebelum Next dimulai.
3. `app/api/payments/webhook/route.ts` masih mengimpor Prisma langsung melalui `lib/prisma.ts`; route tersebut melakukan operasi database dan dapat mengirim WhatsApp. Guard pada launcher Express saja tidak menjadikan Next satu-satunya relay ke Express.
4. Kontrak target validator meminta `VITE_API_TARGET`, `NEXT_API_TARGET`, dan `BACKEND_INTERNAL_URL`, sedangkan konfigurasi Vite/Next juga membaca `API_TARGET`, dev proxy memiliki tiga target tambahan, dan sebagian BFF memakai `BACKEND_INTERNAL_URL` saja. Source menunjukkan fallback loopback/localhost; target runtime aktual tidak diketahui.
5. Tidak ada bukti yang dibaca audit ini bahwa target database, jaringan, egress, storage, credential, maupun runtime benar-benar terisolasi. Nilai `providers=false`, `denyByDefault=true`, target ID, dan attestation yang lolos validator tetap merupakan data/klaim sampai diverifikasi secara independen.
6. Pemeriksaan implementasi Gate 2E menemukan batas kontrak yang harus ditutup sebelum integrasi: verifier mengembalikan hanya `{ ok: true }`, tanpa objek bukti binding; verifier menerima `evidence` dan referensi `trust`, tetapi tidak menerima `config` untuk mengikat evidence ke snapshot konfigurasi. Loader kemudian menerima referensi `config`/`trust` yang sama dengan input bootstrap. Tidak ada deep-freeze atau digest binding di modul tersebut. Karena itu verifier yang tidak tepercaya dapat memberi hasil sukses tanpa bukti yang dapat diaudit; callback verifier dapat memutasi `trust`, sedangkan konfigurasi yang di-alias caller tidak dibekukan sebelum loader menggunakannya.
7. Bootstrap mengembalikan hasil gagal tetapi tidak menghentikan proses. Pemanggil wajib menangani setiap hasil non-`ok` secara eksplisit, tidak melakukan import/spawn fallback, mencatat hanya kode statis, dan keluar non-zero.

Rekomendasi arah paling kecil dan paling aman adalah **launcher khusus test-runtime yang menjadi satu-satunya jalur resmi untuk memulai test stack**, menjalankan preflight terlebih dahulu, lalu memuat satu Express backend secara lazy dengan child environment yang eksplisit. Jangan gunakan launcher development yang ada sebagai security boundary. Namun, launcher tersebut saja tidak menutup bypass lewat `server.js`, `dev-server.js`, `npm start`, `start:next`, Prisma CLI, atau Next direct Prisma. Penyelesaian jalur bypass, route payment Next, cleanup terjadwal, provider/egress, target mapping, dan prasyarat infrastruktur adalah blocker sebelum runtime.

## 2. Evidence yang diperiksa

### Dokumen Gate sebelumnya

- [Laporan Gate 2B — Pure Validator](ADMIN_EVENT_SUMMARY_GATE_2B_PURE_VALIDATOR_REPORT.md): PASS hanya untuk konsistensi konfigurasi inert dan unit test; bukan verifikasi lingkungan.
- [Laporan Gate 2C — Runtime Guard Integration Audit](ADMIN_EVENT_SUMMARY_GATE_2C_RUNTIME_GUARD_INTEGRATION_AUDIT.md): memetakan import dan side effect serta menyatakan belum siap.
- [Laporan Gate 2D — Entrypoint and Side-Effect Architecture Audit](ADMIN_EVENT_SUMMARY_GATE_2D_ENTRYPOINT_SIDE_EFFECT_ARCHITECTURE_AUDIT.md): memetakan entry point, API target, Prisma, cleanup, dan rencana gate.
- [Laporan Gate 2E — Import-Safe Bootstrap](ADMIN_EVENT_SUMMARY_GATE_2E_IMPORT_SAFE_BOOTSTRAP_REPORT.md): hasil mock/static 10/10, tidak terintegrasi ke aplikasi.

### Source yang dibaca ulang

- Validator dan bootstrap: [`backend/test-runtime-config-validator.cjs`](../../backend/test-runtime-config-validator.cjs#L1), [`backend/test-runtime-bootstrap.cjs`](../../backend/test-runtime-bootstrap.cjs#L1), [`tests/test-runtime-bootstrap.test.cjs`](../../tests/test-runtime-bootstrap.test.cjs#L174).
- Express/Prisma: [`server.js`](../../server.js#L1), [`dev-server.js`](../../dev-server.js#L1), [`backend/server.cjs`](../../backend/server.cjs#L1), [`backend/prisma-adapter.cjs`](../../backend/prisma-adapter.cjs#L1), [`backend/judge-voice-notes.cjs`](../../backend/judge-voice-notes.cjs#L39).
- Next/Vite/proxy: [`lib/prisma.ts`](../../lib/prisma.ts#L1), [`lib/express-auth.ts`](../../lib/express-auth.ts#L1), [`app/api/payments/webhook/route.ts`](../../app/api/payments/webhook/route.ts#L1), [`next.config.mjs`](../../next.config.mjs#L1), [`vite.config.js`](../../vite.config.js#L1).
- Launcher/CLI: [`scripts/dev-single.cjs`](../../scripts/dev-single.cjs#L1), [`scripts/dev-run.cjs`](../../scripts/dev-run.cjs#L1), [`scripts/dev-proxy.cjs`](../../scripts/dev-proxy.cjs#L1), [`scripts/dev-preflight.cjs`](../../scripts/dev-preflight.cjs#L1), [`scripts/next-dev-launcher.cjs`](../../scripts/next-dev-launcher.cjs#L1), [`scripts/prepare-next-dev-cache.cjs`](../../scripts/prepare-next-dev-cache.cjs#L1), [`prisma/seed.js`](../../prisma/seed.js#L1), [`package.json`](../../package.json#L5).
- Provider/upload call sites: [`backend/whatsapp.cjs`](../../backend/whatsapp.cjs#L1), [`utils/email.js`](../../utils/email.js#L1).

Pencarian statis pada `app/api/**`, `backend/`, `lib/`, `scripts/`, dan `prisma/` menemukan satu route Next yang mengimpor `lib/prisma.ts`: payment webhook. Ini adalah temuan pencarian source, bukan pembuktian bahwa modul dinamis/compiled lain tidak ada atau route tersebut terjangkau pada konfigurasi runtime tertentu.

### Batas audit

Tidak membuka `.env` maupun membaca nilai secret, token, password, credential, private key, atau connection string. Tidak menjalankan test, build, aplikasi, server, browser, Prisma, database, migration, seed, provider, VPS, production, staging, maupun layanan eksternal. Tidak membaca isi ZIP pengguna. Semua pernyataan tentang target runtime, host, jaringan, database, dan provider aktif yang tidak dibuktikan source dicatat sebagai **UNKNOWN**.

## 3. Import graph dan side-effect matrix

| Jalur/entry point | Dependency dan urutan yang dibuktikan | Fase/side effect | Klasifikasi |
|---|---|---|---|
| `npm start` → `server.js` | `server.js` melakukan static import `./backend/server.cjs` pada baris 1. `package.json` menyediakan `start: node server.js`. | Saat module dimuat, seluruh evaluasi top-level `backend/server.cjs` berjalan sebelum pemanggil dapat melanjutkan. | **Entry point tidak aman untuk guard sesudah import.** |
| `dev-server.js` → `server.js` → Express | Baris 1–2 memberi default `PORT`/`NODE_ENV`; baris 4 menjalankan dynamic import `server.js`. | Default environment disetel sebelum import; setelah itu mencapai side effect Express. Tidak ada guard saat ini. | **Entry point tidak aman.** |
| `backend/server.cjs` | Baris 1 memanggil `dotenv.config()`. Eager imports ada di awal modul; baris 75 membuat `PrismaClient`, baris 78–79 menentukan upload paths, baris 88 membuat `OAuth2Client`; baris 125–126 membuat HTTP server dan Socket.IO. | Import-time: dotenv/environment, Prisma adapter/client, app, konfigurasi provider, Socket.IO, dan timer (baris 7783). `server.listen` pada baris 7806; cleanup awal dijadwalkan pada 7808. Query pertama/kapan koneksi socket DB terbuka tidak dapat disimpulkan dari source. | **Modul aplikasi dengan side effect; guard setelah import terlambat.** |
| `backend/prisma-adapter.cjs` | Memuat `@prisma/adapter-pg`; `createPrismaAdapter()` membaca `process.env.DATABASE_URL` dan parameter pool, lalu membuat `PrismaPg`. | Factory membaca environment dan membuat adapter saat dipanggil. Import modulnya sendiri belum memverifikasi identitas target. | **Import tidak cukup untuk menyatakan runtime aman; factory side effect boundary.** |
| Gate 2E bootstrap | `test-runtime-bootstrap.cjs:3` hanya mengimpor validator Gate 2B. `bootstrapTestRuntime` memvalidasi pada baris 159, memanggil verifier pada 178, lalu loader pada 188; ekspor di 198. | Tidak ada pemuatan Express/Prisma/Next/Vite di source bootstrap. Loader dan verifier adalah callback caller, sehingga keamanan implementasinya bukan sifat yang dibuktikan modul. | **Import-safe secara terbatas; belum terintegrasi.** |
| Validator Gate 2B | `validateTestRuntimeConfig(config, trust, now)` diekspor di `test-runtime-config-validator.cjs:798,899`. Kontrak memeriksa struktur, target dan klaim attestation terhadap data yang diberikan. | Pure validation tidak membuktikan key/issuer, resource, firewall, filesystem, atau target runtime aktual. Akses reflektif terhadap Proxy dapat menjalankan trap. | **Pure validator atas input; bukan trust/runtime boundary.** |
| `scripts/dev-single.cjs` | Menyusun empat layanan: Express via `dev-server.js`, Vite, Next launcher, dan one-port proxy; `childEnv` menyalin `...process.env` (baris 15–19), lalu semua child di-spawn pada loop baris 106. | Startup beberapa aplikasi/proxy tanpa preflight trust tunggal. Child mewarisi environment proses. Shutdown mengelola referensi child langsung, tidak membuktikan penutupan seluruh descendant tree. | **Launcher development bukan security boundary.** |
| `scripts/dev-run.cjs` | Menyelesaikan command, kemudian `spawn` dengan `env: process.env` pada baris 20–23. | Mewariskan environment penuh; dapat menjalankan entry point yang berbeda-beda. | **Tidak cocok sebagai clean test launcher.** |
| `scripts/dev-proxy.cjs` | Memuat dotenv (baris 1–3), membaca target dan fallback pada baris 8–11, membuat server dan memanggil `listen` pada baris 152. | Import/eksekusi membawa dotenv, proxy HTTP/WebSocket, dan listener; request proxy menggunakan `transport.request`. | **Side effect sebelum guard bila di-import/dijalankan lebih awal.** |
| Vite | `vite.config.js` memuat Vite/plugin; fungsi config memanggil `loadEnv` pada baris 18, membaca `API_TARGET`/fallback di baris 19, serta membentuk proxy `/api` dan `/socket.io` pada baris 26–35. | Membaca environment/file env saat config startup; server/proxy aktif saat Vite berjalan. | **Tidak memiliki preflight runtime saat ini.** |
| Next.js | `next.config.mjs` membaca `API_TARGET` di module scope pada baris 3; rewrites di baris 10–17 hanya memetakan subset route. Route handler dan server component merupakan jalur proses tersendiri. | Waktu import route oleh framework tidak dibuktikan. Jika route webhook dimuat, import Prisma terjadi sebelum request handler dieksekusi. | **Tidak dapat dinyatakan aman hanya dari launcher Express.** |
| Next direct Prisma | `app/api/payments/webhook/route.ts:2–5` mengimpor Prisma, `lib/prisma`, dan helper WhatsApp. `lib/prisma.ts:15–18` membuat Prisma client saat evaluasi modul. | Request-time query/update transaksi dan notifikasi WhatsApp (`route.ts:83–257,265–277`); client dibuat saat import. Jalur ini melewati Express. | **Blocker arsitektur untuk prinsip Express-only.** |
| Prisma seed/CLI | `prisma/seed.js:1` memuat `dotenv/config`; `runSeed()` membuat client pada baris 148–160 dan menjalankan transaksi. `package.json:22–31` menyediakan Prisma validate/generate/migrate/push/seed. | Seed/migration/CLI berjalan di luar Express; beberapa command dapat menulis database/schema. | **Entry point database terpisah; tidak boleh dipanggil launcher parity.** |
| Next dev cache | `next-dev-launcher.cjs` memanggil `prepareNextDevCache` pada baris 14 sebelum memuat Next CLI. Helper membuat/copy/memindah direktori, junction, dan menghapus cache/backup pada `prepare-next-dev-cache.cjs:57–110`. | Side effect filesystem sebelum Next berjalan; dapat menyentuh `.next` dan cache lokal. | **Tidak boleh dipakai sebelum path cache test terpisah dan disetujui.** |

### Tahapan side effect yang spesifik

| Fase | Bukti source | Dampak dan kontrol yang dibutuhkan |
|---|---|---|
| Import-time environment/provider setup | `backend/server.cjs:1,77–94,273`; `scripts/dev-proxy.cjs:1–11`; `prisma/seed.js:1`; `vite.config.js:18`. | `.env` tidak dibaca oleh audit ini, tetapi source aplikasi/launcher dapat memuat dotenv atau loadEnv. Child environment bersih saja tidak cukup selama server masih memanggil dotenv. Runtime values **UNKNOWN**. |
| Import-time DB/socket/timer | `backend/server.cjs:75,125–126,7783`; `lib/prisma.ts:15–18`. | Perlakukan pembuatan client/adapter sebagai boundary side effect; kapan koneksi DB aktual dibuka **UNKNOWN**. Socket instance dan timer terbentuk sebelum listen. |
| Startup listener/process | `backend/server.cjs:7806`; `scripts/dev-proxy.cjs:152`; `scripts/dev-single.cjs:79,106`; `scripts/dev-run.cjs:20`. | Tidak ada jaminan semua proses menunggu hasil preflight yang sama, atau hanya satu Express backend aktif. |
| Request database | Express routes menggunakan Prisma; health route lama `backend/server.cjs:461` melakukan query. Next payment webhook menggunakan Prisma langsung. | `/api/health` tidak membuktikan identitas DB; jangan dipakai sebagai pemeriksaan identitas sebelum verifier yang disetujui. |
| Upload filesystem | Root upload dihitung di `backend/server.cjs:78–79`; contoh `mkdir`/`writeFile` request-time di baris 2345–2346 dan 3171–3172; static `/uploads` pada 7749. | Validator hanya memeriksa string path; realpath, junction/symlink, mount, ACL, shared storage, dan race **UNKNOWN**. |
| Cleanup background | `server.cjs:7783–7808` memasang interval dan menjadwalkan initial cleanup; `judge-voice-notes.cjs:39–63` query expired rows, `unlink`, lalu `deleteMany`. | Dapat menghapus file dan row tanpa request test; wajib ada keputusan owner dan bukti database/path disposable. |
| OAuth/payment/provider | OAuth client dibuat di `server.cjs:88`; redirect/token exchange di `806–922`; Midtrans client dibuat di 273 dan transaksi di 4338; notification Express di 4755; WhatsApp melakukan `fetch` di `backend/whatsapp.cjs:79–91,137–158`. | Provider flag di validator tidak memutus route atau egress. Callback, URL, credentials, dan outbound runtime aktual **UNKNOWN**. SMTP helper ada di `utils/email.js:14–44`, tetapi callsite aktif pada aplikasi tidak dapat dikonfirmasi dalam audit ini. |
| Child/cache lifecycle | Launcher development spawn beberapa child; Next cache helper dapat mengubah/menghapus cache. | Test launcher baru wajib mengelola hanya child miliknya dan menghindari cleanup otomatis atas data/cache yang tidak terbukti terisolasi. |

## 4. Penilaian Gate 2B dan Gate 2E

### Yang dibuktikan

- Validator menolak input yang tidak sesuai kontrak plain-data, pemeriksaan database/API/proxy/application-target, upload allocation, secret references, provider flags, dan klaim egress; hasil tidak menyertakan nilai input. Lihat [`test-runtime-config-validator.cjs`](../../backend/test-runtime-config-validator.cjs#L1) serta laporan Gate 2B.
- Bootstrap memeriksa input/dependency, memanggil validator dahulu, lalu verifier, kemudian loader. Kesalahan validator hanya meneruskan kode allowlist; verifier/loader exceptions tidak diteruskan mentah. Lihat [`test-runtime-bootstrap.cjs`](../../backend/test-runtime-bootstrap.cjs#L1).
- Test Gate 2E mencakup urutan, early reject, sanitasi, tidak retry/fallback, sekali memanggil loader, input tidak dimutasi oleh orkestrator, dan static source import-safety. Test terakhir yang tercatat: **10 lulus, 0 gagal**; audit ini tidak mengulanginya.

### Yang tidak dibuktikan dan gap kontrak untuk integrasi

1. **Authenticity belum diimplementasikan.** Gate 2E menerima verifier dari caller. Hasil sukses yang diterima hanya plain object dengan satu key `ok: true` (`test-runtime-bootstrap.cjs:68–85,178–184`); tidak ada signature, issuer proof, trust-root identity, evidence ID, expiry, revocation, scope, atau binding digest yang dikembalikan/diwajibkan. Callback yang selalu mengembalikan `{ ok: true }` memenuhi bentuk kontrak.
2. **Trust/evidence/config binding belum dicegah oleh bootstrap.** Validator memeriksa `config` dan `trust`; sesudahnya verifier diberi `evidence` dan referensi `trust` yang sama (`:178`), tetapi tidak diberi `config`. Loader menerima referensi `config` dan `trust` yang sama dari input bootstrap (`:188–191`). Modul tidak membekukan/mengkloning snapshot, dan hasil verifier tidak mengikat identitas/version/hash data yang telah divalidasi. Verifier dapat memutasi trust; alias caller dapat memutasi config sebelum loader. Unit test “tidak mutasi” menguji orkestrator tanpa callback yang memutasi.
3. **Validator memproses trust sebelum autentikasi evidence.** Ini sesuai urutan Gate 2E, tetapi hasil validasi hanya pemeriksaan konsistensi terhadap kandidat trust. Trust belum boleh dianggap autentik sampai verifier independen berhasil memverifikasi evidence dan mengikat hasilnya ke trust serta snapshot config yang persis sama. Kontrak sekarang tidak meneruskan config ke verifier dan tidak menyediakan digest binding.
4. **Input harus benar-benar inert sebelum masuk bootstrap.** Validator melakukan pemeriksaan reflektif atas objek; Proxy dapat memicu traps. Static import test memeriksa pola source literal dan tidak membuktikan seluruh side effect runtime atau dependency transitif.
5. **Bootstrap bukan process supervisor.** Ia hanya mengembalikan object gagal/sukses dan tidak mengakhiri proses. Pemanggil harus memastikan tidak ada import/spawn fallback setelah hasil gagal. Error output bootstrap generik/sanitized; logging caller tetap harus membatasi output ke kode statis.
6. **Klaim konfigurasi tidak menegakkan source runtime.** Server tidak membaca hasil validator, tidak mematikan provider, tidak menonaktifkan cleanup, tidak mengikat semua API target ke satu backend, dan tetap menjalankan `dotenv.config()` serta side effect existing.

**Kesimpulan:** Gate 2B/2E lulus untuk pure validation/orchestration mock saja. Keduanya tidak cukup sebagai runtime guard maupun proof-of-infrastructure.

## 5. Kandidat titik integrasi

| Kandidat | Side effect sebelum/selama guard | Bypass dan target/fallback | Backend/child/provider/storage | Penilaian |
|---|---|---|---|---|
| Wrapper baru sebelum `backend/server.cjs` | Aman dari side effect aplikasi hanya jika wrapper tidak memiliki static import aplikasi dan memanggil `loadApplication` secara lazy setelah seluruh pemeriksaan. | `server.js`, `dev-server.js`, `npm start`, `start:next`, Prisma CLI, dan launcher development tetap bisa melewati wrapper kecuali jalurnya dipetakan/ditegakkan secara terpisah. | Wrapper hanya melindungi proses yang benar-benar diluncurkan olehnya; tidak mengatasi Next direct Prisma atau cleanup/provider setelah load. | **Layak sebagai boundary untuk test-only launcher, tidak cukup sebagai global enforcement.** |
| Bootstrap di dalam `backend/server.cjs` | File memanggil dotenv pada baris 1 dan memiliki eager imports sebelum konfigurasi/Prisma pada 75, Socket.IO pada 126, dan listener pada 7806. Jika guard ditempatkan sesudah import, terlambat. Untuk menjalankan async verifier sebelum seluruh app, modul perlu dipecah/defer-load dengan perubahan arsitektur. | Direct import oleh `server.js`/PM2/dev entry tetap berisiko bila ada jalur yang belum memanggil bootstrap. | Perlu pemisahan modul konfigurasi, Prisma, app factory, scheduler, dan listener; cleanup/provider tetap perlu kontrol independen. | **Bukan pilihan minimum; jangan menyisipkan guard di tengah module.** |
| Bootstrap di launcher sebelum import/spawn Express | Bisa mendahului `backend/server.cjs` jika launcher tidak mengimpor aplikasi dan menunggu hasil Gate2E. | Existing launcher tidak memenuhi syarat: `dev-single` mewarisi `process.env`; `dev-run` juga; `dev-proxy` memuat dotenv. Default loopback bukan bukti test target dan nilai env runtime unknown. | Perlu env child allowlist bersih, child ownership, no auto-cleanup; satu backend saja. Startup Next/Vite/proxy terpisah juga harus menunggu gate/target yang sama. | **Pilihan paling aman dan perubahan test-scope paling kecil: launcher test-only baru, bukan launcher existing.** |
| Integrasi terpisah untuk Next.js | Launcher sebelum proses Next dapat mendahului import framework, tetapi kapan route dimuat oleh Next tidak dibuktikan. Webhook membawa static direct Prisma import. | Rewrites hanya subset; fallback API berbeda. Tidak ada rewrite eksplisit untuk `/api/admin/*` atau Socket.IO. | Direct webhook dapat query/update Prisma dan kirim WhatsApp; Next cache launcher mengubah filesystem. Memulai Next tanpa resolusi webhook tetap membuka bypass Express. | **Tidak siap; keputusan payment/webhook dan policy route wajib lebih dahulu.** |
| Integrasi terpisah untuk Vite | Preflight harus terjadi sebelum Vite CLI/config karena `loadEnv` dijalankan saat config startup. | Vite membaca `API_TARGET` atau fallback `localhost:PORT`; tidak membaca `VITE_API_TARGET` yang disyaratkan validator. | Proxy `/api` dan `/socket.io` memakai target API; tidak mencakup upload path. Bisa menuju backend lain jika target runtime berbeda. | **Lebih sederhana daripada Next tetapi tetap butuh canonical target mapping dan launcher.** |
| Satu launcher test-runtime (satu Express + kedua frontend) | Parent dapat melakukan preflight sekali sebelum spawn; setiap child mesti mendapat environment bersih dan target terikat pada bukti yang sama. | Existing `dev-single` bukan launcher ini; tidak ada jaminan single-instance atau tidak ada bypass lewat entry point lain. Default/fallback dan actual env unknown. | Tujuan arsitektur yang koheren, tetapi Next direct Prisma, cleanup, callbacks, cache, storage dan egress belum tertutup. | **Target akhir yang direkomendasikan setelah blocker ditutup; jangan dijalankan sekarang.** |

### Rekomendasi titik integrasi

Rancang **entry point test-only terpisah** yang tidak static-import aplikasi, menjalankan validasi dan verifikasi terlebih dahulu, lalu memuat tepat satu backend Express secara lazy. Launcher production/general development tidak diubah dalam Gate 2F. Launcher khusus itu harus menjadi satu-satunya cara yang didukung untuk test-runtime dan perlu bukti coverage/penolakan semua jalur bypass.

Ini adalah rancangan, bukan pernyataan bahwa wrapper sendiri menutup `server.js`, `dev-server.js`, CLI, Next route, atau jalur lain. Sebelum implementasi, Gate 2G perlu menyetujui model enforcement untuk jalur-jalur tersebut. Next/Vite baru boleh diluncurkan setelah backend target tunggal dipastikan; Next tidak boleh dijalankan sebelum direct Prisma payment route mendapatkan keputusan arsitektur dan enforcement yang disetujui.

## 6. Urutan startup yang direkomendasikan

Urutan berikut mempertahankan urutan internal Gate 2E **validator → verifier → loader**. “Trust” yang masuk ke validator pada tahap pertama hanya kandidat data; autentisitasnya belum boleh diklaim sebelum tahap verifikasi.

1. **Minimal launcher:** dijalankan dari entry point eksplisit, tanpa import aplikasi/framework/Prisma/provider, tanpa dotenv dan tanpa `process.env` inheritance.
2. **Sumber konfigurasi disetujui:** launcher membaca satu profil/manifest test inert dari sumber yang disetujui operator. Manifest berisi identitas/resource/reference saja, bukan secret value. Jangan mengambil runtime target dari `.env` atau fallback.
3. **Normalisasi:** parse/validasi input dengan schema tertutup, tolak unknown/duplicate/ambiguous values, hasilkan plain-data baru yang inert, kemudian bekukan snapshot/canonical representation. Pembuatan object arbitrary oleh plugin/caller tidak diterima.
4. **Trust/evidence kandidat:** launcher memperoleh manifest trust/evidence dari sumber terpisah dari profil konfigurasi. Mekanisme/format dan owner sumber belum tersedia pada source saat ini.
5. **Gate 2E pure validator:** jalankan `validateTestRuntimeConfig(config, candidateTrust, now)` tanpa I/O. Jika gagal, tidak memanggil verifier, loader, atau spawn apa pun.
6. **Verifier independen:** verifier yang implementasinya dipercaya memverifikasi autentisitas evidence terhadap trust anchor yang independen, issuer/scope/subject/audience/freshness/expiry/revocation, resource host/database/network/storage, dan binding ke canonical digest versi config serta trust yang sama dengan hasil validator. Jangan menerima sekadar bool atau status env.
7. **Hasil verifier terikat:** verifikasi harus menghasilkan konteks/receipt terikat (misalnya digest + evidence ID/version + expiry + audience), bukan hanya `{ ok: true }`. Konfigurasi/trust untuk loader harus merupakan snapshot immutable yang identik dengan yang diverifikasi. Ini prasyarat desain; Gate 2E sekarang belum menjaminnya.
8. **Failure handling:** pada kegagalan/missing/ambiguous/stale evidence, tulis hanya kode statis ke stderr, set exit non-zero, jangan retry, jangan fallback, jangan import aplikasi, jangan spawn child dan jangan cleanup resource.
9. **Lazy application loader:** hanya setelah semua tahap di atas lulus, loader melakukan satu dynamic import/spawn eksplisit untuk backend yang telah ditetapkan. Tidak ada `require` aplikasi di closure/module top-level launcher.
10. **Clean runtime environment:** untuk child, buat env baru dari allowlist yang disetujui; jangan spread `process.env`. Penghapusan/penonaktifan `dotenv` pada jalur test harus dirancang eksplisit karena `backend/server.cjs` saat ini selalu memuat dotenv di baris 1.
11. **Side effects terurut:** Prisma/DB client, Express/listen, Socket.IO, upload, cleanup/provider route hanya diizinkan setelah gerbang yang secara khusus mencakupnya lulus. Jangan memanggil `/api/health` untuk identitas database. Jangan start cleanup otomatis atau provider sampai policy-nya disetujui dan ditegakkan.
12. **Frontend/proxy:** setelah Express test target tunggal siap dan tervalidasi, launcher boleh memulai Vite/Next/proxy dengan target yang sama. Next tetap diblokir sampai route direct Prisma ditangani. Jangan gunakan existing cache-mutating Next launcher sebelum cache test terpisah terbukti.

```mermaid
sequenceDiagram
    actor O as Operator
    participant L as Minimal test launcher
    participant C as Config source / normalizer
    participant V as Gate 2E bootstrap
    participant P as Gate 2B pure validator
    participant E as Independent evidence verifier
    participant A as Lazy application loader
    participant X as Express test child
    participant F as Approved frontend/proxy children

    O->>L: Explicit approval and profile identity
    L->>C: Read approved inert profile; no dotenv or secrets
    C-->>L: Normalized immutable config snapshot
    L->>V: config + candidate trust + evidence + callbacks
    V->>P: validateTestRuntimeConfig(config, trust, now)
    P-->>V: pass/fail (consistency only)
    alt Validator rejects
        V-->>L: sanitized failure code
        L-->>O: non-zero exit; no import, spawn, retry, or fallback
    else Validator accepts candidate data
        V->>E: verify evidence and bind exact config/trust digests
        E-->>V: independently verified binding or reject
        alt Evidence is missing, invalid, stale, or mismatched
            V-->>L: sanitized failure code
            L-->>O: non-zero exit; no application load
        else All preflight evidence passes
            V->>A: invoke lazy loader once
            A->>X: spawn one Express child with clean allowlisted env
            X-->>A: approved readiness signal
            A->>F: start only approved Next/Vite/proxy children
            F-->>L: owned-child lifecycle
        end
    end
```

Diagram adalah desain target, bukan bukti verifier, environment builder, child launcher, atau readiness signal tersebut telah dibuat. DB connection identity verification yang memerlukan koneksi nyata tidak boleh dilakukan sebelum host/network/DB resource dibuktikan dan owner memberi approval tersendiri; pure validator bukan pengganti prosedur itu.

## 7. Matriks target API, proxy, callback, dan upload

| Surface | Pembacaan source saat ini | Risiko untuk single-backend test |
|---|---|---|
| Gate 2B API target | Validator mengharuskan `VITE_API_TARGET`, `NEXT_API_TARGET`, `BACKEND_INTERNAL_URL` (`test-runtime-config-validator.cjs:31,518–560`). | Ketiga nama itu belum terikat ke semua variable/target source aplikasi. |
| Vite | `loadEnv` lalu `API_TARGET || http://localhost:${PORT || 3000}`; `/api` dan `/socket.io` memakai target sama (`vite.config.js:18–35`). | Fallback localhost bukan bukti backend test; tidak mencakup `/uploads`. |
| Next rewrites | `API_TARGET || http://127.0.0.1:3000`; hanya `/api/events`, `/api/merch`, `/api/catalog`, `/api/auth/me`, `/api/payments` (`next.config.mjs:3,10–17`). | Tidak ada rewrite `/api/admin/*` atau `/socket.io`; coverage API tidak penuh. |
| Next BFF/auth | `lib/express-auth.ts:21` menggunakan `BACKEND_INTERNAL_URL || API_TARGET || localhost`. API routes bervariasi: sebagian menggunakan kedua env tersebut, sebagian hanya `BACKEND_INTERNAL_URL`; contoh `app/api/juri/score/route.ts:7`, `app/api/participant/voice-notes/[noteId]/audio/route.ts:9`, `app/api/participant/dashboard/route.ts:7`. | Request relay dapat berbeda target dan fallback. Nilai aktual **UNKNOWN**. |
| One-port dev proxy | Express target `API_TARGET`/`PORT`; Next target `NEXT_DEV_TARGET`/`NEXT_DEV_PORT`; Vite target `VITE_DEV_TARGET`/`VITE_INTERNAL_PORT`, semuanya loopback fallback (`dev-proxy.cjs:8–11`). Pemilihan Next prefix terjadi sebelum Express prefix (`:38–60`); `/api/` selain prefix Next jatuh ke Express, termasuk `/api/admin/*`. | Perilaku source berbeda dari Next rewrites; ingress yang benar-benar aktif **UNKNOWN**. Proxy juga memuat dotenv dan membuka listener. |
| Socket.IO | Express membentuk Socket.IO saat import (`server.cjs:125–126`); Vite mengarahkan `/socket.io` ke `API_TARGET` dengan WebSocket (`vite.config.js:31–35`); dev proxy memilih Express untuk `/socket.io/` (`dev-proxy.cjs:47`). | Tidak ada satu target terverifikasi lintas jalur; CORS/origin runtime unknown. |
| Upload | Express menggunakan `UPLOAD_DIR`/`PRIVATE_UPLOAD_DIR` dengan default direktori project (`server.cjs:78–79`), lalu melayani `/uploads` (`:7749`) dan menulis file di handler request. Dev proxy meneruskan `/uploads/` dan `/private-uploads/` ke Express (`dev-proxy.cjs:47`); Vite proxy tidak memiliki aturan upload khusus. | Storage terpisah, path canonical, ACL dan reparse-point safety **UNKNOWN**. |
| OAuth/callback/payment | OAuth callback berasal dari `APP_URL`/`GOOGLE_CALLBACK_URL` dengan fallback local (`server.cjs:86–88,806–922`); Express Midtrans notification di `:4755`; Next webhook QR URL memiliki fallback `https://rekapbaris.com` (`app/api/payments/webhook/route.ts:77`). | Tidak menyatakan target runtime aktif, tetapi source memiliki jalur yang dapat mengarah ke callback/provider production bila config/runtime salah. Egress/provider blocking **UNKNOWN**. |
| Admin API | Express memiliki `/api/admin/*` routes (mis. `server.cjs:2137,3184,5340,7629`); dev proxy catch-all API mengirim ke Express, tetapi Next rewrite list tidak mencakup admin. | Akses Next direct vs outer proxy belum terbukti konsisten; jangan klaim semua route memakai satu backend. |

Tidak ditemukan nilai aktual `API_TARGET`, `BACKEND_INTERNAL_URL`, database, callback, atau environment runtime dalam audit ini. Fallback source bukan bukti target test dan nilai environment aktif **UNKNOWN**.

## 8. Risiko bypass, fail-open, dan blocker kritis

### Risiko arsitektur yang dibuktikan

1. **Express import side effects:** `server.js` static-imports backend; backend memuat dotenv dan Prisma sebelum `listen`. Guard pasca-import tidak efektif.
2. **Entry point alternatif:** `dev-server.js`, `npm start`, `npm run start:next`, launcher dev, Next CLI, Prisma seed/migration mempunyai jalur sendiri. Satu wrapper tidak otomatis mengendalikan semuanya.
3. **Direct Next Prisma:** payment webhook melewati Express dan dapat menulis database/mengirim WhatsApp. Keterjangkauan route tidak dibuktikan, tetapi source path ada.
4. **Side effects existing tetap hidup setelah loader:** backend memasang cleanup harian dan initial cleanup; upload writes; OAuth/Midtrans/WhatsApp callsites tetap tersedia. Validator flags tidak mengubah perilaku source.
5. **Dotenv dan environment inheritance:** launcher baru yang membuat child env bersih tetap belum cukup jika backend menjalankan `dotenv.config()`; existing dev launchers juga mewariskan env.
6. **Target divergence/fallback:** validator variable names berbeda dari beberapa konfigurasi actual; proxy/rewrites/BFF/Socket.IO/upload tidak konsisten penuh.
7. **Cache mutation:** Next launcher memanggil helper yang dapat copy/move/junction/rm cache. Tidak boleh disertakan dalam runtime sebelum cache target terpisah disetujui.
8. **Verifier callback trust:** bootstrap tidak mengautentikasi implementasi verifier yang dipasok caller. Bentuk `{ok:true}` sendiri bukan proof.
9. **TOCTOU/mutasi input:** verifier menerima trust yang sama tetapi tidak menerima config; loader kemudian menerima config/trust asal tanpa immutable snapshot atau digest proof. Trust dapat dimutasi oleh verifier dan config tetap dapat berubah melalui alias caller selama proses await.
10. **Failure bukan stop-process:** bootstrap tidak melakukan `process.exit`/spawn cancellation; caller yang mengabaikan hasil bisa melanjutkan.

### Prasyarat infrastruktur yang tetap UNKNOWN

| Syarat | Status | Bukti berikutnya yang dibutuhkan |
|---|---|---|
| Database khusus test dengan identitas cluster/database/schema/role dan credential runtime test | **UNKNOWN** | Bukti operator/DBA yang mengikat resource dan reference credential tanpa mengungkap nilainya. |
| PostgreSQL Windows lokal yang telah diverifikasi identitas dan isolasinya | **UNKNOWN** | Bukti host/instance/role/network yang ditinjau operator; jangan mengasumsikan local berarti isolated. |
| Pemisahan fisik/jaringan dari production dan staging, tanpa route/peering | **UNKNOWN** | Network topology, routes, security policy dan bukti tidak ada jalur antar-environment. |
| Egress deny-by-default efektif (IPv4/IPv6, DNS, proxy, alternate route) | **UNKNOWN** | Verifikasi kontrol firewall/network independen; environment flag tidak cukup. |
| Storage test khusus, mount/ACL/realpath/reparse-point dan owner | **UNKNOWN** | Bukti path canonical/disposable serta tidak berbagi dengan uploads/cache production/staging. |
| Owner dan masa berlaku resource/trust/evidence | **UNKNOWN** | Resource owner, expiry, renewal/revocation dan sumber trust independen. |
| `.env`/target runtime aktual | **UNKNOWN** | Tidak diperiksa; dibutuhkan prosedur operator tanpa membuka nilainya dalam laporan/chat. |
| Provider/callback benar-benar diblokir | **UNKNOWN** | Route policy plus egress controls yang diuji secara terisolasi setelah approval. |
| Browser E2E runtime terisolasi | **UNKNOWN** | Runner/host/browser policy dan endpoint allowlist yang disetujui. |

Selain itu, voice-note cleanup, Next direct payment webhook, dan API target/rewrite parity tetap blocker yang harus ditangani dengan keputusan owner, bukan asumsi atau environment variable saja.

## 9. Urutan Gate 2G–2K yang diusulkan

Tidak satu pun gate di bawah disetujui oleh laporan ini. Setiap tahap membutuhkan persetujuan eksplisit terpisah; runtime baru pada Gate 2K.

| Gate | Tujuan dan kandidat area/file | Prasyarat | Lulus / gagal | Test diperbolehkan dan dilarang | Persetujuan |
|---|---|---|---|---|---|
| **2G — Integration Contract and Entry Point Design** | Menetapkan canonical config/evidence schema, trusted verifier contract, digest/immutability semantics, entrypoint coverage, route/target manifest, cleanup/provider policy, dan satu test-runtime launcher. Kandidat dokumentasi/desain saja; belum ubah source. | Review temuan Gate 2F; pemilik backend, payment, infra dan test menyetujui cakupan. Tetapkan resolver untuk direct Next Prisma dan bypass. | **Lulus:** kontrak eksplisit mengikat validator input, trust, evidence, callback dan semua entrypoint; fail-closed/error/ownership disepakati. **Gagal:** masih ada UNKNOWN mengenai callback binding, route coverage, launcher entrypoints atau side effect aktif. | Boleh review statis/mock yang telah disetujui. Dilarang menjalankan aplikasi, DB, browser atau provider. | Approval desain kontrak/entrypoint saja. |
| **2H — Isolated Test Runtime Preconditions** | Mengumpulkan dan memverifikasi bukti infra: test DB, credential references, network separation/no peering, outbound deny, upload/cache isolation, owner/expiry, host dan runtime target. | Pemilik/operator memberi evidence independen dan redacted; tidak menggunakan `.env` sebagai bukti. | **Lulus:** seluruh prasyarat Gate2F dibuktikan dan verifier dapat mengecek evidence/scope/expiry secara independen. **Gagal:** missing/stale/ambiguous evidence atau ada route/egress/storage yang tidak tertutup. | Boleh pemeriksaan dokumen/config bukti yang disetujui tanpa menyingkap secret. Dilarang koneksi DB, migration, seed, server, service eksternal, atau uji egress sampai ada scope/approval khusus. | Approval operator/DBA/network/storage owner dan test owner. |
| **2I — Minimal Bootstrap Integration Implementation** | Implementasi terbatas launcher test-only dan integrasi guard di batas import yang disepakati; kandidat file baru `scripts/` dan mungkin entrypoint/bootstrap source. Penyesuaian `server.js`/`backend/server.cjs` hanya jika Gate2G mengesahkan dan perubahan dipisah; Next webhook tidak diubah tanpa payment approval. | Gate2G disetujui; Gate2H lulus; test context immutability/digest verifier telah ditentukan; daftar bypass ditutup. | **Lulus:** tidak ada app import/child spawn sebelum semua pemeriksaan pass; satu Express child menggunakan env allowlist; error fail closed; clean stop hanya owned child. **Gagal:** static import, dotenv, fallback, direct Next Prisma/provider/cleanup masih dapat lewat. | Unit/mock source-level saja. Dilarang runtime, DB, browser, provider, migration/seed dan file cleanup. | Approval implementasi scope sempit; approval khusus payment/business flow jika disentuh. |
| **2J — Unit and Static Integration Verification** | Test urutan import, validator/verifier binding, immutable config/trust, lazy loader, launcher spawn ordering, clean env, route target manifest, bypass paths, error handling dan child ownership. Kandidat test baru saja. | Gate2I selesai; coverage matrix dan failure model disetujui; fixture sintetis. | **Lulus:** seluruh failure tests membuktikan tidak ada import/spawn/fallback; static checks mencakup entrypoint/transitive import policy dan tidak memberi klaim runtime. **Gagal:** callback dapat memutasi context, test memerlukan service nyata, atau jalur bypass tidak diuji. | Mock/static tests saja; tidak ada server/browser/DB/network/provider. | Approval test-only verification. |
| **2K — Controlled Local Runtime Readiness** | Uji terbatas pada host/resource test yang disetujui, dimulai dari launcher yang lulus; verifikasi readiness, owned-child lifecycle, route, DB identity setelah approved isolation check, upload sentinel terpisah, dan no-egress policy. | Gate2H lulus; Gate2I dan 2J lulus; runtime window, operator, synthetic data, stop/incident plan dan daftar endpoint disetujui. | **Lulus:** identitas DB/host/path cocok evidence; tidak ada akses prod/staging/provider; hanya proses/resource owned aktif; observability dan stop plan bekerja. **Gagal:** mismatch apa pun, egress tidak terbukti, unexpected child/target, cleanup/data mutation tidak disetujui. | Hanya runtime scope yang secara eksplisit diizinkan. Migration, seed, DB write, provider, browser E2E, atau network egress tidak otomatis diizinkan oleh gate ini; perlu approval terpisah sesuai aksi. | Approval tertulis operator/owner dan user sebelum runtime. |

**Urutan yang direkomendasikan:** 2G → 2H → 2I → 2J → 2K. Gate 2H harus lulus sebelum integrasi runtime dieksekusi; Gate 2I/2J boleh memakai unit/static/mock saja. Persetujuan audit Gate 2F bukan persetujuan memulai Gate 2G, implementasi, atau runtime.

## 10. File yang diperiksa

### Gate evidence

- `docs/audit/ADMIN_EVENT_SUMMARY_GATE_2B_PURE_VALIDATOR_REPORT.md`
- `docs/audit/ADMIN_EVENT_SUMMARY_GATE_2C_RUNTIME_GUARD_INTEGRATION_AUDIT.md`
- `docs/audit/ADMIN_EVENT_SUMMARY_GATE_2D_ENTRYPOINT_SIDE_EFFECT_ARCHITECTURE_AUDIT.md`
- `docs/audit/ADMIN_EVENT_SUMMARY_GATE_2E_IMPORT_SAFE_BOOTSTRAP_REPORT.md`
- `backend/test-runtime-config-validator.cjs`
- `backend/test-runtime-bootstrap.cjs`
- `tests/test-runtime-bootstrap.test.cjs`

### Entry point/runtime source

- `server.js`, `dev-server.js`, `backend/server.cjs`, `backend/prisma-adapter.cjs`, `backend/judge-voice-notes.cjs`
- `lib/prisma.ts`, `lib/express-auth.ts`, `app/api/payments/webhook/route.ts`, `app/api/**` (pencarian Prisma dan target)
- `next.config.mjs`, `vite.config.js`
- `scripts/dev-single.cjs`, `scripts/dev-run.cjs`, `scripts/dev-proxy.cjs`, `scripts/dev-preflight.cjs`, `scripts/next-dev-launcher.cjs`, `scripts/prepare-next-dev-cache.cjs`
- `prisma/seed.js`, `package.json`, `backend/whatsapp.cjs`, `utils/email.js`

Tidak membuka `.env`; tidak membaca isi ZIP, secret, credential, maupun connection string.

## 11. Baseline Git dan perubahan

| Pemeriksaan | Sebelum audit | Sesudah audit |
|---|---|---|
| Branch | `audit/master-repository` | `audit/master-repository` |
| HEAD | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` |
| Modified | 42 | 42 |
| Deleted | 67 | 67 |
| Untracked status entries | 35 | 35 |
| File audit di `docs/audit/` | 40 | 41 |

Satu-satunya file yang dibuat oleh audit ini adalah laporan baru ini. Direktori `docs/audit/` sudah untracked sebelum audit, sehingga penambahan file di dalamnya tidak mengubah jumlah entri untracked pada `git status --short`. Tidak ada source, test, config, package/dependency, schema, migration, data, atau runtime file yang diubah. Semua 67 intentional deletions tetap dipertahankan.

`git diff --check` selesai dengan exit code 0. Git hanya menampilkan peringatan konversi line ending untuk file baseline yang sudah modified: `backend/server.cjs`, `deploy/nginx/rekapbaris.conf`, dan `prisma/schema.prisma`. Karena laporan ini untracked di direktori yang juga sudah untracked, `git diff --check` tidak memeriksa isi laporan baru; laporan diperiksa dengan pembacaan ulang.

Metadata tiga ZIP yang diperiksa tanpa membaca isinya sebelum/sesudah tetap: `RekapBaris-01-Frontend.zip.zip` 1,541,418 byte; `RekapBaris-02-Backend.zip.zip` 161,448 byte; `next.config.zip` 502,064,021 byte. Ketiganya tidak dibuka, diubah, dipindahkan, atau dihapus.

Tidak ada operasi Git destruktif. Tidak ada runtime, database, VPS, production, staging, browser, aplikasi, provider, atau layanan eksternal yang dijalankan/diakses. Tidak ada implementasi bootstrap, perubahan entry point, maupun pekerjaan Gate 2G yang dimulai.

## 12. Kesimpulan dan keputusan

**Gate 2F menyimpulkan NOT READY untuk integrasi bootstrap atau local runtime.** Rancangan target yang direkomendasikan adalah launcher test-only baru dengan konfigurasi inert, verifier independen yang membuktikan binding, hasil immutable/digest-bound, environment child allowlist, dan lazy loading satu Express backend. Namun, desain ini baru layak dibawa ke Gate 2G setelah persetujuan eksplisit, dan tidak mengatasi sendiri bypass existing.

Sebelum implementasi/runtime, pemilik/operator masih harus membuktikan isolated test DB, host/network separation, no production/staging route or peering, outbound deny-by-default, storage/cache test terpisah, credential/reference runtime khusus, owner/expiry, konsistensi target/proxy, serta penanganan payment webhook Next dan cleanup terjadwal. **Tidak ada kesimpulan bahwa resource tersebut tersedia atau tidak tersedia; statusnya UNKNOWN.**

Berhenti di Gate 2F. Gate 2G belum dimulai dan menunggu review serta persetujuan pengguna.
