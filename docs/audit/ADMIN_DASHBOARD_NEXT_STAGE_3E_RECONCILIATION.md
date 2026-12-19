# Stage 3E-R — Rekonsiliasi Baseline Dashboard Admin Next.js

## Status

**PASSED — rekonsiliasi baseline dan jumlah test cocok dengan cakupan command.** Implementasi Stage 3E sendiri tetap berstatus **PARTIALLY COMPLETED**: dua metrik overview yang tersedia di Vite belum ada di shell Next, dan parity runtime/browser belum diuji.

Audit ini bersifat baca-saja. Tidak ada source, test, konfigurasi, database, atau laporan tahap terdahulu yang diubah. Dua laporan baru Stage 3E-R/3F dibuat terpisah sesuai permintaan.

## 1. Source dan laporan yang diperiksa

- [Route dashboard Next](../../app/dashboard/page.jsx), [AdminDashboardClient](../../app/dashboard/AdminDashboardClient.jsx), dan [AdminDashboardShell](../../app/dashboard/AdminDashboardShell.jsx).
- [Dashboard Vite](../../src/App.jsx), [handler Express](../../backend/server.cjs), [middleware/role](../../backend/roles.cjs), dan serializer PO [merch-order-response.cjs](../../backend/merch-order-response.cjs).
- [Test akses finansial](../../tests/admin-financial-access.test.cjs), [test role](../../tests/roles.test.js), dan [test Super Admin](../../tests/super-admin.test.js).
- [Audit paritas Stage 3D](./ADMIN_SUPER_ADMIN_NEXT_PARITY_AUDIT.md), [laporan Stage 3E](./ADMIN_DASHBOARD_NEXT_STAGE_3E_REPORT.md), [audit migrasi Stage 3A](./ADMIN_SUPER_ADMIN_NEXT_MIGRATION_AUDIT.md), [audit akses finansial](./FINANCIAL_ACCESS_AUDIT.md), dan [verifikasi auth Express](./AUTH_EXPRESS_MIGRATION_VERIFICATION.md).

Source working tree menjadi bukti utama untuk perilaku terkini; laporan tahap terdahulu dipakai sebagai konteks, bukan pengganti pemeriksaan source.

## 2. Kondisi aktual Stage 3E

### Routing, autentikasi, overview, dan fallback

