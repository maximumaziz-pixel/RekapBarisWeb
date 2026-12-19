# Audit Penghapusan Lokal dan Keamanan Arsip

Tanggal pemeriksaan: 15 Desember 2026  
Metode: Git read-only, pemeriksaan filesystem, pencarian referensi, perbandingan SHA-256 asset, dan pembacaan central directory ZIP. Tidak ada arsip diekstrak; tidak ada file dipulihkan/dihapus atau file audit sebelumnya diubah.

## 1. Ringkasan

- Ditemukan **64 tracked paths berstatus deleted**. Semua 64 masih ada sebagai blob di `HEAD`, tetapi tidak ada di filesystem pada path aslinya.
- Ke-64 file berada di `struktur menu/`: 59 gambar referensi, 1 MP3, dan 4 font.
- Tidak ada gambar dengan nama sama atau hash identik ditemukan pada asset aktif di `public/`, `src/`, `app/`, `docs/`, `deploy/`, `backend/`, `routes/`, atau `controllers/`, maupun di dua arsip source kecil yang dapat diperiksa. Tidak ditemukan referensi kode/dokumen ke path `struktur menu/` atau basename gambar.
- MP3 dan empat font mempunyai salinan byte-identik di `public/`; MP3 `public/audio/sadbor.mp3` juga dirujuk kode.
- Dua arsip kecil terlihat sebagai paket source frontend dan backend. Arsip besar `next.config.zip` berisi struktur yang menyerupai snapshot repositori lengkap beserta dependency/build/uploads, tetapi ukurannya berubah antara pengamatan; inventaris isinya hanya mewakili indeks pada salah satu snapshot.
- Bukti ini **tidak dapat menentukan siapa yang menghapus aset atau apakah penghapusan disengaja**. Tidak ada pemulihan dilakukan.

## 2. Kondisi Git dan perbandingan inventaris

Pada pemeriksaan ini:

- Branch `audit/master-repository`; HEAD sama dengan `origin/main`, tanpa ahead/behind commit.
- `git diff --name-only --diff-filter=D`: 64 paths.
- `git status`: 33 modified, 64 deleted, 0 staged.
- Sebelum laporan ini dibuat ada 40 file untracked menurut `git ls-files --others --exclude-standard`; laporan baru ini menambah satu tracked-unknown/untracked file laporan, sehingga jumlah setelah pembuatannya menjadi 41. Git status dapat meringkas direktori untracked menjadi entri `??` yang lebih sedikit.
- Snapshot Stage 3 sebelumnya mencatat 64 deletions tidak ditemukan; laporan focused sebelumnya adalah bukti lokal yang pertama mencatat 64 deletions dan 39 file untracked individual sebelum file laporan tersebut dibuat. Snapshot saat ini masih berisi 64 deletions. Aset terhapus tetap sama pada pemeriksaan ini.
- Snapshot focused sebelumnya mencatat ukuran `next.config.zip` sebesar 393,922,560 byte. Saat audit tambahan ini ukurannya terlihat 464,865,280 byte, lalu 502,064,021 byte pada pembacaan metadata berikutnya. Windows LastWriteTime terakhir yang dilaporkan adalah `2026-12-15 11:25:46 +07:00`, sesudah waktu percakapan yang diberikan saat pemeriksaan. Ini menunjukkan arsip berubah antar-snapshot atau jam filesystem berbeda; ukuran dan indeks tidak boleh dianggap snapshot stabil.

`git diff --check` sebelumnya lulus, tetapi pemeriksaan ini tidak menjalankan ulang pemeriksaan build/test karena tidak diperlukan untuk audit aset read-only.

## 3. Daftar lengkap 64 file deleted

Status yang sama berlaku untuk setiap baris berikut: **tidak ada di filesystem pada path tersebut; ada di `HEAD`; tidak ada file dengan basename yang sama di lokasi kerja lain**, kecuali salinan yang dicatat khusus di bagian font/audio. Untuk 59 gambar, pencarian nama dan hash dilakukan pada asset aktif yang disebut di atas dan dua ZIP source kecil. Tidak ada penghapusan yang dipulihkan.

