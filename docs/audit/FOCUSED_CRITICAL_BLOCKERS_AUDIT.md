# Audit Terfokus: Blocker Kritis Rekap Baris

Tanggal pemeriksaan: 15 Desember 2026  
Metode: inspeksi read-only atas working tree, kode, skema, migration SQL, dan konfigurasi yang tersedia di repositori lokal. Tidak ada koneksi database/provider atau pengujian runtime.

## 1. Kondisi repositori lokal

- Branch aktif: `audit/master-repository`.
- HEAD: `78801e3f8760a05be8b73da7f6cd8de622d6f84b`.
- `origin/main`, `main`, `origin/HEAD`, dan HEAD branch pekerjaan menunjuk commit yang sama.
- Tidak ada upstream tracking yang ditampilkan untuk `audit/master-repository`.
- Perbandingan `origin/main...HEAD`: `0 0` (tidak ahead/behind); merge-base adalah HEAD.
- Pada saat snapshot sebelum laporan ini dibuat: 33 tracked file berubah (M), 64 tracked file terhapus (D), tidak ada perubahan staged, 39 file untracked menurut `git ls-files --others --exclude-standard` (21 entri `??` karena Git meringkas direktori).
- `git diff --check` lulus; ada peringatan konversi line ending LF/CRLF, bukan whitespace errors.

Migrasi yang terlihat pada tracked changes mencakup halaman/API Next, [backend/server.cjs](../../backend/server.cjs), [deploy/nginx/rekapbaris.conf](../../deploy/nginx/rekapbaris.conf), [next.config.mjs](../../next.config.mjs), [prisma/schema.prisma](../../prisma/schema.prisma), komponen Vite di `src/`, [README.md](../../README.md), dan workflow deploy. File-file terkait submission Juri yang untracked meliputi [backend/judge-score-submissions.cjs](../../backend/judge-score-submissions.cjs), [tests/judge-score-submissions.test.cjs](../../tests/judge-score-submissions.test.cjs), dan migration yang dibahas di bawah. Direktori `docs/audit/` serta `docs/design/` juga berisi dokumen untracked.

64 penghapusan tracked yang tampak sekarang seluruhnya adalah aset referensi UI di `struktur menu/` (gambar, audio, font); perubahan ini tidak dapat diatribusikan ke pekerjaan migrasi dari bukti Git yang tersedia. Tiga file untracked non-sumber yang patut dicatat:

| Path | Ukuran |
|---|---:|
| `RekapBaris-01-Frontend.zip.zip` | 1,541,418 byte |
| `RekapBaris-02-Backend.zip.zip` | 161,448 byte |
| `next.config.zip` | 393,922,560 byte |

Arsip tidak dibuka. Keberadaan/ukuran file dicatat saja.

## 2. Perbedaan lokal dengan GitHub

Isi commit HEAD sama dengan `origin/main`; perubahan lokal berada pada working tree, bukan commit yang lebih baru/lebih lama. Snapshot Stage 3 sebelumnya mencatat 33 tracked file berubah dan 18 entri untracked pada `git status`. Snapshot lokal saat ini masih menunjukkan 33 file modified, tetapi juga menunjukkan 64 file deleted serta 39 file untracked individual (atau 21 entri untracked yang diringkas Git). Perhitungan untracked di dua snapshot tidak sepenuhnya sebanding karena satu menghitung entri ringkas, yang lain file individual.

Penghapusan aset dan tiga arsip ZIP tidak tercatat dalam ringkasan Stage 3 sebelumnya. Waktu, pelaku, dan maksud perubahan tersebut tidak dapat dipastikan. Tidak ada file lokal yang dipulihkan, dibuang, atau ditimpa dalam audit ini.

## 3. Temuan retensi data Juri

### Migration dan backfill

[migration.sql](../../prisma/migrations/20261214100000_individual_judge_score_submissions/migration.sql):

