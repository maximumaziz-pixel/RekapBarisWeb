# Verifikasi Krusial Step 1 — Individual Judge Score Submission

## Ruang lingkup dan cara verifikasi

Audit ini membaca working tree dan source code secara statis. Tidak ada source, schema, migration, konfigurasi, atau data yang diubah. Tidak ada build, test, migration, seed, atau query database yang dijalankan untuk audit ini. Status database aktual dan perilaku runtime karenanya tidak disimpulkan.

Status yang digunakan:

- **VERIFIED** — didukung source atau struktur statis yang diperiksa.
- **PARTIAL** — sebagian terpenuhi, atau bukti hanya mencakup satu lapisan.
- **CONFLICT** — perilaku yang terlihat tidak sesuai target atau memiliki risiko nyata.
- **UNVERIFIED** — memerlukan data/runtime yang tidak tersedia pada audit statis.

## Ringkasan eksekutif

Backend Express kini memiliki record submission unik per `(eventId, registrationId, judgeId, tierId)`. Endpoint unlock memakai middleware autentikasi Express dan role literal `ADMIN`, meminta alasan, mengambil aktor dari sesi Express, dan hanya mengubah record dengan identitas target. Jalur submit Juri, termasuk submit dengan voice note, menggunakan helper lifecycle dan transaksi Prisma yang sama. Jalur Next.js utama menjadi proxy; route submit legacy Next.js dikembalikan sebagai `410`.

**Kesimpulan: PERLU PERBAIKAN KRUSIAL sebelum migration diterapkan atau lifecycle dianggap terverifikasi end-to-end.** Alasan utama:

1. Backfill sengaja tidak membuat submission untuk `CompetitionScore.judgeId IS NULL`; baris itu tidak dihapus, tetapi jika ada baris dengan `judgeLabel` yang sama, insert Juri baru dapat gagal pada unique constraint `judgeLabel` yang tidak menjadi target `ON CONFLICT`.
2. Tes yang tersedia adalah unit test helper dengan fake Prisma transaction, bukan pengujian endpoint, PostgreSQL, concurrency, atau voice-note.
3. Endpoint unlock belum mempunyai pemanggil UI Admin yang ditemukan; fondasi backend tersedia tetapi alur operasional belum dapat dipakai dari UI saat ini.
4. BFF Next.js menghapus pemeriksaan approval Juri yang sebelumnya ada. Middleware Express memeriksa `status === ACTIVE`, dan konteks penilaian memeriksa role/assignment, tetapi tidak memeriksa `isApproved` atau `approvalStatus`.
5. Upload rekap dapat menyimpan penalti/waktu tanpa mengirim skor, tetapi UI tidak mengirim ketika nilai penalti terakhir diubah menjadi nol dan tidak ada waktu; ini membatasi koreksi rekap.

Audit statis tidak membuktikan migration sudah diterapkan atau kondisi data produksi.

## 1. Migration dan backfill

### 1.1 Pembuatan tabel dan identitas

**VERIFIED** — `prisma/migrations/20261214100000_individual_judge_score_submissions/migration.sql:1-12` membuat tabel additive `JudgeScoreSubmission`, dengan `eventId`, `registrationId`, `judgeId`, `tierId`, `locked`, timestamp submit, serta primary key `id`. Default status baru adalah terkunci. Model/constraint yang sepadan berada di `prisma/schema.prisma:365-380`.

**VERIFIED** — identitas submission menambahkan event, registrasi, Juri, dan tier; `@@unique([eventId, registrationId, judgeId, tierId])` pada `prisma/schema.prisma:379` mencegah lebih dari satu record untuk tuple tersebut. `CompetitionScore` tetap berupa beberapa baris per kriteria, bukan satu row per submission (`prisma/schema.prisma:395-412`).

### 1.2 SQL backfill dan dampak ke data lama

Berikut SQL migration yang diperiksa:

