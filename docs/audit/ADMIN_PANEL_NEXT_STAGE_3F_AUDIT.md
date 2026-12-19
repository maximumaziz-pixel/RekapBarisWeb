# Stage 3E-R + Stage 3F — Rekonsiliasi Baseline dan Audit Kandidat Migrasi Panel Admin

## 1. Ringkasan

Audit baca-saja ini memeriksa source working tree dan lima laporan yang diminta. Source saat ini masih sesuai dengan keputusan akses Stage 3C: endpoint daftar transaksi global mensyaratkan role `ADMIN`, PO staff tetap dapat dibaca/diproses tanpa memberikan relasi payment ke TEAM/TIM_REKAP, dan endpoint agregat tetap memakai akses staff.

Perbedaan angka test Stage 3C dan Stage 3E berasal dari cakupan suite yang dilaporkan: file finansial sendiri berisi 8 test; jika digabung dengan dua test `roles.test.js`, hasilnya tepat 10. Run gabungan saat audit mengonfirmasi 10 lulus dan tidak ada yang dilewati. Angka ini tidak menunjukkan dua test finansial hilang.

Stage 3E masih **PARTIALLY COMPLETED**, sesuai laporan Stage 3E: shell/overview utama memakai komponen Next dan panel lain tetap fallback ke `DashboardPage`; dua metrik jumlah event aktif belum tampil pada overview native, dan runtime/browser parity belum diverifikasi.

Untuk Stage 3F, rekomendasi kandidat berikutnya adalah **Ringkasan Per Event**. Panel ini read-only, memiliki satu endpoint Express khusus, dan tidak memuat aksi tulis. Migrasi belum dilakukan; total pendapatan, tampilan ranking, status/loading/error, serta proteksi agregat harus mempertahankan perilaku yang ada.

## 2. Bahan yang diperiksa

- `docs/audit/ADMIN_SUPER_ADMIN_NEXT_PARITY_AUDIT.md`
- `docs/audit/ADMIN_DASHBOARD_NEXT_STAGE_3E_REPORT.md`
- `docs/audit/ADMIN_SUPER_ADMIN_NEXT_MIGRATION_AUDIT.md`
- `docs/audit/FINANCIAL_ACCESS_AUDIT.md`
- `docs/audit/AUTH_EXPRESS_MIGRATION_VERIFICATION.md`
- Source dashboard Next, Vite, handler Express, middleware/role, komponen Ringkasan Per Event, serta test finansial dan role yang dirujuk di bawah.

Laporan Stage 3A/3B mengandung snapshot temuan akses finansial sebelum Stage 3C. Untuk status akses saat ini, source aktual dan hasil test terisolasi yang dijalankan pada audit ini menjadi bukti utama.

## 3. Stage 3E-R — verifikasi implementasi aktual

### Routing, overview, dan fallback

- `app/dashboard/page.jsx:1-11` memanggil `getExpressUser()`, mengarahkan sesi tanpa user ke `/login`, dan memilih `AdminDashboardClient` untuk `ADMIN`, `TEAM`, serta `TIM_REKAP`.
- `app/dashboard/AdminDashboardClient.jsx:362-369` memilih `AdminDashboardShell` hanya ketika `section === 'overview'`.
- `DashboardPage` dari `src/App.jsx` hanya dirender pada cabang section non-overview (`AdminDashboardClient.jsx:370-398`). Semua props/callback fitur tetap diberikan: data dan state form, create/update event/product, variant, status/hapus user, status event, request umum, status PO, refresh order/dashboard/catalog, logout, dan profil (`AdminDashboardClient.jsx:371-398`).
- Client request memakai `credentials: 'include'` dan memuat sesi dari `/auth/me`; summary tetap berasal dari `/admin/summary` (`AdminDashboardClient.jsx:35,45-61,115-153`). Handler Express summary saat ini `requireAuth + requireStaff` dan mengembalikan aggregate (`backend/server.cjs:4924-4948`).
- Source menunjukkan overview utama dirender oleh komponen shell Next. Ada komponen presentasi yang tetap diimpor dari `src/` (`DashboardWelcomeBanner`); panel legacy tidak dihapus.

### Akses finansial dan PO

