# Canonical Role & Database Relationship Audit — Rekap Baris

> **Jenis:** audit teknis statis read-only.  
> **Target desain:** enam canonical account roles `SUPER_ADMIN`, `ADMIN`, `ORGANIZER`, `PANITIA`, `JURI`, `PESERTA`; satu role canonical per akun; assignment event tidak mengubah role; Panitia dapat memiliki beberapa assignment event/divisi; Visitor anonim; Express satu-satunya sumber authn/authz/business logic.  
> **Batas:** audit ini membaca repository lokal, bukan database production. Tidak ada source, schema, migration, konfigurasi, database, atau data pengguna yang diubah. Tidak ada query DB, build, test, seed, atau migration yang dijalankan.

## 1. Executive Summary

Repository saat ini belum merepresentasikan desain canonical secara lengkap. `User.role` adalah satu field enum pada setiap record User, tetapi enum memiliki sembilan nilai legacy dan tidak memiliki `SUPER_ADMIN`, `PANITIA`, atau role `PENGUNJUNG`. Super Admin ditentukan melalui marker username/email, bukan role database. Role status akun pun hanya `PENDING`, `ACTIVE`, `REJECTED`. Beberapa middleware masih memberikan hak staff global kepada `TEAM` dan `TIM_REKAP`.

Relasi domain memberi fondasi yang berguna, tetapi beberapa batas penting hanya ditegakkan pada aplikasi dan tidak dikunci oleh foreign key komposit: Event menyimpan `organizerId`; Panitia menggunakan `EventStaffAccess`; Juri menggunakan `JudgeAssignment`; peserta menggunakan `EventRegistration`. Satu User dapat memiliki banyak assignment Panitia/Juri lintas event karena relasi satu-ke-banyak dan unique key membatasi pasangan event-user/judge; assignment sendiri tidak mengubah field `User.role`. Akan tetapi:

- `EventStaffAccess.eventId` dan `userId` nullable; `division` hanya satu string per pasangan event/user; pasangan event/user hanya boleh muncul satu kali.
- Tidak ditemukan SQL migration yang membuat `EventStaffAccess`, walaupun model itu ada pada schema Prisma. Apakah tabel tersebut ada pada database mana pun **UNVERIFIED**.
- Assignment Juri mengikat satu user-event dan menyimpan kategori dalam array string tanpa FK kategori.
- Migration historis `20261022234803` secara eksplisit memperingatkan dan menghapus `JudgeAssignment` serta `CompetitionScore.judgeId`; migration `20261112100000` membangun ulang tabel dan kolom tanpa backfill yang tampak pada file migration tersebut. Jika migration pertama pernah diterapkan pada data berisi assignment/score, provenance terdahulu tidak dipertahankan oleh operasi yang terlihat. Status penerapan dan data aktual tidak diketahui.
- `Event.organizerId` required dengan `ON DELETE CASCADE` dari User ke Event; Event kemudian memiliki cascade ke banyak data event. Endpoint hapus akun saat ini mencoba memindahkan event Organizer ke aktor sebelum menghapus User, tetapi aturan cascade DB tetap berisiko untuk jalur lain atau penghapusan di luar endpoint.
- Legacy `Participant`/`Score` dan jalur baru `EventRegistration`/`CompetitionScore` hidup berdampingan. Field `eventId`, registration/participant, criterion, dan judge pada skor memiliki foreign key terpisah, bukan constraint yang memastikan semuanya menunjuk event yang sama.
- Tidak ada model audit perubahan role/status. `ScoringAuditLog` bukan audit umum; beberapa field relasinya tidak ber-FK dan tidak ada jaminan append-only di schema.

**Temuan prioritas:** P0: **0**, P1: **4**, P2: **9**, P3: **1**. P1 mencakup staff role global noncanonical, migration history yang secara eksplisit menghapus atribusi/assignment Juri, ketiadaan migration `EventStaffAccess`, dan jalur cascade event saat menghapus user pada tingkat relasi schema. Temuan bukan klaim bahwa kerusakan data terjadi di production.

## 2. Scope dan Batas Bukti

### Cakupan yang diperiksa

- [schema.prisma](../../prisma/schema.prisma): enum dan model User/Event/registration/assignment/scoring/payment/transaction/session.
- Seluruh SQL migration yang tersedia di `prisma/migrations/`, dengan fokus pada role, foreign keys, indexes, assignment Juri, scoring, dan identitas pembayaran.
- Middleware dan route relevan di [backend/server.cjs](../../backend/server.cjs), [backend/roles.cjs](../../backend/roles.cjs), [backend/super-admin.cjs](../../backend/super-admin.cjs), serta [backend/account-policy.cjs](../../backend/account-policy.cjs).
- Jalur NextAuth dan Route Handler terkait role/scoring, serta audit/desain canonical yang sudah ada.
- Inventaris method/path Express/Next yang sudah dicatat pada [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md) dan target pada [CANONICAL_ROLE_DESIGN.md](../design/CANONICAL_ROLE_DESIGN.md).

### Definisi bukti

- **Source fact:** terlihat langsung pada schema, migration, atau handler.
- **Risk:** konsekuensi yang mungkin terjadi berdasarkan definisi relasi/alur; tidak menyatakan kondisi runtime.
- **UNVERIFIED:** membutuhkan introspeksi database/environment/runtime yang tidak dilakukan.
- Nomor baris menunjuk isi repository lokal yang dibaca. Ketidakadaan tabel dalam file migrations dinyatakan sebagai hasil pencarian semua file `migration.sql` yang tersedia, bukan klaim tabel tidak ada pada production.

### Yang tidak dilakukan

Tidak ada koneksi/query database, inspeksi database production, akses backup/log/environment, request runtime, migration, seed, build, test, ataupun perubahan repository selain dokumen audit baru ini. Audit tidak menetapkan jumlah akun, jumlah assignment, kualitas data, migration yang telah diterapkan, atau deployment yang aktif.

## 3. Inventaris Model Database

### 3.1 Ringkasan model dan relasi identitas

