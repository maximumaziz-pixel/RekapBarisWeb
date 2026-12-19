# Canonical Role Migration — Technical Audit Rekap Baris

> **Jenis:** audit teknis statis dan rekomendasi migrasi; bukan persetujuan atau implementasi migrasi.
> **Branch saat audit:** `audit/master-repository`.
> **Batas bukti:** repository lokal diperiksa; database aktual, data akun, secrets/runtime environment, deployment aktif, dan status penerapan migration tidak diakses. Tidak ada source, schema, migration, test, konfigurasi, atau data yang diubah. Tidak ada build, test, seed, migration, atau query database yang dijalankan.

## 1. Executive Summary

### Kesimpulan

Target tujuh canonical role dapat dirancang, tetapi keadaan repository belum merepresentasikannya secara konsisten. Enum Prisma saat ini memuat sembilan nilai. Dua identifier tambahan ditemukan hanya dalam riwayat migration, sehingga terdapat **11 nilai role aktif/historis yang terbukti di schema/migration**. Hitungan ini tidak mencakup marker Super Admin berupa username/email, dan bukan hitungan akun di database.

Temuan dengan dampak migrasi tertinggi:

1. **Super Admin bukan role database.** Akun dengan role `ADMIN` dapat dianggap Super Admin oleh helper berdasarkan username khusus atau email yang cocok dengan `SUPER_ADMIN_EMAIL`. Seed juga mendefinisikan akun bernama Super Admin dengan role `ADMIN`. Tidak ditemukan One-Time Bootstrap khusus, jalur promosi role, autentikasi ulang khusus, atau audit trail perubahan role.
2. **`requireStaff` terlalu luas untuk desain target.** Allowlist backend berisi `ADMIN`, `TEAM`, dan `TIM_REKAP`; beberapa API user management, assignment Juri, transaksi dan operasi lain memakai middleware itu. Ini memberi kedua role rekap akses global pada route tersebut, bukan hanya izin Panitia per event. Skema create akun membatasi role yang dapat dibuat sehingga temuan ini bukan bukti bahwa `TEAM`/`TIM_REKAP` dapat membuat Admin atau mengubah role.
3. **Alias tidak aman dipetakan hanya dari label.** `TEAM`/`TIM_REKAP` dan `JUDGE` perlu rekonsiliasi manual. `ADMIN` juga perlu pemisahan eksplisit antara Admin dan kandidat Super Admin berdasarkan daftar yang diverifikasi pemilik sistem. Alias Organizer/Peserta/Juri dapat dimigrasikan hanya setelah identitas dan relasi yang terkait dipertahankan.
4. **Assignment adalah data otorisasi, bukan detail sampingan.** `EventStaffAccess` menyimpan assignment, divisi, dan permissions per event; `JudgeAssignment` menyimpan event dan kategori Juri; `Event.organizerId` menyimpan ownership; registrasi Peserta dapat ditautkan ke `User`. Semua relasi ini harus dipreservasi. Jangan menyederhanakan migrasi dengan menghapus assignment atau relasi.
5. **Riwayat migration mengandung perubahan destruktif.** Salah satu migration mengganti enum sambil menghapus `JUDGE`, menghapus tabel `JudgeAssignment`, dan membuang beberapa relasi penilaian. Migration berikutnya membangun ulang `JudgeAssignment` dan mengonversi `JURI` ke `DEWAN_JURI`, tetapi file yang diperiksa tidak menunjukkan penyalinan data assignment lama. Status migration di database tidak diketahui.
6. **Kebijakan Express-satu-satunya sumber otorisasi belum terpenuhi.** Beberapa Next.js Route Handler memakai NextAuth lalu membaca/menulis Prisma dan menjalankan role, assignment, scoring, serta ownership checks sendiri. Ini menjadi permukaan yang harus dikonsolidasikan atau dibuktikan sebagai transport-only sebelum arsitektur target diberlakukan.
7. **Session role dibaca kembali dari database pada alur yang diperiksa.** Express memuat ulang record User untuk setiap request terautentikasi. NextAuth JWT callback juga mengambil user dari database dan mengisi ulang role. Ini mendukung penerapan perubahan role pada pemanggilan backend/callback berikutnya, tetapi tidak membuktikan setiap UI/API memanggil jalur tersebut setiap saat atau bahwa semua cache/deployment sudah sinkron.

### Rekomendasi inti

Jalankan rekonsiliasi dan snapshot terlindungi sebelum perubahan schema. Tambahkan target role secara expand-first; pindahkan hanya akun yang identitas dan assignment-nya tervalidasi. Karantina token/record ambigu tanpa mengubah role atau menghapus relasi. Pisahkan Super Admin dengan proses bootstrap sekali pakai dan aksi promosi audited. Setelah itu konsolidasikan otorisasi di Express dan uji session, assignment, serta rollback di lingkungan staging dengan salinan data yang dilindungi.

## 2. Audit Scope and Method

Audit statis mencakup:

- Prisma enum/model dan seluruh berkas `migration.sql` yang tersedia; pencarian fokus pada deklarasi dan konversi `UserRole`.
- Helper, middleware, endpoint role/akun/assignment, dan pemeriksaan ownership/permission di Express.
- NextAuth Credentials/Google, JWT/session callback, helper token bersama, layout role Next.js, dan Route Handler API yang menyentuh identitas atau scoring.
- Referensi role UI Vite/React, seed akun, serta test unit yang berkaitan.
- Dokumen kebijakan [MASTER_ROLE_PERMISSION_MATRIX.md](./MASTER_ROLE_PERMISSION_MATRIX.md) dan bukti audit [CANONICAL_ROLE_MAPPING_AUDIT.md](./CANONICAL_ROLE_MAPPING_AUDIT.md).

Metode: inspeksi berkas dan pencarian kode lokal; referensi nomor baris menunjuk isi yang dibaca. Tidak dilakukan introspeksi database, validasi status migration, request runtime, simulasi endpoint, atau pemeriksaan deployment. Karena itu, hasil membedakan **bukti source**, **risiko**, dan **kondisi yang belum diverifikasi**.

## 3. Git and Repository Baseline

- Branch aktif sebelum audit: `audit/master-repository`.
- Baseline `git status --short --branch` menunjukkan perubahan lokal yang telah ada: `.github/workflows/deploy.yml`, `README.md`, dan dokumen-dokumen di `docs/audit/`.
- File laporan ini belum ada pada baseline. Seluruh perubahan tersebut dipertahankan; tidak ada operasi checkout, reset, clean, stash, commit, atau push.
- Pemeriksaan akhir status Git wajib dilakukan setelah laporan dibuat. Perubahan terdahulu pada workflow, README, dan audit tidak dianggap sebagai bagian dari tugas ini.

## 4. Database Role Inventory

### 4.1 Nilai role di schema saat ini