```sql
CREATE TABLE "JudgeScoreSubmission" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "registrationId" TEXT NOT NULL,
  "judgeId" TEXT NOT NULL,
  "tierId" TEXT NOT NULL DEFAULT '',
  "locked" BOOLEAN NOT NULL DEFAULT TRUE,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "JudgeScoreSubmission_pkey" PRIMARY KEY ("id")
);

INSERT INTO "JudgeScoreSubmission" (
  "id",
  "eventId",
  "registrationId",
  "judgeId",
  "tierId",
  "locked",
  "submittedAt",
  "createdAt",
  "updatedAt"
)
SELECT
  'legacy_' || md5(jsonb_build_array(score."eventId", score."registrationId", score."judgeId", criterion."tierId")::text),
  score."eventId",
  score."registrationId",
  score."judgeId",
  criterion."tierId",
  TRUE,
  MAX(score."updatedAt"),
  MIN(score."createdAt"),
  MAX(score."updatedAt")
FROM "CompetitionScore" AS score
JOIN "ScoringCriterion" AS criterion
  ON criterion."id" = score."criterionId"
 AND criterion."eventId" = score."eventId"
JOIN "EventRegistration" AS registration
  ON registration."id" = score."registrationId"
 AND registration."eventId" = score."eventId"
WHERE score."judgeId" IS NOT NULL
GROUP BY score."eventId", score."registrationId", score."judgeId", criterion."tierId";

CREATE UNIQUE INDEX "JudgeScoreSubmission_eventId_registrationId_judgeId_tierId_key"
  ON "JudgeScoreSubmission"("eventId", "registrationId", "judgeId", "tierId");
CREATE UNIQUE INDEX "EventRegistration_id_eventId_key"
  ON "EventRegistration"("id", "eventId");
CREATE INDEX "JudgeScoreSubmission_judgeId_eventId_idx"
  ON "JudgeScoreSubmission"("judgeId", "eventId");
CREATE INDEX "JudgeScoreSubmission_eventId_registrationId_tierId_locked_idx"
  ON "JudgeScoreSubmission"("eventId", "registrationId", "tierId", "locked");

ALTER TABLE "JudgeScoreSubmission"
  ADD CONSTRAINT "JudgeScoreSubmission_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JudgeScoreSubmission"
  ADD CONSTRAINT "JudgeScoreSubmission_registrationId_eventId_fkey"
  FOREIGN KEY ("registrationId", "eventId") REFERENCES "EventRegistration"("id", "eventId")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JudgeScoreSubmission"
  ADD CONSTRAINT "JudgeScoreSubmission_judgeId_fkey"
  FOREIGN KEY ("judgeId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
```

Penjelasan dampak migration:

- **VERIFIED** — baris 14-43 membuat satu submission terkunci untuk setiap grup unik `(eventId, registrationId, judgeId, criterion.tierId)`. Setiap skor tetap berupa baris `CompetitionScore`; kriteria join dibatasi ke event yang sama, dan registrasi join dibatasi ke event yang sama. `GROUP BY` menggabungkan banyak kriteria untuk Juri/peserta/tier yang sama, jadi tidak membuat satu submission per skor.
- **VERIFIED** — baris 26 membentuk ID deterministik dari tuple yang sama. Keunikan identitas juga dijaga unique index pada baris 45-46. `MAX(updatedAt)` menjadi `submittedAt`/`updatedAt`; `MIN(createdAt)` menjadi `createdAt`.
- **VERIFIED** — filter baris 42 tidak mengarang Juri untuk nilai dengan `judgeId IS NULL`; baris CompetitionScore itu sendiri tidak diubah atau dihapus oleh SQL ini.
- **PARTIAL** — nilai historis null `judgeId` tidak mendapat submission backfill. `CompetitionScore` memiliki unique constraint `(registrationId, criterionId, judgeLabel)` sekaligus `(registrationId, criterionId, judgeId)` pada `prisma/schema.prisma:411-412`. Submit Express memakai `INSERT ... ON CONFLICT ("registrationId", "criterionId", "judgeId")` (`backend/server.cjs:1700-1712`). Bila baris lama `judgeId IS NULL` memiliki `judgeLabel` yang sama dengan label Juri yang mengirim, insert tidak dapat mengidentifikasi/menemukan row lama melalui `judgeId`; ia dapat berbenturan dengan unique constraint `judgeLabel`, yang bukan target konflik SQL tersebut. Transaksi submission kemudian gagal dan rollback. Apakah ada baris demikian hanya dapat dipastikan dari data aktual, yang tidak dibaca.
- **VERIFIED** — tidak ada `DELETE`, `UPDATE`, atau perubahan terhadap migration lama pada migration baru ini. SQL menambah tabel, mengisi tabel baru, menambah indeks dan FK.
- **VERIFIED** — indeks unik tambahan `EventRegistration(id,eventId)` pada baris 47-48 mendukung FK komposit yang mengikat registrasi ke event yang sama. Prisma relation sepadan ada pada `prisma/schema.prisma:370`. FK Juri memakai `ON DELETE RESTRICT` (baris 62-65), sementara Event/registrasi memakai cascade (baris 54-61).
- **PARTIAL** — `ON DELETE CASCADE` untuk Event/registrasi berarti record submission akan ikut hilang bila parent dihapus; FK `CompetitionScore` ke registrasi juga cascade (`prisma/schema.prisma:400`). Audit log merupakan model tanpa FK ke Event/registrasi (`prisma/schema.prisma:417-430`), sehingga log dapat tersisa tanpa record submission. Ini bukan aksi yang dilakukan migration, tetapi merupakan perilaku relasi masa depan.
- **UNVERIFIED** — audit ini tidak mengakses database atau tabel migration history. Tidak ada bukti migration telah dijalankan; jangan mengasumsikan status produksi.

