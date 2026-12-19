# Stage 3G — Migrasi Ringkasan Per Event ke Next.js

## Status

**PARTIALLY COMPLETED.** Panel native Next.js dibuat dan terhubung ke endpoint Express yang sama dengan Vite. Test terarah, typecheck, serta build Next.js dan Vite lulus. Parity runtime/browser belum diverifikasi; beberapa interaksi hanya diperiksa melalui render statis dan source assertion.

Tidak ada perubahan pada endpoint/backend, schema, database, role, permission, konfigurasi produksi, atau implementasi Vite.

## 1. Status audit awal

Source aktual sesuai dengan batas implementasi Stage 3G:

- Panel Vite adalah `EventSummaryDashboard`, dipanggil dari `src/App.jsx` dengan `events` dan callback `loadEventSummary`.
- Panel Next menerima daftar `events` yang sudah dimuat dashboard dan callback `onLoadSummary`.
- Keduanya menggunakan `GET /api/admin/events/:id/summary`.
- Endpoint Express memakai `requireAuth` dan `requireStaff`; implementasi dan otorisasi endpoint tidak diubah.
- Response endpoint berisi metadata event, data peserta, ranking, dan ringkasan penjualan agregat.
- Backend mengelompokkan pembayaran tiket/voting berdasar `type` dan `status`, lalu mengirim jumlah serta jumlah/revenue agregat. Tidak ada daftar payment individual atau identifier transaksi pada response ini.
- Utilitas tanggal kompetisi dan nama sekolah/tim yang dipakai Vite tetap dipakai oleh panel Next.

## 2. Source yang diubah

- `app/dashboard/AdminEventSummaryPanel.jsx` — implementasi panel native Next.js.
- `app/dashboard/AdminDashboardClient.jsx` — memilih shell Next untuk overview dan `event-summary`, serta menghubungkan callback ke endpoint Express existing.
- `app/dashboard/AdminDashboardShell.jsx` — menerima konten panel dan menampilkan section aktif pada navigasi desktop/mobile.
- `tests/admin-event-summary-panel.test.cjs` — empat test terarah.
- Laporan ini.

`src/components/EventSummaryDashboard.jsx` dan cabang Vite di `src/App.jsx` dipertahankan sebagai fallback. Tidak ada source backend yang diubah.

## 3. Arsitektur implementasi Next.js

Dashboard tetap melalui session guard server yang memanggil `getExpressUser()` di `app/dashboard/page.jsx`. Untuk `ADMIN`, `TEAM`, dan `TIM_REKAP`, route merender `AdminDashboardClient`; otorisasi tetap menjadi tanggung jawab Express.

`AdminDashboardClient` menampilkan `AdminDashboardShell` untuk overview dan Ringkasan Per Event. Shell menerima section aktif serta child panel; section lain tetap menggunakan `DashboardPage` legacy/fallback. Pilihan event dan status request berada di panel Next, sedangkan daftar event berasal dari state dashboard yang sudah ada.

Request menggunakan helper `request()` yang mengirim cookie sesi (`credentials: 'include'`) dan callback stabil `loadEventSummary`. Cache dimatikan untuk request ringkasan. Tidak ada akses Prisma di komponen Next.

## 4. Endpoint Express dan data

- Endpoint: `GET /api/admin/events/:id/summary`.
- Middleware existing: `requireAuth`, `requireStaff`.
- Response existing: `{ event, participants, rankings, sales }`.
- `sales.ticket` dan `sales.vote` membawa `transactions`, `settledTransactions`, `quantity`, dan `revenue` yang telah diagregasi server.
- Frontend mempertahankan jumlah peserta, hitungan status `APPROVED`/`PENDING`, penjualan tiket/vote, total revenue tiket+vote, tabel peserta, dan maksimal 10 peserta dari ranking `overall`.

Tidak ada detail transaksi individual yang ditambahkan atau ditampilkan. Akses agregat tidak diubah.

## 5. Perbandingan perilaku Vite dan Next.js