`UserRole` pada [schema Prisma](../../prisma/schema.prisma#L11) memuat sembilan nilai:

| Nilai sekarang | Target desain | Catatan bukti |
|---|---|---|
| `ADMIN` | `ADMIN` atau `SUPER_ADMIN` | Satu nilai menyatukan dua kapasitas; keputusan per akun perlu diverifikasi. |
| `TEAM` | Belum diputuskan | Berada dalam staff allowlist global; jangan auto-map. |
| `EVENT_STAFF` | `PANITIA` | Hanya aman jika assignment dan permission event tetap menjadi otoritas aktual. |
| `ORGANIZER` | `ORGANIZER` | Ownership tersimpan pada `Event.organizerId`; perlu cek literal role dan relasi. |
| `PARTICIPANT` | `PESERTA` | Nilai peserta utama pada default dan sejumlah jalur API. |
| `PESERTA` | `PESERTA` | Alias aktif; penerimaan tidak seragam antar endpoint. |
| `PENYELENGGARA` | `ORGANIZER` | Alias Organizer yang digunakan helper tertentu, tetapi bukan semua pemeriksaan. |
| `DEWAN_JURI` | `JURI` | Nilai Juri aktif; assignment dan status approval juga diperiksa. |
| `TIM_REKAP` | Belum diputuskan | Seed dan staff allowlist global; tidak otomatis `ADMIN` atau `PANITIA`. |

`User.role` default saat ini adalah `PARTICIPANT`; model User juga menyimpan status, approval, `authVersion`, username/email, dan relasi akun/assignment ([User](../../prisma/schema.prisma#L91)). Nilai enum tidak dapat menyatakan Super Admin secara terpisah; `PANITIA` dan `PENGUNJUNG` tidak ada di enum tersebut.

### 4.2 Nilai yang hanya ditemukan pada migration historis

| Nilai historis | Bukti | Interpretasi |
|---|---|---|
| `JUDGE` | Enum awal di [migration 20261022211813](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L2); migration selanjutnya memberi warning nilai akan dihapus di [20261022234803](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L4). | Tidak ditemukan konversi eksplisit untuk akun `JUDGE` pada migration penggantian enum yang diperiksa. Jika masih tersimpan pada database saat migration itu dijalankan, warning menyatakan operasi dapat gagal. Keberadaan row tidak diketahui. |
| `JURI` | Ditambahkan oleh [migration 20261105090000](../../prisma/migrations/20261105090000_integrate_sadur_and_next_auth/migration.sql#L17), kemudian dikonversi ke `DEWAN_JURI` di [migration 20261112100000](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L17). | Ada pemetaan source eksplisit. Tidak membuktikan migration sudah dijalankan pada semua lingkungan atau row lama telah hilang. |

Nilai `SUPER_ADMIN`, `PANITIA`, dan `PENGUNJUNG` tidak ditemukan sebagai nilai enum schema sekarang. `PENGUNJUNG` juga tidak ditemukan sebagai akun role executable yang diperiksa; akses publik tampak sebagai akses anonim/routing publik.

### 4.3 Model, relasi, dan cascade yang memengaruhi migrasi

| Resource | Hubungan yang harus dipertahankan | Bukti |
|---|---|---|
| Event Organizer | `Event.organizerId` adalah FK wajib ke User; relasi Event memakai `onDelete: Cascade`. Mengganti role tidak boleh mengganti owner secara implisit. | [Event](../../prisma/schema.prisma#L141) |
| Registration Peserta | `EventRegistration.eventId` wajib, `userId` nullable; penghapusan User memakai `onDelete: SetNull`. Registrasi dan roster merupakan data terpisah dari role. | [EventRegistration](../../prisma/schema.prisma#L224) |
| Panitia | `EventStaffAccess` memiliki `eventId`/`userId` nullable, `division`, array `permissions`, dan unique pasangan event-user. FK ke User dan Event memakai `Cascade`. | [EventStaffAccess](../../prisma/schema.prisma#L267) |
| Juri assignment | `JudgeAssignment` menghubungkan event, user Juri, dan `assignedCategories`; pasangan event-Juri unik. FK ke User/Event memakai `Cascade`. | [JudgeAssignment](../../prisma/schema.prisma#L348) |
| Penilaian | Model scoring menyimpan `judgeId`; beberapa relasi memakai `SetNull`, sementara model legacy `Score.judge` memakai `Restrict`. | [CompetitionScore dan ScoringAuditLog](../../prisma/schema.prisma#L375), [model Score legacy](../../prisma/schema.prisma#L600) |

Role change bukan penghapusan relasi. Risiko data migrasi meliputi assignment Panitia/Juri hilang karena cascade jika akun terhapus, registrasi kehilangan hubungan pemilik akibat `SetNull`, ownership event berubah, serta attribution nilai/audit menjadi tidak lengkap.

### 4.4 Batas verifikasi database

Tidak ada koneksi/query database dilakukan. Karena itu tidak diketahui:

- Nilai role yang benar-benar berada di database saat ini, jumlah akun per role, duplikasi identitas, akun tanpa assignment, atau assignment yatim.
- Apakah migration tertentu diterapkan, tertunda, gagal, atau menyimpang antar environment.
- Apakah backup produksi memuat role `JUDGE`/`JURI` atau assignment sebelum migrasi historis.

Jangan menyimpulkan bahwa daftar enum source adalah inventaris data aktual.

## 5. Legacy Role Inventory

### Source role behavior

- [roles.cjs](../../backend/roles.cjs#L1) mendefinisikan staff sebagai `ADMIN`, `TEAM`, `TIM_REKAP` dan Organizer sebagai `ORGANIZER`, `PENYELENGGARA`.
- [server.cjs](../../backend/server.cjs#L63) memiliki staff allowlist lokal tambahan yang sama.
- [seed.js](../../prisma/seed.js#L11) menerima beberapa pasangan role lama untuk mencocokkan kompatibilitas seed. Akun seed pertama bertipe `ADMIN`, sedangkan grup rekap memakai `TIM_REKAP` ([deklarasi akun](../../prisma/seed.js#L19)).
- Jalur peserta memakai `PARTICIPANT` dan kadang `PESERTA`; frontend Next peserta menerima keduanya ([layout Peserta](../../app/peserta/layout.jsx#L5)). Backend dan beberapa frontend lain masih membandingkan literal tunggal.
- Juri aktif diperiksa sebagai `DEWAN_JURI`; jalur assignment/scoring tidak menganggap label role saja cukup dan memeriksa `JudgeAssignment`/kategori.
- Tidak ditemukan role enum akun `PENGUNJUNG`. Jangan membuat akun pengunjung atau memigrasi akses publik menjadi akses privat tanpa keputusan produk.

## 6. Legacy Super Admin Identification

### Bukti jalur yang ditemukan

1. [super-admin.cjs](../../backend/super-admin.cjs#L1) mencocokkan username khusus secara case-insensitive, atau email pengguna dengan nilai environment `SUPER_ADMIN_EMAIL` yang cocok persis setelah normalisasi.
2. [server.cjs](../../backend/server.cjs#L298) mengembalikan boolean `canDeleteUsers` dari helper itu; endpoint delete akun juga melakukan guard server-side inline dengan helper tersebut ([endpoint](../../backend/server.cjs#L5654)).
3. Seed mendefinisikan akun ber-role `ADMIN` dengan nama default “Super Admin” dan username yang bersumber dari `SEED_ADMIN_USER_NAME` ([seed account](../../prisma/seed.js#L19)). Seed menolak mengubah akun yang sudah ada dan hanya membuat akun yang belum ada ([seedAccount](../../prisma/seed.js#L110)).
4. Repository search tidak menemukan nilai enum `SUPER_ADMIN`, middleware `requireSuperAdmin`, endpoint promosi role, ataupun mekanisme One-Time Bootstrap yang khusus.
5. Login/session membawa role DB; marker Super Admin tidak menjadi claim canonical yang tersimpan terpisah di schema/session. Frontend legacy menerima flag `canDeleteUsers` untuk UI, tetapi UI bukan kontrol akses.

### Penilaian dan batasan

Source membuktikan jalur klasifikasi, **bukan** bahwa username/email tertentu benar-benar digunakan akun di produksi, siapa pemiliknya, nilai `SUPER_ADMIN_EMAIL` runtime, ataupun keberadaan credential. Tidak ada password, token, secret, private key, atau nilai environment runtime dicantumkan dalam audit.

Marker berbasis atribut profil berisiko salah klasifikasi ketika identitas berubah atau nilai environment salah konfigurasi. Jika role baru ditambahkan, migrasi Super Admin harus didasarkan pada daftar akun yang disahkan dan diverifikasi, bukan pemindaian otomatis username/email. Seed tidak boleh menjadi pengganti bootstrap pertama yang protected dan one-time.

## 7. Express Authorization Audit

### 7.1 Authentication dan sumber role

[requireAuth](../../backend/server.cjs#L315) memverifikasi cookie JWT, mengambil User dari Prisma berdasarkan subject, memeriksa `status` dan `authVersion`, lalu menempelkan record DB ke `req.user`. Role otorisasi berasal dari record yang dibaca backend, bukan role bebas dari body/query. Token Express yang diterbitkan membawa subject dan version, bukan sebagai sumber otorisasi role ([signIn](../../backend/server.cjs#L305)).

Ini bukti untuk jalur middleware tersebut; bukan bukti bahwa setiap route/socket/Next Route Handler memakai middleware yang benar.

### 7.2 Middleware dan cakupan staff

| Kontrol | Perilaku source | Implikasi migrasi |
|---|---|---|
| `requireStaff` | `isStaffRole(req.user.role)`; helper mengizinkan `ADMIN`, `TEAM`, `TIM_REKAP`. | Role rekap mendapat global staff access di setiap route yang menggunakan middleware ini. Pecah menjadi hak Admin yang eksplisit dan assignment/permission Panitia event-scoped. |
| `requireAdmin` | Membandingkan literal role `ADMIN`. | Tidak membedakan Admin dari Super Admin; sesuaikan dengan role canonical dan kebijakan pewarisan kewenangan yang disetujui. |
| `requireStaffOrOwnedEvent` | Staff allowlist bypass ownership; `EVENT_STAFF` diperiksa terhadap event permission; Organizer dicek `organizerId`. | Alias staff global tidak boleh disamakan dengan Panitia. Periksa setiap route untuk bypass global dan memastikan ownership/resource relation benar. |
| `requireEventOwnerOrAdmin` | Admin literal atau Organizer helper; memuat event dengan filter owner untuk Organizer. | Aliases Organizer hanya bekerja pada jalur yang memakai helper; lintasi semua route yang membandingkan literal. |
| `requireSuperAdmin` | Tidak ditemukan. | Aksi platform harus memiliki kontrol terpusat, bukan UI flag atau helper identitas eksternal. |

Sumber: [middleware/helper server](../../backend/server.cjs#L332), [staff/Organizer role helper](../../backend/roles.cjs#L1), [Admin and ownership guards](../../backend/server.cjs#L371).

### 7.3 Endpoint account dan role changes

- `POST /api/admin/users` memakai `requireStaff`; schema role yang dipakai membatasi create ke `PARTICIPANT`, `ORGANIZER`, atau `DEWAN_JURI` ([schema](../../backend/server.cjs#L482), [route](../../backend/server.cjs#L5522)). Jadi route ini tidak menerima `ADMIN` atau `SUPER_ADMIN`, tetapi `TEAM`/`TIM_REKAP` yang lolos middleware tetap dapat membuat jenis akun yang diizinkan.
- `PATCH /api/admin/users/:id/status` mengubah status/approval, bukan role, dan mengecualikan staff role lama ([route](../../backend/server.cjs#L5609)).
- `DELETE /api/admin/users/:id` memakai marker `isSuperAdminUser`; bukan role DB Super Admin, tidak ada bukti role-change audit atau perlindungan Super Admin terakhir pada path yang diperiksa.
- Tidak ditemukan endpoint khusus yang mempromosikan role User. Keberadaan perubahan manual DB atau tooling operator di luar source tidak dapat diverifikasi.
- Login/register membatasi role publik pada subset yang diizinkan; nilai role dari request divalidasi dengan enum zod ([schema register/login](../../backend/server.cjs#L482)).

### 7.4 Panitia dan Juri

- `EventStaffAccess` diperiksa dengan pasangan `userId`, `eventId`, dan permission aktual dalam helper ([permission lookup](../../backend/server.cjs#L405)). Divisi preset berada di helper yang sama ([preset dan allowlist](../../backend/server.cjs#L391)).
- Permission backend saat ini tidak mencantumkan `participant-config`; ia hanya menerima permission yang berada dalam set source. Jangan menganggap konfigurasi peserta sudah memiliki permission terpisah hanya karena desain canonical mensyaratkannya.
- Assignment Juri dibuat/dikelola lewat route yang memakai `requireStaff`; role calon Juri harus `DEWAN_JURI`, aktif, terverifikasi, approved, serta assignment kategori divalidasi ([assignments](../../backend/server.cjs#L4803)).
- Jalur scoring memeriksa role Juri dan assignment/scoring context. Role saja tidak cukup untuk mengakses seluruh event ([context Juri](../../backend/server.cjs#L1229)).

## 8. Next.js Authentication and Session Audit

### 8.1 NextAuth dan session

[auth.ts](../../auth.ts#L11) menggunakan Prisma adapter, JWT strategy, cookie `rb_session`, dan codec token bersama. Credentials login mengambil role dari database. Pada callback JWT, NextAuth mencari User terkini, mengecek status/approval/version, lalu mengisi ulang `token.role`; callback session menyalin role tersebut ke `session.user` ([JWT/session callbacks](../../auth.ts#L155)).

Express juga membaca ulang User dari database setiap request terautentikasi. Karena itu, berdasarkan source yang diperiksa, perubahan role yang tersimpan dapat memengaruhi request Express berikutnya dan pemanggilan NextAuth callback berikutnya tanpa bergantung pada role lama dalam cookie. Namun:

- Tidak ada route role-change yang terlihat untuk memastikan proses mutasi menaikkan/menurunkan `authVersion`.
- Role-refresh bukan bukti bahwa browser, server render, cache, dan semua route menjalankan callback pada waktu yang sama.
- Tidak ada uji runtime yang membuktikan pencabutan akses di lingkungan deployed.
- `authVersion` digunakan untuk invalidasi token ketika version berubah, tetapi bukan audit log perubahan role.

Token bersama memungkinkan NextAuth dan Express memverifikasi format/signature token yang kompatibel ([shared-session-token](../../utils/shared-session-token.js#L1), [test kompatibilitas token](../../tests/shared-session-token.test.mjs#L8)). Token yang valid tetap bukan otorisasi: backend harus memuat ulang role, status, assignment, dan permission.

### 8.2 Role checks pada frontend

- Next layout Juri memeriksa session role `DEWAN_JURI` ([layout Juri](../../app/juri/layout.jsx#L1)); layout Peserta menerima `PARTICIPANT` dan `PESERTA` ([layout Peserta](../../app/peserta/layout.jsx#L5)).
- Next registration UI menawarkan hanya `PARTICIPANT`, `ORGANIZER`, dan `DEWAN_JURI` ([register page](../../app/register/page.jsx#L5)). Validasi backend tetap wajib; pilihan UI tidak membatasi request langsung.
- Dashboard legacy Vite masih memiliki `STAFF_ROLES` `ADMIN`/`TEAM`/`TIM_REKAP`, pemeriksaan alias Organizer, serta UI flag Super Admin ([src/App.jsx](../../src/App.jsx#L65)). Paket membangun Vite dan Next sekaligus serta menyediakan target Vite dan Next terpisah ([package scripts](../../package.json#L11)).
- Keputusan produk menyatakan Next.js satu-satunya frontend produksi. Source build script masih membangun Vite dan Next; status deploy aktual dan apakah bundle Vite masih disajikan belum dapat dipastikan dari audit ini.

### 8.3 Route Handler Next.js bukan sekadar BFF saat ini

Beberapa route mengakses Prisma secara langsung dan mengimplementasikan domain flow:

- `/api/juri/score` mengambil user, mengecek role/approval, memeriksa event assignment/category, mengelola final lock dan menyimpan score langsung ([role/assignment check](../../app/api/juri/score/route.ts#L23), [POST/persist](../../app/api/juri/score/route.ts#L191)).
- `/api/scoring/submit` memvalidasi role Juri dan `JudgeAssignment`, lalu melakukan `score.upsert` langsung ([handler](../../app/api/scoring/submit/route.ts#L26)).
- Route peserta juga memfilter/mengubah data Prisma langsung dengan `userId` session (contoh [registrations](../../app/api/participant/registrations/route.ts#L7), [roster ownership](../../app/api/participant/registrations/%5BregistrationId%5D/roster/route.ts#L52)).

Ini adalah **conflict arsitektur terhadap target Express sebagai satu-satunya sumber business logic/authorization**, walaupun route tersebut memiliki pemeriksaan yang nyata. Migrasi role tidak boleh hanya mengubah Express: semua handler langsung, server-rendered page, auth helper, dan fallback/legacy endpoint harus dipetakan, dialihkan, atau diberi status deprecation serta diuji.

## 9. Role Alias Mapping Matrix

Status migration mengikuti kategori `CLEAR`, `CONDITIONAL`, `MANUAL_RECONCILIATION`, `HISTORICAL_ONLY`, dan `UNVERIFIED`. `CLEAR` berarti semantik target serta kondisi data untuk migrasi dapat dibuktikan; sekadar nama serupa tidak cukup.

| Legacy role | Canonical role | Evidence | Required validation | Migration status | Risk |
|---|---|---|---|---|---|
| `ADMIN` | `ADMIN` atau `SUPER_ADMIN` | Enum aktif; staff helper dan Admin route menggunakan `ADMIN`; akun seed Super Admin juga memakai `ADMIN`; marker khusus berada di luar enum. | Rekonsiliasi per User ID dengan daftar Admin dan Super Admin yang disahkan; konfirmasi kepemilikan dan akses ulang. | `MANUAL_RECONCILIATION` | Promosi massal ke Super Admin berisiko privilege escalation; pemetaan semua ke Admin dapat menghilangkan satu-satunya akses platform. |
| `TEAM` | Belum ditentukan; hanya setelah rekonsiliasi dapat menjadi subset Admin atau Panitia | Enum aktif serta staff global allowlist; tidak ada assignment event sebagai syarat semua akses staff. | Cocokkan akun, tugas operasional, event, assignment, riwayat aksi, dan izin yang memang diperlukan. | `MANUAL_RECONCILIATION` | Pemetaan ke Admin atau `PANITIA` tanpa bukti dapat memperluas atau mencabut akses. |
| `TIM_REKAP` | Belum ditentukan; jangan otomatis `ADMIN`/`SUPER_ADMIN` | Enum aktif, seed akun rekap, dan global staff allowlist. | Sama seperti `TEAM`; identifikasi privilege minimum yang diperlukan per akun. | `MANUAL_RECONCILIATION` | Mengubah label saja mempertahankan global staff access; promosi ke Super Admin tidak didukung bukti. |
| `EVENT_STAFF` | `PANITIA` | Enum aktif; route membuat akun `EVENT_STAFF`, lalu `EventStaffAccess` dengan event/division/permissions. | Cocokkan seluruh assignment aktif dan nullable/orphan rows; pastikan permission valid, event scope, dan akses lintas event tetap sama atau lebih sempit. | `CONDITIONAL` | Memetakan role tanpa assignment dapat membuat akun tidak berfungsi; menjadikan role global menghilangkan batas event. |
| `ORGANIZER` | `ORGANIZER` | Enum aktif; `Event.organizerId` dan helper owner checks. | Periksa semua event owner, akun ganda/duplikat, dan route yang memakai literal `ORGANIZER`. | `CONDITIONAL` | Salah penggabungan akun mengalihkan ownership; literal checks dapat menolak akun setelah migrasi parsial. |
| `PENYELENGGARA` | `ORGANIZER` | Alias dikenali `isOrganizerRole`; sebagian jalur tetap membandingkan literal role. | Pertahankan `organizerId`; inventarisasi semua literal check dan verifikasi hak owner berdasarkan event. | `CONDITIONAL` | Inconsistency antar API/UI; perubahan role tanpa owner relationship dapat mengunci atau salah memberikan akses event. |
| `PARTICIPANT` | `PESERTA` | Enum aktif/default/registration; sebagian endpoint peserta menggunakan `userId` scope. | Pertahankan User ID, registrations, payments, orders, roster dan status; uji self-only access di seluruh endpoint. | `CONDITIONAL` | Registrasi dengan `userId` null atau akun ganda dapat memerlukan rekonsiliasi; alias check berbeda. |
| `PESERTA` | `PESERTA` | Enum aktif; diterima oleh Next layout dan beberapa kompatibilitas seed/UI, tetapi tidak di semua backend API. | Cocokkan data pemilik dan endpoint yang literal `PARTICIPANT`; uji transisi serta pendaftaran/login. | `CONDITIONAL` | Setelah normalisasi, endpoint yang belum konsisten dapat menolak akses atau salah mengotorisasi. |
| `DEWAN_JURI` | `JURI` | Role aktif; assignment API/scoring memeriksa role/status/approval dan assignment kategori. | Pertahankan seluruh `JudgeAssignment`, kategori, nilai historis, status, dan relasi actor; verifikasi tiap event/kategori. | `CONDITIONAL` | Role tanpa assignment memberi akses tidak benar; penghapusan relasi dapat merusak audit atau mencegah penilaian. |
| `JURI` (historis) | `JURI` | Ditambahkan di migration lalu secara eksplisit diubah ke `DEWAN_JURI` pada migration 20261112100000. | Cek status migration tiap environment dan bukti snapshot/backup; jangan re-run transform secara asumtif. | `HISTORICAL_ONLY` | Kondisi DB dapat berbeda; konversi ganda atau asumsi bahwa migration telah berjalan dapat merusak data/upgrade. |
| `JUDGE` (historis) | Kandidat `JURI`, hanya setelah validasi manual | Muncul pada enum awal; migration berikutnya memperingatkan penghapusan tanpa mapping `JUDGE` yang terlihat. | Cocokkan User ID, assignment/score historis, backup, dan migration ledger sebelum keputusan. | `MANUAL_RECONCILIATION` | Migration dapat gagal bila value masih ada; auto-map role saja bisa mengabaikan assignment/category. |

**Nilai yang bukan legacy account role:** `SUPER_ADMIN`, `PANITIA`, dan `PENGUNJUNG` adalah target canonical yang belum menjadi enum role saat ini. Akses publik `PENGUNJUNG` sebaiknya tetap anonim kecuali keputusan produk menyetujui akun publik tersendiri. Target role yang tak ditemukan di data tidak boleh dipaksakan menjadi transform data.

## 10. Assignment and Relationship Preservation

### Panitia

- Model mendukung beberapa baris `EventStaffAccess` untuk satu `userId` pada event berbeda secara konseptual; unique constraint membatasi satu pasangan event/user.
- Sumber assignment utama adalah `eventId`, `userId`, `division`, dan `permissions`; divisi preset backend merekomendasikan permissions, sementara akses aktual diperiksa melalui permission.
- Endpoint pembuatan Panitia saat ini menolak email yang sudah ada dan membuat akun baru sebelum membuat satu assignment. Walau schema dapat merepresentasikan akses multi-event, alur ini tidak membuktikan bahwa akun lama dapat ditugaskan ke event lain lewat endpoint tersebut.
- Permission backend saat ini tidak memiliki `participant-config`; perlu keputusan implementasi sebelum Panitia dengan permission `score-edit` terpisah dari konfigurasi peserta dapat dimigrasikan dengan ekuivalensi penuh.
- Tidak ditemukan role check global `EVENT_STAFF` yang berdiri sendiri pada jalur helper ownership/scoring; tetap audit route-by-route karena ada beberapa API legacy dan middleware yang menggabungkan role staff global.

### Juri

- Satu assignment mengaitkan satu event dan satu User Juri serta daftar kategori.
- API assignment menghapus semua assignment untuk event lalu membuat ulang set yang dikirim dalam transaksi. Ini menuntut rekonsiliasi assignment sebelum perubahan; pembaruan role/migrasi tidak boleh meniru operasi replace yang dapat kehilangan data.
- Scoring checks memeriksa role `DEWAN_JURI` dan assignment serta kategori, namun ada lebih dari satu route/implementation path.
- `CompetitionScore.judgeId` nullable dan `SetNull` pada deletion path; model legacy `Score.judgeId` berelasi `Restrict`. Jangan menghapus user untuk merapikan enum.

### Organizer dan Peserta

- Event ownership ditautkan langsung melalui `Event.organizerId`; jaga foreign key dan pemetaan account ID.
- Registrasi Event menautkan event dan opsional `userId`; API peserta menegakkan user scope pada sejumlah jalur. Pertahankan hubungan walau role berubah.
- Relasi transaksi, pembayaran, roster, dan skor dapat menyimpan data pemilik secara terpisah; perubahan role tidak boleh mengganti primary User ID atau melebur akun hanya berdasarkan email/name.

## 11. Canonical Migration Design

Rekomendasi berikut adalah rancangan, bukan perintah menjalankan migration.

| Area | Kondisi saat ini | Perubahan yang diperlukan | File/model terkait | Ketergantungan / risiko | Cara verifikasi & prasyarat |
|---|---|---|---|---|---|
| Enum canonical | 9 enum aktif; `SUPER_ADMIN`, `PANITIA`, `PENGUNJUNG` belum ada. | Rencanakan expand-first schema yang mendukung canonical state dan transisi. Tentukan apakah `PENGUNJUNG` merupakan principal anonim atau akun persisted sebelum memasukkannya sebagai enum database. | [schema UserRole](../../prisma/schema.prisma#L11), migration role. | Enum update memiliki ketergantungan urutan dan perbedaan perilaku PostgreSQL version; rollback enum tidak selalu aman. | Review Prisma diff dan urutan deployment di staging; backup dan migration status konsisten. |
| Pisah Super Admin/Admin | Keduanya tersimpan `ADMIN`; marker identitas eksternal mengubah satu akun menjadi Super Admin untuk sebagian aksi. | Tambahkan role tersendiri; migrasikan hanya akun yang disetujui. Ganti seluruh marker username/email dengan pemeriksaan role backend. Jangan otomatis mempromosikan semua `ADMIN`. | [schema](../../prisma/schema.prisma#L11), [super-admin helper](../../backend/super-admin.cjs#L1), seed, server auth/routes, session typings/UI. | Salah klasifikasi dapat membuka akses platform atau mengunci akses Admin; endpoint `requireAdmin` perlu keputusan apakah Super Admin juga diizinkan. | Cocokkan hasil query read-only yang disetujui (tidak dilakukan audit ini) dengan daftar identitas; uji silang endpoint role dan UI. |
| `TEAM` / `TIM_REKAP` | Termasuk `requireStaff`; data akun/assignment produksi tidak diperiksa. | Hentikan penggunaan sebagai global staff. Tentukan per akun apakah perlu tugas Admin atau Panitia event; paling sedikit privilege yang cukup; jangan menjadikan alias sebagai shortcut. | [roles.cjs](../../backend/roles.cjs#L1), [server guards](../../backend/server.cjs#L332), seed. | Revoke tak terencana menghentikan operasi; promosi luas merupakan privilege escalation. | Uji semua endpoint staff dengan akun hasil mapping dan deny untuk role tak dikenal/karantina. |
| Organizer alias | Helper mendukung `ORGANIZER`/`PENYELENGGARA`; route literal tidak seragam. | Normalisasi akun setelah validasi ownership; ubah semua role checks ke resolver/policy canonical tunggal di Express. | `User.role`, `Event.organizerId`, `roles.cjs`, Express routes, Next handlers. | Mengubah role tanpa relasi ownership tidak cukup; endpoint legacy dapat divergent. | Bandingkan event owner, hak baca/tulis per event dan endpoint langsung sebelum/sesudah. |
| Peserta alias | `PARTICIPANT` dan `PESERTA` sama-sama ada dan checks bervariasi. | Normalisasi ke `PESERTA` hanya setelah audit hubungan akun dan child records; pelihara self-scope. | Schema, registration, account/session callbacks, Next routes. | Account uniqueness/duplicate identity bisa menimbulkan merge salah; status approval perlu dipertahankan. | Uji seluruh endpoint profile/registration/payment/roster dan akses peserta lain. |
| Juri | `DEWAN_JURI` aktif, `JURI` pernah dimigrasikan, `JUDGE` historis; assignment bersifat terpisah. | Normalisasi role ke `JURI` terverifikasi; pertahankan mapping assignment/category dan nilai historical. Abaikan role saja sebagai bukti assignment. | [JudgeAssignment](../../prisma/schema.prisma#L348), scoring records, role middleware, Next scoring routes, migrations. | `JUDGE` mungkin tertinggal; migrations lama pernah menghapus assignment. | Cocokkan assignment snapshot/event/category/value counts; verify all scoring endpoints with assigned/unassigned accounts. |
| Panitia | `EVENT_STAFF` dengan assignment/permissions; tidak sama dengan `TEAM`/`TIM_REKAP`. | Migrasikan ke `PANITIA` sambil memelihara semua assignment. Pastikan role global tidak melewati `EventStaffAccess`. | [EventStaffAccess](../../prisma/schema.prisma#L267), [staff routes](../../backend/server.cjs#L794), permission helper. | Endpoint creation tidak menunjukkan reuse existing account; permission `participant-config` belum tersedia. | Uji beberapa event dan setiap permission terpisah termasuk revoke, request berikutnya, dan lintas event. |
| Session sync | Express lookup User DB per request; NextAuth JWT callback lookup DB dan refresh claim. | Role/policy change menjadi efektif pada server berikutnya; definisikan invalidation untuk session/caches dan hindari memakai role token sebagai sumber otorisasi. | [Express auth](../../backend/server.cjs#L315), [NextAuth callback](../../auth.ts#L155), shared session token. | Cache/Route Handler belum teruji; version increment saja tidak otomatis mengaudit perubahan. | Test cookie aktif dari kedua stack sebelum/sesudah perubahan role, termasuk revoked/disabled status. |
| Role change audit | `ScoringAuditLog` mencatat scoring; tidak ditemukan audit khusus perubahan role/assignment. | Buat log append-only khusus role lifecycle dengan actor, target, old/new role, alasan, waktu, reauth evidence/reference, bootstrap/promote/revoke action, correlation ID, dan hasil. | Model audit yang akan disetujui; service Express role lifecycle. | Audit harus tahan terhadap penghapusan target/actor dan tidak dapat diubah oleh admin biasa. | Uji setiap aksi menghasilkan tepat satu audit event; uji failure atomicity dan akses baca audit. |

## 12. Quarantine and Manual Reconciliation

### Peraturan wajib

Akun/relasi ambigu dipisahkan dari jalur migrasi otomatis. Karantina tidak berarti menghapus akun atau assignment. Jangan menebak role, menghapus account, menghapus foreign key/assignment, ataupun memberi privilege lebih tinggi.

### Kasus yang perlu karantina

- `ADMIN` yang belum dapat dibuktikan sebagai Admin biasa atau Super Admin.
- `TEAM`/`TIM_REKAP` tanpa data penugasan yang menjelaskan cakupan hak yang sah.
- `JUDGE` historis yang tidak dapat dicocokkan secara meyakinkan dengan identitas, assignment, dan score historical.
- Duplikasi username/email atau akun lebih dari satu yang mungkin merepresentasikan identitas sama.
- `EVENT_STAFF` dengan `eventId`/`userId` null, assignment ganda, permission tak dikenal, atau akun tidak aktif tetapi assignment masih ada.
- `DEWAN_JURI` tanpa assignment yang dapat diverifikasi, atau assignment dengan kategori/event yang sudah tidak cocok.
- Organizer yang memiliki event ownership bermasalah atau alias role tetapi tidak memiliki hubungan yang jelas.
- Akun peserta dengan banyak registrasi yang tidak dapat direkonsiliasi dengan satu User ID.

### Catatan minimum karantina

Simpan di staging/ledger akses terbatas: identitas internal yang stabil, role source, target sementara `UNRESOLVED` di ledger (bukan role canonical baru), alasan karantina, relasi/assignment yang tidak cocok, bukti yang perlu diminta, approver, waktu, dan hasil rekonsiliasi. Hindari menyalin password/token/secret ke laporan atau tiket. Akun karantina harus deny akses berhak istimewa sampai persetujuan selesai; jangan menghapus akun maupun relasinya.

## 13. Bootstrap and Super Admin Management

### Bootstrap pertama

Belum ditemukan mekanisme One-Time Bootstrap khusus. Rekomendasi:

1. Operasi bootstrap dibatasi pada deployment terkontrol dan hanya tersedia ketika belum ada Super Admin aktif.
2. Rahasia bootstrap dibuat di luar source, berumur singkat, sekali pakai, disimpan aman, tidak dikirim sebagai role/body biasa, dan tidak dicatat dalam log.
3. Proses mengikat akun yang telah terverifikasi; perubahan diserialisasi/atomik agar dua bootstrap bersamaan tidak membuat beberapa role tak terduga.
4. Simpan audit event bootstrap tanpa menyimpan token/secret. Setelah sukses, bukti bootstrap ditandai consumed dan route dinonaktifkan secara efektif.
5. Uji jalur gagal, replay, expired, concurrent requests, no-super-admin state, dan state ketika Super Admin sudah ada.

### Super Admin berikutnya

- Hanya Super Admin aktif yang dapat menambahkan/promosikan akun target yang sudah terdaftar.
- Wajib autentikasi ulang, konfirmasi khusus, validasi role/status target di backend, dan audit trail old/new role.
- Admin tidak dapat mengakses operasi ini.
- Tidak boleh mengubah role sendiri melalui edit profil biasa.
- Cegah penghapusan, demosi, disable, atau perubahan yang membuat jumlah Super Admin aktif menjadi nol. Gunakan transaksi/locking untuk menghadapi dua perubahan simultan.
- Sediakan proses pemulihan akses yang terkontrol jika kredensial satu-satunya Super Admin hilang; proses recovery bukan bypass tanpa audit.

## 14. Migration and Rollback Strategy

### Rencana bertahap

1. **Persetujuan dan inventarisasi:** setujui target role, definisi `PENGUNJUNG`, penanganan Team/Rekap, dan daftar Super Admin; ambil snapshot terlindungi dari role+identity mapping dan semua relasi/assignment sebelum perubahan.
2. **Validasi histori lingkungan:** bandingkan Prisma migration ledger dan kondisi schema/data untuk setiap environment; jangan mengasumsikan seluruh file dijalankan. Pastikan backup dapat dipulihkan.
3. **Expand:** tambah dukungan canonical tanpa menghapus nilai lama. Deploy kode yang bisa membaca canonical dan legacy dengan keputusan mapping eksplisit serta default deny untuk alias tak dikenal. Jangan memberi privilege lebih tinggi selama coexistence.
4. **Bootstrap dan audit:** implementasikan/validasi role lifecycle + One-Time Bootstrap sebelum memindahkan akun; pastikan log append-only dan proteksi last-Super-Admin.
5. **Dry-run migrasi:** hasilkan laporan per account ID: old role, proposed target, bukti, assignment count, ownership/registration counts, risk, `CLEAR/CONDITIONAL/MANUAL_RECONCILIATION`. Tidak melakukan update pada tahap ini.
6. **Karantina:** pisahkan baris manual/ambigu dari batch yang jelas. Pertahankan akun dan semua relasi; administrator berwenang memutuskan satu per satu.
7. **Migrasi data atomik dan terbatas:** ubah role hanya untuk baris yang disetujui. Jangan mengganti User ID, menghapus relasi, atau menjalankan delete-create assignment. Catat perubahan role; validasi invariant dalam transaksi atau batch yang bisa dilanjutkan secara idempotent.
8. **Verifikasi setelah batch:** hitung role before/after, orphan/null assignment, event ownership, registrasi, dan score attribution; uji role requests di kedua stack dan session yang telah aktif. Perbedaan hitungan menghentikan rollout.
9. **Contract kemudian:** setelah semua alias legacy terbukti kosong/terkarantina dan versi aplikasi lama tidak lagi berjalan, baru rencanakan penghapusan alias dari schema/code pada migration terpisah. Jangan menghapus enum lama di migration yang sama dengan pemetaan data.

### Migration historis dan rollback

- Migration `20261022234803` mengganti enum dan mencatat potensi kegagalan jika `JUDGE` masih tersimpan; file yang sama juga drop `JudgeAssignment` serta tabel scoring terkait. Ini tidak aman dianggap reversible hanya dengan rollback schema.
- Migration `20261112100000` membangun ulang `JudgeAssignment`; source yang diperiksa tidak menyalin row dari tabel lama. Pastikan database yang digunakan benar-benar melewati perubahan historis tersebut dan assignment sudah direkonsiliasi.
- Jangan menulis down migration yang sekadar mengubah canonical role kembali menjadi alias tanpa mapping lengkap. Simpan immutable pre-migration snapshot, audit ledger mapping, serta export assignment/ownership yang access-controlled.
- Jika migrasi gagal: hentikan batch, pertahankan database state yang ada, jangan menebak ulang role, pulihkan dari backup tervalidasi atau forward-fix yang disetujui dengan data snapshot. Jangan melakukan rollback destruktif tanpa rehearsal.
- Pemulihan akses: gunakan akun recovery yang disetujui dan tercatat; jangan mengembalikan seluruh akun ke `ADMIN` atau menonaktifkan pemeriksaan role sebagai workaround.

## 15. Security Risks

| Risiko | Status bukti | Dampak potensial | Kontrol migrasi |
|---|---|---|---|
| `TEAM`/`TIM_REKAP` mendapat global `requireStaff` | **Terkonfirmasi di source**: allowlist dan route memakai middleware staff. | Akses administratif terlalu luas dibanding Panitia event-scoped; juga API pengelolaan akun/assignment yang memakai middleware. | Hilangkan grant global per alias; deny-by-default; verifikasi seluruh endpoint, bukan UI. |
| Super Admin berbasis marker username/email | **Terkonfirmasi di source; kondisi akun/config runtime tidak diketahui.** | Salah konfigurasi atau perubahan identitas dapat salah memberi/mencabut kewenangan platform. | Role DB khusus, approval roster, audit promosi, tak ada auto-promotion. |
| Admin dan Super Admin sama-sama `ADMIN` pada beberapa route | **Terkonfirmasi di source.** | Boundary berbeda tidak terwakili konsisten; frontend flag tidak membatasi request API. | Ganti pemeriksaan inline dengan policy Express canonical; uji matrix endpoint. |
| Duplicate authorization logic Next/Express | **Terkonfirmasi di source.** | Perubahan policy dapat diterapkan pada satu stack tetapi tidak stack lain; hasil role/assignment bisa berbeda. | Express sebagai sumber otorisasi tunggal; route Next hanya proxy/BFF setelah migrasi disetujui. |
| Role berubah tetapi session lama masih valid secara token | **Potential; DB reload terimplementasi di jalur yang dibaca.** | Token mungkin tetap diterima, tetapi harus mengikuti current DB role; perilaku cache dan semua handler belum teruji. | Test kedua stack dengan cookie lama; invalidate cache/session sesuai kebutuhan; backend recheck tiap request. |
| Mapping role tanpa assignment | **Risiko struktural terkonfirmasi.** | Panitia/Juri kehilangan atau mendapat akses yang tidak sesuai, score attribution hilang. | Pertahankan relation ID; dry-run relasi; assignment tests sebelum/sesudah. |
| Perubahan enum menghapus `JUDGE`/assignment historis | **Terkonfirmasi dalam migration history; DB applicability tidak diketahui.** | Migration failure atau data/assignment loss pada environment dengan row lama. | Cek ledger/data/backup per environment; migrasi expand + data-preserving; rehearsal. |
| Multi-event Panitia tidak tercermin pada create flow | **Terkonfirmasi pada schema + endpoint create saat ini.** | Membuat akun baru untuk setiap event atau tidak dapat menambahkan account existing; duplicate identity/permission drift. | Rancang assignment-existing-user endpoint/service yang scoped, tanpa membuat global staff. |
| Last Super Admin tak terlindungi | **Tidak ditemukan guard pada jalur yang diperiksa; semua mutation path belum diverifikasi.** | Kehilangan akses platform secara permanen atau recovery darurat yang tidak aman. | Atomic count/check; role lifecycle audit; recovery drill dan concurrent tests. |
| Privilege melalui request/session client | **Tidak ada bukti role body dapat mengubah role pada route yang diperiksa.** | Route lain atau operator path yang belum dicakup masih mungkin berbeda. | Strict request schemas; selalu baca role dari DB/server auth; negative tests langsung pada endpoint. |

## 16. Test Plan

Test berikut **belum dijalankan**. Existing unit tests yang dibaca hanya menguji helper/token/seed tertentu; acceptance integration perlu dibuat setelah desain dan implementasi disetujui.

| Area test | Skenario konkret | Bukti test yang tersedia |
|---|---|---|
| Login canonical | Login tiap role yang dipersist; role invalid/tidak dikenal ditolak; `PENGUNJUNG` anonim tidak mendapat session privat. | Belum ada test matrix tujuh canonical role. |
| Admin/Super Admin separation | Admin dapat menjalankan aksi Admin, ditolak pada platform-only; Super Admin dapat menjalankan Admin actions yang disetujui plus aksi platform; dashboard/navigation terpisah tanpa bergantung pada UI. | `tests/roles.test.js` dan `tests/super-admin.test.js` menguji helper lama saja. |
| Admin creation/promotion | Admin tidak dapat create/promote Admin/Super Admin; Super Admin bisa membuat Admin; hanya Super Admin aktif bisa promote target registered. Body/query role spoof ditolak. | Belum ada endpoint lifecycle tersebut. |
| One-Time Bootstrap | Bootstrap berhasil hanya ketika belum ada Super Admin; replay, invalid/expired secret, concurrent call, dan call setelah initialized ditolak; secret tak tercatat di log. | Belum ada. |
| Re-auth/confirmation/self change | Promosi butuh re-auth + konfirmasi; target belum terdaftar ditolak; self-demotion/self-promotion melalui profile ditolak. | Belum ada. |
| Last Super Admin | Demote/disable/delete Super Admin terakhir ditolak; dua aksi paralel tidak dapat menghilangkan semua Super Admin. | Belum ada. |
| Legacy alias | Test setiap alias matrix, semua mapping eksplisit; unknown role default deny; TEAM/TIM_REKAP tidak mendapat staff access; `JUDGE` selalu masuk karantina sampai rekonsiliasi. | Existing `tests/roles.test.js` secara eksplisit mengharapkan TEAM/TIM_REKAP sebagai staff—test itu perlu diganti saat implementasi, bukan dijalankan sebagai acceptance canonical. |
| Panitia event scope | Satu akun dengan 2 event hanya dapat membuka event yang assigned; cross-event IDOR ditolak untuk tiap endpoint; divisi tanpa permission tidak memberikan hak. | Belum ditemukan integration suite untuk role/assignment matrix. |
| Permission granular | `score-edit` tanpa `participant-config` tidak dapat mengubah participant config; permission revoke menolak request berikutnya; role `EVENT_STAFF` tanpa assignment ditolak; assignment tetap tidak memberi global access. | Current source permission allowlist belum berisi `participant-config`; test harus mengikuti desain final setelah disepakati. |
| Panitia assignment preservation | Migration mempertahankan seluruh assignment, multi-event, divisi dan permission; role null/orphan/unknown masuk karantina, bukan dihapus. | Belum ada migration test untuk konversi role ini. |
| Juri assignment | `JURI` hanya bisa read/write event+category assignment; role tanpa assignment dan kategori di luar assignment ditolak; event lain ditolak. | Ada checks dalam route source; belum ada test integration khusus yang ditemukan. |
| Final score/correction | Juri tidak bisa mengubah nilai final; Admin/Super Admin hanya koreksi khusus dengan nilai lama/baru, reason, actor, waktu, objek dan audit event. | Source memiliki scoring lock/audit pada jalur tertentu; tidak ada coverage test role migration/semua route. |
| Ownership & peserta | Organizer cross-owner event ditolak; peserta hanya dapat read/update registrations dirinya; akses participant lain ditolak; public visitor tidak mendapat privat. | Belum ditemukan end-to-end coverage yang membuktikan semua endpoint. |
| Session role refresh | Cookie Express dan NextAuth yang sudah aktif diuji sebelum/sesudah demotion/promotion, status disable, authVersion increment; request berikutnya menggunakan role DB terkini di semua route. | `tests/shared-session-token.test.mjs` menguji kompatibilitas dan signature token saja. |
| Role audit | Bootstrap/promote/revoke/demote gagal/sukses dicatat lengkap; transaction failure tidak menyisakan role change tanpa audit. | Model scoring audit ada; role lifecycle audit tidak ditemukan. |
| Migration/rollback | Uji schema dari setiap baseline migration yang didukung; `JUDGE` masih ada, duplicate role/identity, assignment, orphan rows; injected failure lalu restore/forward recovery. | Belum ada test harness untuk migration audit ini; jangan memakai database produksi. |
| Quarantine | Akun ambigu tidak berubah role/ID/relasi dan tidak dapat memperoleh akses tambahan; rekonsiliasi menyimpan approver dan bukti. | Belum ada. |

Test source yang sudah ada dan dibaca: [roles.test.js](../../tests/roles.test.js), [super-admin.test.js](../../tests/super-admin.test.js), [shared-session-token.test.mjs](../../tests/shared-session-token.test.mjs), dan [seed.test.mjs](../../tests/seed.test.mjs). Tidak ada hasil kelulusan test yang diklaim.

## 17. Unverified Conditions

Hal-hal yang tidak dapat dipastikan dari repository lokal:

1. Data role aktual, jumlah akun, status akun, duplikasi email/username/phone, dan identitas yang benar-benar dimiliki Super Admin.
2. Nilai runtime `SUPER_ADMIN_EMAIL`, `JWT_SECRET`, dan seluruh secret/config produksi. Nilai credential tidak dicari atau dicantumkan dalam laporan.
3. Migration ledger/status, versi PostgreSQL, kondisi schema produksi, serta apakah migration lama telah sukses di setiap environment.
4. Adanya data `JUDGE`/`JURI` tersisa, assignment historis, data backup, migration drift, atau nilai role yang ditulis tooling eksternal.
5. Deployment frontend yang aktif dan apakah Vite build masih disajikan; source package hanya menunjukkan kedua build target tersedia.
6. Semua API route/middleware/cache dalam deployment telah dipetakan ke implementasi yang diperiksa; tidak ada runtime integration exercise.
7. Proses operator/DBA di luar repository untuk membuat akun, mempromosikan role, memulihkan akun, atau mengubah identitas.
8. Kebijakan final apakah `PENGUNJUNG` adalah akun role tersimpan atau principal anonim.
9. Batas cakupan Super Admin atas Admin actions, mekanisme autentikasi ulang/MFA, dan format/retensi audit trail role.

## 18. Recommended Implementation Sequence

Urutan rekomendasi, tanpa menjalankan perubahan:

1. Setujui definisi canonical, terutama `PENGUNJUNG`, kemampuan Admin vs Super Admin, dan disposition `TEAM`/`TIM_REKAP`.
2. Tetapkan roster calon Super Admin melalui proses pemilik sistem; verifikasi manual setiap identitas `ADMIN`, tanpa mengambil keputusan dari marker saja.
3. Lakukan inventarisasi read-only per environment atas role dan assignment; dokumentasikan migration ledger, backup, akun/relasi ambigu.
4. Desain role lifecycle, One-Time Bootstrap, role-change audit append-only, last-Super-Admin guard, dan recovery procedure.
5. Implementasi expand-first schema/service dengan canonical resolver di Express; default deny untuk legacy yang tidak disetujui.
6. Bangun dry-run mapping + karantina; tinjau/approve setiap akun ambigu sebelum mutasi.
7. Migrasikan akun yang sudah jelas dalam batch terbatas sambil mempertahankan ID dan seluruh assignment/ownership/registrasi/scoring relations.
8. Konsolidasikan seluruh authorization logic Next Route Handler ke Express dan batasi Next sebagai UI/BFF; audit semua route legacy/Vite agar tidak menjadi path produksi alternatif.
9. Uji lifecycle, endpoint matrix, cross-event access, session aktif, audit trail, migration failure dan restore di staging.
10. Setelah telemetry membuktikan alias tidak lagi dipakai dan seluruh lingkungan konsisten, hapus alias lama dalam migration contract terpisah dan dokumentasikan cara recovery.

## 19. Approval Checklist

- [ ] Sahkan tujuh canonical roles dan apakah `PENGUNJUNG` disimpan sebagai role akun atau anonim.
- [ ] Sahkan batas akses Admin vs Super Admin serta daftar tindakan platform-only.
- [ ] Sahkan proses bootstrap pertama, re-authentication/confirmation, promosi berikutnya, audit trail dan recovery.
- [ ] Tetapkan akun-by-account mapping untuk semua `ADMIN`; jangan auto-promote.
- [ ] Rekonsiliasi `TEAM`, `TIM_REKAP`, dan historical `JUDGE`; semua kasus belum jelas masuk karantina.
- [ ] Sahkan aturan preservasi Organizer ownership, Panitia multi-event permissions, Juri kategori, Peserta registrations, dan score attribution.
- [ ] Sahkan event-scoped permission vocabulary, termasuk apakah dan bagaimana `participant-config` ditambahkan.
- [ ] Verifikasi backup/restore, migration ledger dan PostgreSQL compatibility per environment sebelum merancang migration final.
- [ ] Setujui Express sebagai sumber otorisasi tunggal dan rencana menghilangkan business logic langsung dari Next Route Handlers.
- [ ] Jangan jalankan migration atau ubah kode/data sampai audit ini ditinjau dan implementasi disetujui.
