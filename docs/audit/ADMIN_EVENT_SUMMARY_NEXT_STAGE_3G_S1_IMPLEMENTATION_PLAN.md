# Stage 3G-S1 — Audit Teknis Rencana Implementasi Isolasi Runtime

## 1. Ringkasan eksekutif

Audit ini menerjemahkan desain isolasi Stage 3G-S menjadi rencana implementasi terarah untuk runtime parity Admin Event Summary Vite dan Next.js. Ini **bukan persetujuan implementasi** dan tidak mengubah source, test, konfigurasi, schema, dependency, data, atau runtime.

Arsitektur source saat ini memungkinkan kedua frontend mengakses Express, tetapi belum membuktikan isolasi: Prisma membaca `DATABASE_URL`, launcher development mewarisi environment proses, target API memiliki fallback, dan backend memiliki integrasi eksternal serta penyimpanan upload. Karena itu launcher development yang ada tidak layak dijadikan runner testing tanpa guard tersendiri. Target infrastruktur, jaringan, dan credential aktual tetap UNKNOWN.

**Status: READY FOR IMPLEMENTATION PLANNING.** Source cukup untuk memetakan rencana implementasi dan acceptance criteria. Ini tidak berarti lingkungan runtime sudah aman atau siap: sebelum menjalankan proses apa pun, Gate 1 harus membuktikan tersedianya infrastruktur test terpisah dari production dan staging, serta memperoleh persetujuan eksplisit. Sampai gate tersebut lulus, status runtime tetap NOT READY dan tidak ada pengujian browser yang boleh dijalankan.

Keputusan yang tidak boleh berubah:

- Express adalah satu-satunya backend untuk autentikasi, otorisasi, business logic, dan ringkasan.
- Vite tetap menjadi acuan fitur existing; Next.js tetap frontend migrasi.
- Tidak mengubah role, permission, predicate Super Admin, atau kebijakan finansial.
- ADMIN tetap dapat membaca detail transaksi global; TEAM/TIM_REKAP tidak. Akses agregat yang sudah ada tidak diubah.
- Tidak ada penghapusan atau modifikasi data existing. Fixture hanya sintetis dan berada di DB test disposable.

## 2. Status repository dan dasar audit

Pemeriksaan Git sebelum laporan:

- Branch: `audit/master-repository`
- HEAD: `78801e3`
- Worktree sebelumnya dan saat pemeriksaan berisi 109 perubahan tracked (42 modified, 67 deleted) dan 31 untracked. Daftar perubahan lokal mencakup source, konfigurasi/deployment, gambar, ZIP pengguna, dan file lain; asal perubahan tidak diasumsikan.
- Semua perubahan tersebut dipertahankan. File laporan S1 ini adalah satu-satunya file yang dibuat untuk tahap ini.

Dasar audit sebelumnya: laporan Stage 3G, 3G-V, 3G-R, dan 3G-S. Temuan penting diverifikasi ulang terhadap `package.json`, konfigurasi Next/Vite, script launcher/proxy, `backend/server.cjs`, `backend/prisma-adapter.cjs`, `backend/scoring.cjs`, `backend/scoring-phases.cjs`, `prisma/schema.prisma`, serta test panel Next yang tersedia. Nilai file environment dan credential tidak dibaca.

## 3. Peta file/resource dan perubahan yang direncanakan

Semua perubahan berikut adalah **usulan bersyarat** untuk tahap implementasi terpisah. Tidak ada perubahan pada file tersebut dalam audit ini.