- `GET /api/admin/payments` memakai `requireAuth, requireAdmin`, query/order/batas tetap sama (`backend/server.cjs:7591-7598`). `requireAdmin` hanya menerima `req.user.role === "ADMIN"` (`backend/server.cjs:396-399`).
- `GET /api/admin/merch/orders` tetap `requireAuth, requireStaff`; query masih menyertakan properti `payment`, lalu hasil role non-ADMIN dilewatkan ke `merchOrdersForRole` (`backend/server.cjs:7662-7674`). Helper menghapus seluruh key `payment` dan mempertahankan field PO lainnya (`backend/merch-order-response.cjs:1-6`).
- PATCH PO tetap `requireAuth, requireStaff`, memvalidasi status APPROVED/REJECTED, dan hanya memperbarui order PENDING (`backend/server.cjs:7676-7696`). Pemeriksaan `git diff` menunjukkan tidak ada perubahan pada handler PATCH dibanding baseline Git.
- Summary global dan `/api/admin/events/:id/summary` tetap `requireStaff` (`backend/server.cjs:4924`, `7285`). Pemeriksaan diff tidak menunjukkan perubahan pada handler agregat tersebut.

## 4. Rekonsiliasi test finansial

### Jumlah yang terdeteksi

| Perintah | Hasil |
|---|---:|
| `node --test --test-reporter=spec tests/admin-financial-access.test.cjs` | **8 lulus, 0 gagal, 0 skipped** |
| `node --test --test-reporter=spec tests/admin-financial-access.test.cjs tests/roles.test.js` | **10 lulus, 0 gagal, 0 skipped** |
| `node --test --test-reporter=spec tests/roles.test.js tests/super-admin.test.js` | **4 lulus, 0 gagal, 0 skipped** |

Test finansial saat ini mempunyai enam test individual dan dua test role yang dibuat dalam loop untuk `TEAM` dan `TIM_REKAP`, berjumlah delapan (`tests/admin-financial-access.test.cjs:117-220`). `roles.test.js` mempunyai dua test (`tests/roles.test.js:4-15`).

**Penjelasan 10/10 vs 8/8:** laporan Stage 3E menghitung file finansial saja (8). Catatan Stage 3C menyebut suite akses/role gabungan (10). Selector gabungan finansial + `roles.test.js` saat ini menghasilkan tepat 10/10, sehingga selisih tersebut konsisten dengan cakupan command yang berbeda, bukan bukti dua test dihapus. Tidak ada test yang di-skip pada run saat ini. Tidak ditemukan laporan implementasi Stage 3C terpisah di `docs/audit/` yang menyimpan selector historis; karena itu detail command lama direkonsiliasi dari angka suite dan source aktual, bukan diklaim berasal dari log lama yang tidak tersedia.

### Bentuk test dan fixture

`tests/admin-financial-access.test.cjs` membuat Express app fixture lokal pada port ephemeral, mengekstrak definisi route GET dan middleware dari source `backend/server.cjs`, lalu memasangnya dengan Prisma fixture berbasis `Map` dan object in-memory (`:12-96,151-188`). Test tidak memanggil server produksi/development, tidak menginisialisasi Prisma Client aplikasi, dan tidak membaca/menulis database. Ini menguji handler/middleware source melalui fixture HTTP, tetapi bukan boot penuh server Express dengan konfigurasi/middleware produksi.

### Matriks cakupan aktual dan gap

| Skenario | Bukti test | Hasil / batas |
|---|---|---|
| Tanpa cookie → 401 | Middleware langsung dan request HTTP untuk kedua GET (`:124-138,161-163`) | Teruji. |
| Non-staff → 403 | Request PARTICIPANT pada kedua GET (`:165-167`) | Teruji untuk satu role non-staff. |
| TEAM/TIM_REKAP payment → 403 | Request HTTP masing-masing (`:169-172`) | Teruji. |
| ADMIN biasa payment → 200 dengan detail | Fixture identity username `admin`, response amount (`:181-184`) | Teruji. |
| Identitas Super Admin dengan role ADMIN | Fixture memakai `username: "monkey_d_luffy"` dan tetap membuat session role ADMIN; payment diizinkan (`:181-185`) | Teruji untuk identitas username yang dikonfigurasi. Test email-only tidak dijalankan pada endpoint; predicate email diuji terpisah oleh `super-admin.test.js`. Akses endpoint memang berdasarkan role, bukan predicate khusus. |
| Admin mendapat payment PO | Response HTTP Admin memuat `orders[0].payment.status`; unit serializer juga mengecek amount/status/reference (`:185-187,190-195`) | Teruji, tetapi field HTTP yang dicek langsung terbatas pada status. |
| TEAM/TIM_REKAP mendapat PO dan buyer | Response HTTP memeriksa order operasional/user; unit serializer membandingkan user/product/variant/order field (`:169-178,198-211`) | Teruji dengan data fixture. |
| Payment relation dan identifier tidak bocor | Test serializer memastikan key `payment` hilang dan serialisasi tidak memuat payment id, amount, status, atau `orderId` fixture (`:198-211`); HTTP juga memastikan properti `payment` tidak ada (`:172-176`) | Teruji untuk bentuk model/query dan fixture yang ada. Belum ada fuzz test untuk alias payment rekaan; query aktual tidak menyeleksi alias lain. |
| PATCH PO | Assertion source memastikan route PATCH tetap `requireStaff`; assertion UI memastikan alur status masih menggunakan callback (`:213-220`) | **Tidak ada request HTTP PATCH atau test terhadap updateMany/status 404/409.** Source aktual dan diff menunjukkan handler tidak berubah; hasil runtime aksi PATCH belum dibuktikan oleh suite ini. |
| Summary/event-summary dan payment proof | Assertion source middleware (`:213-218`) | Akses role dipertahankan secara statis, bukan request HTTP pada fixture. |