### A. Mockup akun peserta — 4 gambar

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/akun peserta/dashboard/Gemini_Generated_Image_dff72gdff72gdff7.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tidak ditemukan duplikat nama/hash. Tidak ditemukan referensi runtime. Kehilangan gambar acuan dashboard peserta. |
| `struktur menu/akun peserta/dashboard/Gemini_Generated_Image_o7lyboo7lyboo7ly.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tidak ditemukan duplikat nama/hash. Tidak ditemukan referensi runtime. Kehilangan gambar acuan dashboard peserta. |
| `struktur menu/akun peserta/pendaftaran/pd 1.jpg` | JPEG | Hilang dari lokasi; ada di HEAD; tidak ditemukan duplikat nama/hash. Tidak ditemukan referensi runtime. Kehilangan gambar acuan pendaftaran peserta. |
| `struktur menu/akun peserta/pendaftaran/pd 2.jpg` | JPEG | Hilang dari lokasi; ada di HEAD; tidak ditemukan duplikat nama/hash. Tidak ditemukan referensi runtime. Kehilangan gambar acuan pendaftaran peserta. |

### B. Dashboard Admin — 34 gambar

Semua file pada tabel ini hilang dari lokasi, ada di HEAD, tidak memiliki duplikat nama/hash pada ruang lingkup pemeriksaan, dan tidak ditemukan referensi runtime. Dampak yang terbukti adalah hilangnya bahan referensi visual; dampak fungsional aplikasi tidak terindikasi dari pencarian statis.

| Path | Jenis | Dampak |
|---|---|---|
| `struktur menu/dashboard admin/1.jpeg` | JPEG | Hilang gambar referensi Admin. |
| `struktur menu/dashboard admin/2.jpeg` | JPEG | Hilang gambar referensi Admin. |
| `struktur menu/dashboard admin/3.jpeg` | JPEG | Hilang gambar referensi Admin. |
| `struktur menu/dashboard admin/4.jpeg` | JPEG | Hilang gambar referensi Admin. |
| `struktur menu/dashboard admin/5.jpeg` | JPEG | Hilang gambar referensi Admin. |
| `struktur menu/dashboard admin/6.jpeg` | JPEG | Hilang gambar referensi Admin. |
| `struktur menu/dashboard admin/7.jpeg` | JPEG | Hilang gambar referensi Admin. |
| `struktur menu/dashboard admin/8.jpeg` | JPEG | Hilang gambar referensi Admin. |
| `struktur menu/dashboard admin/edit nilai dan pinalti/ep 1.jpg` | JPEG | Hilang gambar referensi edit nilai/pinalti. |
| `struktur menu/dashboard admin/edit nilai dan pinalti/ep 2.jpg` | JPEG | Hilang gambar referensi edit nilai/pinalti. |
| `struktur menu/dashboard admin/edit nilai dan pinalti/ep 3.jpg` | JPEG | Hilang gambar referensi edit nilai/pinalti. |
| `struktur menu/dashboard admin/edit nilai dan pinalti/ep 4.jpg` | JPEG | Hilang gambar referensi edit nilai/pinalti. |
| `struktur menu/dashboard admin/edit nilai dan pinalti/ep 5.jpg` | JPEG | Hilang gambar referensi edit nilai/pinalti. |
| `struktur menu/dashboard admin/edit nilai dan pinalti/ep 6.jpg` | JPEG | Hilang gambar referensi edit nilai/pinalti. |
| `struktur menu/dashboard admin/edit nilai dan pinalti/ep 7.jpg` | JPEG | Hilang gambar referensi edit nilai/pinalti. |
| `struktur menu/dashboard admin/konfigurasi pengumuman/peng 1.jpg` | JPEG | Hilang gambar referensi konfigurasi pengumuman. |
| `struktur menu/dashboard admin/konfigurasi pengumuman/peng 2.jpg` | JPEG | Hilang gambar referensi konfigurasi pengumuman. |
| `struktur menu/dashboard admin/konfigurasi pengumuman/peng 3.jpg` | JPEG | Hilang gambar referensi konfigurasi pengumuman. |
| `struktur menu/dashboard admin/konfigurasi pengumuman/peng 4.jpg` | JPEG | Hilang gambar referensi konfigurasi pengumuman. |
| `struktur menu/dashboard admin/konfigurasi pengumuman/peng 5.jpg` | JPEG | Hilang gambar referensi konfigurasi pengumuman. |
| `struktur menu/dashboard admin/konfigurasi pengumuman/peng 6.jpg` | JPEG | Hilang gambar referensi konfigurasi pengumuman. |
| `struktur menu/dashboard admin/konfigurasi pengumuman/peng 7.jpg` | JPEG | Hilang gambar referensi konfigurasi pengumuman. |
| `struktur menu/dashboard admin/konfigurasi peringkat/kp 1.jpg` | JPEG | Hilang gambar referensi konfigurasi peringkat. |
| `struktur menu/dashboard admin/konfigurasi peringkat/kp 2.jpg` | JPEG | Hilang gambar referensi konfigurasi peringkat. |
| `struktur menu/dashboard admin/konfigurasi peringkat/kp 3.jpg` | JPEG | Hilang gambar referensi konfigurasi peringkat. |
| `struktur menu/dashboard admin/konfigurasi peringkat/kp 4.jpg` | JPEG | Hilang gambar referensi konfigurasi peringkat. |
| `struktur menu/dashboard admin/konfigurasi peringkat/kp 5.jpg` | JPEG | Hilang gambar referensi konfigurasi peringkat. |
| `struktur menu/dashboard admin/konfigurasi peringkat/kp 6.jpg` | JPEG | Hilang gambar referensi konfigurasi peringkat. |
| `struktur menu/dashboard admin/konfigurasi peringkat/kp 7.jpg` | JPEG | Hilang gambar referensi konfigurasi peringkat. |
| `struktur menu/dashboard admin/manajemen akun/ma 1.jpg` | JPEG | Hilang gambar referensi manajemen akun. |
| `struktur menu/dashboard admin/manajemen event/de 1.jpg` | JPEG | Hilang gambar referensi manajemen event. |
| `struktur menu/dashboard admin/manajemen event/de 2.jpg` | JPEG | Hilang gambar referensi manajemen event. |
| `struktur menu/dashboard admin/manajemen event/de 3.jpg` | JPEG | Hilang gambar referensi manajemen event. |
| `struktur menu/dashboard admin/manajemen event/de 4.jpg` | JPEG | Hilang gambar referensi manajemen event. |

### C. Dashboard Juri — 2 gambar

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/dashboard juri/dj 1.jpg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual Juri. |
| `struktur menu/dashboard juri/dj 2.jpg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual Juri. |