| Path persis | Kondisi source saat ini (fakta) | Perubahan yang direncanakan | Alasan | Risiko regresi | Pengujian bukti |
|---|---|---|---|---|---|
| `scripts/test-runtime-preflight.cjs` (baru) | Belum ada preflight khusus test. `scripts/dev-preflight.cjs` merupakan preflight development. | Validasi kontrak test lengkap dan identitas resource yang di-allowlist sebelum spawn proses apa pun; tolak konfigurasi hilang/ambigu. | Mencegah fallback dan startup pada target yang salah. | False-positive/negative pada parsing URL atau platform. | Unit test matriks env valid/tidak valid; pastikan semua kegagalan berhenti sebelum spawn. |
| `scripts/test-runtime.cjs` (baru) | `scripts/dev-single.cjs` menjalankan stack development; tidak memberi jaminan isolasi. | Launcher test-only yang sanitasi environment, menjalankan satu Express dan kedua frontend dengan backend yang sama, memonitor exit, lalu melakukan shutdown berurutan. Tidak memanggil migration/seed/reset/push. | Menghindari memakai launcher development sebagai jaminan isolasi. | Proses yatim, port bentrok, frontend menuju API berbeda. | Test fake child-process/spawn, validasi target seluruh proses, start/stop dan kegagalan child. |
| `backend/test-runtime-guard.cjs` (baru) | `backend/prisma-adapter.cjs` membentuk Prisma adapter dari `DATABASE_URL` tanpa pemeriksaan identitas instance test. | Modul guard fail-closed yang wajib dipanggil sebelum membuat adapter/client pada mode test; menerima hanya token identitas instance dan kontrak URL yang ditandatangani/di-allowlist sesuai bukti infra. | `DATABASE_URL` saja tidak membuktikan cluster/instance fisik. | Guard hanya mengamankan satu jalur inisialisasi; bypass jika ada jalur Prisma lain. | Cari semua Prisma/client creation path; test setiap jalur menolak tanpa guard/identitas valid. |
| `backend/prisma-adapter.cjs` | Membuat adapter PostgreSQL memakai nilai `DATABASE_URL` dari proses. Tidak ditemukan pemakaian `DIRECT_URL` dalam source yang diperiksa. | Sisipkan pemanggilan guard sebelum adapter dibuat; jangan mengganti koneksi runtime normal untuk mode non-test. | Menempatkan validasi pada boundary koneksi database aktual. | Perubahan urutan inisialisasi dapat mengubah startup biasa. | Test import/startup development dan production non-test tetap identik; mode test invalid gagal sebelum koneksi. |
| `backend/server.cjs` | Menginisialisasi Express/Prisma, endpoint summary di `/api/admin/events/:id/summary`, upload, dan panggilan provider. Endpoint summary menggunakan `requireAuth` + `requireStaff`; summary membentuk `participants`, `rankings`, dan `sales`. | Tambahkan guard startup test yang dipastikan berjalan sebelum server menerima request; nonaktifkan efek provider untuk konfigurasi test tanpa mengubah handler summary atau business logic. Pastikan upload dirs test-only dari kontrak yang sama. | Mengunci backend dan side effects, bukan memindahkan otorisasi ke frontend. | Perubahan bootstrap menyentuh server besar; guard terlambat dapat membiarkan side effect. | Uji bahwa server tidak listen jika guard gagal; kontrak endpoint dan regression test existing tetap sama. |
| `server.js`, `dev-server.js` | Entry point dan mode development saat ini memiliki fallback/default lokal. | Tidak perlu diubah untuk tahap awal jika launcher baru dapat menginjeksi konfigurasi tervalidasi. Ubah hanya bila audit jalur entry membuktikan tidak ada titik pemanggilan guard sebelum Express membuat client. | Hindari mengubah alur development tanpa bukti kebutuhan. | Bisa ada entry point produksi/development yang membypass guard jika asumsi salah. | Audit semua entry point dan test tidak ada bypass. |
| `vite.config.js` | `/api` dan Socket.IO diarahkan melalui `API_TARGET` dengan fallback ke Express lokal. | Tambahkan dukungan eksplisit untuk target backend test dari launcher/konfigurasi test tervalidasi, tanpa mengubah default development. Proxy harus menolak target yang bukan alamat backend test yang disediakan launcher. | Vite harus memakai Express test yang sama. | Proxy dev bisa berubah; default/fallback lokal mungkin dipakai di luar test. | Test config test valid/invalid dan regression test mode dev; inspeksi target dari browser test. |
| `next.config.mjs` | Rewrite API menggunakan target dari environment dan memiliki fallback lokal. | Pastikan rewrite test hanya menunjuk backend yang di-allowlist launcher; jangan mengandalkan nilai fallback. Perubahan hanya jika kontrak launcher tidak cukup. | Menghindari Next menuju backend lain atau environment bersama. | Rewrite/build-time vs runtime env dapat berbeda. | Test konfigurasi/build output untuk target API; request browser diverifikasi menunjuk Express test. |
| `lib/express-auth.ts` | Memakai `BACKEND_INTERNAL_URL`, lalu `API_TARGET`, kemudian default lokal untuk request auth ke Express. | Tambahkan validasi target test yang konsisten atau konsumsi satu variabel backend internal yang telah divalidasi launcher. Pastikan auth Next tidak diam-diam jatuh ke endpoint lain. | Request server-side Next juga bagian dari jalur backend, bukan hanya browser proxy. | Sesi login dapat gagal bila URL/cookie origin tidak konsisten. | Unit test pemilihan target; login test synthetic ADMIN dan verifikasi request ke Express test. |
| `scripts/dev-single.cjs`, `scripts/dev-proxy.cjs`, `scripts/dev-preflight.cjs`, `scripts/dev-run.cjs`, `scripts/next-dev-launcher.cjs` | Script development/proxy mengatur proses, port, dan environment yang diwarisi; tidak ada jaminan isolasi test. | Tidak memanggil langsung dari launcher test sebelum validasi. Ubah hanya jika ada helper netral yang terbukti aman untuk reuse tanpa mewarisi env/menjalankan fallback. | Pertahankan UX development dan batasi perubahan. | Reuse helper dapat mengaktifkan default development atau mewarisi credential. | Test unit helper dengan env tersanitasi; test tidak ada startup sampai preflight lulus. |
| `prisma/schema.prisma` dan direktori `prisma/migrations/` | Provider PostgreSQL; model terkait summary mencakup User, Event, EventRegistration, ScoringCriterion, CompetitionScore, Payment. Schema/migrasi terikat source saat ini. | **Tidak direncanakan perubahan schema/migration** untuk desain isolasi. Provisioning DB terpisah dan penerapan migration yang ada hanya setelah approval tahap tersendiri. | Tidak ada bukti perlu perubahan model untuk summary atau isolasi. | Migration ke target salah atau drift schema. | Review daftar migration/checksum, dry validation non-mutatif yang disetujui; migration hanya pada DB disposable setelah gate. |
| `tests/test-runtime-guard.test.cjs`, `tests/test-runtime-launcher.test.cjs` (baru) | Test repo memakai `node:test`; `tests/admin-event-summary-panel.test.cjs` melakukan test render/source tanpa browser atau DB. | Test unit fail-closed config dan launcher dengan fake spawn/network; tidak memakai database development. | Membuktikan pengamanan sebelum runtime. | Test source-only dapat memberi keyakinan palsu jika melewatkan network boundary. | Unit test ditambah verifikasi container/network terisolasi oleh operator infra. |
| `tests/admin-event-summary-runtime.spec.*` (baru, runner belum ditentukan) | Belum ada browser E2E runtime terkonfirmasi. Test existing memeriksa UI statis, state, dan callback API. | Setelah seluruh gate, tambahkan test browser yang login, mengecek kedua UI memakai backend/dataset identik, state/event switching, viewport, request, dan console. Pilih runner yang sudah disetujui setelah cek dependencies aktual; jangan menambah dependency sebelum approval. | Memenuhi parity visual/runtime yang tidak dicakup node tests. | Test flakey, screenshot drift, data uji bocor keluar. | Isolasi jaringan, target API assertions, deterministic fixture fingerprint dan hasil test. |
| Kontrak konfigurasi test terpisah (format/lokasi baru harus disepakati) | `.env.example` memuat nama sejumlah variabel; `.env` lokal ada menurut audit terdahulu namun nilainya tidak diperiksa. | Gunakan allowlist environment minimal hasil validasi; hindari membaca `.env` generik. Secret test disediakan secure store/runner, bukan ditulis ke laporan atau repo. | `.env.local` bukan bukti aman; hindari fallback/credential warisan. | Secret bisa tercetak atau dikonsumsi proses tak semestinya. | Test sanitasi dan audit log; pastikan tidak ada nilai secret di output. |
| Resource eksternal: jaringan, bucket/file store, OAuth/payment/notification | Source mendukung Midtrans, SMTP, Fonnte/WhatsApp, Google OAuth, dan direktori upload publik/privat. Target aktual UNKNOWN. | Sediakan network namespace/VPC/firewall test tanpa route ke production/staging/provider; upload diarahkan ke volume ephemeral lokal yang di-allowlist. Semua provider ditolak di level jaringan, bukan hanya menghapus credential. | Pencegahan outbound adalah bukti isolasi lebih kuat dari konfigurasi aplikasi saja. | Shared DNS/proxy/IPv6 atau host-mounted volume dapat membypass isolasi. | Egress deny policy, observasi firewall/flow logs, uji konektivitas provider yang disetujui dari host test; tidak menguji endpoint produksi. |