## 5. Kesimpulan Stage 3C

Source dan test yang dijalankan masih konsisten dengan keputusan akses:

1. Payment ledger global hanya menerima role ADMIN. TEAM/TIM_REKAP menerima 403.
2. Akun ADMIN biasa dan identity Super Admin yang tetap memakai role ADMIN lolos karena middleware hanya menilai role.
3. Staff tetap dapat membaca daftar PO; response TEAM/TIM_REKAP menghilangkan seluruh nested `payment` sambil mempertahankan informasi operasional dan identitas pembeli.
4. Agregat summary/event-summary tetap `requireStaff`.
5. PATCH PO tetap `requireStaff`; handler tidak berubah, tetapi test finansial tidak mengeksekusi PATCH.

**Kesimpulan akses Stage 3C: sesuai berdasarkan source dan cakupan test yang tersedia; cakupan runtime PATCH merupakan gap test, bukan regresi source yang ditemukan.**

## 6. Status penerimaan Stage 3E

Source aktual mendukung bagian inti Stage 3E: session guard server tetap ada, overview menggunakan `AdminDashboardShell`, data summary berasal dari Express, dan semua section selain overview tetap memakai `DashboardPage` dengan callbacks lama. Pembatasan Stage 3C pada bootstrap payments dan akses aggregate tidak berubah.

Namun status tetap **PARTIALLY COMPLETED**, bukan lulus penuh:

- Vite menampilkan dua jumlah event aktif yang dihitung dari payload event di `src/App.jsx:2548-2552,2586-2588`; API summary (`backend/server.cjs:4924-4948`) tidak menyediakan nilai itu sehingga overview native menghilangkannya.
- Runtime/browser parity desktop/mobile dan fallback panel belum diverifikasi E2E.
- Laporan Stage 3E sebelumnya sudah mencatat kedua batas tersebut; source sekarang sejalan dengan laporan tersebut.

Tidak ada perubahan source/test/config/database pada rekonsiliasi ini.

## 7. Stage 3F — kandidat panel migrasi

### Kandidat yang dibandingkan

| Panel | Karakteristik yang terlihat di source | Risiko relatif migrasi |
|---|---|---|
| Ringkasan Per Event | Read-only; satu callback GET; state pemilihan event dan tampilan summary; endpoint khusus `requireStaff`. Tidak ada form atau aksi tulis di komponen (`src/components/EventSummaryDashboard.jsx:20-40`). | **Terendah dari kandidat yang diperiksa**, dengan syarat agregat dan ranking tetap dari Express serta formula tampilan lama tidak berubah. |
| Katalog publik (admin editor) | Create/PATCH/DELETE, transform form ke payload, generator slug, refresh, confirm sebelum delete (`src/components/CatalogManagementSection.jsx:15-86`); endpoint Express mempunyai validasi dan CRUD (`backend/server.cjs:7605-7659`). | Lebih tinggi: mutasi data dan alur publik; migrasi harus mencocokkan payload/error/refresh tanpa membuat operasi data. |
| Manajemen event | Create/update/status dan upload poster/asset, state form bertingkat serta beberapa callback di `AdminDashboardClient.jsx`; sumber UI di `src/components/EventManagementSection.jsx`. | Tinggi: form kompleks, file upload, perubahan status, dan payload existing. |
| Review pendaftaran/scoring | Identitas peserta, bukti pembayaran/permission event, status registration, rumus/konfigurasi penilaian, ranking, dan callback mutasi tersebar pada beberapa komponen. | Sangat tinggi: permission/resource boundary dan perilaku bisnis harus diverifikasi lebih luas. |
| Merchandise/PO dan rekap transaksi | Payment detail dibatasi Stage 3C; PO memiliki aksi PATCH staff; transaksi global Admin-only. | Tinggi: risiko finansial/PII dan kewajiban menjaga pemisahan akses. |