### 1.3 Tidak ada duplikasi dari backfill

**VERIFIED secara statis** — query mengelompokkan persis empat kolom identitas dan unique index menegakkan tuple yang sama; dua kriteria dari tier yang sama digabung. **UNVERIFIED secara runtime** — belum ada pemeriksaan terhadap isi database untuk mengukur jumlah grup, orphan, atau konflik unique.

## 2. Otorisasi pembukaan kunci

- **VERIFIED** — Express memakai `requireAuth` sebelum `requireAdmin` pada `backend/server.cjs:1446`. `requireAuth` memverifikasi cookie JWT, membaca ulang User dari Prisma, menolak akun yang tidak `ACTIVE` atau token dengan `authVersion` yang berbeda, lalu mengisi `req.user` dari record database (`backend/server.cjs:319-333`). Role tidak diambil dari body.
- **VERIFIED** — `requireAdmin` mensyaratkan `req.user.role === "ADMIN"` persis (`backend/server.cjs:390-393`); helper juga mensyaratkan `role === "ADMIN"` (`backend/judge-score-submissions.cjs:7-15,88-90`). Tidak ada penambahan akses berdasarkan `isSuperAdminUser`; role `SUPER_ADMIN`, Organizer, Panitia/staf, Juri, Peserta, dan Pengunjung ditolak oleh kondisi tersebut.
- **VERIFIED** — body unlock memakai Zod `.strict()` dan hanya menerima `tierId` serta `reason`; alasan wajib setelah trim, panjang 1-500 (`backend/server.cjs:1447-1450`). Identitas aktor di helper berasal dari `req.user`, bukan body; target event/registrasi/Juri datang dari path dan tier dari body (`backend/server.cjs:1451-1474`).
- **VERIFIED** — endpoint memeriksa event, registrasi yang terkait event, serta adanya kriteria untuk tier sebelum menyusun identity. Helper mengambil record dengan unique tuple target dan melakukan conditional update berdasarkan ID serta `locked: true`; hanya record tersebut dibuka (`backend/server.cjs:1451-1474`, `backend/judge-score-submissions.cjs:91-108`).
- **VERIFIED** — alasan, aktor, role aktor, status sebelum/sesudah, judgeId, event, registration, dan tier ditulis ke `ScoringAuditLog` di transaksi unlock (`backend/judge-score-submissions.cjs:112-128`). `createdAt` audit memakai default model (`prisma/schema.prisma:417-429`).
- **PARTIAL** — autentikasi pembukaan kunci di Express memeriksa status akun aktif dan role literal; tidak ada pemeriksaan event ownership/permission tambahan. Ini sesuai keputusan “hanya ADMIN” secara global. Tidak ada tes route yang membuktikan middleware berjalan terhadap request nyata.
- **PARTIAL** — tidak ditemukan UI Next/Vite yang memanggil `/api/admin/scoring/:eventId/submissions/:registrationId/:judgeId/unlock`. Endpoint tersedia secara backend, tetapi alur Admin untuk memilih target dan memasukkan alasan belum terintegrasi pada frontend. Step 1 membatasi UI, namun lifecycle operasional penuh belum tersedia.