### File yang sengaja tidak direncanakan untuk diubah

- `backend/roles.cjs`, `backend/account-auth-policy.cjs`, predicate `isSuperAdminUser`, seed, dan konfigurasi identitas Super Admin: tidak ada kebutuhan untuk mengubahnya.
- Handler summary dan komponen UI Ringkasan Per Event: bukti menunjukkan UI memanggil endpoint Express yang sama dan menampilkan data agregat. Tidak ada perubahan business logic yang dibutuhkan untuk isolasi runtime.
- Workflow/deployment, Nginx, PM2, webhook, checkout, refund, settlement, atau schema: di luar scope dan tidak boleh disentuh.
- `scripts/dev-single.cjs` bukan pengganti launcher test-only; perubahan development existing bukan prasyarat yang diasumsikan.

## 4. Desain fail-closed environment guard

Guard harus berjalan **sebelum** client Prisma dibuat, port listen, atau child process pertama dijalankan. Satu konfigurasi test tervalidasi diteruskan ke Express, Vite, dan Next; tidak ada pembacaan `.env` generik atau fallback diam-diam.

### Kontrak wajib dan aturan penolakan

Launcher meminta seluruh field berikut melalui konfigurasi test eksplisit dari operator/infrastruktur:

1. `TEST_RUNTIME_MODE` harus tepat bernilai mode test yang telah disetujui; variabel sendiri bukan bukti isolasi.
2. `TEST_INFRASTRUCTURE_ID` dan `TEST_RUN_ID` harus terdaftar dalam allowlist resource test yang aktif dan memiliki expiry.
3. Identitas instance PostgreSQL (provider/account/project/cluster/instance identifier yang diverifikasi di luar URL) harus cocok allowlist; instance harus berada pada infrastruktur dan network terpisah dari production serta staging bersama.
4. `DATABASE_URL` harus tersedia dari secret store testing, dengan host, port, database, role, TLS policy, dan fingerprint identity yang cocok dengan bukti infrastruktural. URL parsable atau nama database mengandung `test` tidak cukup.
5. Tidak menerima `DIRECT_URL` atau jalur koneksi kedua yang tak tervalidasi jika nantinya muncul. Audit seluruh `PrismaClient`, `pg`, migration CLI, socket, dan child environment.
6. `API_TARGET`, `BACKEND_INTERNAL_URL`, alamat Vite proxy, Next rewrite, Socket.IO, `APP_URL`/callback, dan URL internal lain harus persis cocok dengan backend Express test serta origin frontend test yang disediakan launcher. Tolak URL eksternal, staging, production, hostname/IP yang belum disetujui, redirect, atau fallback.
7. `UPLOAD_DIR` dan `PRIVATE_UPLOAD_DIR` harus berupa path absolut di volume ephemeral khusus run, canonicalized sebelum startup; tolak symlink, parent/sibling escape, mount shared, atau path existing yang bukan milik run.
8. Secret sesi/JWT harus khusus test dan berasal dari secret store, tanpa output/logging. OAuth provider eksternal tidak dipakai untuk parity; login memakai akun sintetis lokal.
9. Provider payment, email/SMTP, WhatsApp/Fonnte, notification, storage eksternal, dan endpoint lain harus dinonaktifkan di konfigurasi test. Karena source mungkin tetap mengandung call path, egress host/network juga harus deny-by-default.
10. Tolak variabel tak dikenal yang dapat mengalihkan backend/database atau menyalakan provider (kebijakan allowlist eksplisit). Jangan inherit `process.env` mentah ke proses anak.