- Membuat tabel `JudgeScoreSubmission` dan `UnattributedCompetitionScoreReview` tanpa menghapus atau mengubah baris `CompetitionScore`.
- Baris skor dengan `judgeId IS NULL` disalin sebagai snapshot untuk review (baris 30–54).
- Skor dengan `judgeId IS NOT NULL` dikelompokkan menjadi satu submission terkunci per event, registration, Juri, dan tier. `submittedAt`/`updatedAt` berasal dari waktu terbaru, `createdAt` dari waktu paling awal (baris 56–84).
- Backfill memakai inner join ke criterion dan registration yang cocok dengan `eventId`. Baris sumber tidak berubah; kelompok tanpa pasangan join yang cocok tidak akan mendapat submission baru.
- Tidak diketahui apakah migration pernah diterapkan pada database. Status database tidak diperiksa.

### Risiko cascade dan cakupan riwayat

- [schema.prisma](../../prisma/schema.prisma#L365) menetapkan `JudgeScoreSubmission.event` dan `.registration` dengan `onDelete: Cascade` (baris 365–381); migration menambahkan FK cascade pada SQL baris 101–107. Penghapusan permanen event atau registration sesudah migration diterapkan dapat menghapus metadata submission terkait.
- Perilaku ini berada dalam konteks cascade lama: `EventRegistration.event` juga cascade ke event ([schema.prisma](../../prisma/schema.prisma#L226), #L229), dan `CompetitionScore` cascade ke event/registration (#L395–400). Jadi score records lama juga sudah terhapus apabila parent dihapus; migration baru memperluas efeknya ke metadata submission.
- `ScoringAuditLog` tidak memiliki FK ke event/registration (#L434–448), sehingga baris audit tersebut tidak ikut terhapus melalui relasi itu. `UnattributedCompetitionScoreReview` juga tidak memiliki FK; snapshot dapat tetap ada setelah sumber/parent dihapus tetapi menjadi referensi lepas.
- Model submission memiliki unique key per event/registration/judge/tier, bukan tabel versi immutable. `submitJudgeScore` membuat submission pertama atau membuka kembali row yang sama saat resubmission; ia memperbarui `submittedAt` dan menambahkan audit action ([helper](../../backend/judge-score-submissions.cjs#L45), #L88, #L105–139). Perubahan nilai dicatat per field pada `ScoringAuditLog` di backend/server.cjs sekitar baris 2300. Row submission sendiri merepresentasikan status/latest submission, bukan salinan penuh semua revisi.
- Tidak ditemukan operasi penghapusan submission pada helper tersebut. Endpoint POST/GET scoring ada di [server.cjs](../../backend/server.cjs#L2098) dan #L2427; unlock dibatasi melalui `requireAdmin` serta helper yang hanya mengizinkan role persis `ADMIN` ([judge-score-submissions.cjs](../../backend/judge-score-submissions.cjs#L17), #L105).

**Minimum untuk menjaga metadata submission:** sebelum migration diterapkan, pilih kebijakan retensi. Jika parent yang memiliki submission tidak boleh dihapus, ubah kedua FK submission menjadi `RESTRICT` pada schema dan migration yang belum diterapkan. Jika migration sudah diterapkan, jangan edit migration yang sudah diterapkan; gunakan migration tambahan setelah memeriksa database. Ini akan membuat penghapusan parent ditolak, bukan menyelesaikan kebutuhan arsip/penghapusan parent. Bila penghapusan event/registration harus tetap dimungkinkan sementara riwayat lengkap dipertahankan, diperlukan keputusan arsip/soft-delete atau pemindahan riwayat ke penyimpanan independen; tidak ada dasar untuk memilih kebijakan itu tanpa persetujuan. Perubahan ini juga tidak mengubah cascade lama pada skor dan data lain.

## 4. Temuan autentikasi dan otorisasi

### Dua jalur autentikasi

- NextAuth dikonfigurasi di [auth.ts](../../auth.ts#L68) dengan `PrismaAdapter(prisma)` (#L69), JWT strategy, cookie `rb_session` (#L74–80), serta `Credentials`/Google providers. `authorize`, callbacks `signIn` dan `jwt` melakukan lookup/validasi `User` langsung melalui Prisma (#L96–176). Halaman login memakai `signIn('credentials')` dan `signIn('google')` dari NextAuth ([login/page.jsx](../../app/login/page.jsx#L38), #L90); logout peserta memakai `signOut` NextAuth ([peserta/profile/page.jsx](../../app/peserta/profile/page.jsx#L112)). Route NextAuth ada di [app/api/auth/[...nextauth]/route.ts](../../app/api/auth/%5B...nextauth%5D/route.ts).
- Express juga memiliki autentikasi sendiri: membuat cookie JWT `rb_session` pada [server.cjs](../../backend/server.cjs#L312), memvalidasi user aktif dan `authVersion` di `requireAuth` (#L323–338), serta mengekspos login, Google OAuth, logout, dan `/api/auth/me` (#L691, #L802, #L841, #L920, #L925).
- Keduanya menggunakan nama cookie `rb_session`, secret `JWT_SECRET`, issuer `rekapbaris.com`, dan format token JWT HS256 yang kompatibel secara kode melalui [shared-session-token.js](../../utils/shared-session-token.js). Ini memberi jalur transisi potensial tanpa mengganti cookie akun, tetapi kompatibilitas sesi nyata dan masa berlaku cookie belum diuji runtime.
- Pemeriksaan status tidak identik. NextAuth `isAccountActive` mengizinkan beberapa role tanpa approval tambahan, tetapi role lain harus `isVerified`, `isApproved`, dan `approvalStatus === APPROVED` ([auth.ts](../../auth.ts#L16-L33)). Express login memeriksa penolakan, khususnya verifikasi Juri, dan `status === ACTIVE` (#L691–730); `requireAuth` memeriksa status aktif dan versi token. Ini adalah perbedaan kebijakan yang perlu direkonsiliasi, bukan dasar untuk menebak akses akun tertentu.
- Kontrak kredensial juga berbeda: Express menerima identifier username/email/telepon dan opsional role (#L691–730), sedangkan NextAuth Credentials mencari email atau telepon saja ([auth.ts](../../auth.ts#L96-L116)). Google OAuth memiliki implementasi pada kedua stack; Nginx mengarahkan path persis `/api/auth/google` dan `/api/auth/google/callback` ke Express, sedangkan prefix `/api/auth/` lainnya ke Next ([rekapbaris.conf](../../deploy/nginx/rekapbaris.conf#L356), #L348). Login NextAuth memakai endpoint NextAuth-nya sendiri.

### Pembagian otorisasi dan business logic

- Halaman Next menggunakan `auth()` dan redirect berdasarkan role di [dashboard/page.jsx](../../app/dashboard/page.jsx#L8-L13), [juri/layout.jsx](../../app/juri/layout.jsx#L6-L10), dan [peserta/layout.jsx](../../app/peserta/layout.jsx#L6-L10). Tidak ditemukan file middleware Next (`middleware.ts/js`).
- Express tetap memeriksa sesi dan role/permission pada endpoint (`requireAuth`, `requireStaff`, ownership event, assignment) di [server.cjs](../../backend/server.cjs#L323-L380); scoring Juri juga memeriksa akun Juri disetujui di sekitar #L1889 dan assignment/kategori sebelum menyimpan nilai. BFF skor Next meneruskan cookie ke Express ([score/route.ts](../../app/api/juri/score/route.ts#L19-L100)).
- Penelusuran `prisma.` pada `app/api/**` menemukan akses langsung Prisma pada [webhook Next](../../app/api/payments/webhook/route.ts#L83-L257); route itu menjalankan settlement dan mutasi database, bukan proxy tipis. Di luar API tersebut, autentikasi NextAuth juga mengakses Prisma pada [auth.ts](../../auth.ts#L96-L176).

**Minimum agar Express menjadi sumber tunggal:** pertahankan identitas, password, role, assignment, `JWT_SECRET`, claim `authVersion`, dan cookie `rb_session`; ubah UI login/logout dan server-side identity checks agar memakai endpoint Express (`/api/auth/login`, Google OAuth Express, `/api/auth/logout`, `/api/auth/me`), lalu ganti pemeriksaan `auth()` di halaman/layout dengan data identitas dari Express. Hapus/retire NextAuth credentials/Google/PrismaAdapter setelah semua pemanggil dialihkan. Pastikan API/BFF tetap meneruskan cookie dan biarkan Express menegakkan role/ownership/permission setiap request. Webhook Next harus tetap tidak aktif atau dipindah ke backend berdasarkan keputusan kontrak pembayaran. Perlu uji kompatibilitas sesi aktif sebelum cutover; jangan invalidate atau rewrite token pengguna secara massal.

## 5. Temuan webhook Midtrans

### Endpoint production yang didukung oleh bukti repositori

- README menyebut callback production `https://rekapbaris.com/api/payments/midtrans/notification` ([README.md](../../README.md#L1647)). Route langsung Express terdaftar pada [server.cjs](../../backend/server.cjs#L4722), sebelum handler 404 generik `/api` (#L7713). Nginx meneruskan `/api/` ke Express ([rekapbaris.conf](../../deploy/nginx/rekapbaris.conf#L401)).
- Handler Express memvalidasi bentuk payload, signature Midtrans, nominal, klasifikasi status dan mengubah `Payment` dalam transaction dengan conditional update `status: PENDING` ([server.cjs](../../backend/server.cjs#L4722-L4760)). Helper signature memakai SHA-512 dan `timingSafeEqual` ([midtrans-notification.cjs](../../backend/midtrans-notification.cjs#L3-L11)); settlement yang diterima adalah `settlement` atau `capture` + `accept`, dan update bersyarat menghindari pemrosesan settlement dua kali. `Payment.orderId` unik dan statusnya berada pada model [Payment](../../prisma/schema.prisma#L503-L531).

### Endpoint lain tidak terbukti aktif

- [Webhook Next](../../app/api/payments/webhook/route.ts#L265) memvalidasi signature/nominal dan memproses `Transaction` serta `Order` (misalnya #L83, #L101), bukan model `Payment`. Nginx tidak memiliki exception untuk `/api/payments/webhook`; path itu masuk prefix `/api/` ke Express, yang akan memberi 404 jika tidak ada route Express. Jalur callback ini tidak sama dengan endpoint yang didokumentasikan.
- [controllers/midtrans-notification.js](../../controllers/midtrans-notification.js#L36-L90) dan [routes/payment.js](../../routes/payment.js) menyediakan implementasi lain berbasis `Transaction`, tetapi pencarian pada entrypoint menunjukkan `backend/server.cjs` tidak mengimpor atau memasang router tersebut. Implementasi itu tidak terbukti berjalan di server aktif dari repositori ini.
- Model `Payment` memakai `orderId` unik dan statusnya sendiri; `Transaction` mempunyai ID dan `paymentStatus` berbeda ([schema.prisma](../../prisma/schema.prisma#L698-L718)). Tidak aman menyatukan endpoint atau menganggap row Payment, Transaction, dan Order saling identik.
- URL callback yang benar-benar terdaftar pada dashboard/provider Midtrans tidak tersedia di repositori lokal yang dapat diperiksa. Karena itu URL aktif di environment provider **belum diketahui**; dokumentasi hanya membuktikan URL yang dimaksud oleh repo. Tidak ada request callback sungguhan yang dikirim.

## 6. Risiko dan tingkat prioritas

| Prioritas | Risiko | Dampak |
|---|---|---|
| Tinggi | Cascade FK submission Juri ke Event/Registration | Penghapusan parent setelah migration dapat menghilangkan metadata submission; status migration dan kebijakan retensi belum diketahui. |
| Tinggi | Dua implementasi autentikasi/otorisasi (NextAuth–Prisma dan Express) | Perilaku login/status/role dapat berbeda; Next masih menjadi sumber autentikasi dan melakukan query Prisma. |
| Tinggi | Dua webhook dengan model berbeda dan provider URL aktual tidak diketahui | Callback lama ke `/api/payments/webhook` tidak diarahkan ke handler Next oleh Nginx; jalur callback Payment yang terdokumentasi adalah Express. Salah konfigurasi dapat menyebabkan callback gagal atau memproses model yang tidak dimaksud. |
| Sedang | 64 aset tracked terhapus dan arsip ZIP untracked, termasuk 393,922,560-byte `next.config.zip` | Maksud, isi, asal, dan kaitannya tidak diketahui; jangan bersihkan atau pulihkan tanpa konfirmasi pemilik perubahan. |
| Sedang | Workflow dan dokumentasi migrasi tidak menjawab status database lokal/production | Keberadaan SQL migration bukan bukti telah diterapkan; deploy/database perlu pemeriksaan terpisah sebelum cutover. |

## 7. Rekomendasi perbaikan minimum

1. **Juri:** tetapkan aturan retensi parent record. Jika hard-delete parent tidak boleh menghapus metadata submission, ubah FK baru ke `RESTRICT` pada migration yang belum diterapkan; bila sudah diterapkan, gunakan migration tambahan. Tinjau terpisah cascade score lama bila tujuan adalah mempertahankan seluruh riwayat skor.
2. **Auth:** pilih Express sebagai satu-satunya issuer/validator sesi. Alihkan UI login, Google OAuth, logout, server-rendered guards, dan pembacaan user ke endpoint Express sambil menjaga `rb_session`, format JWT dan `authVersion`. Setelah seluruh callsite diverifikasi, nonaktifkan NextAuth credentials/adapter dan callback Prisma. Jangan mengubah role atau memigrasikan password.
3. **Webhook:** konfirmasi URL notification aktif di dashboard Midtrans. Dokumentasikan dan gunakan satu callback yang cocok dengan model transaksi pemiliknya. Jangan mengarahkan `/api/payments/webhook` ke Payment handler atau sebaliknya sebelum order IDs, model transaksi, dan callback lama direkonsiliasi.
4. **Working tree:** minta pemilik menjelaskan 64 penghapusan aset dan tiga arsip sebelum melakukan cleanup/restore. Simpan snapshot Git lokal dan jangan memakai operasi destruktif.
5. Setelah keputusan disetujui, tambah tes kontrak auth/session, retensi delete, signature/status/idempotensi webhook, dan verifikasi Nginx. Tidak ada tes ini dijalankan dalam audit ini.

## 8. File yang akan terdampak jika perbaikan disetujui

- Retensi Juri: `prisma/schema.prisma`, migration submission yang belum diterapkan atau migration tambahan baru; kemungkinan endpoint delete/soft-delete hanya jika disepakati.
- Auth tunggal Express: `auth.ts`, `app/api/auth/[...nextauth]/route.ts`, `app/login/page.jsx`, `app/peserta/profile/page.jsx`, seluruh layout/page yang memakai `auth()`, `utils/shared-session-token.js` hanya bila kontrak token perlu diselaraskan, serta `backend/server.cjs`/Nginx jika endpoint proxy atau callback diubah. Tidak ada perubahan pada file tersebut dalam audit.
- Webhook tunggal: `backend/server.cjs`, `app/api/payments/webhook/route.ts`, Nginx, README, dan router/controller legacy hanya jika keputusan secara eksplisit memerlukannya.
- Penghapusan aset/arsip: jangan menyentuh sebelum asal dan maksudnya dikonfirmasi.

## 9. Hal yang membutuhkan persetujuan pengguna

1. Apakah penghapusan permanen event/pendaftaran harus ditolak bila ada submission, atau apakah organisasi memerlukan arsip/retensi tanpa menghalangi penghapusan parent?
2. Apakah Express ditetapkan sebagai satu-satunya auth/session provider, termasuk untuk Google OAuth, dengan NextAuth dipensiunkan setelah validasi sesi?
3. URL notification Midtrans mana yang terdaftar aktif dan apakah ada transaksi lama yang masih memakai `/api/payments/webhook`?
4. Apakah 64 file aset yang terhapus dan tiga arsip ZIP memang perubahan lokal yang disengaja? Pemeriksaan ini tidak menentukan pelaku atau maksudnya.

## 10. Kesimpulan: aman diperbaiki atau masih membutuhkan keputusan

**Perbaikan kode belum aman dimulai tanpa keputusan retensi, autentikasi tunggal, dan URL provider.** Risiko teridentifikasi dengan bukti statis; migration belum dijalankan, database/provider/runtime tidak diperiksa. Perubahan lokal selain laporan harus dipertahankan. Laporan ini adalah satu-satunya file yang dibuat audit; tidak ada kode, migration, konfigurasi, aset, atau data yang diubah.