## 3. Lifecycle submission

- **VERIFIED** — identitas di submit dibangun dari event dan registration yang berasal dari konteks tervalidasi, `judgeId` dari `req.user.id`, serta active tier (`backend/server.cjs:1660-1669`). GET memilih status dengan tuple yang sama (`backend/server.cjs:1357-1368`).
- **VERIFIED** — submission terkunci yang sudah ada ditolak dengan HTTP 423 sebelum `saveScores` dipanggil (`backend/judge-score-submissions.cjs:28-37`). Submit pertama membuat row dengan `locked: true`; unique constraint membantu menolak request pertama yang bersamaan (`:47-60`).
- **VERIFIED** — resubmit hanya dapat melanjutkan saat record ada dan `locked === false`; helper menjalankan conditional `updateMany` dengan syarat `locked: false`, lalu menyimpan skor dan audit resubmit. Bila update count bukan satu, request ditolak (`backend/judge-score-submissions.cjs:38-45,61-83`).
- **VERIFIED** — unlock hanya mengubah status row identitas Juri target (`backend/judge-score-submissions.cjs:91-108`); endpoint tidak mengubah `JudgeAssignment` atau pemilik event.
- **VERIFIED** — perubahan nilai menggunakan upsert ke row `CompetitionScore` yang sama; riwayat nilai berbeda dicatat sebagai append ke `ScoringAuditLog` dengan `oldValue` dan `newValue` (`backend/server.cjs:1670-1746`). Nilai tidak disimpan sebagai versi CompetitionScore terpisah.
- **VERIFIED** — tier lock lama tetap menjadi gate jika tidak ada record submission terbuka; bila record submission personal `locked=false`, kode submit membolehkan koreksi personal walaupun flag tier lama aktif (`backend/server.cjs:1607-1610`). Record submission yang ada menentukan nilai `scoresLocked` pada GET (`:1402-1404`).
- **PARTIAL** — tidak ada route/form Admin yang ditambahkan untuk unlock. Kontrak backend bisa digunakan melalui request langsung, tetapi alur produk belum bisa diselesaikan dari UI.

## 4. Integritas transaksi

- **VERIFIED dari struktur source** — `submitJudgeScore` membuat satu `prisma.$transaction(async tx => ...)` dan semua operasi submission, `saveScores(tx)`, serta audit submission memakai `tx` yang sama (`backend/judge-score-submissions.cjs:28-85`). Handler memasukkan upsert CompetitionScore, perubahan nilai audit, serta pembuatan record voice note melalui `tx` yang diteruskan ke helper (`backend/server.cjs:1664-1746`).
- **VERIFIED dari struktur source** — unlock conditional update dan audit juga memakai transaksi helper yang sama (`backend/judge-score-submissions.cjs:88-130`).
- **PARTIAL** — status baru dikunci di dalam transaksi sebelum penyimpanan skor. Kegagalan `saveScores` semestinya melempar error dan membatalkan transaksi Prisma; code path konsisten, tetapi rollback dan perilaku isolation/locking database belum diuji terhadap PostgreSQL.
- **PARTIAL** — request bersamaan ditangani dengan unique tuple untuk submission baru dan conditional update untuk resubmit/unlock. Tes tidak menjalankan request paralel; efektivitas perilaku race pada database runtime belum dibuktikan.
- **PARTIAL** — file voice note ditulis ke filesystem sebelum transaksi DB; handler mencoba menghapus file jika transaksi gagal (`backend/server.cjs:1640-1653,1749-1755`). Database row dan score berada di satu transaksi, tetapi file bukan bagian dari transaksi database. Kegagalan cleanup dilog dan dapat meninggalkan file yatim; ini bukan bypass penguncian nilai.