Jika salah satu bukti, nilai, resolver DNS, proxy, atau identitas tidak dapat dipastikan, startup dibatalkan dengan error yang aman (nama variabel/kategori saja, tanpa nilainya). Tidak ada retry ke localhost/development.

### Validasi identitas DB

Hostname, kata `test`, TLS, nama container, atau query ke server bukan bukti infra yang terisolasi. Sebelum aplikasi dijalankan, operator harus menyediakan bukti kontrol-plane dan jaringan: pemilik/account/project non-production yang disetujui; identifier instance/cluster dan network; aturan akses DB yang hanya mengizinkan provisioner/backend test; bukti tidak ada route/peering/credential menuju production atau staging; serta credential khusus. Guard aplikasi dapat mengikat konfigurasi ke bukti/allowlist ini, tetapi tidak dapat sendirian membuktikan isolasi fisik. Jika platform tidak menyediakan bukti identitas yang dapat diverifikasi secara fail-closed, jangan jalankan.

## 5. Rancangan test-only launcher

### Urutan startup

1. Baca hanya file konfigurasi test eksplisit yang disetujui atau input secure store; jangan load `.env`, dotenv default, shell profile, atau environment development.
2. Bentuk environment baru dari allowlist. Hilangkan seluruh inherited vars yang tidak disetujui; jangan pernah log secret/URL database.
3. Validasi mode, infra/run identity, bukti allowlist PostgreSQL, DB URL, API target, origin/callback, upload paths, provider disablement, port uniqueness, dan egress policy attestation.
4. Pastikan ports dan lokasi ephemeral khusus run tersedia. Tidak menghapus folder existing atau melakukan clean/reset otomatis.
5. Jalankan pemeriksaan jaringan/identitas DB **read-only** terhadap instance test yang disetujui, sebelum Express. Tidak menjalankan migration, seed, push, truncate, atau write. Jika pemeriksaan perlu membuat koneksi, tahap ini hanya boleh dilakukan setelah infrastruktur disetujui dan guard/credential sudah diverifikasi.
6. Spawn Express satu kali dengan environment allowlist. Tunggu health check lokal bertanda test-run dan backend identity yang benar; timeout/error menghentikan stack.
7. Spawn Vite dan Next dengan target API yang sama persis, diteruskan launcher, lalu pastikan proxy, rewrite, auth fetch server-side, dan Socket.IO mengarah ke Express tersebut.
8. Lakukan pemeriksaan endpoint health/identity non-mutatif. Jangan login atau baca fixture sampai approval runtime test diberikan.
9. Simpan bukti run (run ID, resource identity non-secret, versi schema/migration, konfigurasi target yang disamarkan, status egress); larang dump request headers/cookies atau env.

### Shutdown

1. Hentikan penerimaan browser/test baru.
2. Kirim shutdown teratur ke Vite dan Next, lalu Express; tunggu proses selesai.
3. Jika proses gagal berhenti, hentikan hanya PID child yang dicatat launcher untuk run itu. Hindari name-based killing.
4. Pastikan tidak ada child proses yang tertinggal. Tidak menghapus atau menghancurkan DB/volume secara otomatis.
5. Penghancuran resource ephemeral hanya dilakukan pada gate khusus, dengan resource ID eksplisit yang cocok allowlist dan approval operator; tidak memakai wildcard atau nama yang ambigu.

Launcher tidak boleh menjalankan `scripts/dev-single.cjs` secara langsung, `npm run dev`, migration, seed, atau task lain yang mengandung fallback. Script development existing tetap tidak berubah kecuali ada kebutuhan yang terbukti dan disetujui.

## 6. Database dan fixture sintetis

### Provisioning, credential, dan bukti

