# Stage 3E — Implementasi Shell dan Ringkasan Dashboard Admin/Super Admin Next.js

## 1. Kondisi source sebelum perubahan

- Route `/dashboard` sudah memanggil `getExpressUser()`, mengarahkan sesi yang tidak ada ke `/login`, dan memilih client dashboard berdasarkan role. Route ini tidak diubah (`app/dashboard/page.jsx:1-11`).
- Client Admin Next sebelumnya merender `DashboardPage` dari `src/App.jsx` untuk semua section. Bootstrap serta callback aksi berada di `app/dashboard/AdminDashboardClient.jsx`; panel dan shell Vite berada di `src/App.jsx:2502-2545`.
- Ringkasan memakai `GET /api/admin/summary` (`backend/server.cjs:4924-4948`). Vite menampilkan metrik dari endpoint tersebut, ditambah dua jumlah event aktif yang dihitung dari payload event di `src/App.jsx:2548-2552,2586-2588`.
- Styling shell desktop/mobile dan ringkasan yang digunakan sudah tersedia di `src/styles.css:7696-7900` dan `6832-6955`.

## 2. File yang diubah

| File | Perubahan |
|---|---|
| `app/dashboard/AdminDashboardShell.jsx` | Komponen shell dan ringkasan native Next, navigasi desktop/mobile, identitas sesi, profil/logout, menu dan tampilan metrik yang bersumber langsung dari `summary`. |
| `app/dashboard/AdminDashboardClient.jsx` | Overview dirender oleh shell native; section lain tetap memakai `DashboardPage` dengan props/callback yang sama. Menambahkan validasi bentuk payload summary dan jalur retry yang terlihat. |
| `docs/audit/ADMIN_DASHBOARD_NEXT_STAGE_3E_REPORT.md` | Laporan tahap ini. |

`app/dashboard/page.jsx`, `/admin`, `src/App.jsx`, `src/styles.css`, API Express, role, database, webhook, dan konfigurasi tidak diubah oleh Stage 3E.

## 3. Arsitektur shell dan ringkasan setelah perubahan

- Route dan session guard Express tetap menjadi gerbang `/dashboard`; request browser tetap menggunakan helper client yang mengirim `credentials: 'include'` (`AdminDashboardClient.jsx:45-61,147-153`).
- Saat section `overview`, `AdminDashboardClient` merender `AdminDashboardShell`; shell ini tidak merender `DashboardPage` untuk tampilan utamanya (`AdminDashboardClient.jsx:362-369`).
- Shell native menggunakan endpoint summary yang telah ada melalui `refreshDashboard()` dan menampilkan nilai summary tanpa menghitung ulang statistik bisnis (`AdminDashboardClient.jsx:35,115-142`; `AdminDashboardShell.jsx:295-338`).
- Loading, error, empty message untuk akun yang menunggu verifikasi, serta retry disediakan. Payload summary yang tidak lengkap/tidak numerik ditandai gagal agar tidak disamarkan sebagai nilai nol (`AdminDashboardClient.jsx:23-34,123-140,355-360`).
- Shell memakai kelas CSS dashboard yang sudah ada dan komponen presentasi `DashboardWelcomeBanner`; tidak ada CSS global baru.

## 4. Panel legacy tetap dipertahankan

Setiap section selain `overview` tetap merender `DashboardPage` dari `src/App.jsx` (`AdminDashboardClient.jsx:370-405`). Props, data, form state, handlers, refresh callbacks, profile, logout, dan `onOrderStatus` yang sebelumnya diberikan tetap diteruskan. Karena shell native tidak dirender pada kondisi tersebut, shell legacy dan navigasi mobile-nya tidak ditumpuk di atas shell native. Peralihan ke Dashboard mengembalikan pengguna ke overview Next.

## 5. Dependency Vite yang dilepas dan yang masih ada

- Rendering utama overview tidak lagi bergantung pada `DashboardPage`; dynamic import masih dipertahankan khusus sebagai fallback semua panel non-overview (`AdminDashboardClient.jsx:11-14,362-405`).
- Komponen ringkasan native masih memakai komponen presentasi `src/components/DashboardWelcomeBanner.jsx`. Utilitas tanggal/kompresi dan `ProfileSettingsModal` dari `src/` tetap dipakai oleh client untuk alur legacy dan profil. Ini bukan pemindahan atau penghapusan dependency panel yang belum dimigrasikan.
- Seluruh panel legacy dan dependency transitive-nya tetap tersedia melalui `DashboardPage`.

## 6. API Express yang digunakan

- Ringkasan tetap dimuat dari `GET /api/admin/summary`, yang tetap memakai `requireAuth` dan `requireStaff` serta menyediakan metrik agregat (`backend/server.cjs:4924-4948`).
- Bootstrap staff existing tetap memakai endpoint yang sama seperti sebelum tahap ini. Request `/api/admin/payments` tetap hanya dibuat untuk role `ADMIN` (`AdminDashboardClient.jsx:39,116`).
- Tidak ada endpoint, query, business logic, sumber data, atau handler Express baru/yang diubah oleh Stage 3E.

