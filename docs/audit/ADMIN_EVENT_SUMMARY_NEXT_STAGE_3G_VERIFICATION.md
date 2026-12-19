# Stage 3G-V — Verifikasi Parity Ringkasan Per Event

## Status akhir

**PARTIALLY VERIFIED.** Pemeriksaan source dan test otomatis mendukung parity konten serta penggunaan API yang sama. Browser/runtime parity dan perbandingan terhadap event riil tidak dilakukan, sehingga perilaku visual dan interaksi end-to-end belum terverifikasi.

Verifikasi ini tidak mengubah source, test, backend, database, konfigurasi, atau implementasi fallback.

## 1. Source yang diperiksa

- `docs/audit/ADMIN_EVENT_SUMMARY_NEXT_STAGE_3G_REPORT.md`
- `src/components/EventSummaryDashboard.jsx`
- `app/dashboard/AdminEventSummaryPanel.jsx`
- `app/dashboard/AdminDashboardShell.jsx`
- `app/dashboard/AdminDashboardClient.jsx`
- `app/dashboard/page.jsx`
- `backend/server.cjs`
- `tests/admin-event-summary-panel.test.cjs`
- `src/styles.css`
- `src/App.jsx`
- `src/utils/eventDates.js`
- `src/utils/ranking-awards.js`

Kondisi worktree diperiksa sebelum verifikasi. Worktree berisi banyak perubahan lokal termasuk `backend/server.cjs` dan `prisma/schema.prisma`; tidak ada perubahan tersebut yang dibatalkan atau dianggap bagian dari verifikasi ini.

## 2. Endpoint dan kontrak API

Vite dan Next sama-sama memanggil `GET /api/admin/events/:id/summary`.

- Vite meneruskan `onLoadSummary` dari `src/App.jsx`.
- Next meneruskan callback `loadEventSummary` dari `AdminDashboardClient`, yang menggunakan helper `request()` dan `cache: 'no-store'`.
- Express tetap memakai middleware `requireAuth` dan `requireStaff`.
- Kontrak response yang diperiksa: `{ event, participants, rankings, sales }`.
- Server mengagregasi pembayaran bertipe `TICKET`/`VOTE` menurut status; response berisi angka agregat, bukan detail transaksi individual.

Tidak ditemukan akses Prisma langsung dalam komponen Next, endpoint alternatif, perubahan business logic, atau perbedaan akses agregat dalam source yang diperiksa.

## 3. Hasil perbandingan data dan kalkulasi — inspeksi statis

Vite dan Next menyajikan:

- Metadata dan poster event.
- Jumlah peserta dari `participants.length`.
- Jumlah peserta `APPROVED` dan `PENDING`.
- Kuantitas tiket/vote, transaksi lunas, dan revenue agregat.
- Total pendapatan sebagai penjumlahan revenue tiket dan vote.
- Tabel peserta beserta status, nilai akhir, peringkat, dan nama tim/sekolah yang diformat helper existing.
- Ranking `overall`, maksimal 10 peserta.

Keduanya memakai format Rupiah `id-ID`, `formatEventCompetitionDates`, `formatSchoolTeamName`, dan klasifikasi ketersediaan event dengan aturan tanggal/status yang sama. Tidak ada persentase atau grafik pada salah satu implementasi yang diperiksa.

Automated fixture hanya merender komponen Next memakai data buatan dalam memori. Fixture itu tidak berasal dari API/DB, dan tidak digunakan untuk perbandingan runtime Vite-vs-Next dengan data identik.

## 4. Pergantian event — inspeksi statis dan automated test

- Kedua implementasi memulai tanpa event terpilih dan memilih event melalui poster.
- Tombol “Kembali ke semua event” mengosongkan event terpilih, data ringkasan, dan error.
- Next mengikat hasil pada `eventId` yang diminta dan merender data hanya bila ID cocok.
- Cleanup effect Next mengabaikan hasil request dan penyelesaian request lama setelah event diganti/unmount.
- Test otomatis memastikan ringkasan dengan `eventId` berbeda tidak muncul pada tampilan pilihan lain. Test ini tidak menjalankan pergantian event lewat React effect atau memanggil API.
- Endpoint mengembalikan 404 bila event tidak ditemukan; kedua panel menampilkan error yang ditolak oleh callback. Jalur ini hanya ditinjau dari source, tidak dipicu lewat request.

## 5. Loading, error, empty state, dan retry

| Keadaan | Hasil inspeksi |
|---|---|
| Daftar event kosong | Kedua implementasi menampilkan empty state daftar event |
| Loading ringkasan | Keduanya menampilkan status memuat |
| Event tanpa peserta | Keduanya menampilkan pesan kosong pada tabel peserta |
| Ranking kosong | Keduanya menampilkan pesan belum ada hasil penilaian |
| API/network error | Keduanya menampilkan error dari callback dengan tombol kembali |
| Retry | Tidak tersedia di Vite maupun Next; Next tidak menambahkan tombol retry |
| Double-fetch | Callback Next stabil (`useCallback`) dan effect bergantung pada `selectedId` serta callback. Tidak tampak fetch ganda pada source normal; lifecycle/runtime tidak diuji |