- Provision PostgreSQL disposable di account/project dan network test yang terpisah secara infrastruktur dari production dan staging bersama.
- Pisahkan credential provisioner/migrator (hak DDL terbatas untuk membuat schema sesuai migration) dari credential runtime Express (hak minimum yang dibutuhkan aplikasi; tidak memiliki hak admin database).
- Credential hanya disimpan di secure store test; tidak dimasukkan ke repo, laporan, `.env` lokal, fixture, atau log.
- Sebelum koneksi aplikasi, cocokkan kontrol-plane resource ID, region/account/project, network/firewall, TLS, role, dan DB identity terhadap allowlist yang ditinjau manusia. Jika identitas tak bisa dibuktikan, berhenti.
- Migration yang ada hanya boleh diterapkan setelah approval Gate 4 dan pemeriksaan target eksplisit. Dilarang memakai dump production atau data PII. Tidak ada auto-migrate dari launcher.
- Fixture dapat diulang dengan namespace/run ID dan transaksi/teardown yang scoped ke database disposable. Backup/restore hanya untuk resource test dan dienkripsi. Cleanup hanya pada resource ID yang di-allowlist; jangan menjalankan query delete global terhadap DB yang belum terbukti disposable.

### Fixture summary berdasarkan source aktual

Model/constraint yang terlihat pada `prisma/schema.prisma` dan `backend/server.cjs`:

- `User`: required identity minimum bergantung auth path; field id memiliki default cuid, role/status memiliki default. `Event.organizerId` wajib merujuk ke User. Akun ADMIN test perlu `role=ADMIN`, status yang diterima login, serta hash password sesuai auth helper aktual (dikonfirmasi pada tahap implementasi sebelum fixture); tidak menggunakan seed akun existing.
- `Event`: wajib `organizerId`, `name`, `institution`; tersedia defaults untuk kategori, poster, location, status, prices dan timestamps. Untuk summary pilih event sintetis yang disetujui (`APPROVED`) dan `scoringConfiguration` yang menyediakan tier regular deterministik.
- `EventRegistration`: wajib `eventId`, `participantName`; `status` default PENDING. Summary response mencakup semua status registrations, sedangkan `getScoringEvent` untuk scoring hanya membaca registration `APPROVED` dan memilih berdasarkan tier (`scoringTierId` atau tier default regular). Buat set kecil registration sintetis dengan status berbeda; tidak mengisi PII dan tidak menghubungkan akun peserta kecuali benar-benar dibutuhkan.
- `ScoringCriterion`: wajib `eventId`, `name`; category/tier memiliki default string kosong, weight dan min/max default. `scoringSummary()` hanya menghitung criterion aktif. Untuk nilai dan ranking yang deterministik, isi `scoringConfiguration` dengan tier, categories, dan configured judge label/categoryIds; tambah criterion aktif dengan category yang sesuai.
- `CompetitionScore`: wajib event, registration, criterion, `judgeLabel`, integer `value`; uniqueness meliputi registration+criterion+judgeLabel dan registration+criterion+judgeId. Untuk `complete=true`, setiap criterion harus memiliki nilai untuk seluruh configured judge labels yang eligible. Gunakan skor sintetis langsung di DB test; jangan lewat endpoint scoring yang memerlukan privilege/side effect tambahan.
- `Payment`: wajib unique `orderId`, `type`, `amount`; `status` default PENDING, `quantity` default 1, `eventId` opsional. Endpoint summary hanya groupBy `TICKET`/`VOTE` untuk event dan membentuk transactions, settledTransactions, quantity, revenue dari status SETTLED. Data payment yang diperlukan harus sintetis, tidak memiliki reference provider, dan ditulis langsung ke DB test setelah fixture schema terverifikasi. Jangan gunakan checkout, Midtrans, webhook, refund atau settlement.

Fixture minimal mencakup: satu akun ADMIN test, satu event berisi kombinasi APPROVED/PENDING registrations serta kriteria/skor yang menghasilkan ranking; satu event kosong; dan set pembayaran sintetis TICKET/VOTE minimal untuk membuktikan grouping SETTLED dan non-SETTLED. Gunakan identifier deterministic per `TEST_RUN_ID`; jangan memakai email/nomor/identitas manusia nyata. Data status dan expected result dihitung dari source/helper `scoringSummary`, handler summary, dan konfigurasi yang sama—bukan asumsi UI.

Sebelum implementasi fixture, cek auth login dan migrasi aktual, required fields/defaults lengkap, FK/cascade, enum, unique constraints, dan semua model side effects yang dipicu. Jangan membuat data sampai schema versi dan migrasi yang disetujui tersedia di DB test.

### Kesamaan dataset/fingerprint

Fixture generator mengembalikan manifest non-PII berisi fixture version, test run ID, ID event/registrations/criteria, status/score inputs, dan payment aggregate inputs. Buat fingerprint deterministic atas manifest canonical (tidak memasukkan password hash/secret). Catat manifest/fingerprint dan backend identity yang sama pada hasil Vite dan Next. Assertion kedua UI memanggil endpoint summary yang sama dengan event ID sama dan menerima response fingerprint yang sama; jangan mengandalkan screenshot saja.

## 7. Isolasi jaringan dan integrasi eksternal

Source yang relevan menunjukkan Midtrans (credential/mode production), Fonnte/WhatsApp, SMTP, Google OAuth, dan public/private upload directory. Environment aktual/provider aktif tidak diperiksa dan UNKNOWN.

Prioritas kontrol:

1. Jalankan runner dan DB pada network/namespace test yang deny-by-default; allow hanya antar frontend test, satu Express test, DB test, dan layanan lokal yang diperlukan.
2. Tidak ada route, peering, DNS forwarding, proxy, credential, mount, bucket, atau volume menuju production/staging. Block IPv4/IPv6 egress ke internet dan endpoint private production/staging di firewall/host, bukan hanya app config.
3. Nonaktifkan call paths provider lewat konfigurasi test, tetapi tetap anggap ini lapisan sekunder. Penghapusan token saja bukan bukti pemblokiran.
4. Login local username/password sintetis; jangan mengandalkan Google OAuth.
5. Upload harus berada di temp volume khusus run; tidak boleh memakai public/private storage bersama. Pengujian summary idealnya tidak perlu upload.
6. Verifikasi deny egress melalui policy/config dan observability firewall/flow logs dari sumber test. Jalankan probe ke host kontrol lokal yang disetujui dan pastikan blocked egress tercatat; jangan mengirim probe ke endpoint production/provider.
7. Jika ada proxy/DNS/egress gateway yang tidak dapat diaudit, target jaringan tidak dapat dipastikan dan test dibatalkan.

## 8. Rencana runtime parity Vite vs Next

Jalankan hanya setelah semua approval gates selesai. Harus menggunakan satu Express, satu database, satu fixture manifest/fingerprint, satu event ID, serta identitas API backend test yang sama.

1. Catat versi commit/source, schema/migration revision, TEST_RUN_ID dan fixture fingerprint tanpa secret.
2. Login dengan akun ADMIN test sintetis melalui jalur auth yang digunakan aplikasi; pastikan cookie tetap host-only dan tidak diekspor ke log.
3. Buka Ringkasan Per Event di Vite, lalu Next. Bandingkan event picker, poster fallback, metadata nama/kategori/institusi/location/tanggal, status/availability berdasarkan perilaku source.
4. Buka event berisi fixture. Bandingkan data peserta (nama tim/institusi/status), jumlah peserta, totalScore/rank/scoreComplete, ranking keseluruhan top 10, ticket/vote transactions, settled counts, quantities, dan revenue. Expected result dihitung dari fixture dan fungsi source aktual (`scoringSummary`, handler `GET /api/admin/events/:id/summary`), bukan angka yang dikarang dalam test plan.
5. Buka event kosong; pastikan empty state peserta dan ranking serta metrics nol tampil sesuai implementasi.
6. Buka ID event yang tidak ada; verifikasi HTTP 404 dan UI error berdasarkan pesan/API behavior aktual.
7. Simulasikan network/API failure dengan mock/interception lokal di browser harness, bukan outage atau perubahan DB; verifikasi error state, loading selesai, dan retry hanya bila implementasi menyediakan retry (test existing menyatakan tidak ada tombol “Coba lagi” pada view).
8. Pergantian event cepat; verifikasi response lama tidak mengganti event baru. Source panel memakai cleanup `active` flag pada effect, dan test source/view memeriksa stale summary display; runtime perlu memastikan request lifecycle.
9. Navigasi ke panel lain lalu kembali; cek pemilihan event dan lifecycle sebagaimana pola UI existing, tanpa mengasumsikan state persistence yang belum ada di source.
10. Uji desktop, tablet, mobile pada viewport terdefinisi dan bandingkan layout/screenshot Vite vs Next dengan toleransi visual yang ditinjau manual.
11. Catat console error, failed request, redirects, request target/API host, HTTP status, event ID, backend identity, dan fixture fingerprint. Redact cookies, auth headers, secrets, payment references, dan data personal.
12. Verifikasi request kedua frontend mencapai Express test yang sama; `API_TARGET`, Next internal auth URL, Vite proxy, rewrite dan Socket.IO tidak boleh mengarah ke host lain.
13. Regression: `/api/admin/summary` dan `/api/admin/events/:id/summary` hanya mempertahankan akses agregat existing. TEAM/TIM_REKAP tidak boleh menerima rincian transaksi global dari `/api/admin/payments`; ADMIN tetap diizinkan. Jangan mencoba memverifikasi policy dengan data production. Akses summary test untuk role yang memang didukung harus sama dengan perilaku existing.

`tests/admin-event-summary-panel.test.cjs` saat ini mempunyai empat test `node:test`: picker/empty state, loading/error, metrics aggregate-only/stale display, dan satu callback Express/source. Ini bukan bukti browser runtime/API nyata. Test tersebut dapat menjadi regression baseline; tambahkan browser assertions terpisah hanya setelah framework dan isolation disepakati.

## 9. Tahapan implementasi dan approval gates

**Tidak ada tahap yang otomatis dimulai setelah tahap sebelumnya.** Masing-masing perlu persetujuan eksplisit pengguna. Jika gate gagal/ambigu, hentikan; jangan bypass dengan `.env` lokal, DB bernama test, atau launcher development.

