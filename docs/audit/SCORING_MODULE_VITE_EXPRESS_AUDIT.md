# Audit Read-Only Modul Penilaian — Vite, Express, dan Next.js

> **Status audit:** statis/read-only.  
> **Tujuan:** mendokumentasikan fungsi penilaian, alur data, rumus, otorisasi, perbedaan Vite/Express/Next.js, serta rekomendasi migrasi UI ke Next.js dengan Express sebagai satu-satunya sumber business logic dan otorisasi.  
> **Batas:** audit hanya membaca source, Prisma schema, SQL migration, dan test yang ada. Tidak ada source, konfigurasi, schema, migration, database, atau data pengguna yang diubah. Tidak ada build, test, migration, seed, atau query database yang dijalankan.

## 1. Ringkasan eksekutif

Implementasi penilaian saat ini tersebar pada:

1. **Vite (`src/`)** sebagai UI konfigurasi, formulir Juri, rekap/admin score editor, pengaturan ranking/pengumuman, dan hasil publik.
2. **Express (`backend/server.cjs`, `backend/scoring.cjs`)** sebagai API yang dipanggil Vite, menyimpan konfigurasi/nilai dan menghitung rekap/peringkat.
3. **Next.js (`app/`)** yang sudah menyediakan dashboard/form Juri, API score, dan halaman histori penilaian, tetapi sebagian handler membaca/menulis Prisma dan mengimplementasikan validasi sendiri. Next API Juri meneruskan upload voice note ke Express, sedangkan pengiriman nilai tanpa voice note ditulis langsung dari Next.js ke database.

Temuan penting:

- Perhitungan backend menyimpan nilai per Juri; ringkasan menghitung `average`, tetapi nilai akhir menggunakan **jumlah nilai Juri** per kriteria dikalikan bobot. Ini sesuai larangan merata-ratakan otomatis, namun aturan penggabungan perlu dipastikan secara eksplisit sebelum migrasi.
- Formula “Nilai Akhir” dapat memuat kategori dan term penalti. Ketika formula eksplisit memiliki term, `scoringSummary` menggunakan term tersebut tanpa fallback `subtractPenalties`. Konfigurasi dapat menyimpan formula kategori tanpa term penalti; akibatnya penalty dapat tidak mengurangi total akhir. Ini **CONFLICT** terhadap keputusan penalti.
- `complete` memang dihitung dari seluruh kriteria aktif dan Juri yang ditugaskan. Participant yang belum lengkap tidak mendapat rank/total final. Namun endpoint publikasi dan endpoint penguncian tidak mensyaratkan kelengkapan; hasil dapat dipublikasikan sebelum lengkap.
- Pengiriman akhir Juri tidak mengunci penilaian per Juri. Selama `scoresLocked` tingkat belum diaktifkan, POST dapat memperbarui nilai yang sudah tersimpan. Lock adalah flag manual per tier, dapat dibuka kembali, dan tidak ada jalur koreksi terpisah yang mempertahankan record asli immutable.
- Admin score edit memperbarui baris `CompetitionScore` yang sama. Ada audit old/new untuk sejumlah operasi, tetapi tidak ada alasan koreksi, versioned/original score record, atau pembatasan koreksi ke Admin/Super Admin secara konsisten.
- Public `/api/results` menyaring score summary berdasarkan publication flag; gate publik ini ada. Tetapi publish dapat dilakukan tanpa kelengkapan/lock, dan perubahan pascapublikasi tidak membuat version/riwayat publikasi yang utuh.
- `CompetitionScore` disambungkan ke summary menggunakan `judgeLabel`, meski tersedia `judgeId`. Perubahan nama/username Juri dapat membuat nilai historis tidak cocok dengan label assignment terkini, sehingga nilai dapat tidak masuk total dan status kelengkapan berubah.
- Schema mencampur konfigurasi JSON per event/tier dengan row `ScoringCriterion`; skor, registrasi, kriteria, dan event memiliki FK terpisah, bukan constraint komposit yang menegakkan seluruh event sama. `ScoringAuditLog` tidak memiliki FK.
- Migration `20261022234803` secara eksplisit menghapus `CompetitionScore.judgeId` dan tabel `JudgeAssignment`; migration `20261112100000` membangun ulang assignment dan menambah kolom `judgeId` nullable tanpa backfill yang tampak pada file tersebut. Apakah pernah berdampak pada data environment mana pun **UNVERIFIED**.
- Next.js belum menjadi BFF tipis untuk seluruh penilaian: API Juri menulis langsung ke Prisma dan ada jalur legacy `/api/scoring/submit` yang menggunakan model `Participant`/`Score`.
- Tidak ditemukan halaman Next.js untuk konfigurasi penilaian/admin score editor/publikasi/hasil publik dalam inventaris `app/`; fungsi tersebut masih berada di UI Vite. Tidak ada runtime verification.

Temuan audit berjumlah **17**: `COMPLIANT 1`, `CONFLICT 8`, `PARTIAL 6`, `MISSING 1`, `UNVERIFIED 1`. Tingkat risiko: `CRITICAL 0`, `HIGH 11`, `MEDIUM 4`, `LOW 1`, `belum dapat dinilai 1`. Tingkat ini memprioritaskan kesenjangan desain dan risiko integritas dari source, bukan klaim insiden production.

## 2. Daftar file dan komponen terkait

### Vite

