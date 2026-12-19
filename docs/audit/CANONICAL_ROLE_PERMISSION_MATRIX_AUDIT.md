# Audit Implementasi Canonical Role & Permission Matrix — Rekap Baris

> **Jenis audit:** read-only, pemeriksaan statis repository.  
> **Kesimpulan singkat:** implementasi saat ini belum sesuai dengan target canonical role dan sumber otorisasi tunggal. Temuan dibatasi pada bukti kode/configuration yang dibaca; bukan hasil uji penetrasi, pemeriksaan database, atau konfirmasi perilaku deployment.

## 1. Executive Summary

Repository belum mengimplementasikan enam role canonical sebagai model akun. Prisma mendefinisikan sembilan role legacy; `PENGUNJUNG` tidak disimpan sebagai role, tetapi status akun juga masih memakai tiga nilai lama. Super Admin dikenali lewat username/email, bukan role terpisah. Middleware global `requireStaff` memasukkan `TEAM` dan `TIM_REKAP` sebagai staff lintas fitur.

Ada kontrol yang sudah sejalan sebagian dengan target: Express memuat ulang akun dari database pada setiap request terautentikasi dan menolak akun yang tidak `ACTIVE` atau token dengan `authVersion` lama; akses Panitia tersimpan per event dan diperiksa dari database; Juri diperiksa terhadap event/kategori yang ditugaskan; Organizer owner diverifikasi terhadap event pada sejumlah route. Namun cakupan ini tidak meniadakan konflik global maupun route lain.

Next.js Route Handlers mengandung akses Prisma dan business logic/authorization sendiri, sementara Express juga menjadi API aktif dan menyajikan fallback Vite. Nginx/dev proxy membagi jalur ke beberapa backend. Ini bertentangan dengan target Next.js sebagai frontend produksi tunggal dan Express sebagai satu-satunya sumber authz/business logic.

Temuan prioritas: **P0: 0, P1: 7, P2: 7, P3: 1.** Inventaris mencakup **132 operasi handler yang tercatat**: 105 Express API operations (wildcard fallback tidak dihitung) dan 27 method handler Next.js (termasuk GET/POST NextAuth). Klasifikasi endpoint ketat: **COMPLIANT 0, CONFLICT 71, MISSING 0, PARTIAL 4, UNVERIFIED 57**. Definisi dan pemetaan hitung dijelaskan pada Bagian 14–15; `UNVERIFIED` berarti kepatuhan end-to-end tidak dapat disimpulkan, bukan bukti kerentanan.

Database aktual, data user/assignment, deployment yang sedang berjalan, secret/environment, dan perilaku request runtime tidak diperiksa. Tidak ada source, schema, migration, konfigurasi, database, atau data pengguna yang diubah. Tidak ada migration, seed, test, build, atau runtime test dijalankan.

## 2. Scope dan batas bukti audit

### Cakupan

- Prisma role/status dan relasi akun, event, assignment, scoring, dan payment.
- Express auth, role helpers, ownership/permission guards, serta route handlers.
- NextAuth callback dan seluruh `app/api/**/route.{ts,js}` method handlers.
- Nginx/dev proxy routing dan Express Vite/static fallback.
- Existing tests and audit documentation, sebagai bukti repository saja.
- Pencocokan terhadap seluruh keputusan target yang disampaikan pengguna.

### Batas interpretasi

1. Bukti baris/file menunjukkan implementasi lokal yang diperiksa, bukan bahwa route dipasang, diakses, atau berjalan di production.
2. Klasifikasi `COMPLIANT` mensyaratkan kesesuaian seluruh kontrol relevan yang dapat dibuktikan. Karena tidak ada uji runtime menyeluruh, beberapa route berstatus `UNVERIFIED` meski guard statis ditemukan.
3. `CONFLICT` dipakai untuk bukti statis yang langsung bertentangan dengan desain (misalnya allowlist global yang eksplisit atau Next handler yang memiliki business logic). `PARTIAL` berarti kontrol yang benar ditemukan tetapi tidak membuktikan kesesuaian penuh. `MISSING` berarti kontrol/fitur target tidak ditemukan; pada inventaris endpoint, kekurangan kontrol pada route yang ada dimasukkan sebagai `CONFLICT`, `PARTIAL`, atau `UNVERIFIED`, bukan dianggap sebagai endpoint yang tidak ada.
4. Tidak diperiksa database, dump, akun nyata, assignment aktual, backup, deployment aktif, secrets, log produksi, atau migrasi yang pernah dieksekusi. Semua kondisi tersebut `UNVERIFIED`.
5. Semua referensi nomor baris mengarah pada snapshot file saat audit. Daftar route lengkap method/path/file:line/fungsi/guard yang telah ada di repository dirujuk sebagai [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md); dokumen itu dipertahankan dan tidak diubah.

## 3. Kondisi repository dan Git

- Branch yang diperiksa: `audit/master-repository`.
- Sebelum pembuatan laporan ini, `git status --short --branch` menunjukkan perubahan lokal pada `.github/workflows/deploy.yml` dan `README.md`; direktori `docs/audit/` sudah berisi dokumen audit terdahulu sebagai untracked files.
- File laporan ini belum ada pada pemeriksaan baseline.
- Perubahan tersebut bukan bagian dari audit ini dan tidak disentuh. Tidak ada perintah Git yang mengubah workspace.
- Pemeriksaan dilakukan melalui pembacaan file dan pencarian statis. Tidak ada perubahan pada source, database, migration, konfigurasi, atau data.

## 4. Canonical Role Inventory

| Target | Bukti role/identitas aktual | Status | Catatan |
|---|---|---|---|
| `SUPER_ADMIN` | Tidak ada nilai role canonical di enum. `isSuperAdminUser` memakai marker username tetap dan/atau `SUPER_ADMIN_EMAIL` dari environment. | `CONFLICT` | Identitas khusus terpisah dari RBAC role; tidak ditemukan prosedur promosi khusus atau proteksi Super Admin terakhir. |
| `ADMIN` | Enum `ADMIN`; guard `requireAdmin` membandingkan literal role. | `PARTIAL` | Beberapa endpoint menggunakan `requireStaff`, yang memperluas akses ke `TEAM`/`TIM_REKAP`. |
| `ORGANIZER` | Enum `ORGANIZER`, ditambah alias `PENYELENGGARA` melalui role helper. | `CONFLICT` | Alias legacy masih dipakai; beberapa route owner-scoped benar-benar memeriksa `organizerId`, tetapi batas perubahan event/harga tidak konsisten. |
| `PANITIA` | Enum `EVENT_STAFF`. | `PARTIAL` | Assignment event-scoped tersedia, tetapi nama role berbeda dan terdapat jalur akses global/permission yang tidak sesuai granular target. |
| `JURI` | Enum `DEWAN_JURI`; `JURI` hanya muncul sebagai legacy/migration history menurut audit sebelumnya. | `PARTIAL` | Assignment event/kategori digunakan pada jalur scoring, tetapi assignment administration menggunakan `requireStaff`. |
| `PESERTA` | Enum `PARTICIPANT` dan `PESERTA`. | `CONFLICT` | Dua role mewakili kelas target yang sama; perlu konsolidasi yang disetujui dan dimigrasikan, bukan ditebak. |
| `PENGUNJUNG` | Tidak perlu role database; sejumlah endpoint publik tidak meminta autentikasi. | `COMPLIANT` untuk prinsip anonim | Tidak membuktikan bahwa setiap payload publik hanya berisi data yang disetujui. |
| Legacy lainnya | `TEAM`, `TIM_REKAP`, `PENYELENGGARA`, `PARTICIPANT`, `DEWAN_JURI`, `EVENT_STAFF` tetap menjadi role/alias aktif. | `CONFLICT` | Target hanya enam role akun canonical. |