| Tahap dan gate | Prasyarat | File/resource dan perubahan yang diizinkan | Risiko | Pemeriksaan sebelum/sesudah | Lulus / gagal dan kondisi berhenti |
|---|---|---|---|---|---|
| **1. Persiapan & verifikasi infra test terisolasi** | Persetujuan desain; operator memberikan bukti test account/project/network/resource, firewall, egress deny, DNS/proxy, storage, dan lifecycle resource. | Resource infra test terpisah; tanpa perubahan source. | Route/peering/shared host atau bukti hanya berdasarkan nama/credential. | Sebelum: review bukti control-plane/network, scope owner, TTL. Sesudah: checklist resource IDs dan policy yang diverifikasi; tanpa koneksi aplikasi/DB. | Lulus hanya jika terpisah dari production/staging bersama, egress diblokir, resource berscope; jika ada jalur/bukti hilang, berhenti. |
| **2. Guard dan launcher test-only** | Gate 1 lulus dan disetujui; kontrak input/identity tersedia. | Usulan file guard/launcher dan unit tests di bagian 3; tidak menyentuh launcher dev kecuali diperlukan dan disetujui. | Guard bypass, env leak, premature process spawn. | Sebelum: map semua jalur Prisma/API/proxy/env/child. Sesudah: unit tests lengkap, invalid config tidak spawn proses, logs bebas secret, `git diff --check`. | Lulus jika semua mismatch fail-closed dan mode non-test tidak berubah; berhenti pada jalur koneksi yang tidak dapat di-guard. |
| **3. Provisioning PostgreSQL test** | Approval terpisah; Gate 1 dan 2 lulus; allowlisted infra identity dan credential provisioner siap. | Hanya create resource database ephemeral di infra test yang dinyatakan, dengan ID eksplisit. | Provisioning ke cluster salah atau shared. | Sebelum: verifikasi ID/account/network dan target canonical. Sesudah: operator membuktikan resource ID/role/network dan tidak ada production link. | Lulus hanya jika resource terpisah terbukti; jangan provision jika target UNKNOWN. |
| **4. Penerapan migration yang ditinjau** | Approval terpisah; migration set/commit disetujui; target cocok allowlist; backup/restore test terdefinisi. | Migrasi existing ke DB disposable dengan credential DDL; bukan launcher otomatis. | Drift, destructive DDL, target salah. | Sebelum: review migration diff/checksum dan schema target. Sesudah: status migration dan schema revision tervalidasi. | Berhenti jika ada destructive/irreversible change belum ditinjau atau migration target ambigu. |
| **5. Pembuatan fixture sintetis** | Approval terpisah; Gate 4 lulus; auth schema/helper serta required fields dan constraints diverifikasi. | Fixture runner/data pada DB disposable; hash credential melalui helper yang disetujui; direct synthetic writes, bukan payment provider. | Fixture tidak sesuai business logic, data nyata/PII, uniqueness conflict. | Sebelum: cek manifest dan schema; sesudah: assert counts, FK, status, expected scores/rank/sales, fingerprint; scope cleanup ke test DB. | Lulus bila fixture deterministic dan seluruhnya synthetic; berhenti jika membutuhkan seed/data akun existing atau guess schema. |
| **6. Verifikasi target koneksi & egress** | Approval terpisah; resource/fixture test terkonfirmasi; network operator tersedia. | Firewall/flow evidence, backend identity checks, smoke check non-mutatif. | Outbound/redirect ke production, request ke provider live. | Sebelum: review allowlist; sesudah: DB/backend/API target identik dan outbound deny evidence. | Lulus jika route ke production/staging/provider tidak ada dan target mismatch ditolak; berhenti bila proxy/DNS/egress tidak dapat dibuktikan. |
| **7. Runtime Vite dan Next** | Approval eksplisit untuk menjalankan server/browser; gates 1–6 lulus; akun ADMIN fixture tersedia. | Launcher test-only dan browser test; runtime ephemeral. Tidak mengubah agregat/role/access. | Data/respons salah target, cookie/PII bocor, flakiness. | Sebelum: revalidasi TEST_RUN_ID, backend identity, fingerprint, firewall. Sesudah: hasil semua parity cases, screenshots redacted, requests/console. | Lulus jika request/backend/data sama, UI dan API sesuai source, tidak ada error tak terjelaskan/egress; segera stop jika identitas bergeser. |
| **8. Bukti dan laporan parity** | Test runtime selesai dengan output yang dapat diaudit; approval pengumpulan artefak. | Laporan hasil baru, screenshots/log teredaksi, fixture fingerprint dan status pass/fail; tanpa credentials/cookies/PII. | Bukti memuat secret atau klaim melebihi test. | Sebelum: redaction dan provenance review. Sesudah: verifikasi hasil terhadap test output dan source; cleanup hanya bila ada approval/resource ID. | Lulus bila bukti cukup reproducible dan aman dibagikan; jika tidak, tandai PARTIALLY VERIFIED, bukan klaim parity lulus. |

## 10. Risiko dan pertanyaan yang belum terselesaikan

