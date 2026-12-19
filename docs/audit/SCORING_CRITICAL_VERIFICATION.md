# Verifikasi Kritis Modul Penilaian

## Ruang lingkup dan batas bukti

Audit statis terarah pada source code repository: input dan kalkulasi penalti, status kunci penilaian, role/permission, jalur submit Juri Next.js dan Express, rekap, ranking, publikasi, serta penyimpanan dan audit. Tidak ada source lain yang diuji saat runtime; database aktual tidak diakses. Nomor baris mengacu pada source yang dibaca dalam audit ini.

## Ringkasan

| ID | Status | Temuan |
|---|---|---|
| P-1 | PARTIAL | Penalti dimasukkan melalui UI rekap dan disimpan pada registrasi peserta; backend membatasi akses, tetapi cakupan role yang diizinkan belum dapat dipastikan sesuai tafsir “pihak administratif yang berwenang”. |
| P-2 | CONFLICT | Rumus `Nilai Akhir` yang memiliki komponen tetapi tidak memasukkan term penalti menghasilkan total tanpa pengurangan penalti. |
| P-3 | CONFLICT | Editor rumus mengizinkan term penalti pada rumus selain `Nilai Akhir`; backend menerapkannya pada ranking rumus tersebut juga. |
| P-4 | PARTIAL | Rekap/ranking dihitung dari data terbaru, tetapi cache hasil publik tidak diinvalidasi saat penalti berubah dan dapat menyajikan data lama sampai TTL habis. |
| L-1 | PARTIAL | Status kunci tersimpan dan diperiksa backend, tetapi merupakan kunci tingkat/event secara keseluruhan, bukan status final per Juri. |
| L-2 | CONFLICT | Endpoint pembukaan kunci tidak dibatasi hanya ke role `ADMIN`; organizer pemilik event dan beberapa role staf juga lolos guard. |
| L-3 | CONFLICT | Submit Juri tidak mengunci penilaiannya sendiri; setelah tier dibuka, Juri dapat mengirim ulang berulang kali sampai seseorang mengunci tier secara manual. |
| L-4 | MISSING | Pembukaan/penutupan kunci tidak menulis audit log khusus, tidak meminta alasan, dan tidak menyimpan riwayat perubahan kunci. |
| L-5 | COMPLIANT | Juri tidak memiliki jalur pembukaan kunci; endpoint kunci memerlukan autentikasi dan guard staf/pemilik, sedangkan role Juri tidak memenuhi guard. |

Database aktual, perilaku runtime, dan hasil deployment tetap **UNVERIFIED**. Kesimpulan di bawah adalah perilaku source code, bukan hasil pengujian eksekusi.

## A. Penerapan penalti

### P-1 — Input, penyimpanan, dan otorisasi

**Status: PARTIAL**