## 5. Integrasi Next.js–Express dan jalur penulisan lain

- **VERIFIED** — Next.js `/api/juri/score` tidak lagi mengimpor Prisma atau menjalankan query/perhitungan/otorisasi submission; GET dan POST mem-proxy ke Express sambil meneruskan cookie (`app/api/juri/score/route.ts:1-37,40-102`). JSON dan multipart voice-note memakai endpoint Express yang sama.
- **VERIFIED** — Express `POST /api/juri/scoring/:eventId/:participantId` menerapkan `requireAuth`, middleware upload, lalu `submitJuriScoring` dan helper lifecycle (`backend/server.cjs:1759-1761`). GET Express juga melewati `requireAuth` dan `getJuriScoringContext` (`:1441-1444`).
- **VERIFIED** — Next `/api/scoring/submit` yang sebelumnya menyimpan model `Score` langsung kini selalu mengembalikan `410` dan tidak menulis data (`app/api/scoring/submit/route.ts:1-9`). Route lama itu tidak ditemukan memiliki pemanggil frontend pada pencarian source.
- **PARTIAL** — file `routes/scoring.js:29-178` masih mendefinisikan router lama yang melakukan `prisma.score.upsert`; pencarian static tidak menemukan `createScoringRouter` atau mount router itu di repository. Modelnya adalah legacy `Score`/`Participant`, bukan `CompetitionScore`/`EventRegistration`. Tidak ditemukan jalur aktif yang melewati lifecycle untuk objek Step 1, tetapi modul route yang tidak termount tetap merupakan writer legacy yang perlu dipastikan tidak diaktifkan di luar repository.
- **VERIFIED** — endpoint `POST /api/events/:eventId/scores` kini menolak penulisan score dengan 403 (`backend/server.cjs:5424-5426`).
- **VERIFIED** — upload administratif menolak request dengan `scores` non-kosong sebelum operasi score lama dijalankan (`backend/server.cjs:4506-4522`). UI mengirim `scores: []` dan mengirim rekap terpisah (`src/components/ScoringModule.jsx:719-729`); handler tetap memvalidasi dan menyimpan recaps ke registrasi dan audit penalti (`backend/server.cjs:4550-4669`). Jalur rekap khusus juga masih tersedia (`backend/server.cjs:5428-5506`).
- **PARTIAL** — UI upload menolak semua perubahan score draft, termasuk ketika Admin ingin menyimpan penalti/waktu pada request yang sama (`src/components/ScoringModule.jsx:700-707`). Ini menjaga skor tidak lewat jalur Admin, tetapi mengharuskan draft score dikembalikan ke nilai tersimpan sebelum rekap dikirim.
- **CONFLICT** — UI menentukan apakah ada data rekap untuk dikirim hanya dari waktu non-kosong atau kuantitas penalti `> 0` (`src/components/ScoringModule.jsx:709-713`). Ketika pengguna menghapus penalti terakhir dengan mengubah jumlahnya menjadi `0`, tidak ada waktu, dan tidak ada data positif lain, UI menghentikan submit walaupun payload rekap dapat menyimpan nilai nol. Akibatnya perubahan penghapusan penalti tersebut tidak dapat disimpan dari UI upload. Kondisi ini tidak disebabkan oleh penghapusan writer score, tetapi membatasi kemampuan menyimpan rekap setelah pemisahan writer.
- **PARTIAL** — endpoint rekap dan upload tetap menolak perubahan jika `activeTier.scoresLocked === true` (`backend/server.cjs:4523-4525,5439-5441`). Submission unlock personal tidak mengubah flag tier global. Dengan demikian Admin tidak dapat mengubah rekap pada tier yang masih terkunci global melalui endpoint tersebut.
- **CONFLICT / potensi regresi otorisasi** — sebelum perubahan, route Next Juri memastikan `isVerified`, `isApproved`, `approvalStatus === APPROVED`, dan `status === ACTIVE`. Kini BFF tidak melakukan pemeriksaan itu dan beralih ke Express. Express `requireAuth` memeriksa hanya keberadaan user, `status === ACTIVE`, dan `authVersion` (`backend/server.cjs:319-333`); login Juri memeriksa `isVerified` dan status active (`:590-602`); `getJuriScoringContext` memeriksa role `DEWAN_JURI`, event/registrasi/assignment, tetapi tidak `isApproved` atau `approvalStatus` (`:1232-1245` dan `:1300-1310`). Maka jika data user `ACTIVE` tetapi belum approved, API scoring Express tidak punya pemeriksaan eksplisit yang sama dengan Next lama. Apakah state inkonsisten tersebut ada pada database tidak diverifikasi. Ini perlu dipastikan dan diseragamkan pada Express sebagai sumber otorisasi.
- **VERIFIED** — proxy audio voice-note Next mengirim cookie/range ke Express dan tidak membaca Prisma (`app/api/juri/voice-notes/[noteId]/audio/route.ts:1-37`); Express memeriksa role Juri, pemilik voice note, status event/registrasi, dan assignment (`backend/server.cjs:1546-1572`).