| Area | Perilaku yang dipertahankan |
|---|---|
| Pemilihan event | Poster, nama, kategori, institusi, tanggal kompetisi, dan ketersediaan event |
| Ringkasan | Metadata event, jumlah peserta/status, penjualan tiket/vote, total pendapatan agregat |
| Peserta dan ranking | Kolom, nilai/status, urutan data dari API, ranking `overall` maksimal 10 |
| Format | Rupiah `id-ID`, tanggal kompetisi melalui helper existing, nama sekolah/tim melalui helper existing |
| Navigasi | Kembali ke daftar event dan navigasi dashboard shell yang sama |
| Loading/error/empty | Empty list, loading, error, event tanpa pendaftaran atau hasil ranking |
| API gagal | Error ditampilkan di panel, bukan mengganti state global dashboard |
| Retry | Implementasi Vite tidak menyediakan tombol retry; Next mempertahankan perilaku itu dan tidak menambahkan alur baru |
| Responsivitas | Memakai class CSS panel existing yang sudah memiliki aturan desktop/mobile |

Saat event berubah, panel mengosongkan data sebelumnya; cleanup effect mengabaikan hasil request yang sudah tidak aktif. Ini mencegah data event terdahulu ditampilkan setelah pilihan berubah. Perilaku ini ditinjau dari source, belum dikonfirmasi melalui browser.

## 6. Parity yang berhasil diverifikasi

- Native panel dapat dirender ke static markup untuk daftar event, empty state, loading, error, metrik agregat, peserta, dan ranking.
- Markup metrik menggunakan format Rupiah dan total tiket+vote yang sama dengan perhitungan presentasional Vite.
- Hasil ringkasan dengan `eventId` yang tidak cocok tidak ditampilkan untuk event terpilih lain.
- Callback Next memanggil path endpoint Express yang sama; source route menunjukkan middleware existing.
- Shell mempertahankan navigation section aktif dan fallback section non-overview.
- Tidak ada import atau pemanggilan Prisma dari komponen panel Next.
- Vite build tetap berhasil; fallback lama tetap tersedia.

## 7. Parity yang belum tercapai / belum terverifikasi

- Browser E2E tidak dijalankan. Karena itu parity runtime penuh, responsivitas visual, navigasi klik, dan perilaku request saat event benar-benar berganti belum diklaim.
- Test perubahan event dan request stale saat ini meliputi pemeriksaan source guard serta output render statis; test tidak menjalankan siklus effect React terhadap server/API.
- Error state diuji melalui render statis, bukan kegagalan request nyata.

## 8. Test yang dijalankan

`node --test tests/admin-event-summary-panel.test.cjs`

- **4 lulus, 0 gagal, 0 dilewati.**
- Cakupan: picker/empty, loading/error, render data agregat dan format, output event stale tidak tampil, wiring endpoint/middleware existing, serta tidak adanya dependency Prisma pada panel.
- Tidak ada fixture database; test tidak menyentuh database.

## 9. Typecheck, build, dan diff-check

- `npm run typecheck` — lulus.
- `npm run build:next` — lulus; tahap compile, TypeScript, pembuatan halaman statis, dan optimasi selesai.
- `npm run build:client` — lulus; Vite menghasilkan build fallback. Build mengeluarkan peringatan chunk JavaScript utama melebihi 500 kB, tetapi tetap berhasil.
- `git diff --check` — lulus; hanya ada peringatan line-ending pada beberapa file lokal yang sudah berubah.

## 10. Keamanan akses dan data

- Tidak ada perubahan middleware, endpoint, role, permission, predicate Super Admin, atau kebijakan agregat.
- `requireAuth` dan `requireStaff` tetap menjadi otorisasi endpoint Express.
- Next hanya meminta response agregat existing; tidak membaca transaksi individual maupun mengakses Prisma.
- Tidak ada perubahan database, schema, migration, seed, atau data.

## 11. File yang masih menggunakan Vite

- `src/components/EventSummaryDashboard.jsx` tetap menjadi implementasi legacy.
- `src/App.jsx` tetap merender panel tersebut pada section `event-summary`.
- `src/styles.css` tetap menyediakan class panel dan aturan responsif bersama.

## 12. Risiko atau blocker

Tidak ditemukan blocker untuk implementasi UI/API. Keterbatasan yang tersisa adalah validasi runtime/browser: tanpa pengujian browser, status ini tidak memenuhi syarat untuk menyatakan parity penuh atau Stage 3G `PASSED`.

## 13. Kesimpulan

**Stage 3G: PARTIALLY COMPLETED.** Panel Ringkasan Per Event sudah tersedia sebagai UI native Next.js dan memakai endpoint Express serta format data existing. Test terarah, typecheck, dan kedua build berhasil. Fallback Vite dipertahankan. Verifikasi interaksi/runtime browser masih diperlukan sebelum menyatakan parity penuh.