Bukti enum dan model akun: [schema.prisma:11](../../prisma/schema.prisma#L11), [schema.prisma:91](../../prisma/schema.prisma#L91). Allowlist: [roles.cjs](../../backend/roles.cjs). Penanda Super Admin: [super-admin.cjs](../../backend/super-admin.cjs).

## 5. Authentication dan Session Audit

| Permukaan | Bukti statis | Penilaian |
|---|---|---|
| Express JWT | `requireAuth` memverifikasi JWT, membaca user terbaru dari Prisma, menolak status selain `ACTIVE`, membandingkan claim `ver` dengan `authVersion`, kemudian memasang record terbaru pada `req.user`. | `PARTIAL` — reload akun dan status/token version tampak diterapkan pada request Express; tidak membuktikan semua jalur runtime atau perubahan role resmi. [server.cjs:315](../../backend/server.cjs#L315) |
| Express logout/reset | Logout menghapus cookie; endpoint reset password menaikkan `authVersion` (lihat route reset pada [server.cjs:641](../../backend/server.cjs#L641)). | `PARTIAL` — invalidasi pada reset password ada; tidak ada mekanisme perubahan role yang ditemukan untuk diaudit. |
| NextAuth JWT/session | Callback JWT memuat ulang role/status/`authVersion` dari Prisma; session dibentuk dari token dan menandai akun nonaktif. | `PARTIAL` — data terbaru dicari pada callback; perilaku request berikutnya pada seluruh Route Handler dan cache tidak diuji. [auth.ts:155](../../auth.ts#L155) |
| Status saat ini | `UserStatus` hanya `PENDING`, `ACTIVE`, `REJECTED`; endpoint status menerima `ACTIVE`/`REJECTED`. | `CONFLICT` — target `ACTIVE`, `INACTIVE`, `SUSPENDED`, `QUARANTINED` tidak terpenuhi. [schema.prisma:23](../../prisma/schema.prisma#L23), [server.cjs:5609](../../backend/server.cjs#L5609) |
| Perubahan role | Tidak ditemukan endpoint proses perubahan role, audit role lama/baru/alasan/aktor/waktu, maupun pencabutan role terkontrol. | `MISSING` |
| Mekanisme auth | Express cookie/JWT dan NextAuth session hidup berdampingan; route Next memeriksa NextAuth langsung. | `CONFLICT` terhadap sumber authz tunggal Express. |

Penerapan perubahan pada request berikutnya **belum diverifikasi end-to-end**. Tidak ada pengujian perubahan status/role saat sesi berjalan, token lama, cache, dan permission Panitia yang dicabut secara live.

## 6. Global Role Permission Matrix

| Aktor aktual / kontrol | Hak yang terlihat di kode | Target | Status |
|---|---|---|---|
| `ADMIN` | Dapat melewati sejumlah `requireAdmin`; juga masuk `requireStaff`. | Hak Admin; tanpa penghapusan biasa. | `PARTIAL` |
| `TEAM`, `TIM_REKAP` | Termasuk `STAFF_ROLES`; lolos guard di banyak `/api/admin/*`, payment, assignment, dan operasi lain. | Tidak ada role global tersebut pada target; Panitia harus event-scoped. | `CONFLICT` |
| `EVENT_STAFF` | Izin event di sebagian route; beberapa route lain mengecek role/permission di handler. | Hanya event/category serta izin yang ditugaskan. | `PARTIAL` |
| Organizer aliases | `ORGANIZER`/`PENYELENGGARA`; dapat diizinkan melalui owner helper. | Organizer hanya event miliknya dengan larangan fitur tertentu. | `PARTIAL` |
| Super Admin | Marker identitas di helper, bukan role canonical. | Mewarisi Admin dan memperoleh kewenangan platform via proses khusus. | `CONFLICT` |
| `requireStaff` | `isStaffRole` menerima `ADMIN`, `TEAM`, `TIM_REKAP`. | Pemeriksaan canonical role dan scope sesuai resource; bukan allowlist global legacy. | `CONFLICT` |

Guard yang diperiksa: [server.cjs:332](../../backend/server.cjs#L332), [server.cjs:414](../../backend/server.cjs#L414), [roles.cjs](../../backend/roles.cjs).

## 7. Event Ownership Matrix

| Aksi/route | Bukti kontrol | Penilaian terhadap target |
|---|---|---|
| Buat event | `POST /api/events` autentikasi dan pemeriksaan role di handler. | `UNVERIFIED` — batas Admin/Super Admin/Organizer dan pencatatan intervensi belum dibuktikan untuk semua cabang. [server.cjs:2100](../../backend/server.cjs#L2100) |
| Ubah event / poster | Handler mengelola update/upload dan harus memeriksa role/ownership. | `PARTIAL` — kontrol berada di handler, namun tidak satu kebijakan eksplisit untuk seluruh field; perubahan scoring inti juga perlu ditolak bagi Organizer. [server.cjs:2159](../../backend/server.cjs#L2159), [server.cjs:2316](../../backend/server.cjs#L2316) |
| Daftar event Organizer | Query admin event memfilter Organizer terhadap `organizerId`; helper `requireStaffOrOwnedEvent` juga membandingkan pemilik event. | `PARTIAL` — ownership check nyata, tetapi alias role dan jalur Admin/TEAM global tetap ada. [server.cjs:5706](../../backend/server.cjs#L5706), [server.cjs:332](../../backend/server.cjs#L332) |
| Baca peserta/registrasi | Beberapa route memakai `requireAuth` dan pemeriksaan role, owner, atau permission di handler. | `UNVERIFIED` untuk keseluruhan permukaan: tiap object/file endpoint memerlukan uji lintas tenant dan daftar field yang diungkap. |
| Kelola Panitia | Owner event/Admin diperiksa pada GET/POST/PATCH/DELETE staff; update/revoke membatasi `accessId` bersama `eventId`. | `PARTIAL` — scope event baik pada route ini, tetapi akun existing tidak dapat ditambahkan dan Admin/Super Admin distinctions/audit tidak terbukti. |
| Intervensi Admin/Super Admin | Sejumlah endpoint admin lintas event menggunakan `requireStaff`. | `CONFLICT` — kontrol global mengikutsertakan role legacy, dan intervensi tidak seragam dicatat. |
| Hapus event | Tidak ditemukan endpoint penghapusan event pada inventaris route aktif. | `MISSING` sebagai kapabilitas endpoint; tidak berarti data produksi tidak pernah dapat dihapus lewat jalur lain. |

## 8. Panitia Permission Matrix

Model `EventStaffAccess` menyimpan `eventId`, `userId`, satu `division`, dan array permission; pasangan `(eventId,userId)` unik. Satu akun dapat terkait ke beberapa event. Model tidak menyimpan beberapa division untuk pasangan event/user yang sama. [schema.prisma:267](../../prisma/schema.prisma#L267)

| Permission target | Implementasi yang ditemukan | Status |
|---|---|---|
| `registrations` | Ada dalam allowlist dan divisi `REGISTRATION_DESK`; beberapa route registrasi mengecek izin. | `PARTIAL` |
| `registration-scanner` | Ada dalam allowlist/divisi; endpoint scan memiliki pemeriksaan permission. | `PARTIAL` |
| `score-edit` | Ada; `requireStaffOrOwnedEvent` memakainya pada sejumlah konfigurasi participant/recap. | `CONFLICT` — dipakai juga untuk perubahan participant configuration yang seharusnya terpisah. |
| `participant-config` | Tidak ada di allowlist/divisi maupun model permission yang diperiksa. | `MISSING` |
| `leaderboard` | Ada; helper memilih permission ini untuk path ranking. | `PARTIAL` |
| `ticket-scanner` | Ada; endpoint scan tiket memeriksa staff atau izin ini. | `PARTIAL` |
| Scope per-event | Pencarian `EventStaffAccess` menyertakan `userId` dan `eventId` pada helper permission. | `PARTIAL` — berlaku pada helper yang ditinjau; bukan bukti seluruh endpoint konsisten. |
| Perubahan izin/pencabutan | Organizer owner/Admin dapat memperbarui/menghapus akses; perubahan disimpan ke DB dan dibaca kembali per request. | `PARTIAL` — pencabutan efektif pada pengecekan DB berikutnya secara desain, tetapi tidak diuji live; tidak ada bukti audit perubahan. |
| Mencegah Panitia mengubah izin sendiri | Route manajemen staf memerlukan `requireEventOwnerOrAdmin`, bukan Panitia. | `COMPLIANT` untuk permukaan route ini; tidak membuktikan endpoint alternatif tidak ada di deployment. |
| Menambahkan akun Panitia yang telah terdaftar | POST membuat user baru dan mengembalikan konflik jika email sudah ada. | `CONFLICT` terhadap alur target untuk menambahkan akun Panitia terdaftar. |

Implementasi permission: [server.cjs:386](../../backend/server.cjs#L386), staff CRUD [server.cjs:794](../../backend/server.cjs#L794)–[server.cjs:869](../../backend/server.cjs#L869).

## 9. Juri dan Scoring Permission Matrix

| Kapabilitas | Bukti | Penilaian |
|---|---|---|
| Role Juri | Handler scoring Express mensyaratkan `DEWAN_JURI`. | `PARTIAL` — alias role tidak canonical. [server.cjs:1419](../../backend/server.cjs#L1419) |
| Assignment event/kategori | Konteks scoring memuat `JudgeAssignment`, event, kategori dan tier yang ditugaskan sebelum memilih kriteria. Model menyimpan `assignedCategories`. | `PARTIAL` — pembatasan ditemukan pada jalur scoring yang ditinjau. [schema.prisma:348](../../prisma/schema.prisma#L348) |
| Membuat/mengelola Juri | Assignment routes memakai `requireAuth, requireStaff`; Organizer/Panitia tidak menjadi jalur pemberi assignment, tetapi `TEAM`/`TIM_REKAP` termasuk. | `CONFLICT` terhadap kewenangan khusus Admin/Super Admin. [server.cjs:4803](../../backend/server.cjs#L4803), [server.cjs:4842](../../backend/server.cjs#L4842), [server.cjs:4910](../../backend/server.cjs#L4910) |
| Submit nilai | Ada validasi participant, kriteria, assignment/range, serta pengecekan lock tier; perubahan melalui route legacy juga memiliki audit code. | `PARTIAL` — tier lock bukan bukti kunci final per Juri yang tidak dapat diubah setelah submit. [server.cjs:1530](../../backend/server.cjs#L1530), [server.cjs:5342](../../backend/server.cjs#L5342) |
| Nilai final terkunci | Tidak ditemukan state final-submit per score/Juri yang secara eksplisit menolak edit ulang. | `MISSING` pada bukti yang diperiksa; perilaku efektif tetap `UNVERIFIED` tanpa test runtime. |
| Koreksi Admin/Super Admin | Ada jalur perubahan score/recap dan audit tertentu, tetapi tidak ditemukan prosedur khusus yang seragam dengan alasan, konfirmasi, otorisasi Super Admin/Admin yang jelas, dan trail yang diwajibkan. | `PARTIAL` |
| Organizer/Panitia mengubah scoring inti | Owner helper memblokir beberapa konfigurasi/publikasi/lock, namun sejumlah tier/nomor/Grand Final diarahkan lewat `score-edit`. | `CONFLICT` terhadap pemisahan `participant-config` dan larangan Organizer mengubah konfigurasi scoring inti. |

Next Juri scoring ditangani terpisah oleh Next Route Handlers; lihat Bagian 15–16.

## 10. Organizer Permission Matrix

| Kebutuhan target | Temuan | Status |
|---|---|---|
| Self-register / dibuat Admin | Registrasi menerima `ORGANIZER`; admin-user route juga mengizinkan pembuatan Organizer. | `PARTIAL` — alur pendaftaran ada, tetapi role/status legacy dan policy account status belum canonical. |
| Mengelola event milik sendiri | Beberapa route menegakkan `organizerId` secara eksplisit. | `PARTIAL` — tidak seragam untuk semua route dan field. |
| Mengelola Panitia event milik sendiri | Owner guard pada staff CRUD dan permission. | `PARTIAL` — account-existing flow, audit trail, dan role canonical masih kurang. |
| Tidak mengangkat Juri | Assignment routes diletakkan di bawah `requireStaff`, bukan Organizer/Panitia. | `PARTIAL` — Organizer dikecualikan, tetapi role legacy `TEAM`/`TIM_REKAP` yang bukan target diberi akses. |
| Tidak mengubah scoring inti | Ada pemblokiran spesifik pada publication/lock/config di helper, tetapi tier/number/final configuration menggunakan `score-edit`. | `CONFLICT` |
| Tidak mengubah harga tiket | `PUT /api/admin/events/:id/ticket-config` menggunakan `requireAdminOrOwnedEvent`; Organizer owner dapat mengirim `categories[].price`. | `CONFLICT`, langsung bertentangan dengan target. [server.cjs:6286](../../backend/server.cjs#L6286) |
| Ringkasan keuangan saja | Ticket config menampilkan totals/counts; tidak ditemukan route keuangan Organizer dengan breakdown gross/fees/refunds/net yang terdefinisi. Organizer owner dapat membaca payment proof pada route registrasi. | `PARTIAL` — batas ringkasan vs transaksi individual belum konsisten. |

## 11. Finance dan Ticketing Matrix

| Area | Bukti statis | Status / yang belum dibuktikan |
|---|---|---|
| Transaksi individual | Admin payments route memakai `requireStaff`, memasukkan `TEAM`/`TIM_REKAP`. Payment detail user route men-query payment ID bersama user ID. Payment proof route memiliki policy role/ownership di handler. | `CONFLICT` untuk global staff; akses owner/Panitia ke bukti pembayaran perlu selaras dengan kebijakan transaksi individual. [server.cjs:6701](../../backend/server.cjs#L6701), [server.cjs:2961](../../backend/server.cjs#L2961), [server.cjs:3447](../../backend/server.cjs#L3447) |
| Ringkasan Organizer | Ticket configuration menampilkan ticket sold/order/check-in aggregates pada route owner-scoped. | `PARTIAL` — belum bukti ringkasan finance lengkap yang mencakup gross, biaya, refund, net. |
| Gross / fees / refund / net | `Payment` menyimpan amount dan status pembayaran; tidak ditemukan ledger fees/deductions/net yang dapat memverifikasi seluruh definisi target. | `UNVERIFIED`; model/data transaksi aktual tidak diperiksa. [schema.prisma:463](../../prisma/schema.prisma#L463) |
| Harga tiket | Organizer owner dapat mengubah `price`, quota, dan status kategori lewat satu endpoint. | `CONFLICT` |
| Kuota/status kategori | Update berada pada endpoint ticket config dengan validasi schema dan transaksi/payment checks. | `PARTIAL` — hasil perubahan dan konflik dengan tiket terjual belum diuji. |
| Ticket scanner | `ticket-scanner` permission ada dan scan handler memeriksa role/permission. | `PARTIAL` — enforcement lintas event secara runtime belum diuji. |
| Pembayaran/webhook | Express Midtrans notification memvalidasi signature/amount menurut inventaris; Next webhook berbeda path dan akses Prisma. Callback provider/route aktif tidak diverifikasi. | `PARTIAL`/`UNVERIFIED`; jangan simpulkan endpoint webhook mana yang live. |

## 12. Public/Visitor Access Matrix

| Endpoint/jenis data | Status akses yang terlihat | Penilaian |
|---|---|---|
| Event directory/detail | Public/cache; detail event membaca field relasional termasuk `supportMessages` pada jalur yang ditinjau. | `PARTIAL` — daftar field dan izin publikasi perlu keputusan produk; ini potensi paparan, bukan kebocoran terkonfirmasi. [server.cjs:1861](../../backend/server.cjs#L1861), [server.cjs:1927](../../backend/server.cjs#L1927) |
| Public results/leaderboard | Public route dengan publication controls di handler. | `PARTIAL` — perlu uji bahwa hasil hanya terlihat sesudah dipublikasikan. [server.cjs:4146](../../backend/server.cjs#L4146) |
| Public logo/QR/receipt verification | Beberapa resource memakai rate limit/public code atau handler policy. | `UNVERIFIED` — kebijakan publik, entropy, expiry, cache, dan revocation tidak diuji live. |
| Public checkout | Ticket/vote checkout menerima akses publik dan melakukan penghitungan harga di server menurut route inventory. | `PARTIAL` — uji input/price tampering dan integrasi provider tidak dilakukan. |
| Endpoint yang butuh auth | Registrasi event, profile, order, participant files dan scoring memakai auth pada route yang ditinjau. | `PARTIAL` — tidak ada pengujian negatif lintas user/role untuk seluruh route. |

Endpoint-level inventory dengan route line references: [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md).

## 13. Account Lifecycle dan Role Change Audit

| Elemen target | Kondisi repository | Status |
|---|---|---|
| Role/status terpisah | Kolom `role` dan `status` ada, tetapi nilai status bukan target. | `PARTIAL` |
| Status `ACTIVE/INACTIVE/SUSPENDED/QUARANTINED` | Hanya `PENDING/ACTIVE/REJECTED`. | `CONFLICT` |
| Akun inactive/suspended ditolak | Express `requireAuth` menolak setiap status selain `ACTIVE`; status target tidak tersedia. | `PARTIAL` |
| Karantina tidak mendapat akses istimewa | Tidak ada status `QUARANTINED` untuk diperiksa. | `MISSING` |
| Perubahan role administratif | Tidak ditemukan endpoint perubahan role (create-user bukan role change). | `MISSING` |
| Audit role | Tidak ditemukan ledger/audit yang mencatat old/new role, alasan, aktor dan waktu untuk perubahan role. | `MISSING` |
| Retensi akun/relasi historis | Relasi Prisma ada; tidak dapat menyimpulkan kebijakan retensi aktual atau efek migrasi. | `UNVERIFIED` |
| Perubahan role efektif request berikut | Auth middleware reload record DB; tidak ditemukan proses perubahan role yang bisa diuji. | `PARTIAL` |
| Status efektif request berikut | Express memeriksa status per request; NextAuth callback juga reload DB. Pengaruh cache/session consumer belum dites. | `PARTIAL` |
| Cabut izin Panitia efektif berikutnya | Permission lookup mengakses `EventStaffAccess` per request pada helper. | `PARTIAL` secara statis; runtime belum diuji. |
| Super Admin bootstrap / last-SA protection | Tidak ditemukan prosedur bootstrap khusus, promosi dengan re-auth/konfirmasi, last-SA check, atau role-change audit. | `MISSING` |
| Hapus akun/data | User delete route memeriksa helper Super Admin, self-delete, target role, dependency blockers dan transaksi; tidak ada bukti alasan/konfirmasi/audit khusus. Endpoint DELETE lain di bawah `requireStaff` juga membuka penghapusan untuk staff. | `CONFLICT` terhadap aturan penghapusan target. |
| Role migration | Schema/migration history berisi role legacy; tidak ada database dry-run, review approval, backup verification, per-account ledger, idempotency/reconciliation yang dapat dibuktikan dari repository saja. | `UNVERIFIED` untuk eksekusi; desain migrasi yang ada tidak disetujui/diterapkan oleh audit ini. |

## 14. Express Endpoint Authorization Inventory

### Cakupan dan cara menghitung

File [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md) memiliki **106 deklarasi** di `backend/server.cjs`, termasuk `GET *` fallback Vite/static. Fallback bukan business API, sehingga inventaris ini menghitung **105 Express API operations**. Daftar tersebut mencatat setiap method/path, file:line, fungsi, middleware/akses, serta catatan integrasi. Berikut pemetaan status target tambahan; source handler tetap perlu dirujuk untuk detail validasi dan query data.

| Kelompok endpoint | Jumlah | Contoh operasi / referensi source | Auth, role, ownership/assignment, granular permission | Data/aksi utama | Target role | Status endpoint |
|---|---:|---|---|---|---|---|
| Broad `STAFF` dan `OWNER-STAFF` middleware routes | 43 | Admin scoring, assignment Juri, user, payment/catalog, staff product, scoring/tier routes; daftar method/path rinci dan nomor baris pada [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md). Guard [server.cjs:332](../../backend/server.cjs#L332); helper owner/event [server.cjs:332](../../backend/server.cjs#L332)–[server.cjs:414](../../backend/server.cjs#L414). | `requireAuth` lalu `isStaffRole` menerima `ADMIN`, `TEAM`, `TIM_REKAP`; OWNER-STAFF dapat memberi akses owner Organizer/Panitia dengan pembatasan berbeda. `score-edit` atau `leaderboard` dipakai pada sebagian route. | Operasi global admin, payment, scoring, assignments, serta event-scoped read/write. | Admin/Super Admin sesuai aksi; Organizer owner atau Panitia hanya permission event-specific. | `CONFLICT` — allowlist global bukan canonical dan melampaui role/scope target. |
| Ticket config update | 1 | `PUT /api/admin/events/:id/ticket-config`, [server.cjs:6286](../../backend/server.cjs#L6286). | `requireAdminOrOwnedEvent`; Organizer owner lolos; tidak ada guard terpisah yang melarang perubahan harga. | Harga, kuota, status kategori tiket. | Admin/Super Admin atau Organizer owner untuk konfigurasi yang diizinkan; harga tidak boleh diubah Organizer. | `CONFLICT` |
| Next.js method handlers, dihitung di Bagian 15 | 27 | Next Route Handlers dan NextAuth catch-all; lihat Bagian 15. | Handler memakai NextAuth/session dan sejumlah handler menjalankan authorization/query/write Prisma sendiri. | Profile, participant registration/files, Juri scoring, scoring submit, webhook. | Seluruh role sesuai kebijakan, tetapi otorisasi otoritatif harus berasal dari Express. | `CONFLICT` arsitektur |
| Organizer event-staff management | 4 | `GET/POST/PATCH/DELETE /api/organizer/events/:eventId/staff...`, [server.cjs:794](../../backend/server.cjs#L794)–[server.cjs:869](../../backend/server.cjs#L869). | Auth + `requireEventOwnerOrAdmin`; owner event diperiksa; PATCH/DELETE membatasi access ID ke event. Bukan self-service Panitia. | Membaca, membuat user+assignment, mengubah, dan mencabut akses staff. | Organizer owner, Admin/Super Admin administratif. | `PARTIAL` — ownership ada, tetapi Admin/Super Admin pembeda, existing-account flow, dan audit trail tidak lengkap. |
| Semua Express API operations selain kelompok di atas | 57 | Sisa route di [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md), termasuk auth/public, participant, event, payment, files, score, status, admin custom handler dan upload receipt asset. | Guard bervariasi: public/rate-limit, auth, atau handler khusus; ownership/assignment/permission harus dibuktikan per resource. | Read/write beragam termasuk data pribadi, registrasi, file, payment dan scoring. | Bergantung endpoint: Visitor, Peserta, Juri, Organizer owner, Panitia permission, Admin/Super Admin. | `UNVERIFIED` — tidak semua kontrol lintas resource dapat disimpulkan tanpa uji API; ini bukan klaim semua route tidak terlindungi. |

`POST /api/organizer/events/:eventId/receipt-assets` termasuk kelompok 56 (bukan 4 staff CRUD), karena kebijakan target spesifik untuk upload tanda terima belum cukup rinci untuk menyebut patuh. Satu `GET *` fallback Vite dikeluarkan dari angka API. Endpoint dormant di root `routes/`/`controllers/` tidak dihitung sebagai endpoint aktif karena tidak ditemukan mounting di entrypoint aktif yang diperiksa; status deployment alternatif `UNVERIFIED`.

**Kolom yang direkam per operasi:** HTTP method/path, file:line, fungsi, middleware/role gate, status akun melalui auth middleware atau ketiadaannya, owner/assignment/granular check yang terlihat atau belum terbukti, jenis akses data/aksi, role target, dan status. Detail method/path/file:line/fungsi seluruh 105 Express operations tersedia pada matriks route yang ditautkan; status route pada tabel ini diterapkan menurut kelompok guard yang eksplisit, sedangkan route custom sisanya sengaja tidak diberi label patuh tanpa pengujian.

## 15. Next.js API Authorization Inventory

**25 method handlers eksplisit + 2 method NextAuth catch-all = 27.** Ada 22 file route handler; satu file dapat memiliki lebih dari satu method. Metode/path/file:line dan ringkasan auth/validation/caller berikut juga tersedia pada [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md#nextjs-route-handlers).

| Method/path | Handler file | Fungsi / auth / data access | Target role dan kontrol | Status |
|---|---|---|---|---|
| `GET`, `POST /api/auth/[...nextauth]` | `app/api/auth/[...nextauth]/route.ts:1` | NextAuth provider/session. | Auth harus memiliki satu sumber keputusan di Express. | `CONFLICT` arsitektur. |
| `PATCH /api/account/profile` | `app/api/account/profile/route.ts:7` | Session, Zod, direct Prisma update. | Pengguna hanya mengubah profilnya; otorisasi terpisah dari Express. | `CONFLICT` arsitektur. |
| `GET`, `POST /api/account/profile/photo` | `app/api/account/profile/photo/route.ts:16,49` | Session/resource key check; private file read/write dan Prisma. | Pemilik profil saja; otorisasi/file logic duplikat. | `CONFLICT` arsitektur. |
| `GET`, `POST /api/juri/score` | `app/api/juri/score/route.ts:122,191` | Juri assignment/category/range/lock checks, direct Prisma read/write; upload salah satu jalur. | Juri hanya event/category assignment; keputusan otorisasi mesti berasal dari Express. | `CONFLICT` arsitektur, meski beberapa checks ada. |
| `GET /api/juri/voice-notes/:noteId/audio` | `app/api/juri/voice-notes/[noteId]/audio/route.ts:7` | Session/ownership handler. | Juri assigned/resource owner. | `CONFLICT` arsitektur. |
| `GET /api/participant/dashboard` | `app/api/participant/dashboard/route.ts:11` | Dashboard participant-scoped. | Peserta pemilik akun. | `CONFLICT` arsitektur. |
| `GET /api/participant/events` | `app/api/participant/events/route.ts:6` | Event discovery; public/auth behavior di handler. | Pengunjung atau role yang relevan; minimisasi field publik. | `CONFLICT` arsitektur. |
| `GET /api/participant/orders` | `app/api/participant/orders/route.ts:5` | Query order pengguna. | Pemilik akun. | `CONFLICT` arsitektur. |
| `GET`, `PATCH /api/participant/profile` | `app/api/participant/profile/route.ts:22,34` | Session; profile read/update dan Prisma. | Peserta hanya profil sendiri. | `CONFLICT` arsitektur. |
| `GET`, `POST /api/participant/profile/photo` | `app/api/participant/profile/photo/route.ts:11,39` | Auth/resource checks, upload validation/storage/DB. | Pemilik profil. | `CONFLICT` arsitektur. |
| `POST /api/participant/register` | `app/api/participant/register/route.ts:96` | Session/schema/business rules dan Prisma. | Peserta sendiri; domain juga terdapat di Express. | `CONFLICT` arsitektur/duplikasi. |
| `GET /api/participant/registrations` | `app/api/participant/registrations/route.ts:7` | Session/user-scoped query. | Peserta pemilik. | `CONFLICT` arsitektur. |
| `GET /api/participant/registrations/:registrationId/voice-notes` | `app/api/participant/registrations/[registrationId]/voice-notes/route.ts:6` | Session/resource-scoped query. | Pemilik registrasi atau role berwenang. | `CONFLICT` arsitektur. |
| `POST /api/participant/registrations/:registrationId/roster` | `app/api/participant/registrations/[registrationId]/roster/route.ts:52` | Ownership/upload checks, direct file/business logic. | Pemilik registrasi. | `CONFLICT` arsitektur. |
| `GET /api/participant/registrations/:registrationId/receipt` | `app/api/participant/registrations/[registrationId]/receipt/route.ts:32` | Auth dan registration scope. | Pemilik registrasi. | `CONFLICT` arsitektur. |
| `GET /api/participant/registrations/:registrationId/qr` | `app/api/participant/registrations/[registrationId]/qr/route.ts:8` | Auth dan registration scope. | Pemilik registrasi/valid ticket flow. | `CONFLICT` arsitektur. |
| `GET /api/participant/voice-notes/:noteId/audio` | `app/api/participant/voice-notes/[noteId]/audio/route.ts:6` | Auth/resource checks. | Pemilik atau role berwenang. | `CONFLICT` arsitektur. |
| `GET /api/participant/roster/:memberId/photo` | `app/api/participant/roster/[memberId]/photo/route.ts:10` | Auth/resource checks. | Pemilik registrasi. | `CONFLICT` arsitektur. |
| `POST /api/participant/events/:eventId/register` | `app/api/participant/events/[eventId]/register/route.ts` | Bounded multipart proxy ke Express `/api/events/:id/register`. | Express memvalidasi dan memproses pendaftaran peserta. | `PARTIAL` — mutasi dan aturan bisnis dipusatkan di Express. |
| `GET /api/participant/assessment-history/:registrationId` | `app/api/participant/assessment-history/[registrationId]/route.js:8` | Session/resource scoped. | Peserta pemilik. | `CONFLICT` arsitektur. |
| `POST /api/scoring/submit` | `app/api/scoring/submit/route.ts:26` | Legacy score checks, direct Prisma. | Juri assigned; route path tidak diarahkan ke Next dalam Nginx yang dibaca. | `CONFLICT` arsitektur/routing. |
| `POST /api/payments/webhook` | `app/api/payments/webhook/route.ts` | Direct Prisma signature/amount validation and settlement for legacy `Transaction`/`Order`. | Provider callback config unknown; Express has a separate active `/api/payments/midtrans/notification` that updates `Payment`. | `CONFLICT` — model/path contracts are not interchangeable; Nginx API fallback makes this Next route unreachable via the configured domain. |

Setiap Next route di atas diklasifikasikan konflik target arsitektur, terlepas dari adanya validasi/ownership check lokal. Apakah route dapat dicapai melalui hostname production tidak dapat dikonfirmasi.

## 16. Vite/Next.js Architecture Conflicts

1. Working tree Nginx mengarahkan root dan fallback frontend ke Next; `location ^~ /api/` yang generik dan route khusus mempertahankan akses API ke Express, sementara `/uploads/` tetap dilayani Express. Express masih menyajikan aset Vite/SPA jika diakses langsung, tetapi konfigurasi Nginx ini menjadikan Next gerbang untuk URL frontend domain. Konfigurasi live belum diuji. [rekapbaris.conf](../../deploy/nginx/rekapbaris.conf#L392), [server.cjs](../../backend/server.cjs#L7716)
2. Nginx mengarahkan `/api/participant/*`, `/api/juri/*`, `/api/account/*`, dan sebagian auth ke Next; exact auth paths tertentu dan API lainnya tetap menuju Express. Kedua entry point masih harus diuji di deployment. [rekapbaris.conf](../../deploy/nginx/rekapbaris.conf#L292)
3. Dev proxy mengarahkan exact auth endpoints berbeda dari Nginx; auth/session dapat bergantung lingkungan. [dev-proxy.cjs:28](../../scripts/dev-proxy.cjs#L28), [dev-proxy.cjs:43](../../scripts/dev-proxy.cjs#L43)
4. Route API Juri dan akun kini memiliki location Next di Nginx. `/api/scoring/submit` dan `/api/payments/webhook` menuju Express melalui location API generik; Express tidak mendeklarasikan endpoint legacy tersebut. Callback Midtrans aktif yang didokumentasikan adalah `/api/payments/midtrans/notification`. [rekapbaris.conf](../../deploy/nginx/rekapbaris.conf#L356), [backend/server.cjs](../../backend/server.cjs#L4722)
5. Satu Next Route Handler masih melakukan direct Prisma query/mutation: `/api/payments/webhook` memproses model legacy `Transaction`/`Order`. Jangan menghapus atau mengarahkan ke handler `Payment` Express sebelum memastikan provider URL dan kompatibilitas transaksi legacy. Route lain yang diperiksa untuk Juri, pendaftaran, verifikasi dan dashboard Juri menggunakan Express; runtime belum diuji.
6. File Vite component/feature inventory tidak dievaluasi per layar pada audit endpoint ini; kehadiran Vite fallback dan perbedaan proxy cukup untuk mencatat konflik arsitektur yang perlu diselesaikan.

## 17. Temuan P0–P3

Tidak ada P0 yang diberikan: tidak dilakukan pembuktian eksploitasi atau verifikasi production, dan temuan yang ada tidak memenuhi ambang P0 berbasis bukti yang disyaratkan.

### P1

#### CR-01 — Role canonical bercampur dengan role legacy

- **Prioritas:** P1
- **Status:** `CONFLICT`
- **Bukti:** [schema.prisma:11](../../prisma/schema.prisma#L11); [roles.cjs](../../backend/roles.cjs); [super-admin.cjs](../../backend/super-admin.cjs)
- **Kondisi aktual:** Enum berisi sembilan role lama; Organizer/Peserta memiliki alias; Super Admin ditentukan dari identifier, bukan role database.
- **Target:** Tepat enam canonical account roles; visitor anonim; satu role utama per akun; Super Admin terstruktur dan mewarisi Admin.
- **Dampak:** Kebijakan akses, metrics, migration mapping, dan audit role tidak memiliki satu identitas otoritatif; alias membuka perbedaan perilaku antar-endpoint.
- **Rekomendasi:** Tetapkan mapping sumber→target berbasis bukti, review/approval eksplisit, lalu migrasi bertahap setelah dry run; jangan melakukan perubahan role atau migration sebelum persetujuan.
- **Test case:** Role/alias matrix seluruh endpoint; satu role/account; akses legacy ditolak setelah migrasi; visitor tidak memerlukan record User.

#### CR-02 — Allowlist staff global memberi akses pada role noncanonical

- **Prioritas:** P1
- **Status:** `CONFLICT`
- **Bukti:** [roles.cjs](../../backend/roles.cjs); guard [server.cjs:332](../../backend/server.cjs#L332); contoh assignment/payment [server.cjs:4842](../../backend/server.cjs#L4842), [server.cjs:6701](../../backend/server.cjs#L6701)
- **Kondisi aktual:** `requireStaff` menerima `ADMIN`, `TEAM`, `TIM_REKAP` secara global; sejumlah route admin, payment, assignment, scoring dan katalog memakai guard tersebut.
- **Target:** Backend memutuskan berdasarkan role canonical serta resource scope; Panitia harus event-scoped dan tidak memperoleh hak admin.
- **Dampak:** Role legacy yang tidak ada pada target dapat mengakses operasi lintas event/finance/admin; besar dampak tiap route berbeda, belum diuji dengan akun nyata.
- **Rekomendasi:** Ganti allowlist global dengan permission per aksi/resource dan role canonical; catat intervensi administratif.
- **Test case:** Uji matrix negatif untuk TEAM/TIM_REKAP/EVENT_STAFF pada semua endpoint staff; uji cross-event dan data finance; pastikan hanya Admin/SA sesuai target yang lolos.

#### CR-03 — Next.js menjalankan authz/business logic terpisah dari Express

- **Prioritas:** P1
- **Status:** `CONFLICT`
- **Bukti:** [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md#nextjs-route-handlers); [auth.ts:155](../../auth.ts#L155); handler Juri [app/api/juri/score/route.ts:122](../../app/api/juri/score/route.ts#L122), [app/api/juri/score/route.ts:191](../../app/api/juri/score/route.ts#L191)
- **Kondisi aktual:** Route Next memakai session dan menjalankan query/mutasi Prisma serta checks sendiri; route domain yang sejenis juga ada di Express.
- **Target:** Express satu-satunya sumber authn/authz/business logic; Next hanya proxy/BFF tipis.
- **Dampak:** Role/session/policy berbeda menurut path atau proxy; satu frontend dapat memanggil handler berbeda dari ekspektasi konfigurasi.
- **Rekomendasi:** Tetapkan satu pemilik backend untuk setiap domain dan migrasikan Route Handlers menjadi proxy tipis atau hapus setelah review/approval produk.
- **Test case:** Kontrak API identik lintas route; deny/allow parity; direct access ke handler; integration test routing Nginx/dev proxy.

#### CR-04 — Organizer dapat mengubah harga tiket

- **Prioritas:** P1
- **Status:** `CONFLICT`
- **Bukti:** [server.cjs:6286](../../backend/server.cjs#L6286); input `categories[].price` dan helper owner pada route tersebut.
- **Kondisi aktual:** Owner Organizer lolos `requireAdminOrOwnedEvent`; request menerima `price`.
- **Target:** Organizer tidak mengubah harga tiket.
- **Dampak:** Pemilik event dapat mengubah harga melalui endpoint konfigurasi; konsekuensi transaksi/penjualan yang sudah ada belum diuji.
- **Rekomendasi:** Pisahkan konfigurasi yang boleh dikelola Organizer dari perubahan harga; tegakkan penolakan di backend dan catat intervensi admin bila perubahan harga perlu.
- **Test case:** Organizer owner mengubah kuota/status (jika disetujui) tetapi perubahan harga ditolak; Admin/SA sesuai policy dapat mengubah lewat alur auditable.

#### CR-05 — Batas Super Admin dan penghapusan khusus tidak lengkap

- **Prioritas:** P1
- **Status:** `PARTIAL`
- **Bukti:** [super-admin.cjs](../../backend/super-admin.cjs); user DELETE [server.cjs:5654](../../backend/server.cjs#L5654); DELETE katalog/format memakai `requireStaff`, misalnya [server.cjs:4996](../../backend/server.cjs#L4996), [server.cjs:6762](../../backend/server.cjs#L6762).
- **Kondisi aktual:** User delete memiliki pemeriksaan marker Super Admin, self-delete, target-role dan dependency blockers; tidak tampak reason, konfirmasi, re-auth, audit trail atau last-Super-Admin protection. Endpoint DELETE lain berada di bawah broad staff guard.
- **Target:** Admin tidak menghapus data; hanya Super Admin melakukan delete melalui prosedur khusus dengan alasan/konfirmasi/audit/dependency checks; Super Admin terakhir terlindungi.
- **Dampak:** Beberapa role staff dapat menjalankan penghapusan data tertentu; penghapusan akun khusus tidak memenuhi seluruh prosedur target.
- **Rekomendasi:** Inventarisasi tindakan destructive; deny Admin/legacy staff; buat prosedur Super Admin terpisah dengan konfirmasi, re-auth, reason, audit dan last-SA guard.
- **Test case:** Admin/TEAM/TIM_REKAP delete selalu ditolak; SA tanpa reason/confirmation/re-auth ditolak; dependensi dan last-SA race-condition dilindungi; seluruh hasil tercatat.

#### CR-06 — Status akun target dan karantina tidak tersedia

- **Prioritas:** P1
- **Status:** `CONFLICT`
- **Bukti:** [schema.prisma:18](../../prisma/schema.prisma#L18); [server.cjs:5609](../../backend/server.cjs#L5609); [server.cjs:315](../../backend/server.cjs#L315)
- **Kondisi aktual:** Enum `PENDING/ACTIVE/REJECTED`; status endpoint menerima `ACTIVE/REJECTED`.
- **Target:** `ACTIVE/INACTIVE/SUSPENDED/QUARANTINED`; inactive/suspended tidak boleh akses normal dan quarantined tidak boleh akses istimewa.
- **Dampak:** Lifecycle suspend/quarantine dan policy spesifik tidak dapat direpresentasikan atau diuji sebagaimana target.
- **Rekomendasi:** Setujui semantik status dan transisi terlebih dulu; baru rancang schema/API, auth invalidation dan audit.
- **Test case:** Status transition table; token lama ditolak pada request berikut; akun karantina tidak mendapat privilege; status tak dikenal gagal tertutup.

#### CR-07 — Pengangkatan Juri dan final score belum memenuhi prosedur target

- **Prioritas:** P1
- **Status:** `PARTIAL`
- **Bukti:** assignment routes [server.cjs:4803](../../backend/server.cjs#L4803), [server.cjs:4842](../../backend/server.cjs#L4842), [server.cjs:4910](../../backend/server.cjs#L4910); judge scoring [server.cjs:1419](../../backend/server.cjs#L1419), [server.cjs:1530](../../backend/server.cjs#L1530); [schema.prisma:348](../../prisma/schema.prisma#L348).
- **Kondisi aktual:** Event/category assignment dan checks Juri ada; assignment administration memakai broad staff role. Terdapat tier lock dan scoring mutation, tetapi bukti final-submit lock per Juri dan prosedur koreksi final beralasan/audited tidak lengkap.
- **Target:** Hanya Admin/SA mengelola Juri; Juri hanya event/kategori assigned; nilai final terkunci; koreksi khusus Admin/SA dengan alasan/audit.
- **Dampak:** TEAM/TIM_REKAP memperoleh jalur pengelolaan Juri; final-score immutability dan correction governance belum terbukti.
- **Rekomendasi:** Batasi assignment ke Admin/SA; definisikan lifecycle submit/final; buat koreksi khusus yang auditable tanpa overwrite tak terlacak.
- **Test case:** Organizer/Panitia/Juri/TEAM tak dapat assign Juri; Juri lintas kategori/event ditolak; final score tidak dapat diubah Juri; correction tanpa alasan/aktor authorized ditolak.

### P2

#### CR-08 — Permission `participant-config` hilang dan `score-edit` terlalu luas

- **Prioritas:** P2
- **Status:** `CONFLICT`
- **Bukti:** allowlist [server.cjs:386](../../backend/server.cjs#L386); tier/participant routes [server.cjs:5073](../../backend/server.cjs#L5073), [server.cjs:5107](../../backend/server.cjs#L5107), [server.cjs:5137](../../backend/server.cjs#L5137)
- **Kondisi aktual:** Hanya lima permission ditemukan; `score-edit` membuka beberapa perubahan konfigurasi participant.
- **Target:** Enam permission termasuk `participant-config`; `score-edit` tidak mewariskan `participant-config`.
- **Dampak:** Hak scoring dapat dipakai untuk mutasi data participant yang targetnya harus terpisah.
- **Rekomendasi:** Tambahkan izin granular setelah persetujuan desain dan map endpoint per permission; default deny bila izin tidak ada.
- **Test case:** Enam izin diuji secara terisolasi; score-edit-only tidak dapat mengubah tier/nomor/Grand Final; permission event lain tidak berlaku lintas event.

#### CR-09 — Existing Panitia terdaftar tidak dapat dipasangkan melalui staff-create

- **Prioritas:** P2
- **Status:** `CONFLICT`
- **Bukti:** [server.cjs:808](../../backend/server.cjs#L808); model [schema.prisma:267](../../prisma/schema.prisma#L267).
- **Kondisi aktual:** Route POST membuat user baru dan menolak jika email sudah terpakai; model memungkinkan satu user mempunyai assignment pada beberapa event.
- **Target:** Organizer menambahkan akun Panitia terdaftar ke eventnya; assignment tidak mengubah role utama.
- **Dampak:** Workflow multi-event dan penggunaan akun existing tidak terpenuhi melalui route tersebut.
- **Rekomendasi:** Pisahkan pembuatan akun dari assignment; assignment mengacu ke user existing dan verifikasi role/status.
- **Test case:** User existing dapat ditugaskan ke dua event dengan permission berbeda; duplikasi pasangan event/user ditolak; role utama tidak berubah.

#### CR-10 — Batas transaksi individual vs ringkasan keuangan Organizer belum konsisten

- **Prioritas:** P2
- **Status:** `PARTIAL`
- **Bukti:** payment proof [server.cjs:2961](../../backend/server.cjs#L2961); ticket summary/config [server.cjs:6230](../../backend/server.cjs#L6230); admin payments [server.cjs:6701](../../backend/server.cjs#L6701); [schema.prisma:463](../../prisma/schema.prisma#L463).
- **Kondisi aktual:** Owner/Panitia dapat mengakses sebagian detail bukti pembayaran sesuai handler; Organizer memiliki ticket aggregate, tetapi gross/fees/refunds/net summary tidak dapat diverifikasi.
- **Target:** Organizer hanya ringkasan event, bukan transaksi individual; finance aggregate mendefinisikan gross, biaya, refund, net.
- **Dampak:** Kemungkinan data individual terlalu luas dan ringkasan tidak cukup untuk rekonsiliasi; kondisi data aktual tidak diketahui.
- **Rekomendasi:** Tetapkan data class setiap route; batasi bukti transaksi; definisikan rumus ledger dan ringkasan setelah persetujuan produk.
- **Test case:** Organizer menerima aggregate sesuai definisi tanpa identitas/transaksi individual; Panitia hanya akses sesuai izin; refund/fee/net dihitung konsisten.

#### CR-11 — Detail event publik memerlukan review field disclosure

- **Prioritas:** P2
- **Status:** `PARTIAL`
- **Bukti:** [server.cjs:1927](../../backend/server.cjs#L1927); route response mengikutsertakan relasi `supportMessages` pada kode yang diperiksa.
- **Kondisi aktual:** Endpoint publik detail event mengembalikan data yang berpotensi berisi nama pembeli/pesan/registration ID.
- **Target:** Public endpoints hanya menampilkan data yang memang disetujui publik.
- **Dampak:** Potensi pengungkapan data personal bila relasi itu memuat data transaksi/pendaftar; persetujuan produk dan response runtime tidak diperiksa, jadi bukan kebocoran terkonfirmasi.
- **Rekomendasi:** Tinjau allowlist field publik dan hilangkan data personal/identifikasi bila tidak dibutuhkan.
- **Test case:** Snapshot response publik dengan data synthetic; pastikan pesan privat, nama pembeli, registration/payment identifiers tidak bocor.

#### CR-12 — Pengelolaan role dan audit perubahan belum tersedia

- **Prioritas:** P2
- **Status:** `MISSING`
- **Bukti:** Route inventory aktif tidak menunjukkan endpoint role change; user status route [server.cjs:5609](../../backend/server.cjs#L5609); model User [schema.prisma:91](../../prisma/schema.prisma#L91).
- **Kondisi aktual:** Ada create-user dengan role terbatas, status approval, dan delete; tidak ditemukan role-change workflow, old/new role history, reason, actor dan timestamp.
- **Target:** Perubahan role administratif resmi dengan audit lengkap; relasi historis dipertahankan.
- **Dampak:** Tidak ada jalur repository yang dapat membuktikan perubahan role terkontrol atau auditnya.
- **Rekomendasi:** Rancang lifecycle secara eksplisit sebelum implementasi; jangan gunakan create/delete untuk menyimulasikan perubahan role.
- **Test case:** Hanya aktor berwenang dapat mengubah; audit event lengkap dan immutable; request berikut memuat role baru; relasi historis tetap ada.

#### CR-13 — Pembagian route frontend/API berbeda antar Nginx dan dev proxy

- **Prioritas:** P2
- **Status:** `CONFLICT`
- **Bukti:** [rekapbaris.conf:155](../../deploy/nginx/rekapbaris.conf#L155), [rekapbaris.conf:219](../../deploy/nginx/rekapbaris.conf#L219), [dev-proxy.cjs:28](../../scripts/dev-proxy.cjs#L28), [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md#api-gaps-duplication-and-runtime-verification)
- **Kondisi aktual:** Beberapa auth/participant paths ke Next, API lain ke Express; dev exact auth routing berbeda; Express fallback Vite.
- **Target:** Next frontend tunggal; Express satu-satunya authz/business backend.
- **Dampak:** Endpoint yang sama dapat memakai auth/policy berbeda atau handler tidak terjangkau pada lingkungan tertentu.
- **Rekomendasi:** Tetapkan route map canonical, test Nginx/dev parity, lalu pindahkan frontend/backend sesuai persetujuan tanpa mengubah audit ini menjadi persetujuan migrasi.
- **Test case:** Automated route resolution map untuk semua paths; login/participant/scoring/webhook parity; pastikan tidak ada route Vite produksi yang tidak disengaja.

#### CR-14 — Bukti migrasi dan acceptance test belum tersedia di repository/runtime yang diperiksa

- **Prioritas:** P2
- **Status:** `UNVERIFIED`
- **Bukti:** Audit repository tidak mengakses database/runtime; test yang dibaca adalah helper/token-focused (`tests/roles.test.js`, `tests/super-admin.test.js`, `tests/shared-session-token.test.mjs`).
- **Kondisi aktual:** Tidak ada bukti bahwa database role telah dimigrasikan, backup diverifikasi, Migration Ledger diisi, dry run disetujui, atau API matrix lintas role diuji.
- **Target:** Dry Run → Review → Approval → Execute; backup, per-account ledger, idempotency, rekonsiliasi, dan acceptance suite.
- **Dampak:** Keadaan production dan kesiapan migrasi tidak bisa disimpulkan.
- **Rekomendasi:** Jangan jalankan migration; lakukan pemeriksaan read-only yang disetujui dan siapkan bukti dry-run sebelum meminta approval.
- **Test case:** Dry-run tanpa write; mapping ambiguity ke quarantine; backup restore drill; idempotency/reconciliation; explicit approval gate.

### P3

#### CR-15 — Integrasi seluruh role/resource belum dibuktikan dengan API acceptance tests

- **Prioritas:** P3
- **Status:** `UNVERIFIED`
- **Bukti:** Test yang ditinjau mencakup helper role/super-admin/token; tidak ditemukan suite yang membuktikan seluruh 105 Express dan 27 Next method handlers terhadap matrix target.
- **Kondisi aktual:** Tidak ada hasil test atau runtime request pada audit ini.
- **Target:** Acceptance test allow/deny per role, status, ownership, assignment, granular permission dan data scope.
- **Dampak:** Regresi lintas jalur dapat terlewat walau helper-level test lulus.
- **Rekomendasi:** Tambahkan suite setelah policy disetujui dan backend target ditetapkan.
- **Test case:** Data fixture untuk semua role/status; matrix 132 handler; negative cross-event/object-ID tests; session invalidation test.

## 18. Gap dan konflik terhadap desain target

1. Canonical roles dan `PENGUNJUNG` belum direpresentasikan sesuai target; alias legacy masih aktif.
2. Super Admin belum menjadi role dengan promosi/bootstrap/last-SA guard dan audit trail yang diwajibkan.
3. `TEAM`/`TIM_REKAP` mendapatkan akses global dari staff allowlist.
4. Status account tidak memiliki `INACTIVE`, `SUSPENDED`, `QUARANTINED`; tidak ada role-change process/audit yang ditemukan.
5. Panitia belum memiliki `participant-config`; `score-edit` memiliki cakupan berlebih; existing Panitia account tidak dapat dipakai pada route add-staff.
6. Juri assignment guard mencakup role legacy; final lock/correction procedure belum terbukti.
7. Organizer owner dapat mengubah harga tiket; batas ringkasan finance dan transaksi individual belum konsisten.
8. Next handlers memelihara otorisasi/business logic dan query Prisma sendiri; Express/Vite dan Next routing coexist.
9. Public event response memerlukan review data minimization; potensi data sensitif tidak dinyatakan sebagai kebocoran terkonfirmasi.
10. Tidak ada bukti yang mengesahkan database aktual, migration dry run, approval, ledger, backup, deployment atau role census.

## 19. Rekomendasi perbaikan berdasarkan prioritas

### P1 — sebelum perubahan perilaku/migrasi

1. Setujui definisi role/status canonical, hirarki Super Admin, account lifecycle, dan batas aksi destructive.
2. Buat pemetaan endpoint→policy target dan hilangkan akses global `TEAM`/`TIM_REKAP` secara terencana; pertahankan bukti dan jangan tebak status akun.
3. Kunci satu sumber authz/business logic (Express); tetapkan strategi Next sebagai frontend/BFF dan routing parity sebelum menghapus/memindah handler.
4. Tolak perubahan harga oleh Organizer; buat batas scope ticket config eksplisit.
5. Definisikan alur Super Admin (bootstrap, promotion, re-auth, confirmation, last-SA, audit) dan prosedur delete/correction.
6. Pisahkan assignment Juri dari global staff; definisikan final score submission dan correction dengan audit.

### P2 — setelah policy target disetujui

1. Tambahkan granular `participant-config` dengan deny-by-default dan route-specific mapping.
2. Ubah alur staff menjadi create account dan assign existing account yang terpisah; enforce uniqueness dan event scoping.
3. Tetapkan finance definitions/visibility, public-field allowlist, dan attachment/file ownership.
4. Rancang migration workflow Dry Run → Review → Approval → Execute, termasuk backup verification, per-account ledger, idempotency dan reconciliation.

### P3 — verifikasi/quality

1. Bangun API acceptance matrix untuk role/status/ownership/assignment/permission.
2. Uji perubahan role/status/permission pada sesi aktif, request berikutnya, cache, dan jalur Express/Next.
3. Pastikan route map Nginx/dev dan webhook provider sesuai deployment yang disetujui.

Rekomendasi ini bukan persetujuan implementasi atau migration.

## 20. Acceptance Criteria

- Tepat enam canonical account roles; visitor hanya anonim; satu canonical role/account.
- Status account terpisah dan mendukung empat status target dengan deny policy.
- Super Admin hanya dapat dibuat/dipromosikan lewat prosedur khusus; Admin tidak dapat membuat Admin; last-Super-Admin protected.
- Setiap perubahan role/status mencatat before/after, reason, actor, timestamp; berlaku request berikutnya.
- Tidak ada `TEAM`/`TIM_REKAP` global allowlist dan tidak ada hak Panitia di luar event assignment.
- Keenam permission Panitia terpisah; score-edit-only tidak mengizinkan participant-config; revocation efektif pada request berikut.
- Juri hanya akses event/category assigned; final score locked; koreksi khusus beralasan dan audited.
- Organizer hanya event-owned; tidak dapat mengangkat Juri, mengubah scoring inti atau harga tiket; finance view hanya summary sesuai definisi.
- Admin tidak dapat menghapus data; Super Admin delete harus menjalankan dependency/reason/confirmation/audit controls.
- Express satu-satunya otoritas; Next Route Handlers tidak menduplikasi authz/business logic; Nginx/dev routing teruji konsisten.
- Public endpoints mengembalikan field allowlisted; private data/files memerlukan owner/assignment/permission yang sesuai.
- Migration mengikuti Dry Run → Review → Approval → Execute; backup diverifikasi, ambiguity di-karantina, ledger per akun, idempotency dan reconciliation; tidak ada execute sebelum approval.
- Automated allow/deny integration tests meliputi seluruh endpoint aktif dan regression tests untuk sesi/token lama.

## 21. Rekomendasi urutan implementasi

1. **Keputusan desain:** selesaikan pertanyaan terbuka Bagian 23, terutama definisi role, Super Admin, status, dan destructive operations.
2. **Evidence inventory:** validasi route aktif/deployment, caller, role census, data relationships dan backup melalui akses read-only yang disetujui.
3. **Policy specification:** kunci endpoint-by-endpoint allow/deny dan resource scope sebelum coding.
4. **Dry run only:** mapping akun/relasi/ownership/assignment dengan evidence; hasil ambigu dikarantina, tidak ditebak.
5. **Review dan explicit approval:** review per-account ledger, rekonsiliasi, rollback/restore evidence dan test plan.
6. **Implementasi terpisah:** setelah approval, lakukan perubahan authz, session, API ownership dan frontend routing sebagai change set terkontrol.
7. **Migration execute dan reconciliation:** hanya dengan persetujuan eksplisit, verified backup dan monitoring; audit ini tidak melaksanakan tahap tersebut.

## 22. Hal yang belum dapat diverifikasi

- Database produksi/staging, role/status user aktual, duplicate/ambiguous account, ownership dan assignment aktual.
- Migrasi mana yang sudah dieksekusi; status backup dan restore; migration ledger; rekonsiliasi data.
- Deployment aktif, Nginx config yang benar-benar diload, dev proxy yang digunakan, frontend yang dihidangkan, route reachability.
- Secret, environment variable, OAuth/provider, signing keys, internal scoring token, webhook URL/provider callback.
- Perilaku request runtime untuk auth/status/role/version/cache/session, revocation permission, upload/file responses dan payment.
- Seluruh response payload publik dan klasifikasi privacy data yang telah disetujui produk.
- Rumus gross, fees/deductions, refunds dan net income; transaksi dan payment status aktual.
- Idempotency, concurrency, race conditions, rate limiting, dan security controls melalui test/API penetration.
- Apakah endpoint legacy root `routes/` atau Next paths dipanggil oleh proses/deployment alternatif; tidak ditemukan mounting pada entrypoint aktif yang ditinjau.
- Cakupan test/build/runtime: tidak dijalankan, sehingga hasilnya bukan `PASS` atau `FAIL`.

## 23. Kesimpulan dan keputusan yang masih membutuhkan persetujuan pengguna

**Kesimpulan:** repository statis menunjukkan konflik material dengan target canonical role/permission dan arsitektur, ditambah beberapa kontrol yang sudah ada tetapi belum cukup untuk menyatakan end-to-end compliant. Prioritas teratas adalah role global legacy, Next/Express policy duplication, harga tiket yang dapat diubah Organizer, lifecycle/Super Admin controls, serta permission Juri/Panitia. Tidak ada klaim tentang kondisi database produksi atau exploitability yang belum diuji.

Sebelum implementasi, pemilik produk perlu mengonfirmasi:

1. Mapping bukti untuk setiap role legacy (`TEAM`, `TIM_REKAP`, `EVENT_STAFF`, `PENYELENGGARA`, `PARTICIPANT`, `PESERTA`, `DEWAN_JURI`) dan aturan quarantine untuk akun ambigu.
2. Apakah Super Admin disimpan sebagai role tersendiri, bagaimana bootstrap pertama dilakukan, serta siapa yang boleh memulai prosedur promosi dan emergency recovery.
3. Daftar tindakan yang masuk destructive operation (termasuk katalog, scoring format, user, event, registration, payment) dan kewenangan khusus untuk masing-masing.
4. Definisi per-field finance summary untuk Organizer dan data transaksi/file yang boleh dibaca Organizer/Panitia.
5. Field event/participant/support messages yang disetujui untuk publik.
6. Apakah beberapa divisi diperbolehkan untuk akun Panitia yang sama dalam event yang sama.
7. Arti final submission pada scoring dan siapa yang dapat mengoreksi setelah final, termasuk alasan dan audit retention.
8. Kontrak API mana yang menjadi canonical selama transisi Next.js/Express dan waktu cutover.

Audit ini **read-only**. Tidak ada implementasi yang dilakukan, dan tidak ada kode aplikasi, schema, migration, konfigurasi, database, atau data pengguna yang diubah. Dokumen ini bukan persetujuan migration atau perubahan hak akses.