- **UI:** Halaman rekap Vite menyediakan bagian “PINALTI / INPUT MANUAL ADMIN” dan mengumpulkan kuantitas berdasarkan peserta dan ID jenis penalti. Nilai pengurangan ditampilkan sebagai kuantitas dikalikan nilai konfigurasi. Bukti: [`src/components/ScoringModule.jsx:1813-1840`](../../src/components/ScoringModule.jsx#L1813) dan [`src/components/ScoringModule.jsx:1873-1938`](../../src/components/ScoringModule.jsx#L1873).
- **Pengiriman:** `uploadScores` mengirimkan `recaps` ke `POST /api/admin/scoring/:eventId/upload`, termasuk `registrationId`, `penaltyQuantities`, dan waktu tampil. Bukti: [`src/components/ScoringModule.jsx:659-721`](../../src/components/ScoringModule.jsx#L659).
- **API dan validasi:** `POST /api/admin/scoring/:eventId/upload` dan `PUT /api/admin/scoring/:eventId/participants/:registrationId/recap` memvalidasi kuantitas serta memastikan ID penalti tersedia pada konfigurasi event. Keduanya menolak perubahan ketika tier terkunci. Bukti: [`backend/server.cjs:4427-4463`](../../backend/server.cjs#L4427) dan [`backend/server.cjs:5414-5444`](../../backend/server.cjs#L5414).
- **Penyimpanan dan relasi:** Penalti terhubung ke `EventRegistration` peserta/regu. Nilai kuantitas tersimpan di `scoringPenalties` (JSON); rekap per tingkat disimpan di `scoringPhaseRecaps[tierId]`. Untuk tier non-grand-final, kedua endpoint juga mengisi `scoringPenalties`; `getScoringEvent` memproyeksikan rekap tier aktif ke registrasi yang dihitung. Bukti: [`prisma/schema.prisma:224-240`](../../prisma/schema.prisma#L224), [`backend/server.cjs:4016-4030`](../../backend/server.cjs#L4016), [`backend/server.cjs:4117-4142`](../../backend/server.cjs#L4117), [`backend/server.cjs:4535-4553`](../../backend/server.cjs#L4535), dan [`backend/server.cjs:5450-5462`](../../backend/server.cjs#L5450).
- **Audit perubahan penalti:** Perubahan kuantitas dicatat sebagai `penalty:<id>` dengan nilai lama/baru dan actor ID, nama, serta role di `ScoringAuditLog`. Bukti: [`backend/server.cjs:4554-4578`](../../backend/server.cjs#L4554) dan [`backend/server.cjs:5463-5486`](../../backend/server.cjs#L5463).
- **Role/permission:** Kedua API memakai `requireAuth` dan `requireStaffOrOwnedEvent`. Guard mengizinkan role staf, Organizer yang memiliki event, dan `EVENT_STAFF` dengan permission `score-edit`. Daftar role staf saat ini adalah `ADMIN`, `TEAM`, dan `TIM_REKAP`; Juri tidak termasuk. Bukti: [`backend/server.cjs:332-360`](../../backend/server.cjs#L332), [`backend/roles.cjs:1-12`](../../backend/roles.cjs#L1), serta pengecekan `score-edit` pada [`backend/server.cjs:345-355`](../../backend/server.cjs#L345).

**Perbandingan dan dampak:** Penilaian Juri tidak memiliki jalur untuk mengubah rekap penalti; input dibatasi ke aktor yang memiliki akses staf atau kewenangan event. Namun, keputusan bisnis tidak merinci apakah Organizer dan staf event berpermission `score-edit` termasuk “pihak administratif yang berwenang”. Karena itu, kesesuaian cakupan role perlu dikonfirmasi sebelum mempersempit atau memperluasnya.

### P-2 — Penalti dapat terlewat pada rumus Nilai Akhir

**Status: CONFLICT**

`scoringSummary` membentuk `penaltyTotal` dari kuantitas rekap dan nilai penalti. Jika konfigurasi memiliki `finalFormula.terms` yang tidak kosong, total dihitung hanya dari terms tersebut; penalti dikurangi jika term penalti disertakan. Jalur fallback tanpa terms memakai `subtractPenalties`, tetapi nilai itu tidak menjadi fallback saat rumus berisi term kategori tanpa term penalti. Bukti: [`backend/scoring.cjs:73-105`](../../backend/scoring.cjs#L73).

Konfigurator menyediakan checkbox term penalti yang opsional. Validasi rumus mensyaratkan sekurangnya satu kategori untuk `Nilai Akhir`, bukan term penalti. Penyimpanan `subtractPenalties` hanya mencerminkan keberadaan term penalti pada rumus tersebut. Bukti: [`src/components/ScoringFormatConfiguration.jsx:535-550`](../../src/components/ScoringFormatConfiguration.jsx#L535), [`src/components/ScoringFormatConfiguration.jsx:606-653`](../../src/components/ScoringFormatConfiguration.jsx#L606), dan [`src/components/ScoringFormatConfiguration.jsx:1142-1168`](../../src/components/ScoringFormatConfiguration.jsx#L1142).

Preview nilai sementara pada `ScoringModule` memakai pola serupa: jika formula terms berisi item, ia mengikuti term dan tidak menjalankan fallback pengurangan. Bukti: [`src/components/ScoringModule.jsx:752-782`](../../src/components/ScoringModule.jsx#L752).

**Dampak:** konfigurasi rumus final yang sah menurut validasi saat ini dapat menghasilkan nilai akhir dan peringkat tanpa penalti. Ini bertentangan dengan keputusan bahwa penalti harus mengurangi nilai akhir.

**Rekomendasi teknis:** pertahankan rumus bisnis yang disetujui; sebelum implementasi, tentukan dan validasi bahwa kalkulasi `Nilai Akhir` selalu mengurangi penalti tepat satu kali, terlepas dari bentuk konfigurasi yang tersimpan. Periksa konfigurasi lama secara statis/data terpisah sebelum perubahan apa pun; audit ini tidak mengakses database dan tidak memastikan konfigurasi aktual.

### P-3 — Term penalti tersedia pada rumus ranking selain Nilai Akhir

**Status: CONFLICT**

UI formula menampilkan pilihan “Total pinalti (otomatis dikurangi)” untuk setiap formula dalam daftar, bukan hanya formula bertipe `Nilai Akhir` ([`src/components/ScoringFormatConfiguration.jsx:1142-1168`](../../src/components/ScoringFormatConfiguration.jsx#L1142)). Backend menghitung ranking semua formula non-final dari terms; term penalti selalu dikurangkan ([`backend/scoring.cjs:247-265`](../../backend/scoring.cjs#L247)).

**Perbandingan dan dampak:** keputusan menyatakan penalti hanya mengurangi nilai akhir, bukan nilai aspek/item. Opsi dan kalkulasi tersebut memungkinkan penalti turut mengubah ranking formula non-final. Perilaku aktual bergantung pada konfigurasi; audit statis tidak menyatakan konfigurasi event tertentu memakai opsi itu.

**Rekomendasi teknis:** batasi pemakaian term penalti pada rumus nilai akhir atau tetapkan secara eksplisit semantik rumus non-final sebelum implementasi. Jangan mengubah konfigurasi atau aturan bisnis tanpa persetujuan.

### P-4 — Rekalkulasi dan penyajian hasil

**Status: PARTIAL**

- Penalti disimpan pada `EventRegistration`, bukan sebagai nilai yang dikurangi dari setiap item `CompetitionScore`. `scoringSummary` menghitung penalti dan total saat dipanggil ([`backend/scoring.cjs:73-106`](../../backend/scoring.cjs#L73)); kategori/aspek dihitung terpisah sebelum itu ([`backend/scoring.cjs:62-71`](../../backend/scoring.cjs#L62)). Ini sesuai pemisahan penalti dari nilai item, dengan keterbatasan rumus di P-2/P-3.
- Perubahan penalti memancarkan `scoring:master-updated` ([`backend/server.cjs:4583-4592`](../../backend/server.cjs#L4583), [`backend/server.cjs:5487-5493`](../../backend/server.cjs#L5487)). Endpoint ranking administratif dan endpoint hasil publik menggunakan `scoringSummary` untuk memperoleh ranking/total ([`backend/server.cjs:5494-5498`](../../backend/server.cjs#L5494), [`backend/server.cjs:4213-4218`](../../backend/server.cjs#L4213)). Tidak ditemukan penyimpanan hasil akhir yang perlu diperbarui terpisah.
- `/api/results` memakai cache respons dengan TTL 5.000 ms. Cache mengambil respons berdasarkan URL dan menyajikan entri selama belum kedaluwarsa; tidak ditemukan invalidasi cache oleh endpoint perubahan penalti ([`backend/server.cjs:205-261`](../../backend/server.cjs#L205), [`backend/server.cjs:4146`](../../backend/server.cjs#L4146)).

**Dampak:** rekap baru akan dihitung dari data tersimpan pada permintaan yang tidak terlayani cache, tetapi hasil publik yang sama dapat sementara menampilkan nilai lama hingga cache kedaluwarsa. Sinyal realtime tidak membuktikan bahwa cache HTTP publik telah dibersihkan.

**Rekomendasi teknis:** bila hasil publik harus berubah segera, invalidasi cache hasil terkait pada perubahan penalti atau gunakan strategi cache yang konsisten dengan SLA publikasi. Verifikasi juga pembaruan klien melalui runtime test pada tahap implementasi mendatang.

## B. Pembukaan kembali penilaian Juri

### L-1 — Status kunci persisten dan pemeriksaan backend

**Status: PARTIAL**

UI admin mengirim `PATCH /api/admin/scoring/:eventId/tiers/:tierId/lock` untuk mengubah boolean `locked` ([`src/components/ScoringModule.jsx:882-900`](../../src/components/ScoringModule.jsx#L882), tombol pada [`src/components/ScoringModule.jsx:1260-1278`](../../src/components/ScoringModule.jsx#L1260)). Express menulis `scoresLocked` ke `Event.scoringConfiguration.tiers` melalui `prisma.event.update` dan memancarkan pembaruan konfigurasi ([`backend/server.cjs:4306-4330`](../../backend/server.cjs#L4306)).

Status diperiksa di backend:

- Jalur submit Juri Next membaca flag tier dan menolak POST saat terkunci ([`app/api/juri/score/route.ts:89-97`](../../app/api/juri/score/route.ts#L89), [`app/api/juri/score/route.ts:223-232`](../../app/api/juri/score/route.ts#L223)).
- Jalur submit Juri Express yang menerima voice note juga menolak submit ketika tier terkunci ([`backend/server.cjs:1530-1549`](../../backend/server.cjs#L1530)).
- Jalur upload rekap/admin menolak edit nilai dan penalti saat tier terkunci ([`backend/server.cjs:4427-4445`](../../backend/server.cjs#L4427), [`backend/server.cjs:5414-5428`](../../backend/server.cjs#L5414)).

Tetapi, flag adalah kunci seluruh tier, bukan kunci final atas submission individual Juri. Schema `CompetitionScore` tidak memiliki field status submit/final per Juri ([`prisma/schema.prisma:372-392`](../../prisma/schema.prisma#L372)).

### L-2 — Endpoint kunci tidak hanya memberi kewenangan kepada Admin

**Status: CONFLICT**

`PATCH /api/admin/scoring/:eventId/tiers/:tierId/lock` menggunakan `requireAuth` dan `requireStaffOrOwnedEvent`, bukan pemeriksaan eksplisit `req.user.role === "ADMIN"` ([`backend/server.cjs:4306`](../../backend/server.cjs#L4306)).

Guard tersebut:

- Mengizinkan semua `isStaffRole`; daftar role yang didefinisikan adalah `ADMIN`, `TEAM`, `TIM_REKAP` ([`backend/roles.cjs:1-6`](../../backend/roles.cjs#L1)).
- Mengizinkan Organizer yang memiliki event melalui cabang pemeriksaan ownership ([`backend/server.cjs:339-360`](../../backend/server.cjs#L339)).
- Menolak `EVENT_STAFF` untuk path `/tiers/:tierId/lock` secara eksplisit ([`backend/server.cjs:343-346`](../../backend/server.cjs#L343)).

`SUPER_ADMIN` tidak tercantum di `STAFF_ROLES`; endpoint ini juga tidak memeriksa helper `isSuperAdminUser`. Dengan demikian, role `SUPER_ADMIN` tidak otomatis mendapat akses dari guard ini. Akun yang memiliki role `ADMIN` tetap lolos berdasarkan role `ADMIN`, bukan karena pemeriksaan Super Admin.

**Perbandingan dan dampak:** kewenangan lebih luas daripada Admin saja karena role staf lain dan Organizer pemilik event dapat membuka kunci. Ini juga dapat menyebabkan perubahan final oleh aktor yang tidak dimaksud pemilik kebijakan.

**Rekomendasi teknis:** batasi endpoint buka-kunci ke role `ADMIN` secara eksplisit sesuai keputusan. Jangan menambah `SUPER_ADMIN` ke allowlist tanpa keputusan terpisah. Tegaskan pula apakah penguncian awal dan pembukaan kunci harus memiliki allowlist berbeda.

### L-3 — Submit tidak mengunci otomatis; Juri dapat mengirim ulang setelah tier dibuka

**Status: CONFLICT**

Juri tidak dapat submit saat `scoresLocked === true`, tetapi ketika tier terbuka, Next handler menyimpan score menggunakan upsert ke `CompetitionScore`; konflik pada pasangan registrasi/kriteria/Juri memperbarui nilai yang ada ([`app/api/juri/score/route.ts:223-230`](../../app/api/juri/score/route.ts#L223), [`app/api/juri/score/route.ts:310-348`](../../app/api/juri/score/route.ts#L310)). Jalur Express voice-note juga menolak hanya berdasarkan flag tier, lalu menyimpan nilai tanpa mengatur flag tersebut ([`backend/server.cjs:1530-1549`](../../backend/server.cjs#L1530)).

`ScoreEntry` menampilkan tombol submit selama tier tidak terkunci; sesudah submit tidak terlihat transisi yang mengubah status kunci tier. Status yang tersedia pada form adalah flag tingkat dari konfigurasi ([`app/juri/scoring/[eventId]/[participantId]/ScoreEntry.jsx:520-559`](../../app/juri/scoring/[eventId]/[participantId]/ScoreEntry.jsx#L520)).

**Perbandingan dan dampak:** setelah Admin (atau aktor lain yang saat ini lolos L-2) membuka tier, Juri dapat mengubah dan mengirim ulang nilai tanpa batas khusus; submit ulang tidak mengunci kembali. Lock manual menutup semua Juri pada tier tersebut, bukan hanya Juri yang sudah submit. Ini tidak memenuhi siklus “submit mengunci → Admin membuka → Juri memperbaiki dan submit ulang mengunci”.

**Rekomendasi teknis:** sebelum implementasi, tetapkan lifecycle submission per Juri (termasuk status, reopening, dan re-submit) dan enforce di backend untuk seluruh jalur submit. Jangan mengandalkan tombol/readonly UI atau tier-wide flag sebagai status final individual.

### L-4 — Riwayat audit pembukaan kunci tidak ditemukan

**Status: MISSING**

Endpoint lock menerima hanya boolean `locked`, mengubah JSON konfigurasi event, memancarkan update, dan merespons. Tidak ada input alasan, pencatatan `actorId`/`actorRole`/nilai lama-baru ke `ScoringAuditLog`, atau entri riwayat khusus di handler tersebut ([`backend/server.cjs:4306-4330`](../../backend/server.cjs#L4306)). Skema `ScoringAuditLog` memiliki kolom actor dan old/new value untuk perubahan scoring ([`prisma/schema.prisma:394-409`](../../prisma/schema.prisma#L394)), tetapi handler lock tidak menulis ke model itu.

**Dampak:** perubahan kunci tidak dapat ditelusuri sebagai tindakan audit dengan alasan, pelaku, waktu, dan status sebelum/sesudah. `updatedAt` pada event bukan pengganti catatan aksi yang menunjukkan siapa membuka kunci dan mengapa.

**Rekomendasi teknis:** catat setiap lock/unlock sebagai audit event atomik bersama perubahan status, dengan alasan wajib untuk pembukaan kunci, actor, waktu, tier, serta nilai lama/baru; pertahankan rekaman ketika status berubah kembali.

### L-5 — Juri tidak dapat membuka kunci sendiri

**Status: COMPLIANT**

UI Juri hanya memiliki alur simpan/kirim penilaian dan tidak menyediakan kontrol pembukaan kunci. Lebih penting, endpoint pembukaan kunci memerlukan autentikasi lalu `requireStaffOrOwnedEvent`; role `DEWAN_JURI` tidak termasuk role staf atau Organizer pemilik event. Cabang `EVENT_STAFF` juga menolak path lock. Jalur submit Juri sendiri hanya POST dan memeriksa flag, tidak mengubahnya ([`backend/server.cjs:339-360`](../../backend/server.cjs#L339), [`backend/server.cjs:4306`](../../backend/server.cjs#L4306), [`app/api/juri/score/route.ts:191-232`](../../app/api/juri/score/route.ts#L191)).

## Kesimpulan dan langkah sebelum implementasi

1. Pastikan setiap varian `Nilai Akhir` selalu mengurangi total penalti tepat sekali, serta hasil rumus non-final tidak ikut mengurangi penalti kecuali keputusan bisnis menyetujuinya.
2. Tegaskan allowlist pembukaan kunci menjadi Admin saja; jangan memperluasnya ke Super Admin tanpa keputusan eksplisit.
3. Rancang lifecycle submission final per Juri di backend, termasuk pembukaan oleh Admin dan penguncian otomatis setelah kirim ulang.
4. Tambahkan audit khusus perubahan kunci dengan alasan, aktor, waktu, tier, dan nilai lama/baru.
5. Tentukan kebutuhan konsistensi cache publik setelah penalti berubah.

Audit ini hanya membaca source dan schema; tidak menjalankan build, test, seed, migration, query database, atau verifikasi runtime. Tidak ada perubahan pada source code, schema, migration, konfigurasi, database, maupun data pengguna.
