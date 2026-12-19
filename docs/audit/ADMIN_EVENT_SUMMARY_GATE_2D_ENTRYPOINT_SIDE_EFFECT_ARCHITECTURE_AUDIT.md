# Gate 2D — Audit Desain Pemisahan Side Effect dan Entry Point

**Jenis:** audit teknis read-only  
**Status:** **NOT READY** untuk implementation planning yang aman  
**Kesimpulan:** source menunjukkan beberapa entry point yang memuat side effect sebelum guard dapat dipanggil, satu route Next.js yang memakai Prisma langsung, target API/proxy yang tidak seragam, serta side effect otomatis/provider. Rencana bertahap dapat disusun, tetapi belum ada bukti identitas database test, isolasi host/network/storage, atau egress. Tidak ada implementasi yang dimulai.

## 1. Executive summary

1. `backend/server.cjs` adalah modul aplikasi dengan side effect saat import: `dotenv.config()`, eager imports, `new PrismaClient(...)`, konfigurasi upload dan provider, konstruksi HTTP/Socket.IO, serta timer cleanup. Guard yang baru dipanggil setelah modul tersebut di-import tidak memenuhi urutan fail-closed.
2. `scripts/dev-single.cjs` langsung memulai empat child dan menyalin seluruh `process.env`. `scripts/dev-run.cjs` juga meneruskan `process.env`. `scripts/dev-proxy.cjs` memuat dotenv dan mulai listen pada level modul. `scripts/next-dev-launcher.cjs` memodifikasi environment dan menyiapkan cache melalui operasi filesystem sebelum memanggil Next.
3. Pencarian seluruh `app/` menemukan satu jalur Prisma langsung di Next: [webhook pembayaran Next](../../app/api/payments/webhook/route.ts#L1), melalui [lib/prisma.ts](../../lib/prisma.ts#L1). Jalur itu melakukan query/update transaksi dan dapat mengirim WhatsApp. Jalur pembayaran Express yang ditemukan memiliki path berbeda (`/api/payments/midtrans/notification`). Apakah route Next tersebut terjangkau melalui suatu deployment/runtime tertentu tidak dapat dipastikan dari source saja.
4. Route BFF/API Next lain yang ditemukan meneruskan request ke Express dengan `fetch`; beberapa server component juga memanggil Express. Namun target dan fallback berbeda-beda. Konfigurasi validator Gate 2B meminta `VITE_API_TARGET`, `NEXT_API_TARGET`, dan `BACKEND_INTERNAL_URL`, sedangkan konfigurasi Vite/Next yang diperiksa memakai `API_TARGET`; nama target validator belum terhubung konsisten ke runtime.
5. `/api/admin/*` tidak tercantum pada rewrites Next. Konfigurasi dev one-port dan Nginx yang diperiksa mengarahkan catch-all `/api/` ke Express, tetapi akses langsung ke Next tidak memiliki rewrite tersebut. Routing efektif bergantung pada ingress yang digunakan; runtime aktual **UNKNOWN**.
6. Cleanup voice note berjalan terjadwal dan satu detik setelah Express listen; fungsi cleanup menghapus file kedaluwarsa dan row database. Upload juga menulis ke direktori lokal. Hal ini tidak boleh aktif sebelum database/path dibuktikan test-only dan perilakunya disetujui.
7. Midtrans, Google OAuth, Fonnte/WhatsApp, redirect/callback, SMTP helper, Socket.IO, dan cache Next memiliki jalur side effect tersendiri. Flag konfigurasi saja tidak membuktikan pemblokiran route atau egress.
8. Rekomendasi: rancang bootstrap import-safe dan unit test dahulu; pisahkan audit/migrasi jalur Prisma; konsolidasikan routing; buat launcher bersih dengan child lifecycle yang dimiliki; baru kemudian lakukan preflight dengan bukti operator independen. Gate ini **bukan** izin implementasi, koneksi DB, migration, provisioning, atau runtime test.

## 2. Scope, metode, dan baseline Git

Audit dilakukan statis terhadap working tree saat ini: Express entry point/server/adapter/cleanup, seluruh route di `app/api/**`, pemakaian `lib/prisma.ts` dan `lib/express-auth.ts`, script launcher/proxy/cache/preflight, Prisma seed/schema/package scripts, Vite/Next config, Socket.IO clients, serta konfigurasi Nginx yang ada. Referensi line menunjuk isi working tree, yang memuat perubahan lokal; bukan pernyataan bahwa isi tersebut sama dengan HEAD.

Tidak membuka `.env` atau file rahasia dan tidak mencatat nilai credential/token/URL koneksi. Tidak menjalankan aplikasi, test, build, server, browser, Prisma CLI, DB, migration, seed, provider, VPS, production, staging, atau layanan eksternal. Tidak mengubah source/config/data/ZIP dan tidak menjalankan operasi Git yang mengubah worktree.

| Ukuran Git | Sebelum | Sesudah |
|---|---|---|
| Branch | `audit/master-repository` | `audit/master-repository` |
| HEAD | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` |
| Modified | 42 | 42 |
| Deleted | 67 | 67 |
| Untracked | 33 | 33 |

Baseline sama dengan yang ditetapkan. Semua 67 deleted adalah intentional deletions dan tetap dipertahankan. ZIP pengguna tidak dibuka atau diubah. Laporan ini adalah satu file baru dalam `docs/audit/`, direktori yang sudah berstatus untracked sebelum audit; tidak ada file lain yang diedit oleh Gate 2D.

## 3. Peta entry point dan import/dependency graph

### 3.1 Entry point yang ditemukan

| Entry point | Urutan dan dependency yang terbukti dari source | Kesimpulan guard |
|---|---|---|
| `npm start` → [server.js](../../server.js#L1) | `server.js` melakukan static import `backend/server.cjs`; package script `start` menjalankan `node server.js` ([package.json](../../package.json#L20)). | Static dependency aplikasi dimuat sebelum kode `server.js` dapat menjalankan preflight setelah import. |
| `dev-server.js` | Menetapkan default `PORT`/`NODE_ENV`, lalu dynamic import `server.js` ([dev-server.js](../../dev-server.js#L1)). Import itu mencapai `backend/server.cjs`. | Ada kesempatan kode sebelum `server.js`, tetapi saat ini hanya default env; tidak ada guard. Import backend tetap memicu side effect. |
| `npm run dev` / `dev:single` | Package script menjalankan [dev-single.cjs](../../scripts/dev-single.cjs#L1). Script membentuk `childEnv` dari `...process.env` dan memanggil `spawn` untuk Express/nodemon, Vite, Next launcher, dan proxy ([dev-single.cjs](../../scripts/dev-single.cjs#L14), [#L79](../../scripts/dev-single.cjs#L79), [#L105](../../scripts/dev-single.cjs#L105)). | Tidak ada preflight keamanan; semua child mulai berurutan dalam loop tanpa health/identity gate antarchild. |
| `dev:server`, `dev:client`, `dev:next`, `dev:all` | Package scripts menjalankan `dev-preflight.cjs` untuk port dan/atau `dev-run.cjs`; `dev:all` memakai `concurrently` ([package.json](../../package.json#L9), [#L11](../../package.json#L13), [#L15](../../package.json#L15)). `dev-run.cjs` spawn dengan `env: process.env` ([dev-run.cjs](../../scripts/dev-run.cjs#L18)). | `dev-preflight` hanya memeriksa port dengan membuat server TCP lokal sementara ([dev-preflight.cjs](../../scripts/dev-preflight.cjs#L10)); itu bukan pemeriksaan trust/DB. `dev-run` tidak membersihkan environment. |
| Next dev launcher | [next-dev-launcher.cjs](../../scripts/next-dev-launcher.cjs#L1) membaca/mengubah `NODE_PATH`, memanggil `prepareNextDevCache`, mungkin menetapkan `NEXTAUTH_URL`, lalu `require(nextCli)` ([#L14](../../scripts/next-dev-launcher.cjs#L14), [#L24](../../scripts/next-dev-launcher.cjs#L24)). | Side effect filesystem/environment mendahului Next CLI. Tidak boleh dianggap launcher read-only atau sebagai preflight. |
| Dev one-port proxy | [dev-proxy.cjs](../../scripts/dev-proxy.cjs#L1) menjalankan `dotenv.config()` pada baris 3, membentuk tiga target pada baris 8–11, lalu membuat server dan `listen` di baris 150–152. | Import file proxy sendiri memuat dotenv dan aktivasi listener terjadi saat evaluasi modul; guard sesudah import tidak mendahuluinya. |
| Vite | Vite CLI memuat [vite.config.js](../../vite.config.js#L1); fungsi config memanggil `loadEnv(mode, process.cwd(), '')` dan menyusun proxy pada baris 17–35. | Membaca environment/file env saat startup config. Server Vite tidak dijalankan dalam audit ini. |
| Next | Next CLI memuat `next.config.mjs`, yang membaca `process.env.API_TARGET` pada level modul ([next.config.mjs](../../next.config.mjs#L1)). Route handlers dan server components memakai `process.env` serta `fetch`. | Source tidak membuktikan tepat kapan framework meng-import setiap route. Bila route webhook di-import, static import `lib/prisma.ts` membuat Prisma saat evaluasi modul. |
| Prisma CLI / seed | Package script menyediakan generate, validate, migrate, push, dan seed ([package.json](../../package.json#L22)); seed mengimpor `dotenv/config` pada baris 1, membuat Prisma client di dalam `runSeed()` ([prisma/seed.js](../../prisma/seed.js#L148)), lalu `$transaction` ([#L160](../../prisma/seed.js#L160)). | CLI ini berada di luar Express guard. Migrate/push/seed harus tetap menjadi operasi/gate tersendiri dengan approval eksplisit. |

### 3.2 Import graph ringkas

```text
npm start
└─ server.js [static import]
   └─ backend/server.cjs
      ├─ dotenv.config()
      ├─ eager imports: Express, Prisma, adapter, OAuth/Midtrans, helpers
      ├─ new PrismaClient(createPrismaAdapter())
      ├─ HTTP server + Socket.IO
      ├─ route/middleware registration + cleanup interval
      └─ server.listen() → initial cleanup timeout

npm run dev
└─ scripts/dev-single.cjs
   ├─ spawn(nodemon → dev-server.js → server.js → backend/server.cjs)
   ├─ spawn(Vite CLI → vite.config.js → loadEnv + proxy config)
   ├─ spawn(next-dev-launcher.cjs → cache FS operations → Next CLI)
   └─ spawn(dev-proxy.cjs → dotenv.config() → proxy server.listen())

Next CLI
├─ next.config.mjs → API_TARGET-based rewrites
├─ Next route/BFF handlers → server-side fetch → Express
└─ app/api/payments/webhook/route.ts
   └─ lib/prisma.ts → prisma-adapter.cjs → PrismaPg + new PrismaClient

Prisma CLI
├─ prisma migrate / db push / generate / validate
└─ prisma db seed → prisma/seed.js → dotenv/config → PrismaClient → transaction
```

### 3.3 Batas import terhadap side effect

- Entry point minimal baru yang **tidak** mengimpor server/config aplikasi diperlukan agar bisa memeriksa sebelum import. Menambahkan pemanggilan guard setelah `import './backend/server.cjs'` atau setelah `require(nextCli)` sudah terlambat.
- `backend/server.cjs` membuat Prisma client di module scope pada [baris 75](../../backend/server.cjs#L75); adapter membuat `PrismaPg` dari `DATABASE_URL` pada [backend/prisma-adapter.cjs](../../backend/prisma-adapter.cjs#L23). Tidak ditemukan `$connect()` eksplisit. Waktu socket DB pertama benar-benar dibuka **UNKNOWN** dari source; query seperti health dan cleanup terbukti request/background-time.
- Next route webhook mengimpor `lib/prisma.ts` statis ([route.ts baris 4](../../app/api/payments/webhook/route.ts#L4)); `lib/prisma.ts` membuat client pada module evaluation ([baris 16](../../lib/prisma.ts#L16)). Framework import/preload timing aktual **UNKNOWN**, sehingga asumsi “handler belum dipanggil” tidak cukup untuk menyatakan client belum dibuat.
- Socket.IO instance/handler dikonstruksi saat Express module evaluation ([backend/server.cjs baris 125–135](../../backend/server.cjs#L125)); penerimaan koneksi baru terjadi melalui server yang listen. Vite dan dev-proxy memiliki listener/process berbeda.
- Timer cleanup dibuat pada module evaluation di [backend/server.cjs baris 7783](../../backend/server.cjs#L7783); cleanup awal dijadwalkan setelah listen pada baris 7806–7808.

## 4. Peta side effect berdasarkan fase

| Fase | Bukti konkret | Side effect / ketidakpastian |
|---|---|---|
| Import-time: env/provider | `dotenv.config()` Express pada `backend/server.cjs:1`; `dotenv.config()` proxy pada `scripts/dev-proxy.cjs:1–3`; `dotenv/config` seed pada `prisma/seed.js:1`; Vite `loadEnv` pada `vite.config.js:17`. Express membaca banyak setting di `server.cjs:77–106`, dan membuat OAuth client (`:88`) serta Midtrans Snap (`:273`). | Environment dari file/proses memengaruhi konfigurasi; pemanggilan network oleh konstruktor SDK belum terbukti. Runtime values **UNKNOWN**. |
| Import-time: DB/socket/timer | Prisma client `backend/server.cjs:75`; Socket.IO `:125–126`; interval cleanup `:7783–7786`; Next `lib/prisma.ts:16`. | Ada client/adapter/socket/timer sebelum `listen`; kapan koneksi DB fisik terbuka tidak dapat disimpulkan. |
| Startup-time: process/listener | Empat `spawn` dari `dev-single.cjs:79–108`; `server.listen` Express `backend/server.cjs:7806`; dev proxy `scripts/dev-proxy.cjs:152`; `dev-preflight` membuka TCP listener sementara pada `:10–22`. | Beberapa listener dan child dapat aktif tanpa satu gate; preflight yang ada bukan preflight keamanan. |
| Startup-time: cache | `next-dev-launcher.cjs:14` memanggil `prepareNextDevCache`; fungsi pada `prepare-next-dev-cache.cjs:57–69` membuat direktori, bisa copy cache, dan pada `:78–105` membuat junction/rename; error/success path dapat memanggil `fs.rmSync` pada `:79`, `:99`, `:103`. | Operasi dapat memindah/menghapus cache/backup. Jangan menjalankannya sebagai bagian dari uji tanpa pemisahan lokasi serta approval. Tidak dijalankan dalam audit. |
| Request-time: DB | Express memasang route bisnis pada `backend/server.cjs`; `/api/health` menjalankan query (`:461–462`). Next webhook melakukan transaksi di `app/api/payments/webhook/route.ts:83–257`. | Read/write dapat menyentuh DB yang ditentukan runtime. Health query tidak membuktikan identitas DB. Target runtime **UNKNOWN**. |
| Request-time: file | Upload memakai Multer memory storage lalu `mkdir`/`writeFile` (misalnya `backend/server.cjs:573–574`, `2345–2346`, `3171–3172`, `3490–3498`, `7453–7458`); file dapat di-unlink pada rollback/error. Public `/uploads` dan static dirs diregistrasikan di `:7749–7756`; private file dikirim melalui route tertentu (`:3913`, `:6471`). | Default `UPLOAD_DIR` dan `PRIVATE_UPLOAD_DIR` berada di project root (`:78–79`). Isolasi canonical path, symlink/junction, ACL, mount, dan storage runtime tidak dibuktikan. |
| Request-time: providers/callback | OAuth redirect/token exchange: `backend/server.cjs:806–922`; Midtrans transaction create `:4338`; Express notification `:4755–...`; Fonnte `fetch` di `backend/whatsapp.cjs:91,137,158`; Next webhook juga dapat mengirim WhatsApp. | Membuat egress, memproses callback/webhook, dan/atau update DB. Provider disable flag tidak memblokir request jaringan. |
| Background | Cleanup initial pada listen (`backend/server.cjs:7806–7808`) dan interval harian (`:7783–7801`); retry delay berada dalam helper. `cleanupExpiredVoiceNotes` query dan unlink (`backend/judge-voice-notes.cjs:39–63`) lalu `deleteMany`. Socket voting subscribe melakukan DB query (`server.cjs:135–151`). | Timer/handler dapat memulai query dan delete tanpa request test eksplisit. Perlu feature boundary/disable yang eksplisit dan diuji sebelum backend boleh dijalankan. |
| SMTP | `utils/email.js:14–44` membaca SMTP env dan membuat transport/sendMail. Pencarian source `app`, `backend`, `lib`, `utils` tidak menemukan pemanggil layanan tersebut selain definisi/export di file itu. | Callsite/aktifnya SMTP pada runtime saat ini **UNKNOWN**; jangan menyimpulkan provider aman hanya karena callsite tidak ditemukan dalam pencarian statis. |
| Child lifecycle | `dev-single.cjs:62–108` mengelola map child dan memanggil `child.kill()`; `dev-run.cjs:18–42` spawn satu child dengan env parent. | Child map membatasi child langsung yang dikelola, tetapi source tidak membuktikan penghentian seluruh descendant process tree atau startup readiness. |

## 5. Desain urutan startup fail-closed

Desain target perlu memisahkan preflight executable, runtime guard, application bootstrap, Prisma initialization, web server startup, dan test launcher. Jangan membangun entry point baru dengan import statis modul aplikasi. Normalisasi input harus menghasilkan data inert dari format yang dibatasi (mis. parse JSON tanpa prototype/custom behavior), bukan menerima object JavaScript arbitrary dari caller.

1. Jalankan entry point minimal standalone, tanpa dotenv, framework, Prisma, Express, Socket.IO, ataupun import aplikasi.
2. Bangun environment child dari allowlist yang ditetapkan; jangan membaca atau menyalin `process.env` secara keseluruhan. Secret hanya dimasukkan setelah sumber trust menyetujui dan tidak dicatat.
3. Baca konfigurasi inert dari input eksplisit yang disetujui; normalisasi tipe, field, target, environment, refs, path, dan kategori. Missing/duplicate/unknown fields fail closed.
4. Ambil trust bundle/evidence dari sumber independen dengan issuer, signature, expiry, revocation/freshness, audience, dan binding ke machine/project/resource diverifikasi. Environment variable sendiri bukan bukti.
5. Jalankan pure validator Gate 2B atas normalized data dan trust allowlist; hasil sukses hanya membuktikan konsistensi input, bukan infrastruktur.
6. Sebelum import aplikasi, operator/runtime verifier membuktikan host/VM, network namespace/routes/peering, firewall egress, target DB+role, upload mount/path, dan masa berlaku/owner. Bila verifier perlu menyentuh DB, harus ada approval terpisah, koneksi terbatas read-only, dan target telah diverifikasi secara independen.
7. Hanya setelah semua pemeriksaan berhasil, bentuk immutable runtime context dan izinkan bootstrap dinamis. Bootstrap lalu menginisialisasi satu Prisma factory dengan satu URL/role yang sudah diikat ke bukti, kemudian Express app, lalu listen dan Socket.IO.
8. Next/Vite hanya mulai sebagai frontend/BFF setelah target Express dan path proxy lolos allowlist. Direct Prisma path di Next harus ditiadakan/dinonaktifkan untuk test runtime sebelum Next di-import.
9. Upload directory dibuat/diakses hanya setelah lokasi terisolasi diverifikasi. Cleanup terjadwal/provider callback tidak boleh aktif kecuali masing-masing gate secara eksplisit mengizinkan perilakunya.
10. Launcher menunggu health check yang tidak query DB sebelum layanan aktif; DB health/identity check baru dilakukan menggunakan prosedur terpisah yang sudah disetujui. Health check aplikasi saat ini melakukan query DB dan tidak boleh dipakai untuk membuktikan identity.

```mermaid
sequenceDiagram
    actor Operator
    participant L as Minimal launcher
    participant N as Normalizer
    participant T as Independent trust verifier
    participant V as Gate 2B pure validator
    participant I as Infrastructure verifier
    participant B as Application bootstrap
    participant P as Prisma factory
    participant E as Express
    participant F as Next/Vite

    Operator->>L: Explicit approval + approved test profile
    L->>L: Build allowlisted child env (no dotenv / env inheritance)
    L->>N: Read inert configuration/evidence inputs
    N-->>L: Normalized plain data or reject
    L->>T: Verify signed evidence, issuer, scope, expiry
    T-->>L: Verified trust bundle or reject
    L->>V: Validate normalized config + verified trust bundle
    V-->>L: Pass/fail; no I/O
    L->>I: Verify host, routes, egress, DB identity/role, storage
    I-->>L: Independent proof or reject
    alt Any check missing, ambiguous, stale, or mismatched
        L-->>Operator: Fail closed; do not import application
    else All preflight gates pass
        L->>B: Import/create application only now
        B->>P: Initialize one verified DB target
        B->>E: Create app, then listen
        B->>F: Start frontend/BFF with same Express target
        L->>L: Health-check owned children; no destructive cleanup
    end
```

Pure validator tidak dapat membuktikan signature/issuer sumber evidence, host yang sedang digunakan, DB URL/role/cluster aktual, tidak adanya jalur jaringan ke prod/staging, efektivitas deny-egress, nilai secret runtime yang benar-benar berbeda, canonical path/symlink/mount, atau bahwa child/route tidak memiliki bypass lain. Semua itu memerlukan bukti/operator control dan test integrasi yang disetujui secara terpisah.

## 6. Inventaris Prisma dan klasifikasi jalur

Pencarian `PrismaClient`, import `lib/prisma`, dan penggunaan `prisma.*` di seluruh `app/`, `backend/`, `lib/`, `scripts/`, dan `prisma/` menunjukkan jalur berikut. Tidak ditemukan pemakaian `DIRECT_URL` di source yang diperiksa; schema membaca `DATABASE_URL` ([prisma/schema.prisma](../../prisma/schema.prisma#L8)) dan adapter juga membaca `DATABASE_URL` ([backend/prisma-adapter.cjs](../../backend/prisma-adapter.cjs#L23)). Itu tidak membuktikan environment runtime bebas dari URL koneksi alternatif.

| Jalur | Cara dibuat / operasi statis | Fase dan Express | Klasifikasi serta risiko local test |
|---|---|---|---|
| Express persistence | `backend/server.cjs:18,75` membuat satu Prisma client melalui `createPrismaAdapter`; adapter mengambil URL dan pool settings dari `process.env` (`backend/prisma-adapter.cjs:23–42`). Banyak route melakukan operasi terhadap model aplikasi; cleanup juga memakai client yang sama. | Client saat module import; query saat request/background. **Melalui Express.** | **A** — perilaku production/business logic yang ada harus tetap tersedia dan tetap menjadi sumber persistence/authorization. Local test hanya boleh memakai satu DB test yang dibuktikan; cleanup harus ditangani khusus. |
| Direct Next webhook | `app/api/payments/webhook/route.ts:2–4` import Prisma dan `lib/prisma`; `lib/prisma.ts:16` membuat client saat module evaluation. Route melakukan `transaction.findUnique`, transaction/order updates, `$transaction`, event/registration/participant reads, lalu WhatsApp (`route.ts:83–257`). | Request webhook bila route di-import/dipanggil; client pada import. **Melewati Express.** | **D** — blocker arsitektur: route payment Next berdampingan dengan Express notification pada `/api/payments/midtrans/notification` (`backend/server.cjs:4755`). Jangan memindah atau mengubah flow webhook sebelum pemilik menyetujui desain dan parity/semantics direview. Untuk runtime test, **C** — wajib tidak dapat aktif sebelum keputusan dan egress/provider gate; kalau kelak dipusatkan, kandidat **B** (hanya Express menangani persistence/business logic). |
| Next BFF/API relay | Seluruh route di bawah menggunakan `fetch`/helper untuk mengirim ke Express, bukan import Prisma: account profile/photo; auth catch-all; juri score/voice audio; participant dashboard, events/register, orders, profile/photo, register, registrations, file, QR, receipt, roster, voice-notes/audio, assessment-history, roster photo; referensi target per route pada §7. | Request-time relay. Semestinya **B**; endpoint backend/tujuan aktual bergantung target env. | **B** — pertahankan Next sebagai BFF tipis; harus selalu mengarah ke Express test backend yang sama. Jangan memindahkan auth, authorization, predicate, atau business logic ke Next. |
| Next scoring legacy | `app/api/scoring/submit/route.ts:1–10` merespons HTTP 410 dan menyatakan endpoint lama nonaktif. Tidak menggunakan Prisma. | Request-time, tidak meneruskan DB. | **C** untuk uji—tetap nonaktif; jangan mengaktifkan atau mengganti perilakunya lewat gate ini. |
| Server components yang relay | `lib/express-auth.ts:21–30` fetch `/api/auth/me`; `app/juri/dashboard/page.jsx:15–20` fetch dashboard; `app/verifikasi-kwitansi/[code]/page.jsx:15–16` fetch verifikasi receipt. Tidak import Prisma. | Server-render/request-time. **Ke Express via fetch** bila target sesuai. | **B** — target harus disatukan dengan BFF; redirect halaman auth/role tidak boleh membuat kebijakan auth baru di Next. |
| Seed | `prisma/seed.js:5,9` import Prisma/adapter; `runSeed()` membentuk client `:158`, menjalankan `$transaction` `:160`. Seed menggunakan `user.findUnique`/`user.create` (`:112–145`). | CLI, DB writes. **Di luar Express.** | **C** — jangan dijalankan dalam local parity runtime; hanya melalui gate operasional khusus setelah DB/fixture approval. |
| Migration / db push / Prisma CLI | `package.json:22–31` menyediakan validate/generate/migrate status/migrate dev/db push/seed. Schema memakai `DATABASE_URL`. | CLI, bisa mengakses atau mengubah schema/DB bergantung command. **Di luar Express.** | **C** — jangan dijalankan oleh launcher/test; approval migration terpisah. `generate`/`validate` tidak dijalankan dalam audit. |

Pencarian statis di `app/` menemukan Prisma langsung hanya pada webhook di atas; seluruh pemanggil lain yang teridentifikasi termasuk BFF relay atau page-level Express relay. Ini adalah cakupan pencarian source saat ini, bukan bukti semua module dinamis/compiled route unreachable.

## 7. Matriks API target, proxy, Socket.IO, callback, dan upload

### 7.1 Target dan fallback dari source

| Surface | Pembacaan target/fallback yang terbukti | Implikasi |
|---|---|---|
| Vite proxy | [vite.config.js](../../vite.config.js#L17) memanggil `loadEnv(mode, process.cwd(), '')`; `API_TARGET` pada baris 19, fallback `http://localhost:${PORT || '3000'}`. `/api` dan `/socket.io` memakai target yang sama (`:26–35`), Socket.IO dengan `ws: true`. | Fallback dapat mengarah ke localhost/default; `VITE_API_TARGET` tidak dipakai di config ini. Vite proxy tidak menyebut `/uploads`. |
| Next rewrites | [next.config.mjs](../../next.config.mjs#L3) membaca `API_TARGET`, fallback `http://127.0.0.1:3000`; daftar rewrites `:8–17`: `/api/events`, `/api/merch`, `/api/catalog`, `/api/auth/me`, `/api/payments`. | Rewrite bukan daftar seluruh API. Tidak ada `/api/admin/*` atau `/socket.io`. Route handler Next tertentu dapat menangani path sendiri; urutan efektif route/rewrite tidak diuji di runtime. |
| BFF dan auth | `lib/express-auth.ts:21`, auth catch-all `app/api/auth/[...authPath]/route.ts:10`, dan mayoritas API menggunakan `BACKEND_INTERNAL_URL || API_TARGET || http://127.0.0.1:3000`. | Tidak ada validasi target bersama di helper; localhost adalah fallback. |
| BFF target hanya internal | `BACKEND_INTERNAL_URL || localhost` pada `app/api/juri/score/route.ts:7`, `app/api/juri/voice-notes/[noteId]/audio/route.ts:8`, `app/api/participant/voice-notes/[noteId]/audio/route.ts:9`, `app/api/participant/registrations/[registrationId]/voice-notes/route.ts:7`, `.../file/[kind]/route.ts:10`, serta `app/api/participant/events/[eventId]/register/route.ts:36`. | Tidak mengikuti `API_TARGET`; bisa berbeda dari Vite/Next rewrite/Express target. |
| BFF target internal/API | `BACKEND_INTERNAL_URL || API_TARGET || localhost` pada account profile/photo, auth catch-all, dan mayoritas participant profile/dashboard/events/orders/register/registrations/QR/receipt/roster/assessment-history serta roster photo. Contoh: [account profile](../../app/api/account/profile/route.ts#L7), [participant dashboard](../../app/api/participant/dashboard/route.ts#L7), [participant assessment](<../../app/api/participant/assessment-history/[registrationId]/route.js#L8>). | Semantik fallback konsisten dalam grup saja, bukan seluruh aplikasi. Actual values **UNKNOWN**. |
| Page-level relay | `lib/express-auth.ts:21`; [juri dashboard](../../app/juri/dashboard/page.jsx#L15); [receipt verification](<../../app/verifikasi-kwitansi/[code]/page.jsx#L15>) menggunakan B_I/API/localhost. | Menambah jalur server-side fetch di luar route handlers. |
| Dev one-port proxy | [dev-proxy.cjs](../../scripts/dev-proxy.cjs#L8) memakai `API_TARGET` atau localhost:`PORT` untuk Express; `NEXT_DEV_TARGET` atau localhost:`NEXT_DEV_PORT` untuk Next; `VITE_DEV_TARGET` atau localhost:`VITE_INTERNAL_PORT` untuk Vite (`:8–11`). Pemilihan: Next exact/prefix dahulu (`:27–45`), lalu Express prefixes `/api/`, `/socket.io/`, `/uploads/`, `/private-uploads/` (`:47`). | Tiga service target berbeda dan configurable. Seluruh `/api/participant/`/`/api/auth/` dipilih ke Next lebih dahulu lalu BFF dapat relay ke Express; API lain `/api/` jatuh ke Express. Actual target process **UNKNOWN**. |
| Nginx source config | [rekapbaris.conf](../../deploy/nginx/rekapbaris.conf#L68) mengarahkan Socket.IO ke backend; `/api/auth/`, `/api/participant/`, `/api/juri/` (kecuali `/api/juri/scoring/`), `/api/account/` diarahkan ke Next; catch-all `/api/` ke backend (`:293–357`); `/uploads/` ke backend (`:410`). | Source menunjukkan routing yang berbeda dari dev one-port. Upstream names bukan bukti host/runtime aktual. Tidak ada `/api/admin/*` khusus; catch-all API mengirimkannya ke backend. Tidak ditemukan `/private-uploads/` location khusus di config yang ditelusuri; aksesnya via endpoint Express yang sesuai atau fallback route perlu verifikasi operator. |
| Validator Gate 2B | Validator mengharuskan `VITE_API_TARGET`, `NEXT_API_TARGET`, `BACKEND_INTERNAL_URL`, dan `DATABASE_URL`/`DIRECT_URL` refs (`backend/test-runtime-config-validator.cjs:39–41,518–560`). | `VITE_API_TARGET` dan `NEXT_API_TARGET` tidak ditemukan sebagai target yang dibaca konfigurasi Vite/Next saat ini; validator field belum terikat ke `API_TARGET`, `NEXT_DEV_TARGET`, atau `VITE_DEV_TARGET`. `DIRECT_URL` tidak ditemukan pada adapter/schema source. |
| Database | Adapter hanya membaca `DATABASE_URL` (`backend/prisma-adapter.cjs:23–42`); schema `url = env("DATABASE_URL")` (`prisma/schema.prisma:8`). | Tidak ada verifikasi identity/role/cluster. Nilai URL tidak dibaca dalam audit; target aktual **UNKNOWN**. |
| Upload | `UPLOAD_DIR`/`PRIVATE_UPLOAD_DIR` pada `backend/server.cjs:78–79`, defaults relatif ke repo; akses file di request-time. | Bukan API target/proxy dan belum terbukti terisolasi. Dev proxy mengirim `/uploads/` dan `/private-uploads/` ke Express; Nginx source hanya mencantumkan `/uploads/`. |

### 7.2 API routes Next yang ditemukan

Semua file route handler saat ini di bawah `app/api/**` dicakup oleh pencarian:

- **Direct Prisma:** `/api/payments/webhook` saja, lihat §6.
- **Relay/BFF:** `/api/account/profile` dan `/photo`; `/api/auth/[...authPath]`; `/api/juri/score` dan `/voice-notes/:noteId/audio`; `/api/participant/assessment-history/:registrationId`, `/dashboard`, `/events`, `/events/:eventId/register`, `/orders`, `/profile`, `/profile/photo`, `/register`, `/registrations`, `/registrations/:registrationId/file/:kind`, `/qr`, `/receipt`, `/roster`, `/voice-notes`, `/roster/:memberId/photo`, `/voice-notes/:noteId/audio`.
- **Non-DB endpoint:** `/api/scoring/submit` mengembalikan 410.

Nama path di atas adalah pola route dari source, bukan hasil request runtime. BFF relay memakai target yang dijelaskan pada matriks §7.1.

### 7.3 `/api/admin/*`, Socket.IO, callback dan origin

- Next rewrite tidak mencakup `/api/admin/*`. Client Admin meminta `/api/admin/...`; Express menyediakan route summary di [backend/server.cjs](../../backend/server.cjs#L7285). Dalam source dev proxy, `/api/admin/...` tidak cocok prefix Next dan jatuh ke Express `/api/`; Nginx source juga mengarahkannya ke backend melalui catch-all `/api/`. Akses langsung ke Next tanpa outer proxy tidak memiliki mapping eksplisit. Jadi: **ada routing melalui outer proxy pada source config, tetapi bukan rewrite Next; runtime parity/ingress aktual UNKNOWN**.
- Client Socket.IO yang ditemukan memakai `io()` atau path `/socket.io` (contoh [TicketingPage.jsx](../../src/views/TicketingPage.jsx#L85), [EVotingPage.jsx](../../src/views/EVotingPage.jsx#L135), [ScoreEntry](<../../app/juri/scoring/[eventId]/[participantId]/ScoreEntry.jsx#L199>), [peserta dashboard](../../app/peserta/dashboard/page.jsx#L70)). Express CORS origin berasal dari `APP_URL` (`backend/server.cjs:86,128`). Vite socket proxy berbagi `API_TARGET`; dev one-port dan Nginx mengarahkan Socket.IO ke Express. Next rewrites tidak mengatur socket; origin/cookie/CORS aktual tidak diuji.
- Google OAuth callback default dibangun dari `APP_URL`/port dengan fallback localhost (`backend/server.cjs:86–87`); route redirect ke authorization provider pada `:842`, callback menukar token pada `:878–...`. Midtrans finish callback memakai `APP_URL` pada `:4338–4340`; QR/public URL memakai `PUBLIC_APP_URL`/`APP_URL` pada `:4720,4813–4822`. Next webhook QR URL fallback-nya `https://rekapbaris.com` pada [route.ts](../../app/api/payments/webhook/route.ts#L78). Target callback/origin runtime **UNKNOWN**.
- Redirect internal halaman Next (`redirect('/login')`, `/dashboard`, dll.) ditemukan pada server pages/layout; itu bukan bukti allowlist host eksternal. Redirect eksternal OAuth/provider tetap memerlukan larangan egress dan validasi URL tersendiri.

## 8. Penilaian side effect khusus

| Komponen | Kapan dan dampak | Kontrol yang dibutuhkan untuk local test | Dapat dicegah sebelum import? / bukti kurang |
|---|---|---|---|
| Voice-note cleanup | Timer dieksekusi saat import; initial cleanup satu detik setelah listen; meng-query DB, `unlink` file, menghapus row (`backend/server.cjs:7783–7808`; `backend/judge-voice-notes.cjs:39–63`). | Default-disabled pada test runtime; enable hanya dengan approval/fixture; scope DB/path yang telah diverifikasi; unit mock memastikan tidak terjadwal sebelum guard. | Ya, hanya jika bootstrap menghindari import server sampai lolos dan cleanup tidak dijadwalkan pada bootstrap. Bukti DB/path/owner/retention aktual **UNKNOWN**. |
| Upload filesystem/private assets | Directory paths dihitung saat import; write/mkdir saat request; static read dan private send saat request. | Temp path yang dialokasikan secara independen; realpath/reparse-point/mount/ACL verification; tidak menghapus direktori otomatis. | Import dapat dicegah, tetapi side effect request tetap harus dikontrol setelah listen. Path canonical dan storage isolation **UNKNOWN**. |
| Next cache | Launcher dapat copy/move/junction/rm cache sebelum Next import (`prepare-next-dev-cache.cjs:57–110`). | Cache test di lokasi baru dengan approval; jangan memakai helper existing tanpa audit khusus; jangan cleanup otomatis. | Ya, hindari import/launcher lama; bukti target filesystem/backup lifecycle belum tersedia. |
| Static serving | Express registrasikan `/uploads`, `public`, dan `dist` (`backend/server.cjs:7749–7756`); actual disk read terjadi pada request. | Hanya serve synthetic test content/path; pastikan private storage tak menjadi public. | Registrasi import-time; akses dapat dicegah sebelum import. Isi aktual tidak diperiksa. |
| OAuth | `OAuth2Client` dikonstruksi saat import; request login redirect ke Google dan callback meminta token/verifikasi lalu DB mutation (`backend/server.cjs:88,806–922`). | Matikan route dan egress melalui mekanisme terpisah; jangan pakai OAuth credential production. | Callback network dicegah sebelum route request, tetapi import tidak membuktikan provider nonaktif; external egress proof **UNKNOWN**. |
| Midtrans | Snap client dibuat saat import (`backend/server.cjs:273`); request transaksi ke provider pada `:4338`; webhook update persistence pada `:4755+`; Next webhook route terpisah. | Route/provider disable enforced di code boundary plus egress block; synthetic webhook tests mocked; putuskan duplicate paths sebelum parity. | Provider request dapat dicegah sebelum request only if route not reachable; constructor/network behavior **UNKNOWN**; network deny proof belum ada. |
| Email/SMTP | Utility membaca SMTP config saat dipanggil dan membuat transport/sendMail (`utils/email.js:14–44`). Tidak ditemukan callsite di area app/backend/lib/utils yang dicari. | Mock transport dan block egress; jangan set credential live. | Tidak ada callsite terbukti dalam pencarian; reachability **UNKNOWN**, tidak dianggap nonaktif. |
| WhatsApp/Fonnte | Helper membuat outbound `fetch` (`backend/whatsapp.cjs:91,137,158`); pemrosesan payment webhook Next/Express dapat memanggilnya. | Provider calls disubstitusi mock, konfigurasi test di-disable secara eksplisit, dan egress block independen. | Bisa dicegah dengan menutup route/provider; env flag saja tidak cukup. Token/provider status/egress aktual **UNKNOWN**. |
| Webhook / redirect | Express menerima Midtrans notification dan memutasi DB; Next memiliki `/api/payments/webhook`; OAuth/checkout menghasilkan callback/redirect. | Route masuk tidak di-expose pada parity kecuali signed synthetic payload mock; callback URL hanya allowlist test; outbound deny. | Ingress/route precedence bergantung proxy/runtime; host/path provider aktual **UNKNOWN**. |
| Socket.IO | Server/handlers dibuat saat import; listen mengaktifkan koneksi; event subscribe dapat query DB (`backend/server.cjs:125–151`). | Target tunggal, origin test eksplisit, no external client, event DB path gated, websocket proxy test mock. | Server creation dapat dicegah dengan tidak meng-import; CORS/origin/runtime routing belum dibuktikan. |
| Child process | `dev-single` spawn beberapa service; `dev-run` spawn satu dengan inherited env. | Launcher allowlist + track exact child; health/readiness sebelum frontend; shutdown hanya child-owned process tree; tidak menjalankan helper cache tak aman. | Guard parent harus selesai sebelum `spawn`; descendant lifecycle dan readiness belum diuji. |

## 9. Prasyarat dan blocker

| Prasyarat/bukti | Status dari source/local audit | Pemilik/verifikasi yang diperlukan |
|---|---|---|
| Host/VM dan environment test dengan owner serta expiry | **UNKNOWN** | Operator menyampaikan identitas resource, owner, expiry, dan bukti yang dapat diverifikasi. |
| DB test-only, identitas cluster/database/schema/role dan URL binding | **UNKNOWN** | Operator/DBA memberi evidence terverifikasi yang independen; jangan mengirim/menyimpan URL secret dalam laporan. |
| Pemisahan fisik/jaringan dari production/staging, tidak ada route/peering | **UNKNOWN** | Operator network membuktikan topology, routes, security groups/firewall, dan isolation. |
| Deny-by-default outbound provider/egress | **UNKNOWN** | Operator membuktikan kontrol efektif (bukan env var) untuk DNS/IP/proxy/IPv4/IPv6 dan jalur host lain. |
| Upload/cache path yang terisolasi, ACL/mount dan symlink-safe | **UNKNOWN** | Operator/pemilik host membuktikan disk/path ownership, realpath dan reparse-point behavior. |
| Credential runtime dan session/JWT secret khusus test | **UNKNOWN** | Secret owner membuktikan issuance/scope/rotation tanpa mengungkap nilainya; nilai tidak dibaca audit. |
| Satu mapping untuk semua route/API/Socket.IO | **Tidak konsisten di source** | Pemilik produk/runtime menyetujui matrix route -> Express test backend dan semua fallback/ingress. |
| Direct Next payment webhook dan Express notification | **Blocker arsitektur** | Pemilik payment/backend menilai endpoint, callback provider, idempotency, transaksi, notifikasi dan compatibility sebelum perubahan. |
| Voice-note cleanup di test | **Risk/blocker** | Product/data owner menyetujui disable/scope/retention; unit tests membuktikan startup tidak menjadwalkan cleanup sebelum approval. |
| Next dev cache helper | **Risk** | Local operator menyetujui design storage terpisah; jangan panggil existing cache preparation dalam smoke test sampai review. |
| SMTP/Fonnte/OAuth/Midtrans | **UNKNOWN** | Provider owner mengonfirmasi status; independent firewall egress tetap wajib. |
| Browser/E2E runtime dan fixture | **UNKNOWN** | Test owner memilih runner, synthetic fixture, allowed endpoints dan approval runtime terpisah. |

Tidak satu pun dari hal di atas dapat dianggap terbukti hanya karena PostgreSQL terpasang, firewall OS aktif, localhost digunakan, atau validator menerima konfigurasi. Perubahan source saja tidak dapat membuktikan network/host/DB identity, external egress, credential provenance, maupun filesystem isolation.

## 10. Risiko utama dan mitigasi

| Risiko | Dampak potensial | Mitigasi yang harus dibuktikan sebelum runtime |
|---|---|---|
| Guard dipanggil setelah import Express/Next route | Client DB, timer, socket, dotenv/provider sudah terbentuk | Entrypoint minimal dan import graph test; dynamic import aplikasi hanya setelah semua gates lulus. |
| Next webhook Prisma bypasses Express | Persistence/business logic terpisah, provider side effect, parity divergence | Putuskan secara terpisah lokasi webhook; pastikan tidak ada route Next yang membuat Prisma saat test; pertahankan semantics/idempotency dengan approval. |
| Inconsistent target/fallback | API/Socket/BFF dapat menuju instance/host berbeda atau default localhost | Single canonical target contract dan test mapping untuk semua routes/proxy; fallback fail closed. |
| Cleanup otomatis | Hapus file/row saat startup atau per interval | Disable by default di test dan mock test urutan; jangan gunakan DB/path sebelum verifikasi dan approval. |
| Environment inheritance/dotenv | Secret/target process parent atau file `.env` bocor ke child | Allowlist baru tanpa spread `process.env`; hentikan dotenv dalam test bootstrap; audit environment secara statis/mocked. |
| Provider routes reachable | Email/WhatsApp/payment/OAuth egress atau callback live | Mock provider + independent outbound deny; routes disabled/enforced, bukan klaim flags. |
| Upload/cache host overlap | Menulis/menghapus file lokal pengguna atau cache lain | Temp root terpisah, canonical path+ACL checks; jangan cleanup resource otomatis. |
| Health check menyentuh DB | Query ke target yang salah sebelum identity gate | Liveness tanpa DB dahulu; DB identity checker terpisah, read-only dan hanya setelah bukti/approval. |
| Kesimpulan dari source config saja | Menganggap Nginx/env/upstream benar-benar aktif | Operator evidence dan verifikasi independen; runtime actual tetap UNKNOWN sampai gate khusus. |

## 11. Pembagian implementasi yang disarankan (belum disetujui)

Semua tahap di bawah adalah usulan untuk review, bukan izin kerja. Setiap gate memerlukan persetujuan eksplisit terpisah. Sepanjang gate implementasi, larangan tetap: tidak membaca `.env`/secret; tidak mengubah schema/migration/data/role/permission/business policy; tidak menyentuh 67 deletions/ZIP; tidak ada koneksi DB/provider/runtime sebelum gate menyatakannya secara eksplisit.

| Gate | Tujuan dan kandidat file (perlu scope review dulu) | Prasyarat | Test yang diperbolehkan / dilarang | Risiko dan kriteria lulus | Approval |
|---|---|---|---|---|---|
| **2E — import-safe bootstrap** | Desain entrypoint minimal, bootstrap factory dan test urutan import; kandidat file baru di `scripts/`/`backend/` serta unit test baru. Hindari edit `backend/server.cjs` sampai desain import boundary disetujui. | Kontrak config inert, trust-verifier interface, bukti tentang semua import entry point. | Boleh unit test node:test dengan mock import/module registry; larang app/server/DB/network/browser. | Lulus bila test membuktikan reject terjadi sebelum import/spawn apa pun dan tidak ada import dotenv/Express/Prisma; tidak menjamin infra. | Approval desain/test bootstrap saja. |
| **2F — Prisma isolation dan backend tunggal** | Inventaris/pemisahan Prisma factory; semua akses persistence Next dialihkan/ditangani pada Express atau dilarang di test runtime. Kandidat `lib/prisma.ts`, webhook Next, `backend/server.cjs`, route Express baru hanya setelah desain. | Keputusan terpisah untuk payment webhook path, callback, idempotency, transactional behavior; Gate 2E import boundary. | Boleh unit/mock route/repository tests; larang DB/Prisma connect, migrations, live webhook/provider. | Lulus bila satu Prisma owner dan test membuktikan Next tidak membuat Prisma/DB langsung, perilaku bisnis existing direview tanpa perubahan policy. | Approval backend/payment owner. |
| **2G — API target dan proxy** | Satu canonical Express target untuk Vite, Next BFF/rewrites, dev-proxy, Socket.IO, upload/callback; kandidat `vite.config.js`, `next.config.mjs`, BFF routes, `scripts/dev-proxy.cjs`, mungkin Nginx (harus scope izin terpisah). | API route matrix lengkap; Gate 2F decision; production config tidak tersentuh tanpa approval. | Boleh unit/static config mapping dan proxy mock; larang menjalankan proxy/server atau request network. | Lulus bila seluruh route terwakili, `/api/admin/*` dan socket/upload/callback coverage eksplisit, tidak ada fallback/default tersembunyi, test menunjukkan target identik. | Approval routing/frontend/backend owner. |
| **2H — launcher clean env/owned-child lifecycle** | Launcher lokal test terpisah; kandidat script baru serta mock tests. Jangan mengubah launcher `dev` production/general tanpa izin khusus. | Gate 2E–2G; child graph, port policy, lifecycle, readiness contract, cache location disetujui. | Boleh mock `spawn`, env allowlist tests, owned-child lifecycle tests; larang spawn aplikasi/child nyata, cache mutation, server. | Lulus bila child tidak mewarisi env, preflight mendahului setiap spawn, hanya child owned yang dihentikan, tidak ada cleanup destruktif. | Approval launcher scope. |
| **2I — runtime preflight dan bukti infrastruktur** | Preflight memakai signed/independent evidence untuk host/network/DB/role/storage/egress, menolak bukti missing/stale. Kandidat verifier/bundle adapter; jangan menganggap Gate 2B validator sebagai verifier. | Operator menyediakan owner+expiry evidence; review network/DB/security; Gates 2E–2H lulus. | Awal hanya unit/mock evidence tests. DB identity connection, provisioning, migration, fixture, provider checks, runtime tests masing-masing memerlukan approval eksplisit tersendiri. | Lulus hanya jika proof independently authenticated/bound to host/resource, route/egress deny dibuktikan, DB+role test-only diverifikasi, storage terisolasi, semua target konsisten. | Infrastructure/security/data owner; izin eksplisit untuk tiap aktivitas runtime/provisioning. |

**Urutan rekomendasi:** 2E → 2F → 2G → 2H → 2I. Mulai pengumpulan bukti operator untuk Gate 2I dapat berjalan paralel secara administratif, tetapi jangan jalankan preflight yang membuka DB atau membuat child sebelum approval spesifik. Setelah itu perlu gate baru untuk persetujuan koneksi DB, provisioning, migration, fixture, provider/egress validation, Vite/Next runtime, dan laporan parity; tidak ada yang disetujui oleh audit ini.

## 12. Belum dapat diverifikasi

- Runtime environment, isi environment, dan file `.env` (sengaja tidak dibaca).
- Target actual untuk `API_TARGET`, `BACKEND_INTERNAL_URL`, `NEXT_DEV_TARGET`, `VITE_DEV_TARGET`, `DATABASE_URL`, callback, upload, atau credential.
- DB cluster/database/schema/role aktual, waktu pembukaan koneksi driver, pemisahan dari prod/staging, serta network route/peering.
- Apakah Next filesystem route `/api/payments/webhook` terjangkau di ingress tertentu, prioritas rewrite-versus-route aktual, atau jalur provider yang benar-benar aktif.
- Apakah cleanup timer berjalan dalam konfigurasi runtime tertentu dan apakah upload/cache path beririsan dengan data pengguna.
- SMTP callsite/reachability, provider credentials/config, firewall/egress efektif, OAuth callback registration, dan Midtrans endpoint/account aktif.
- Isi/izin filesystem, junction/reparse points, volume/mount, dan owner/expiry resource.
- Build/runtime import timing Next, Vite, bundler, dependency graph aktual setelah compile, serta seluruh child descendants.
- Kelayakan parity Admin Event Summary; ini tidak diuji karena runtime, browser, API, dan DB dilarang.

## 13. Verifikasi akhir dan keputusan

- File yang dibuat: `docs/audit/ADMIN_EVENT_SUMMARY_GATE_2D_ENTRYPOINT_SIDE_EFFECT_ARCHITECTURE_AUDIT.md`.
- Sebelum/sesudah: branch `audit/master-repository`; HEAD `78801e3f8760a05be8b73da7f6cd8de622d6f84b`; 42 modified, 67 deleted, 33 untracked.
- Tidak ada source, test, config, dependency, schema, migration, data, server, runtime, browser, ZIP, DB, VPS, production, staging, atau layanan eksternal yang diakses/diubah.
- `.env`, secrets, token, password, private key, credential, dan connection string tidak dibaca. Tidak ada migration/seed/DB write/provisioning/provider call/perintah destruktif.
- Semua 67 intentional deletions tetap ada.
- `git diff --check` menjadi satu-satunya validasi akhir; tidak menjalankan test/build/runtime.

**Keputusan Gate 2D: NOT READY untuk implementation planning yang aman.** Sebelum implementasi diperlukan keputusan atas jalur Prisma/webhook Next, desain import-safe bootstrap, mapping semua API/proxy ke satu backend, kebijakan cleanup/upload/cache, serta bukti operator mengenai DB, host/network, egress, credentials, dan storage. Gate 2D tidak mengotorisasi Gate 2E atau tahap berikutnya; hentikan di sini dan tunggu review/persetujuan pengguna.
