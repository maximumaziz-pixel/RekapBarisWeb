# Gate 1D — Audit Lokasi Penyimpanan File Aplikasi

## Ruang lingkup dan batas audit

Audit statis atas implementasi file di backend Express, handler API Next.js, konfigurasi Vite/proxy, Nginx, PM2, Prisma, dokumentasi, dan script backup. Pembacaan dibatasi pada source dan konfigurasi yang relevan; `.env` dan nilai rahasia tidak dibaca.

Tidak ada SSH/VPS, database, server, endpoint, file produksi, backup, atau layanan eksternal yang diakses. Tidak ada source, konfigurasi, schema, dependency, data, atau runtime yang diubah. Satu-satunya file yang dibuat untuk pekerjaan ini adalah laporan ini.

Semua temuan source menggambarkan **working tree saat audit**, bukan klaim bahwa perubahan lokal sudah di-commit atau aktif di VPS. Beberapa file terkait—termasuk `backend/server.cjs`, `deploy/nginx/rekapbaris.conf`, `ecosystem.config.js`, serta handler API Next—sudah berubah lokal saat audit dimulai.

## Ringkasan arsitektur

- Jalur file pengguna yang terlihat pada source ditangani backend Express. File binary ditulis/dibaca melalui Node.js filesystem API dan Multer/Express raw body; tidak ditemukan penyimpanan binary di PostgreSQL atau implementasi S3-compatible/object-storage di source yang dicari.
- Backend menetapkan akar proyek dari lokasi source (`path.resolve(__dirname, "..")`). Default direktori upload publik adalah `<projectRoot>/uploads`; default privat adalah `<projectRoot>/private-uploads`. `UPLOAD_DIR` dan `PRIVATE_UPLOAD_DIR` dapat mengganti direktori tersebut. Jika nilai override berupa path relatif, `path.resolve` menyelesaikannya relatif terhadap working directory proses.
- Data relasional menyimpan metadata dan key/path—misalnya `posterUrl`, `identityDocumentKey`, `paymentProofKey`, `teamLogoKey`, `photoKey`, `receiptStampKey`, `receiptSignatureKey`, dan `fileKey`—bukan binary file. File dan metadata karena itu perlu dipulihkan/dipindahkan secara konsisten agar tautannya tetap berfungsi.
- `/uploads/` dipasang sebagai static directory Express dan diproxy Nginx ke backend. File privat tidak dipasang sebagai static directory: source menyajikannya melalui endpoint API yang memeriksa autentikasi/otorisasi.
- Frontend Next.js memiliki beberapa Route Handler yang meneruskan upload/download ke Express; tidak ditemukan mekanisme penyimpanan file lokal tersendiri pada handler-handler tersebut. Vite menggunakan API/proxy menuju Express; dev proxy juga mengarahkan prefix `/uploads/` ke Express.
- `scripts/prepare-next-dev-cache.cjs` menyiapkan cache development Next di lokasi cache lokal Windows dan junction dari `.next/dev`; ini cache build/dev, bukan penyimpanan dokumen pengguna atau storage production. Script tidak dijalankan dalam audit ini.
- **Konteks dari peminta, bukan hasil pemeriksaan operasional:** production berada di Helipod project `rekapbaris`, pada VPS B Ubuntu 22.04; Next.js, backend, dan PostgreSQL berjalan lokal di VPS yang sama; tidak ada container, managed database, atau Object Storage Helipod terhubung; backup otomatis tidak aktif dan snapshot manual tersedia. Source filesystem konsisten dengan desain penyimpanan lokal tersebut, tetapi lokasi disk/mount dan konfigurasi runtime aktual belum diverifikasi di VPS.

## Inventaris kategori file