### D. E-Ticketing — 3 gambar

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/e tiketing/Gemini_Generated_Image_7vgp847vgp847vgp.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual ticketing. |
| `struktur menu/e tiketing/Gemini_Generated_Image_g2lr1bg2lr1bg2lr.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual ticketing. |
| `struktur menu/e tiketing/Gemini_Generated_Image_uki7e8uki7e8uki7.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual ticketing. |

### E. E-Voting — 3 gambar dan 1 audio

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/e voting/Gemini_Generated_Image_2xlvyv2xlvyv2xlv.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual voting. |
| `struktur menu/e voting/Gemini_Generated_Image_bvohcgbvohcgbvoh.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual voting. |
| `struktur menu/e voting/Gemini_Generated_Image_miudb7miudb7miud.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual voting. |
| `struktur menu/e voting/sadbor.mp3` | MP3 | Path hilang, ada di HEAD. Byte-identik dengan `public/audio/sadbor.mp3` dan `public/audio/ssdbor.mp3`; frontend mengacu `/audio/sadbor.mp3` di `src/utils/publicVotingLive.js:36`. Tidak ada kehilangan salinan audio aktif yang terindikasi. |

### F. Edit — 5 gambar

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/edit/1.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan bahan acuan edit. |
| `struktur menu/edit/2.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan bahan acuan edit. |
| `struktur menu/edit/3.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan bahan acuan edit. |
| `struktur menu/edit/4.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan bahan acuan edit. |
| `struktur menu/edit/5.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan bahan acuan edit. |