Test otomatis hanya me-render view state untuk loading dan error. Kegagalan request/network, 404, retry, dan jumlah fetch tidak diuji melalui runtime.

## 6. Navigasi — inspeksi statis

- Section `event-summary` tersedia dalam navigasi shell Next, dan `activeSection` dipakai untuk menandai pilihan pada navigasi desktop serta mobile.
- Pada mobile, section tersebut masuk menu sekunder yang dibuka melalui “Lainnya”.
- Pemilihan section lain mengubah state `section`; section selain overview/event-summary tetap dirender lewat `DashboardPage` legacy/fallback.
- Cabang Vite `EventSummaryDashboard` di `src/App.jsx` tidak dihapus.

Klik navigasi, kembali dari section lain, dan konflik state antar-shell tidak diuji dalam browser.

## 7. Tampilan desktop, tablet, dan mobile — inspeksi statis

Kedua implementasi memakai class panel yang sama dari `src/styles.css`, termasuk poster, hero, empat metrik, tabel, ranking, dan wrapper tabel dengan overflow horizontal. CSS menentukan tiga kolom poster pada layout lebar, dua kolom hingga lebar 900px, satu kolom hingga 560px; panel ringkasan menjadi satu kolom hingga 900px, dan hero menyesuaikan pada mobile.

Ini mendukung kesamaan aturan styling konten, tetapi **bukan bukti visual parity**. Shell Next dan shell legacy Vite berbeda, dan tidak ada screenshot maupun pemeriksaan viewport desktop/tablet/mobile pada browser.

## 8. Test otomatis

Dijalankan:

`node --test tests/admin-event-summary-panel.test.cjs`

**Hasil: 4 lulus, 0 gagal, 0 dilewati.**

Cakupan aktual:

1. Render event picker dan empty state.
2. Render loading dan error state dari props.
3. Render data fixture untuk angka agregat, format Rupiah, tabel/ranking; memastikan identifier transaksi contoh tidak ada pada markup; dan tidak merender summary dengan ID yang tidak cocok.
4. Assertion source untuk wiring callback/API/middleware, fallback legacy, stale-request cleanup, serta tidak adanya dependency Prisma.

**Gap test:** Tidak menjalankan komponen interaktif dengan DOM/browser; tidak memanggil Express/API; tidak menguji event switching dengan dua response asynchronous, event 404, kegagalan jaringan, jumlah fetch, navigasi klik, screenshot, atau parity dua frontend dari fixture identik. Pemeriksaan tidak membuktikan respons JSON bebas dari semua jenis identifier selain dari source endpoint yang ditinjau.

## 9. Browser E2E dan runtime

**BELUM TERVERIFIKASI.** Tidak ada frontend yang sedang berjalan pada port lokal yang diperiksa. Untuk menghindari menghubungkan aplikasi ke sumber data yang belum dipastikan terisolasi, server tidak dimulai dari konfigurasi `.env`. Tidak ada sesi akun/data uji yang dipakai, screenshot, atau inspeksi console/network. Karena itu tidak ada klaim browser E2E lulus.

## 10. Temuan dan gap

Tidak ditemukan perbedaan statis pada data/kalkulasi utama, kontrak endpoint, format, atau markup state yang ditinjau. Gap yang belum ditutup adalah bukti runtime: perubahan event dan race response, hasil API nyata untuk event sama di kedua frontend, navigasi klik, error/network, serta layout aktual di tiga ukuran layar.

Dampak: parity implementasi tidak dapat dipastikan untuk kombinasi data dan kondisi runtime nyata. Rekomendasi: jalankan perbandingan browser pada lingkungan lokal yang telah dipastikan memakai akun dan fixture non-produksi yang aman; rekam event yang sama, viewport desktop/tablet/mobile, network/console, switching cepat, 404/error, dan navigasi kembali. Jangan mengubah source hanya berdasarkan gap verifikasi ini.

## 11. Status fallback Vite

Fallback tetap tersedia: `EventSummaryDashboard` di `src/components/EventSummaryDashboard.jsx` masih dipanggil melalui `src/App.jsx`. Tidak ada penghapusan atau perubahan fallback sebagai bagian dari verifikasi ini.

## 12. Batas perubahan dan rekomendasi

Tidak ada perubahan file source atau test pada Stage 3G-V. Laporan ini satu-satunya file baru. Tidak ada operasi database, perubahan backend/API/schema/role/permission, atau deployment.

**Rekomendasi:** tunda klaim parity `PASSED` sampai browser parity selesai di lingkungan yang aman. Jangan lanjutkan migrasi panel lain sebelum keputusan atas verifikasi ini.
