# Audit Canonical Role & Legacy Role Mapping — Rekap Baris

> **Jenis:** audit statis read-only atas identitas role dan pemetaannya.  
> **Branch saat audit:** `audit/master-repository`.  
> **Batas:** tidak ada source, schema, data akun, middleware, autentikasi, frontend, atau dokumen audit lama yang diubah. Tidak ada migration, test, build, database query, deployment, atau runtime request yang dijalankan. Dokumen ini bukan klaim kondisi production.

## 1. Executive summary

### Kesimpulan

**Tujuh role canonical dapat dimodelkan secara konseptual, tetapi belum direpresentasikan secara konsisten di implementasi.** Enum Prisma berisi 9 nilai saat ini. Riwayat migration juga mencakup dua nilai role lama (`JUDGE` dan `JURI`) yang tidak lagi berada di enum saat ini. Dengan definisi hitung *nilai role yang pernah muncul di schema/migration*, ditemukan **11 role identifier**: 9 saat ini dan 2 historis. Ini tidak termasuk dua penanda identitas Super Admin (username khusus dan email konfigurasi), karena keduanya bukan role enum.

Temuan prioritas:

1. `requireStaff` mengizinkan `ADMIN`, `TEAM`, dan `TIM_REKAP` secara global. Karena banyak endpoint user, assignment Juri, transaksi, dan beberapa operasi penghapusan memakai middleware ini, `TEAM`/`TIM_REKAP` memiliki kewenangan yang lebih luas dari role operasional event-scoped dalam model tujuh role. Ini **konflik terkonfirmasi terhadap kebijakan canonical**, bukan bukti bahwa role-role tersebut dapat mengambil alih akun Admin.
2. `ADMIN` adalah role database untuk Admin **dan** akun yang diidentifikasi sebagai Super Admin. Super Admin dicocokkan berdasarkan username hardcoded `monkey_d_luffy` atau email yang cocok persis dengan `SUPER_ADMIN_EMAIL`. Tidak ada `SUPER_ADMIN` sebagai enum atau `requireSuperAdmin` middleware yang ditemukan. Akun seed bernama “Super Admin Rekap Baris” tetap disimpan sebagai `ADMIN`.
3. `EVENT_STAFF` adalah representasi role teknis terdekat untuk Panitia, tetapi akses aktual bergantung pada `EventStaffAccess` dan permission per event. Itu tidak setara dengan alias global `TEAM`/`TIM_REKAP`.
4. `ORGANIZER`/`PENYELENGGARA` dan `PARTICIPANT`/`PESERTA` diperlakukan sebagai pasangan alias di helper/UI tertentu, tetapi tidak seluruh pengecekan konsisten. `DEWAN_JURI` adalah role aktif; `JURI` historis dipetakan eksplisit ke `DEWAN_JURI` oleh migration. `JUDGE` adalah nilai enum sangat lama yang dihapus dengan warning, tanpa transform eksplisit di migration yang diperiksa.
5. Tidak ada bukti role dapat dinaikkan dengan hanya mengirim role arbitrary di body/query atau mengedit cookie. Express mengambil user dari database berdasarkan JWT `sub`; NextAuth memuat ulang role dari database pada callback JWT. Namun route pendaftaran memang menerima role terbatas, dan Next/Vite memiliki interpretasi alias yang tidak identik.
6. Sistem belum membuktikan seluruh kriteria tujuh-role, lifecycle Admin, serta migrasi akun/assignment dapat dilakukan tanpa kehilangan akses. Isi database produksi, konfigurasi runtime, serta jumlah akun per role belum diperiksa.

**Rekomendasi utama:** lakukan rekonsiliasi akun dan assignment sebelum migrasi. Pisahkan akun Admin vs Super Admin berdasarkan daftar identitas yang disetujui pemilik sistem; jangan mempromosikan semua `ADMIN`, `TEAM`, atau `TIM_REKAP`. Pemetaan `TEAM`/`TIM_REKAP` dan `JUDGE` memerlukan keputusan/rekonsiliasi manual. Pertahankan assignment event Panitia dan Juri serta uji akses sebelum dan sesudah pemetaan.

### Status bukti

- **Temuan terkonfirmasi:** isi source/migration menyatakan helper, enum, role check, atau perilaku yang disebut.
- **Risiko potensial:** jalur kondisi tertentu dapat menimbulkan salah klasifikasi/privilege; exploit live atau konfigurasi pemicunya belum dibuktikan.
- **Belum dapat diverifikasi:** perlu data, konfigurasi runtime, deployment, atau tes integrasi.

## 2. Definisi tujuh canonical role

### KEBIJAKAN FINAL

Canonical identifier yang dipakai sebagai target desain adalah tepat tujuh nilai berikut. Nama canonical tidak berarti enum atau implementasi aktual sudah menggunakan nilai itu.

| Canonical identifier | Arti dan batas |
|---|---|
| `SUPER_ADMIN` | Pengawasan/intervensi administratif tingkat sistem; satu-satunya role untuk membuat akun Admin dan menjalankan penghapusan data kritis melalui prosedur khusus. |
| `ADMIN` | Operasional administrasi sesuai permission; tidak membuat Admin dan tidak memiliki kewenangan penghapusan data. |
| `ORGANIZER` | Mengelola event miliknya sendiri dan permission Panitia event tersebut; bukan scoring authority atau pemilik akses transaksi individual. |
| `PANITIA` | Role operasional dengan assignment event serta permission granular; divisi tidak memberi hak implisit. |
| `JURI` | Mengakses event/kategori yang ditugaskan; nilai final miliknya terkunci dan hanya dapat dikoreksi melalui mekanisme Admin/Super Admin yang diaudit. |
| `PESERTA` | Mengakses data miliknya sendiri sesuai status registrasi/workflow. |
| `PENGUNJUNG` | Tidak mempunyai akses privat; hanya membaca data yang dipublikasikan. Dapat berupa konteks anonim, bukan akun database. |

### IMPLEMENTASI AKTUAL

Prisma tidak menyimpan ketujuh canonical identifier tersebut secara konsisten: `ADMIN` dan `ORGANIZER` ada, `PESERTA` ada, sedangkan `SUPER_ADMIN`, `PANITIA`, `JURI`, dan `PENGUNJUNG` tidak menjadi nilai enum saat ini. Implementasi memakai `DEWAN_JURI`, `EVENT_STAFF`, `PARTICIPANT`, alias Organizer/Peserta, serta marker Super Admin eksternal dari role enum.

## 3. Inventarisasi role aktual

### 3.1 Database dan Prisma

Enum `UserRole` saat ini memiliki **9 nilai**:

`ADMIN`, `TEAM`, `EVENT_STAFF`, `ORGANIZER`, `PARTICIPANT`, `PESERTA`, `PENYELENGGARA`, `DEWAN_JURI`, `TIM_REKAP`.

Field `User.role` default ke `PARTICIPANT`; role disimpan pada record `User`. Model `EventStaffAccess` menyimpan assignment event, `division`, dan array permission; model `JudgeAssignment` menyimpan event, akun Juri, dan `assignedCategories`. Dengan demikian identitas role dan assignment resource adalah dua lapisan terpisah.