### G. Event — 1 gambar

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/event/Gemini_Generated_Image_l8upfsl8upfsl8up.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual event. |

### H. Font — 4 file

| Path terhapus | Jenis | Salinan byte-identik dan dampak |
|---|---|---|
| `struktur menu/font/AlteHaasGroteskBold.ttf` | TTF | `public/fonts/AlteHaasGroteskBold.ttf` dan frontend ZIP. File salinan tersedia; tidak ada penggunaan basename yang ditemukan pada kode. |
| `struktur menu/font/BebasNeue-Regular.ttf` | TTF | `public/fonts/BebasNeue-Regular.ttf` dan frontend ZIP. File salinan tersedia; tidak ada penggunaan basename yang ditemukan pada kode. |
| `struktur menu/font/Coolvetica Rg.otf` | OTF | `public/fonts/Coolvetica-Rg.otf` dan frontend ZIP (nama berbeda, konten identik). Tidak ada penggunaan basename yang ditemukan pada kode. |
| `struktur menu/font/LEMONMILK-Bold.otf` | OTF | `public/fonts/LEMONMILK-Bold.otf` dan frontend ZIP. File salinan tersedia; tidak ada penggunaan basename yang ditemukan pada kode. |

### I. Ikon navbar — 1 gambar

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/icon navbar.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan ikon. |

### J. Leaderboard — 1 gambar

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/leaderboard/leaderboard.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan leaderboard. |