## 6. Pengujian

File `tests/judge-score-submissions.test.cjs` berisi tujuh test (`:78-197`):

1. `:78-90` — submit pertama menghasilkan row terkunci dan audit.
2. `:92-102` — row terkunci ditolak sebelum callback save.
3. `:105-117` — helper menolak semua role selain string literal `ADMIN`, termasuk `SUPER_ADMIN`, Organizer, Juri dan role staf.
4. `:119-136` — membuka hanya Juri A, Juri B tetap terkunci, audit menyimpan aktor dan alasan.
5. `:139-172` — resubmit setelah unlock mengunci kembali serta menambahkan log old/new score yang dibuat oleh callback fake.
6. `:175-185` — kegagalan callback tidak commit submission/audit pada fake transaction.
7. `:187-197` — kegagalan resubmit tidak commit perubahan status pada fake transaction.

**PARTIAL — unit test helper, bukan integration test.** `fakePrisma` (`:13-73`) menyalin object ke `pending`, menjalankan callback, lalu menyalin state saat sukses. Mekanisme ini menguji kontrol alur helper, bukan transaksi Prisma/PostgreSQL, isolation, unique index nyata, conditional update race, middleware Express, validasi endpoint/reason, status HTTP, atau relasi database.

**MISSING dalam suite yang dibaca** — tidak ada pengujian endpoint HTTP; tidak ada tes validasi alasan kosong/lebih panjang; tidak ada tes voice-note/multipart yang membuktikan submit voice-note memakai helper; tidak ada concurrency test; tidak ada DB integration test. Tes role menggunakan actor object sintetis dan tidak membuktikan sumber aktor adalah cookie/JWT/DB. Kode route menghubungkan actor ke `req.user`, tetapi wiring itu belum diuji.

Pengujian tidak dijalankan ulang pada audit read-only ini. Hasil 7/7 yang dilaporkan saat implementasi sebelumnya hanya mencakup file unit test helper tersebut, bukan bukti runtime database atau seluruh jalur endpoint.

## 7. Ringkasan status

| Area | Status | Kesimpulan |
|---|---|---|
| Mapping dan grouping migration | VERIFIED | Grup event/registrasi/Juri/tier benar; banyak kriteria digabung. |
| Baris legacy tanpa `judgeId` | PARTIAL | Tidak ditebak/diubah, tetapi tidak mendapat submission; potensi benturan unique `judgeLabel` belum diukur pada data aktual. |
| FK dan unique constraints | VERIFIED | Tuple, FK event, FK komposit registrasi-event, serta FK Juri sesuai schema. |
| ADMIN-only unlock | VERIFIED | Middleware dan helper menerima role literal `ADMIN`; reason wajib; target spesifik; aktor bersumber dari session Express. |
| Akun Juri approved pada Express | PARTIAL | Explicit approval checks Next lama dihapus; Express tidak mengecek `isApproved`/`approvalStatus` di jalur scoring. |
| Lifecycle / resubmit | VERIFIED dari source | Status dan skor/audit dilewatkan dalam transaksi Prisma yang sama. |
| Concurrency dan rollback database | UNVERIFIED | Hanya helper mock; tak ada integration/parallel test atau database runtime. |
| Next–Express / voice note | VERIFIED dari source | Jalur utama proxy ke Express yang sama; audio juga proxy Express. |
| UI unlock Admin | PARTIAL | Endpoint backend ada, UI caller tidak ditemukan. |
| Penalti/waktu melalui admin UI | PARTIAL | Recap-only request tetap ada, namun guard zero-only menghalangi penyimpanan penghapusan penalti terakhir. |
| Status migration dan data aktual | UNVERIFIED | Database tidak diakses, migration tidak dijalankan. |

