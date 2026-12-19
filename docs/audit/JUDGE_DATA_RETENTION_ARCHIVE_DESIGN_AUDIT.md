# Audit Desain Retensi Data Juri saat Arsip Event dan Pendaftaran

**Cakupan:** pemeriksaan statis terhadap schema Prisma, migration SQL, backend Express, dan pemanggilan UI. Tidak ada source code, schema, migration, atau database yang diubah. Tidak ada migration atau operasi database yang dijalankan.

## 1. Kondisi schema saat ini

### Event dan EventRegistration

- `EventStatus` hanya memiliki `PENDING`, `APPROVED`, `REJECTED`, dan `COMPLETED`; `RegistrationStatus` hanya memiliki `PENDING`, `APPROVED`, dan `REJECTED`. Model `Event` memiliki `isCompleted`, tetapi model `Event` maupun `EventRegistration` tidak memiliki `isArchived`, `archivedAt`, `deletedAt`, atau padanan arsip. ([schema.prisma](../../prisma/schema.prisma#L35), [schema.prisma](../../prisma/schema.prisma#L42), [schema.prisma](../../prisma/schema.prisma#L142), [schema.prisma](../../prisma/schema.prisma#L226))
- Status yang ada merepresentasikan persetujuan/penyelesaian proses, bukan arsip. Migration `gelombang1_schema` menyelaraskan `isCompleted` dengan status `COMPLETED`; ia tidak menambahkan mekanisme arsip. ([migration.sql](../../prisma/migrations/20261212130000_gelombang1_schema/migration.sql#L9))
- `EventRegistration.eventId` wajib dan relasinya ke `Event` memakai `onDelete: Cascade`. ([schema.prisma](../../prisma/schema.prisma#L226))

### Data penilaian dan audit

- `JudgeScoreSubmission` mempunyai relasi cascade ke `Event` dan ke `EventRegistration` (FK gabungan `registrationId,eventId`). ([schema.prisma](../../prisma/schema.prisma#L365))
- `CompetitionScore` mempunyai relasi cascade ke `Event` dan `EventRegistration`; relasi ke `ScoringCriterion` menggunakan `Restrict`. ([schema.prisma](../../prisma/schema.prisma#L395))
- `ScoringAuditLog` menyimpan `eventId` dan `registrationId` sebagai kolom teks biasa, tanpa relasi Prisma/FK ke kedua parent. Karena itu penghapusan parent tidak menghapus baris audit melalui FK, tetapi dapat menjadikan baris tersebut orphan dan tidak dapat dibuka lewat API audit saat ini. ([schema.prisma](../../prisma/schema.prisma#L434))
- Sebagai data terkait penilaian, `JudgeVoiceNote` juga memakai cascade ke Event dan EventRegistration; penghapusan parent dapat menghilangkan metadata bukti audio tersebut. ([schema.prisma](../../prisma/schema.prisma#L452))

## 2. Mekanisme arsip/nonaktif yang tersedia

Tidak ditemukan mekanisme arsip/nonaktif khusus pada dua model tersebut. `isCompleted` dan status Event digunakan untuk alur operasional:

- API publik menampilkan Event berstatus `APPROVED` atau `COMPLETED`; detail Event menggunakan filter yang sama. ([server.cjs](../../backend/server.cjs#L2666), [server.cjs](../../backend/server.cjs#L2732))
- Daftar assignment Juri hanya memuat Event `APPROVED`, dan konteks penilaian Juri menolak Event selain `APPROVED`. Mengubah status menjadi `COMPLETED` karena itu mematikan akses penilaian Juri, sementara Event tetap tampil secara publik. ([server.cjs](../../backend/server.cjs#L1728), [server.cjs](../../backend/server.cjs#L1888))
- Endpoint status Event menerima `APPROVED`, `REJECTED`, `COMPLETED` serta `isCompleted`; implementasi memungkinkan pembukaan kembali status tertentu. Status tersebut tidak menyediakan keadaan “arsip” yang berbeda dari persetujuan/penyelesaian. ([server.cjs](../../backend/server.cjs#L6625))
- Pendaftaran berstatus selain `APPROVED` tidak masuk ke konteks penilaian Juri. Status `REJECTED` adalah hasil proses verifikasi dan dapat diubah lewat endpoint status pendaftaran, bukan status arsip. ([server.cjs](../../backend/server.cjs#L1895), [server.cjs](../../backend/server.cjs#L7321))

**Kesimpulan:** memakai `COMPLETED` atau `REJECTED` sebagai pengganti arsip akan mengubah visibilitas dan/atau akses kerja. Tidak ada bukti bahwa penggunaan ulang status itu setara dengan keputusan Opsi B.

## 3. Endpoint dan file terkait

### Endpoint yang ditemukan

- Event dibuat melalui `POST /api/events` dan diubah melalui `PATCH /api/events/:id`; perubahan status dikelola melalui `PATCH /api/admin/events/:id/status`. ([server.cjs](../../backend/server.cjs#L2905), [server.cjs](../../backend/server.cjs#L2964), [server.cjs](../../backend/server.cjs#L6625))
- Pendaftaran peserta dibuat melalui alur `POST /api/events/:eventId/register`; perubahan status pendaftaran ditangani `PATCH /api/admin/registrations/:id/status`. ([server.cjs](../../backend/server.cjs#L3334), [server.cjs](../../backend/server.cjs#L7321))
- Pemeriksaan route Express menemukan **tidak ada** handler DELETE untuk Event atau EventRegistration. Daftar handler `app.delete` yang ada hanya untuk akses staf Event, format penilaian, akun, dan katalog. API yang tidak terdaftar jatuh ke 404 `/api`. ([server.cjs](../../backend/server.cjs#L1001), [server.cjs](../../backend/server.cjs#L5921), [server.cjs](../../backend/server.cjs#L6511), [server.cjs](../../backend/server.cjs#L7619), [server.cjs](../../backend/server.cjs#L7713))
- Walau demikian, `ParticipantConfigurationSection` menampilkan tombol hapus peserta dan mengirim `DELETE /admin/scoring/:eventId/participants/:registrationId`. Tidak ditemukan handler Express untuk path tersebut; berdasarkan router saat ini permintaan akan berakhir pada handler 404, bukan menghapus ataupun mengarsipkan pendaftaran. Teks UI yang menyatakan data nilai/transaksi akan dipertahankan belum dibuktikan oleh handler yang tersedia. ([ParticipantConfigurationSection.jsx](../../src/components/ParticipantConfigurationSection.jsx#L109), [server.cjs](../../backend/server.cjs#L7713))

### Penghapusan akun Organizer

`DELETE /api/admin/users/:id` memindahkan kepemilikan Event ke akun Super Admin sebelum menghapus akun target yang memiliki Event. Maka endpoint ini tidak tampak menghapus Event melalui FK cascade selama transaksi transfer berhasil. Namun FK `Event.organizerId` sendiri tetap `ON DELETE CASCADE`, sehingga jalur penghapusan akun/SQL lain yang tidak melakukan transfer dapat menghapus Event dan turunannya. ([server.cjs](../../backend/server.cjs#L6511), [server.cjs](../../backend/server.cjs#L6544), [server.cjs](../../backend/server.cjs#L6550), [schema.prisma](../../prisma/schema.prisma#L145))

## 4. Relasi dan operasi yang berisiko menghapus data

### Penghapusan Event

Migration dasar menetapkan FK `EventRegistration.eventId`, `CompetitionScore.eventId`, dan beberapa tabel anak lain ke Event dengan `ON DELETE CASCADE`. Schema saat ini juga menyatakan cascade untuk `JudgeScoreSubmission.eventId`. Jika penghapusan Event berhasil, FK tersebut dapat menghapus pendaftaran, submission Juri, dan CompetitionScore yang terkait. ([migration.sql](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L332), [migration.sql](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L362), [schema.prisma](../../prisma/schema.prisma#L368))

### Penghapusan EventRegistration

FK `CompetitionScore.registrationId` dan FK gabungan `JudgeScoreSubmission.registrationId,eventId` memakai `ON DELETE CASCADE`. Penghapusan satu pendaftaran karena itu dapat menghapus riwayat nilai/submission-nya. `JudgeVoiceNote` juga mengikuti cascade. ([migration.sql](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L365), [schema.prisma](../../prisma/schema.prisma#L370), [schema.prisma](../../prisma/schema.prisma#L400), [schema.prisma](../../prisma/schema.prisma#L457))

### Operasi nilai langsung

Di endpoint upload skor, entri dengan `score.value === null` menjalankan `competitionScore.deleteMany`. Dalam alur yang sama backend menulis `ScoringAuditLog` berisi nilai lama dan nilai baru. Ini bukan penghapusan parent/arsip, tetapi membuktikan ada operasi backend yang menghapus baris `CompetitionScore` secara langsung; karena Opsi B mensyaratkan retensi nilai, semantik penghapusan skor ini perlu diputuskan terpisah sebelum mengklaim seluruh CompetitionScore selalu dipertahankan. ([server.cjs](../../backend/server.cjs#L5349), [server.cjs](../../backend/server.cjs#L5425), [server.cjs](../../backend/server.cjs#L5443))

Tidak ditemukan operasi delete langsung pada `JudgeScoreSubmission` atau `ScoringAuditLog` dalam pencarian backend. Assignment Juri memiliki `deleteMany` saat assignment diganti, tetapi itu menghapus penugasan, bukan skor/submission/audit. ([server.cjs](../../backend/server.cjs#L5813))

## 5. Retensi dan akses data historis

- Selama parent masih ada, dashboard peserta mengambil semua `EventRegistration` milik pengguna tanpa filter status dan menyertakan informasi Event; jadi status pendaftaran yang berubah tidak dengan sendirinya menghapus riwayat dari endpoint peserta. ([server.cjs](../../backend/server.cjs#L1313))
- API ringkasan Event Admin mencari Event dan pendaftaran tanpa memfilter status Event atau pendaftaran. Endpoint scoring Admin juga menggunakan `getScoringEvent` yang memuat Event berdasarkan ID; daftar registrasi untuk scoring dibatasi pada yang `APPROVED`. Ini memberi akses laporan untuk data yang masih memenuhi filter, tetapi tidak membuktikan hasil historis dari pendaftaran non-approved tetap muncul. ([server.cjs](../../backend/server.cjs#L4934), [server.cjs](../../backend/server.cjs#L5233), [server.cjs](../../backend/server.cjs#L7252))
- Endpoint audit memerlukan Event yang dapat diotorisasi dan lebih dahulu mencari EventRegistration yang masih ada; setelah pendaftaran dihapus, baris `ScoringAuditLog` yang tersisa tidak dapat diambil melalui endpoint ini. Jika Event dihapus, otorisasi Organizer juga tidak dapat memvalidasi kepemilikan Event. ([server.cjs](../../backend/server.cjs#L347), [server.cjs](../../backend/server.cjs#L5280))
- Pengarsipan dengan mempertahankan row parent berpotensi menjaga join dan akses historis, tetapi semua filter publik/operasional harus membedakan daftar aktif dari akses historis secara eksplisit. Saat ini belum ada flag yang dapat dipakai untuk itu.

## 6. Migration yang ditinjau dan risiko skema

Penelusuran seluruh migration yang menyentuh `Event`, `EventRegistration`, `CompetitionScore`, `JudgeScoreSubmission`, atau `ScoringAuditLog` mencakup migration pembentukan schema dasar, tiered scoring, perubahan autentikasi/score, penambahan `judgeId`, perubahan detail dan status pendaftaran, re-registration, scoring recap, audit lock, voice note, serta submission individual.

Temuan migration yang langsung berpengaruh pada retensi:

1. `20261022211813_update_skema_database` membuat relasi cascade utama untuk EventRegistration dan CompetitionScore, juga cascade Event ke Organizer. ([migration.sql](../../prisma/migrations/20261022211813_update_skema_database/migration.sql#L326))
2. `20261022234803_update_skema_database` secara eksplisit menghapus kolom `CompetitionScore.judgeId` dan tabel assignment/format terkait; file migration memperingatkan bahwa data kolom/tabel tersebut hilang. Migration `20261112100000_event_judge_assignments` kemudian menambahkan kembali kolom nullable `judgeId`. Status apakah migration-migration tersebut sudah pernah diterapkan pada database yang dipakai **tidak diperiksa**; riwayat atribusi Juri yang hilang tidak dapat dipastikan dari file source saja. ([migration.sql](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L4), [migration.sql](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L51), [migration.sql](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L34))
3. `20261212140000_scoring_lock_audit_scanner` membuat `ScoringAuditLog` tanpa FK ke Event/Registration; migration `20261214100000_individual_judge_score_submissions` melakukan backfill submission dari CompetitionScore dan menambahkan FK submission dengan cascade. File migration tersedia, tetapi tidak menjadi bukti bahwa migration telah diterapkan. ([migration.sql](../../prisma/migrations/20261212140000_scoring_lock_audit_scanner/migration.sql#L1), [migration.sql](../../prisma/migrations/20261214100000_individual_judge_score_submissions/migration.sql#L56), [migration.sql](../../prisma/migrations/20261214100000_individual_judge_score_submissions/migration.sql#L100))

**Status database tidak diketahui:** tidak ada pemeriksaan koneksi, tabel `_prisma_migrations`, constraint aktual, jumlah orphan, atau data historis yang dijalankan. Schema/migration source dapat berbeda dari database yang aktif.

## 7. Kesenjangan terhadap Opsi B dan perubahan minimum

### Kesenjangan

1. Belum ada field, endpoint, atau UI untuk arsip Event/EventRegistration.
2. FK cascade memungkinkan hilangnya `JudgeScoreSubmission`, `CompetitionScore`, dan bukti `JudgeVoiceNote` bila parent dihapus.
3. `ScoringAuditLog` selamat secara fisik dari cascade karena tidak memiliki FK, tetapi tidak dapat ditelusuri lewat API saat parent yang dibutuhkan endpoint hilang.
4. Tombol hapus pendaftaran di UI tidak memiliki handler backend yang ditemukan; tidak dapat dianggap sebagai mekanisme arsip atau perlindungan data.
5. Upload skor mempunyai jalur eksplisit menghapus row nilai saat input bernilai `null`; keputusan retensi nilai pada operasi koreksi/impor perlu dipisahkan dari arsip parent.
6. Menggunakan status `COMPLETED`/`REJECTED` untuk arsip akan mengubah perilaku publik, scoring Juri, atau proses verifikasi.

### Perubahan minimum yang disarankan untuk tahap implementasi

- Tambahkan penanda arsip yang berbeda dari status proses pada Event dan EventRegistration, misalnya `archivedAt` nullable; arsip/unarsip hanya mengubah penanda, tidak menghapus row atau mengubah status/relasi penilaian. Jangan melakukan backfill berdasarkan `COMPLETED` atau `REJECTED` tanpa keputusan bisnis eksplisit.
- Sediakan endpoint Express untuk arsip/unarsip dengan autentikasi, otorisasi, dan audit actor yang sesuai pola backend. Perbarui daftar operasional agar mengecualikan arsip sesuai kebijakan; sediakan akses riwayat Admin/Organizer/Peserta/Juri yang dibutuhkan tanpa menghilangkan hasil historis.
- Ganti tombol hapus peserta pada `ParticipantConfigurationSection` menjadi tindakan arsip yang terhubung ke endpoint nyata, atau sembunyikan/tutup tindakan itu sampai endpoint arsip tersedia. Jangan membuat endpoint hard-delete yang mengabaikan Opsi B.
- Untuk defense-in-depth, ubah FK Event/Registration dari baris `JudgeScoreSubmission` dan `CompetitionScore` agar parent tidak dapat menghapus child bernilai (misalnya constraint `RESTRICT`), setelah memeriksa constraint aktual dan memastikan strategi penghapusan Event yang tidak memiliki riwayat tetap dikehendaki.
- Pertahankan `ScoringAuditLog` sebagai append-only. Tambahkan guard penghapusan parent yang juga memeriksa keberadaan audit log; perubahan relasional untuk audit log memerlukan inventarisasi orphan dan penanganan `eventId` kosong/`registrationId` null terlebih dahulu.
- Tinjau terpisah semantik input `score.value === null`: apakah itu koreksi yang boleh menghapus nilai saat ini tetapi mempertahankan perubahan dalam audit, atau apakah baris nilai harus dipertahankan. Audit ini tidak mengubah perilaku tersebut.

### File yang kemungkinan terdampak

- [prisma/schema.prisma](../../prisma/schema.prisma) dan migration Prisma baru yang bersifat additive/constraint-safe.
- [backend/server.cjs](../../backend/server.cjs) untuk endpoint, pemeriksaan akses, filter aktif/arsip, akses riwayat, audit, serta perlindungan penghapusan.
- [src/components/ParticipantConfigurationSection.jsx](../../src/components/ParticipantConfigurationSection.jsx) dan [src/App.jsx](../../src/App.jsx) untuk mengganti tindakan hapus yang tidak tersambung.
- Komponen/halaman daftar Event, portal peserta, dashboard Juri/Admin/Organizer dan pemanggil endpoint terkait di `src/`/`app/`, setelah daftar seluruh call-site ditentukan saat implementasi.
- Tes backend, migration/schema checks, dan dokumentasi parity/retensi yang relevan.

## 8. Strategi migration aman

1. Sebelum implementasi, verifikasi status migration terhadap database target secara read-only, skema FK aktual, dan jumlah/keterkaitan row untuk EventRegistration, CompetitionScore, JudgeScoreSubmission, ScoringAuditLog, serta voice note. Jangan menganggap migration submission sudah diterapkan.
2. Buat migration **additive** untuk penanda arsip nullable dengan nilai awal `NULL`; jangan menghapus, memindahkan, atau mengubah status/data existing. Jangan mengarsipkan otomatis Event `COMPLETED` atau pendaftaran `REJECTED`.
3. Bila FK perlu diubah menjadi restriktif, lakukan sebagai migration terpisah setelah constraint aktual dan data orphan/duplikat diverifikasi. Uji jalur rollback/restore pada salinan database, bukan dengan operasi destructive terhadap database produksi.
4. Pertahankan migration submission individual Juri sebagai migration terpisah; verifikasi apakah sudah applied sebelum menentukan urutan atau membuat migration baru. File migration saja bukan bukti penerapan.
5. Arsip tidak boleh menghapus data nilai. Jika koreksi nilai dengan `null` dipertahankan, pastikan audit log tetap menjadi bukti perubahan dan keputusan retensi baris `CompetitionScore` terdokumentasi.

## 9. Risiko yang belum dapat dipastikan

- Status migration dan constraint di database aktual, data orphan, serta jumlah row yang akan terdampak.
- Apakah terdapat operasi SQL manual, job eksternal, atau akses database di luar route yang diperiksa.
- Kebijakan tampilan Event/pendaftaran arsip untuk pengunjung publik, peserta, Juri, Organizer, dan Admin; khususnya apakah hasil Event arsip tetap publik.
- Kebijakan arsip pendaftaran: apakah tetap dihitung terhadap kuota/laporan, dapat dipulihkan, dan apakah arsip boleh dilakukan saat pembayaran atau proses pendaftaran masih berjalan.
- Apakah setiap penghapusan nilai `null` pada upload memang dimaksudkan sebagai koreksi nilai atau ada use case lain.
- Apakah data `ScoringAuditLog` existing memiliki `eventId` valid dan dapat dikaitkan ke pendaftaran yang masih ada.

## Kesimpulan akhir

**STATUS: BELUM SIAP IMPLEMENTASI.**

**BLOCKER:**
- Belum ada mekanisme arsip dan belum ditetapkan filter/akses historis untuk tiap role.
- FK cascade pada submission dan skor dapat menghapus riwayat jika parent dihapus.
- Rute audit bergantung pada parent yang masih ada, sedangkan ScoringAuditLog tidak memiliki relasi FK.
- Tombol penghapusan pendaftaran tidak memiliki handler backend; tujuan kebijakan yang dimaksud oleh UI belum terwujud.
- Status migration dan skema aktual database belum diketahui.
- Operasi upload skor dengan nilai `null` menghapus row CompetitionScore dan memerlukan keputusan retensi terpisah.

**KEPUTUSAN YANG SUDAH TERPENUHI:**
- Belum ada implementasi arsip yang melanggar Opsi B. Backend yang diperiksa tidak menyediakan DELETE langsung untuk Event atau EventRegistration.
- Endpoint penghapusan akun yang diperiksa memindahkan Event milik akun target sebelum menghapus akun tersebut.
- ScoringAuditLog tidak dihapus melalui FK cascade karena tidak mempunyai FK; namun keterlacakan setelah parent dihapus tidak terjamin.

**PERUBAHAN MINIMAL YANG DIPERLUKAN:**
- Tambahkan penanda arsip terpisah untuk Event dan EventRegistration, endpoint Express berotorisasi, filter daftar operasional dan jalur baca historis.
- Cegah hard-delete terhadap parent yang memiliki submission/nilai/audit; gunakan constraint restriktif untuk submission/nilai setelah validasi database.
- Ganti tombol hapus peserta yang tidak tersambung menjadi aksi arsip setelah kontrak backend dipastikan.
- Putuskan secara eksplisit retensi nilai ketika upload mengirim `null`; jangan mengubah perilaku ini tanpa persetujuan.

**VERIFIKASI YANG DIPERLUKAN:**
- Sebelum implementasi: status migration/constraint dan integritas relasi pada database target secara read-only; inventaris semua call-site dan aturan akses per role.
- Setelah implementasi: uji arsip/unarsip untuk Event dan pendaftaran dengan/ tanpa skor, submission, pembayaran, dan audit; pastikan semua row penilaian tetap ada dan dapat dibaca sesuai permission.
- Uji penghapusan parent ditolak bila ada riwayat; uji publikasi/daftar aktif tidak menampilkan arsip sesuai keputusan produk sementara jalur historis tetap tersedia.
- Uji migrasi pada salinan database, jalankan tes backend/frontend terkait, dan verifikasi status migration tanpa menjalankan migration pada produksi.