1. Belum ada bukti target database/infrastruktur test yang benar-benar terpisah; host, provider, firewall, DNS, route, dan credential aktual UNKNOWN.
2. Belum diketahui siapa operator infra, cara mendapatkan resource identity yang dapat di-allowlist, atau mekanisme approval dan penghancuran resource.
3. Framework browser E2E tidak terkonfirmasi. `package.json` menampilkan test Node, tetapi belum ada bukti Playwright/Cypress browser runtime yang siap dipakai.
4. Perlu verifikasi implementasi login/auth helper aktual dan konfigurasi cookie/session untuk akun ADMIN sintetis sebelum fixture dirancang final.
5. Launcher test dapat berbagi proses atau helper development secara tidak langsung. Semua entry point, process spawn, target resolution, Prisma instantiation, proxy rewrite, dan redirect harus dipetakan lagi saat implementasi.
6. Perlu cek apakah semua integrasi outbound di backend server memang bisa dinonaktifkan via config; network-level deny wajib tetap menjadi kontrol utama.
7. Upload source menggunakan direktori publik/privat; perlu memastikan tidak ada static mount/shared volume yang mengarah keluar temp root.
8. Konfigurasi target API dapat di-resolve pada build time (Next rewrite) dan runtime (server-side auth); harus diuji per konteks, bukan hanya memeriksa satu env.
9. Requirement “source sama” perlu dibakukan: kedua UI harus dibangun dari commit dan dependency yang sama selama parity comparison; perubahan lokal yang sedang ada harus ditinjau/ditentukan pemiliknya sebelum runtime test, bukan dibuang atau diasumsikan baseline.
10. Batas visual screenshot/toleransi lintas renderer dan viewport perlu ditentukan sebelum membuat pass/fail visual automation.
11. Laporan Stage 3G-R menyatakan belum ada akun/event test. Status itu belum berubah: akun, event, data sintetis, dan database test belum dibuat maupun dikonfirmasi.

## 11. Fakta, inferensi, dan yang belum dapat diverifikasi

### Fakta dari source dan laporan

- Prisma datasource memakai PostgreSQL dan `DATABASE_URL`; adapter backend membaca env itu. Schema yang diperiksa tidak menunjukkan `DIRECT_URL`.
- Script npm memiliki jalur development Express, Vite, Next, proxy, dan migration/seed terpisah. `scripts/dev-single.cjs` bukan test-isolation launcher.
- Vite/Next mengarahkan request API ke Express menggunakan target environment dan fallback lokal.
- Handler summary ada di Express; output berisi `event`, `participants`, `rankings`, `sales`. Sales menjumlahkan hanya group payment `TICKET`/`VOTE`, dan agregat SETTLED.
- `getScoringEvent` memasukkan registration APPROVED untuk scoring, tier, criteria, judge assignments, dan scores. `scoringSummary` menetapkan kelengkapan jika seluruh criterion punya submission untuk configured eligible judge labels; ranking overall diurutkan dan UI membatasi 10 peserta.
- UI Vite dan Next memanggil jalur summary Express yang sama. Next panel memakai `active` cleanup effect; test yang tersedia memeriksa tampilan serta stale summary secara statis.
- Model/schema mencantumkan required fields dan unique/FK constraints yang dijelaskan pada fixture section.
- Source mendukung integrasi pembayaran, email, WhatsApp, OAuth, dan upload; target runtime tidak diketahui.

### Inferensi/rencana (bukan fakta runtime)

- Instance PostgreSQL ephemeral fisik terpisah, deny-by-default network, secret store, dan fixture run-scoped adalah arsitektur yang direkomendasikan.
- File baru di tabel peta adalah opsi implementasi berdasarkan jalur source; nama modul/format konfigurasi dapat berubah setelah desain guard disetujui.
- Satu backend Express untuk kedua frontend diperlukan untuk menguji parity pada response sama dan mencegah perbedaan backend.

### Tidak diperiksa/tidak dapat diverifikasi

- Tidak membaca nilai `.env`, connection string, password, JWT, token, cookie, credential, atau secret apa pun.
- Tidak menghubungkan database, provider, jaringan staging/production, atau endpoint eksternal; tidak ada server/browser yang dijalankan.
- Tidak membuktikan account/cluster/host/network fisik, firewall/egress, target upload, DNS/proxy, credential, atau keberadaan database testing.
- Tidak memverifikasi akun login ADMIN test, event/participant/payment fixture non-production, resource lifecycle, atau akses ke secret store.
- Tidak menguji runtime Prisma, endpoint summary, migration, login, proxy, rewrite, atau outbound provider.
- Tidak menjalankan source/tests/build/typecheck. Output audit ini hanya rencana; belum ada hasil runtime parity.

## 12. Konfirmasi perubahan

Audit bersifat read-only terhadap source/config/data/runtime. Tidak ada server, browser, database, atau layanan eksternal yang diakses. Tidak ada source, test, konfigurasi, schema, dependency, migration, seed, akun, event, transaksi, atau data yang diubah. Tidak ada file lokal yang dihapus, dipindahkan, atau dibersihkan. Seluruh perubahan worktree yang sudah ada dipertahankan; penambahan yang diminta hanya laporan ini.

## 13. Rekomendasi tahap berikutnya

**Tahap berikutnya saja: Gate 1 — Persiapan dan verifikasi infrastruktur test terisolasi.** Kumpulkan dan tinjau bukti account/project, instance/network identity, isolasi dari production dan staging, egress deny, upload/storage scope, serta resource owner/expiry. Jangan mulai implementasi guard/launcher, provisioning database, migration, fixture, maupun browser test sebelum Gate 1 selesai dan disetujui secara eksplisit.