## 8. Hal yang belum dapat dipastikan dan rekomendasi verifikasi berikutnya

Tanpa mengubah implementasi pada audit ini:

1. Sebelum rollout migration, lakukan pemeriksaan terkontrol oleh pemilik database terhadap `CompetitionScore` dengan `judgeId IS NULL`, kecocokan `judgeLabel`, dan integritas event/registration/criterion; jangan mengatribusikan row itu secara otomatis.
2. Tambahkan atau jadwalkan integration test dengan database terisolasi untuk middleware unlock, transaksi rollback, concurrent submit/unlock, serta submit multipart voice-note. Unit test mock saja tidak membuktikan atomicity PostgreSQL.
3. Pastikan policy approval Juri yang dikehendaki, lalu pastikan Express menegakkannya secara eksplisit, karena Next BFF kini tidak lagi memeriksanya.
4. Sebelum menyatakan workflow siap dipakai, sediakan dan uji pemanggil UI Admin untuk target submission dan alasan unlock.
5. Verifikasi penyimpanan rekap ketika penalti dihapus menjadi nol dan ketika tier masih global-locked; UI saat ini memiliki guard yang membatasi kedua skenario tersebut.
6. Jangan menganggap migration telah diterapkan; status migration dan jumlah row aktual belum diperiksa.

## 9. Working tree yang diperiksa

`git status --short --untracked-files=all` menunjukkan perubahan tracked pada `.github/workflows/deploy.yml`, `README.md`, `app/api/juri/score/route.ts`, `app/api/juri/voice-notes/[noteId]/audio/route.ts`, `app/api/scoring/submit/route.ts`, `backend/server.cjs`, `prisma/schema.prisma`, dan `src/components/ScoringModule.jsx`. File baru terkait Step 1 adalah `backend/judge-score-submissions.cjs`, `prisma/migrations/20261214100000_individual_judge_score_submissions/migration.sql`, dan `tests/judge-score-submissions.test.cjs`.

Working tree juga memuat dokumen audit/desain lain yang tidak dibuat atau diubah oleh audit ini: `docs/audit/API_ENDPOINT_MATRIX.md`, `docs/audit/CANONICAL_ROLE_DATABASE_RELATIONSHIP_AUDIT.md`, `docs/audit/CANONICAL_ROLE_MAPPING_AUDIT.md`, `docs/audit/CANONICAL_ROLE_MIGRATION_TECHNICAL_AUDIT.md`, `docs/audit/CANONICAL_ROLE_PERMISSION_MATRIX_AUDIT.md`, `docs/audit/DATABASE_AUDIT.md`, `docs/audit/FEATURE_PARITY_MATRIX.md`, `docs/audit/MASTER_REPOSITORY_AUDIT.md`, `docs/audit/MASTER_ROLE_PERMISSION_MATRIX.md`, `docs/audit/ROLE_PERMISSION_GAP_AUDIT.md`, `docs/audit/ROLE_PERMISSION_MATRIX.md`, `docs/audit/SCORING_CRITICAL_VERIFICATION.md`, `docs/audit/SCORING_MODULE_VITE_EXPRESS_AUDIT.md`, dan `docs/design/CANONICAL_ROLE_DESIGN.md`. Perubahan lokal tersebut dipertahankan. Satu-satunya file yang dibuat oleh verifikasi ini adalah dokumen laporan ini. Tidak ada source, schema, migration, konfigurasi, atau data yang diubah.