### K. Pendaftaran — 4 gambar

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/pendaftaran/1.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan alur pendaftaran. |
| `struktur menu/pendaftaran/2.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan alur pendaftaran. |
| `struktur menu/pendaftaran/3.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan alur pendaftaran. |
| `struktur menu/pendaftaran/4.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan alur pendaftaran. |

### L. Peringkat — 1 gambar

| Path | Jenis | Keberadaan/temuan dan dampak statis |
|---|---|---|
| `struktur menu/peringkat/Gemini_Generated_Image_n7jvaxn7jvaxn7jv.jpeg` | JPEG | Hilang dari lokasi; ada di HEAD; tanpa duplikat nama/hash ditemukan. Tidak ada referensi runtime; kehilangan acuan visual peringkat. |

## 4. Klasifikasi dan dampak kelompok

| Kelompok | Jumlah | Bukti | Dampak jika memang penghapusan disengaja |
|---|---:|---|---|
| Gambar/mockup `.jpg`/`.jpeg` | 59 | Seluruhnya di bawah `struktur menu/`; tidak ditemukan path folder atau nama gambar pada referensi source/config/docs yang dicari; semua masih ada di HEAD. Tidak ada hash identik pada asset aktif yang dipindai atau dua ZIP source. | Tidak ada pemanggilan aplikasi yang terindikasi; kehilangan bahan desain/referensi historis dapat menyulitkan audit UI dan perbandingan migrasi. Maksud penghapusan tetap tidak diketahui. |
| Audio `.mp3` | 1 | Salinan aktif `public/audio/sadbor.mp3` identik; kode merujuk ke URL publik tersebut. | Salinan yang dihapus tampak duplikat; tidak ada dampak runtime yang terindikasi. Pertahankan salinan publik yang dirujuk. |
| Font `.ttf`/`.otf` | 4 | Semua mempunyai konten identik di `public/fonts/`; satu menggunakan basename berbeda `Coolvetica-Rg.otf`. Tidak ada penggunaan basename dalam pencarian kode. | File di `struktur menu/` tampak duplikat dari aset publik. Penghapusan duplikat tidak menunjukkan dampak runtime; pertahankan font publik. |

Pencarian hash lokal dibatasi pada file asset di `public/`, `src/`, `app/`, `docs/`, `deploy/`, `backend/`, `routes/`, dan `controllers/`, serta tidak membaca dependency build atau isi ZIP besar. Karena itu “tidak ditemukan” tidak membuktikan tidak ada salinan dengan nama lain di seluruh media eksternal/backup.

## 5. Hasil pemeriksaan arsip ZIP

Tidak ada arsip diekstrak. Daftar entry dibaca dari central directory; konten payload tidak diekstrak.

| Arsip | Metadata filesystem yang diamati | Isi central directory yang diperiksa | Penilaian |
|---|---|---|---|
| `RekapBaris-01-Frontend.zip.zip` | 1,541,418 byte; dibuat dan terakhir diubah sekitar `2026-12-15 10:42:06 +07:00` | 97 entries (86 file), akar `public/` dan `src/`, total uncompressed 3,094,429 byte. Tidak ada entry path `struktur menu/`. Ada salinan exact-name/hash MP3 dan tiga font; Coolvetica terdapat sebagai `Coolvetica-Rg.otf` dengan konten sama. | Paket snapshot/source frontend yang berpotensi menjadi salinan kerja. Bukan arsip lengkap seluruh tracked deletions; tidak ada gambar deleted yang cocok berdasarkan nama/hash pada isi asset yang diperiksa. Jangan hapus tanpa konfirmasi. |
| `RekapBaris-02-Backend.zip.zip` | 161,448 byte; dibuat dan terakhir diubah sekitar `2026-12-15 10:43:00 +07:00` | 120 entries (82 file), akar `backend/`, `prisma/`, `tests/`, total uncompressed 581,581 byte. Tidak ada entry path `struktur menu/` atau nama/hash asset deleted yang cocok. Termasuk file migration submission Juri. | Paket snapshot/source backend yang dapat menjadi salinan kerja untuk file backend terkait, bukan backup aset visual. Jangan hapus tanpa konfirmasi. |
| `next.config.zip` | Dibuat sekitar `2026-12-15 10:44:45 +07:00`. Ukuran teramati berubah dari 393,922,560 (snapshot audit terdahulu), menjadi 464,865,280, lalu 502,064,021 byte. Metadata LastWrite terakhir `2026-12-15 11:25:46 +07:00`, berbeda dari waktu percakapan saat diperiksa. | Pada snapshot central directory saat ukuran 464,865,280 byte: 35,515 entries (32,546 file), total uncompressed 1,214,043,076 byte; mencakup root source/config serta `.next/`, `node_modules/`, `dist/`, `uploads/`, dan `private-uploads/`; tidak ada path `struktur menu/`. Isi/indeks mungkin berubah setelah snapshot itu. | Sangat mungkin berupa snapshot proyek penuh beserta dependency, build output, dan data upload; konten upload/private-upload berpotensi sensitif. Tidak dapat dipastikan merupakan backup yang lengkap/valid atau aman dihapus. Jangan dibuka/diekstrak/dikirim/dihapus tanpa persetujuan dan pemeriksaan terpisah. |

Listing direktori arsip tidak merupakan validasi integritas seluruh payload. Tidak dilakukan `testzip`, ekstraksi, pencarian secret, atau pemeriksaan isi `uploads/` dan `private-uploads/`. Untuk ZIP besar, pertumbuhan ukuran/mtime membuat hasil daftar entry hanya mewakili snapshot yang dibaca, bukan jaminan keadaan terkini.

## 6. Perbedaan inventaris Git sebelumnya dan saat ini

- Laporan focused sebelumnya: 64 deleted, 33 modified, 0 staged, 39 untracked file paths sebelum file laporan itu sendiri ditulis. Ia telah mencatat tiga ZIP tetapi belum memeriksa metadata lengkap, daftar isi, keberadaan filesystem per path, atau hash.
- Audit tambahan ini: tetap 64 deleted; seluruhnya tidak ada pada path kerja dan masih ada di HEAD. Ada 33 modified dan 0 staged. Sebelum laporan baru ini, tercatat 40 file untracked individual (termasuk laporan focused yang sudah ada); setelah laporan ini, satu file laporan baru bertambah.
- Status ringkas `git status` menampilkan direktori untracked sebagai entri `??`; jumlah baris ringkas berbeda dari jumlah file yang dihitung `git ls-files --others --exclude-standard`.
- Ukuran `next.config.zip` berbeda antar-snapshot; perubahan ini tidak dapat dijelaskan dari Git karena file ZIP untracked. Tidak ada isi ZIP yang diubah oleh pemeriksaan ini.
- Tidak ada bukti Git yang menentukan siapa atau proses apa yang menghasilkan status deleted maupun ZIP tersebut.

## 7. File yang harus dipertahankan

1. **Jangan menghapus atau menimpa arsip ZIP untracked**, terutama `next.config.zip` yang besar dan memuat pohon `uploads/`/`private-uploads/`.
2. Pertahankan semua perubahan tracked/untracked lain yang sudah ada; audit ini tidak mengubahnya.
3. Pertahankan salinan aktif `public/audio/sadbor.mp3` dan empat font di `public/fonts/`, karena kontennya identik dengan salinan deleted dan setidaknya audio dirujuk oleh source.
4. Pertahankan salinan HEAD dari semua 64 path sampai pemilik memastikan apakah screenshot/mockup historis memang boleh dihapus. Tidak ada pemulihan dilakukan dalam audit ini.

## 8. File yang memerlukan konfirmasi pengguna

- Seluruh 59 gambar/mockup `struktur menu/`: konfirmasi apakah hanya materi referensi yang sengaja dipensiunkan, atau harus tetap tersedia sebagai dokumentasi migrasi.
- Empat font dan satu MP3 di folder referensi: konfirmasi apakah penghapusan duplikatnya disengaja. Salinan publik byte-identik tetap ada.
- `RekapBaris-01-Frontend.zip.zip` dan `RekapBaris-02-Backend.zip.zip`: konfirmasi pemilik, tujuan, waktu pembuatan, dan apakah merupakan snapshot yang harus dipertahankan.
- `next.config.zip`: konfirmasi pemilik dan tujuan. Perubahan ukuran berulang, timestamp yang melampaui jam percakapan, serta entry `private-uploads/`/`uploads/` menjadikan ini prioritas konfirmasi; jangan hapus hanya karena namanya tampak seperti arsip konfigurasi.

## 9. Rekomendasi pemulihan (belum dijalankan)

1. Minta pemilik perubahan mengonfirmasi status penghapusan 64 aset dan kepemilikan/tujuan arsip.
2. Bila mockup diperlukan kembali, buat recovery terarah dari blob `HEAD` untuk hanya path yang disetujui; tinjau daftar path sebelum operasi. Jangan pulihkan seluruh direktori secara otomatis.
3. Untuk font/audio yang memang hanya duplikat, pertahankan aset publik yang telah diverifikasi byte-identik; pulihkan file dalam folder referensi hanya bila dibutuhkan untuk dokumentasi atau workflow desain.
4. Untuk ZIP, catat snapshot metadata baru setelah ukuran/mtime stabil. Periksa pemilik dan cakupan backup secara lokal; jangan ekstrak, unggah, atau menghapusnya sebagai bagian dari langkah pemulihan tanpa persetujuan.
5. Jika pekerjaan migrasi membutuhkan bukti visual, prioritaskan pemulihan terarah screenshot terkait role/fitur yang benar-benar ditinjau sebelum menyetujui penghapusan permanen.

## 10. Kesimpulan

Ada kehilangan filesystem yang nyata untuk 64 tracked path, tetapi semua file masih tersedia pada `HEAD`. Bukti menunjukkan 59 di antaranya aset visual referensi tanpa referensi runtime yang ditemukan; lima file audio/font mempunyai duplikat byte-identik yang masih ada. Ini mengurangi indikasi kerusakan runtime langsung, tetapi **tidak membuktikan penghapusan disengaja atau kehilangan dokumentasi tidak penting**.

Dua ZIP kecil berisi paket source; ZIP besar tampak seperti snapshot repositori yang lebih lengkap dan memiliki metadata yang berubah. Seluruh penghapusan aset serta semua arsip perlu dipertahankan sampai pemilik mengonfirmasi. Tidak ada pemulihan, penghapusan, ekstraksi, perubahan kode, perubahan laporan sebelumnya, atau perubahan database yang dilakukan.
