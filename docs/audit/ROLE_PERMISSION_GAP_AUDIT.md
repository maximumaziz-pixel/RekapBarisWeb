# Audit Kesenjangan Implementasi Role & Permission

> **Mode:** strict read-only audit. Dokumen ini dibuat dari source repository pada branch `audit/master-repository`. Audit tidak mengubah source, konfigurasi, workflow, README, schema, database, atau lima dokumen audit sebelumnya.  
> **Batas bukti:** temuan source statis dibedakan dari perilaku yang memerlukan runtime/produksi. Tidak ada test, build, migrasi, deployment, atau koneksi database produksi yang dijalankan.

## 1. Executive Summary

Implementasi saat ini belum memenuhi keputusan final tujuh role. Role database mempunyai sembilan nilai/alias, tetapi tidak memetakan secara eksplisit Super Admin, Panitia, dan Pengunjung. Super Admin ditentukan dari username hardcoded atau email konfigurasi, bukan dari identitas role yang dikelola secara aman. Dampak yang paling berisiko adalah:

1. Pemilik event Organizer dapat mengubah harga tiket, mengakses bukti pembayaran pendaftaran, dan menggunakan sejumlah endpoint scoring yang seharusnya dibatasi.
2. Endpoint Panitia memakai `score-edit` untuk operasi konfigurasi peserta, sementara permission independen `participant-config` tidak tersedia. Endpoint scoring bulk juga menerima `null` untuk menghapus nilai.
3. Kunci final merupakan boolean tingkat event, dapat diubah pemilik event, tidak merekam final-submit per Juri/peserta, dan tidak menyediakan jalur koreksi Admin/Super Admin dengan alasan wajib. Salah satu Next.js endpoint scoring lama menulis ke model scoring legacy tanpa pemeriksaan lock tersebut.
4. Admin dapat menjalankan dua endpoint penghapusan permanen (`scoring-formats` dan `catalog`) yang memakai middleware untuk semua staff. Sebaliknya, prosedur penghapusan kritis Super Admin yang diwajibkan—beserta alasan dan audit trail—tidak ditemukan.
5. Next.js belum memiliki halaman dashboard Admin, Organizer, dan Panitia dalam inventaris halaman yang diperiksa. Vite masih menjadi implementasi dashboard role tersebut. Sebagian Next.js Route Handler juga berisi otorisasi dan business logic/akses Prisma langsung, bukan BFF tipis ke Express.
6. Skema pembayaran tidak menyediakan ledger eksplisit untuk fee/deduction, refund parsial, dan net income. Terdapat status `REFUNDED`, tetapi tidak ditemukan implementasi laporan dengan rumus gross − fees − refunds.

**Jumlah temuan:** P0 0, P1 12, P2 6, P3 0. Di antara 18 temuan tersebut: CONFLICT 8, MISSING 4, PARTIAL 4, UNVERIFIED 2. Empat kontrol yang diperiksa dinilai COMPLIANT secara statis dan dicatat terpisah dari temuan.

## 2. Audit Scope dan Metodologi

### Cakupan

- Branch aktif saat pemeriksaan: `audit/master-repository`.
- Baseline Git sebelum pembuatan laporan: `.github/workflows/deploy.yml` dan `README.md` sudah modified; `docs/audit/` sudah untracked; tidak ada perubahan staged. Perubahan tersebut adalah keadaan sebelumnya dan dipertahankan.
- Backend: middleware, helper role/permission, endpoint pengguna, event ownership, Panitia, Juri, scoring, pendaftaran, bukti pembayaran, tiket, payment/finance, audit, dan DELETE.
- Next.js: halaman, layout, Route Handlers, auth, pemanggilan Prisma langsung, dan endpoint scoring.
- Frontend Vite: dashboard, navigasi, manajemen Panitia, dan manajemen akun.
- Prisma: enum/model/relasi/aksi `onDelete`; migration history diinventarisasi tanpa menjalankan migrasi.
- Test: inventaris nama file dan review test yang secara langsung terkait role, Super Admin, akun, dan penilaian.

### Metodologi dan batas

- Bukti utama berasal dari source code aktual; lima dokumen audit lama tidak disalin sebagai bukti implementasi.
- Deklarasi Express dihitung ulang menggunakan pencarian source: **106 deklarasi** `app.get/post/put/patch/delete` di `backend/server.cjs`. Angka ini mencakup endpoint operasional, health/internal, dan fallback; bukan klaim bahwa terdapat 106 endpoint bisnis unik.
- Inventaris yang dapat dihitung: **22** Next.js API Route Handler files, **21** Next.js page files, **24** file test di `tests/`, dan **33** migration SQL files.
- Semua deklarasi route Express diinventarisasi; analisis mendalam difokuskan pada kelompok endpoint berisiko dan seluruh jalur alternatif yang ditemukan untuk scoring, payment proof, user deletion, ticket config, dan audit.
- Tidak dilakukan request ke aplikasi yang sedang berjalan, query database, pemeriksaan deployment aktif, maupun pengujian dengan akun berbagai role.

## 3. Referensi Kebijakan Final

Kebijakan pembanding adalah keputusan produk pada instruksi audit: Next.js satu-satunya frontend produksi; Express satu-satunya business logic/otorisasi; tujuh role resmi; pemisahan Super Admin/Admin; ownership event Organizer; permission Panitia granular; Juri hanya Admin/Super Admin yang menugaskan, final submit terkunci dan koreksi diaudit; Peserta hanya mengakses data sendiri; Pengunjung hanya melihat publikasi; Organizer hanya melihat ringkasan finansial; dan penghapusan permanen/objek kritis hanya Super Admin melalui prosedur audit.

Rekomendasi yang disebutkan dalam laporan adalah saran audit, bukan keputusan implementasi yang telah disetujui.

## 4. Inventaris Tujuh Role

| Role resmi | Representasi yang ditemukan | Status mapping |
|---|---|---|
| Super Admin | Role DB `ADMIN` ditambah pemeriksaan username/email di helper khusus | **CONFLICT** — bukan identitas role yang eksplisit; memakai username/email |
| Admin | `ADMIN` | **PARTIAL** — tidak ada pemisahan otorisasi Admin dari identitas Super Admin selain helper berbasis username/email |
| Organizer | `ORGANIZER`, alias `PENYELENGGARA` | **PARTIAL** — alias/helper ada, tetapi kewenangan sejumlah endpoint terlalu luas |
| Panitia | `EVENT_STAFF` dan assignment `EventStaffAccess`; `TEAM`/`TIM_REKAP` adalah role staff lain | **PARTIAL** — belum ada pemetaan eksplisit; permission Panitia tidak lengkap |
| Juri | `DEWAN_JURI` | **PARTIAL** — assignment dan filter kategori ada; finalisasi/koreksi belum memenuhi aturan |
| Peserta | `PARTICIPANT`, alias `PESERTA` | **PARTIAL** — scope beberapa API Next.js dibatasi ke akun sendiri; frontend dan data legacy masih ganda |
| Pengunjung | Tidak ada role DB; akses publik tanpa akun | **MISSING mapping eksplisit** — batas data publik perlu verifikasi menyeluruh |