### Rekomendasi: Ringkasan Per Event

Panel ini merupakan batas migrasi yang paling masuk akal berikutnya karena:

- Route source panel terisolasi sebagai `EventSummaryDashboard`, dipanggil pada section `event-summary` dari `DashboardPage` (`src/App.jsx:2627`).
- Daftar event telah tersedia sebagai prop; detail dimuat ketika satu event dipilih melalui satu callback (`EventSummaryDashboard.jsx:20-40`; `src/App.jsx:2513`).
- Endpoint tunggal `GET /api/admin/events/:id/summary` menghasilkan event, participant rows, ranking, dan sales aggregation serta tetap `requireAuth + requireStaff` (`backend/server.cjs:7285-7358`). Payment dihitung berkelompok di backend; frontend tidak menerima ledger transaksi individual.
- Komponen tidak membuat/mengubah/menghapus data. Ada empty state daftar/event, loading, error, dan navigasi kembali (`EventSummaryDashboard.jsx:42-57`).
- Tidak memerlukan perubahan database, route API, atau kebijakan role untuk migrasi UI.

### Batas dan syarat verifikasi sebelum implementasi

- API menghasilkan sales `ticket`/`vote` aggregate dan ranking; perubahan UI tidak boleh mengubah akses staff, menampilkan ledger payment, atau menghitung ulang peringkat (`backend/server.cjs:7285-7358`).
- UI Vite menghitung jumlah peserta APPROVED/PENDING dan menjumlahkan revenue ticket + vote untuk kartu “Total pendapatan” (`EventSummaryDashboard.jsx:68-71`). Ini perilaku existing yang perlu dipertahankan atau diputuskan eksplisit; jangan membuat formula baru. Jika pemindahan kalkulasi dari presentasi ke backend diperlukan untuk memenuhi pemisahan business logic, itu memerlukan persetujuan/tahap tersendiri, bukan perubahan diam-diam selama port UI.
- Label ketersediaan event berasal dari status dan tanggal berjalan (`EventSummaryDashboard.jsx:10-17`); tanggal diformat oleh helper Vite `formatEventCompetitionDates` dan nama tim oleh `formatSchoolTeamName` (`:3-4`). Ketergantungan/presentasi ini perlu dipetakan sebelum port.
- Fetch memakai guard untuk mengabaikan hasil request setelah event berubah/unmount (`:28-40`). Error state saat ini tidak menawarkan tombol retry eksplisit; port tidak boleh mengubah alur gagal tanpa meninjau perilaku yang disetujui.
- Response menampilkan nama tim/peserta, status, nilai/rank dan aggregate revenue. Tetap gunakan endpoint Express ber-otorisasi; jangan menambah endpoint atau memberi kepercayaan pada role UI.
- Pengujian tahap migrasi perlu meliputi role staff yang relevan, pemilihan dan pergantian event, late response, loading/error/empty states, payload ranking/sales, kesetaraan status/tanggal, agregat tanpa record payment, navigasi kembali ke overview, dan keberlangsungan fallback section lain. Gunakan fixture/test tanpa database development/production; verifikasi E2E browser sebelum menyatakan parity.

**Keputusan Stage 3F:** pilih Ringkasan Per Event sebagai kandidat untuk tahap implementasi berikutnya setelah audit ini ditinjau. Ini rekomendasi, bukan persetujuan untuk memulai implementasi pada task ini.

## 8. Batas audit dan kondisi worktree

- Audit ini tidak mengedit source, test, konfigurasi, role, permission, endpoint, schema, atau database. Satu-satunya file baru dari task ini adalah laporan audit ini.
- Tidak ada database connection/write, migration, seed, deployment, commit, reset, stash, clean, atau operasi ZIP.
- Worktree sudah kotor sebelum task ini, dengan banyak file modified/deleted serta asset ZIP dan folder untracked. Pemeriksaan akhir mempertahankan status tersebut; tidak ada perubahan lokal yang dibatalkan atau dianggap sebagai hasil Stage 3E-R/3F.

## 9. Status

**Stage 3E-R: RECONCILED — Stage 3C masih sesuai pada source; 8/8 test finansial dan 10/10 test finansial+role lulus. Gap PATCH runtime dicatat. Stage 3E tetap PARTIALLY COMPLETED.**

**Stage 3F: AUDIT COMPLETE — Ringkasan Per Event direkomendasikan sebagai kandidat paling aman; belum ada implementasi panel.**