| Kategori | Implementasi penyimpanan | Metadata/lokasi yang terkait | Akses dan referensi |
|---|---|---|---|
| Static asset aplikasi | File yang dibundel di `public/` atau output `dist/`; bukan upload pengguna. Express menyajikan `public` dan `dist`, sedangkan konfigurasi Nginx mengarahkan root web ke Next. | Checkout aplikasi pada host. PM2 menetapkan `cwd` `/var/www/rekapbaris`. | Asset aplikasi; bukan storage dokumen privat. [PM2 config](../../ecosystem.config.js#L1), [Express static mounts](../../backend/server.cjs#L7749), [Nginx](../../deploy/nginx/rekapbaris.conf#L410). |
| Poster event | Express menerima JPEG/PNG/WebP, menulis file unik ke `uploadPath`, lalu menyimpan URL `/uploads/<nama-file>` ke record Event. Skema juga mengizinkan URL HTTPS eksternal. | Binary: `UPLOAD_DIR` atau default `<projectRoot>/uploads`. Metadata: `Event.posterUrl`. | URL `/uploads/` dapat diakses melalui static mount publik. URL HTTPS eksternal tetap di-host pihak tujuan, bukan disimpan oleh aplikasi. [Upload poster](../../backend/server.cjs#L3157), [validasi URL poster](../../backend/event-schema.cjs#L4), [schema Event](../../prisma/schema.prisma#L147). |
| Foto produk/katalog | Endpoint foto produk menulis image ke `uploadPath` dan mengembalikan URL `/uploads/...`; field image juga menerima URL HTTPS. | Binary: `UPLOAD_DIR`. Metadata: `Product.imageUrl`/`CatalogEntry.imageUrl`. | Berkas lokal disajikan publik lewat `/uploads/`; URL HTTPS dimuat dari origin eksternal. [Upload image produk](../../backend/server.cjs#L3184), [validasi URL image](../../backend/server.cjs#L7698), [schema](../../prisma/schema.prisma#L477). |
| Foto profil akun umum | Endpoint Express `/api/profile/photo` menulis image ke `uploadPath` dan menyimpan `/uploads/...` pada `User.avatarUrl` dan `User.image`. | Binary: `UPLOAD_DIR`. Metadata: field user `avatarUrl`/`image`. | File hasil upload berada pada jalur publik `/uploads/`. [Upload foto profil umum](../../backend/server.cjs#L3225), [schema User](../../prisma/schema.prisma#L93). |
| Foto profil peserta | Endpoint khusus peserta menulis file ke `<PRIVATE_UPLOAD_DIR>/profile-photos/`, dengan permission file `0600`; URL metadata menunjuk endpoint API yang mensyaratkan sesi pemilik akun. | Binary: `PRIVATE_UPLOAD_DIR/profile-photos`; nama file berisi ID user dan UUID. Metadata URL di `User.image`/`avatarUrl`. | Privat melalui `/api/participant/profile/photo`; endpoint mengikat key ke profil user yang sedang login. [Upload dan baca foto peserta](../../backend/server.cjs#L3290). |
| Dokumen identitas pendaftaran akun | Multer memory storage menerima file; setelah validasi, Express menulis bytes ke `<PRIVATE_UPLOAD_DIR>/identity-documents/` dengan mode `0600`. | Metadata `User.identityDocumentKey`; lokasi binary privat. | Download melalui `GET /api/admin/users/:id/identity-document`, dibatasi staf. [Upload](../../backend/server.cjs#L523), [penulisan file](../../backend/server.cjs#L544), [akses staf](../../backend/server.cjs#L6458), [schema](../../prisma/schema.prisma#L93). |
| Bukti pembayaran pendaftaran | Upload multipart disimpan ke `<PRIVATE_UPLOAD_DIR>/registration-proofs/` dengan mode `0600`. | Metadata `EventRegistration.paymentProofKey`. | `GET /api/registrations/:id/payment-proof` memeriksa staf, pemilik event, atau izin EVENT_STAFF sebelum mengirim file. [Pendaftaran dan upload](../../backend/server.cjs#L3370), [akses bukti](../../backend/server.cjs#L3895), [schema](../../prisma/schema.prisma#L230). |
| Logo tim, dokumen pendukung, foto roster/personel | Upload multipart dan upload daftar ulang roster menulis ke `<PRIVATE_UPLOAD_DIR>/registration-rosters/`, mode `0600`. Key nama file disimpan pada record registration/member atau snapshot daftar ulang. | Metadata `teamLogoKey`, `supportingDocumentKey`, `RegistrationMember.photoKey`, snapshot roster. | Logo event yang sudah approved dilayani route publik khusus. Peserta membaca file registration sendiri; staf/organizer/authorized event staff membaca file lewat route admin. [Helper dan endpoint logo publik](../../backend/server.cjs#L3575), [upload roster](../../backend/server.cjs#L3652), [file peserta](../../backend/server.cjs#L3845), [foto member](../../backend/server.cjs#L3871), [file admin](../../backend/server.cjs#L6842), [schema](../../prisma/schema.prisma#L248). |
| Voice note koreksi Juri | Multer memory storage menerima audio, lalu Express menyimpan file ke `<PRIVATE_UPLOAD_DIR>/judge-voice-notes/` dengan mode `0600`. | Metadata `JudgeVoiceNote.fileKey`, MIME, waktu, dan `expiresAt`. | Akses audio melalui endpoint Juri atau peserta yang terautentikasi dan berhak. Cleanup source menghapus file dan metadata setelah kedaluwarsa (7 hari; dijalankan pada startup, berkala, dan saat daftar diminta). [Upload dan penyajian audio](../../backend/server.cjs#L2237), [helper cleanup](../../backend/judge-voice-notes.cjs#L30), [schema](../../prisma/schema.prisma#L458), [README](../../README.md#L609). |
| Stempel dan tanda tangan kuitansi | Multer memory storage menerima file JPEG/PNG dan menyimpan ke `<PRIVATE_UPLOAD_DIR>/event-receipts/`. | Metadata `Event.receiptStampKey`/`receiptSignatureKey`. | Tidak ditemukan route yang menyajikan file-file tersebut secara terpisah; PDF kuitansi membacanya dari disk lalu menanamkannya ke PDF. [Upload asset](../../backend/server.cjs#L7427), [pembuatan PDF](../../backend/server.cjs#L1213), [schema Event](../../prisma/schema.prisma#L147). |
| PDF kuitansi dan QR | Dibuat dari data DB dan asset kuitansi ketika diminta; PDF/QR dibuat di memori lalu dikirim sebagai response. | Tidak ditulis sebagai file persisten oleh endpoint yang diperiksa. | `GET /api/participant/registrations/:registrationId/receipt`, hanya pendaftaran milik peserta yang memenuhi kondisi endpoint. [Pembuatan dan pengiriman PDF](../../backend/server.cjs#L1213). |
| URL file eksternal | Poster, gambar katalog/produk, dan avatar/provider image dapat direpresentasikan sebagai URL eksternal pada metadata. | URL disimpan sebagai string, bukan file yang diunduh oleh handler upload tersebut. | Ketersediaan, privasi, dan lifecycle konten eksternal berada di luar kontrol filesystem aplikasi. [Validasi poster](../../backend/event-schema.cjs#L4), [validasi image produk](../../backend/server.cjs#L7698). |

## Endpoint upload, baca/download, dan penghapusan

Endpoint berikut adalah route backend yang ditemukan pada source; akses akhir tetap tunduk pada middleware dan pemeriksaan kepemilikan/role masing-masing.

| Operasi | Endpoint | Fungsi dan storage |
|---|---|---|
| Upload | `POST /api/participant/register` | Dokumen identitas ke area privat. |
| Upload | `PUT /api/events/:id/poster` | Poster event ke `UPLOAD_DIR`; menyimpan URL `/uploads/...`. |
| Upload | `POST /api/admin/products/image` | Gambar produk ke `UPLOAD_DIR`. |
| Upload | `POST /api/profile/photo` | Foto profil umum ke `UPLOAD_DIR`. |
| Upload | `POST /api/participant/profile/photo` | Foto profil peserta ke subfolder privat. |
| Upload | `POST /api/events/:id/register` | Bukti pembayaran, logo tim, dokumen pendukung, foto personel ke subfolder privat. |
| Upload | `POST /api/participant/registrations/:registrationId/roster` | Logo/dokumen/foto roster atau pengajuan daftar ulang ke subfolder privat. |
| Upload | `POST /api/juri/scoring/:eventId/:participantId` | Nilai Juri dan opsional voice note privat. |
| Upload | `POST /api/organizer/events/:eventId/receipt-assets` | Stempel/tanda tangan kuitansi ke subfolder privat. |
| Baca/download | `GET /uploads/<file>` | Static serving publik oleh Express; Nginx memproxy prefix `/uploads/` ke backend. |
| Baca/download | `GET /api/admin/users/:id/identity-document` | Dokumen identitas untuk staf. |
| Baca/download | `GET /api/registrations/:id/payment-proof` | Bukti pembayaran untuk staf, organizer pemilik event, atau EVENT_STAFF berizin. |
| Baca/download | `GET /api/events/:eventId/participants/:registrationId/logo` | Logo tim dari registration approved untuk tampilan publik. |
| Baca/download | `GET /api/participant/registrations/:registrationId/file/:kind` | Logo/dokumen milik pendaftaran peserta yang login. |
| Baca/download | `GET /api/participant/roster/:memberId/photo` | Foto personel yang terkait pendaftaran peserta yang login. |
| Baca/download | `GET /api/admin/registrations/:id/files/:key` | File pendaftaran untuk staf, organizer pemilik event, atau event staff dengan izin terkait. |
| Baca/download | `GET /api/juri/voice-notes/:noteId/audio`, `GET /api/participant/voice-notes/:noteId/audio` | Audio voice note dengan pemeriksaan role, assignment/kepemilikan, dan expiry. |
| Baca/download | `GET /api/account/profile/photo`, `GET /api/participant/profile/photo` | Route baca foto profil melalui pemeriksaan sesi dan metadata user. |
| Baca/download | `GET /api/participant/registrations/:registrationId/receipt` | Menghasilkan dan mengirim PDF; bukan file persisten. |
| Hapus | Tidak ditemukan endpoint `DELETE` khusus file/upload pada source yang diperiksa. | Penghapusan terjadi sebagai cleanup internal: file upload yang gagal disimpan ke DB dibuang pada beberapa jalur; file roster lama yang diganti dapat dihapus; voice note expired dihapus bersama metadata. Belum terlihat cleanup umum bagi poster/profil lama, bukti transfer, dokumen identitas, atau receipt assets. |

Next Route Handler terkait (misalnya upload registrasi, roster, profil, dan score/audio) meneruskan bytes ke endpoint Express dan meneruskan response file; tidak terlihat menulis salinan file ke disk Next. Handler yang ditemukan antara lain `app/api/participant/register/route.ts`, `app/api/participant/events/[eventId]/register/route.ts`, `app/api/participant/registrations/[registrationId]/roster/route.ts`, `app/api/juri/score/route.ts`, dan route audio/foto terkait. Vite mengarahkan API ke Express; proxy lokal mengarahkan `/uploads/` ke Express. Dengan demikian Express adalah lokasi persistence, bukan frontend yang menerima upload.

**Catatan kesesuaian path profil:** source memiliki dua jalur profil umum/peserta yang berbeda. `POST /api/profile/photo` menyimpan ke direktori publik, sedangkan `GET /api/account/profile/photo` membaca key berformat khusus dari `PRIVATE_UPLOAD_DIR/profile-photos/`. Route Next `app/api/account/profile/photo/route.ts` meneruskan POST ke route umum dan GET ke route account. Jalur peserta `POST/GET /api/participant/profile/photo` konsisten memakai subfolder privat. Ini merupakan perbedaan perilaku yang tampak pada source dan sebaiknya diverifikasi terhadap alur UI yang aktif; audit ini tidak mengubah atau menyimpulkan dampak runtime-nya.

## Path, PM2, Nginx, dan backup

- Source backend **tidak** memakai `process.cwd()` secara langsung untuk menghitung default upload root. Ia menghitung `projectRoot` dari `__dirname`; default kedua folder adalah path absolut di bawah root itu. Namun `path.resolve(process.env.UPLOAD_DIR || ...)` dan pasangan privat menyelesaikan override relatif terhadap working directory proses. PM2 menetapkan kedua app `cwd` ke `/var/www/rekapbaris`; jadi bila override tidak ada, path default berada di checkout tersebut. Override environment aktif dan mount filesystem aktual tidak diverifikasi.
- Config Nginx pada working tree mengarahkan `location ^~ /uploads/` ke upstream backend; tidak terlihat pemetaan publik `/private-uploads/`. Express hanya mendaftarkan static middleware untuk `/uploads`, `public`, dan `dist`; tidak ada static mount privat yang ditemukan. Proxy development memiliki prefix `/private-uploads/`, tetapi prefix itu sendiri bukan bukti adanya route Express untuk menyajikan isi folder privat.
- `deploy/backup/rekapbaris-backup.sh` dirancang membuat dump PostgreSQL dan archive kedua folder `uploads` serta `private-uploads`, dengan optional remote copy melalui rclone. Workflow deployment memanggil script backup sebelum deploy. README menjelaskan pemasangan cron dan optional remote. Ini membuktikan mekanisme/file konfigurasi backup tersedia di repository, bukan bahwa cron, rclone, off-site copy, retensi, atau pemulihan benar-benar aktif. Status operasional sesuai konteks dari peminta: backup otomatis tidak aktif; snapshot manual tersedia.
- Script backup menyimpan arsip lokal pada default `/var/backups/rekapbaris` sebelum remote copy opsional. Jika arsip hanya tinggal pada disk VPS yang sama, itu tidak melindungi dari kehilangan disk/host; efektivitas dan keamanan backup production tidak diperiksa.

## Fakta terverifikasi, inferensi, dan UNKNOWN

### Terverifikasi dari source/repository

- Upload backend memakai filesystem lokal (`node:fs/promises`) dan Multer memory storage atau Express raw body sebelum menulis file.
- Root upload publik/privat dapat dikonfigurasi dengan `UPLOAD_DIR`/`PRIVATE_UPLOAD_DIR`; default berasal dari root proyek.
- Banyak record DB menyimpan string URL/key yang merujuk file; binary tidak ditunjukkan sebagai kolom DB dalam model-model yang diperiksa.
- `/uploads/` bersifat static/publik; file privat dilayani melalui endpoint API, bukan static mount.
- Ada URL HTTPS eksternal untuk sebagian gambar; tidak ditemukan client/SDK object storage (S3-compatible, cloud storage, dan sejenisnya) pada pencarian source aplikasi.
- Ada cleanup terpilih, tetapi tidak ditemukan endpoint file-delete generik.
- Repository memiliki script backup dan workflow deployment yang memanggil backup. Keberadaan keduanya tidak membuktikan penjadwalan atau keberhasilan backup berkala.

### Inferensi berbatas

- Dengan konteks yang diberikan bahwa backend berjalan di VPS produksi dan tidak ada object storage terhubung, konfigurasi default menunjukkan file upload akan berada di filesystem disk VPS, kemungkinan di bawah `/var/www/rekapbaris/uploads` dan `/var/www/rekapbaris/private-uploads`.
- Ini tetap inferensi dari source + konteks peminta: override environment, symlink, bind mount, filesystem terpisah, atau perubahan konfigurasi aktual di VPS dapat mengubah lokasi fisik. Tidak ada inspeksi host untuk memastikannya.

### UNKNOWN / perlu verifikasi operator

- Path efektif, mount/volume, symlink, owner, mode, kapasitas, disk terpakai, filesystem durability, dan apakah `UPLOAD_DIR`/`PRIVATE_UPLOAD_DIR` dioverride pada PM2 production.
- Apakah backup otomatis/cron aktif, di mana salinan remote disimpan, enkripsi, retensi aktual, monitoring, serta hasil uji restore. Konteks peminta menyatakan backup otomatis tidak aktif; keadaan VPS tidak diperiksa secara independen.
- Ketersediaan dan konten aktual semua file yang direferensikan DB, serta file orphan yang tidak lagi direferensikan.
- Penggunaan runtime aktual masing-masing endpoint/route profil dan URL eksternal yang direferensikan oleh data.
- Provider/object storage eksternal yang mungkin disediakan di luar repository. Tidak ditemukannya SDK/source bukan bukti bahwa layanan tersebut tidak ada pada infrastruktur.

## Risiko migrasi ke VPS testing terpisah

1. **File tidak ikut ada di host baru.** Data clone/sintetis dapat memuat keys/URLs sementara bytes di `uploads/` atau subfolder `private-uploads/` tidak tersedia; hasilnya image hilang atau endpoint mengembalikan 404.
2. **Path dapat berubah saat working directory/config berubah.** Relative override ditafsirkan terhadap working directory proses, sementara default dibangun dari `__dirname`; path yang sama namanya tidak otomatis menunjuk volume yang sama.
3. **Paparan berbeda.** File di `/uploads/` memang dapat diakses publik. File privat hanya melalui API yang berotorisasi; salah konfigurasi proxy/static server dapat mengubah batas akses.
4. **Risiko berbagi atau menyentuh data production.** Menyalin konfigurasi environment, memakai symlink/mount yang sama, atau menjalankan testing dengan storage production berpotensi membocorkan/mengganti file. Endpoint upload menulis ke target yang dikonfigurasi.
5. **DB dan file tidak satu transaksi.** Key/path di database dan bytes di filesystem perlu dipasangkan; operasi gagal tertentu melakukan cleanup, tetapi tidak ada satu mekanisme generik yang menjamin konsistensi semua kategori.
6. **Lifecycle tidak seragam.** Voice note memiliki expiry/cleanup; roster lama tertentu dihapus saat replace. File upload lain tidak tampak memiliki retensi/penghapusan menyeluruh pada source yang diperiksa.
7. **Backup dan pemulihan perlu mencakup keduanya.** Restore DB tanpa direktori upload terkait meninggalkan referensi file yang rusak, sedangkan restore file saja dapat memulihkan data yang tidak direferensikan. Backup aktif dan restore tidak diuji dalam audit ini.

## Rekomendasi storage khusus testing

Rekomendasi ini hanya untuk desain test; tidak mengubah storage production, data, maupun business logic.

- Gunakan VPS/resource testing yang terpisah dan storage disk lokal khusus test. Atur `UPLOAD_DIR` serta `PRIVATE_UPLOAD_DIR` secara eksplisit ke direktori test yang berbeda; verifikasi path efektif terhadap konfigurasi PM2 test sebelum startup.
- Jangan mount, symlink, menyalin, atau menggunakan kembali `uploads/`, `private-uploads/`, credential, atau backup production. Jangan memulihkan dump/data/file produksi ke test. Gunakan record dan file sintetis yang dibuat khusus untuk test.
- Sediakan file fixture test sendiri untuk setiap alur upload dan download; pastikan metadata database test merujuk hanya pada key/URL yang memang tersedia di storage test. Gunakan URL gambar eksternal yang dikendalikan/diizinkan khusus test atau fixture lokal, bukan URL yang mengandalkan data production.
- Pertahankan `private-uploads` non-public; verifikasi route/proxy test tidak mengekspos prefix privat sebagai static content. Perlakukan `/uploads/` sebagai publik dan isi dengan fixture yang memang layak dipublikasikan.
- Untuk resource disposable, tetapkan owner, TTL/masa berlaku, batas kapasitas, kebijakan egress, dan prosedur penghapusan hanya terhadap direktori/resource test yang terkonfirmasi. Backup test hanya bila dibutuhkan, terpisah dari target dan credential production.
- Sebelum migrasi ke host test, verifikasi hasil upload, retrieval yang terotorisasi/tidak terotorisasi, expiry voice note, serta kasus DB menunjuk file yang hilang—semuanya hanya menggunakan data sintetis.

## Status Git dan kesimpulan Gate 1D

- **Sebelum audit:** branch `audit/master-repository`, HEAD `78801e3f8760a05be8b73da7f6cd8de622d6f84b`; worktree telah memiliki 42 modified, 67 deleted, dan 31 untracked. Perubahan tersebut dipertahankan.
- **Sesudah audit:** branch `audit/master-repository` dan HEAD `78801e3f8760a05be8b73da7f6cd8de622d6f84b` tetap sama. Ringkasan status tetap 42 modified, 67 deleted, dan 31 untracked; laporan berada di direktori `docs/audit/` yang sudah untracked sebelum audit (targeted status laporan: `?? docs/audit/ADMIN_EVENT_SUMMARY_GATE_1D_FILE_STORAGE_AUDIT.md`).
- Tidak ada operasi Git destruktif, runtime, VPS, database, file produksi, konfigurasi, source, maupun data yang diubah atau diakses.

**Kesimpulan:** mekanisme aplikasi yang terlihat menyimpan file upload pada filesystem lokal yang dapat diarahkan lewat environment; sebagian gambar juga dapat berupa URL HTTPS eksternal. Dengan konteks infrastruktur dari peminta, production kemungkinan menggunakan disk VPS lokal, tetapi path efektif dan persistence fisik di host belum diverifikasi. **Audit Gate 1D selesai pada tingkat repository; kesiapan migrasi/pengujian storage belum terverifikasi secara operasional** sampai operator mengonfirmasi path/mount aktif, akses publik/privat, backup/restore, dan storage test yang benar-benar terpisah. Tidak ada pemindahan atau perubahan storage production yang diusulkan.