Bukti role aktual: [enum `UserRole`](../../prisma/schema.prisma#L11), [helper role backend](../../backend/roles.cjs#L1), [helper Super Admin](../../backend/super-admin.cjs#L1), dan [role approval NextAuth](../../auth.ts#L15).

### Ringkasan status role × modul

Status di bawah merangkum bukti source statis; `UNVERIFIED` memerlukan pembuktian runtime/produksi. `N/A` berarti kebijakan tidak memberi kewenangan pada modul tersebut.

| Role | Identity/mapping | API & permission | Dashboard/frontend | Scoring | Finance/ticketing | Deletion/data |
|---|---|---|---|---|---|---|
| Super Admin | **CONFLICT** — ditentukan username/email, bukan role | **PARTIAL** — hak staff ada, lifecycle Admin dan fungsi platform belum lengkap | **PARTIAL** — tidak ada dashboard Next khusus | **PARTIAL** — correction final khusus tidak ditemukan | **PARTIAL** — detail payment ada via staff, ledger lengkap tidak ada | **MISSING** — prosedur delete kritis dan audit tidak ada |
| Admin | **PARTIAL** — role sama dengan Super Admin | **PARTIAL** — `requireStaff` juga membuka akses ke role teknis tambahan | **PARTIAL** — dashboard Vite shared; tidak ada dashboard Next | **PARTIAL** — dapat menulis skor, tapi belum ada jalur correction final dengan reason | **PARTIAL** — detail payment bisa diakses; net report tidak ditemukan | **CONFLICT** — dapat DELETE format/katalog |
| Organizer | **PARTIAL** — alias ada, policy tidak dipetakan eksplisit | **PARTIAL** — ownership check ada pada rute yang diperiksa | **MISSING** di Next; dashboard ada di Vite | **CONFLICT** — owner dapat mengubah lock/scoring/rekap | **CONFLICT** — dapat mengubah harga dan melihat proof | **N/A** untuk hard delete; akses staff event hanya menghapus assignment |
| Panitia | **PARTIAL** — `EVENT_STAFF`; role lain belum dipetakan | **CONFLICT** — `participant-config` hilang dan permission score-edit dipakai lintas operasi | **MISSING** di Next; dashboard ada di Vite | **CONFLICT** — score-edit dapat mengubah/menghapus nilai non-final | **PARTIAL** — ticket scanner ada; batas data finance perlu runtime check | **N/A** untuk hard delete |
| Juri | **PARTIAL** — alias resmi belum dinyatakan di mapping | **PARTIAL** — assignment/kategori dicek; jalur legacy berbeda | **PARTIAL** — portal Next dan dashboard Vite sama-sama ada | **CONFLICT** — final state per-Juri tidak ada; jalur legacy tanpa lock | **N/A** untuk pengelolaan finance | **N/A** |
| Peserta | **PARTIAL** — dua alias | **COMPLIANT** untuk route own-data yang ditinjau | **PARTIAL** — portal Next dan Vite masih ada | **N/A** untuk scoring internal | **PARTIAL** — own order/history ada; finance platform bukan kewenangan | **N/A** untuk hard delete |
| Pengunjung | **MISSING** — role publik tidak dipetakan | **UNVERIFIED** — seluruh data publikasi belum diuji route-per-route | **PARTIAL** — halaman publik Next ada | **N/A** | **N/A** | **N/A** |

## 5. Role Mapping Audit

Enum berisi `ADMIN`, `TEAM`, `EVENT_STAFF`, `ORGANIZER`, `PARTICIPANT`, `PESERTA`, `PENYELENGGARA`, `DEWAN_JURI`, dan `TIM_REKAP`. Tidak ada `SUPER_ADMIN`, `PANITIA`, atau `PENGUNJUNG`. `roles.cjs` hanya mengelompokkan `ADMIN/TEAM/TIM_REKAP` sebagai staff dan `ORGANIZER/PENYELENGGARA` sebagai Organizer. Tidak ada mapping tunggal yang menyatakan dengan tegas bahwa `EVENT_STAFF` adalah Panitia resmi dan bahwa `TEAM/TIM_REKAP` adalah role lama, bukan role tambahan yang diberi kewenangan admin.

Helper Super Admin mengembalikan true untuk username `monkey_d_luffy` atau email yang cocok dengan `SUPER_ADMIN_EMAIL`. Test yang tersedia secara eksplisit menguji kedua mekanisme itu; hal tersebut membuktikan perilaku source, bukan keamanan nilai environment atau konfigurasi produksi. Selain itu, `requireStaff` melindungi API pembuatan/status akun dan assignment Juri, sehingga role teknis `TEAM`/`TIM_REKAP` juga masuk ke jalur tersebut; kebijakan final belum mengidentifikasi role itu sebagai Admin atau Super Admin.

Konsekuensi: `requireStaff` memberi cakupan kewenangan yang sama kepada `ADMIN`, `TEAM`, dan `TIM_REKAP`, termasuk beberapa operasi penugasan Juri dan pembayaran. Karena dua role tambahan tersebut belum dipetakan ke tujuh role resmi, kebijakan pemegang kewenangan final tidak dapat dibuktikan secara konsisten.

## 6. Permission Matrix Gap

| Area | Implementasi yang ditemukan | Hasil terhadap kebijakan |
|---|---|---|
| Staff event | `registrations`, `registration-scanner`, `score-edit`, `leaderboard`, `ticket-scanner` | `participant-config` tidak ada di allowlist, preset, atau UI |
| Preset divisi | Registrasi, Penilaian, Ticket Gate, Custom | Preset utama sejalan sebagian dengan kebijakan; Custom tidak otomatis menerima permission |
| Pembatasan event | Query akses memakai pasangan `userId` + `eventId` | Pola pembatasan per-event tampak pada helper; pengujian lintas event tidak ditemukan |
| Pencabutan permission | Permission dicari ulang dari tabel assignment dalam request backend | Secara statis perubahan berlaku pada request berikutnya; belum diverifikasi runtime |
| Pengubahan akses | Organizer pemilik event/Admin mengubah assignment berdasarkan `accessId` dan `eventId` | Tidak ditemukan route yang memberi Panitia kemampuan mengubah assignment miliknya sendiri |
| Pemisahan skor dan konfigurasi peserta | Banyak endpoint memakai helper generik `score-edit` | Tidak memenuhi pemisahan `score-edit` dari `participant-config` |

Referensi utama: [helper permission](../../backend/server.cjs#L339), [pemuatan permission dari DB](../../backend/server.cjs#L393), [daftar permission dan divisi](../../backend/server.cjs#L393), [UI permission Panitia](../../src/components/EventStaffManagement.jsx#L4), dan [model assignment](../../prisma/schema.prisma#L267).

## 7. Organizer Ownership Audit

### Kontrol yang terbukti secara statis

- Route pengelolaan Panitia memakai `requireEventOwnerOrAdmin`; query akses staff dibatasi oleh `eventId`.
- `requireStaffOrOwnedEvent` memeriksa `organizerId` event untuk Organizer. Helper staff event mengambil `eventId` dari route lalu mencari assignment yang cocok.
- Endpoint preview pendaftaran, berkas pendaftaran, dan bukti pembayaran membandingkan `registration.event.organizerId` dengan user aktif sebelum mengizinkan Organizer.
- Endpoint scoring yang menerima `eventId` umumnya memeriksa peserta/kriteria pada event yang sama.

Kontrol tersebut adalah bukti source untuk jalur yang ditinjau, bukan bukti bahwa seluruh 106 handler bebas IDOR. Tidak ditemukan integration test cross-event.

### Penyimpangan kewenangan

- Pemilik event dapat memakai endpoint scoring dengan helper `requireStaffOrOwnedEvent`, termasuk upload nilai/rekap dan penguncian tier.
- Pemilik event dapat mengubah konfigurasi kategori tiket beserta harga.
- Organizer pemilik event dapat membaca dan menampilkan bukti pembayaran pendaftaran. Instruksi kebijakan secara eksplisit melarang Organizer mengakses bukti pembayaran dan detail transaksi individual.
- Endpoint `/api/admin/events/:id/summary` menggunakan `requireStaff` sehingga Organizer tidak mendapat akses ke endpoint ringkasan itu; endpoint ticket-config memberi hitungan penjualan, bukan laporan gross/fee/refund/net yang diwajibkan.

## 8. Panitia Multi-Divisi dan Permission Audit

Model `EventStaffAccess` menyimpan satu `division` string dan satu array permission untuk setiap pasangan `[eventId, userId]`. Unique constraint membatasi satu record per Panitia per event; tidak ada tabel relasi beberapa divisi dalam event yang sama. Schema dapat menyimpan record bagi user yang sama pada event berbeda, tetapi UI membuat akun baru untuk setiap assignment dan endpoint POST menolak email yang sudah ada. Karena itu, kemampuan reuse satu akun pada beberapa event tidak tersedia melalui alur manajemen yang diperiksa.

Allowlist/UI tidak menyediakan `participant-config`. Endpoint pengaturan tier, Grand Final, nomor peserta, rekap, dan sejumlah operasi scoring memakai helper yang sama dengan pemeriksaan `score-edit`. Ini mencampur izin perubahan data peserta dan nilai.

Di sisi positif, `hasEventStaffPermission` membaca permission dari database setiap kali dipanggil. Tidak ditemukan klaim permission Panitia yang disimpan di token sebagai sumber otorisasi. Pencabutan berlaku secara statis pada permintaan berikutnya, tetapi tidak ada test yang membuktikan perilaku session/cache dalam runtime.

## 9. Juri dan Scoring Finalization Audit

### Penugasan dan scope Juri

- Endpoint penugasan mengecek role `DEWAN_JURI`, status aktif, verifikasi, persetujuan, serta kategori yang tersedia.
- Jalur scoring Juri aktif mengecek identitas Juri, assignment event/kategori, event dan peserta, serta rentang nilai.
- Namun endpoint penugasan memakai `requireStaff`, yang juga mengizinkan `TEAM` dan `TIM_REKAP`; role tersebut belum dipetakan sebagai Admin/Super Admin resmi.

### Finalisasi dan koreksi

- `CompetitionScore` tidak menyimpan status final submit per assignment/peserta/Juri. Lock hanya berupa `scoresLocked` pada konfigurasi tier.
- Route lock memakai `requireStaffOrOwnedEvent`; Organizer pemilik dapat mengirim `locked: false`, sehingga secara source dapat membuka kembali tier.
- Endpoint upload Panitia/Admin menerima `value: null`, lalu menghapus baris nilai. Perubahan tertentu dicatat di `ScoringAuditLog`, tetapi schema audit tidak memiliki kolom alasan.
- Jalur Juri Next dan Express sama-sama punya implementasi scoring; Next `/api/juri/score` menyimpan langsung via Prisma untuk request tanpa voice note, sementara request dengan voice note diteruskan ke Express.
- Next `/api/scoring/submit` adalah jalur legacy lain yang menulis ke model `Score`/`Participant`; source route tersebut tidak memeriksa `scoresLocked` dan tidak menggunakan `CompetitionScore`/`ScoringAuditLog`. Tidak ditemukan pemanggil dari UI yang diperiksa, tetapi endpoint Route Handler tetap tersedia dan dapat dipanggil langsung. Aktivasi dan dampak data legacy pada production belum diverifikasi.
- Tidak ditemukan mekanisme koreksi final khusus Admin/Super Admin dengan alasan wajib dan pencatatan old value, replacement, actor, timestamp yang tidak dapat dimanipulasi.

## 10. Admin vs Super Admin Separation Audit

Backend membedakan hanya melalui helper `isSuperAdminUser` untuk beberapa tindakan; role database tetap `ADMIN`. `POST /api/admin/users` menerima hanya `PARTICIPANT`, `ORGANIZER`, dan `DEWAN_JURI`. `PATCH /api/admin/users/:id/status` menolak target yang termasuk staff roles. Tidak ditemukan endpoint untuk Super Admin membuat/mengangkat, mengubah, atau menonaktifkan Admin maupun Super Admin.

Admin memang tidak dapat membuat Admin dari endpoint yang diperiksa, sesuai larangan Admin; namun kapabilitas yang diwajibkan untuk Super Admin juga tidak ada. UI Vite menampilkan Admin dan Tim Rekap pada dashboard yang sama dan membedakan beberapa kontrol dengan kondisi role; manajemen akun hanya memiliki tombol delete untuk role yang diizinkan, bukan panel pengelolaan Admin/Super Admin.

## 11. Finance dan Ticketing Authorization Audit

- `PUT /api/admin/events/:id/ticket-config` menggunakan `requireAdminOrOwnedEvent`. Helper mengizinkan `ADMIN` **atau Organizer pemilik**; body menerima `price`, dan handler menyimpannya ke `TicketCategory` serta `Event.ticketPrice`. Ini konflik langsung dengan kebijakan harga tiket Admin/Super Admin saja.
- `GET /api/admin/events/:id/ticket-config` memberi Organizer kategori dan ringkasan jumlah tiket terjual/order/check-in, bukan detail transaksi individual. Admin/role staff memiliki endpoint detail `/api/admin/payments`.
- Organizer juga mendapat URL bukti pembayaran dari preview pendaftaran dan dapat mengakses endpoint file proof jika event dimilikinya.
- Model `Payment` menyimpan amount/status/order dan atribut pembeli, dan enum memiliki `REFUNDED`; tidak ditemukan model ledger biaya/deduction, refund amount/partial refund, atau net income. Route summary yang diperiksa menghitung revenue dari pembayaran tiket/vote settle dan tidak menghasilkan rumus gross − fees − refunds.
- Tidak ada bukti source tentang laporan keuangan lengkap per event yang memisahkan gross, fees, refunds, net. Status produksi payment/webhook dan rekonsiliasi provider belum diperiksa.

## 12. Deletion dan Data Integrity Audit

### Endpoint dan batas role

Empat deklarasi Express `DELETE` ditemukan: pencabutan assignment staff event, penghapusan scoring format, penghapusan akun, dan penghapusan katalog.

- Pencabutan assignment adalah pengelolaan akses event, bukan penghapusan akun/data kritis.
- Penghapusan scoring format dan katalog menggunakan `requireStaff`; karena helper mencakup Admin, Admin dapat melakukan penghapusan permanen, berlawanan dengan larangan permanen delete untuk Admin.
- Penghapusan akun memerlukan helper Super Admin, tetapi helper berbasis username/email. Target dibatasi ke peserta/Organizer/Juri, beberapa relasi menjadi blocker, dan event Organizer dipindahkan ke akun pelaksana sebelum user dihapus. Endpoint tidak meminta alasan dan tidak menulis audit record penghapusan khusus.
- Tidak ditemukan endpoint khusus Super Admin untuk penghapusan event, payment/transaction, audit log, atau nilai final dengan prosedur persetujuan/audit.

### Foreign key dan cascade

- `Event.organizer` memiliki `onDelete: Cascade`; `EventRegistration`, `CompetitionScore`, `JudgeAssignment`, `Ticket`, dan sejumlah objek operasional juga cascade ke Event/registration.
- `Payment.event`, `Payment.registration`, dan beberapa relasi payment menggunakan `SetNull`; ticket tertentu memakai `Restrict`.
- `ScoringAuditLog` adalah tabel audit skor, bukan platform audit log. `eventId`, `registrationId`, `criterionId`, dan `actorId` tidak dideklarasikan sebagai FK pada model tersebut. Tidak ada kolom `reason` atau mekanisme retensi/backup/recovery yang dapat dibuktikan dari model audit ini.
- Tidak ditemukan endpoint DELETE event, tetapi penghapusan event langsung melalui DB/operasi lain akan menjalankan cascade Prisma/PostgreSQL. Dampak pada skor, bukti, tiket, dan riwayat finansial harus dinilai sebelum membuat prosedur delete.

### Migration history

Ada 33 migration SQL dalam repository. Migration role dan scoring menunjukkan role lama/alias serta tabel `ScoringAuditLog` tanpa reason/FK; migration menambah tier lock dan audit table, tetapi tidak menambahkan state final-submit per Juri. Ini hanya pemeriksaan migration files yang ada, bukan status migrasi database aktif.

## 13. Backend Endpoint Audit

Hasil hitung ulang: **106 deklarasi route Express** pada [backend/server.cjs](../../backend/server.cjs). Endpoint kelompok sensitif yang diverifikasi langsung:

| Kelompok | Route/area yang ditinjau | Kontrol/temuan |
|---|---|---|
| Auth/role | `requireAuth`, `requireStaff`, `requireAdmin`, ownership helper | Role aktif dibaca dari DB; `requireStaff` mencakup `ADMIN/TEAM/TIM_REKAP`; Super Admin terpisah dari username/email |
| Staff event | `/api/organizer/events/:eventId/staff` GET/POST/PATCH/DELETE | Ownership/eventId check ada; creation membuat akun baru; satu division per assignment |
| Juri | `/api/admin/events/:eventId/judge-assignments`, `/api/admin/assign-judge` | Memvalidasi role/status Juri dan kategori; pelaksana memakai `requireStaff` |
| Scoring | publication, lock, upload, score, recap, tier, Grand Final, nomor, ranking, audit | Organizer owner diperbolehkan pada helper generik; score-edit dipakai juga untuk konfigurasi peserta; `null` menghapus score |
| Registration/proof | `/api/registrations/:id/payment-proof`, preview, files, registration status | Ownership event untuk Organizer ada; Organizer masih dapat melihat proof |
| Ticket/finance | ticket-config GET/PUT, `/api/admin/events/:id/summary`, `/api/admin/payments` | Harga dapat ditulis pemilik event; summary terbatas; detail pembayaran melalui staff |
| User/deletion | create/status/delete user, scoring format DELETE, catalog DELETE | Admin lifecycle Super Admin tidak tersedia; Admin dapat menghapus data non-kritis permanen |

**Catatan kelengkapan:** deklarasi route sudah dihitung ulang dan seluruh kelompok terkait kebijakan ditemukan melalui pencarian source. Audit ini bukan runtime fuzzing, bukan pemeriksaan setiap payload pada 106 route, dan tidak membuktikan semua jalur akses produksi.

## 14. Next.js Route dan Frontend Audit

- Inventaris menemukan 21 page files. Halaman role yang ditemukan adalah Juri dan Peserta; tidak ditemukan halaman/dashboard Admin, Organizer, atau Panitia di Next.js.
- Inventaris menemukan 22 API Route Handler files. Tidak ditemukan file middleware Next.js maupun Server Actions pada pola yang dicari.
- Layout Juri/Peserta melakukan role check server-side. Root layout tidak menerapkan guard karena juga membungkus halaman publik.
- API Peserta menggunakan `requireParticipant`; route riwayat membatasi query dengan `userId` aktif dan profile memakai `id` user aktif. Ini kontrol ownership yang sesuai pada route yang diperiksa.
- Beberapa Route Handler Next.js berinteraksi langsung dengan Prisma dan menerapkan business logic/authorization sendiri, termasuk profil, scoring Juri, dan endpoint scoring legacy. Ini tidak sesuai keputusan bahwa Express adalah satu-satunya sumber business logic/otorisasi dan Next route hanya BFF tipis.
- Repo masih memiliki entry Vite `src/App.jsx` beserta dashboard Admin/Organizer/Panitia/Juri/Peserta. `npm run build` menjalankan build Vite dan Next. Workflow deploy yang tersedia menjalankan `npm run build` dan memeriksa service Next; apakah Vite benar-benar tersaji untuk pengguna produksi hanya dapat dipastikan dari konfigurasi/runtime server.
- Visibilitas tombol/menu tidak digunakan sebagai bukti otorisasi; penilaian di atas didasarkan pada API backend.

## 15. Database dan Prisma Audit

| Objek | Bukti source | Gap penting |
|---|---|---|
| Role | `UserRole` sembilan nilai | Tidak ada mapping formal tujuh role/Super Admin/Pengunjung |
| Event owner | `Event.organizerId` FK ke User, cascade | Tidak ada endpoint delete event yang aman; cascade dapat menghapus data operasional |
| Panitia | `EventStaffAccess` satu `division`, `permissions` string-array, unique event/user | Tidak mendukung beberapa divisi per event/user |
| Juri | `JudgeAssignment` unik event/judge, kategori string-array | Tidak mengikat hak assignment hanya kepada Admin/SA saat `requireStaff` mencakup role tambahan |
| Skor | `CompetitionScore` nilai aktual, tidak ada final-submitted state | Finalisasi tier boolean; tidak ada status final per Juri/peserta |
| Audit skor | actor/old/new/timestamp | Tidak ada reason/FK, tidak ada global immutable audit log |
| Finance | `Payment` dan legacy `Transaction` sama-sama tersedia; `PaymentStatus.REFUNDED` | Fee/refund ledger/net tidak eksplisit; dua model transaksi berpotensi menjadi sumber data ganda |
| Deletion | Beberapa `Cascade`, `SetNull`, `Restrict` | Belum ada bukti backup/recovery, retensi, atau prosedur khusus delete kritis |

Migration history yang direview berisi role migration, assignment Juri, dan migration lock/audit; tidak ada migrasi dijalankan. Kesesuaian schema dengan database yang sedang dipakai production **UNVERIFIED**.

## 16. Test Coverage Audit

Inventory test berisi **24 file**. Yang relevan secara langsung mencakup:

- `tests/roles.test.js`: alias Organizer/staff helper.
- `tests/super-admin.test.js`: username/email helper Super Admin.
- `tests/account-policy.test.cjs`: role akun yang bisa dihapus dan blocker relasi.
- `tests/juri-scoring-config.test.mjs`: pembuatan form scoring berdasarkan assignment/kategori.
- `tests/scoring.test.js` dan test scoring lain: kalkulasi/ranking/format, bukan otorisasi endpoint penuh.
- `tests/participant-history-route.test.mjs`: parsing URL riwayat, bukan pengujian ownership API.

Tidak ditemukan test integrasi/API yang membuktikan role access, permission access, cross-event isolation, ownership Organizer, multi-divisi Panitia, revocation permission pada request berikutnya, Juri final submit, koreksi Admin/Super Admin, permanent deletion, penolakan deletion oleh Admin, IDOR, atau privilege escalation. Suite tidak dijalankan karena tahap ini adalah audit read-only dan tidak memerlukan validasi kode yang diubah.

## 17. Daftar Temuan P0–P3

### GAP-001 — Role Super Admin bergantung pada username/email

- **Modul / role:** identity & authorization; Super Admin, Admin.
- **Kebijakan:** Super Admin harus role resmi; identifikasi tidak boleh berbasis username/email.
- **Status / prioritas:** **CONFLICT / P1**.
- **Bukti:** [`backend/super-admin.cjs:1-11`](../../backend/super-admin.cjs#L1), [`backend/roles.cjs:1-13`](../../backend/roles.cjs#L1), [`prisma/schema.prisma:11-21`](../../prisma/schema.prisma#L11).
- **Aktual:** `isSuperAdminUser` memeriksa username literal atau `SUPER_ADMIN_EMAIL`; enum hanya memiliki `ADMIN` dan tidak mendefinisikan `SUPER_ADMIN`. Selain itu, `requireStaff` mencakup `TEAM/TIM_REKAP` pada endpoint create/status user dan assignment Juri; role tersebut tidak termasuk tujuh role resmi dan belum dipetakan secara eksplisit.
- **Risiko:** hak tertinggi bergantung pada identitas/konfigurasi non-role, sulit diaudit, dan tidak ada batas yang eksplisit antara Admin dan Super Admin.
- **Rekomendasi:** definisikan role/assignment Super Admin yang eksplisit dan terlindungi, migrasikan akun secara terkontrol, audit assignment awal, lalu hapus identifikasi username/email setelah kompatibilitas terverifikasi.
- **Dependensi/dampak data:** perlu pemetaan akun `ADMIN` yang saat ini dianggap Super Admin dan strategi data lama; jangan mengubah akun tanpa inventaris produksi.

### GAP-002 — Super Admin tidak memiliki lifecycle management Admin

- **Modul / role:** user administration; Super Admin.
- **Kebijakan:** Super Admin dapat membuat/mengubah/menonaktifkan Admin; hanya Super Admin boleh mengangkat Admin/Super Admin.
- **Status / prioritas:** **MISSING / P1**.
- **Bukti:** [`backend/server.cjs:482-497`](../../backend/server.cjs#L482), [`backend/server.cjs:5522-5524`](../../backend/server.cjs#L5522), [`backend/server.cjs:5609-5620`](../../backend/server.cjs#L5609), [`src/components/UserManagementDashboard.jsx:147-157`](../../src/components/UserManagementDashboard.jsx#L147).
- **Aktual:** schema pembuatan akun hanya menerima Peserta/Organizer/Juri; status API menolak target staff; tidak ditemukan endpoint perubahan role atau pembuatan Admin/Super Admin.
- **Risiko:** akun Admin tidak dapat dikelola sesuai kebijakan; rotasi/penonaktifan kewenangan platform tidak tersedia melalui fungsi aplikasi.
- **Rekomendasi:** sediakan operasi terpisah yang hanya dapat dilakukan Super Admin, dengan audit identitas, alasan, nilai sebelum/sesudah, serta proteksi terhadap pengubahan diri sendiri.
- **Dependensi/dampak data:** perlu role model resmi dan migrasi role akun lama sebelum UI/API lifecycle dibuka.

### GAP-003 — Organizer dapat mengubah scoring, lock, dan data peserta

- **Modul / role:** scoring, publikasi, participant configuration; Organizer dan Panitia.
- **Kebijakan:** Organizer mengelola operasional event, tetapi tidak mengubah konfigurasi inti scoring atau mengoreksi nilai; permission participant-config terpisah dari score-edit.
- **Status / prioritas:** **CONFLICT / P1**.
- **Bukti:** [`backend/server.cjs:339-369`](../../backend/server.cjs#L339), [`backend/server.cjs:4268`](../../backend/server.cjs#L4268), [`backend/server.cjs:4306-4328`](../../backend/server.cjs#L4306), [`backend/server.cjs:4427-4438`](../../backend/server.cjs#L4427), [`backend/server.cjs:5073-5140`](../../backend/server.cjs#L5073), [`backend/server.cjs:5414`](../../backend/server.cjs#L5414).
- **Aktual:** `requireStaffOrOwnedEvent` melewatkan Organizer pemilik event. Route lock menerima boolean yang dapat membuka tier; upload nilai/rekap, perubahan tier/Grand Final/nomor, publikasi, dan recap memakai helper itu.
- **Risiko:** Organizer dapat mengubah data penilaian atau mengubah keadaan lock sehingga perubahan nilai Juri dapat diteruskan setelah lock dibuka.
- **Rekomendasi:** buat policy endpoint-level: konfigurasi operasi event terpisah dari scoring/admin corrections; Organizer hanya membaca ringkasan/publikasi yang diizinkan; lock/unlock final hanya Admin/Super Admin dengan alasan dan audit.
- **Dependensi/dampak data:** identifikasi nilai/lock yang telah diubah lewat jalur ini dan audit data scoring lama sebelum pengetatan akses.

### GAP-004 — Organizer dapat menetapkan harga tiket

- **Modul / role:** ticketing; Organizer.
- **Kebijakan:** harga tiket hanya Admin/Super Admin; Organizer hanya mengatur nama kategori, kuota, status aktif.
- **Status / prioritas:** **CONFLICT / P1**.
- **Bukti:** [`backend/server.cjs:371-384`](../../backend/server.cjs#L371), [`backend/server.cjs:6286-6298`](../../backend/server.cjs#L6286), [`backend/server.cjs:6347-6375`](../../backend/server.cjs#L6347).
- **Aktual:** helper menerima `ADMIN` atau pemilik event; payload `categories` berisi `price`, dan nilai disimpan ke `TicketCategory` serta `Event.ticketPrice`.
- **Risiko:** pemilik event dapat mengubah nominal yang menjadi dasar checkout dan transaksi.
- **Rekomendasi:** pisahkan endpoint/field harga dari konfigurasi kuota/nama/status dan batasi perubahan harga kepada Admin/Super Admin.
- **Dependensi/dampak data:** perubahan harga tidak boleh mengubah harga transaksi yang telah dibuat; rekonsiliasi order berjalan perlu dipertahankan.

### GAP-005 — Organizer dapat mengakses bukti pembayaran pendaftaran

- **Modul / role:** registrasi, file privat, finance; Organizer dan Panitia berpermission registrations.
- **Kebijakan:** Organizer dilarang melihat detail transaksi individual, identitas pembeli, dan bukti pembayaran.
- **Status / prioritas:** **CONFLICT / P1**.
- **Bukti:** [`backend/server.cjs:2961-2978`](../../backend/server.cjs#L2961), [`backend/server.cjs:5878-5943`](../../backend/server.cjs#L5878), [`backend/server.cjs:5952-5988`](../../backend/server.cjs#L5952).
- **Aktual:** route proof membolehkan Organizer jika `organizerId` cocok; preview mengembalikan `paymentProofUrl`; permission `registrations` juga dapat membuka proof. Route mengembalikan file privat, bukan hanya status “sudah membayar”.
- **Risiko:** bukti transfer dan data finansial individual terlihat oleh role yang dilarang kebijakan; file dapat diunduh melalui URL autentikasi.
- **Rekomendasi:** pisahkan status verifikasi pembayaran dari akses file proof; batasi file ke Admin/Super Admin dan role operasional yang secara eksplisit disetujui kebijakan, tanpa memperluas akses Organizer.
- **Dependensi/dampak data:** tinjau file proof yang sudah disimpan dan kebijakan akses historis; tidak perlu menghapus data untuk membatasi endpoint.

### GAP-006 — Permission Panitia tidak granular sesuai kebijakan

- **Modul / role:** permission Panitia, participant config, scoring.
- **Kebijakan:** `participant-config` permission terpisah; `score-edit` tidak boleh otomatis memberi hak itu; nilai final tidak boleh dihapus oleh Panitia.
- **Status / prioritas:** **CONFLICT / P1**.
- **Bukti:** [`backend/server.cjs:393-410`](../../backend/server.cjs#L393), [`backend/server.cjs:4427-4445`](../../backend/server.cjs#L4427), [`backend/server.cjs:4498-4528`](../../backend/server.cjs#L4498), [`backend/server.cjs:5073-5140`](../../backend/server.cjs#L5073), [`src/components/EventStaffManagement.jsx:4-22`](../../src/components/EventStaffManagement.jsx#L4).
- **Aktual:** allowlist/UI hanya memiliki lima permission dan tidak memuat `participant-config`. Route konfigurasi peserta memakai helper generik `score-edit`. Bulk upload menerima `value: null` dan menghapus row `CompetitionScore`.
- **Risiko:** akses score-edit memberi kewenangan konfigurasi peserta yang tidak seharusnya; nilai dapat dihapus tanpa flow koreksi Admin.
- **Rekomendasi:** tambahkan permission peserta yang independen, enforce permission sesuai operasi, larang Panitia mengubah nilai final, dan sediakan penghapusan/koreksi hanya melalui flow Admin/Super Admin yang diaudit.
- **Dependensi/dampak data:** mapping permission lama dari preset SCORING/CUSTOM perlu dipertahankan atau dikonfirmasi sebelum migrasi.

### GAP-007 — Final-submit Juri dan koreksi Admin tidak memenuhi kebijakan

- **Modul / role:** Juri, scoring, audit; Juri, Organizer, Admin, Super Admin.
- **Kebijakan:** submit final mengunci nilai Juri; hanya Admin/Super Admin dapat mengoreksi melalui mekanisme khusus dengan nilai lama/baru, alasan, waktu, pelaksana.
- **Status / prioritas:** **CONFLICT / P1**.
- **Bukti:** [`backend/server.cjs:4306-4328`](../../backend/server.cjs#L4306), [`backend/server.cjs:4427-4528`](../../backend/server.cjs#L4427), [`app/api/juri/score/route.ts:191-230`](../../app/api/juri/score/route.ts#L191), [`app/api/juri/score/route.ts:300-350`](../../app/api/juri/score/route.ts#L300), [`app/api/scoring/submit/route.ts:26-160`](../../app/api/scoring/submit/route.ts#L26), [`prisma/schema.prisma:372-410`](../../prisma/schema.prisma#L372), [`prisma/schema.prisma:600-629`](../../prisma/schema.prisma#L600).
- **Aktual:** lock berada pada konfigurasi tier, bukan status final tiap Juri/peserta. Organizer dapat mengubah boolean lock. Jalur scoring biasa dapat meng-upsert nilai sampai tier terkunci. Jalur legacy Next `/api/scoring/submit` menulis ke model `Score` tanpa check lock. Audit skor mencatat old/new/actor/time pada sebagian jalur, tetapi schema tidak memiliki reason. Tidak ditemukan endpoint correction khusus.
- **Risiko:** nilai dapat berubah setelah proses final melalui unlock/jalur legacy; tidak ada jejak alasan koreksi yang diwajibkan; dua model skor dapat tidak konsisten.
- **Rekomendasi:** tetapkan status final per assignment/peserta yang tidak dapat dibuka Juri/Organizer; koreksi terpisah, Admin/Super Admin saja, reason wajib, immutable audit; konsolidasikan jalur legacy setelah data dan pemanggilnya diverifikasi.
- **Dependensi/dampak data:** rekonsiliasi record `Score` legacy dengan `CompetitionScore` aktif dan status publikasi sebelum perubahan skema/endpoint.

### GAP-008 — Admin dapat menghapus permanen scoring format dan katalog

- **Modul / role:** deletion; Admin, Super Admin, Tim Rekap.
- **Kebijakan:** hanya Super Admin boleh melakukan permanent delete; Admin tidak boleh menghapus permanen data.
- **Status / prioritas:** **CONFLICT / P1**.
- **Bukti:** [`backend/server.cjs:4996-5010`](../../backend/server.cjs#L4996), [`backend/server.cjs:6762-6770`](../../backend/server.cjs#L6762), [`backend/roles.cjs:1-6`](../../backend/roles.cjs#L1).
- **Aktual:** DELETE scoring format dan catalog menggunakan `requireStaff`; helper mengizinkan `ADMIN`, `TEAM`, dan `TIM_REKAP`.
- **Risiko:** Admin dan role staff tambahan dapat menghapus permanen data konfigurasi/katalog tanpa prosedur khusus.
- **Rekomendasi:** larang Admin pada semua jalur DELETE permanen, batasi penghapusan sesuai role final, dan berikan proses audit/konfirmasi untuk operasi yang memang diperbolehkan Super Admin.
- **Dependensi/dampak data:** pastikan event yang menggunakan format dan referensi katalog tidak kehilangan akses/riwayat sebelum perubahan policy.

### GAP-009 — Prosedur penghapusan kritis dan audit platform tidak ditemukan

- **Modul / role:** deletion, platform audit; Super Admin.
- **Kebijakan:** penghapusan kritis hanya Super Admin melalui prosedur khusus yang mencatat actor, alasan, waktu, dan objek; Super Admin mengakses audit log platform.
- **Status / prioritas:** **MISSING / P1**.
- **Bukti:** [`backend/server.cjs:5654-5700`](../../backend/server.cjs#L5654), [`backend/account-policy.cjs:1-33`](../../backend/account-policy.cjs#L1), [`prisma/schema.prisma:394-410`](../../prisma/schema.prisma#L394).
- **Aktual:** hanya endpoint penghapusan akun menggunakan helper Super Admin, tanpa reason/audit record khusus; target user delete dibatasi pada beberapa role. Audit model yang ditemukan hanya `ScoringAuditLog`; tidak ditemukan global audit log atau endpoint penghapusan khusus payment, transaction, nilai final, event, maupun audit log.
- **Risiko:** penghapusan akun tidak memiliki reason trail; kemampuan kritis Super Admin yang diwajibkan tidak tersedia; operasi DB langsung dapat melewati pencatatan aplikasi.
- **Rekomendasi:** rancang prosedur delete berbasis objek dengan alasan wajib, persetujuan/konfirmasi, audit append-only dan kebijakan recovery/retensi; jangan menambah endpoint hard delete sebelum dampak FK/cascade diuji.
- **Dependensi/dampak data:** inventaris relasi produksi, backup/restore test, retensi pembayaran/nilai/audit dan legal hold.

### GAP-010 — Finance tidak menyediakan fee/refund/net income terpisah

- **Modul / role:** finance/reporting; Organizer, Admin, Super Admin.
- **Kebijakan:** Organizer melihat ringkasan event; Admin/Super Admin melihat detail; laporan memisahkan gross, fee/deduction, refunds, net dengan rumus yang ditetapkan.
- **Status / prioritas:** **MISSING / P1**.
- **Bukti:** [`backend/server.cjs:6395-6464`](../../backend/server.cjs#L6395), [`backend/server.cjs:6701-6708`](../../backend/server.cjs#L6701), [`prisma/schema.prisma:60-68`](../../prisma/schema.prisma#L60), [`prisma/schema.prisma:463-493`](../../prisma/schema.prisma#L463).
- **Aktual:** summary yang ditemukan mengelompokkan tiket/vote settled dan menghitung revenue; `PaymentStatus` memiliki `REFUNDED`, tetapi schema Payment tidak memiliki field fee/deduction/refund amount dan tidak ditemukan kalkulasi gross-fee-refund-net. Route summary rinci menggunakan `requireStaff`, bukan akses Organizer yang dibatasi pada ringkasan.
- **Risiko:** angka keuangan tidak dapat dibuktikan sebagai net income dan tidak membedakan partial refund/biaya; ringkasan Organizer mungkin tidak merepresentasikan seluruh pendapatan event.
- **Rekomendasi:** tetapkan ledger dan definisi sumber angka/provider, expose agregat event scoped bagi Organizer, detail hanya Admin/Super Admin, serta rekonsiliasi rumus dengan transaksi aktual.
- **Dependensi/dampak data:** perlu migrasi/backfill dari `Payment`, legacy `Transaction`, payload provider dan transaksi lama; lakukan rekonsiliasi sebelum laporan dianggap otoritatif.

### GAP-011 — Migrasi frontend Next.js belum mencakup semua role

- **Modul / role:** frontend/dashboard; Admin, Organizer, Panitia, Juri, Peserta, Pengunjung.
- **Kebijakan:** Next.js adalah frontend produksi tunggal untuk semua role; Vite dipensiunkan setelah migrasi fitur selesai dan diverifikasi.
- **Status / prioritas:** **PARTIAL / P1**.
- **Bukti:** inventaris [halaman Next.js](../../app), [dashboard Vite](../../src/App.jsx#L65), [Vite Admin/Organizer dashboard](../../src/App.jsx#L2502), [build scripts](../../package.json#L5).
- **Aktual:** halaman Next yang terinventaris mencakup public, Juri, dan Peserta; tidak ditemukan halaman dashboard Admin, Organizer, atau Panitia. Dashboard role tersebut masih ada di Vite. Build script menjalankan Vite dan Next.
- **Risiko:** fitur dan navigasi role belum berada pada frontend yang ditetapkan; bila Vite masih dilayani di production, ada dua permukaan UI dan potensi kebijakan tidak konsisten.
- **Rekomendasi:** selesaikan parity role di Next dan verifikasi server production memakai Next untuk semua role sebelum memensiunkan Vite.
- **Dependensi/dampak data:** tidak memerlukan perubahan data langsung; perlu migrasi navigasi/URL dan verifikasi sesi lintas frontend.

### GAP-012 — Next.js Route Handler menggandakan otorisasi/business logic Express

- **Modul / role:** arsitektur API; Juri, Peserta.
- **Kebijakan:** Express satu-satunya sumber business logic dan otorisasi; Route Handler Next hanya BFF/proxy tipis.
- **Status / prioritas:** **CONFLICT / P1**.
- **Bukti:** [`app/api/juri/score/route.ts:22-119`](../../app/api/juri/score/route.ts#L22), [`app/api/juri/score/route.ts:191-350`](../../app/api/juri/score/route.ts#L191), [`app/api/scoring/submit/route.ts:26-160`](../../app/api/scoring/submit/route.ts#L26), [`app/api/participant/profile/route.ts:22-90`](../../app/api/participant/profile/route.ts#L22).
- **Aktual:** Route Handler Next membaca Prisma, memverifikasi role/assignment/kriteria, memvalidasi scoring, melakukan transaksi write, dan menulis audit; endpoint Peserta juga membaca/mengubah user langsung. Hanya sebagian jalur Juri (mis. voice note) diproxy ke Express.
- **Risiko:** aturan auth/scoring berbeda antar jalur; perbaikan di Express tidak otomatis melindungi API Next; data skor legacy dan aktif dapat berbeda.
- **Rekomendasi:** inventaris semua Route Handler yang menulis/mengotorisasi, pindahkan aturan domain ke Express, lalu jadikan Next handler proxy yang meneruskan sesi dan memetakan respons/error.
- **Dependensi/dampak data:** konsolidasi scoring/payment memerlukan pemetaan endpoint dan record legacy; jangan menghapus jalur sampai consumer production dipastikan.

### GAP-013 — Panitia tidak dapat dikelola multi-divisi/multi-event sesuai model

- **Modul / role:** assignment Panitia; Organizer, Panitia.
- **Kebijakan:** satu Panitia dapat memiliki beberapa divisi dalam event dan assignment ke beberapa event.
- **Status / prioritas:** **PARTIAL / P2**.
- **Bukti:** [`prisma/schema.prisma:267-279`](../../prisma/schema.prisma#L267), [`backend/server.cjs:808-846`](../../backend/server.cjs#L808), [`src/components/EventStaffManagement.jsx:26-90`](../../src/components/EventStaffManagement.jsx#L26).
- **Aktual:** satu assignment memuat satu division; UI selalu membuat user baru; endpoint menolak email yang sudah ada. Unique event/user meniadakan beberapa baris divisi untuk user yang sama dalam event yang sama. Data model memungkinkan satu user pada event berbeda, tetapi alur manajemen tidak menyediakan attach existing user.
- **Risiko:** duplikasi identitas atau tidak dapat memberi satu Panitia beberapa tanggung jawab; akses lintas event sulit dikelola.
- **Rekomendasi:** tentukan model assignment/divisi many-to-many dan UI untuk memilih user existing, dengan permission tetap di-scope event.
- **Dependensi/dampak data:** migrasi division/permission lama dan penggabungan akun duplicate harus dipetakan sebelum schema berubah.

### GAP-014 — UI Admin/Super Admin tidak menampilkan pemisahan kewenangan final

- **Modul / role:** dashboard/navigasi; Admin, Super Admin.
- **Kebijakan:** Super Admin memiliki panel platform khusus dan seluruh kemampuan Admin; Admin tidak mengakses fungsi platform tertinggi.
- **Status / prioritas:** **PARTIAL / P2**.
- **Bukti:** [`src/App.jsx:2502-2560`](../../src/App.jsx#L2502), [`src/components/UserManagementDashboard.jsx:4-23`](../../src/components/UserManagementDashboard.jsx#L4), [`src/components/UserManagementDashboard.jsx:147-157`](../../src/components/UserManagementDashboard.jsx#L147).
- **Aktual:** Admin/Tim Rekap berbagi dashboard; `ADMIN` dipakai untuk tampilan Admin dan Super Admin dibedakan terutama melalui `canDeleteUsers`; form tidak membuat Admin.
- **Risiko:** UI tidak memberi indikasi konsisten kewenangan platform yang berbeda dan fitur Super Admin yang belum tersedia tidak dapat diakses.
- **Rekomendasi:** setelah role backend resmi ditetapkan, buat navigation capability map dari server policy dan route yang sama-sama diuji.
- **Dependensi/dampak data:** bergantung pada GAP-001/002 dan migrasi role; menyembunyikan tombol bukan pengganti enforcement backend.

### GAP-015 — Audit skor dan cascade belum cukup untuk menjamin integritas penghapusan

- **Modul / role:** database, audit, deletion; semua role pemilik data, Super Admin.
- **Kebijakan:** penghapusan harus mempertahankan integritas; audit kritis harus mencatat pelaksana/alasan/waktu/objek; FK, cascade, backup, dan retensi harus dipertimbangkan.
- **Status / prioritas:** **PARTIAL / P2**.
- **Bukti:** [`prisma/schema.prisma:141-182`](../../prisma/schema.prisma#L141), [`prisma/schema.prisma:224-245`](../../prisma/schema.prisma#L224), [`prisma/schema.prisma:372-410`](../../prisma/schema.prisma#L372), [`prisma/schema.prisma:463-493`](../../prisma/schema.prisma#L463), [`20261212140000_scoring_lock_audit_scanner/migration.sql:1-25`](../../prisma/migrations/20261212140000_scoring_lock_audit_scanner/migration.sql#L1).
- **Aktual:** cascade dari Event/registration dapat menghapus skor dan data turunan; Payment memakai SetNull di beberapa relasi; audit score tidak mempunyai FK untuk actor/resource. Migration audit menambahkan old/new dan actor tetapi tidak reason/FK.
- **Risiko:** hard delete event melalui DB/operasi lain dapat memusnahkan hasil; audit dapat kehilangan referensi kuat; tidak ada bukti backup/recovery atau retensi dari schema.
- **Rekomendasi:** buat deletion impact graph dan retention/backup policy, lakukan restore test, lalu definisikan soft-delete/archive dan pengecualian FK sebelum operasi hard-delete.
- **Dependensi/dampak data:** perlu inventaris database production dan uji pemulihan; jangan menafsirkan cascade sebagai izin untuk menghapus record.

### GAP-016 — Test otorisasi dan skenario wajib belum ditemukan

- **Modul / role:** QA; seluruh role.
- **Kebijakan:** akses role/permission dan semua skenario keamanan yang tercantum harus memiliki test.
- **Status / prioritas:** **MISSING / P2**.
- **Bukti:** inventory `tests/` berisi 24 file; contoh [`tests/roles.test.js`](../../tests/roles.test.js#L1), [`tests/super-admin.test.js`](../../tests/super-admin.test.js#L1), [`tests/account-policy.test.cjs`](../../tests/account-policy.test.cjs#L1), [`tests/juri-scoring-config.test.mjs`](../../tests/juri-scoring-config.test.mjs#L1).
- **Aktual:** coverage yang ditemukan berupa unit test helper/policy/scoring; tidak ditemukan test integrasi API untuk daftar skenario role/permission, cross-event, finalisasi, delete, IDOR, atau privilege escalation pada bagian test yang diinventaris.
- **Risiko:** perubahan role/permission dapat merusak batas akses tanpa kegagalan test yang menangkapnya.
- **Rekomendasi:** susun test matrix berbasis kebijakan final dan jalankan sebagai integration tests terhadap Express dan Next route; validasi response code sekaligus efek database.
- **Dependensi/dampak data:** gunakan fixture terisolasi dan tidak menguji terhadap production.

### GAP-017 — Isolasi lintas event belum dibuktikan secara runtime

- **Modul / role:** event ownership dan IDOR; Organizer, Panitia, Juri.
- **Kebijakan:** data dan operasi harus terisolasi berdasarkan ownership/assignment event.
- **Status / prioritas:** **UNVERIFIED / P2**.
- **Bukti source:** ownership helpers [`backend/server.cjs:339-384`](../../backend/server.cjs#L339), staff routes [`backend/server.cjs:794-876`](../../backend/server.cjs#L794), Juri assignment/query [`backend/server.cjs:4803-4960`](../../backend/server.cjs#L4803).
- **Aktual:** jalur yang ditinjau memasukkan `eventId`/owner/assignment dalam check; test cross-event tidak ditemukan dan tidak ada request runtime.
- **Risiko:** kemungkinan bug pada route alternatif, session, cache, atau kombinasi ID tidak dapat dikesampingkan dari bukti statis.
- **Rekomendasi:** uji pemilik A vs event B, Panitia assignment A vs B, Juri kategori tidak ditugaskan, dan perubahan permission antar request pada seluruh route sensitif.
- **Dependensi/dampak data:** tidak ada perubahan data sebelum hasil runtime test dievaluasi.

### GAP-018 — Deployment aktif dan status migrasi database belum diverifikasi

- **Modul / role:** produksi, frontend, Prisma; semua role.
- **Kebijakan:** Next menjadi frontend produksi tunggal; source schema/migration sesuai dengan database yang melayani aplikasi.
- **Status / prioritas:** **UNVERIFIED / P2**.
- **Bukti source:** [`package.json:5-18`](../../package.json#L5), [deployment workflow](../../.github/workflows/deploy.yml#L55).
- **Aktual:** build repository mencakup Vite dan Next; workflow mem-build dan memeriksa Next, tetapi proses production aktif, traffic routing, versi schema database, status migration, dan hasil deployment tidak diperiksa.
- **Risiko:** keberadaan route di source tidak membuktikan route tersebut aktif atau schema sudah diterapkan; status frontend produksi tidak dapat dipastikan statis.
- **Rekomendasi:** lakukan verifikasi deployment/read-only runtime dan migration status melalui prosedur akses yang disetujui sebelum menyimpulkan parity produksi.
- **Dependensi/dampak data:** tidak ada koneksi/query database atau tindakan deploy yang dilakukan dalam audit ini.

### Ringkasan prioritas

| Prioritas | Jumlah | Temuan |
|---|---:|---|
| P0 | 0 | Tidak ada temuan yang terbukti memenuhi ambang P0 dari bukti statis yang dikumpulkan |
| P1 | 12 | GAP-001 s.d. GAP-012 |
| P2 | 6 | GAP-013 s.d. GAP-018 |
| P3 | 0 | Tidak ada temuan nonkritis yang dipisahkan sebagai P3 |

### Ringkasan status temuan

| Status | Jumlah temuan | Catatan |
|---|---:|---|
| COMPLIANT | 0 temuan | Kontrol yang sesuai dicatat terpisah sebagai kontrol positif, bukan sebagai temuan |
| PARTIAL | 4 | GAP-011, GAP-013, GAP-014, GAP-015 |
| MISSING | 4 | GAP-002, GAP-009, GAP-010, GAP-016 |
| CONFLICT | 8 | GAP-001, GAP-003 s.d. GAP-008, GAP-012 |
| UNVERIFIED | 2 | GAP-017, GAP-018 |

### Kontrol yang sesuai secara statis (bukan temuan)

1. Pemeriksaan ownership event membatasi sejumlah route Organizer ke `organizerId` miliknya.
2. Permission Panitia dibaca ulang dari database di helper request backend, sehingga bukan hanya klaim permission lama di frontend/token.
3. API Peserta yang ditinjau membatasi profile/registrasi berdasarkan ID user aktif.
4. Endpoint scoring Juri aktif yang ditinjau memverifikasi role/status akun dan assignment kategori; ini tidak memperbaiki gap final-submit, endpoint legacy, atau role pelaksana assignment.

## 18. Risiko Migrasi Data dan Kompatibilitas

1. **Role:** alias `PESERTA/PARTICIPANT`, `PENYELENGGARA/ORGANIZER`, `TEAM/TIM_REKAP`, dan akun `ADMIN` yang dikenali sebagai Super Admin perlu dipetakan sebelum mengubah enum. Jangan menganggap satu alias pasti setara tanpa inventaris data.
2. **Panitia:** satu string division dan permission array harus dipetakan ke model multi-divisi baru. Akun Panitia yang mungkin dibuat terpisah dengan email berbeda perlu identifikasi; jangan auto-merge berdasarkan nama.
3. **Scoring:** ada model legacy `Score` dan model `CompetitionScore`, serta beberapa jalur Next/Express. Rekonsiliasi event, participant, registration, assignment, kategori, nilai dan log sebelum menghapus jalur legacy.
4. **Finalisasi/audit:** nilai yang saat ini hanya memiliki tier lock tidak memiliki status final per Juri. Data masa lalu tidak dapat diasumsikan telah melalui final submit; migrasi harus memberi status yang dapat ditelusuri atau mempertahankan ketidakpastian.
5. **Finance:** `Payment` dan `Transaction` sama-sama tersedia. Fee/refund/net tidak bisa di-backfill akurat tanpa sumber provider/ledger dan definisi accounting; status `REFUNDED` bukan nilai refund parsial.
6. **Deletion:** `Cascade`, `SetNull`, dan `Restrict` memiliki konsekuensi berbeda. Backup/restore, retensi, dan legal hold wajib diuji sebelum memperkenalkan permanent delete event/payment/audit.
7. **Frontend/session:** NextAuth dan Express memiliki jalur auth/session bersama namun juga melakukan pemeriksaan role sendiri. Peralihan frontend harus memverifikasi cookie, expiry, authVersion, role change, dan revoke permission.

## 19. Rekomendasi Urutan Perbaikan

Urutan berikut berdasarkan dependensi dan risiko, bukan persetujuan implementasi:

1. **Tetapkan model identitas dan kewenangan final terlebih dahulu:** mapping tujuh role, role Super Admin eksplisit, definisi role legacy `TEAM/TIM_REKAP`, serta pemetaan Pengunjung.
2. **Tutup batas akses yang berdampak langsung pada data:** batasi harga tiket, proof pembayaran, scoring/lock Organizer, permission Panitia, endpoint DELETE Admin, serta endpoint legacy scoring. Tambahkan regression tests sebelum mengubah perilaku.
3. **Definisikan state final dan koreksi:** tentukan unit final-submit, siapa yang dapat mengunci/membuka, dan bentuk audit koreksi dengan alasan wajib; audit/migrasikan nilai legacy sebelum perubahan.
4. **Rancang deletion dan keuangan berdasarkan integritas data:** sepakati retention/backup/recovery dan relasi FK sebelum hard delete; tentukan ledger gross/fees/refunds/net dan rekonsiliasi `Payment`/`Transaction`.
5. **Konsolidasikan backend sebagai sumber kebijakan:** pindahkan business logic/otorisasi dari Next Route Handlers ke Express, lalu jadikan Next BFF; pertahankan jalur lama sampai pemanggil dan data production terverifikasi.
6. **Lengkapi parity frontend:** migrasikan Admin, Organizer, dan Panitia ke Next; verifikasi menu/action vs server permission, lalu pastikan deployment hanya melayani Next sebelum pensiun Vite.
7. **Verifikasi runtime/produksi:** lakukan integration tests matrix role, event-isolation, revoke, final scoring, deletion, finance reconciliation, migration status, backup restore, dan routing produksi. Rilis perubahan hanya setelah hasilnya disetujui.

## 20. Daftar Hal yang Memerlukan Runtime Verification

### Fakta yang dibuktikan secara statis

- Jumlah deklarasi route Express pada source saat ini 106.
- Enum role, helper Super Admin, allowlist permission Panitia, middleware ownership/staff, kondisi ticket-price, akses bukti pembayaran, flow delete, struktur score/audit/payment, dan Route Handler Next yang dibahas di atas.
- Inventaris 22 API Route Handler Next, 21 page files, 24 test files, dan 33 migration SQL files.
- Tidak ditemukan pola file Next middleware atau Server Actions di inventaris file.

### Belum terbukti tanpa runtime/build/integration/production

- Apakah Organizer/Panitia/Juri benar-benar dapat mengakses setiap route terkait setelah deployment dan konfigurasi reverse proxy.
- Isolasi lintas event/IDOR untuk seluruh route alternatif, termasuk kombinasi ID registration/event/assignment.
- Apakah pencabutan permission langsung berlaku pada request berikutnya dengan cookie/session/cache production.
- Apakah endpoint legacy `/api/scoring/submit` masih dipanggil atau dapat mencapai model data yang dipakai UI/rekap produksi.
- Apakah setiap jalur submit final mengunci score pada tier maupun per-Juri; apakah unlock/correction meninggalkan jejak yang dibutuhkan.
- Apakah role pengguna di DB production sesuai dengan mapping yang dimaksud dan siapa akun yang memenuhi helper Super Admin.
- Apakah proses production melayani Next saja atau masih mengekspos Vite; build workflow saja tidak membuktikan routing aktif.
- Status migrasi database aktual, kesesuaian schema, foreign key yang benar-benar terpasang, orphan record, dan migration failure/repair history.
- Rekonsiliasi jumlah gross/fees/refunds/net dengan payment provider, termasuk refund parsial, chargeback, pending, dan duplicate notification.
- Efek nyata cascade/SetNull/Restrict terhadap backup, restore, riwayat transaksi, nilai, tiket, dan audit log.
- Uji test integrasi/authorization yang tidak ditemukan dalam inventory statis.

**Penutup:** laporan ini hanya mengidentifikasi kesenjangan dan rekomendasi. Tidak ada implementasi yang dimulai; keputusan roadmap dan rekomendasi tetap memerlukan persetujuan pemilik produk.