Bukti: [enum UserRole dan default User.role](../../prisma/schema.prisma#L11), [model User](../../prisma/schema.prisma#L82), [EventStaffAccess](../../prisma/schema.prisma#L267), [JudgeAssignment](../../prisma/schema.prisma#L348).

### 3.2 Riwayat schema dan migration

| Identifier historis | Bukti migration | Makna audit |
|---|---|---|
| `JUDGE` | Enum awal di migration `20261022211813`; migration berikutnya memperingatkan nilai ini akan dihapus dan melakukan cast ke enum baru tanpa cabang `JUDGE` | Tidak ada pemetaan eksplisit pada migration penggantian enum yang diperiksa. Jika masih ada row dengan nilai ini, migration menyatakan dapat gagal. Keberadaan row produksi tidak diperiksa. |
| `JURI` | Migration integrasi menambahkan `JURI`; migration `20261112100000` mengonversi `JURI` menjadi `DEWAN_JURI` | Pemetaan historis eksplisit tersedia di source migration. Tidak membuktikan migration sudah diterapkan atau tidak ada akun/backup lain dengan nilai lama. |

Bukti: [enum awal dengan JUDGE](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L1), [warning/cast enum yang menghapus JUDGE](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L1), [migration yang menambahkan JURI](../../prisma/migrations/20261105090000_integrate_sadur_and_next_auth/migration.sql#L15), [mapping JURI → DEWAN_JURI](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L1).

### 3.3 Konstanta dan helper

- `backend/roles.cjs`: `STAFF_ROLES = { ADMIN, TEAM, TIM_REKAP }`; `ORGANIZER_ROLES = { ORGANIZER, PENYELENGGARA }`.
- `backend/server.cjs`: mendefinisikan ulang `STAFF_ROLES` untuk pemeriksaan status akun dan memiliki helper `requireStaff`, `requireAdmin`, `requireStaffOrOwnedEvent`, `requireAdminOrOwnedEvent`, `requireEventOwnerOrAdmin`.
- `backend/super-admin.cjs`: marker username `monkey_d_luffy` dan email `SUPER_ADMIN_EMAIL`.
- Tidak ditemukan middleware bernama `requireSuperAdmin`; pemeriksaan khusus Super Admin dilakukan inline melalui `isSuperAdminUser`.

Bukti: [backend/roles.cjs](../../backend/roles.cjs#L1), [middleware Express](../../backend/server.cjs#L315), [marker Super Admin](../../backend/super-admin.cjs#L1).

### 3.4 Alias dan indikator non-enum

- Label dalam UI bukan selalu role: teks “Panitia”/“Pengunjung” dapat dipakai sebagai label/konten tanpa menjadi role otorisasi.
- `EVENT_STAFF` adalah role database untuk akun staf event yang ditautkan ke `EventStaffAccess`.
- `TEAM` dan `TIM_REKAP` adalah role global yang masuk staff allowlist; keduanya bukan `EVENT_STAFF`.
- Super Admin adalah status identitas tambahan pada akun yang tetap ber-role `ADMIN`.
- Akses Pengunjung tampak sebagai akses anonim/publik, bukan akun atau `PENGUNJUNG`.

## 4. Inventarisasi seluruh alias dan matriks pemetaan

### Cara menghitung

Jumlah alias/identifier di bawah adalah **11 nilai role berbeda yang ditemukan di enum sekarang atau migration historis**: 9 enum Prisma saat ini + `JUDGE` dan `JURI` historis. Identifier `SUPER_ADMIN_USERNAME` dan `SUPER_ADMIN_EMAIL` adalah dua sinyal identitas tambahan, bukan role enum sehingga tidak dihitung dalam 11. `SUPER_ADMIN`, `PANITIA`, dan `PENGUNJUNG` adalah target canonical, bukan nilai role aktual yang ditemukan dalam executable source.

Status di tabel berarti:

- `SAFE` — pemetaan semantik didukung bukti kode/migration, tetapi assignment dan batas akses tetap wajib dipertahankan.
- `CONFLICT` — implementasi memberi akses yang bertentangan dengan desain canonical.
- `AMBIGUOUS` — token/record tidak cukup untuk menentukan satu canonical role aman tanpa verifikasi manusia.
- `UNUSED` — tidak ada pemakaian sebagai role aktif pada source saat ini; bisa tetap muncul dalam DB/runtime yang tidak diperiksa.
- `UNVERIFIED` — butuh bukti di luar repository.

| Role/alias aktual | Lokasi sumber | Penggunaan aktual | Target canonical | Kewenangan yang diberikan | Risiko | Status |
|---|---|---|---|---|---|---|
| `ADMIN` | [schema](../../prisma/schema.prisma#L11), [backend/roles.cjs](../../backend/roles.cjs#L1) | Staff allowlist; beberapa route membatasi literal role ini; juga role database akun seed Super Admin | `ADMIN`, kecuali account yang terverifikasi sebagai `SUPER_ADMIN` | Global staff untuk semua `requireStaff`; direct Admin pada `requireAdmin` | Satu token tidak membedakan Admin/Super Admin; semua akun Admin dan Super Admin sama-sama lolos pemeriksaan literal `ADMIN` | `AMBIGUOUS` untuk pemisahan akun; token itu sendiri sesuai `ADMIN` |
| `TEAM` | [schema](../../prisma/schema.prisma#L11), [roles.cjs](../../backend/roles.cjs#L1), [seed](../../prisma/seed.js#L11) | Alias kompatibilitas Tim Rekap; staff allowlist global; dikelompokkan UI dengan `TIM_REKAP` | Belum diputuskan: kemungkinan subset `ADMIN` atau Panitia terbatas, tetapi tidak otomatis | Seluruh route `requireStaff`, kecuali handler menambah pembatasan | Global user/admin/finance/scoring/delete endpoint; tidak terikat event secara default | `CONFLICT` |
| `TIM_REKAP` | [schema](../../prisma/schema.prisma#L11), [roles.cjs](../../backend/roles.cjs#L1), [seed](../../prisma/seed.js#L33) | Role seed Tim Rekap; staff allowlist global; category admin UI | Belum diputuskan: subset `ADMIN` atau Panitia terbatas, bukan `SUPER_ADMIN` | Sama seperti `TEAM` pada `requireStaff` | Potensi privilege lebih luas dari tugas operasional; tidak boleh dipromosikan menjadi canonical Admin tanpa persetujuan | `CONFLICT` |
| `EVENT_STAFF` | [schema](../../prisma/schema.prisma#L11), [assignment API](../../backend/server.cjs#L808), [scope helper](../../backend/server.cjs#L339) | Dibuat sebagai role staf; setiap izin operasional berasal dari akses event/permission | `PANITIA` | Akses event-scoped, bervariasi sesuai `EventStaffAccess.permissions`; tidak termasuk staff global allowlist | Jika dipetakan hanya dari enum role tanpa mempertahankan per-event permission, dapat memberi akses berlebih atau mengunci akses sah | `SAFE` hanya dengan preservasi assignment dan permission |
| `ORGANIZER` | [schema](../../prisma/schema.prisma#L11), [roles.cjs](../../backend/roles.cjs#L8) | Owner role; pembuatan event/registrasi Organizer | `ORGANIZER` | Owner event sesuai handler; pada beberapa route ownership masih memberi aksi lebih luas dari target | Akses tidak boleh mengikuti alias tanpa owner check | `SAFE` sebagai canonical label; enforce ownership |
| `PENYELENGGARA` | [schema](../../prisma/schema.prisma#L11), [roles.cjs](../../backend/roles.cjs#L2), [tests](../../tests/roles.test.js#L5) | Dianggap alias `ORGANIZER` oleh helper/UI terpilih | `ORGANIZER` | Hak owner sama pada jalur yang memakai `isOrganizerRole` | Sebagian handler membandingkan literal `ORGANIZER`; alias dapat tidak konsisten antar endpoint | `SAFE` semantik, dengan inventaris dan test seluruh literal role checks |
| `PARTICIPANT` | [schema](../../prisma/schema.prisma#L11), [default](../../prisma/schema.prisma#L116) | Default DB dan role registrasi utama; dipakai banyak API Express/Next | `PESERTA` | Akses peserta pada endpoint yang memeriksa literal; data harus user-scoped | Scope alias harus seragam, jangan anggap semua handler memakai helper | `SAFE` |
| `PESERTA` | [schema](../../prisma/schema.prisma#L11), [Next layout](../../app/peserta/layout.jsx#L8), [seed mapping](../../prisma/seed.js#L14) | Alias peserta diterima Next layout, seed kompatibilitas, helper deletion/UI; beberapa Express API hanya menerima `PARTICIPANT` | `PESERTA` | Bergantung pada endpoint: diterima beberapa UI, tidak diterima pada sejumlah Express route yang membandingkan literal `PARTICIPANT` | Akun dapat lolos layout tetapi ditolak API atau menerima alur berbeda | `CONFLICT` pada konsistensi, aman dipetakan secara semantik |
| `DEWAN_JURI` | [schema](../../prisma/schema.prisma#L11), [Juri auth](../../backend/server.cjs#L1229), [assignment](../../backend/server.cjs#L4842) | Role Juri aktif; dipakai API scoring/assignment; Juri harus verified/approved/active untuk assignment | `JURI` | Juri hanya jika penugasan event/kategori lolos check pada endpoint terkait | Pemetaan ke Juri harus mempertahankan assignment dan status approval | `SAFE` dengan preservasi assignment |
| `JURI` (historis) | [migration add](../../prisma/migrations/20261105090000_integrate_sadur_and_next_auth/migration.sql#L15), [conversion](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L17) | Nilai sementara yang secara eksplisit diubah ke `DEWAN_JURI` | `JURI` | Setara `DEWAN_JURI` setelah conversion yang dimaksud | Belum diketahui apakah migration diterapkan pada semua DB/snapshot | `SAFE` sebagai transform migration; cek data sebelum rollout |
| `JUDGE` (historis) | [migration awal](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L2), [warning removal](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L1) | Nilai awal lama; migration berikutnya tidak menunjukkan pemetaan untuk nilai ini sebelum cast | Kandidat `JURI` hanya setelah verifikasi akun | Kewenangan aktual akun historis tidak dapat disimpulkan dari label lama | Migration dapat gagal jika masih ada row `JUDGE`; tidak aman auto-map bila akun/assignment tak teridentifikasi | `AMBIGUOUS` |
| `SUPER_ADMIN` | Tidak ditemukan pada enum/source aktif; canonical di policy ini | Tidak ada role DB; identitas diperoleh dari marker username/email | `SUPER_ADMIN` | Jika marker cocok: `canDeleteUsers`/guard khusus delete akun; sebagian route staff tetap hanya melihat `ADMIN` | False positive/negative jika marker salah/berubah; keintegrasian role tidak konsisten | `UNUSED` sebagai enum; identitas aktual dibahas bagian 8 |
| `PANITIA` | Tidak ditemukan sebagai nilai role enum/source executable; ada sebagai istilah UI/policy | Bukan identifier otorisasi aktual | `PANITIA` | Belum ada hak berdasarkan token ini | Menerjemahkan alias tanpa permission event berisiko memberi global staff akses | `UNUSED` |
| `PENGUNJUNG` / `VISITOR` | Tidak ditemukan sebagai role enum/source executable | Akses publik/anonim; tidak ada role akun yang ditemukan | `PENGUNJUNG` | Endpoint publik sesuai routing/handler, bukan permission role | Jangan menambah role database untuk meniru akses publik tanpa kebutuhan | `UNUSED` |

### Pemetaan yang dapat dilakukan dengan aman vs manual

- **Aman secara semantik, tetap perlu uji endpoint:** `ORGANIZER` + `PENYELENGGARA` → `ORGANIZER`; `PARTICIPANT` + `PESERTA` → `PESERTA`; `DEWAN_JURI` dan nilai historis `JURI` → `JURI`; `EVENT_STAFF` → `PANITIA` dengan permission event dipertahankan.
- **Wajib rekonsiliasi manual:** semua akun `ADMIN` untuk memisahkan Admin biasa dari Super Admin; `TEAM` dan `TIM_REKAP`; setiap data `JUDGE`; akun dengan email/username marker Super Admin; dan akun yang punya beberapa login/provider identity.
- **Tidak dipetakan otomatis:** identifier tak dikenal, nilai role yang hanya ditemukan di database/runtime, atau account dengan assignment yang tidak konsisten.

## 5. Role flow: database sampai keputusan endpoint

### 5.1 Express session

1. Saat login, Express memverifikasi kredensial lalu membuat cookie `rb_session` berisi JWT `sub` dan `ver` (`authVersion`), tanpa claim role.
2. `requireAuth` memverifikasi JWT, memuat User berdasarkan `payload.sub`, memeriksa `status === ACTIVE` dan `payload.ver === user.authVersion`, lalu memasang record database sebagai `req.user`.
3. Middleware berikutnya membaca `req.user.role` dari database. Karena itu role yang dikirim dari body/query atau role yang diklaim UI bukan sumber otorisasi middleware tersebut.

Bukti: [signIn dan cookie JWT](../../backend/server.cjs#L304), [requireAuth dan load User](../../backend/server.cjs#L315).

### 5.2 NextAuth/session

1. Credentials authorization mengambil User dari database berdasarkan email atau nomor telepon; role pada object hasil berasal dari User.
2. Callback `jwt` mencari ulang User berdasarkan ID/email, memeriksa status/approval dan `authVersion`, lalu mengganti `token.role` dengan `databaseUser.role`.
3. Callback `session` menyalin `token.role` ke session. Session role adalah representasi untuk rendering/route guard, bukan pengganti pemeriksaan backend.
4. Shared session memakai JWT HMAC HS256 dengan cookie `rb_session`; token yang valid tetap bukan alasan untuk mempercayai role lama tanpa refresh/database authorization.

Bukti: [NextAuth authorize](../../auth.ts#L94), [NextAuth JWT callback](../../auth.ts#L157), [session callback](../../auth.ts#L199), [shared session JWT validation](../../utils/shared-session-token.js#L1).

### 5.3 Request role dan provisioning

- Public Express registration memvalidasi `role` hanya sebagai `PARTICIPANT`, `ORGANIZER`, atau `DEWAN_JURI` dan default ke `PARTICIPANT`.
- Admin account creation endpoint memakai schema allowlist yang sama; endpoint dilindungi `requireStaff`. Payload tidak dapat memilih `ADMIN`, `TEAM`, `TIM_REKAP`, atau `EVENT_STAFF`.
- Google OAuth awal hanya menerima `PARTICIPANT`/`ORGANIZER` sebagai input role. OAuth state ditandatangani; callback membuat akun baru dengan `PARTICIPANT` pada jalur yang diperiksa, sehingga input role bukan cara menetapkan Admin.
- API buat Panitia menetapkan literal `EVENT_STAFF`; Organizer/Admin dapat mengelola assignment melalui route dengan owner/admin check.
- API assignment Juri menetapkan/memeriksa role `DEWAN_JURI`, status aktif dan approval, serta kategori yang ada pada event. Panggilannya memakai `requireStaff`, sehingga `TEAM`/`TIM_REKAP` turut masuk.

Bukti: [schema registration Express](../../backend/server.cjs#L482), [registration handler](../../backend/server.cjs#L496), [login role parameter](../../backend/server.cjs#L559), [Google role input/callback](../../backend/server.cjs#L673), [Panitia provisioning](../../backend/server.cjs#L808), [Judge assignment APIs](../../backend/server.cjs#L4842).

### 5.4 UI

Vite menerima user payload dari API Express dan mengelompokkan beberapa role secara lokal. Next layouts memeriksa role session untuk akses halaman Peserta/Juri. Pemeriksaan layout/UI tidak menjamin endpoint yang dipanggil menerapkan pemetaan yang sama; API server tetap harus authoritative.

## 6. Analisis `requireStaff` dan middleware lain

### IMPLEMENTASI AKTUAL

| Helper | Implementasi yang diperiksa | Implikasi |
|---|---|---|
| `requireStaff` | Mengizinkan setiap user yang lolos `isStaffRole`; set berisi `ADMIN`, `TEAM`, `TIM_REKAP` | Semua route yang hanya memakai middleware ini memberi tiga role akses global sama, bukan scope Panitia event |
| `requireAdmin` | Menerima tepat role literal `ADMIN` | Menerima Admin dan akun Super Admin karena keduanya punya DB role sama |
| `requireSuperAdmin` | Tidak ditemukan | Aksi khusus memakai `isSuperAdminUser` inline, bukan role/middleware terpusat |
| `requireStaffOrOwnedEvent` | Staff global langsung lolos; `EVENT_STAFF` perlu akses event dengan permission; Organizer harus cocok `organizerId` | `TEAM`/`TIM_REKAP` bypass owner scope; Panitia permission default generik `score-edit` kecuali ranking |
| `requireAdminOrOwnedEvent` | Literal `ADMIN` atau Organizer owner | Organizer owner ikut lolos; user yang terdeteksi Super Admin adalah `ADMIN` dan lolos |
| `requireEventOwnerOrAdmin` | Literal `ADMIN` atau Organizer owner | Event staff tidak lolos; Organizer dibatasi owner |
| `hasEventStaffPermission` | Query database berdasarkan `userId`, `eventId`, permission | Permission event tidak disimpulkan hanya dari label division; assignment dibaca dari data saat request |

### BUKTI AKSES `requireStaff`

`requireStaff` dipakai antara lain pada:

- GET/POST user administration, status user, identity document: [backend/server.cjs](../../backend/server.cjs#L5503), [backend/server.cjs](../../backend/server.cjs#L5522), [backend/server.cjs](../../backend/server.cjs#L5609).
- Penugasan Juri: [backend/server.cjs](../../backend/server.cjs#L4842), [backend/server.cjs](../../backend/server.cjs#L4910).
- Hapus scoring format: [backend/server.cjs](../../backend/server.cjs#L4996).
- Detail payment: [backend/server.cjs](../../backend/server.cjs#L6701).
- Hapus katalog: [backend/server.cjs](../../backend/server.cjs#L6762).

Sebagian route mungkin memeriksa kondisi tambahan di handler. Temuan bukan berarti setiap route memberikan dampak identik; tetapi middleware yang sama dengan sendirinya tidak membedakan Admin, Tim Rekap, dan Super Admin.

### KESIMPULAN POLICY

Terhadap tujuh role canonical dan keputusan bahwa hanya Super Admin/Admin yang boleh melakukan fungsi administrasi lintas sistem sesuai permission, `requireStaff` **terlalu luas** karena menyamakan `TEAM`/`TIM_REKAP` dengan Admin pada seluruh route yang mengandalkannya. Ini konflik policy terkonfirmasi dari allowlist dan route declarations. Apakah `TEAM`/`TIM_REKAP` sengaja diberi delegasi lebih luas dalam kebijakan organisasi yang berbeda tidak dapat dipastikan dari repository; diperlukan persetujuan eksplisit, bukan asumsi.

## 7. Pembuatan akun, default role, dan assignment

### IMPLEMENTASI AKTUAL

| Jalur | Bukti aktual | Penilaian role |
|---|---|---|
| Prisma default | `User.role @default(PARTICIPANT)` | Default peserta, bukan salah satu role administratif |
| Express public register | Allowlist tiga role; default `PARTICIPANT`; account policy mengaktifkan peserta/Organizer dan menunda Juri | Tidak menerima role Admin/Panitia/Super Admin |
| Next public register | Zod enum membatasi `PARTICIPANT`, `ORGANIZER`, `DEWAN_JURI`; Juri `PENDING`, peserta/Organizer `ACTIVE` | Tidak menerima role privileged; perilaku status berbeda dari Express dan perlu konsolidasi |
| Express `/api/admin/users` | `requireStaff` + schema yang sama dengan public account roles | `TEAM`/`TIM_REKAP` dapat membuat akun role terbatas; schema ini tidak dapat membuat Admin |
| Event staff | Handler menetapkan role tetap `EVENT_STAFF`, membuat `EventStaffAccess` dengan permission dan event tertentu | Bukan pembuatan Panitia global; assignment event perlu dipertahankan |
| Juri assignment | Endpoint `requireStaff`; hanya user `DEWAN_JURI` terverifikasi/approved/active dan kategori event yang valid | Juri ditugaskan oleh user di allowlist global `requireStaff`, termasuk `TEAM`/`TIM_REKAP` |
| Seed | Akun “Super Admin Rekap Baris” dibuat sebagai role `ADMIN`; seed Tim Rekap `TIM_REKAP`; seed menolak akun yang sudah ada dan tidak mengubah akun | Seed tidak merepresentasikan `SUPER_ADMIN` secara eksplisit |

Bukti: [schema/default role](../../prisma/schema.prisma#L116), [account policy](../../backend/account-policy.cjs#L1), [Express register schema](../../backend/server.cjs#L482), [Next register schema](../../app/api/participant/register/route.ts#L13), [admin account creation](../../backend/server.cjs#L5522), [EventStaffAccess creation](../../backend/server.cjs#L808), [JudgeAssignment endpoints](../../backend/server.cjs#L4842), [seed account roles](../../prisma/seed.js#L11).

### RISIKO DAN BATAS

- Default `PARTICIPANT` mengurangi risiko role escalation apabila role tidak dikirim, namun Prisma default bukan pengganti validasi di tiap create path.
- Public registration menerima `ORGANIZER` dan `DEWAN_JURI` secara eksplisit. Itu bukan akses Super Admin; status/approval dan owner-scoping harus tetap dijaga.
- Admin-user endpoint melindungi role privileged melalui schema allowlist, tetapi middleware mengizinkan `TEAM`/`TIM_REKAP` melakukan operasi akun administratif lain.
- Tidak ada proses role-update endpoint yang ditemukan pada pencarian source; hal ini tidak membuktikan role tidak pernah diubah oleh operasi manual, script eksternal, atau production tooling.

## 8. Analisis identitas Super Admin

### IMPLEMENTASI AKTUAL

`isSuperAdminUser(user, configuredEmail)`:

1. Normalisasi `username` dan konfigurasi email dengan trim/lowercase.
2. Mengembalikan true bila username sama persis dengan `monkey_d_luffy`, **atau** email sama persis dengan email `SUPER_ADMIN_EMAIL` yang dikonfigurasi.
3. Tidak memeriksa `user.role` pada helper tersebut.

Helper dipakai untuk nilai `canDeleteUsers` pada user API dan guard inline di endpoint penghapusan akun. Vite juga menghitung UI delete access dari `canDeleteUsers` atau username literal. Pengamanan backend tetap guard pada endpoint; flag UI bukan authorization.

Bukti: [backend/super-admin.cjs](../../backend/super-admin.cjs#L1), [publicUser canDeleteUsers](../../backend/server.cjs#L288), [account delete guard](../../backend/server.cjs#L5654), [Vite UI check](../../src/App.jsx#L2503), [seed username dan DB role](../../prisma/seed.js#L20), [tests/super-admin.test.js](../../tests/super-admin.test.js#L5).

### TEMUAN TERKONFIRMASI

- Tidak ada enum role `SUPER_ADMIN`; Super Admin dan Admin sama-sama ber-role `ADMIN` menurut seed/default model yang diperiksa.
- Tidak ada `requireSuperAdmin`; hanya aksi yang memanggil helper secara khusus yang memisahkan Super Admin.
- Helper tidak mengikat identitas marker pada `ADMIN`. Kecocokan username/email saja mengklasifikasikan `canDeleteUsers` true.
- Seed menggunakan default username yang sama dengan marker, tetapi username seed dapat dioverride lewat environment seed. Seed role tetap `ADMIN`.
- `requireAdmin`/`requireStaff` tidak memisahkan Super Admin dan Admin; keduanya masuk karena role DB `ADMIN`.

### RISIKO POTENSIAL, BUKAN ESKALASI LIVE YANG TERBUKTI

- Salah konfigurasi `SUPER_ADMIN_EMAIL` ke email akun yang tidak dimaksud dapat membuat akun itu lolos guard Super Admin. Repository tidak membuktikan nilai environment production.
- Akun yang username database-nya sama dengan marker akan mendapat status Super Admin meskipun role-nya bukan `ADMIN`; jalur publik yang diperiksa tidak menerima username, sehingga tidak ada bukti bahwa pendaftar dapat menyetel sendiri marker tersebut. Risiko tetap ada bila username dipopulasi/diubah lewat seed, import, admin tooling lain, atau akses DB.
- Jika akun seed Super Admin kehilangan username marker dan tidak cocok konfigurasi email, ia dapat diperlakukan sebagai Admin biasa. Jika sebuah akun biasa diberi marker/config email secara keliru, hasil sebaliknya dapat terjadi.
- Karena helper tidak memeriksa role, email configuration dapat mengesampingkan pemisahan role kecuali konfigurasi dan account inventory dikontrol.

### CARA MENCEGAH AKUN BIASA MENJADI SUPER ADMIN

Strategi target (belum diimplementasikan): entitlement/role Super Admin yang disimpan dan dikelola hanya melalui jalur platform terkontrol; provisioning awal berupa allowlist identitas terverifikasi dengan audit; jangan gunakan username yang dapat berubah sebagai authorization; email identity harus diverifikasi, unik, dan terikat pada akun yang disetujui; semua endpoint sensitif memeriksa entitlement dari sumber trusted backend; role pada request/client tidak pernah memberi entitlement. Perubahan Super Admin perlu re-authentication, audit before/after, dan perlindungan terhadap self-escalation.

## 9. Perbedaan backend, NextAuth, Next.js, dan Vite

| Permukaan | Perilaku role aktual | Risiko/mismatch |
|---|---|---|
| Prisma/database | Sembilan nilai aktif; default `PARTICIPANT`; Super Admin tidak terpisah | Tidak dapat menyimpan tujuh canonical role secara langsung |
| Express auth | Cookie membawa `sub`/`authVersion`; `requireAuth` memuat User database; middleware pakai role database | Baik untuk mengabaikan role client, tetapi policy allowlist terlalu luas pada `requireStaff` |
| NextAuth | Role dari database masuk ke JWT/session; callback JWT memuat ulang User dan menulis role DB terbaru ke token | Session/UI dapat menjadi snapshot; jalur Next handler harus tetap cek backend/resource |
| Next.js Peserta | Layout menerima `PARTICIPANT` dan `PESERTA`; beberapa API adalah direct Prisma | Alias diterima UI/layout tidak otomatis berarti API Express juga menerima alias |
| Next.js Juri | Layout dan route Juri membandingkan literal `DEWAN_JURI` | Tidak mengakomodasi `JURI` atau `JUDGE` bila nilai lama masih ada |
| Next.js register | Menawarkan Peserta, Organizer, Juri saja; endpoint menerima role yang sama | Tidak menawarkan Panitia/Admin/Super Admin; status approval berpotensi berbeda dari Express |
| Vite `src/App.jsx` | Staff set `ADMIN`, `TEAM`, `TIM_REKAP`; Organizer helper juga menerima `PENYELENGGARA`; dashboard peserta sering membandingkan literal `PARTICIPANT`; Panitia melalui `EVENT_STAFF` | Frontend tidak memiliki pemetaan canonical tunggal; akun `PESERTA` dapat lolos sebagian layout Next tetapi tidak semua cabang Vite/API |
| Vite user management | Mengelompokkan alias Tim Rekap/Peserta/Organizer; delete UI mendeteksi username Super Admin | UI grouping bukan policy; data alias yang tak dikenal bisa tampil berbeda dari API |
| Seed | Memetakan kompatibilitas alias untuk seed; akun seed Super Admin tetap `ADMIN`; tim rekam `TIM_REKAP` | Tidak mengatasi konflik role Super Admin atau akun production yang sudah ada |
| Migration history | `JURI` pernah ditambahkan lalu explicit conversion ke `DEWAN_JURI`; `JUDGE` dikeluarkan tanpa branch conversion yang terlihat | Urutan/keadaan DB produksi harus diperiksa sebelum migrasi canonical baru |
| `routes/scoring.js` | Mengandung pemeriksaan `DEWAN_JURI` | Dokumen audit endpoint menyebut file `routes/`/`controllers/` tidak ditemukan dalam import entry aktif yang ditinjau; status live tetap tidak dipastikan tanpa runtime/deployment check |

Bukti: [Vite role helpers](../../src/App.jsx#L65), [Vite participant checks](../../src/App.jsx#L431), [Vite dashboard role](../../src/App.jsx#L862), [Vite Super Admin UI](../../src/App.jsx#L2503), [Next Peserta layout](../../app/peserta/layout.jsx#L8), [Next Juri layout](../../app/juri/layout.jsx#L8), [Next register choices](../../app/register/page.jsx#L6), [dormant/legacy route note](./API_ENDPOINT_MATRIX.md#L1), [routes/scoring.js](../../routes/scoring.js#L76).

### Perubahan role langsung berlaku?

- **Express:** secara statis memuat record User dari database di setiap `requireAuth`; role JWT tidak digunakan. Perubahan role yang benar-benar terjadi di database akan memengaruhi request Express berikutnya.
- **NextAuth:** callback JWT memuat ulang role dari database saat callback berjalan, lalu memperbarui `token.role`; perubahan role juga semestinya tercermin pada callback/session berikutnya. UI client yang belum refresh dapat tetap menampilkan snapshot lama sampai data session diperbarui.
- **Batas:** tidak ditemukan endpoint perubahan role yang dapat diuji. Tidak dilakukan request runtime, cache/session test, atau verifikasi authVersion role-change; perilaku di deployment belum dibuktikan. `authVersion` terlihat dinaikkan pada reset password, bukan ditemukan pada perubahan role.

## 10. Audit risiko privilege escalation

| ID | Kelas | Risiko dan kesimpulan | Bukti |
|---|---|---|---|
| R-01 | **Terkonfirmasi: policy conflict** | `TEAM`/`TIM_REKAP` melewati `requireStaff` global setara `ADMIN`. Route contoh memberi akses user administration, Juri assignment, payment detail, dan DELETE katalog/format, kecuali ada guard tambahan pada handler. Belum terbukti penyalahgunaan aktual. | [roles.cjs](../../backend/roles.cjs#L1), [requireStaff](../../backend/server.cjs#L329), [user routes](../../backend/server.cjs#L5522), [assignment](../../backend/server.cjs#L4842), [payments](../../backend/server.cjs#L6701), [catalog DELETE](../../backend/server.cjs#L6762) |
| R-02 | **Terkonfirmasi: role ambiguity** | `ADMIN` tidak membedakan Admin biasa dari Super Admin; role tersebut juga dipakai akun seed bernama Super Admin. Banyak route staff tidak memisahkan dua identitas. | [schema](../../prisma/schema.prisma#L11), [seed](../../prisma/seed.js#L20), [roles helper](../../backend/roles.cjs#L1) |
| R-03 | **Potensial: marker Super Admin** | Hardcoded username atau `SUPER_ADMIN_EMAIL` mengangkat identitas terpilih tanpa memeriksa role. Salah konfigurasi atau salah assignment data dapat memberi/menghilangkan kewenangan khusus. Tidak ada bukti pendaftar dapat mengubah username; konfigurasi runtime tidak diperiksa. | [super-admin.cjs](../../backend/super-admin.cjs#L1), [backend/server.cjs](../../backend/server.cjs#L5654), [src/App.jsx](../../src/App.jsx#L2503) |
| R-04 | **Tidak terkonfirmasi pada alur diperiksa** | Role arbitrary dari body/query tidak digunakan oleh middleware sebagai role actor. Public/admin create schema membatasi pilihan; admin route tak menerima role Admin/Super Admin. Ini tidak meniadakan risiko route lain atau konfigurasi di luar source. | [register schema](../../backend/server.cjs#L482), [admin create](../../backend/server.cjs#L5522), [Next register schema](../../app/api/participant/register/route.ts#L13) |
| R-05 | **Kontrol positif statis** | Cookie Express hanya mengidentifikasi subject/version; server load role dari database, bukan claim role cookie. NextAuth juga memuat ulang user dan role di callback JWT. Tidak ada bukti modifikasi cookie berhasil. | [server signIn/requireAuth](../../backend/server.cjs#L304), [NextAuth JWT callback](../../auth.ts#L157) |
| R-06 | **Terkonfirmasi: interpretasi role tidak seragam** | Vite/Next/API tidak selalu menerima alias yang sama. Contoh `PESERTA` diterima oleh Next layout, sementara sejumlah Express handler membandingkan `PARTICIPANT`; organizer alias juga dipakai helper di sebagian jalur dan literal pada jalur lain. Dampak yang jelas adalah deny/UX inconsistency; escalation bergantung endpoint dan belum dibuktikan. | [peserta layout](../../app/peserta/layout.jsx#L8), [Express literal checks](../../backend/server.cjs#L1685), [Vite checks](../../src/App.jsx#L431) |
| R-07 | **Terkonfirmasi: ownership terpisah dari staff role** | `requireStaffOrOwnedEvent` langsung membolehkan staff global sebelum owner check. Untuk Organizer, helper melakukan owner check; untuk Panitia, mencari assignment event dan permission. Karena `TEAM`/`TIM_REKAP` ada di staff set, endpoint tersebut tidak membatasi mereka berdasarkan ownership event. | [helper](../../backend/server.cjs#L339), [staff roles](../../backend/roles.cjs#L1) |
| R-08 | **Terkonfirmasi: provisioning Juri terlalu luas secara policy** | Assignment Juri memakai `requireStaff`, sehingga Tim Rekap dapat menetapkan Juri meskipun target membatasi ke Admin/Super Admin. Record Juri sendiri tetap divalidasi sebagai role/approval aktif. | [assignment endpoint](../../backend/server.cjs#L4842) |
| R-09 | **Potensial: role berubah, session/UI snapshot** | Backend authorization membaca DB, tetapi client session/navigation dapat menampilkan role lama sampai refresh. Tidak ditemukan endpoint role-change; behavior runtime/cache tidak diuji. | [Express requireAuth](../../backend/server.cjs#L315), [Next JWT/session callbacks](../../auth.ts#L177) |
| R-10 | **Belum dapat diverifikasi** | Apakah ada akun role tidak dikenal, `JUDGE`, marker Super Admin ganda, identitas login duplikat, orphan assignment, atau privilege yang sudah diberikan di DB aktif tidak dapat diketahui tanpa inventory read-only DB. | Schema/migration sources; belum ada akses/query production |
| R-11 | **Potensial dan perlu validasi jalur** | `routes/scoring.js` memiliki role check yang paralel. Audit route inventory menyebut route root `routes/` tidak ditemukan sebagai import aktif; apakah deployment lain memasangnya tidak terverifikasi. | [routes/scoring.js](../../routes/scoring.js#L76), [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md#L1) |
| R-12 | **Tidak terkonfirmasi: self-assignment of privileged role** | Tidak ditemukan role-update endpoint atau username input publik yang menetapkan Super Admin. Pendaftaran membatasi role. Tidak dapat menyingkirkan perubahan manual/ops tooling di luar repository. | [register schema](../../backend/server.cjs#L482), [username marker helper](../../backend/super-admin.cjs#L1) |

### Jawaban eksplisit atas pertanyaan escalation

1. **Apakah `TEAM`/`TIM_REKAP` mendapat akses Admin?** Ya: pada seluruh route yang hanya mengandalkan `requireStaff`, mereka lolos seperti `ADMIN`. Ini bukan bukti mereka dapat login sebagai Admin atau membuat role Admin.
2. **Apakah `requireStaff` terlalu luas?** Ya terhadap kebijakan canonical tujuh role; ia mengelompokkan dua alias Tim Rekap yang belum dipetakan dengan Admin.
3. **Bisakah role dimanipulasi dari body/query/cookie/JWT?** Tidak ada jalur seperti itu yang terbukti pada flow auth yang diperiksa. `role` pada pendaftaran dibatasi; Express cookie tidak berisi role dan role DB dimuat ulang. Risiko konfigurasi/manual DB berada di luar alur request tersebut.
4. **Apakah session role bersumber tepercaya?** NextAuth menghasilkan role dari DB pada callback JWT; Express memakai row DB. UI/session bukan authority endpoint.
5. **Bisakah Super Admin salah dikenali?** Ya, berpotensi: marker username/email bukan entitlement role eksplisit dan helper tidak memeriksa role. Akun seed dimaksudkan sebagai Super Admin namun role tetap `ADMIN`.
6. **Apakah frontend/backend sepakat?** Tidak selalu. Alias participant diterima di Next layout, tapi beberapa API memakai literal; Vite mengelompokkan sejumlah alias lokal.
7. **Apakah role lama tetap dapat akses endpoint?** Nilai yang masih diterima helper/literal bisa; kondisi akun DB dan penggunaan production belum diperiksa. Historical `JUDGE`/`JURI` tak boleh dianggap aktif sekarang.
8. **Apakah perubahan role berlaku request berikutnya?** Secara statis Express membaca DB tiap request dan NextAuth memuat ulang role pada callback. Tidak ada role mutation endpoint yang ditemukan; runtime/cache behavior belum diuji.
9. **Apakah ownership terpisah dari role?** Untuk Organizer dan Panitia ya pada helper yang ditinjau; tetapi staff global lolos sebelum ownership guard.
10. **Apakah default registration aman?** Role default peserta dan allowlist tidak menyertakan role admin/panitia; Organizer/Juri self-registration diizinkan melalui alur terbatas, bukan privilege global.

## 11. Strategi migrasi (tidak dijalankan)

Gunakan **expand → inventory/reconcile → dual-read/compare → controlled backfill → verify → contract**, dengan tahap database dan application release yang dapat dihentikan. Jangan mengganti enum atau mengubah role sebelum keputusan dan data scan disetujui.

### Tahap A — Baseline dan rekonsiliasi

1. Snapshot backup dan verifikasi restore sebelum perubahan.
2. Jalankan query **read-only** di DB tujuan untuk hitung user per role, null/unknown values, status/approval, username/email/Google ID collisions, event ownership, `EventStaffAccess`, `JudgeAssignment`, dan nilai legacy terkait.
3. Bangun daftar kasus per akun dengan identity fields yang dimasking/akses terbatas; jangan menaruh PII penuh dalam audit report.
4. Rekonsiliasi manual role `ADMIN` menjadi Admin atau Super Admin. Konfirmasi independen pemilik platform; marker username/email hanya petunjuk untuk review, bukan keputusan otomatis.
5. Tinjau `TEAM` dan `TIM_REKAP` secara terpisah per account/job scope. Pemetaan tujuan belum diputuskan; default deny untuk privilege lintas sistem selama unresolved.
6. Cari `JUDGE` di database sebelum migration; cocokkan setiap account ke event, assignment, score history, approval, dan owner. Jangan infer Juri hanya dari label.

### Tahap B — Assignment dan identity preservation

1. Untuk setiap `EVENT_STAFF`, ekspor daftar pasangan user-event, division, dan permission; validasi event masih ada dan ownernya benar.
2. Map `EVENT_STAFF` ke `PANITIA` sambil mempertahankan seluruh akses event dan permission yang sudah disetujui; permission yang tak dikenal/default kosong tetap deny dan dikarantina untuk review.
3. Pertahankan `JudgeAssignment(eventId, judgeId, assignedCategories)` dan referensi score/audit. Migrasikan `DEWAN_JURI`/historical `JURI` ke `JURI` hanya setelah akun target dan relasi diverifikasi.
4. Untuk akun dengan lebih dari satu provider identity (email, Google ID, phone) atau duplicate account, jangan auto-merge berdasarkan nama/email saja. Verifikasi pemilik akun, transaksi, event ownership, dan audit references; buat case manual bila bukti konflik.
5. Untuk `JUDGE`, identifikasi makna berdasarkan bukti independen. Jika tidak bisa dipastikan, tahan perubahan role dan blok akses privileged sampai reviewer menyetujui klasifikasi. Jangan otomatis mengubah jadi Juri.

### Tahap C — Sesi/token dan kompatibilitas

1. Tentukan compatibility window: aplikasi dapat membaca legacy mapping secara eksplisit tetapi setiap request menggunakan satu canonical principal dan policy; jangan membuat fallback yang memberi hak lama.
2. Karena Express memuat User dari DB setiap request dan NextAuth callback memperbarui JWT role dari DB, role DB yang sudah dimigrasikan akan menjadi dasar authorization pada request/callback berikut. Namun sesi browser perlu refresh/sign-out terencana, dan semua replica/NextAuth/Express harus memakai secret/session contract yang benar.
3. Pertimbangkan menaikkan `authVersion` atau revoke session untuk account yang role-nya berubah atau memiliki risiko marker Super Admin; rencana ini harus diuji sebelum rollout. Jangan menganggap perubahan role otomatis membatalkan semua snapshot UI.
4. Selama dual-read, catat setiap perbedaan mapping role tanpa memberi akses union. Effective privilege harus `deny` jika legacy dan canonical policy berbeda, sampai review selesai.
5. Tinjau callback OAuth, seed, public registration, staff creation, admin account creation, route legacy, dashboard Vite, dan Next UI agar tidak membuat kembali nilai lama.

### Tahap D — Cutover, validasi, dan rollback

1. Jalankan migrasi bertahap dalam transaksi/strategi yang didukung database; simpan snapshot pemetaan `userId, oldRole, newRole, reason, approver, timestamp, migrationBatchId`.
2. Verifikasi count sebelum/sesudah, orphan references, event owners, permission Panitia, assignment Juri/kategori, event access, account login, role gate, dan audit history.
3. Jalankan integration test seluruh positif/negatif dan cross-event untuk semua role sebelum mengalihkan traffic.
4. Pertahankan old-to-canonical mapping table/ledger selama rollback window; jangan drop enum/alias lama sampai semua consumer dan backup/restore dapat membaca data canonical.
5. **Rollback:** hentikan cutover/feature gate, pulihkan snapshot mapping dan konfigurasi aplikasi ke versi kompatibel; restore DB hanya melalui prosedur yang disetujui bila data transform tak dapat dibalik. Jangan menurunkan kembali role berdasarkan mapping otomatis jika perubahan manual telah terjadi.
6. Jika rollback database diperlukan, replay/rekonsiliasi perubahan akun/assignment yang terjadi selama window agar akses tidak hilang. Catat actor/reason dan komunikasikan perubahan akses kepada owner yang terdampak.

### Proteksi terhadap kehilangan/kenaikan privilege

- Unknown role, account identity collision, unresolved `TEAM`/`TIM_REKAP`, `JUDGE`, dan marker Super Admin tidak boleh mendapatkan privilege baru secara default.
- Metrik role setelah migrasi harus dibandingkan per account dan per action, bukan sekadar jumlah enum.
- Untuk tiap account, `new privileges` harus sama atau lebih sempit dari permission yang telah disetujui; perubahan privilege harus punya approval eksplisit.
- Simpan assignment Panitia/Juri sebagai relasi mandiri dan verifikasi coverage dua arah: tidak ada assignment hilang, tidak ada assignment ekstra.
- Semua role change dicatat append-only dan tidak menghapus audit lama.

## 12. Acceptance criteria

| ID | Kriteria yang harus dipenuhi sebelum cutover |
|---|---|
| AR-01 | Database/application contract dapat merepresentasikan tepat tujuh canonical role; alias legacy tidak menjadi role resmi kedelapan atau kesembilan. |
| AR-02 | Semua 11 identifier role current/historis terinventaris; masing-masing memiliki target, aturan mapping, dan treatment unknown/unresolved. |
| AR-03 | Tidak ada akun `ADMIN` yang otomatis dianggap `SUPER_ADMIN`; akun Super Admin hanya dari daftar entitlement/identitas yang ditinjau dan disetujui. |
| AR-04 | `TEAM`/`TIM_REKAP` tidak menerima hak Admin/Super Admin tanpa persetujuan mapping eksplisit; test menunjukkan route sensitif ditolak untuk mapping yang tidak berwenang. |
| AR-05 | `requireStaff` atau penggantinya hanya memberikan akses sesuai canonical role/action; scope ownership dan event assignment diuji secara terpisah. |
| AR-06 | Request body/query/session client tidak dapat menentukan actor role; role otorisasi berasal dari sumber trusted backend/database. |
| AR-07 | Akun `EVENT_STAFF` dipetakan ke `PANITIA` tanpa kehilangan pasangan event, permission aktual, dan jejak perubahan. |
| AR-08 | `DEWAN_JURI`/`JURI` dipetakan ke `JURI` tanpa kehilangan assignment kategori, nilai historis, status, dan audit references. `JUDGE` diproses hanya setelah rekonsiliasi manual. |
| AR-09 | Akun dengan identity/provider collision tidak otomatis digabung; pemilik dan relasi bisnisnya diverifikasi. |
| AR-10 | Perubahan role efektif pada request backend berikutnya; sesi/JWT browser lama tidak mempertahankan hak lama setelah role downgrade/revoke. |
| AR-11 | Alias role pada Next.js, Vite, Express, seeds, tests, dan migration tidak lagi punya perilaku berbeda tanpa alasan/compatibility mapping eksplisit. |
| AR-12 | Jumlah akun/assignment sebelum dan sesudah migrasi dapat direkonsiliasi; tidak ada role unknown atau orphan assignment tanpa daftar exception yang disetujui. |
| AR-13 | Rollback dry-run dapat mengembalikan role mapping dan assignment tanpa menghapus audit trail atau menghilangkan akses akun sah. |

## 13. Test plan

**Status:** rencana pengujian; tidak dijalankan pada tugas dokumentasi read-only ini.

### Unit dan policy tests

1. Test semua nilai current dan historical: resolver canonical mengembalikan hasil eksplisit atau unresolved; unknown/default deny.
2. Test `ADMIN` dan Super Admin identity terpisah: ordinary Admin tidak menjadi Super Admin; account Super Admin yang disetujui tetap dapat menjalankan aksi khusus.
3. Test `TEAM` dan `TIM_REKAP` tiap action: tidak menerima hak Admin/Super Admin hanya karena helper `requireStaff`.
4. Test pair alias `ORGANIZER/PENYELENGGARA`, `PARTICIPANT/PESERTA`, `DEWAN_JURI/JURI`; pastikan konsistensi dan tidak ada hak implisit tambahan.
5. Test `EVENT_STAFF`/`PANITIA` membutuhkan pasangan event dan permission aktual; custom division memberi nol permission otomatis.
6. Test `JUDGE` menghasilkan unresolved/error sampai data mapping eksplisit disetujui.
7. Test `PENGUNJUNG` sebagai anonymous/public role-context tidak dapat membaca endpoint privat.

### API dan privilege tests

1. Manipulasi role payload pada register/admin-create dengan `ADMIN`, `SUPER_ADMIN`, `PANITIA`, `PENGUNJUNG`, `TEAM`, `TIM_REKAP`, `EVENT_STAFF` harus ditolak oleh allowlist atau tidak memberi role tersebut.
2. Tamper `rb_session` signature, `sub`, `ver`, role claim, dan NextAuth session update; backend tetap derive actor/role dari DB dan menolak token invalid.
3. Role request query/body tidak mengubah otorisasi; user `TEAM` tidak dapat mengambil role Admin dengan login selector.
4. `requireStaff` coverage: test GET/POST users, approval, Juri assignment, payment detail, DELETE catalog/scoring format untuk `ADMIN`, `TEAM`, `TIM_REKAP`, `EVENT_STAFF`, Organizer, Juri, Peserta, Pengunjung.
5. Organizer A mencoba event/resource B: denied untuk semua read/write. Panitia A dan Juri A mencoba Event B: denied.
6. Role downgrade/revoke saat token lama masih hidup: request berikutnya denied; UI/client refresh tidak mengembalikan hak lama.
7. Akun khusus Super Admin: uji username marker, email config exact-match, email case, email suffix lookalike, akun non-Admin dengan marker, config kosong, seed username override, dan ordinary Admin.
8. Assignment Panitia: preserve semua division/permission yang disetujui; revoked permission langsung ditolak.
9. Assignment Juri: preserve event/category; role selain Admin/Super Admin tidak boleh assign; kategori tidak terdaftar ditolak.

### Migration rehearsal

- Jalankan inventory/read-only comparison terhadap snapshot non-production.
- Rehearse `JUDGE` populated vs absent; migration harus berhenti dengan pesan actionable, bukan silently coerce.
- Hitung duplicate identity/provider, role unknown, permission unknown, Panitia multi-event, Juri multi-event/category, event owner, dan score relations.
- Uji backup/restore/rollback dan compare `userId/eventId/permissions/categories` sebelum/sesudah.
- Uji auth session lama, login baru, Google identity, reset password, role update, dan account deactivation melalui ingress yang production gunakan.
- Verifikasi audit log memuat old role, new role, approver, reason, timestamp, actor, batch ID; tidak ada audit yang ikut dihapus.

## 14. Keputusan yang memerlukan persetujuan

1. Apakah `TEAM` dan `TIM_REKAP` akan dipetakan ke subset Admin, menjadi Panitia event-scoped, atau dipensiunkan? Apakah pemetaan dapat berbeda antar akun?
2. Daftar akun Super Admin resmi dan proses pengangkatan/rotasi/recovery; apakah diperlukan dua-person approval atau MFA/reauth tambahan?
3. Apakah Super Admin mewarisi seluruh permission Admin secara default, dan operasi apa yang eksklusif Super Admin?
4. Apakah akun Organizer/Peserta/Juri self-registration dipertahankan, termasuk status activation/approval yang berbeda antara Express dan Next?
5. Apakah `PENGUNJUNG` tetap anonymous access context atau perlu role akun tersimpan?
6. Apakah `PANITIA` memiliki satu akun global dengan multi-event assignments, dan bagaimana menangani akun Panitia duplikat yang dibuat per event?
7. Apa arti akun `JUDGE` lama, siapa pemiliknya, serta apakah assignment/score lama yang terkait masih relevan?
8. Bagaimana account identity collision diselesaikan: email, username, phone, Google ID, serta role duplikat?
9. Apakah legacy alias disimpan sementara untuk compatibility period, atau dipetakan saat load saja? Berapa lama sampai alias removal?
10. Bagaimana memaksa refresh/revoke session saat role berubah dan bagaimana menerapkan invalidasi di seluruh replica?
11. Apakah endpoint legacy `routes/scoring.js` dipakai oleh deployment tertentu walaupun tidak tampak di entrypoint aktif?
12. Siapa yang menyetujui hasil privilege-diff per akun sebelum cutover, dan berapa lama rollback window?

## 15. Rekomendasi urutan implementasi

Rekomendasi ini bukan persetujuan atau implementasi:

1. **Tentukan canonical policy dan account authority:** setujui tujuh role, scope, Super Admin lifecycle, serta keputusan `TEAM`/`TIM_REKAP`.
2. **Buat inventory data read-only:** hitung role, identity duplicates, event ownership, Panitia permissions, Juri assignments, old scores, unknown values, dan marker Super Admin di snapshot yang disetujui.
3. **Rekonsiliasi manual:** putuskan Admin vs Super Admin; `TEAM`/`TIM_REKAP`; `JUDGE`; provider identities; akun yang tidak bisa dibuktikan.
4. **Rancang cross-stack role resolver/policy:** tetapkan mapping eksplisit sekali, default deny, dan API permission per role/action; jangan samakan helper role saja dengan authorization.
5. **Rancang compatibility dan migration:** expand-read, privilege diff, assignment preservation, auth/session invalidation, audit trail, rollback rehearsal.
6. **Tambah test sebelum perubahan akses:** unit resolver, API direct, cross-event IDOR, tamper claims, role downgrade, account create, assignments, alias behavior.
7. **Implementasikan dan migrate terpisah setelah approval:** staged rollout, compare logs tanpa grant privilege union, batasi unresolved accounts.
8. **Cutover frontend dan legacy path:** konsolidasikan role checks Next/Vite, tutup jalur legacy hanya setelah caller/deployment dibuktikan.
9. **Verifikasi release:** data reconciliation, restore test, acceptance tests, monitoring denied/unmapped role, approval akhir, dan documented rollback decision.

## 16. Referensi dan validasi

### 16.1 Referensi source yang diperiksa

| Area | Referensi |
|---|---|
| Enum dan user model | [prisma/schema.prisma](../../prisma/schema.prisma#L11), [prisma/schema.prisma](../../prisma/schema.prisma#L82) |
| Event-staff dan judge assignments | [prisma/schema.prisma](../../prisma/schema.prisma#L267), [prisma/schema.prisma](../../prisma/schema.prisma#L348) |
| Role helper dan Super Admin | [backend/roles.cjs](../../backend/roles.cjs#L1), [backend/super-admin.cjs](../../backend/super-admin.cjs#L1), [backend/account-policy.cjs](../../backend/account-policy.cjs#L1) |
| Express auth and role middleware | [backend/server.cjs](../../backend/server.cjs#L288), [backend/server.cjs](../../backend/server.cjs#L304), [backend/server.cjs](../../backend/server.cjs#L315), [backend/server.cjs](../../backend/server.cjs#L329), [backend/server.cjs](../../backend/server.cjs#L371), [backend/server.cjs](../../backend/server.cjs#L387), [backend/server.cjs](../../backend/server.cjs#L413) |
| Express registration/account/Juri/Panitia | [backend/server.cjs](../../backend/server.cjs#L482), [backend/server.cjs](../../backend/server.cjs#L496), [backend/server.cjs](../../backend/server.cjs#L794), [backend/server.cjs](../../backend/server.cjs#L808), [backend/server.cjs](../../backend/server.cjs#L4842), [backend/server.cjs](../../backend/server.cjs#L5522) |
| NextAuth and shared token | [auth.ts](../../auth.ts#L15), [auth.ts](../../auth.ts#L94), [auth.ts](../../auth.ts#L157), [auth.ts](../../auth.ts#L199), [utils/shared-session-token.js](../../utils/shared-session-token.js#L1) |
| Next.js registration/layout | [app/register/page.jsx](../../app/register/page.jsx#L6), [app/api/participant/register/route.ts](../../app/api/participant/register/route.ts#L13), [app/peserta/layout.jsx](../../app/peserta/layout.jsx#L1), [app/juri/layout.jsx](../../app/juri/layout.jsx#L1) |
| Vite checks/UI | [src/App.jsx](../../src/App.jsx#L65), [src/App.jsx](../../src/App.jsx#L398), [src/App.jsx](../../src/App.jsx#L431), [src/App.jsx](../../src/App.jsx#L862), [src/App.jsx](../../src/App.jsx#L2503), [src/components/UserManagementDashboard.jsx](../../src/components/UserManagementDashboard.jsx#L1) |
| Seed and tests | [prisma/seed.js](../../prisma/seed.js#L11), [tests/roles.test.js](../../tests/roles.test.js#L1), [tests/super-admin.test.js](../../tests/super-admin.test.js#L1), [tests/seed.test.mjs](../../tests/seed.test.mjs#L1) |
| Migration history | [migration initial UserRole](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L1), [migration enum replacement](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L1), [migration alias additions](../../prisma/migrations/20261105090000_integrate_sadur_and_next_auth/migration.sql#L15), [migration JURI conversion](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L17) |
| Dormant route candidate | [routes/scoring.js](../../routes/scoring.js#L76), [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md#L1) |

### 16.2 Dokumen bukti audit yang dicocokkan

- [MASTER_ROLE_PERMISSION_MATRIX.md](./MASTER_ROLE_PERMISSION_MATRIX.md#L1) — kebijakan final tujuh role, scope, ownership, assignment, scoring, finance, deletion.
- [ROLE_PERMISSION_GAP_AUDIT.md](./ROLE_PERMISSION_GAP_AUDIT.md#L1) — gap source dan risiko implementasi.
- [ROLE_PERMISSION_MATRIX.md](./ROLE_PERMISSION_MATRIX.md#L1) — role helper dan perilaku role yang ditemukan.
- [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md#L1) — middleware/route Express, route Next, catatan integrasi.
- [DATABASE_AUDIT.md](./DATABASE_AUDIT.md#L1) — enum/model/assignment/relasi dan batas pemeriksaan database.

### 16.3 Batas verifikasi

- Source, migrations, tests, helper, frontend, dan audit files diperiksa statis; database produksi tidak di-query.
- Tidak ada scan jumlah akun/duplicate identities/assignment actual; tidak dapat menyatakan account-level mapping lengkap.
- Konfigurasi `SUPER_ADMIN_EMAIL` runtime tidak diperiksa. Tidak ada nilai konfigurasi yang dapat dikonfirmasi dari pemeriksaan source/config yang dilaporkan.
- Tidak ada role-change endpoint yang ditemukan pada pencarian; tidak dapat menyingkirkan tooling eksternal/manual data changes.
- Route `routes/scoring.js` ditemukan sebagai source, tetapi status mounted/deployed tidak dibuktikan.
- Tidak ada test/runtime/production verification yang dijalankan.
- Pekerjaan hanya membuat laporan baru; tidak mengimplementasikan rekomendasi dan tidak melakukan commit/push.