| Area | File / simbol | Peran |
|---|---|---|
| Aplikasi dan navigation | [src/App.jsx](../../src/App.jsx#L17), `JuriScoringForm`, `ScoringConfigSection`, `ScoringModule`, `ResultsPage` | Menghubungkan dashboard, formulir Juri, konfigurasi dan hasil. |
| Konfigurasi nilai | [src/components/ScoringConfigSection.jsx](../../src/components/ScoringConfigSection.jsx#L7), [src/components/ScoringFormatConfiguration.jsx](../../src/components/ScoringFormatConfiguration.jsx#L97) | Wizard tier, kategori, kelompok/item, skala, penalti, formula, tie-breaker, assignment dan preview. |
| Form dan tabel Juri | [src/components/JuriScoringForm.jsx](../../src/components/JuriScoringForm.jsx#L8), [src/components/JuriScoreTable.jsx](../../src/components/JuriScoreTable.jsx#L41) | Input pilihan angka per item, alasan nilai 0, draft lokal, submit, voice note. |
| Rekap/admin | [src/components/ScoringModule.jsx](../../src/components/ScoringModule.jsx#L129) | Memuat ringkasan API, edit/upload nilai, penalty/waktu, lock, audit, export, dan tampilan ranking/pengumuman. |
| Ranking award | [src/components/RankingConfiguration.jsx](../../src/components/RankingConfiguration.jsx#L51) | Mengatur kategori penghargaan, sumber nilai/rank dan preview susunan juara. |
| Hasil publik | [src/components/ResultsPage.jsx](../../src/components/ResultsPage.jsx#L23) | Memilih event/tier, meminta `/api/results`, menampilkan leaderboard/pengumuman. |
| Riwayat lihat Juri | [src/components/ReadOnlyJudgeAssessment.jsx](../../src/components/ReadOnlyJudgeAssessment.jsx#L10) | Merender nilai per Juri sebagai formulir read-only. |
| Assignment | [src/components/AssignJudgeModal.jsx](../../src/components/AssignJudgeModal.jsx#L87) | UI pemilihan Juri/kategori assignment. |
| Utilitas | [src/utils/scoring-configuration.js](../../src/utils/scoring-configuration.js#L1), [src/utils/scoring-phases.js](../../src/utils/scoring-phases.js#L1), [src/utils/scoring-export.js](../../src/utils/scoring-export.js#L1), [src/utils/ranking-awards.js](../../src/utils/ranking-awards.js#L1) | Normalisasi tie-breaker/tier, export, dan pemetaan award. |

### Express dan data layer

| Area | File / simbol | Peran |
|---|---|---|
| Runtime API | [server.js](../../server.js#L1) mengimpor `backend/server.cjs`; Vite UI menggunakan path `/api/...` | Menyediakan handler Express pada server backend. |
| Auth, routes, validation | [backend/server.cjs](../../backend/server.cjs#L315) | Auth/session, role/ownership guards, semua endpoint scoring/configuration/assignment/publication. |
| Perhitungan | [backend/scoring.cjs](../../backend/scoring.cjs#L1), `scoringSummary`, `scoringHistoryForParticipant` | Menghasilkan subtotal, completeness, total, tie-breaker, rank dan histori ringkas. |
| Settings schema | [backend/scoring-settings-schema.cjs](../../backend/scoring-settings-schema.cjs#L1) | Validasi sebagian settings tier/formula/tie-breaker/announcement. |
| Legacy scoring utility | [controllers/scoring.js](../../controllers/scoring.js#L1), [routes/scoring.js](../../routes/scoring.js#L1), [scoring.js](../../scoring.js#L1) | Perhitungan/API lama berbasis Participant/Score; tidak ditemukan mounting dari entrypoint Express aktif yang diperiksa. |

### Next.js

| Area | File / simbol | Peran |
|---|---|---|
| Dashboard Juri | [app/juri/dashboard/page.jsx](../../app/juri/dashboard/page.jsx#L1), [app/juri/scoring/[eventId]/[participantId]/ScoreEntry.jsx](../../app/juri/scoring/%5BeventId%5D/%5BparticipantId%5D/ScoreEntry.jsx#L1) | Query assignment/dashboard, input score, draft offline, submit dan voice note. |
| API score Juri | [app/api/juri/score/route.ts](../../app/api/juri/score/route.ts#L11), [app/api/juri/scoring-config.js](../../app/api/juri/scoring-config.js#L163) | Membentuk form, validasi, lock check, direct Prisma write dan sebagian forward voice note ke Express. |
| Legacy score API | [app/api/scoring/submit/route.ts](../../app/api/scoring/submit/route.ts#L1) | API terpisah untuk model `Participant`/`Score`. |
| Histori peserta | [app/api/participant/assessment-history/[registrationId]/route.js](../../app/api/participant/assessment-history/%5BregistrationId%5D/route.js#L1) | Query Prisma di Next, kemudian menggunakan `backend/scoring.cjs` untuk ringkasan histori. |
| API route inventory | `app/api/**/route.*` | Tidak ditemukan Next admin scoring configuration/editor, ranking-publication management, atau `/api/results` route. API publik hasil yang ditemukan adalah Express. |

## 3. Peta alur penilaian Vite

```mermaid
flowchart TD
  A[Dashboard Admin / Organizer / staf event] --> B[ScoringConfigSection]
  B --> C[ScoringFormatConfiguration wizard]
  C -->|GET/POST/PUT| D[/api/admin/scoring-formats]
  C -->|apply format / update tiers & settings| E[/api/admin/scoring/:eventId...]
  E --> F[(Event JSON configuration + ScoringCriterion rows)]
  C --> G[AssignJudgeModal]
  G --> H[/api/admin/events/:eventId/judge-assignments]
  H --> I[(JudgeAssignment)]
  J[Dashboard Juri] --> K[JuriScoringForm]
  K -->|GET| L[/api/juri/scoring/:eventId/:registrationId]
  K -->|POST scores + optional voice note| L
  L --> M[(CompetitionScore + ScoringAuditLog)]
  N[Admin score editor / recap] -->|GET summary & audit| E
  N -->|POST upload / score edit / recap penalty-time| O[/api/admin/scoring... or /api/events/:eventId/scores]
  O --> M
  O --> P[(EventRegistration scoringPenalties / scoringTime / phase recap)]
  E --> Q[backend/scoring.cjs: scoringSummary]
  Q --> R[ScoringModule recap/rank/announcement]
  R -->|publication flags| S[/api/admin/scoring/:eventId/publication]
  T[ResultsPage Vite] -->|GET| U[/api/results]
  U -->|only if published| Q
```

### Langkah dan data flow

1. Admin UI memilih event berstatus `APPROVED`, membuka wizard, memilih tier; konfigurasi disimpan per langkah. UI memakai format tersimpan sebagai template, kemudian menerapkannya pada event/tier.
2. Wizard membentuk `categories`, `items`, `itemGroups`, `weights`, `scoreScales`, `penalties`, `settings.scoreFormula`, `tieBreakers`, `columnNames.scoreLevels`, `maxPerformanceTime`, `rankingAwards` dan settings announcement.
3. Express menyimpan template ke `ScoringFormat.configuration` dan menyimpan konfigurasi event/tier ke `Event.scoringConfiguration` JSON; saat format diterapkan, `ScoringCriterion` dibuat/diperbarui untuk setiap item aktif.
4. Admin memilih Juri dan kategori/kelompok. Express menyimpan event-user assignment dalam `JudgeAssignment`; UI Juri mengambil peserta dari dashboard dan formulir dari Express.
5. Juri memilih satu opsi numerik per item. Opsi berasal dari min/rentang/increment kategori-item, dibatasi oleh `ScoringCriterion.minScore/maxScore`; angka `0` pilihan khusus yang memerlukan reason.
6. Submit mengirim semua criteria assigned sekaligus. Express memeriksa assignment, tier, item, rentang/opsi, zero reason dan completeness payload; score disimpan keyed per registration, criterion dan Juri.
7. Admin recap membaca API summary. Untuk setiap peserta, backend menggabungkan submissions dari assignment Juri, menerapkan weight, penalty dan formula, menentukan completeness serta ranking.
8. Admin mengatur publication flags. Vite hasil publik meminta Express `/api/results`, yang menyertakan summary hanya jika tier-mode tersebut dipublikasikan.

### Fungsi UI penting

- `ScoringConfigSection` memilih event dan menjalankan wizard per-event (`src/components/ScoringConfigSection.jsx:7`).
- `ScoringFormatConfiguration` mengelola wizard, validasi setiap step, local draft, preview dan save (`src/components/ScoringFormatConfiguration.jsx:325`).
- `JuriScoringForm` memuat form, nilai tersimpan dan draft perangkat, menampilkan total sementara, validasi seluruh field, dan submit (`src/components/JuriScoringForm.jsx:119`).
- `ScoringModule` memakai `request("/admin/scoring/:eventId")` untuk data summary; menampilkan mode recap, admin edit, ranking, pengumuman dan export (`src/components/ScoringModule.jsx:184`).
- `ResultsPage` meminta daftar event lalu hasil dengan `eventId`, `tierId`, `mode`; leaderboard melakukan refresh setiap 15 detik (`src/components/ResultsPage.jsx:71`).

## 4. Peta alur backend Express

| Fungsi | Endpoint | Handler / perilaku utama |
|---|---|---|
| Form Juri | `GET /api/juri/scoring/:eventId/:participantId` | `getJuriScoringContext` memastikan role `DEWAN_JURI`, event dan registration aktif/approved, tier sesuai peserta, assignment ada, kategori Juri memiliki criteria aktif; membentuk fields dan saved scores. |
| Kirim nilai Juri | `POST /api/juri/scoring/:eventId/:participantId` | Memvalidasi payload, lock tier, criteria assigned, nilai/skala, alasan zero dan semua field; transaction upsert score dan buat audit untuk perubahan. |
| Audio koreksian | `GET /api/juri/voice-notes/:noteId/audio` | Membatasi ke pemilik note/Juri dan assignment aktif; note kedaluwarsa setelah 7 hari menurut handler. |
| Ringkasan admin | `GET /api/admin/scoring/:eventId?tierId=...` | Memuat scoring event, menjalankan `scoringSummary`, mengembalikan participants, judge labels, rankings dan score entries. |
| Audit admin | `GET /api/admin/scoring/:eventId/audit` | Mengambil maksimal 100 log terbaru per tier/registration. |
| Bulk upload/revisi | `POST /api/admin/scoring/:eventId/upload` | Memvalidasi assigned judge/category, registration, criteria, skala, penalties dan time; upsert/delete scores/rekap di transaction dan audit perubahan. |
| Entry/update satu nilai | `POST /api/events/:eventId/scores` | Role staff allowlist; meng-upsert score untuk Juri assignment yang cocok dan menulis old/new audit. |
| Recap penalty/time | `PUT /api/admin/scoring/:eventId/participants/:registrationId/recap` | Validasi tier lock, time limit dan penalty IDs; update JSON recap dan audit perubahan penalty. |
| Config template | `GET/POST/PUT/DELETE /api/admin/scoring-formats...` | Membaca/mengubah template; validasi kategori, items, scales, groups, sebagian tie breakers/formula. |
| Assign Juri | `GET/PUT /api/admin/events/:eventId/judge-assignments` | Membaca dan mengganti daftar assignment event; role dan status kandidat Juri difilter saat daftar dibentuk. |
| Apply konfigurasi | `POST /api/admin/scoring-formats/apply` | Upsert criteria aktif per tier; nilai di luar rentang baru menolak apply; item yang tidak ada ditandai `active:false`, tidak dihapus. |
| Tier/settings | `PATCH /api/admin/scoring/:eventId/tiers`, `.../settings` | Menyimpan tiers/settings JSON; beberapa guard berupa `requireStaff` tanpa ownership check. |
| Lock tier | `PATCH /api/admin/scoring/:eventId/tiers/:tierId/lock` | Menetapkan `scoresLocked` pada tier JSON dan broadcast update; tidak memeriksa kelengkapan score. |
| Publish | `PATCH /api/admin/scoring/:eventId/publication` | Mengubah `leaderboardPublic` atau `announcementPublished`; tidak memeriksa kelengkapan/lock dan tidak mencatat publication audit. |
| Public result | `GET /api/results` | Mengembalikan daftar event/tier dan publication flags; untuk event/tier tertentu baru menghitung summary jika mode tersebut published. |
| Ranking internal | `GET /api/admin/scoring/:eventId/ranking` | Menyediakan summary/ranking untuk staf/owner. |

Handler utama berada di [backend/server.cjs](../../backend/server.cjs#L1228), [Juri GET/POST](../../backend/server.cjs#L1419), [hasil publik](../../backend/server.cjs#L4146), [publication/lock](../../backend/server.cjs#L4268), [format validator](../../backend/server.cjs#L4615), [apply format](../../backend/server.cjs#L5180), [score admin](../../backend/server.cjs#L5342), dan [ranking](../../backend/server.cjs#L5494).

## 5. Peta implementasi Next.js

### Sudah tersedia

- Halaman dashboard dan scoring Juri di `app/juri/`; Juri dapat melihat assignment, memasukkan score, menyimpan draft lokal/offline, mengirim score dan merekam voice note.
- `GET/POST /api/juri/score` membentuk konteks/form, mengecek role/assignment/tier/lock dan melakukan validasi nilai.
- `app/api/juri/scoring-config.js` membentuk field/skala dari konfigurasi; ini berfungsi serupa helper `getJuriScoringContext` Express.
- `app/api/participant/assessment-history/[registrationId]` mengambil histori score menggunakan Prisma di Next, lalu mengimpor `backend/scoring.cjs` untuk menghitung ringkasan.
- Ada endpoint lama `app/api/scoring/submit` untuk model legacy `Participant`/`Score`.

### Belum ditemukan di Next

Dalam inventaris route/page `app/` yang diperiksa tidak ditemukan:

- UI wizard untuk membuat/menerapkan scoring format, tiers, category/group/item/scale, penalties, formulas atau tie-breaker.
- UI assignment management Juri.
- Admin score editor/bulk import/recap koreksi.
- UI lock, audit perubahan score, publication toggle, ranking configuration/awards.
- Halaman hasil publik setara Vite `ResultsPage` atau Next `/api/results` handler.

Ini adalah ketiadaan dalam source tree yang diaudit, bukan pengujian runtime atau klaim tentang deployment.

### Perilaku ganda dan akses data

- Next `GET/POST /api/juri/score` membaca User, registration, assignment, criteria, scores dan config langsung dari Prisma. Perhitungan form/validasi di Next tidak memanggil Express sebagai satu-satunya business authority.
- POST tanpa voice note menulis `CompetitionScore` dan `ScoringAuditLog` langsung dari Next. Jika ada voice note, handler meneruskan request ke Express. Perilaku dan jalur penyimpanan dengan demikian berbeda berdasarkan payload.
- Next punya validasi tier/time/zero reason tersendiri, berbeda bentuk respons dan kode status dengan Express; perubahan logic dapat drift.
- Next dashboard Juri dan assessment history juga query Prisma langsung.
- Next `/api/scoring/submit` menulis `Score` model legacy; Express active path untuk penilaian konfigurasi modern adalah `CompetitionScore`.
- UI Next menggunakan tabel Vite `JuriScoreTable`, namun mempunyai wrapper, state draft dan submit flows yang berbeda dari `JuriScoringForm`.

## 6. Struktur konfigurasi penilaian

### Penyimpanan

- `Event.scoringConfiguration` menyimpan konfigurasi per event sebagai `Json?`; `Event.scoringFormatId` menunjuk template opsional.
- `ScoringFormat.configuration` menyimpan reusable JSON format.
- Konfigurasi dapat berisi daftar tiers dengan `tier.configuration`, `formatId`, `system`, `parentTierId`, `maxPerformanceTime`, `scoresLocked`, `leaderboardPublic`, dan `announcementPublished`.
- `ScoringCriterion` menyimpan normalized item per event/tier/category: `name`, `categoryId/name`, `weight`, `minScore`, `maxScore`, `active`.
- `EventRegistration` menyimpan `scoringTierId`, `grandFinalTierId`, scoring number, time dan penalties/phase recap JSON.
- Kategori, item groups, scale detail, formula, penalty definitions, tie-breaker, labels, announcement dan rankingAwards utamanya berada di JSON configuration, bukan relational tables.

### Wizard dan bidang konfigurasi

1. **Tingkatan:** nama, regular/Grand Final, parent tier dan waktu maksimum `MM:SS`.
2. **Unsur/kategori:** nama/id dan ranking group.
3. **Kelompok item:** setiap item harus muncul tepat satu kali pada satu group; nama group harus nonempty dan unik dalam kategori.
4. **Item/kriteria:** nama item, jumlah kolom (1–101), increment, nilai awal; preview nilai numerik.
5. **Penalti:** nama dan besaran pengurangan nonnegative.
6. **Formula:** jenis formula (`Nilai Akhir`, PBB/Varfor/Danton/Kostum, dll.) dan komponen kategori serta opsional “Total pinalti”.
7. **Tie-breaker:** time, kategori, group; satu atau lebih comparison entries dapat diurutkan per formula type.
8. **Assignment Juri:** memilih Juri dan kategori/group yang ditugaskan.
9. **Preview/form penilaian:** mengatur label, warna dan jumlah kolom per score level; nilai KS/K/C/B/BS adalah default yang dapat diubah.
10. **Ranking awards/pengumuman:** konfigurasi kategori juara, sumber rank/formula/manual, urutan juara dan hasil manual.

Rangkaian wizard terlihat di [ScoringFormatConfiguration.jsx](../../src/components/ScoringFormatConfiguration.jsx#L325). Score levels default `KS`, `K`, `C`, `B`, `BS` beserta warna dan column counts terdapat pada komponen yang sama. Skala item menghasilkan `minScore + index * increment` dan dibatasi max criteria. `0` adalah pilihan tersendiri, bukan salah satu opsi positif.

### Validation batas

- UI memvalidasi nama tier, format waktu, kategori, item/group, nilai penalty, formula minimal satu kategori pada “Nilai Akhir”, serta score-level total maksimum 101 kolom.
- Express memvalidasi duplikasi kategori/item/group, pembagian item tepat satu group, rentang scale, formula categoryIds dan sebagian tie-breaker selection.
- `scoring-settings-schema.cjs` menggunakan `.passthrough()` dan tidak mendefinisikan struktur `formulas`/term secara penuh. Validator Express tidak mewajibkan `Nilai Akhir` punya term penalty ataupun memvalidasi semua formula entries. Validasi UI bukan pengganti validasi server.
- Beberapa pengaturan peringkat dan award terpisah: `tieBreakers` menentukan perbandingan nilai sama; `rankingAwards` menentukan penempatan juara/pengumuman.

## 7. Cara perhitungan nilai setiap Juri

### Form dan pilihan nilai

- Express memilih criteria aktif yang sesuai tier peserta dan kategori assignment Juri; nilai form berisi `criterionId`, kategori, nama, `minScore`, `maxScore`, `weight`, opsi numerik dan label/color score level.
- Form UI menghitung total sementara sebagai `sum(value * field.weight)` untuk item Juri tersebut. Ini tampilan sementara, bukan sumber perhitungan final.
- Setiap item wajib punya satu nilai. Nilai 0 memerlukan salah satu alasan yang ditentukan server; reason tidak boleh dikirim untuk nilai nonzero.
- POST Express mewajibkan setiap criterion yang ditugaskan hadir tepat satu kali, menolak ID yang bukan bagian assignment, nilai di luar rentang/opsi, dan nilai 0 tanpa alasan.
- Satu request menyimpan score rows per criterion/Juri; upsert berarti nilai yang telah disimpan dapat berubah sebelum tier dikunci.
- Vite menyediakan local draft saat offline/server error. Kunci draft memuat tier saat load, tetapi `saveOffline` menulis key tanpa argumen tier (`JuriScoringForm.jsx:6`, `:137`, `:241`). Untuk tier non-default, draft tersebut berpotensi tidak ditemukan saat load tier yang sama; risiko ini hanya pada draft lokal belum terkirim.

### Data per Juri

`CompetitionScore` menyimpan event, registration, criterion, optional `judgeId`, `judgeLabel`, value, zero reason, created/updated timestamp. Hasil Juri dapat dibaca per `judgeId` di form; rekap melihat nilai per assigned judge label. Nilai Juri asli saat ini bukan snapshot immutable karena baris score yang sama di-upsert ketika Juri mengirim ulang.

## 8. Cara penggabungan hasil antar-Juri

Dalam [backend/scoring.cjs](../../backend/scoring.cjs#L36):

1. Untuk setiap kriteria aktif, backend membentuk daftar Juri eligible dari assignment kategori.
2. `judgeScores` menyimpan nilai submitted per label Juri, `expected` adalah jumlah Juri ditugaskan, dan `submitted` jumlah nilai yang ada.
3. Backend menghitung `average` untuk output ringkasan, tetapi `criterion.total` adalah **jumlah** score submitted, bukan average.
4. `categoryTotals` menjumlah `criterion.total * criterion.weight`.
5. Formula `Nilai Akhir` mengambil kategori/formula terms yang dikonfigurasi. Jika formula tidak tersedia, fallback menghitung weighted total untuk `categoryIds` (atau semua kategori bila tidak ada).

Dengan demikian **tidak ada auto-average dalam nilai akhir**. Satu Juri menghasilkan nilai independen per item; nilai dari semua Juri yang eligible dijumlahkan sesuai item, lalu dikalikan weight/formula. Akan tetapi belum ditemukan setting untuk formula per-Juri yang berbeda atau rumus median/average configurable: konfigurasi `formulas` membentuk total agregat. Pemilik sistem perlu mengonfirmasi bahwa jumlah nilai Juri (yang membuat skala total bergantung pada banyaknya assigned Juri) memang aturan bisnis yang ingin dipertahankan.

**Identity caveat:** ringkasan mencocokkan stored `judgeLabel` dengan label yang dibentuk dari nama/username saat ini; ia tidak menggunakan `judgeId` untuk lookup score. Rename Juri berisiko menghilangkan score lama dari calculated summary/expected submission.

## 9. Cara kerja penalti

- Admin mengatur penalty definitions (`id`, `name`, `value`); jumlah yang dikenakan per peserta disimpan pada `EventRegistration.scoringPenalties` dan per-tier `scoringPhaseRecaps`.
- Express recap endpoint hanya menerima penalty IDs yang terkonfigurasi dan quantities integer nonnegative; perubahan quantities membuat audit log.
- `scoringSummary` menghitung `penaltyTotal = sum(quantity * configured value)` dengan quantity nonnegative.
- Nilai penalty tidak masuk `categoryTotals` atau nilai item. Bila formula eksplisit berisi term `kind:"penalty"`, backend mengurangi `penaltyTotal` dari formula total.
- Pada fallback tanpa formula terms, `subtractPenalties` menentukan apakah penalty dikurangi.

### Konflik dengan target

UI formula membolehkan pengguna menghapus centang “Total pinalti”; konfigurasi dapat tetap lolos karena validasi formula hanya mensyaratkan ada minimal satu term kategori. Saat `Nilai Akhir.terms` tidak kosong, backend memakai formula terms dan tidak memakai fallback `subtractPenalties`. Jadi penalty dapat tidak mengurangi nilai akhir walaupun `subtractPenalties` bernilai true/default atau penalties tersedia. Ini **CONFLICT** pada konfigurasi yang menghilangkan penalty term. Penalty tidak terlihat mengurangi item/aspek secara langsung.

Rekomendasi: enforcement server harus menjaga invariant “penalty hanya pada final dan selalu berarah pengurangan” tanpa mengubah pilihan jumlah/jenis penalty yang telah dikonfigurasi. Jika penalty sengaja opsional per event, pemilik sistem harus mengonfirmasi bahwa rule tersebut berarti “tidak dikenakan” bukan rule per peserta yang bisa menaikkan skor.

## 10. Cara penentuan peringkat dan tie-breaker

- Ranking utama dimulai dari peserta yang lengkap, diurutkan nilai lebih tinggi lebih dahulu.
- `rankByValue` memberi rank hanya kepada peserta complete; incomplete mendapat `rank:null`, `rankingTotal:null`, `comparisonValue:null`.
- Tie-breaker membandingkan nilai numerik secara berurutan; jika array, pembanding berikutnya digunakan saat pembanding sebelumnya seri. Tie-breakers dapat berupa time, kategori, atau group.
- Untuk tie-breaker waktu, backend menggunakan waktu yang valid dan tidak melebihi maksimum; comparator mengurutkan nilai detik lebih tinggi lebih dahulu (paling dekat dengan maksimum). Waktu di luar maksimum/null tidak mengalahkan nilai valid.
- Ranking juga dibuat untuk kategori, formula values, grup PBB/Danton/Varfor/Kostum, dan overall. Group tertentu bisa diinferensikan dari nama/ID kategori.
- `RankingConfiguration` mengatur podium/award placement: kategori juara, sumber ranking/formula/manual, nomor rank 1–100, preview. Hasil manual diisi melalui pengumuman.

### Kesenjangan

- Source memiliki grup ranking khusus `pbb/danton/varfor/kostum` dan heuristik nama kategori, sementara target meminta konfigurasi dapat bervariasi pada event/kategori. Custom category dapat tersedia untuk category rankings, tetapi hasil grouping legacy masih bergantung pada hard-coded groups/nama.
- Express validator memvalidasi `tieBreakers.overall` dan `tieBreakers.categories`; entries list tidak divalidasi penuh sebagai struktur formula/tie breaker. Invalid entries dapat menghasilkan comparison null atau perilaku berbeda.
- Acceptance tests yang ada menunjukkan equal-rank, category tie-breaker, ordered comparisons dan valid time tie-breaker, tetapi test tidak dijalankan untuk audit ini.

## 11. Mekanisme penguncian dan koreksi

### Penguncian aktual

- `scoresLocked` tersimpan di object tier JSON `Event.scoringConfiguration`.
- Admin/owner endpoint PATCH dapat mengunci atau membuka tier; handler tidak memeriksa apakah semua score wajib sudah complete atau hasil sudah dipublikasikan.
- POST Juri, bulk score upload dan recap edit menolak perubahan ketika tier `scoresLocked === true`.
- Flag dapat diubah kembali menjadi `false`; jadi lock adalah status operasional yang dapat dibuka, bukan immutable final submission.
- Tidak ada per-judge final state atau status pengiriman final per registration. Setelah Juri mengirim, Juri tetap dapat POST revisi selama tier belum dikunci.

### Koreksi aktual

- `/api/events/:eventId/scores` meng-upsert `CompetitionScore` yang sama untuk nilai Juri, mengubah `value`, dan mencatat old/new pada `ScoringAuditLog` jika berubah.
- Admin bulk upload juga meng-upsert atau menghapus score saat menerima `value:null`; perubahan dicatat ke log. Jalur upload tidak meminta alasan koreksi.
- Recap penalty/time dapat diubah dan penalty changes diaudit; `ScoringAuditLog` tidak menyimpan reason field tersendiri.
- Tidak tampak endpoint correction-only yang mempertahankan nilai asli Juri sebagai immutable row/version dan menyimpan `reason`, replacement value, actor dan waktu secara eksplisit sebagai correction record.
- Client `undo/redo` pada admin score editor hanya state lokal sebelum upload, bukan histori koreksi server.

### Perbandingan dengan keputusan

Target mensyaratkan Juri tidak mengubah penilaian final; koreksi khusus Admin/Super Admin tidak mengubah nilai asli Juri dan wajib menyimpan old/new/reason/actor/time. Implementasi saat ini baru mempunyai **tier-wide manual lock** dan audit perubahan sebagian. Ini **CONFLICT**. Penguncian per Juri-submission, correction workflow, permission role dan approval/audit lengkap perlu dirancang sebelum migrasi UI.

## 12. Validasi kelengkapan penilaian

`scoringSummary` menentukan peserta complete apabila:

- terdapat minimal satu kriteria aktif;
- untuk setiap kriteria, `expected > 0`; dan
- jumlah submission memenuhi `submitted >= expected`.

Setiap category juga dihitung complete berdasarkan Juri assigned dan submissions pada criteria kategori tersebut. Form POST Juri memaksa seluruh field yang ditugaskan dikirim sekaligus.

**Gap:** publikasi dan lock tidak mensyaratkan semua peserta/kriteria/Juri wajib lengkap. Public API dapat menghasilkan hasil terpublikasi yang sebagian peserta belum memiliki rank dan nilai (karena calculation memberi null). Target melarang menetapkan hasil akhir/peringkat final sebelum seluruh penilaian wajib lengkap. Perlu readiness gate backend pada lock/finalize/publish (dengan definisi peserta yang wajib dinilai dan kategori assigned) dan tidak cukup mengandalkan nilai null di UI.

## 13. Mekanisme publikasi

- Publication fields `leaderboardPublic` dan `announcementPublished` disimpan dalam tier JSON configuration.
- Endpoint publik `GET /api/results` menyediakan daftar event/tier dan flags. Saat detail dipinta, memilih mode leaderboard/announcement; backend hanya membuat summary/announcement content bila flag mode tersebut true.
- Vite `ResultsPage` memakai flags untuk menonaktifkan/membatasi view; polling leaderboard berlangsung tiap 15 detik.
- Announcement manual placements mengambil nama/podium dari ranking result atau manualResults; publik API tetap gated oleh announcementPublished.

### Kesenjangan

- Toggle publication tidak memeriksa lock/completeness dan tidak menulis publication-change audit.
- Tidak ada snapshot/version publikasi; hasil yang dihitung dari score/config terkini dapat berubah setelah dipublikasikan bila pengguna mengubah data setelah tier dibuka.
- Publik API menyaring ringkasan berdasarkan publication flag, sesuai prinsip visibilitas, namun detail event/tier publication metadata memang terbuka untuk navigation.
- Perubahan hasil setelah publication memiliki score audit terbatas tetapi config change, tie-breaker, penalty definitions, weights, lock, publication dan formula update tidak dicatat sebagai satu jejak audit hasil.

## 14. Struktur database dan relasi

| Model / field | PK, FK dan constraint penting | Nullable / actions / risiko |
|---|---|---|
| `Event` | CUID PK; required `organizerId -> User`; optional `scoringFormatId -> ScoringFormat`; `scoringConfiguration Json?`; index status/startsAt dan organizer. [schema.prisma:141](../../prisma/schema.prisma#L141) | `organizerId` required; `scoringFormatId` optional `SetNull`; deleting Event cascades ke scoring child data. |
| `ScoringFormat` | CUID PK; `configuration Json`; `createdById -> User`; Event relation. [schema.prisma:361](../../prisma/schema.prisma#L361) | `createdById` required, User delete `Restrict`; format JSON bukan versioned history. |
| `ScoringCriterion` | CUID PK; required Event FK; `tierId`, `categoryId`, `categoryName`, `name`, `weight Float`, min/max, active; unique `(eventId,tierId,categoryId,name)`; index `(eventId,tierId,active)`. [schema.prisma:328](../../prisma/schema.prisma#L328) | Event delete cascade; score relation restrict on delete. Tidak memiliki FK ke category/group/tier karena struktur tersebut berada di JSON. |
| `JudgeAssignment` | UUID PK; required `eventId`, `judgeId`; `assignedCategories String[]`; unique `(eventId,judgeId)`, index judgeId. [schema.prisma:348](../../prisma/schema.prisma#L348) | Event/User delete cascade; category IDs tidak ber-FK. |
| `EventRegistration` | CUID PK; required Event; optional User; tier IDs, scoring number; scoring penalties/time/phase recaps JSON/string; unique `(eventId,scoringTierId,scoringNumber)`; indexes event/status/user. [schema.prisma:224](../../prisma/schema.prisma#L224) | Event delete cascade; User delete SetNull; no unique `(eventId,userId)`. |
| `CompetitionScore` | CUID PK; required Event, Registration, Criterion; optional `judgeId`; `judgeLabel`; value/reason; unique `(registrationId,criterionId,judgeLabel)` dan `(registrationId,criterionId,judgeId)`; event indexes. [schema.prisma:372](../../prisma/schema.prisma#L372) | Event/registration delete cascade; criterion delete restrict; judge delete SetNull. Separate FKs tidak memastikan eventId registration/criterion sama dengan score event. |
| `ScoringAuditLog` | CUID PK; event/tier/registration/criterion/actor IDs disimpan sebagai scalar; old/new Json; indexes event+time/registration+time. [schema.prisma:394](../../prisma/schema.prisma#L394) | Field IDs optional/defaulted dan tanpa FK; tidak ada append-only enforcement, correction reason, atau FK proof. |
| `Score` / `Participant` lama | UUID PK; Score mengacu Event, Participant dan Judge; unique `(participantId,judgeId)`; legacy penaltyScore. [schema.prisma:585](../../prisma/schema.prisma#L585) | `Participant` tidak terhubung ke EventRegistration/User; jalur legacy berbeda dari CompetitionScore. |

### Integrity risks

1. FK score ke event, registration dan criterion dibuat terpisah; tidak ada composite constraint bahwa semua berada pada event/tier yang sama.
2. `CompetitionScore.judgeId` nullable dan SetNull; label snapshot bertahan, ID Juri dapat hilang.
3. `judgeLabel` merupakan bagian unique key dan key yang dipakai summary; label berasal dari nama/username, bukan stable identity.
4. `JudgeAssignment.assignedCategories` serta JSON categories/item groups/formulas/penalties tidak memiliki relational FK/constraint terhadap category criteria.
5. `ScoringAuditLog` tidak memiliki referential FK ke event/actor/registration/criterion.
6. Score rows dan audit JSON dapat memiliki nilai ganda/konflik secara logical walaupun constraint unique tertentu ada; kondisi data aktual belum dihitung.
7. `CompetitionScore` FK ke Registration/criterion tidak menjamin keselarasan tier.
8. Event configuration and ScoringFormat copies may drift; applying template mutates criteria and config as a separate domain concern.

### Migration history

- `20261022211813_update_skema_database`: membentuk `ScoringCriterion`, `ScoringFormat`, `JudgeAssignment`, `CompetitionScore`, index dan FK awal.
- `20261022234803_update_skema_database`: warning destructive; drop `CompetitionScore.judgeId`, drop `JudgeAssignment`, menambah `judgeLabel` dan JSON `Event.scoringConfiguration`.
- `20261027204400_tiered_scoring`: menambah tierId pada criteria/registration dan unique/index per tier.
- `20261112100000_event_judge_assignments`: mengubah `JURI` ke `DEWAN_JURI`, create ulang `JudgeAssignment`, menambah `CompetitionScore.judgeId` nullable dan FK `ON DELETE SET NULL`; file tidak memperlihatkan backfill assignment atau mapping score label→judgeId.
- `20261203100000_add_zero_score_reason`: menambah alasan zero pada score.
- `20261205180000_phase_scoring_recap`: menambah JSON phase recap.
- `20261212140000_scoring_lock_audit_scanner`: membuat `ScoringAuditLog` dan indexes; tidak membuat FK audit resource IDs. Lock/publish fields berada pada JSON, bukan kolom relational.

Migration files hanya menunjukkan source history repository. Apakah migration tertentu diterapkan, gagal, direvisi manual, dan apakah data saat itu nonempty **UNVERIFIED**.

## 15. Otorisasi dan permission

### Express

- `requireAuth` memuat User terkini, menolak status bukan ACTIVE serta membandingkan token auth version.
- `getJuriScoringContext` mensyaratkan role `DEWAN_JURI`, event dan peserta valid, serta `JudgeAssignment` untuk event; criteria harus sesuai category assignment.
- Handler form Juri tidak secara eksplisit mengecek `isVerified`, `isApproved`, `approvalStatus` di `getJuriScoringContext`; daftar assignment Juri difilter pada route management. Perbedaan status perlu dikonfirmasi/ditutup dengan guard konsisten.
- `STAFF_ROLES` adalah `ADMIN`, `TEAM`, `TIM_REKAP`; role canonical `SUPER_ADMIN` dan `PANITIA` tidak menjadi allowlist utama di guard scoring.
- `requireStaffOrOwnedEvent` membolehkan legacy staff secara global, Panitia `EVENT_STAFF` hanya jika assignment/permission `score-edit`/`leaderboard`, atau Organizer yang menjadi `Event.organizerId`. Guard lain `requireStaff` tidak memeriksa event ownership/assignment.
- Endpoint score correction `POST /api/events/:eventId/scores` memakai STAFF_ROLES tetapi tidak memakai `requireStaffOrOwnedEvent`; route memeriksa event IDs antara registration/kriteria/event dan Juri label/assignment.
- Config settings/tier/template/assignment memakai guard berbeda; lock/publication memakai `requireStaffOrOwnedEvent`, sehingga Organizer-owner bisa menjalankan aksi tersebut, walau target menyatakan konfigurasi scoring oleh Admin/Super Admin. Event staff khusus ditolak untuk publication/lock.

### Next.js

- `auth()` dan `prisma.user` mengecek identity/status/role dalam handler Next.
- GET/POST API Juri mengulang assignment, tier, criteria, score-range dan lock checks sendiri.
- Karena beberapa route Next melakukan Prisma writes, Express bukan satu-satunya sumber otorisasi/business logic; hasil policy dapat berbeda.

### Gap terhadap canonical target

Konsolidasi role menjadi `ADMIN`/`SUPER_ADMIN` untuk konfigurasi platform, `PANITIA` dengan permission event-specific, `JURI` assignment-scoped dan `PESERTA` hanya pada registration, belum tercermin konsisten. `ORGANIZER` owner memiliki beberapa kontrol yang sekarang mengubah lock/publikasi. Tidak ada role `SUPER_ADMIN` canonical pada scoring guards. Penetapan matriks final per route perlu menyelaraskan audit role canonical terdahulu dan kebijakan scoring pemilik sistem.

## 16. Perbandingan Vite, Express, dan Next.js

| Area | Vite | Express | Next.js | Status untuk target |
|---|---|---|---|---|
| Konfigurasi skor | Wizard komprehensif event/tier; local draft dan preview. | Menyimpan JSON/template/criteria; validasi server sebagian. | UI konfigurasi tidak ditemukan pada tree yang diperiksa. | Belum dimigrasikan ke Next; Express tetap perlu source of truth. |
| Assignment Juri | `AssignJudgeModal` dipanggil dari scoring config. | `JudgeAssignment` CRUD dan validasi category assignment. | Dashboard membaca assignment langsung via Prisma; admin management tidak ditemukan. | UI dan policy baru sebagian. |
| Input Juri | `JuriScoringForm`; submit ke Express; offline local draft. | Validasi dan persist score/zero reason/audit; lock tier. | Similar form; Next API validasi sendiri dan write direct Prisma kecuali voice note. | CONFLICT arsitektur; behavior drift risk. |
| Rekap per Juri | Admin sheet dan readonly assessment UI. | Menyediakan judgeScores dan total/ranking summary. | Assessment history memakai Prisma dan scoring helper; admin recap UI tidak ditemukan. | Perlu API stable Express dan parity. |
| Score corrections | UI bulk editor/recap. | Mutasi existing score + audit old/new; lock. | Admin correction flow tidak ditemukan. | Immutability/reason requirement belum terpenuhi. |
| Penalty/time | Konfigurasi dan recap UI. | JSON persist, validation, audit penalty quantity. | Tidak ada admin UI; time-specific scoring input berbeda pada route lama. | Need preserve current configured behavior. |
| Rank/tie-breaker | Config editor, results and award preview. | `scoringSummary` rank/tie logic. | API/page untuk public ranking tidak ditemukan. | Calculation belongs only Express; Next display proxy only. |
| Publication | Vite toggle and public result page. | Publication gate in `/api/results`. | No Next result/API handler found. | Public visibility gate exists in Express; Next frontend migration missing. |

## 17. Daftar gap terhadap keputusan yang sudah disepakati

`COMPLIANT` = sesuai secara statis; `CONFLICT` = berlawanan; `PARTIAL` = sebagian; `MISSING` = tidak ditemukan di tree; `UNVERIFIED` = memerlukan database/runtime.

| ID | Status | Risiko | Gap dan bukti utama |
|---|---|---|---|
| SC-01 | COMPLIANT | LOW | Score disimpan per Juri dan nilai final tidak memakai average; `average` output tidak dipakai total. [backend/scoring.cjs](../../backend/scoring.cjs#L55) |
| SC-02 | PARTIAL | MEDIUM | Config event/tier fleksibel, tapi banyak aturan berada di JSON dan schema validasi formula longgar. [schema.prisma](../../prisma/schema.prisma#L181), [ScoringFormatConfiguration](../../src/components/ScoringFormatConfiguration.jsx#L325) |
| SC-03 | CONFLICT | HIGH | Formula eksplisit dapat melewatkan penalti karena fallback tidak dijalankan saat ada terms. [backend/scoring.cjs](../../backend/scoring.cjs#L86) |
| SC-04 | PARTIAL | HIGH | Completeness memberi rank null, tetapi publish/lock tidak mensyaratkan hasil lengkap. [backend/scoring.cjs](../../backend/scoring.cjs#L62), [server.cjs](../../backend/server.cjs#L4268) |
| SC-05 | PARTIAL | MEDIUM | Configurable tie-breakers tersedia; ranking categories/groups masih punya hard-coded group/inference dan entries validation terbatas. [backend/scoring.cjs](../../backend/scoring.cjs#L183) |
| SC-06 | CONFLICT | HIGH | Tidak ada per-Juri final lock; tier lock dapat dibuka kembali, Juri dapat mengirim ulang sebelum lock. [server.cjs](../../backend/server.cjs#L1530) |
| SC-07 | CONFLICT | HIGH | Koreksi mengubah row score asli, tanpa reason/correction version immutable dan role guard Admin/Super Admin konsisten. [server.cjs](../../backend/server.cjs#L5342) |
| SC-08 | PARTIAL | HIGH | Public gate by publication flag ada, tetapi no completeness/final lock/version audit. [server.cjs](../../backend/server.cjs#L4146) |
| SC-09 | CONFLICT | HIGH | Role/permissions tidak konsisten dengan canonical roles, beberapa route pakai legacy global staff dan owner bypass. [server.cjs](../../backend/server.cjs#L63) |
| SC-10 | CONFLICT | HIGH | Next Juri API direct Prisma write/duplicate authz and scoring logic; voice note path forward-only exception. [app/api/juri/score/route.ts](../../app/api/juri/score/route.ts#L191) |
| SC-11 | MISSING | MEDIUM | Next scoring configuration/admin editor/public results UI tidak ditemukan pada app tree. |
| SC-12 | PARTIAL | HIGH | Schema tidak menegakkan composite event/tier integrity; audit resource fields no FK. [schema.prisma](../../prisma/schema.prisma#L372) |
| SC-13 | CONFLICT | HIGH | Reconciliation score memakai `judgeLabel` current display identity, bukan stable `judgeId`. [backend/scoring.cjs](../../backend/scoring.cjs#L38) |
| SC-14 | CONFLICT | HIGH | Historical migration drops judge attribution and assignments; backfill tidak tampak berikutnya. [20261022234803 migration](../../prisma/migrations/20261022234803_update_skema_database/migration.sql#L51), [20261112100000 migration](../../prisma/migrations/20261112100000_event_judge_assignments/migration.sql#L25) |
| SC-15 | PARTIAL | MEDIUM | Score/penalty updates logged, tetapi formula/config, lock, publication and correction reason audit tidak konsisten. [schema.prisma](../../prisma/schema.prisma#L394) |
| SC-16 | CONFLICT | HIGH | Legacy Next submit API menulis `Score`/`Participant`, berbeda dari modern EventRegistration/CompetitionScore pipeline. [app/api/scoring/submit/route.ts](../../app/api/scoring/submit/route.ts#L26) |
| SC-17 | UNVERIFIED | NOT ASSESSED | Applied migrations, relational counts/orphans, backups, runtime route traffic and production behavior were not inspected. |

## 18. Risiko kehilangan data atau perubahan hasil

1. **Juri assignment loss:** migration `20261022234803` drop `JudgeAssignment`; later create does not show restore/backfill. Current environment impact unknown.
2. **Juri attribution loss:** same migration drops `CompetitionScore.judgeId`; later `judgeId` nullable added with no visible mapping. Old judge-label scores may remain, but identity attribution cannot be assumed.
3. **Score effective disappearance after rename:** summary matches current assigned label to score label; value row may remain in DB but no longer count toward current totals/completeness.
4. **Config changes affect historical ranking:** criteria weight/range/category formulas and configuration JSON can be changed; audit does not snapshot config version used for prior scoring.
5. **Removed item data:** applying a format deactivates obsolete criteria rather than deleting; scores remain due criterion `Restrict`, a useful preservation behavior. But old inactive criteria may not participate in current calculation.
6. **Bulk edit can erase current score rows:** `value:null` deletes score rows; an audit old/new record is written, but preservation depends on audit retention and content, not immutable source score.
7. **Penalty/final result drift:** incomplete, penalty omission, changed tie-breaker/config, unlock and post-publication edits can change total/rank.
8. **Tier reassignment risk:** moving participants/tiers is blocked in some cases when scores exist; deleting tiers with participants/criteria/scores is guarded. Actual historical assignment consistency not inspected.
9. **FK mismatches:** independent event/registration/criterion FKs allow cross-event combination at schema level even though many handlers query-check scope.
10. **Audit orphanability:** `ScoringAuditLog` contains scalar IDs with no FK and can persist records after source deletion, but orphan reconciliation is not enforced.
11. **Local unsent draft risk:** Vite Juri offline draft save key omits tier although load key includes it; tier-specific unsent drafts may not restore.
12. **Data actual state:** no production/staging database query, migration ledger, backup check, or row count was performed; all actual counts and impacts remain UNVERIFIED.

## 19. Rekomendasi desain migrasi

1. **Keep Express authoritative:** implement and validate every score/config/rank/publication/correction rule in Express; Next should call Express through a thin BFF/proxy or browser API layer, not import Prisma for scoring writes.
2. **Freeze the business contract before UI migration:** record formula semantics, whether final aggregate is sum vs average, score completeness scope, penalty invariant, ranking/tie rules, score submission finality and correction permissions.
3. **Use one shared API contract:** request/response schemas and error semantics for scoring context, score submit, score history, admin corrections, penalties/time, configuration, publication and public results. Next UI should not reimplement business validation as authority.
4. **Make score identity stable:** use `judgeId` as identity; keep `judgeLabel` as immutable presentation snapshot. Legacy rows lacking judgeId require evidence-based manual reconciliation, not name-only automatic migration.
5. **Represent immutable Juri submission lifecycle:** distinct draft/final state per Juri and registration/tier; final submission should reject further Juri updates. Admin/Super Admin correction should create a separate audited correction/version, preserve original score values, capture reason/actor/time and not reopen Juri submission.
6. **Finalization gates:** Express should calculate required assignments and complete scores server-side before finalization/publication; deny final rank publication while mandatory scores are missing.
7. **Penalty invariant:** validate formula terms server-side; penalties must only be applied at final-score layer and as nonpositive adjustments. Do not silently remove current event-specific penalty policy while resolving optional behavior.
8. **Configuration versioning:** preserve exact config snapshot/version or a durable audit record when scoring begins and when formula/weights/penalty/tie-breakers change; define whether changes are blocked after first submission/finalization.
9. **Referential integrity:** first read-only check event/tier relationships and counts; then design/validate cross-event consistency constraints or transaction-level checks. Do not add migrations until orphan/legacy data are measured.
10. **Publication history:** audit publish/unpublish and any change to score/config after publication; consider explicit revision marker and cache invalidation so public results match approved published version.
11. **Preserve formula and score history:** retain inactive criteria, old score values and attribution; reconcile `Score`/`Participant` and `CompetitionScore`/`EventRegistration` pipelines before deprecating legacy endpoints.
12. **Role matrix:** align six canonical roles and event-scoped `PANITIA` permissions; event ownership is not equivalent to Admin/Super Admin authority. Assignment and endpoint access must be checked on every backend request.

## 20. Urutan implementasi yang disarankan

Semua tahap di bawah adalah rekomendasi masa depan, bukan pekerjaan yang dilakukan:

1. Pemilik sistem menyetujui definisi kalkulasi agregat, penalty, final score, completeness, tie-breaker, correction, role matrix dan publikasi.
2. Lakukan inventaris read-only per environment: migration ledger, schema/FKs/indexes, counts per model, score by judge IDs/labels, registration/tier relations, audit data, backup/restore proof.
3. Rekonsiliasi historical JudgeAssignment/CompetitionScore migrations, legacy `Score`/`Participant`, duplicate labels, null judgeIds dan cross-event/tier mismatches. Masukkan data ambigu ke manual quarantine.
4. Bekukan contract tests/fixtures untuk score formula, penalties, zero reasons, completeness, rankings, correction lock, publication and role permissions; hasil test baseline perlu disepakati.
5. Implementasikan rule dan API konsolidasi pada Express dahulu; pertahankan payload/business behavior Vite sampai parity terverifikasi.
6. Migrasikan Next UI dalam slice: (a) Juri dashboard/form, (b) admin config/assignment, (c) correction/recap, (d) ranking/public result. Tiap UI memanggil Express saja.
7. Jalankan shadow/compare calculation pada salinan/synthetic fixtures tanpa perubahan hasil production; rekonsiliasi output per participant/Juri dan rank.
8. Cutover per halaman/role dengan rollback ke Vite; pertahankan Express routes lama sampai routing traffic dan hasil audit confirmed.
9. Setelah cutover, ukur API parity, errors, incomplete scores, audit completeness dan public visibility; hapus legacy path hanya setelah keputusan dan bukti migrasi.

## 21. Acceptance criteria

1. Konfigurasi event dan tier yang berbeda dapat dipertahankan; tiap request form mendapatkan konfigurasi tier yang benar.
2. Admin/Super Admin dapat mengatur category, item, group, scales, label/color, weight, penalty, formula, tie-breaker, time dan ranking awards sesuai permission yang disetujui.
3. Nilai score options dibentuk dari configured min/count/increment dan terikat min/max; zero selalu mengikuti aturan reason.
4. Setiap Juri hanya melihat/mengirim nilai untuk event, peserta, tier, item dan kategori dalam assignment aktif.
5. Score tersimpan dengan stable `judgeId`; perubahan display name tidak menghapus nilai dari total atau status lengkap.
6. Nilai setiap Juri tetap dapat dilihat terpisah; aggregate mengikuti formula yang disetujui dan tidak melakukan average otomatis.
7. Penalti hanya mengurangi nilai akhir, tidak mengubah nilai aspek/item, dan formula tidak dapat membalik penalti menjadi tambahan.
8. Penilaian yang ditandai final tidak dapat diubah oleh Juri pada request berikutnya, termasuk request langsung di luar UI.
9. Koreksi Admin/Super Admin lewat mekanisme khusus menyimpan nilai original dan replacement, alasan, actor, waktu, audit; original Juri tetap tidak berubah.
10. Nilai final/rank tidak dapat ditetapkan/dipublikasikan sebelum seluruh Juri/criteria wajib complete.
11. Equal totals diperingkat hanya dengan urutan tie-breaker yang ada di konfigurasi; tak ada default tie-breaker business rule baru.
12. Hasil unpublished tidak mengungkap ranking/score lewat public endpoints; publication changes and post-publication amendments are audited/versioned.
13. Vite dan Next UI mengirim command ke Express; Next scoring route tidak membaca/menulis scoring models melalui Prisma secara langsung.
14. Public result page Next menampilkan data yang sama dengan Express API dan menghormati publication flags.
15. Semua legacy score records, assignments, attribution, participants/registrations, penalties, audit entries dan config snapshots direkonsiliasi; counts dan referential integrity cocok sebelum/sesudah migrasi atau exceptions terdokumentasi.
16. Noncanonical/ambiguous roles/assignments tidak memperoleh privilege tambahan; rekonsiliasi dilakukan manual.
17. Semua endpoint score/config/assignment/lock/correction/publication dites dengan positive, negative, direct-resource-ID, cross-event dan stale-session cases.
18. Audit logs menampilkan perubahan score, penalties, config, assignment, lock, correction dan publication dengan actor/reason/old/new/time.

Acceptance criteria ini belum diuji atau diterapkan.

## 22. Daftar hal yang masih belum dapat dipastikan

- Keadaan database aktual: record/assignment/score counts, role labels, duplicate/orphan/cross-event records, applied migration ledger dan current constraints.
- Apakah migration destruktif Juri pernah berjalan terhadap environment yang berisi data.
- Apakah assignment Juri yang sudah dicabut harus tetap terhitung dalam kelengkapan score historis atau hanya assignment aktif pada finalization point.
- Apakah aggregate nilai wajib menjumlahkan semua Juri (perilaku source saat ini) atau aturan yang berbeda; larangan average otomatis saja belum menentukan operasi aggregate lengkap.
- Apakah penalty wajib selalu dikurangkan jika penalty quantity nonzero, atau boleh dinonaktifkan sebagai policy konfigurasi event.
- Definisi “penilaian final” (per Juri/per peserta/per tier) dan siapa yang dapat unlock dalam emergency.
- Apakah correction dapat mengubah ranking/publikasi secara langsung, dan bagaimana versi publik sebelumnya ditampilkan.
- Role matrix final bagi Admin, Super Admin, Organizer owner dan Panitia permission untuk config, assignment, lock, correction, recap, publish.
- Batas Juri yang “wajib” dinilai pada setiap item bila categories/groups assignment berbeda.
- Kebijakan untuk score label lama jika akun Juri rename/merge/deactivate dan untuk rows dengan `judgeId=NULL`.
- Kebutuhan mempertahankan audio koreksian setelah 7 hari; audit statis hanya melihat expiry/deletion policy di handler.
- Jalur deployment/runtime yang benar-benar menerima traffic (Vite, Next, Express, reverse proxy, background jobs) dan semua client yang memakai legacy API.
- Apakah Next app tree mencakup semua fitur admin yang di-deploy; audit hanya memeriksa file yang tersedia pada repository.
- Behavior concurrency/race ketika dua Juri/Admin memperbarui score/config bersamaan; tidak diuji dengan runtime.
- Referential integrity score/event/tier aktual dan kondisi backup/restore.

### Catatan pembuktian dan batasan

- Temuan **source** merujuk implementasi yang terlihat; tidak sama dengan bukti semua jalur runtime dipakai.
- Temuan **schema/migration** menjelaskan struktur dan sejarah file repository; tidak menyatakan database aktual mengikuti file tersebut.
- Fitur, keberhasilan operasional dan performa tidak diklaim “berjalan” atau “lulus test”; tidak ada build/test/runtime request yang dilakukan.
- Test file `tests/scoring.test.js` dibaca secara statis untuk memahami intended calculations, tetapi tidak dijalankan.
- Tidak ada query ke database atau inspeksi data pengguna. Production behavior, database rows, backups dan applied migrations tetap **UNVERIFIED**.
- Hanya dokumen audit baru ini yang dibuat; source code, schema, migration, configuration, database dan data pengguna tidak diubah. Tidak ada build, test, migration, seed, commit, push atau reset Git.