## 7. Autentikasi, role, dan kebijakan finansial

- `getExpressUser()` dan routing role di server tidak diubah (`app/dashboard/page.jsx:1-11`). Next tetap hanya menampilkan UI; pemeriksaan API dilakukan Express.
- Tidak ada role atau identitas Super Admin baru dan tidak ada perubahan pada predicate/akun/permission.
- Stage 3C tidak diubah: `/api/admin/payments` tetap `requireAdmin` (`backend/server.cjs:7591`); GET merchandise tetap `requireStaff` dan PATCH PO tetap `requireStaff` (`backend/server.cjs:7662,7676`). Agregat summary tetap memakai akses staff.
- Ringkasan native hanya menggunakan agregat endpoint summary; tidak menampilkan daftar atau rincian transaksi individual kepada TEAM/TIM_REKAP.
- Tidak ada perubahan pada payment proof, receipt, webhook, refund, settlement, database, migration, seed, atau konfigurasi produksi.

## 8. Hasil pengujian dan build

| Pemeriksaan | Hasil |
|---|---|
| `npm run typecheck` | Lulus, exit code 0. |
| `npm run build:next` | Lulus; Next.js 16.4.5 berhasil compile, TypeScript, generate halaman, dan optimasi route. |
| `npm run build:client` | Lulus; Vite 6.4.6 build berhasil. Ada peringatan existing tentang chunk lebih dari 500 kB. |
| `node --test tests/admin-financial-access.test.cjs` | 8 lulus, 0 gagal. Mencakup role dan payload Stage 3C pada fixture terisolasi. |
| `npm run test:auth` | 62 lulus, 0 gagal. |
| `git diff --check` | Lulus; Git hanya mengeluarkan peringatan konversi line ending pada file lokal lain. |
| Pemeriksaan import/render | Overview memilih `AdminDashboardShell`; `DashboardPage` hanya berada pada cabang fallback non-overview. |
| Browser E2E/runtime parity | Tidak dijalankan; build dan pemeriksaan source tidak membuktikan parity runtime dengan sesi dan API live. |

Tidak ada test yang menulis ke database dan tidak dijalankan migration, seed, scan/PO/scoring mutatif, atau deployment.

## 9. Perbedaan perilaku yang masih tersisa

- Dua kartu Vite, `Event E-Voting aktif` dan `Event E-Ticketing aktif`, belum tampil di overview native. Vite menghitungnya dari event yang disetujui dan konfigurasi event (`src/App.jsx:2548-2552,2586-2588`), sedangkan endpoint summary tidak menyediakan kedua nilai itu (`backend/server.cjs:4936-4948`). Tahap ini tidak menduplikasi perhitungan bisnis di Next dan tidak mengubah API; karena itu paritas overview belum penuh.
- Panel selain overview tetap menggunakan komponen dan shell legacy Vite sesuai batas tahap.
- Belum ada verifikasi browser pada viewport desktop/mobile atau test UI terisolasi untuk komponen shell baru.

## 10. Risiko dan blocker

- Menambahkan dua metrik yang hilang dengan menghitung ulang di Next akan melanggar batas arsitektur. Penambahan nilai server-side atau keputusan untuk menunda metrik memerlukan persetujuan untuk tahap terpisah.
- Jalur fallback mempertahankan panel existing, tetapi juga mempertahankan dependency UI `src/` dan belum membuktikan paritas runtime dengan backend/sesi nyata.
- Working tree telah memuat banyak perubahan lokal sebelum tahap ini. Pada pemeriksaan akhir, file backend, schema, package, Vite, deployment, dan banyak route lain masih memiliki perubahan lokal; perubahan tersebut tidak dianggap berasal dari Stage 3E dan tidak dibatalkan.

## 11. Status akhir

**PARTIALLY COMPLETED.** Shell dan sebagian besar ringkasan telah dirender native Next, API serta guard dipertahankan, panel legacy tetap dapat dipilih, dan seluruh build/test yang dijalankan lulus. Paritas penuh belum tercapai karena dua metrik overview tidak tersedia dari endpoint dan tidak boleh dihitung ulang di frontend.

## 12. Rekomendasi tahap berikutnya

Setelah laporan ini ditinjau, tentukan sumber resmi untuk dua metrik jumlah event aktif (atau setujui penundaan tampilannya) sebelum menyatakan migrasi overview setara. Setelah keputusan itu, lanjutkan satu panel legacy yang relatif terisolasi dengan mempertahankan kontrak API dan callback existing. Jangan memensiunkan Vite berdasarkan hasil tahap ini.