- `/dashboard` memanggil `getExpressUser()`, mengarahkan pengguna tanpa sesi ke `/login`, dan memilih `AdminDashboardClient` untuk `ADMIN`, `TEAM`, serta `TIM_REKAP` ([page.jsx](../../app/dashboard/page.jsx#L1-L11)). Route `/admin` tetap redirect ke `/dashboard` ([app/admin/page.jsx](../../app/admin/page.jsx#L1-L5)).
- `AdminDashboardClient` memilih `AdminDashboardShell` hanya ketika `section === 'overview'`; section lain tetap merender `DashboardPage` dari `src/App.jsx` ([AdminDashboardClient.jsx](../../app/dashboard/AdminDashboardClient.jsx#L354-L405)). Ini mencegah dua shell tampil bersamaan dan mempertahankan panel legacy.
- Fallback menerima data, state form event/produk, create/update, status/hapus user, status event/PO, request generik, refresh order/dashboard/catalog, logout, dan callback profil dari wrapper Next ([AdminDashboardClient.jsx](../../app/dashboard/AdminDashboardClient.jsx#L371-L405)). Source membuktikan prop/callback tersebut masih diteruskan, tetapi tidak membuktikan parity runtime untuk setiap panel.
- Client memuat user melalui `/auth/me`, memakai `credentials: 'include'`, dan mengambil summary dari endpoint existing `/admin/summary` melalui bootstrap staff ([AdminDashboardClient.jsx](../../app/dashboard/AdminDashboardClient.jsx#L28-L61), [#L95-L153](../../app/dashboard/AdminDashboardClient.jsx#L95-L153)). Backend summary tetap `requireAuth + requireStaff` ([server.cjs](../../backend/server.cjs#L4924-L4950)).
- Overview benar-benar memakai komponen Next; ia tidak lagi merender `DashboardPage`. Namun shell masih memakai komponen presentasi `DashboardWelcomeBanner` dari `src/` ([AdminDashboardShell.jsx](../../app/dashboard/AdminDashboardShell.jsx#L21-L22)). Shell/ringkasan bukan sepenuhnya bebas dari dependency source yang sebelumnya digunakan Vite.
- Dua metrik Vite — event E-Voting aktif dan event E-Ticketing aktif — tetap tidak tersedia di overview native. Laporan Stage 3E mengidentifikasi gap ini; tidak ada penghitungan ulang atau perubahan endpoint yang dilakukan dalam rekonsiliasi ini.

### Akses finansial dan merchandise

- `GET /api/admin/payments` tetap memakai `requireAuth, requireAdmin`; query `createdAt desc`, `take: 100`, relasi yang disertakan, dan bentuk `{ payments }` tidak berubah ([server.cjs](../../backend/server.cjs#L7591-L7598)). `requireAdmin` hanya menerima `req.user.role === "ADMIN"` ([server.cjs](../../backend/server.cjs#L396-L399)), sehingga semua akun ADMIN yang sah tetap dapat membaca, termasuk identitas Super Admin yang juga ber-role ADMIN. TEAM dan TIM_REKAP ditolak.
- `GET /api/admin/merch/orders` tetap memakai `requireAuth, requireStaff`; query PO dan pemilihan relasinya tidak berubah. Hasil dikirim melalui `merchOrdersForRole` ([server.cjs](../../backend/server.cjs#L7662-L7674)). Helper membuang properti `payment` untuk role selain ADMIN, bukan mengganti PO dengan respons kosong ([merch-order-response.cjs](../../backend/merch-order-response.cjs#L1-L15)).
- Response staff non-ADMIN mempertahankan data operasional PO, termasuk identitas pembeli, produk, varian, jumlah, status PO, dan tanggal; tidak menyisakan nested payment relation. UI menampilkan status payment hanya bila field tersebut ada, dan tetap menampilkan tombol proses PO untuk order `PENDING` ([MerchandiseAdminSection.jsx](../../src/components/MerchandiseAdminSection.jsx#L82-L91)).
- `PATCH /api/admin/merch/orders/:id` tetap `requireAuth, requireStaff`, hanya menerima `APPROVED`/`REJECTED`, dan hanya memperbarui PO `PENDING` ([server.cjs](../../backend/server.cjs#L7676-L7700)). Source Stage 3E-R tidak mengubah handler tersebut.
- Summary global dan `/api/admin/events/:id/summary` tetap memakai `requireStaff` ([server.cjs](../../backend/server.cjs#L4924), [#L7285-L7353](../../backend/server.cjs#L7285-L7353)). Event summary mengelompokkan payment berdasarkan tipe/status dan mengembalikan angka agregat, bukan daftar transaksi individual. Scope ini tidak diubah.
- Bukti pembayaran pendaftaran tetap di jalur autentikasi/permission existing; tidak ada perubahan route, webhook, refund, settlement, schema, role, akun, assignment, atau predicate Super Admin.

## 3. Rekonsiliasi test finansial Stage 3C

### Hasil eksekusi saat audit

| Perintah | Test terdeteksi | Pass | Fail | Skip |
|---|---:|---:|---:|---:|
| `node --test tests/admin-financial-access.test.cjs` | 8 | 8 | 0 | 0 |
| `node --test tests/admin-financial-access.test.cjs tests/roles.test.js` | 10 | 10 | 0 | 0 |
| `node --test tests/roles.test.js tests/super-admin.test.js` | 4 | 4 | 0 | 0 |

Angka 10 pada suite gabungan terdiri dari 8 test di file finansial dan 2 test di `roles.test.js`. Run terpisah menghasilkan tepat 8, sehingga selisih **10/10 vs 8/8** sesuai dengan cakupan command yang berbeda; bukan bukti bahwa dua test finansial hilang. File `tests/admin-financial-access.test.cjs` tidak berisi test yang di-skip. File tersebut berstatus untracked pada worktree ini sehingga histori Git tidak dapat memastikan perubahan historis test atau command Stage 3C; laporan Stage 3C yang menyimpan command persisnya juga tidak ditemukan di `docs/audit/`. Kesimpulan historis dibatasi pada kecocokan jumlah dan run aktual, bukan klaim bahwa command lama telah diketahui.

### Cara test dijalankan dan isolasi

Test membangun Express app fixture pada port lokal ephemeral, memasang route GET dan middleware yang diekstrak dari `backend/server.cjs`, serta menggunakan Prisma fixture berbasis `Map` dan object in-memory ([admin-financial-access.test.cjs](../../tests/admin-financial-access.test.cjs#L12-L96), [#L151-L188](../../tests/admin-financial-access.test.cjs#L151-L188)). Ia menguji handler/middleware source melalui HTTP fixture, tetapi bukan boot penuh server Express produksi. Tidak ada koneksi atau write ke database development/production.

### Cakupan yang ada dan gap

| Skenario | Hasil berdasarkan test/source |
|---|---|
| Tanpa sesi untuk kedua GET | Teruji 401 melalui middleware dan HTTP fixture. |
| Non-staff | Peserta ditolak 403 pada kedua GET. |
| TEAM dan TIM_REKAP | Keduanya ditolak pada global payments; keduanya menerima PO 200 tanpa properti `payment`. |
| ADMIN biasa | Menerima payment global dan detail payment PO. |
| Super Admin yang role-nya ADMIN | Fixture memakai username `monkey_d_luffy` dengan role ADMIN dan mendapat akses. Test endpoint tidak menguji identitas email-only; akses route ditentukan role ADMIN, bukan predicate khusus. |
| Data PO staff | Test HTTP memeriksa keberadaan user/quantity; test serializer memeriksa identitas pembeli, produk, varian, id, quantity, status, dan waktu. JSON TEAM/TIM_REKAP diperiksa agar tidak mengandung id payment, amount, status pembayaran, atau order reference dari fixture. |
| Alias payment lain | Tidak ada fuzz test untuk alias hipotetis. Query aktual hanya mengembalikan relasi `payment`, lalu serializer menghapus key tersebut untuk non-ADMIN. |
| PATCH PO | Tidak diuji melalui request HTTP. Test hanya memastikan pola middleware route dan keberadaan callback UI; implementasi route diperiksa langsung dari source. |
| Summary dan bukti pembayaran | Assertion test memeriksa pola route/middleware statis; tidak menjalankan fixture HTTP untuk dua endpoint itu. Source aktual tetap memakai akses yang telah ada. |
| Payment proof owner/permission dan alur registration | Tidak diuji end-to-end oleh suite finansial ini. |

### Penilaian kebijakan Stage 3C

Source aktual memenuhi keputusan akses finansial yang dikunci: semua ADMIN dapat membaca daftar payment global, TEAM/TIM_REKAP tidak dapat; staff masih dapat membaca dan memproses PO tetapi tidak menerima detail payment; aggregate tetap memakai akses staff; payment proof pendaftaran tidak dipindahkan ke kebijakan payment global. Tidak ada bukti di audit ini bahwa PATCH PO atau akses agregat berubah.

## 4. Typecheck/build, regresi, dan status baseline

Tidak ada source/test/config yang berubah pada rekonsiliasi ini, sehingga typecheck dan build tidak dijalankan ulang. Laporan Stage 3E mencatat `npm run typecheck`, `npm run build:next`, dan `npm run build:client` lulus pada saat tahap tersebut dilakukan; laporan itu juga menyatakan browser E2E tidak dijalankan. Hasil lama tersebut bukan pengganti pengujian runtime pada source terkini. Tidak ada browser/runtime parity yang diklaim.

**Kesimpulan:** baseline autentikasi, fallback legacy, summary Express, akses finansial Stage 3C, dan akses agregat masih sesuai source saat audit. Stage 3E tetap **PARTIALLY COMPLETED** karena dua metrik overview belum setara dan browser parity belum diverifikasi. Stage 3E-R **PASSED** untuk rekonsiliasi jumlah test dan baseline; gap test PATCH/aggregate dicatat, bukan ditutup dengan perubahan test/source.