| Model | Primary key dan field penting | Foreign key / cardinality / nullable | Unique dan index relevan | OnDelete / OnUpdate dari source | Risiko dan bukti |
|---|---|---|---|---|---|
| `User` | `id String @id @default(cuid())`; `role UserRole @default(PARTICIPANT)`; `status UserStatus @default(PENDING)`; `authVersion`; email/username/phone/provider IDs; approval fields. | Self-reference `approvedById String?`; one-to-many ke Event, EventStaffAccess, EventRegistration, JudgeAssignment, scores, payments, orders, sessions, dan account-provider records. | `username`, `email`, `googleId`, `phone`, reset token unique; juga `@@unique([email, role])`; `@@index([status, role])`. [schema.prisma:91](../../prisma/schema.prisma#L91)–[schema.prisma:138](../../prisma/schema.prisma#L138) | `approvedById` `SetNull`; detail FK lainnya pada tabel terkait. SQL awal umumnya `ON UPDATE CASCADE`. | Satu row User menyimpan satu enum role, tetapi identitas email/role constraint pernah berubah di migration. Tidak ada role-history relation. |
| `Account` / `Session` | UUID id; provider account, token/session token, expiry. | `Account.userId` required; `Session.userId` required; masing-masing banyak-ke-satu User. [schema.prisma:693](../../prisma/schema.prisma#L693)–[schema.prisma:720](../../prisma/schema.prisma#L720) | Provider+providerAccountId unique; sessionToken unique; index userId. | `User` delete cascades ke Account dan Session; update cascade. | Menghapus User menghapus linked auth accounts/sessions; ini tidak sama dengan mencabut sesi tanpa kehilangan relasi historis lain. |
| `Event` | CUID id; `organizerId String` required; status; scoring config; event metadata. | Required `organizerId -> User.id`; one-to-many registrasi, staff, scoring, Juri, payment, ticket, schedule, criteria. [schema.prisma:141](../../prisma/schema.prisma#L141)–[schema.prisma:189](../../prisma/schema.prisma#L189) | Optional unique title; index status+startsAt, organizerId, isCompleted. | Organizer User delete: `Cascade`; event delete cascades ke banyak child; update cascade. | Role/status User tidak divalidasi oleh FK. Penghapusan Organizer di level DB dapat menghapus event dan child. |
| `EventRegistration` | CUID id; eventId required; userId optional; participant/team/contact/status; scoring metadata; receipt/file keys. | `eventId -> Event` required; `userId -> User` nullable; one-to-many payment, CompetitionScore, roster, voice notes; one-to-one re-registration record. [schema.prisma:224](../../prisma/schema.prisma#L224)–[schema.prisma:264](../../prisma/schema.prisma#L264) | Unique `(eventId, scoringTierId, scoringNumber)`; unique QR/receipt tokens; indexes `(eventId,status)`, `(eventId,userId)`, `(userId,createdAt)`. | Event delete: `Cascade`; User delete: `SetNull`; update cascade. | Registrasi tetap ada saat User delete tetapi link ke identitas hilang. Tidak ada unique `(eventId,userId)`; satu User dapat beberapa registrasi pada event yang sama. |
| `EventStaffAccess` | CUID id; nullable `eventId`, nullable `userId`; `division String`; `permissions String[]`. | Masing-masing FK optional ke Event/User, relasi one-to-many. [schema.prisma:267](../../prisma/schema.prisma#L267)–[schema.prisma:281](../../prisma/schema.prisma#L281) | Unique `(eventId,userId)`; index userId dan `(eventId,division)`. | Event/User delete `Cascade`; update default Prisma/SQL cascade jika FK dibuat. | Null boleh membuat akses tidak terikat; unique gabungan tidak mencegah duplikasi row dengan NULL pada PostgreSQL. Hanya satu division per user-event; tidak mendukung beberapa row assignment/division pada event yang sama. Tidak ditemukan migration SQL pembentuk tabel. |
| `JudgeAssignment` | UUID id; `eventId`, `judgeId` required; `assignedCategories String[]`; createdAt. | Required Event dan User; satu event-user per row. [schema.prisma:348](../../prisma/schema.prisma#L348)–[schema.prisma:359](../../prisma/schema.prisma#L359) | Unique `(eventId,judgeId)`; index judgeId. | Event/User delete `Cascade`; update cascade. | Penghapusan User/Event menghapus assignment. Kategori berupa string, tidak direferensikan dengan FK; konsistensi bergantung app/config. |
| `Participant` (legacy scoring) | UUID id; eventId required; teamName/category/number/status. | Event required; scores one-to-many; tidak ada User FK. [schema.prisma:585](../../prisma/schema.prisma#L585)–[schema.prisma:598](../../prisma/schema.prisma#L598) | Unique `(eventId,number)`; index `(eventId,category)`. | Event delete `Cascade`; update cascade. | Tidak ada relasi ke User/EventRegistration; identitas “participant” hanya data regu/event. Tidak dapat memastikan pemetaan historis ke akun dari model ini saja. |
| `Score` (legacy scoring) | UUID id; eventId, participantId, judgeId required; nilai/criteria/timestamps. | Event, Participant, User (Judge) masing-masing required; tiga FK terpisah. [schema.prisma:600](../../prisma/schema.prisma#L600)–[schema.prisma:625](../../prisma/schema.prisma#L625) | Unique `(participantId,judgeId)`; index eventId. | Event/Participant delete `Cascade`; User judge delete `Restrict`; update cascade. | Tidak ada FK yang memastikan `participant.eventId == Score.eventId`, dan tidak ada JudgeAssignment FK. Judge deletion tertahan; assignment revocation tidak otomatis memengaruhi score. |
| `CompetitionScore` | CUID id; eventId, registrationId, criterionId required; judgeId nullable; judgeLabel/value/zeroReason. | Event, registration, criterion required; User judge nullable. [schema.prisma:372](../../prisma/schema.prisma#L372)–[schema.prisma:392](../../prisma/schema.prisma#L392) | Unique `(registrationId,criterionId,judgeLabel)` dan `(registrationId,criterionId,judgeId)`; indexes `(eventId,registrationId)` and `(eventId,criterionId)`. | Event/registration delete `Cascade`; criterion delete `Restrict`; User judge delete `SetNull`; update cascade. | FKs independen tidak memastikan event pada score cocok dengan event registration dan criterion; deleting judge preserves row but nulls attribution ID, leaving label. |
| `ScoringAuditLog` | CUID id; eventId required with default `""`; tier/registration/criterion/actor IDs, actor snapshots, field, before/after JSON, createdAt. | Tidak ada Prisma relation/FK ke Event, Registration, Criterion, atau User. [schema.prisma:394](../../prisma/schema.prisma#L394)–[schema.prisma:410](../../prisma/schema.prisma#L410) | Index event+tier+time and event+registration+time. | No referential actions in schema. | Bisa menyimpan ID orphan/tidak konsisten; tidak ada constraint append-only atau uniqueness untuk audit event. |
| `JudgeVoiceNote` | CUID id; eventId/registrationId required; judgeId optional; judgeName/label/categoryLabel/fileKey/expiry. | Event and registration required; User judge optional. [schema.prisma:412](../../prisma/schema.prisma#L412)–[schema.prisma:431](../../prisma/schema.prisma#L431) | Unique fileKey; indexes registration+createdAt, expiresAt. | Event/registration delete `Cascade`; User judge delete `SetNull`; update cascade. | Historis voice note pada akun Juri yang dihapus mempertahankan label tetapi kehilangan judgeId. |
| `Payment` | CUID id; orderId required unique; userId/eventId/registrationId nullable; type/status/amount/buyer snapshot. | User, Event, EventRegistration, Product, Variant, TicketCategory optional; schedule optional with Restrict; merchOrder optional unique. [schema.prisma:463](../../prisma/schema.prisma#L463)–[schema.prisma:505](../../prisma/schema.prisma#L505) | orderId unique; indexes user/time, type/status, event/category/status, event/type/status/registrationId. | User/Event/registration/product/variant/category/merchOrder delete `SetNull`; schedule delete `Restrict`; update cascade. | `orderId` tidak didefinisikan sebagai relation ke `Order`/`Transaction` pada model. User/event/registration associations dapat diputus dengan SetNull; DB tidak mengikat payment ke event yang sama dengan registration. |
| `Order` / `Transaction` | UUID IDs; userId nullable; buyer snapshots; total/amount/status; Transaction.orderId nullable. | User optional; Transaction.order optional; Order has items and transactions. [schema.prisma:627](../../prisma/schema.prisma#L627)–[schema.prisma:681](../../prisma/schema.prisma#L681) | Index `(userId,createdAt)`, transaction orderId index. | User delete `SetNull`; order delete cascades items, sets transaction.order null; update cascade. | Mempertahankan pembelian tanpa akun lewat snapshot tetapi kehilangan kaitan identitas User ketika null. |
| `MerchOrder` | CUID id; `userId` required, product required, variant nullable, status. | Required User/Product; optional Variant; one-to-one Payment. [schema.prisma:535](../../prisma/schema.prisma#L535)–[schema.prisma:550](../../prisma/schema.prisma#L550) | Index status/time and user/time. | User/Product delete `Restrict`; variant delete `SetNull`; update cascade. | User tidak dapat dihapus bila merch order masih terkait; menghindari cascade tetapi dapat menghambat penghapusan yang sah. |

### 3.2 Foreign key dan relasi historis

SQL initial migration menegaskan Event organizer, registration, scoring, Juri, payment, order, dan account constraints; referensi utama terdapat pada [migration 20261022211813:326](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L326)–[migration 20261022211813:395](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L395). SQL migration Juri terbaru yang diperiksa menunjukkan assignment FK cascade dan score judge FK set-null: [migration 20261112100000:25](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L25)–[migration 20261112100000:52](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L52).

Pada tabel mana pun, FK individual tidak otomatis menegakkan invariant lintas beberapa relasi (contoh: registration dan criterion pada score harus satu event). Keberadaan row yang melanggar invariant tersebut belum diperiksa.

## 4. Inventaris Role dan Enum

### 4.1 Role pada model akun

- Field role disimpan langsung sebagai scalar `User.role UserRole`, bukan tabel role/assignment role. Satu record User secara teknis hanya dapat menyimpan satu nilai enum pada satu waktu. [schema.prisma:91](../../prisma/schema.prisma#L91)–[schema.prisma:138](../../prisma/schema.prisma#L138)
- Default schema adalah `PARTICIPANT`; initial SQL juga memakai default `PARTICIPANT`. [schema.prisma:116](../../prisma/schema.prisma#L116), [migration 20261022211813:20](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L20)
- Tidak ada tabel roles atau join table roles-per-user dalam schema yang diperiksa.
- Constraint email saat ini lebih ketat: field `email` bersifat `@unique` dan terdapat juga `@@unique([email,role])`. [schema.prisma:96](../../prisma/schema.prisma#L96), [schema.prisma:137](../../prisma/schema.prisma#L137)
- Migration `20261027000000` menghapus unique email dan membuat unique `(email,role)`, yang pada saat itu memungkinkan email yang sama untuk role berbeda: [migration.sql:1](../../prisma/migrations/20261027000000_user_email_role_unique/migration.sql#L1). Migration `20261105090000` kemudian membuat kembali unique index `User_email_key`: [migration.sql:220](../../prisma/migrations/20261105090000_integrate_sadur_and_next_auth/migration.sql#L220). Dengan demikian kebijakan “akun terpisah untuk role berbeda” membutuhkan identitas email yang unik di schema/migration yang berjalan saat ini; model pemetaan satu orang ke beberapa akun dan aturan identitas/email harus ditetapkan secara eksplisit. Tidak ada bukti bahwa database aktual cocok dengan migration terakhir.

### 4.2 Nilai role dan kecocokan canonical

Schema enum aktif memuat `ADMIN`, `TEAM`, `EVENT_STAFF`, `ORGANIZER`, `PARTICIPANT`, `PESERTA`, `PENYELENGGARA`, `DEWAN_JURI`, `TIM_REKAP`. [schema.prisma:11](../../prisma/schema.prisma#L11)–[schema.prisma:21](../../prisma/schema.prisma#L21)

| Canonical target | Representasi sekarang | Gap |
|---|---|---|
| `SUPER_ADMIN` | Tidak ada enum value; helper mencocokkan username khusus atau `SUPER_ADMIN_EMAIL`. [super-admin.cjs:1](../../backend/super-admin.cjs#L1) | Bukan role database dan bukan identitas canonical yang dikontrol oleh enum. |
| `ADMIN` | `ADMIN` | Ada, namun broad staff middleware juga memasukkan legacy roles. |
| `ORGANIZER` | `ORGANIZER`, alias `PENYELENGGARA` | Alias diterima hanya helper/route tertentu; tidak semua literal check identik. |
| `PANITIA` | `EVENT_STAFF`, serta `TEAM`/`TIM_REKAP` yang juga dianggap staff global | `EVENT_STAFF` assignment-scoped pada sebagian route; TEAM/TIM_REKAP tidak setara dan diberi akses global oleh allowlist. |
| `JURI` | `DEWAN_JURI`; `JURI` legacy pernah dikonversi; `JUDGE` sangat historis | Mapping tidak lengkap untuk `JUDGE`; database state unknown. |
| `PESERTA` | `PARTICIPANT` dan `PESERTA` | Literal role checks berbeda; route Express utama menerima `PARTICIPANT`. |
| Visitor | Tidak ada role DB | Sejalan sebagai anonymous concept; public endpoint disclosure tetap perlu pemeriksaan terpisah. |

### 4.3 Perubahan role dan status melalui API

- Registrasi/login schema Express menerima subset `PARTICIPANT`, `ORGANIZER`, `DEWAN_JURI`; default peserta adalah `PARTICIPANT`. [server.cjs:482](../../backend/server.cjs#L482)–[server.cjs:489](../../backend/server.cjs#L489), [server.cjs:496](../../backend/server.cjs#L496)
- Admin user creation juga memakai schema yang sama, membatasi role tersebut; route dijaga `requireStaff`, bukan Super Admin khusus. [server.cjs:5522](../../backend/server.cjs#L5522)
- Endpoint status menerima `ACTIVE`/`REJECTED`, bukan perubahan role; melakukan update status dan `approvedById`. [server.cjs:5609](../../backend/server.cjs#L5609)–[server.cjs:5627](../../backend/server.cjs#L5627)
- Dalam API aktif yang diinventarisasi, tidak ditemukan endpoint perubahan role terpisah. Tidak ada role-change audit model. Perubahan manual di DB atau tooling operator di luar source tidak diperiksa.
- Express `requireAuth` membaca ulang User dari DB setiap request dan memeriksa `ACTIVE` serta `authVersion`; ini mendukung perubahan status/token version pada request berikutnya, bukan bukti proses role change tersedia. [server.cjs:315](../../backend/server.cjs#L315)–[server.cjs:330](../../backend/server.cjs#L330)
- `UserStatus` hanya `PENDING`, `ACTIVE`, `REJECTED`; `ApprovalStatus` terpisah tetapi juga PENDING/APPROVED/REJECTED. Status `INACTIVE`, `SUSPENDED`, `QUARANTINED` tidak ada. [schema.prisma:18](../../prisma/schema.prisma#L18)–[schema.prisma:35](../../prisma/schema.prisma#L35)

## 5. Relasi Organizer

### Kondisi aktual

- `Event.organizerId` required dan menunjuk `User.id`; index pada `organizerId` mendukung lookup owner. [schema.prisma:141](../../prisma/schema.prisma#L141), [schema.prisma:188](../../prisma/schema.prisma#L188)
- Event baru dibuat dengan `organizerId: req.user.id`; route memeriksa role Organizer atau staff. [server.cjs:2100](../../backend/server.cjs#L2100)–[server.cjs:2148](../../backend/server.cjs#L2148)
- Update event memuat event yang diminta lalu menolak jika Organizer bukan pemilik; daftar event Organizer difilter dengan `organizerId`. [server.cjs:2159](../../backend/server.cjs#L2159)–[server.cjs:2205](../../backend/server.cjs#L2205), [server.cjs:5706](../../backend/server.cjs#L5706)
- Helper `requireStaffOrOwnedEvent` memeriksa owner untuk Organizer. Namun legacy staff dapat bypass ownership; `isOrganizerRole` menerima `ORGANIZER`/`PENYELENGGARA`. [server.cjs:332](../../backend/server.cjs#L332)–[server.cjs:368](../../backend/server.cjs#L368), [roles.cjs:1](../../backend/roles.cjs#L1)
- FK `Event.organizerId -> User.id` menggunakan `ON DELETE CASCADE` dan `ON UPDATE CASCADE`. [migration.sql:326](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L326)
- Perubahan role/status tidak mengubah FK ownership secara otomatis. Status non-ACTIVE ditolak oleh Express auth middleware pada request authenticated berikutnya, tetapi tidak memindahkan ownership; assignment/status actual tidak diperiksa.
- User delete route Super Admin mencoba memindahkan event milik target ke akun aktor di dalam transaksi sebelum menghapus User. [server.cjs:5654](../../backend/server.cjs#L5654)–[server.cjs:5700](../../backend/server.cjs#L5700). Ini kontrol satu jalur aplikasi, bukan penghapusan risiko cascade dari schema atau semua jalur.

### Kesenjangan / rekomendasi

Canonical Organizer membutuhkan owner check terhadap `Event.organizerId` pada setiap endpoint dan child resource. Pastikan perubahan role tidak menyamakan kepemilikan dengan assignment. Untuk transfer owner, gunakan proses eksplisit, audit trail, pemeriksaan event aktif dan transaksi—jangan mengandalkan User delete cascade.

**Risiko:** direct deletion cascade dapat menghapus Event dan children. **Belum diketahui:** event mana yang ada, apakah Owner status/role bertentangan, dan apakah migration/FK tersebut terpasang.

## 6. Relasi Panitia

### Kondisi aktual

- `EventStaffAccess` menyimpan nullable `eventId`/`userId`, satu `division String`, dan `permissions String[]`; unique `(eventId,userId)`. [schema.prisma:267](../../prisma/schema.prisma#L267)–[schema.prisma:280](../../prisma/schema.prisma#L280)
- Satu user dapat memiliki assignment pada beberapa event karena unique key hanya pasangan event/user. Namun satu pasangan user-event tidak dapat mempunyai beberapa rows untuk merepresentasikan beberapa assignment/divisi.
- Divisi preset saat ini `REGISTRATION_DESK`, `SCORING`, `TICKET_GATE`, `CUSTOM`; permission allowlist hanya `registrations`, `registration-scanner`, `score-edit`, `leaderboard`, `ticket-scanner`. `participant-config` belum ada. [server.cjs:386](../../backend/server.cjs#L386)–[server.cjs:406](../../backend/server.cjs#L406)
- Staff create route membuat akun baru dengan role `EVENT_STAFF`; bila email sudah dipakai, menolak, jadi bukan alur assign akun existing. Permission dibaca dari `EventStaffAccess` per event. [server.cjs:808](../../backend/server.cjs#L808)–[server.cjs:850](../../backend/server.cjs#L850)
- PATCH/DELETE memakai `accessId` dan `eventId` bersama. DELETE menghapus row assignment secara fisik; tidak terlihat audit/revocation history pada route tersebut. [server.cjs:852](../../backend/server.cjs#L852)–[server.cjs:875](../../backend/server.cjs#L875)
- Helper izin mencari pasangan `userId`+`eventId`+permission; pada jalur yang memakai helper, permission tidak diwariskan otomatis ke event lain. [server.cjs:341](../../backend/server.cjs#L341)–[server.cjs:410](../../backend/server.cjs#L410)
- `requireStaff` tetap memberikan akses global kepada `ADMIN`, `TEAM`, `TIM_REKAP`, tanpa assignment; beberapa route scanning/admin menerima kategori akses ini. [roles.cjs:1](../../backend/roles.cjs#L1)
- Pemeriksaan semua endpoint untuk kemungkinan bypass lintas event perlu mengacu ke route inventory dan diuji API. Sumber statis menunjukkan sebagian route custom melakukan scope/filter tetapi tidak membuktikan konsistensi menyeluruh.

### Schema/migration dan kesenjangan target

Pencarian seluruh `prisma/migrations/**/*.sql` tidak menemukan deklarasi `CREATE TABLE`, alter, atau FK `EventStaffAccess`, sementara model ada di `schema.prisma`. Ini adalah **ketidakcocokan repository schema/migration yang terkonfirmasi secara statis**. Apakah database memiliki tabel hasil migration yang tidak tercatat/hasil proses lain adalah `UNVERIFIED`.

Target yang disetujui mengizinkan Panitia memiliki beberapa event dan beberapa divisi. Model sekarang memungkinkan multi-event, tetapi representasi hanya menyimpan satu `division` per event-user; beberapa permission bisa berada dalam satu row, namun beberapa divisi untuk event yang sama tidak dapat dibedakan sebagai beberapa assignment. Null FKs juga memungkinkan row tidak terikat secara referensial bila database mengikuti schema.

### Rekomendasi

Jangan menambah tabel role baru. Pastikan satu relasi assignment tetap event-scoped, non-null untuk assignment operasional, unik sesuai granularitas assignment yang disetujui, dan memiliki histori revoke yang mempertahankan audit. Jika beberapa divisi per event harus didukung, desain cardinality assignment/division bersama pemilik sistem sebelum perubahan schema. Database production dan row actual tidak diperiksa.

## 7. Relasi Juri

### Kondisi aktual

- `JudgeAssignment` memiliki required `eventId`, `judgeId`, array kategori string, unique `(eventId,judgeId)`, index `judgeId`; FK cascade ke Event/User. [schema.prisma:348](../../prisma/schema.prisma#L348)–[schema.prisma:359](../../prisma/schema.prisma#L359)
- Model mengizinkan satu akun Juri ditugaskan ke banyak event; dalam satu event hanya satu assignment row per Juri, dengan beberapa kategori disimpan dalam array.
- Route assignment memvalidasi user role `DEWAN_JURI`, `ACTIVE`, approved/verified serta kategori terhadap konfigurasi event. Kewenangan route tetap `requireStaff`, yang juga menerima `TEAM`/`TIM_REKAP`. [server.cjs:4803](../../backend/server.cjs#L4803)–[server.cjs:4900](../../backend/server.cjs#L4900)
- Bulk assignment melakukan `deleteMany` seluruh assignment event lalu `createMany` assignment baru dalam transaksi. Route single assignment memakai upsert. Tidak ditemukan audit histori assignment/revoke yang mempertahankan nilai kategori lama.
- `CompetitionScore.judgeId` nullable FK User `SetNull`; `judgeLabel` menyimpan attribution snapshot. `Score.judgeId` required dengan FK `Restrict`. [schema.prisma:372](../../prisma/schema.prisma#L372)–[schema.prisma:391](../../prisma/schema.prisma#L391), [schema.prisma:600](../../prisma/schema.prisma#L600)–[schema.prisma:625](../../prisma/schema.prisma#L625)
- Score tidak memiliki FK ke `JudgeAssignment`; assignment dicabut tidak menghapus/menyetel score. Ini mempertahankan score row tetapi backend perlu memisahkan akses saat ini dari atribusi historis.
- SQL migration terbaru menciptakan ulang assignment dan menambahkan `CompetitionScore.judgeId` nullable, tanpa backfill assignment atau score attribution yang tampak pada file. [migration.sql:25](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L25)–[migration.sql:52](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L52)
- Skor Juri Express memeriksa role, event, registration, assignment dan kategori di konteks scoring. [server.cjs:1229](../../backend/server.cjs#L1229)–[server.cjs:1415](../../backend/server.cjs#L1415). Next handlers juga memiliki jalur scoring Prisma sendiri; ini konflik arsitektur terhadap Express-only. [app/api/juri/score/route.ts:30](../../app/api/juri/score/route.ts#L30), [app/api/scoring/submit/route.ts:55](../../app/api/scoring/submit/route.ts#L55)

### Migration history Juri

Migration `20261022234803` memberi warning bahwa nilai `JUDGE` akan dihapus, `CompetitionScore.judgeId` di-drop, dan seluruh tabel `JudgeAssignment` di-drop; file menyebut data akan hilang jika tabel berisi data. [migration.sql:1](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L1)–[migration.sql:11](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L11), [migration.sql:51](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L51)–[migration.sql:70](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L70). Migration `20261112100000` kemudian membuat ulang table/field, tetapi tidak menunjukkan pemulihan data yang dihapus. Apakah urutan ini pernah dijalankan pada data, atau data lama sudah kosong, tidak diketahui.

## 8. Relasi Peserta

- `EventRegistration` menghubungkan required `eventId` dengan nullable `userId`; delete Event cascade, delete User set-null. Field nama peserta/regu dan berkas tetap berada di registration. [schema.prisma:224](../../prisma/schema.prisma#L224)–[schema.prisma:264](../../prisma/schema.prisma#L264)
- Satu User dapat berpartisipasi di banyak event; satu event dapat memiliki banyak registrasi. Tidak ada unique `(eventId,userId)`, sehingga lebih dari satu registrasi oleh User pada event yang sama secara schema dimungkinkan. Apakah itu dibutuhkan untuk tim/regu atau perlu dibatasi adalah kebijakan produk yang belum disimpulkan.
- Route registrasi Express memeriksa role persis `PARTICIPANT`, bukan `PESERTA`; service mengaitkan user aktif saat pembuatan. [server.cjs:2433](../../backend/server.cjs#L2433)–[server.cjs:2475](../../backend/server.cjs#L2475). Ada pula Next registration handler, sehingga target Express-only belum terpenuhi secara arsitektur.
- `Participant` legacy hanya terhubung ke Event dan `Score`; tidak memiliki FK ke User maupun EventRegistration. [schema.prisma:585](../../prisma/schema.prisma#L585)–[schema.prisma:625](../../prisma/schema.prisma#L625)
- Roster (`RegistrationMember`) cascade ke registration; pembayaran/score/voice note dapat pula terikat ke registration. Historis registration dipertahankan jika User dihapus melalui SetNull, tetapi tautan ke identitas login hilang.
- `CompetitionScore` dan `Payment` mempunyai FK registration terpisah dari FK event, tanpa composite constraint memastikan keduanya satu event. `EventRegistration` berisi skor dan berkas; tidak berarti semua resource child memverifikasi owner/user saat dibaca oleh setiap API.

### Kesenjangan dan rekomendasi

Pertahankan `EventRegistration` sebagai relasi partisipasi akun. Sebelum migrasi, rekonsiliasi semua row dengan `userId IS NULL` secara manual/berdasarkan bukti sah; jangan menebak pemilik dari `participantName`. Jangan menjadikan model legacy `Participant` sebagai akun tanpa relasi atau bukti eksplisit. Uji direct ID access untuk registration, roster, payment, receipt, file, score, dan audio.

## 9. Integritas dan Referential Constraints

### Integritas yang ditegakkan oleh schema

- Primary keys ada pada model utama dan relasi FK memastikan parent row ada untuk kolom required yang direlasikan.
- Unique constraints mencegah duplikasi tertentu: email/identifier User; event-user pada staff dan judge assignment; scoring number per event/tier; score per participant+judge/criterion; external provider identity.
- Index mendukung beberapa query owner, event status, registration/user, assignments, payment/user, score/event, dan audit lookup.
- SQL migration awal umumnya menetapkan `ON UPDATE CASCADE`; referential actions penting dirinci di Bagian 3.

### Celah integritas statis

1. Tidak ada composite FK yang mengikat `EventRegistration.eventId` dengan relasi lain pada skor/payment; ID valid masing-masing masih dapat menunjuk event berbeda.
2. `Score.eventId` dan `Score.participantId` tidak dipaksa cocok dengan `Participant.eventId`.
3. Score tidak FK ke assignment Juri dan `assignedCategories` adalah array string tanpa FK ke kategori terdaftar.
4. `Event.organizerId` tidak memvalidasi bahwa User.role adalah `ORGANIZER` atau statusnya aktif.
5. `EventStaffAccess` user/event nullable dan migration create-nya tidak ditemukan.
6. `ScoringAuditLog` tidak memiliki FK pada actor/event/registration/criterion, serta field eventId dapat default string kosong.
7. Tidak ada model audit role/status atau event assignment lifecycle.
8. Pada PostgreSQL, unique constraint gabungan yang menyertakan nullable column tidak mencegah semua row duplikat berisi NULL; terutama relevan terhadap nullable `(eventId,userId)` pada `EventStaffAccess`.
9. Tidak ada introspeksi database aktual, jadi orphan references, duplicate logical ownership, stale category assignments, row tanpa user, atau score attribution mismatch belum dihitung.

### Cascade / SetNull / Restrict

- **Cascade tinggi dampak:** User → owned Event; Event → registrasi, staff access, JudgeAssignment, scoring, tickets, schedules, criteria. Hapus User langsung dapat berantai ke seluruh data Event bila tidak ada lapisan aplikasi yang mencegahnya.
- **SetNull untuk historis:** User → EventRegistration, Payment, Order, Transaction; User judge → CompetitionScore/JudgeVoiceNote. Record bertahan tetapi attribution link dapat hilang.
- **Restrict untuk histori/ketergantungan:** User judge → legacy `Score`, User → MerchOrder, User → ScoringFormat createdBy, schedule/product/criterion references. Penghapusan dapat gagal atau membutuhkan proses preserve/transfer.
- **Konsekuensi:** policy delete tidak dapat disimpulkan hanya dari endpoint; DB FK dapat menghapus atau menolak operasi walaupun aplikasi punya guard.

## 10. Audit Middleware dan Authorization

### Kontrol yang ditemukan

| Mekanisme | Bukti perilaku | Kesenjangan |
|---|---|---|
| `requireAuth` Express | Baca ulang User dari DB; cek status `ACTIVE` dan token `authVersion`; role berasal dari `req.user` DB. [server.cjs:315](../../backend/server.cjs#L315) | Session behavior runtime dan route coverage tidak diuji. Role change endpoint tidak ditemukan. |
| `requireStaff` | `isStaffRole` menerima `ADMIN`, `TEAM`, `TIM_REKAP`. [roles.cjs:1](../../backend/roles.cjs#L1), [server.cjs:332](../../backend/server.cjs#L332) | `TEAM`/`TIM_REKAP` diberi akses global pada route yang memakai guard; bertentangan dengan enam role canonical dan platform/event separation. |
| `requireStaffOrOwnedEvent` | Staff bypass; `EVENT_STAFF` mendapat assignment permission; Organizer dicek `organizerId`. [server.cjs:340](../../backend/server.cjs#L340) | Bypass staff global dan sebagian jalur custom memerlukan policy per endpoint. |
| `requireEventOwnerOrAdmin` | Admin literal atau Organizer owner; query event dipersempit oleh owner untuk Organizer. [server.cjs:414](../../backend/server.cjs#L414) | Super Admin tidak didefinisikan sebagai role; beberapa route role helpers berbeda. |
| Juri scoring | Memeriksa role `DEWAN_JURI`, event, registration, assignment, kategori. [server.cjs:1229](../../backend/server.cjs#L1229) | Role alias canonical mismatch; penilaian final/revoke behavior tidak sepenuhnya teruji. |
| NextAuth / Next route | JWT callback reload role/status dari Prisma; Next Juri/scoring routes melakukan query dan mutation/otorisasi sendiri. [auth.ts:155](../../auth.ts#L155) | Tidak sesuai Express-only authority dan terdapat dua policy engines. |

### Temuan role privilege

`TEAM` dan `TIM_REKAP` termasuk staff allowlist lintas aplikasi. Penggunaan `requireStaff` terlihat pada route user, pembayaran, assignment Juri, scoring formats dan fitur admin; inventory lengkap method/path guard berada di [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md). Create user route membatasi role yang dapat dibuat, tetapi akses middleware-nya tetap lebih luas dari target.

Role Super Admin hanya helper identifier di [super-admin.cjs](../../backend/super-admin.cjs#L1). Tidak ditemukan `SUPER_ADMIN` enum atau role-change endpoint. `ADMIN` tidak dibedakan secara konsisten dari marker Super Admin; pengangkatan Super Admin pertama/prosedur khusus belum terlihat dalam source yang diaudit.

### Status/assignment berlaku request berikutnya

- `requireAuth` reload user setiap request; status selain ACTIVE ditolak. Status endpoint lokal mengubah ACTIVE/REJECTED; tidak ada nilai INACTIVE/SUSPENDED/QUARANTINED.
- Permission staff helper membaca `EventStaffAccess` dari DB saat dipanggil. Penghapusan assignment menghapus row secara fisik. Secara statis, request berikut yang menggunakan helper tidak menemukan row; tidak ada runtime test dan tidak ada revocation history.
- Penghapusan JudgeAssignment pada endpoint bulk terjadi di transaksi bersama createMany. Route scoring membaca assignment saat request; score history tidak memiliki FK assignment, sehingga pencabutan tidak otomatis menghapus score. Tidak ada audit event assignment revoke yang ditemukan.

## 11. Legacy Role dan Migration History

### Timeline role yang terbukti

| Migration | Perubahan relevan | Dampak audit |
|---|---|---|
| `20261022211813_update_skema_database` | Membuat enum `ADMIN, TEAM, ORGANIZER, JUDGE, PARTICIPANT`; membuat relasi Event, registration, assignment Juri, Score. [migration.sql:1](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L1) | `JUDGE` adalah role historis; schema lama memiliki assignment/score attribution. |
| `20261022234803_update_skema_database` | Mengganti enum menjadi `ADMIN, TEAM, ORGANIZER, PARTICIPANT`; drop kolom `CompetitionScore.judgeId`, `JudgeAssignment`, scoring-format tables. [migration.sql:1](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L1), [migration.sql:51](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L51) | Operasi destruktif terlihat; file warning data akan hilang jika table berisi. |
| `20261027000000_user_email_role_unique` | Mengganti unique email menjadi unique `(email,role)`. [migration.sql:1](../../prisma/migrations/20261027000000_user_email_role_unique/migration.sql#L1) | Sempat memungkinkan email sama untuk role berbeda, tidak setara dengan identitas satu orang/satu akun policy. |
| `20261105090000_integrate_sadur_and_next_auth` | Menambah role `PESERTA`, `PENYELENGGARA`, `JURI`, `TIM_REKAP`, menambah model scoring lama dan unique email. [migration.sql:1](../../prisma/migrations/20261105090000_integrate_sadur_and_next_auth/migration.sql#L1), [migration.sql:220](../../prisma/migrations/20261105090000_integrate_sadur_and_next_auth/migration.sql#L220) | Email unique dibuat lagi. |
| `20261111100000_add_dewan_juri_role` | Menambahkan `DEWAN_JURI` (nama migration). | Role Juri aktif saat ini. |
| `20261112100000_event_judge_assignments` | Membangun ulang JudgeAssignment; mengonversi `JURI` → `DEWAN_JURI`; menambah `CompetitionScore.judgeId` nullable. [migration.sql:1](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L1)–[migration.sql:52](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L52) | Tidak ada backfill assignment/score attribution yang tampak dalam SQL tersebut. |
| All migrations checked | Tidak ditemukan create/alter/FK untuk `EventStaffAccess`. | Schema dan repository migration history tidak sinkron pada model itu. Database state tetap UNVERIFIED. |

Historical `JUDGE` dan `JURI` bukan bukti keberadaan akun saat ini. Jangan melakukan mapping otomatis berdasarkan role text. Detail historis, alias dan temuan migrasi tambahan dirujuk pada [CANONICAL_ROLE_MAPPING_AUDIT.md](./CANONICAL_ROLE_MAPPING_AUDIT.md) dan [CANONICAL_ROLE_MIGRATION_TECHNICAL_AUDIT.md](./CANONICAL_ROLE_MIGRATION_TECHNICAL_AUDIT.md).

## 12. Temuan Konflik

Severity adalah prioritas audit terhadap target dan potensi dampak source. Tidak ada P0 karena tidak ada pemeriksaan database/runtime atau bukti exploitability production.

### P1

#### CRDB-01 — Legacy staff roles memperoleh akses platform/global

- **Kesesuaian:** `CONFLICT`
- **Bukti:** [roles.cjs:1](../../backend/roles.cjs#L1), [server.cjs:332](../../backend/server.cjs#L332), route assignment [server.cjs:4842](../../backend/server.cjs#L4842)
- **Aktual:** `requireStaff` memasukkan `TEAM` dan `TIM_REKAP` bersama `ADMIN`; guard dipakai lintas route admin/assignment.
- **Target:** `ADMIN`/`SUPER_ADMIN` memiliki kewenangan platform yang eksplisit; Panitia hanya event-scoped; tidak ada role legacy tambahan.
- **Risiko/dampak:** privilege lintas event, user operations, scoring, dan data finance dapat diberikan pada identifier noncanonical.
- **Rekomendasi:** mapping manual role legacy; ganti broad allowlist dengan kewenangan canonical dan scope resource per endpoint.
- **Uji:** role matrix semua endpoint; TEAM/TIM_REKAP denied; Panitia hanya assignment+permission; Admin/Super Admin beda privilege sesuai desain.

#### CRDB-02 — SQL migration tidak membuat `EventStaffAccess` yang ada pada schema

- **Kesesuaian:** `CONFLICT` repository schema/migration; DB `UNVERIFIED`
- **Bukti:** model [schema.prisma:267](../../prisma/schema.prisma#L267)–[schema.prisma:280](../../prisma/schema.prisma#L280); pencarian semua `prisma/migrations/**/migration.sql` tidak menemukan `EventStaffAccess`.
- **Aktual:** Prisma model dipakai oleh API dan middleware, namun deklarasi create table/index/FK tidak ada di repository migration yang diperiksa.
- **Target:** assignment Panitia tersedia konsisten pada schema dan database setiap environment.
- **Risiko/dampak:** migration replay/fresh environment dapat tidak memiliki tabel yang diperlukan; schema/client/runtime mismatch dapat memutus akses operasional. Tidak diketahui apakah terjadi pada environment mana pun.
- **Rekomendasi:** sebelum implementasi, rekonsiliasi migration ledger dan physical schema read-only per environment; siapkan migration formal hanya setelah review/approval (bukan dalam audit ini).
- **Uji:** schema-vs-DB drift check; deploy dari kosong; verify FKs, unique key, indexes dan permission assignment.

#### CRDB-03 — Migration historis secara eksplisit membuang Juri assignment dan score attribution

- **Kesesuaian:** `CONFLICT` terhadap retensi; apakah pernah terdampak data nyata `UNVERIFIED`
- **Bukti:** [migration.sql:1](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L1)–[migration.sql:11](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L11); drop judgeId [migration.sql:51](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L51); drop JudgeAssignment [migration.sql:69](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L69).
- **Aktual:** Migration warning menyatakan kolom judgeId/table assignment akan hilang; migration berikutnya membuat ulang struktur tetapi tidak menunjukkan pemulihan row lama.
- **Target:** assignment dan attribution penilaian historis dipertahankan, direkonsiliasi dan dapat diaudit.
- **Risiko/dampak:** jika migration dijalankan saat data ada, assignment/attribution lama hilang. Tidak ada klaim bahwa ini terjadi di production.
- **Rekomendasi:** periksa status penerapan dan backup/ledger secara read-only; cocokkan data migrasi historis bila ada sebelum tahap perubahan selanjutnya.
- **Uji:** fixture berisi assignment dan score lama; dry-run count/key reconciliation; tidak ada penghapusan attribution tanpa keputusan tertulis.

#### CRDB-04 — FK `Event.organizerId` memakai cascade dari User ke Event

- **Kesesuaian:** `PARTIAL` — satu endpoint delete memindahkan owner, schema tetap cascade
- **Bukti:** [schema.prisma:144](../../prisma/schema.prisma#L144), [migration.sql:326](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L326); app transfer/delete [server.cjs:5680](../../backend/server.cjs#L5680)–[server.cjs:5695](../../backend/server.cjs#L5695).
- **Aktual:** User deletion secara FK dapat menghapus Event; Event mempunyai cascade ke registration/scoring/assignment/child rows. Endpoint Super Admin memindahkan event yang ditemukan ke aktor lebih dulu, tetapi FK berlaku di luar endpoint tersebut.
- **Target:** nonaktifkan/transfer Organizer secara sah dan pertahankan event serta histori; delete melalui prosedur khusus dengan dependency check.
- **Risiko/dampak:** direct deletion atau jalur alternatif yang tidak melakukan transfer dapat memicu kehilangan event dan turunan.
- **Rekomendasi:** tinjau aksi DB dan app secara terpadu; tegakkan owner transfer/retention invariant dan hindari operasi langsung yang memicu cascade tanpa prosedur.
- **Uji:** User Organizer dengan event/registrasi/score; delete langsung di jalur uji harus gagal aman atau mempertahankan graph setelah transfer sah; concurrency/rollback test.

### P2

#### CRDB-05 — Enum aktif tidak sesuai enam role canonical dan tidak punya Super Admin terstruktur

- **Kesesuaian:** `CONFLICT`
- **Bukti:** [schema.prisma:11](../../prisma/schema.prisma#L11)–[schema.prisma:21](../../prisma/schema.prisma#L21), [super-admin.cjs:1](../../backend/super-admin.cjs#L1)
- **Aktual:** 9 enum legacy; Super Admin marker username/email; alias Organizer/Peserta/Juri tersebar.
- **Target:** enam role canonical, satu role per akun; Super Admin adalah role terkontrol; Visitor anonim.
- **Risiko/dampak:** inconsistent role checks, privilege alias, mapping migration tanpa dasar.
- **Rekomendasi:** canonical mapping hanya setelah inventaris per akun dan assignment; jangan mengasumsikan database cocok dengan enum repository.
- **Uji:** enum/role allow-deny matrix; tidak ada alias yang memperoleh privilege ekstra; SA creation/promotion dan last-SA guard.

#### CRDB-06 — Status account hanya approval lifecycle lama

- **Kesesuaian:** `CONFLICT`
- **Bukti:** [schema.prisma:18](../../prisma/schema.prisma#L18)–[schema.prisma:35](../../prisma/schema.prisma#L35), [server.cjs:5609](../../backend/server.cjs#L5609)
- **Aktual:** `PENDING/ACTIVE/REJECTED` dan ApprovalStatus terpisah; status endpoint hanya ACTIVE/REJECTED.
- **Target:** role terpisah dari lifecycle; penonaktifan mencabut akses sesi, quarantine tidak memiliki privilege.
- **Risiko/dampak:** inactive/suspended/quarantine policy tidak dapat diwakili eksplisit.
- **Rekomendasi:** status final dan transisi tetap menunggu keputusan desain; jangan menyamakan REJECTED dengan suspended/quarantine.
- **Uji:** transisi yang disetujui, auth next request, invalidasi token lama, quarantine deny.

#### CRDB-07 — `EventStaffAccess` nullable, one-division-per-event dan revoke tanpa histori

- **Kesesuaian:** `PARTIAL`
- **Bukti:** [schema.prisma:267](../../prisma/schema.prisma#L267)–[schema.prisma:280](../../prisma/schema.prisma#L280), CRUD [server.cjs:808](../../backend/server.cjs#L808)–[server.cjs:875](../../backend/server.cjs#L875)
- **Aktual:** multi-event satu user dimungkinkan, tetapi FK nullable; satu row per pasangan event/user dan satu division string; DELETE menghapus row.
- **Target:** Panitia multi-event/multi-divisi; permission event-specific; revoke berlaku request berikutnya dan histori dipertahankan.
- **Risiko/dampak:** tidak bisa merepresentasikan beberapa division rows pada event yang sama; row unscoped dimungkinkan di schema; revoke history tidak tampak.
- **Rekomendasi:** putuskan granularity assignment/division; pastikan referential fields required untuk assignment aktif; simpan histori revoke tanpa mengubahnya menjadi source akses aktif.
- **Uji:** multi-event/per-divisi permissions; no assignment cross-event; revoke immediate; assignment history remains.

#### CRDB-08 — Judge category assignment berupa array text tanpa FK dan no assignment history

- **Kesesuaian:** `PARTIAL`
- **Bukti:** [schema.prisma:348](../../prisma/schema.prisma#L348)–[schema.prisma:359](../../prisma/schema.prisma#L359); bulk replacement [server.cjs:4842](../../backend/server.cjs#L4842) onward.
- **Aktual:** assignedCategories strings; bulk PUT deletes current rows and recreates; no category FK or revoke log.
- **Target:** hanya kategori yang ditugaskan; perubahan/revoke berlaku segera; riwayat/score tetap tersedia.
- **Risiko/dampak:** category stale/typo atau riwayat assignment sulit ditelusuri; score survives but current access depends on assignment.
- **Rekomendasi:** validate categories against event config as now; preserve assignment change audit/history separately; do not make score history dependent on live assignment.
- **Uji:** unknown category reject; assignment revoke denies next request; historical score and actor attribution remain reviewable.

#### CRDB-09 — FK scoring tidak memastikan event dan attribution konsisten

- **Kesesuaian:** `PARTIAL`
- **Bukti:** [schema.prisma:372](../../prisma/schema.prisma#L372)–[schema.prisma:392](../../prisma/schema.prisma#L392), [schema.prisma:600](../../prisma/schema.prisma#L600)–[schema.prisma:625](../../prisma/schema.prisma#L625)
- **Aktual:** event, registration/participant, criterion, judge masing-masing FK terpisah; score tidak mengacu ke assignment.
- **Target:** Juri hanya score pada event/category yang ditugaskan dan score history terkait ke identitas serta event yang benar.
- **Risiko/dampak:** orphan tidak mungkin untuk FK sederhana tetapi cross-event mismatched references tetap mungkin pada schema; actual rows belum diperiksa.
- **Rekomendasi:** lakukan checks pada service untuk seluruh relasi; evaluasi composite constraints atau model konsistensi hanya setelah desain teknis mendalam; pertahankan label/actor snapshots.
- **Uji:** eventId-score vs eventId-registration/criterion mismatch ditolak; judge assignment/category wajib cocok.

#### CRDB-10 — Registration/pembayaran dapat kehilangan atau tidak menyelaraskan account linkage

- **Kesesuaian:** `PARTIAL`
- **Bukti:** [schema.prisma:224](../../prisma/schema.prisma#L224)–[schema.prisma:264](../../prisma/schema.prisma#L264), [schema.prisma:463](../../prisma/schema.prisma#L463)–[schema.prisma:505](../../prisma/schema.prisma#L505), [migration.sql:332](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L332)–[migration.sql:335](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L335)
- **Aktual:** registration.userId/payment.userId nullable dan SetNull; payment event dan registration FKs independen; registration dapat memiliki beberapa row per event/user.
- **Target:** histori pendaftaran, transaksi, pembayaran tetap terhubung atau dapat direkonsiliasi ke identitas yang sah.
- **Risiko/dampak:** deletion/anonymization memutus link User; cross-event payment-registration mismatch tidak dicegah constraint.
- **Rekomendasi:** definisikan retention dan identity reconciliation; verifikasi event matching pada business logic; jangan menganggap semua guest checkout milik User.
- **Uji:** account status change preserves registrations; payment's event/registration consistent; SetNull/guest checkout history reconciled.

#### CRDB-11 — Tidak ada role/status audit umum; scoring audit relasinya tidak ber-FK

- **Kesesuaian:** `MISSING` untuk role audit; `PARTIAL` untuk scoring audit
- **Bukti:** model `ScoringAuditLog` [schema.prisma:394](../../prisma/schema.prisma#L394)–[schema.prisma:410](../../prisma/schema.prisma#L410); status update [server.cjs:5609](../../backend/server.cjs#L5609).
- **Aktual:** ScoringAuditLog menyimpan actor/resource sebagai scalar nullable/no FK; tidak ada model perubahan role atau assignment lifecycle yang ditemukan.
- **Target:** perubahan role/status/assignment yang relevan dapat ditelusuri dengan actor, before/after, reason, timestamp dan outcome; histori tetap.
- **Risiko/dampak:** attribution dapat orphan; tidak dapat audit proses role change yang tidak ditemukan.
- **Rekomendasi:** tetapkan desain audit dan retensi terlebih dahulu; jangan menganggap ScoringAuditLog sebagai general audit trail.
- **Uji:** role/status/assignment changes emit audit record complete; deletion/reassignment tidak menghapus trail.

#### CRDB-12 — Satu record role berbeda dari kebijakan akun identitas/email

- **Kesesuaian:** `PARTIAL`
- **Bukti:** scalar role + email unique [schema.prisma:96](../../prisma/schema.prisma#L96), [schema.prisma:116](../../prisma/schema.prisma#L116), composite [schema.prisma:137](../../prisma/schema.prisma#L137); perubahan unique history [migration.sql:1](../../prisma/migrations/20261027000000_user_email_role_unique/migration.sql#L1), [migration.sql:220](../../prisma/migrations/20261105090000_integrate_sadur_and_next_auth/migration.sql#L220)
- **Aktual:** satu User row memiliki satu role; target meminta akun terpisah bila role operasional berbeda. Schema saat ini memaksa email unik sehingga dua User rows untuk email yang sama tidak dimungkinkan meskipun composite index ada.
- **Target:** satu role per akun dan kebutuhan role operasional berbeda memakai akun berbeda.
- **Risiko/dampak:** kebijakan account/email/identity linking belum jelas; migration history berisi konfigurasi unik email yang berubah dari waktu ke waktu.
- **Rekomendasi:** pertahankan satu role per User; tetapkan cara provisioning dan identifikasi akun terpisah tanpa melemahkan keunikan atau menggabungkan orang secara spekulatif.
- **Uji:** role per row; duplicate emails sesuai kebijakan yang disetujui; tidak ada assignment yang mengubah User.role.

#### CRDB-13 — Next.js menjalankan otorisasi dan business logic di luar Express

- **Kesesuaian:** `CONFLICT`
- **Bukti:** [auth.ts:155](../../auth.ts#L155), [app/api/juri/score/route.ts:30](../../app/api/juri/score/route.ts#L30), [app/api/scoring/submit/route.ts:77](../../app/api/scoring/submit/route.ts#L77)
- **Aktual:** NextAuth reload user dari Prisma dan beberapa Next Route Handler memeriksa role/assignment lalu membaca/menulis Prisma.
- **Target:** Express satu-satunya otoritas; Next frontend/BFF tipis.
- **Risiko/dampak:** jalur request bisa memakai policy dan role mapping berbeda; deployment routing actual belum dikonfirmasi.
- **Rekomendasi:** konsolidasikan keputusan akses/business logic di Express sebelum perubahan role migration.
- **Uji:** endpoint route parity, deny/allow parity, direct Next path behavior and proxy routing.

### P3

#### CRDB-14 — Bukti aktual untuk role/relasi dan migration belum tersedia

- **Kesesuaian:** `UNVERIFIED`
- **Bukti:** audit repository dibatasi statis; tidak ada database introspection atau environment access.
- **Aktual:** tidak diketahui jumlah User, assignment, status migration, row orphan, FK actual, ownership conflicts atau backup.
- **Target:** per environment ada snapshot, migration ledger, relationship counts, integrity checks dan backup proof sebelum keputusan migrasi.
- **Risiko/dampak:** source model/migration tidak dapat dipakai sebagai proksi keadaan production.
- **Rekomendasi:** pemeriksaan read-only yang disetujui, inventaris schema/data dan backup validation sebelum dry-run.
- **Uji:** approved read-only evidence collection; row counts/FK reconciliation; no write during inventory.

## 13. Rekomendasi Technical Design

| Area | Kondisi aktual | Kesenjangan | Rekomendasi | Risiko / open decision |
|---|---|---|---|---|
| Representasi enam role | Enum scalar sembilan nilai; Super Admin marker external. | Canonical enum/role lifecycle belum ada. | Pertahankan satu canonical role per User row; map legacy per akun dengan bukti; jangan tambah role database untuk Visitor. | Enum/identity migration perlu staged deployment dan approval; produksi unknown. |
| Admin vs Super Admin | `requireStaff`/`requireAdmin` literal; SA helper username/email. | Platform authority bercampur dan tidak ada promotion/last-SA workflow yang ditemukan. | Pisahkan kontrol Admin dan SA, bootstrap protected one-time dan auditable promotion; API tiap aksi deny by default. | Prosedur bootstrap/emergency recovery detail perlu diputuskan. |
| Organizer ownership | Required `Event.organizerId` and index. | Cascade deletion risk; no DB role/status consistency constraint. | Gunakan ownership relation sebagai satu-satunya scope; validasi role/status di service; transfer explicit, auditable, transactional. | Kebijakan event aktif saat owner nonaktif belum final. |
| Panitia | `EventStaffAccess` with nullable IDs, division string, permission array, unique per pair; migration missing. | Schema/migration drift, limited divisions and no revoke history. | Jangan buat role mapping table; reconcile schema; ensure assignment event-specific, non-null; model multi-division per event only if approved; capture revoke history. | Granularity/history mechanism needs design approval. |
| Juri | `JudgeAssignment` required event/user, category array. | Category no FK, assignment history lost on replacement; migration destructive history. | Validate assigned categories against event; audit grant/change/revoke; preserve scores independent of live assignment. | Decide category normalization and history lifecycle; no new table absent need. |
| Peserta | Optional `EventRegistration.userId`; legacy Participant unrelated to user. | Null accounts and duplicate per-event registrations possible. | Use EventRegistration for account linkage; reconcile null/legacy Participant manually; preserve team/roster/history. | Whether one account may register multiple teams in same event is product decision. |
| FK/unique/index | Main indexes and constraints exist but FKs independent. | Cross-event mismatches possible; staff IDs nullable. | First document invariants and run read-only integrity inventory; then evaluate non-null/composite references/indexes with migration review. | Do not blindly add composite constraints without checking historical data. |
| Role-assignment consistency | Some route handlers check role and assignment; DB does not enforce role compatibility. | Direct DB writes/imports can create inconsistent assignment. | Enforce role and ACTIVE status on assignment grant; same rule on every API; query current assignment for each request. | No silent auto-correction; quarantine inconsistent rows. |
| History after revocation | Panitia delete hard-deletes; Juri bulk replacement deletes/recreates; scores often remain. | No consistent assignment history. | Revoke access without erasing score/registration/payment history; record audit/revocation metadata; current access must depend on active assignment. | Retention duration and storage shape open. |
| Legacy migration/quarantine | Historical aliases and destructive migrations exist; DB unavailable. | Mapping/data and applied migrations unknown. | Dry Run → Review → Approval → Execute; preserve IDs and all relations; ambiguous mappings quarantined, manual evidence required. | No execute until explicit approval and backup validation. |

### Domain relation sketch

```mermaid
erDiagram
  USER ||--o{ EVENT : owns
  USER ||--o{ EVENT_STAFF_ACCESS : assigned_staff
  EVENT ||--o{ EVENT_STAFF_ACCESS : has_staff
  USER ||--o{ JUDGE_ASSIGNMENT : assigned_judge
  EVENT ||--o{ JUDGE_ASSIGNMENT : has_judges
  USER o|--o{ EVENT_REGISTRATION : registers
  EVENT ||--o{ EVENT_REGISTRATION : receives
  EVENT_REGISTRATION ||--o{ COMPETITION_SCORE : scored_for
  USER o|--o{ COMPETITION_SCORE : judge_attribution
  EVENT ||--o{ COMPETITION_SCORE : score_event
```

Diagram menggambarkan relasi target domain yang tampak pada schema; `o|` mengindikasikan FK nullable. Diagram tidak menyatakan database aktual atau menjamin composite event consistency.

## 14. Risiko Migrasi

1. **Migration application unknown:** daftar SQL bukan bukti migration berjalan pada database tertentu.
2. **Historical destructive Juri changes:** migration warning dan `DROP` statements dapat menghilangkan assignment/score attribution bila pernah diterapkan saat data ada.
3. **Schema/migration drift:** `EventStaffAccess` ada di schema dan dipakai app, tetapi tidak ditemukan migration SQL pembentuknya.
4. **Role alias ambiguity:** `TEAM`, `TIM_REKAP`, `ADMIN`, `EVENT_STAFF`, aliases Organizer/Peserta/Juri tidak boleh dipetakan massal tanpa account and relation evidence.
5. **Account identities and email uniqueness:** migration sempat mengizinkan email yang sama pada role berbeda, kemudian migration berikut membuat unique email; current schema memuat keduanya. Reconcile actual indexes dan login assumptions.
6. **Cascade graph:** User deletion dapat cascade ke Event dan child records; Event deletion dapat cascade ke registrations/scoring; role migration atau deactivation tidak boleh disamakan dengan delete.
7. **SetNull attribution:** User deletion dapat menghilangkan userId pada registration/payment/orders/scores/voice notes tetapi meninggalkan snapshots; count reconciliation harus memisahkan preserved record vs lost attribution.
8. **Nullable staff assignment:** null eventId/userId dan duplicate NULL combinations dapat menghalangi definisi assignment aktif yang jelas.
9. **Legacy/new score models coexist:** old Participant/Score vs EventRegistration/CompetitionScore; tidak boleh disatukan atau dihapus tanpa row mapping.
10. **Missing/cross-scope assignments:** kategori Juri adalah string; staff assignment mungkin stale; relasi aktual tak dihitung.
11. **No role audit:** tidak ada old/new role ledger yang dapat membuktikan perubahan historis.
12. **No production data inspection:** tidak ada jumlah accounts/relationships, backup validation, migration ledger, orphans, uniqueness violations, ownership conflicts, atau restore test.

Sebelum migrasi, gunakan alur yang disetujui di [CANONICAL_ROLE_DESIGN.md](../design/CANONICAL_ROLE_DESIGN.md): inventaris read-only, migration ledger/schema/data/backup, mapping, dry-run, karantina, manual reconciliation, explicit approval, staged execution, invariant checks dan pemulihan. Tidak ada langkah itu yang dilakukan dalam audit ini.

## 15. Skenario Pengujian

Test plan berikut dianalisis dari source tetapi **tidak dijalankan**. Setiap skenario mengasumsikan fixtures synthetic di lingkungan uji.

| Skenario | Kondisi awal | Tindakan | Hasil yang diharapkan | Backend yang wajib memeriksa |
|---|---|---|---|---|
| Organizer → endpoint Juri | Akun canonical `ORGANIZER` memiliki event-owned Event A, tidak memiliki Juri role/account. | Panggil route scoring/audio Juri dengan ID Event A/participant valid. | Ditolak; ownership Event tidak memberi peran/assignment Juri. | Express auth role gate + Juri assignment/category checks; Next tidak boleh memiliki policy terpisah. |
| Juri → endpoint Organizer | Akun `JURI` assigned pada Event A. | Panggil edit event, staff CRUD, atau route owner-only untuk Event A. | Ditolak kecuali ada izin platform yang terpisah melalui akun/role yang sah; assignment Juri tidak memberi ownership. | Express route checks `role` dan `Event.organizerId`; target policy deny Juri. |
| Peserta → endpoint Panitia | Akun `PESERTA` memiliki registration Event A. | Panggil staff dashboard, registration scanner, atau permission-protected Panitia operation. | Ditolak; registrasi tidak menciptakan `EventStaffAccess`. | Express role gate lalu event assignment/permission lookup. |
| Satu Panitia multi-event | Satu akun `PANITIA` memiliki assignment Event A dan B dengan permission/divisi berbeda. | Minta data dan operasi yang diizinkan pada masing-masing event. | Akses per event dan per permission sesuai; tidak mengubah role canonical. | Express lookup berdasarkan userId+eventId+permission pada setiap request. |
| Permission Event A tidak memberi akses Event B | Panitia memiliki permission `registrations` hanya pada A. | Gunakan token yang sama dengan eventId B pada list/scan/file route. | Ditolak; hasil query/data tidak berisi resource Event B. | Handler memeriksa eventId resource dan `EventStaffAccess` yang sama. |
| Revoke Panitia | Panitia assignment aktif saat request pertama; assignment kemudian dicabut. | Kirim request berikutnya dengan sesi/token lama. | Ditolak pada request berikutnya; tidak perlu login ulang. Assignment history tetap tersedia sesuai kebijakan. | Express reads current assignment per request; cache tidak boleh mempertahankan permission. |
| Revoke Juri, skor historis | Juri memiliki assignment dan CompetitionScore/Score; assignment dihapus/dicabut. | Juri meminta score endpoint; auditor/admin membaca history. | Juri kehilangan akses/kemampuan submit; score row tidak terhapus; actor attribution masih bisa direkonsiliasi. | Express checks current JudgeAssignment; audit/history query verifies score actor snapshots/FK status. |
| Perubahan status akun, history registration | User memiliki registrasi aktif; akun status berubah ke nonaktif sesuai lifecycle target. | Kirim request dengan sesi lama; baca histori sebagai user tidak aktif dan operator berwenang. | Auth ditolak; `EventRegistration` dan roster/payment/score history tidak ikut terhapus atau terlepas. | `requireAuth` latest User/status/authVersion; DB/data retention invariants. |
| Perubahan role tanpa kehilangan relasi | User berelasi dengan event, staff/judge assignment, registrasi atau histori. | Lakukan perubahan role melalui prosedur yang kelak disetujui. | Assignment/ownership/history tidak berubah otomatis; akses dihitung ulang; token lama kehilangan hak. | Role-change service plus transaction/invariant checks and `requireAuth`. |
| Akun legacy ambigu | Akun role `TEAM`/`TIM_REKAP`/`ADMIN` memiliki bukti tidak konsisten atau assignment yang tak lengkap. | Dry-run migration. | Masuk quarantine; tidak ditebak role, tidak memperoleh privilege lebih tinggi, tidak ada relasi dihapus. | Mapping evaluator produces review record; migration dry-run is read-only. |
| Migrasi menjaga jumlah dan integritas | Snapshot source dengan synthetic records across users, events, assignments, registrations, payments, scores, logs. | Dry-run/controlled migration plan; compare pre/post counts and FKs. | User IDs and per-relation counts reconcile; no unexpected orphan, duplicate, FK break, cross-event mismatch; exceptions documented. | Migration validation/reconciliation tooling and DB constraints, not frontend. |
| Cross-event scoring integrity | Score payload has event A but registration/criterion from B, or Participant belongs to another event. | Submit deliberately mismatched IDs. | Request/database write rejected. | Express service verifies all linked rows belong to the same event and assigned category. |
| Role-specific assignment provisioning | Attempt to create `JudgeAssignment` for non-Juri role and staff access for non-Panitia role. | Call administrative assignment endpoint with mismatched user role/status. | Rejected; only authorized platform actor may provision; no role mutation. | Express assignment service verifies actor authority, canonical target role, status and resource scope. |

## 16. Hal yang Belum Terverifikasi

- Database actual pada production/staging/local; `EventStaffAccess` table/index/FK existence; actual schema drift.
- User count, role distribution, duplicate identity/email, account status, unique constraint state.
- Assignment Panitia/Juri count, null IDs, duplicate logical assignments, division/permission validity, category validity.
- Organizer ownership conflicts, owner status/role mismatches, and event continuity.
- Registration `userId` nulls/duplicates, participant-to-registration mapping, roster attribution.
- Score event/registration/criterion consistency, missing Juri attribution, orphan scoring logs, and actual retention after migrations.
- Payment/order/transaction account attribution, mismatched event/registration links, guest checkout history.
- Whether historical migrations executed, failed, were manually amended, or ran against nonempty data; migration ledger not queried.
- Production backup integrity, restore readiness, migration rehearsal or post-migration reconciliation.
- Runtime use of route handlers, Nginx routing, alternate deployments, third-party clients/webhooks.
- Current behavior of session revocation and Panitia/Juri assignment removal under active requests/caches.
- Whether role changes or data maintenance occur via tooling/manual DB outside repository.

## 17. Keputusan yang Masih Dibutuhkan

Keputusan berikut belum ditetapkan atau membutuhkan persetujuan pemilik sistem sebelum desain implementasi:

1. Detail teknis pemisahan akun ketika orang yang sama membutuhkan role operasional berbeda: identitas/email unik, provisioning, recovery dan pencegahan account confusion. Satu role canonical per akun dan pemakaian akun terpisah adalah desain yang disetujui.
2. Apakah satu akun Panitia boleh memiliki beberapa divisi dalam event yang sama dan bagaimana assignment/revoke history disimpan.
3. Masa retensi assignment Panitia/Juri setelah revoke/event selesai dan cakupan audit perubahan permission/kategori.
4. Definisi status akun final, status “aktif” untuk proteksi Super Admin terakhir, dan transisi deactivation/quarantine.
5. Prosedur transfer ownership Organizer dan semantik penghapusan akun/event; Cascade vs restrict/archive perlu dianalisis terhadap histori dan penggunaan.
6. Kebijakan registrasi: apakah satu user boleh mempunyai banyak registration/regu pada event yang sama; penanganan pendaftaran legacy yang tidak memiliki userId.
7. Retensi versus anonymization data akun transaksi, histori Juri, dan dokumen identitas.
8. Bentuk teknis pembuktian referential integrity/composite event consistency dan apakah perlu constraint tambahan atau service-level enforcement.
9. Prosedur manual untuk setiap account/assignment ambigu serta pihak yang menyetujui pemetaan.
10. Database production/schema/migration ledger harus diperiksa melalui proses read-only berizin; tidak ada keputusan migrasi yang boleh didasarkan pada asumsi source sama dengan data aktual.

Keputusan Super Admin/Admin, One-Time Bootstrap, satu role canonical per akun, role berbeda memakai akun terpisah, Visitor anonim, Panitia multi-event/divisi, assignment tidak mengubah role, Express-only authority, quarantine, dan urutan migrasi merujuk pada [CANONICAL_ROLE_DESIGN.md](../design/CANONICAL_ROLE_DESIGN.md).

## 18. Kesimpulan dan Urutan Tahap Selanjutnya

**Kesimpulan:** repository memiliki struktur relasi domain yang dapat menjadi dasar desain canonical, tetapi implementasi role/middleware, schema/migration history, assignment history, referential integrity lintas-event, serta Express/Next authority belum konsisten dengan keputusan target. Temuan source yang paling mendesak adalah global legacy staff access, migration history Juri yang destruktif, missing `EventStaffAccess` migration, dan cascade ownership Event pada User deletion. Tidak ada bukti bahwa database production mengalami dampak tersebut karena database tidak diperiksa.

### Urutan tahap yang direkomendasikan

1. Review temuan dan keputusan terbuka dalam audit bersama pemilik sistem; jangan implementasi dulu.
2. Lakukan inventaris read-only setiap environment: migration ledger, physical schema, FK/index, role/account counts, assignment/ownership/registration/score/payment relation counts, dan backup status.
3. Rekonsiliasi migration mismatch, terutama `EventStaffAccess` dan sejarah JudgeAssignment/CompetitionScore; verifikasi backup secara terpisah.
4. Susun mapping per User/assignment dengan bukti dan quarantine ambiguous accounts; audit jumlah setiap relasi serta orphan/cross-event references.
5. Dry-run tanpa write, review manual, persetujuan eksplisit, dan rencana pemulihan.
6. Baru setelah approval, rancang implementasi dan migrasi bertahap dengan invariant checks dan test plan Bagian 15.

Audit ini **read-only**. Tidak ada implementasi yang dilakukan, tidak ada database/data pengguna yang diubah, dan tidak ada query production, migration, seed, build, atau test yang dijalankan. Perubahan lokal sebelumnya dipertahankan.
