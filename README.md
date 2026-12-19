# Rekap Baris

## Pengenalan Platform Rekap Baris

Rekap Baris adalah platform pengelolaan perlombaan baris-berbaris, termasuk LKBB dan kegiatan Paskibra. Aplikasi menyatukan informasi event, pendaftaran tim, konfigurasi kriteria penilaian, penugasan juri, input skor, hasil, e-voting, e-ticketing, dan merchandise. Tujuannya adalah menghubungkan pekerjaan penyelenggara dan tim rekap dengan proses penilaian juri serta informasi yang dibutuhkan peserta dan pengunjung.

Ekosistemnya terdiri dari lima kelompok pengguna:

1. **Publik/tamu** dapat menelusuri event dan hasil, membeli vote atau tiket tanpa akun melalui alur publik, melihat merchandise, serta membuka halaman informasi.
2. **Admin** mengelola akun dan event secara lintas penyelenggara, menyusun konfigurasi penilaian dan peringkat, mengatur hasil serta fitur komersial, dan mengawasi data platform.
3. **Penyelenggara** mengelola event yang menjadi tanggung jawabnya, memproses pendaftaran, mengelola konfigurasi peserta lomba, dan memantau leaderboard serta transaksi event.
4. **Dewan Juri** melihat event/peserta yang ditugaskan kepadanya dan mengirimkan nilai berdasarkan format penilaian event.
5. **Peserta** mendaftar ke event, melengkapi data tim dan personel, memantau status pendaftaran, serta melihat riwayat hasil dan penilaian yang tersedia.

Data utama berada di PostgreSQL dan dimodelkan dengan Prisma. Model `Event` menghubungkan jadwal dan konfigurasi event dengan pendaftaran, peserta, penugasan juri, dan skor. Data yang dikelola di dashboard menjadi sumber bagi tampilan hasil dan portal terkait. Express menyediakan API operasional yang digunakan antarmuka React/Vite; Next.js menyediakan route publik serta portal Peserta dan Juri. Implementasi mempunyai beberapa permukaan UI yang berdampingan: navigasi publik dan dashboard Vite, serta route Next.js. Halaman yang namanya serupa tidak selalu memakai komponen atau sumber data yang sama; rincian perbedaan yang diketahui disebutkan pada bagian terkait.

## Halaman Publik dan Pengunjung

### Navigasi publik pada aplikasi Vite

Navigasi utama yang didefinisikan di aplikasi publik berisi **Home**, **Event**, **Result**, **E-Voting**, **E-Ticketing**, **Merch**, dan **Tentang**. Kontrol akun berubah mengikuti sesi: pengunjung dapat masuk atau mendaftar; akun yang sudah masuk memperoleh akses ke dashboard sesuai role dan kontrol keluar. Halaman-halaman ini tidak semuanya memakai mekanisme data atau interaksi yang identik dengan route Next.js bernama serupa.

#### Home — `/`

- **Tampilan:** halaman beranda dibangun dari bagian hero dan bagian promosi/penjelas platform. Aset hero, judul, deskripsi, serta tombol ajakan mengarahkan pengunjung untuk menjelajah event atau fitur yang ditautkan.
- **Alur:** pengunjung membuka beranda, membaca pengenalan, lalu menggunakan navigasi atau tombol hero untuk menuju halaman yang tersedia.
- **Elemen interaktif:** navigasi utama dan tombol ajakan pada hero. Tombol akun membuka alur login/registrasi atau area dashboard sesuai status sesi.
- **Batasan:** beranda bukan tempat menginput nilai atau mengelola pendaftaran; tindakan operasional memerlukan role yang sesuai.

#### Event — tab `events`; route Next.js `/events`

- **Tujuan:** menampilkan informasi event agar pengunjung dapat menemukan kompetisi.
- **Tampilan:** daftar kartu event memuat informasi ringkas seperti poster/gambar, nama, lokasi atau jadwal, kategori/tingkatan dan status ketersediaan yang tersedia pada datanya.
- **Alur di aplikasi Vite:** tab Event menggunakan data event dari API. Pengunjung menelusuri daftar dan informasi ringkas yang ditampilkan; pendaftaran serta verifikasi dilanjutkan melalui akun dan alur role Peserta/Penyelenggara.
- **Route Next.js:** `/events` merupakan halaman mandiri dengan data contoh statis; tombol detail pada halaman itu tidak menjalankan alur detail/pengajuan pendaftaran yang terhubung ke API. Jangan menganggap halaman tersebut sebagai dashboard pendaftaran.
- **Kartu/tombol:** kartu menyajikan ringkasan event; kontrol detail yang tampak pada route mandiri tidak menjamin navigasi atau transaksi lanjutan.

#### Result — tab `results`; route hasil publik

- **Tujuan:** melihat klasemen/leaderboard atau pengumuman hasil suatu event.
- **Alur:** pilih event, pilih tingkatan yang tersedia, kemudian pilih tampilan leaderboard atau pengumuman. Daftar hasil mengambil data skor/ranking event; kategori leaderboard dibentuk dari kategori yang dikembalikan data, bukan daftar kategori tetap. Tampilan hasil diperbarui berkala oleh halaman.
- **Leaderboard:** baris/kartu ranking mengurutkan peserta berdasarkan skor pada kategori aktif atau total. Informasi peserta dan angka skor mengikuti data hasil yang tersedia untuk event dan tingkatan.
- **Pengumuman:** tabel hasil menampilkan nomor, nama sekolah/tim, total nilai, dan nomor kejuaraan. Tombol cetak/PDF tersedia pada hasil yang telah dipublikasikan.
- **Status dan aksi:** bila hasil atau kategori belum tersedia, halaman menampilkan keadaan kosong/informasi yang sesuai, bukan skor buatan. Pengunjung hanya membaca hasil; perubahan skor dilakukan melalui proses admin/juri.

#### E-Voting — tab `voting`; route Next.js `/e-voting`

- **Alur tamu:** pilih event aktif, pilih tingkatan, lihat peserta yang dikonfigurasi untuk event/tingkatan tersebut, lalu pilih **Beri Vote**. Form meminta jumlah vote dan data pemilih yang diperlukan; akun tidak diwajibkan.
- **Kartu peserta:** menampilkan nomor tampil, logo/gambar tim bila tersedia, badge tingkatan, nama sekolah/tim, perolehan vote, dan tombol aksi. Urutan perolehan ditampilkan dari nilai tertinggi ke terendah.
- **Checkout:** halaman meneruskan pesanan ke API publik. Backend menghitung jumlah vote dikalikan harga per vote yang tersimpan di server; nilai harga dari browser bukan sumber kebenaran. Pembayaran menggunakan integrasi Midtrans Snap pada alur yang tersedia. Status konfirmasi membedakan pembayaran berhasil, menunggu, gagal, atau dialog pembayaran ditutup.
- **Batas voting:** jadwal penutupan dapat ditetapkan berbeda untuk setiap tingkatan. Halaman menampilkan hasil setelah batas tingkatannya tercapai; Express memeriksa ulang jadwal dan status terlaksana sebelum membuat transaksi vote.
- **Pemisahan route:** pemilihan event dan tingkatan merupakan alur E-Voting tersendiri, bukan tautan ke detail `/events`; tidak ada pemeriksaan login untuk memulai pembelian.

#### E-Ticketing — tab `tickets`; route Next.js `/e-tiketing`

- **Alur tamu:** pilih event, pilih tingkatan, lalu pilih peserta/tim pada bagian **Pilih Untuk Tonton Siapa**. Isi kategori/jadwal tiket yang ditawarkan, jumlah tiket, nama pembeli, dan nomor WhatsApp untuk proses e-ticket; akun tidak diwajibkan.
- **Kartu peserta dan tiket:** kartu peserta menampilkan identitas tampil dan tingkatan yang tersedia. Rincian pembelian menampilkan pilihan tiket, jumlah, harga, dan ringkasan nominal.
- **Checkout:** harga per tiket dan total dihitung/divalidasi oleh API menggunakan konfigurasi server. Pembayaran publik menggunakan alur Midtrans Snap. Setelah konfirmasi pembayaran, informasi e-ticket/QR atau barcode disiapkan/dikirim melalui alur notifikasi yang dikonfigurasi.
- **Kategori dan pemindaian:** event dapat memiliki beberapa kategori dengan harga/kuota masing-masing. QR tiket berisi token unik, berlaku pada tanggal jadwal tiket di WIB, dan endpoint `POST /api/scan/ticket` menandai pemindaian pertama sebagai terpakai.
- **Pemisahan route:** halaman ini mempunyai pemilihan event/tingkatan dan checkout tiket tersendiri; kartu event tidak diarahkan ke proses pendaftaran `/events`.
- **Route bernama mirip:** `/e-ticketing` dan `/ticketing` juga terdapat pada aplikasi Next.js. Keduanya tidak boleh diasumsikan identik dengan `/e-tiketing`; route `/e-tiketing` adalah ejaan yang dipakai tautan/fitur E-Tiketing yang dibahas di atas.

#### Merch — tab `merch`; route Next.js `/merch`

- **Tujuan:** memperlihatkan produk merchandise dan opsi pembelian yang tersedia.
- **Tampilan:** route Next.js menyediakan kartu-kartu produk contoh dengan informasi produk, gambar, dan harga.
- **Kontrol:** tombol pada kartu memulai interaksi produk/pemesanan yang tersedia pada halaman. Untuk pesanan merchandise, model data menyediakan pesanan, item, dan pembayaran; alur pembayaran yang tersedia menggunakan Midtrans.
- **Batasan data:** katalog route `/merch` memuat produk contoh statis, bukan katalog dinamis yang dapat dianggap sinkron dengan konfigurasi dashboard. Kolom pencarian pada halaman tersebut memiliki pemanggilan `toLower()` yang tidak valid di JavaScript; karena itu jangan mengandalkan pencarian tersebut sebagai fitur yang berfungsi.

#### Tentang — tab `about`; route Next.js `/tentang`

- **Tujuan dan tampilan:** menyajikan informasi tentang Rekap Baris. Halaman ini bersifat informatif, bukan formulir pengelolaan event atau transaksi.
- **Interaksi:** navigasi publik mengantar pengunjung ke halaman; tombol kontak/sosial yang ditampilkan mengikuti tautan yang ditentukan komponen.

#### Masuk dan pendaftaran akun — `/login`, `/register`, serta modal autentikasi

- **Masuk:** form meminta kredensial akun dan mengirimkannya ke mekanisme autentikasi aplikasi. Role yang berhasil dikenali menentukan halaman/dashboard tujuan.
- **Daftar:** form registrasi mengumpulkan identitas dan informasi akun yang diperlukan. Akun dengan status yang menunggu verifikasi tidak otomatis memperoleh akses role terproteksi.
- **Modal SPA:** `AuthModal` menyediakan tampilan autentikasi yang dapat dipakai dari aplikasi Vite; mode login/registrasi dan tombol penutup mengatur perpindahan/penutupan modal.
- **Proteksi:** route portal Peserta dan Juri memeriksa sesi serta role. Guest checkout E-Voting dan E-Ticketing merupakan pengecualian dan dapat dimulai tanpa akun.

## Akun Admin

### Navigasi dan cakupan akses

Dashboard operasional di `src/App.jsx` menggunakan navigasi tab. Menu yang ditampilkan untuk staf mencakup **Dashboard**, **Pendaftaran**, **Konfigurasi Nilai**, **Konfigurasi Peserta Lomba**, **Edit Nilai & Penalti**, **Leaderboard**, **Konfigurasi Peringkat**, **Konfigurasi Pengumuman**, **Manajemen Akun**, **Manajemen Event**, **Konfigurasi E-Voting**, **Konfigurasi E-Tiketing**, dan **Merchandise**. Admin memiliki kewenangan konfigurasi harga E-Voting dan E-Tiketing; hal ini dibatasi di UI dan API. Beberapa panel seperti Ringkasan Per Event dan Payments mempunyai komponen/cabang tampilan tetapi bukan item sidebar utama.

### Dashboard

- **Tampilan:** kartu metrik meringkas jumlah event dan aktivitas pendaftaran/penilaian/voting yang tersedia. Panel tindakan menyorot akun yang menunggu verifikasi dan menyediakan tautan ke Manajemen Akun.
- **Alur:** buka dashboard, tinjau angka ringkasan, lalu gunakan tautan/side navigation untuk menangani akun atau membuka modul event, nilai, hasil, dan transaksi.
- **Interaksi:** kartu metrik bersifat ringkasan; tombol **Buka Manajemen Akun** berpindah ke menu verifikasi akun.

### Pendaftaran

- **Fungsi:** meninjau pendaftaran event dan status tim/peserta.
- **Tampilan dan alur:** pilih event atau filter yang tersedia, tinjau baris/kartu pendaftaran dan informasi peserta/berkas, lalu ubah status melalui kontrol verifikasi yang disediakan.
- **Status:** data menampilkan status seperti menunggu, disetujui/terdaftar, ditolak, atau aktif sesuai status record. Perubahan status memengaruhi kelanjutan alur peserta dan daftar peserta event.
- **Interaksi:** buka rincian pendaftaran/berkas, setujui atau tolak sesuai hak akses; keputusan ditulis melalui API. Form pendaftaran awal peserta sendiri berada di portal peserta.

### Konfigurasi Nilai

- **Fungsi:** membentuk struktur penilaian event yang menjadi sumber format untuk penugasan dan pengisian nilai juri.
- **Alur wizard:** pilih event dan tingkatan/jadwal; atur kategori/aspek dan item kriteria; atur rentang, bobot atau komponen nilai; tetapkan pengurang/penalti dan formula; tentukan aturan tie-break; tetapkan juri; periksa preview; lalu terapkan/simpan konfigurasi.
- **Panel/tombol:** pemilih tahap (stepper), kontrol tambah/edit/hapus kategori atau kriteria, pengaturan penalti/formula, pemilihan juri, preview, serta tombol kembali/lanjut/simpan atau terapkan. Field nilai dan bobot menjadi basis hitung, bukan kategori statis di halaman hasil.
- **Dampak:** konfigurasi event/tingkatan tersebut menentukan bentuk input penilaian dan kategori yang dapat ditampilkan di leaderboard.

### Konfigurasi Peserta Lomba

- **Fungsi:** mengelola daftar peserta/nomor tampil yang digunakan pada kebutuhan lomba dan fitur publik terkait.
- **Tampilan/alur:** pilih event dan tingkatan; lihat daftar peserta yang terhubung dengan pendaftaran; kelola identitas tim, sekolah, nomor tampil, logo, dan data peserta yang tersedia; simpan perubahan.
- **Tabel/kartu:** menampilkan identitas peserta/tim, tingkatan, nomor tampil serta status/data yang berkaitan. Data ini juga menjadi acuan daftar peserta E-Voting dan E-Tiketing.
- **Aksi:** kontrol konfigurasi peserta memungkinkan pengelolaan record; perubahan mengikuti validasi endpoint dan event yang dipilih.

### Edit Nilai & Penalti

- **Fungsi:** meninjau dan mengoreksi nilai/penalti yang sudah tercatat.
- **Alur:** tentukan event, tingkatan, kategori, dan peserta; baca nilai juri; ubah bagian yang diizinkan; simpan koreksi agar rekap dihitung kembali.
- **Interaksi:** filter pemilihan event/peserta, panel atau tabel skor, input koreksi dan pengurang, serta tombol simpan. Riwayat dan perubahan mengikuti API; ini berbeda dari pengiriman skor oleh juri.

### Leaderboard

- **Fungsi:** melihat rekap nilai peserta dan peringkat.
- **Tampilan:** pemilih event/tingkatan dan tab kategori yang dibentuk dari konfigurasi/data hasil; tabel/kartu menampilkan urutan peserta dan skor kategori maupun total.
- **Alur:** pilih event dan tingkatan, pilih **TOTAL NILAI** atau kategori yang tersedia, lalu tinjau ranking dari skor tertinggi ke terendah.
- **Aksi:** filter dan tab mengubah data yang ditampilkan. Sumber hitung meliputi kategori, bobot, formula dan pengurang yang dikonfigurasi; kategori tidak di-hardcode sebagai daftar universal.

### Konfigurasi Peringkat

- **Fungsi:** mengelola kriteria/format peringkat dan tie-break event.
- **Alur dan kontrol:** pilih event, tinjau aturan peringkat, atur parameter/rules yang ditampilkan, preview, kemudian simpan/terapkan. Panel memakai konfigurasi penilaian/ranking, bukan pengiriman skor.

### Konfigurasi Pengumuman

- **Fungsi:** menyiapkan dan mengendalikan publikasi hasil/pengumuman.
- **Alur:** pilih event/tingkatan, tinjau hasil dan nomor kejuaraan, atur/pastikan data pengumuman, lalu ubah status publikasi melalui kontrol yang tersedia.
- **Tampilan:** tabel ringkasan peserta, total nilai, dan nomor urut kejuaraan. Pengunjung hanya dapat mencetak/membaca hasil yang sudah dipublikasikan.

### Manajemen Akun

- **Fungsi:** meninjau akun peserta, penyelenggara, juri, dan role lain serta status verifikasinya.
- **Tampilan:** tabel akun dengan filter kategori/role dan status, pencarian bila tersedia, badge status dan tindakan sesuai role.
- **Alur:** pilih/filter akun, buka rincian identitas atau dokumen, verifikasi/terima atau tolak (sertakan alasan bila form memintanya), kemudian simpan keputusan. Penghapusan tersedia dengan pembatasan/kondisi tertentu.
- **Form/dialog:** form pembuatan akun mengumpulkan identitas/login dan role; dialog detail menampilkan dokumen/status; dialog keputusan memuat pilihan status dan alasan penolakan. Tombol simpan/kirim menulis perubahan melalui API.

### Manajemen Event

- **Fungsi:** mengelola event lintas penyelenggara dan status publikasinya.
- **Tampilan:** daftar/tabel event dengan identitas, pemilik, jadwal, tingkatan/kategori, kuota/status, dan kontrol tindakan.
- **Alur:** tambah atau buka event, isi/ubah detail, tinjau informasi penyelenggara, poster, jadwal, tingkatan, kuota, aturan dan biaya yang tersedia, lalu simpan atau ubah status sesuai kewenangan.
- **Dialog/form:** form event berisi identitas dan deskripsi, kontak, poster, jadwal, tingkatan/kategori, kuota, aturan, serta biaya pendaftaran. Tombol tambah/edit/simpan dan aksi status menjalankan operasi API.

### Konfigurasi E-Voting

- **Fungsi:** memilih event dan tingkatan, mengatur nominasi peserta, serta menetapkan harga per vote oleh Admin.
- **Tampilan/alur:** pilih kartu event, pilih tingkatan, lalu tinjau/kelola daftar peserta yang bersumber dari Konfigurasi Peserta Lomba. Tabel/kartu menampilkan peserta dan status nominasi yang tersedia.
- **Pengaturan:** tombol **Pengaturan E-Voting** membuka form/modal harga per vote. Simpan memperbarui konfigurasi yang digunakan API saat menghitung total pesanan publik.
- **Penutupan:** jadwal per tingkatan tersimpan pada `EventTier.votingClosedAt`; `Event.votingClosedAt` tetap menjadi batas global/fallback. Transaksi memvalidasi ulang batas tingkat yang dipilih.
- **Hak akses:** hanya Admin yang memperoleh kontrol harga; UI menyembunyikan kontrol tersebut dari Penyelenggara dan API menolak akses konfigurasi harga oleh role yang tidak berwenang.

### Konfigurasi E-Tiketing

- **Fungsi:** memilih event/tingkatan dan memantau daftar peserta serta penjualan tiket; Admin menetapkan harga dan kuota.
- **Tampilan/alur:** pilih event, pilih tingkatan, lalu periksa peserta dan rekap tiket sesuai konfigurasi peserta lomba.
- **Pengaturan:** tombol **Pengaturan E-Tiketing** membuka pengaturan harga per tiket dan kuota. Backend menggunakan konfigurasi server untuk validasi total.
- **Kategori:** kategori tiket disimpan pada `TicketCategory` per event. QR daftar ulang yang terbit saat verifikasi dapat dicek melalui `POST /api/scan/re-registration`.
- **Hak akses:** pengaturan harga/kuota hanya tersedia bagi Admin dan dilindungi di API; Penyelenggara dapat melihat data yang diizinkan untuk eventnya.

### Merchandise

- **Fungsi:** pengelolaan produk dan pesanan merchandise dari dashboard.
- **Tampilan:** daftar produk/pesanan dengan informasi yang tersedia pada model produk, varian, order, item, dan pembayaran.
- **Alur:** tinjau produk atau pesanan, lakukan tindakan pengelolaan yang disediakan pada panel, dan ikuti status pesanan/pembayaran. Persetujuan/pembayaran order mengikuti implementasi modul, bukan form katalog statis route publik.

### Ringkasan Per Event dan Payments

Komponen Ringkasan Per Event merangkum peserta, leaderboard, penjualan tiket, dan aktivitas voting untuk event yang dipilih. Panel Payments menampilkan data pembayaran yang tersedia. Keduanya merupakan cabang/panel aplikasi, bukan item utama sidebar yang ditampilkan pada daftar navigasi Admin di atas.

## Akun Penyelenggara / Organizer

### Navigasi dan hak akses

Sidebar Penyelenggara menyediakan **Dashboard**, **Pendaftaran**, **Konfigurasi Peserta Lomba**, **Leaderboard**, **Manajemen Event**, **Konfigurasi E-Voting**, **Konfigurasi E-Tiketing**, **Ajukan Event**, **Profil**, dan **Keluar**. API membatasi akses event berdasarkan kepemilikan/relasi penyelenggara. Penyelenggara tidak memiliki hak menetapkan harga per vote atau tiket; kontrol harga Admin disembunyikan dan endpoint konfigurasi menolak role ini.

### Dashboard Penyelenggara

- **Tampilan:** ringkasan aktivitas dan event yang dapat diakses penyelenggara, dengan navigasi ke pekerjaan yang perlu ditindaklanjuti.
- **Alur:** masuk, pilih event/pekerjaan, lanjut ke pendaftaran, daftar peserta atau hasil.
- **Interaksi:** kartu ringkasan dan tombol navigasi mengarahkan ke menu terkait, dengan cakupan data dibatasi pada event milik penyelenggara.

### Pendaftaran

- **Fungsi:** memeriksa pengajuan tim/peserta pada event yang dikelola.
- **Alur:** pilih event, tinjau daftar pendaftar dan status, buka detail/berkas, kemudian verifikasi atau tolak pendaftaran sesuai kontrol yang disediakan.
- **Elemen:** filter event/status, badge status, data tim/kontak, rincian dokumen dan tombol keputusan. Perubahan status menentukan apakah tim dapat melanjutkan kelengkapan data.

### Konfigurasi Peserta Lomba

- **Fungsi:** menata daftar tim yang telah diverifikasi sebagai peserta lomba, termasuk data peserta yang digunakan pada proses lomba.
- **Alur:** pilih event dan tingkatan, tinjau tim, atur peserta/nomor tampil dan identitas yang tersedia, lalu simpan.
- **Keterhubungan:** daftar tersebut menjadi sumber tampilan peserta pada leaderboard, E-Voting, dan E-Tiketing. Penyelenggara hanya mengubah event yang menjadi kewenangannya.

### Leaderboard

- **Fungsi:** memantau hasil penilaian event.
- **Alur:** pilih event dan tingkatan, pilih tab **TOTAL NILAI** atau kategori yang tersedia, lalu tinjau urutan peserta dan skor.
- **Perhitungan:** tab kategori mengikuti konfigurasi nilai/data skor aktual event. Nilai total dan kategori mengikuti bobot, formula serta komponen pengurang yang dikonfigurasi; hasil diurutkan berdasarkan skor.

### Manajemen Event

- **Fungsi:** membuat dan mengubah informasi event milik penyelenggara.
- **Form:** mencakup identitas/deskripsi dan kontak, poster, jadwal, tingkatan, kuota, aturan, dan biaya pendaftaran sesuai field yang tersedia.
- **Alur:** buka daftar event, tambah atau edit event, lengkapi form, lalu simpan dan pantau status pengajuan/publikasi. Event tetap tunduk pada kontrol aktivasi/peninjauan Admin.
- **Interaksi:** tombol tambah, edit, simpan, dan kontrol status menjalankan perubahan melalui API dengan pengecekan kepemilikan.

### Konfigurasi E-Voting

- **Fungsi:** memeriksa dan mengelola nominasi peserta untuk event/tingkatan yang dimiliki.
- **Alur:** pilih event, pilih tingkatan, lalu tinjau/atur peserta voting dari daftar Konfigurasi Peserta Lomba.
- **Batasan:** pengaturan harga per vote hanya untuk Admin; penyelenggara tidak melihat tombol tersebut dan tidak dapat mengakses endpoint perubahan harga.

### Konfigurasi E-Tiketing

- **Fungsi:** memantau peserta terkait dan rekap tiket event/tingkatan yang dikelola.
- **Alur:** pilih event, pilih tingkatan, lalu tinjau daftar peserta serta data penjualan yang tersedia.
- **Batasan:** harga dan kuota tiket diatur Admin. Penyelenggara tidak mendapat kontrol harga/kuota Admin dan API membatasi operasinya.

### Ajukan Event

- **Fungsi:** mengirim informasi event untuk ditinjau/diaktifkan.
- **Alur:** isi form event dengan identitas, kontak, poster, jadwal, tingkatan, kuota, aturan dan biaya yang diminta; kirim; lalu pantau status pada Manajemen Event.
- **Aksi:** tombol kirim menyimpan pengajuan melalui API; status pengajuan menentukan ketersediaan pengelolaan/publikasi berikutnya.

### Profil dan Keluar

- **Profil:** menampilkan atau mengubah informasi profil penyelenggara melalui field yang tersedia pada halaman.
- **Keluar:** mengakhiri sesi dan mengembalikan pengguna ke area publik/login.

## Akun Dewan Juri

### Route, autentikasi, dan menu kerja

Portal Next.js menyediakan `/juri/dashboard` dan `/juri/scoring/[eventId]/[participantId]`. Halaman kerja memerlukan sesi dengan role `DEWAN_JURI`; data event/peserta yang dapat dibuka mengikuti penugasan juri. Aplikasi Vite juga mempunyai cabang dashboard Juri, sehingga permukaan yang terlihat dapat berbeda, tetapi keduanya ditujukan untuk input/rekap penilaian.

### Dashboard Juri

- **Tampilan:** banner identitas akun dan daftar event atau peserta yang ditugaskan. Kartu/baris event menyediakan informasi ringkas dan status pekerjaan.
- **Alur:** login, pilih event yang ditugaskan, pilih tingkatan/peserta atau nomor tampil, kemudian buka form penilaian.
- **Kontrol:** pilihan event/peserta dan tombol untuk memulai/melanjutkan penilaian; data di luar penugasan tidak menjadi pilihan yang dapat dinilai.

### Form Penilaian

- **Tampilan:** identitas peserta/event, kategori/aspek dari konfigurasi, rentang nilai atau bobot kriteria, input skor dan area alasan untuk nilai nol jika diminta.
- **Alur:** pilih peserta, isi skor untuk aspek yang tampil, tinjau isian, simpan draft lokal bila belum siap, lalu kirim melalui konfirmasi. Pengiriman mengirim skor ke API untuk disimpan sebagai penilaian.
- **Perhitungan:** tampilan mengikuti format/kriteria event; bukan form dengan daftar kategori tetap. Bobot dan formula dikonfigurasi Admin. Form juri yang diperiksa tidak menyediakan input penalti tersendiri.
- **Tombol:** pemilih peserta/aspek, input nilai, simpan draft, dan tombol kirim/kunci yang tersedia. Nilai dapat diperbarui sesuai status dan aturan penugasan.
- **Modal/konfirmasi:** pengiriman meminta konfirmasi agar juri meninjau nilai sebelum submit; hasilnya ditampilkan sebagai status penyimpanan/pengiriman.

### Penilaian yang dibaca peserta

Riwayat/halaman assessment peserta dapat menampilkan rincian nilai juri untuk pendaftaran terkait, termasuk tampilan baca-saja. Ini bukan menu untuk mengubah nilai juri.

## Akun Peserta

### Route, autentikasi, dan menu

Portal Next.js menyediakan `/peserta/dashboard`, `/peserta/events`, `/peserta/registrations`, `/peserta/history`, dan `/peserta/profile`. Route ini memerlukan akun Peserta yang memenuhi status verifikasi. Menu portal meliputi **Dashboard**, **Daftar Event**, **Pendaftaran**, **Riwayat Nilai**, **Profil**, dan **Logout**.

### Dashboard Peserta

- **Tampilan:** ringkasan akun, pendaftaran/event, dan status yang relevan.
- **Alur:** masuk, lihat status pendaftaran, lalu lanjut ke daftar event, kelengkapan data pendaftaran, riwayat nilai, atau profil.
- **Interaksi:** kartu ringkasan dan tautan ke menu terkait; tindakan dibatasi pada data peserta yang sedang login.

### Daftar Event — `/peserta/events`

- **Tampilan:** daftar event yang dapat dijelajahi dengan kartu informasi seperti nama, jadwal, tingkatan, status dan biaya yang tersedia.
- **Alur:** pilih event, tinjau ketentuan, mulai form pendaftaran, lalu pantau hasilnya pada menu Pendaftaran.
- **Kontrol:** filter/pencarian dan tombol untuk membuka atau mendaftar event tersedia sesuai implementasi halaman; event yang tidak memenuhi kondisi pendaftaran tidak dapat dilanjutkan.

### Pendaftaran — `/peserta/registrations`

- **Fungsi:** mengelola pendaftaran tim dan detail roster untuk event.
- **Alur pendaftaran:** pilih event/tingkatan, isi informasi tim dan peserta, lengkapi data wajib, lampirkan bukti transfer bila event berbayar, kemudian kirim untuk ditinjau penyelenggara.
- **Tim dan personel:** form mendukung sampai dengan 10 tim. Data roster/personel dapat diperbarui melalui editor setelah pendaftaran disetujui.
- **Status:** daftar menampilkan pendaftaran dan badge status seperti menunggu, disetujui/terdaftar, atau ditolak; status menentukan tindakan lanjutan.
- **Modal/aksi:** detail pendaftaran dan kontrol **Daftar Ulang & Data Personil** membuka editor roster hanya setelah persetujuan. Bukti pendaftaran menyediakan dialog cetak/PDF.
- **Batasan:** editor roster bukan sistem check-in kehadiran lomba. Tidak ada dasar untuk menyebutnya sebagai check-in/daftar ulang kehadiran.

### Riwayat Nilai — `/peserta/history`

- **Fungsi:** membaca nilai dan hasil terkait event yang diikuti.
- **Tampilan:** ringkasan skor dan status hasil; rincian penilaian mengikuti data yang dipublikasikan/tersedia.
- **Alur:** pilih event atau pendaftaran, buka rincian untuk melihat skor kategori/total dan assessment yang dapat diakses.
- **Interaksi:** kartu/baris ringkasan dan tombol detail membuka tampilan baca-saja; peserta tidak mengubah skor.

### Profil — `/peserta/profile`

- **Fungsi:** melihat atau memperbarui identitas dan informasi akun peserta.
- **Tampilan dan aksi:** form profil mengisi data akun yang diizinkan, tombol simpan mengirim perubahan, dan kontrol logout mengakhiri sesi.

### Rincian assessment juri peserta

Route `/peserta/assessment-history/[eventSlug]/[registrationId]` menampilkan riwayat assessment untuk pendaftaran. Route turunannya `/judge` menyediakan rincian penilaian juri yang relevan dalam mode baca-saja. Konten yang dapat dilihat bergantung pada data serta status publikasi/akses yang dikembalikan API.

## Ringkasan Model Data

Skema Prisma memuat model akun dan sesi (`User`, `Account`, `Session`, `VerificationToken`); event dan pendaftaran (`Event`, `EventRegistration`, `RegistrationMember`, `EventSchedule`); konfigurasi/penilaian (`ScoringCriterion`, `ScoringFormat`, `JudgeAssignment`, `CompetitionScore`, `Participant`, `Score`); serta pembayaran dan produk (`Payment`, `Ticket`, `Product`, `ProductVariant`, `MerchOrder`, `Order`, `OrderItem`, `Transaction`, `Merchandise`). Relasi model dan validasi API menentukan data mana yang dapat dibaca/diubah untuk tiap event dan role.

## Gaya Visual dan Ukuran Komponen

Antarmuka tidak memakai satu ukuran tetap untuk semua tombol atau kartu. Aplikasi Vite memakai stylesheet khusus `src/styles.css` (dengan direktif Tailwind) dan beberapa komponen React; portal Next.js memakai Tailwind utility class serta token dan aturan komponen di `app/globals.css`. Ikon antarmuka berasal dari `lucide-react`. Ukuran kartu selain yang disebut eksplisit di bawah ditentukan oleh isi dan breakpoint layar, bukan ukuran universal.

### Warna dan latar

- **Tema terang:** latar halaman menggunakan warna biru-putih pucat (`#f5faff` pada Vite; token `brand-bg` biru-abu muda pada Next.js), permukaan/kartu umumnya putih, teks biru tua, garis tepi abu-biru, dan warna aksen biru.
- **Tema gelap:** token latar dan permukaan berubah ke biru navy/abu gelap, teks menjadi terang, dan garis tepi ikut menyesuaikan. Mode gelap tersedia melalui token tema pada stylesheet; pemakaian aktual bergantung pada halaman/komponen.
- **Aksen:** nama token `brand-gold` masih digunakan di beberapa tempat, tetapi nilainya saat ini cyan/toska (`#00a6c6` di tema terang dan `#2dbfd6` di tema gelap), bukan emas literal. Bagian tertentu seperti aksen ikon Juri dapat memakai warna emas tersendiri.
- **Latar dekoratif:** hero Home Vite menggunakan gradien radial cyan dan gradien vertikal di atas warna tema, ditambah pola titik/garis diagonal dengan opasitas rendah. Portal Next.js menyediakan kelas `.bg-batik-pattern` dengan pola radial dan diagonal berulang pada grid 30 px dan 24 px. Ini adalah dekorasi latar, bukan gambar latar tunggal yang digunakan semua halaman.

### Tombol

- **Tombol Vite umum (`.button`):** `inline-flex`, tinggi minimum **42 px**, padding horizontal **17 px**, jarak ikon-teks **9 px**, radius **9 px**, font **12,8 px**, tebal 700. Tombol utama berwarna biru dengan bayangan; tombol outline memakai permukaan putih dan garis tepi; tombol quiet transparan.
- **Varian ukuran Vite:** `.button-small` tinggi minimum **33 px**, padding horizontal **11 px**, font **11,8 px**; `.button-large` tinggi minimum **52 px**, padding horizontal **20 px**, font **13,9 px**, radius **11 px**.
- **Aksi kartu peserta:** tombol vote/tiket memiliki tinggi minimum **40 px**, padding horizontal **15 px**, radius **8 px**, font **11 px**, dan gradien biru; aksi publik vote/tiket memakai gradien hijau.
- **Komponen Next.js `ActionButton`:** menggunakan kelas Tailwind; tinggi minimum **44 px** (`min-h-11`), padding horizontal **16 px** (`px-4`), radius **6 px** (`rounded-md`), font **14 px** (`text-sm`). Variannya `primary`, `gold`, `secondary`, dan `quiet`; saat loading tombol nonaktif dan menampilkan ikon putar dari Lucide.
- **Tombol Juri:** tombol mulai Juri memiliki tinggi minimum **46 px** dan padding horizontal **20 px**. Tombol lain dapat memiliki ukuran yang diatur oleh komponen/halaman masing-masing.
- **Interaksi dan aksesibilitas:** tombol yang dapat dipakai menunjukkan pointer; tombol nonaktif memakai kursor larangan dan opasitas lebih rendah. Fokus keyboard ditandai outline yang kontras. Hover tombol umum Vite dapat sedikit terangkat dan berubah bayangan/warna.

### Kartu dan grid

- **Kartu event Vite:** `.event-card` memiliki permukaan tema, garis tepi 1 px, radius **13 px**, dan animasi masuk; tidak memiliki lebar/tinggi tetap. Grid berisi **1 kolom** pada layar sempit, **2 kolom mulai 768 px**, **3 mulai 1024 px**, dan **4 mulai 1280 px**. Poster memakai rasio **1,72:1** (di breakpoint ponsel berubah menjadi **1,95:1**); isi kartu memakai padding sekitar **15 px**.
- **Kartu pilihan event E-Voting:** `.voting-event-choice` membentang responsif pada grid `auto-fit` dengan lebar minimum kolom **230 px**, tinggi minimum **214 px**, padding **12 px**, dan radius **11 px**. Area gambar/kartu poster internal tingginya **96 px**. Jumlah kolom akhirnya mengikuti lebar viewport.
- **Kartu peserta/leaderboard:** `.competition-participant-card` dan `.leaderboard-score-card` memakai layout grid, tinggi minimum **90 px**, padding **13 px 16 px**, jarak antarkolom **14 px**, garis tepi 1 px, radius **12 px**, bayangan ringan, dan animasi masuk. Kotak nomor tampil/peringkat berukuran **52 × 52 px**; logo peserta juga **52 × 52 px** berbentuk lingkaran. Aksi dan kolom dapat berpindah baris pada layar kecil; karena itu kartu tidak punya lebar tetap.
- **Kartu peserta dan dashboard Next.js:** panel, modal, kartu autentikasi dan kartu peserta memakai utilitas Tailwind serta aturan CSS khusus, termasuk radius **14 px** untuk beberapa panel/modal. Ukuran dashboard disusun ulang melalui breakpoint; bukan semua kartu memiliki tinggi yang sama. Contoh, metrik Juri memiliki tinggi minimum **148 px** dan tombol mulai Juri **46 px**.
- **Kartu lain:** kartu produk, konfigurasi, statistik, dan formulir memakai kelas serta ukuran komponen masing-masing. Ukuran yang tidak diberi `width`, `height`, atau `min-height` eksplisit akan mengikuti konten, grid, dan ukuran layar; angka di atas hanya berlaku pada selector yang disebut.

## Isi aplikasi

- Halaman publik: Beranda, Event, E-Voting, E-Ticketing, Merchandise, dan Tentang.
- Pendaftaran peserta dan penyelenggara serta pengelolaan event.
- Dashboard Admin dan Tim Rekap untuk mengelola akun, event, penilaian, hasil, dan produk; Ringkasan per Event menggabungkan peserta, klasemen, penjualan tiket, dan e-voting.
- Manajemen event dengan poster, kategori perlombaan, jadwal, status, dan daftar peserta per event.
- Konfigurasi nominasi dan harga e-voting per event, kategori/kuota/harga tiket, serta alur PO merchandise yang harus disetujui sebelum pembayaran QRIS.
- Portal peserta tersedia di `/peserta/dashboard`, `/peserta/events`, `/peserta/registrations`, dan `/peserta/profile`. Pendaftaran event saat ini tidak memungut biaya; transaksi tiket merupakan pembayaran terpisah.
- Penilaian juri, klasemen, tie-breaker, dan update hasil langsung.
- Pembayaran tiket, voting, dan merchandise melalui Midtrans.
- Tema Royal Blue & Gold, dark mode, dan tampilan berbeda untuk PC, laptop, tablet, dan smartphone.
- Login staf memakai **username dan password**. Akun Admin/Tim Rekap seed tidak memakai email atau nomor HP.

## Arsitektur role dan alur data

PostgreSQL melalui Prisma adalah sumber data utama. Next.js melayani portal Peserta dan Juri; React/Vite bersama Express melayani halaman publik serta dashboard Penyelenggara, Admin, dan Tim Rekap. Kedua UI membaca dan menulis database yang sama melalui API masing-masing—jangan menyimpan salinan skor atau status pendaftaran sebagai state permanen di browser.

```mermaid
flowchart LR
  P[Peserta - Next.js] -->|pendaftaran, profil, riwayat| API[Next.js API]
  JN[Juri - Next.js] -->|skor sesuai penugasan| API
  JV[Juri - Vite] -->|skor sesuai penugasan| X
  O[Penyelenggara - Vite] -->|event, verifikasi, konfigurasi| X[Express API]
  A[Admin - Vite] -->|akun, event, konfigurasi global| X
  R[Tim Rekap - Vite] -->|rekap dan hasil| X
  API --> DB[(PostgreSQL / Prisma)]
  X --> DB
  DB -->|status pendaftaran dan nilai terbaru| API
  DB -->|rekap event dan klasemen| X
```

Alur data yang sudah tersedia:

1. Penyelenggara membuat event; Admin meninjau/mengaktifkannya. Keduanya menggunakan model `Event`.
2. Peserta mengirim pendaftaran pasukan dan bukti pembayaran melalui portal Next.js. API meneruskan pendaftaran ke alur Express yang menerapkan kuota, tingkatan, duplikasi, dan validasi berkas; status disimpan pada `EventRegistration`.
3. Admin menyiapkan materi pada `ScoringCriterion` dan menugaskan juri/kategori melalui `JudgeAssignment`.
4. Juri hanya dapat mengirim skor untuk kriteria yang ditugaskan. API memvalidasi kelengkapan, rentang nilai, alasan nilai nol, dan menyimpan hasil pada `CompetitionScore`.
5. Riwayat nilai Peserta dihitung ulang dari kriteria, penugasan, pendaftaran, dan skor tersimpan. Dashboard dan halaman riwayat Peserta melakukan penyegaran berkala agar perubahan yang tersimpan muncul tanpa menyalin state ke browser.
6. Admin dan Tim Rekap memakai data event/skor yang sama untuk rekap, klasemen, dan publikasi hasil.

**Batas model saat ini:** `EventRegistration` merepresentasikan satu pasukan, bukan daftar personil per anggota. Skema belum menyediakan data/foto setiap anggota, QR daftar ulang untuk pasukan, catatan suara juri, atau log stopwatch/checklist performa lapangan. `Ticket.checkedInAt` hanya menandai tiket penonton, bukan check-in tim. Karena itu fitur-fitur tersebut belum boleh dianggap aktif; perlu model, migrasi, API berotorisasi, dan UI panitia tersendiri sebelum alurnya dapat dipakai. Perubahan skema production harus mengikuti langkah migrasi pada bagian deployment.

## Apa yang perlu disiapkan

Untuk pengembangan lokal:

- Windows, macOS, atau Linux.
- Node.js 22 atau lebih baru dan npm.
- PostgreSQL 14 atau lebih baru.
- Git untuk mengambil kode proyek.

Untuk VPS/domain, siapkan tambahan:

- VPS Ubuntu dengan akses sudo.
- Nama domain dan akses ke pengaturan DNS domain.
- IP publik VPS.
- Koneksi SSH ke VPS.

## Uji Coba Lokal Mode Hemat RAM (4GB)

Bagian ini khusus untuk laptop dengan **RAM total 4GB**, di mana sisa RAM efektif untuk server pengembangan hanya sekitar 512MB–1GB. Semua perintah di bagian ini **tidak mengubah fitur, tampilan, data, maupun hasil build production**; yang berubah hanya cara menjalankan mode development agar laptop tidak hang atau kehabisan memori.

### Cara tercepat: satu perintah, satu port

Jalankan **hanya satu perintah ini** dari root proyek:

```powershell
npm run dev
```

Perintah ini menyalakan Express, Vite, dan Next.js sekaligus lalu menggabungkannya di balik **satu pintu** di <http://localhost:5173>—meniru pembagian rute Nginx di production. Buka satu alamat itu saja untuk dashboard, halaman publik, portal peserta/juri, dan API. Port internal (3000, 3001, 5174) tidak perlu dibuka di browser.

Catatan:

- Semua empat proses dibatasi 512MB (lihat `[dev-single] NODE_OPTIONS=...` di output), jadi tetap ringan di RAM kecil. Pantau sisa RAM dengan Task Manager; di RAM 4GB sisa efisien biasanya berkisar 300–600MB.
- Kesiapan pertama butuh sekitar 1–2 menit karena Vite, Next.js, dan Turbopack menyiapkan cache. Setelah itu hot reload bekerja normal.
- Hentikan seluruh stack dengan **`Ctrl+C`** sekali di terminal yang sama.
- Bila port 5173, 3000, 3001, atau 5174 sudah dipakai proses lain, hentikan proses tersebut lebih dulu.

### Alternatif: satu modul per sesi (paling hemat RAM)

Bila sisa RAM benar-benar sempit, jalankan **hanya satu** perintah berikut pada satu waktu:

| Modul yang diuji | Perintah | Port | URL |
| --- | --- | --- | --- |
| API / backend saja | `npm run dev:server` | 3000 | <http://localhost:3000/api/health> |
| Dashboard & halaman publik (React/Vite) | `npm run dev:client` | 5173 | <http://localhost:5173> |
| Portal peserta/juri (Next.js) | `npm run dev:next` | 3001 | <http://localhost:3001/login> |

Catatan:

- Halaman Vite memanggil API melalui proxy ke port 3000. Saat menguji halaman Vite yang mengambil data, jalankan `npm run dev:server` di **terminal kedua**—dua proses ini masih aman untuk RAM 4GB karena keduanya dibatasi 512MB.
- **Jangan** menjalankan `npm run dev:client` dan `npm run dev:next` bersamaan di laptop 4GB bila RAM sudah mepet; keduanya proses bundler besar.
- Pemeriksaan port kini **per modul**: menjalankan `npm run dev:client` tidak akan gagal hanya karena port Next.js sedang dipakai.
- Menghentikan server selalu dengan `Ctrl+C` di terminal yang menjalankannya.

### Setup minimal (sekali saja)

1. Pastikan PostgreSQL berjalan dan database sudah dimigrasi (lihat Langkah 2–4). Cek cepat: `Test-NetConnection localhost -Port 5432` mengembalikan `TcpTestSucceeded : True`.
2. Pastikan `.env` sudah ada dan `JWT_SECRET` minimal 32 karakter.
3. Pilih task VS Code pada **Terminal > Run Task**, atau jalankan perintahnya langsung dari terminal. Task yang tersedia:
   - `Dev: Satu port, semua service (hemat RAM)` (setara `npm run dev`)
   - `Dev: Backend Express saja (hemat RAM)`
   - `Dev: Frontend Vite saja (hemat RAM)`
   - `Dev: Next.js saja (hemat RAM)`
   - `Type check manual (bukan build deploy)`

### Yang diubah agar hemat RAM

- Setiap proses dev dijalankan dengan batas keras heap Node.js `--max-old-space-size=512` melalui `scripts/dev-run.cjs`/`scripts/dev-single.cjs`. Tidak ada proses dev yang boleh tumbuh tanpa batas melewati batas ini.
- `npm run dev` menyalakan semua layanan di balik **satu proxy** (`scripts/dev-proxy.cjs`) yang meniru pembagian rute Nginx, sehingga hanya ada satu port yang perlu dibuka.
- `next.config.mjs` memakai opsi hemat RAM **hanya di phase development**: `experimental.cpus: 1` untuk membatasi jumlah worker build Next.js, `preloadEntriesOnStart` mati (tidak memuat semua modul di awal), source map server & Turbopack mati, dev validation worker mati (satu proses lebih sedikit), garbage collection Turbopack aktif, dan lazy dynamic import aktif (modul yang tidak dipakai tidak dikompilasi). Phase production tidak tersentuh.
- `vite.config.js` mematikan source map dev dan pre-transform otomatis, serta mengecualikan folder berat dari watcher (hanya saat `vite` dijalankan sebagai dev server, bukan `vite build`).
- `.vscode/settings.json` membatasi TSServer 512MB, mengecualikan folder berat dari watcher/search/index, dan mematikan background task VS Code yang boros (auto-fetch git, auto-detect npm/task). Pengaturan yang bersifat aplikasi (telemetry, auto-update ekstensi) tidak dapat diterapkan lewat workspace ini; matikan manual di level user bila perlu.

### Yang harus dihindari agar laptop tidak hang

- **Jangan** menyalakan proses server kedua untuk port yang sama. Hentikan dengan `Ctrl+C` sebelum menjalankan ulang.
- **Jangan** menjalankan `npm run build` (build production penuh) bersamaan dengan server dev yang aktif; hentikan semua dev server dulu.
- **Jangan** mematikan pengaturan hemat RAM di `.vscode/settings.json` (mis. `typescript.tsserver.maxTsServerMemory`) saat bekerja di laptop 4GB.
- Tutup tab browser dan editor lain ketika menjalankan Next.js, karena proses build di memori pertama kali membuka halaman bisa mendekati batas 512MB.

### Docker

Proyek ini **tidak memakai Docker**; PostgreSQL dijalankan sebagai service native (Windows Services / `postgresql` di Linux). Tidak ada `docker-compose` di repositori, dan memang tidak perlu membuatnya untuk laptop 4GB—Docker Desktop memakai RAM jauh melebihi anggaran yang tersedia. Untuk menguji satu modul saja, jalankan langsung perintah native di atas. Jika suatu saat proyek ditambahkan Docker, gunakan service terpisah per modul dan selalu set `mem_limit` ketat (mis. `mem_limit: 512m`) pada setiap service, atau tetap utamakan menjalankan modul secara native tanpa Docker Desktop.

### Pemeriksaan tipe manual (dipisah dari dev)

Type checking tidak berjalan saat dev server. Jalankan hanya saat dibutuhkan:

```bash
npm run typecheck
```

Perintah tersebut menjalankan `tsc --noEmit` dengan batas 768MB dan tidak pernah dipanggil otomatis oleh `next dev`. Build production tetap menjalankan type check seperti aturan bawaan Next.js (`npm run build:next`).

### Optimasi bundle tanpa mengubah alur aplikasi

- Bagian pengelolaan event pada dashboard dimuat saat dibuka melalui `React.lazy`; fallback dashboard yang sama tetap digunakan.
- Vite melakukan tree-shaking pada import bernama yang dipakai UI. Next.js juga mengoptimalkan import `lucide-react` secara bawaan, jadi konfigurasi production bersama tidak perlu diubah.
- Audit referensi menemukan `pdfkit`, `react-icons`, `react-router-dom`, dan `@types/jsonwebtoken` tidak dipakai oleh source atau script proyek; dependency tersebut telah dilepas.

## Struktur folder penting

```text
app/                    Halaman dan API Next.js tambahan
backend/                API Express dan Socket.IO (server utama)
deploy/nginx/           Contoh konfigurasi Nginx
prisma/                 Struktur database, migrasi, dan seed akun staf
public/                 Logo dan aset publik
scripts/                Skrip bantu dev (satu-port, preflight port, batas RAM, launcher Next)
src/                    Aplikasi React/Vite, komponen, dan CSS
tests/                  Tes otomatis backend
server.js               Entry point server utama
vite.config.js          Konfigurasi frontend dan proxy API saat lokal
package.json            Perintah proyek dan daftar dependency
```

Server Express menyediakan aplikasi utama dan API di port **3000**. Saat pengembangan, Vite berjalan di **5173** dan Next.js di **3001**. Mode `npm run dev` menggabungkan ketiganya di balik satu pintu pada port **5173** (Vite internal memakai 5174) sehingga cukup satu alamat dibuka. Untuk menguji satu modul saja tersedia `npm run dev:server`, `npm run dev:client`, dan `npm run dev:next`. Pemeriksaan awal mencegah proses kedua mengambil port yang sama: jika semua port yang diperiksa sudah digunakan, perintah tidak membuat stack duplikat; jika hanya sebagian port terpakai, perintah menampilkan port yang bentrok agar proses lama dapat dihentikan dengan `Ctrl+C` sebelum mencoba lagi. Vite menggunakan port tetap agar tidak diam-diam berpindah ke port lain. Portal login/registrasi dan akun peserta dilayani Next.js. Di VPS, Nginx meneruskan rute tersebut ke Next.js dan aplikasi lainnya ke Express. PostgreSQL memakai port database **5432** secara default.

NextAuth dan Express berbagi cookie sesi `rb_session` yang ditandatangani dengan `JWT_SECRET` yang sama. Atur `JWT_SECRET` ke nilai acak minimal 32 karakter; sesi berlaku 7 hari. Atur `AUTH_TRUST_HOST=true` saat Next.js berada di balik proxy tepercaya. Jika Google OAuth diaktifkan, tambahkan callback `http://localhost:3001/api/auth/callback/google` di Google Cloud Console untuk lokal dan `https://rekapbaris.com/api/auth/callback/google` untuk production. Callback OAuth lama Express (`/api/auth/google/callback`) tetap digunakan oleh aplikasi utama.

## Jalur 1 — Pengembangan di komputer lokal

### Langkah 1: Ambil proyek dan pasang dependency

Buka terminal di folder tempat Anda ingin menyimpan proyek:

```bash
git clone https://github.com/maximumaziz-pixel/RekapBarisWeb.git
cd RekapBarisWeb
npm ci
```

Jika kode proyek sudah tersedia di komputer, buka terminal pada folder proyek dan jalankan `npm ci`.
Perintah ini memasang dependency Node.js proyek. Jalankan sekali saat pertama kali mengambil proyek, atau ulangi setelah file `package.json`/`package-lock.json` berubah. PostgreSQL adalah layanan terpisah dan harus sudah terpasang serta berjalan.

## Langkah 2: Siapkan PostgreSQL

Pasang dan jalankan PostgreSQL, lalu buat database kosong bernama `rekapbaris`.

Jika PostgreSQL meminta nama pengguna dan password, simpan informasi tersebut. Anda akan memerlukannya untuk mengisi `DATABASE_URL`.

### Jika menggunakan pgAdmin 4

Saat mendaftarkan server PostgreSQL di pgAdmin, isi koneksinya seperti berikut (sesuaikan nama pengguna dengan yang dibuat saat instalasi):

| Kolom pgAdmin | Nilai |
| --- | --- |
| Host name/address | `localhost` |
| Port | `5432` |
| Maintenance database | `postgres` |
| Username | nama pengguna PostgreSQL Anda, sering kali `postgres` |
| Password | password PostgreSQL Anda |

Port `5432` adalah port **database PostgreSQL**. Port `3000` dipakai aplikasi Rekap Baris, sedangkan `5050` (jika digunakan) adalah port antarmuka web pgAdmin. Ketiganya melayani hal yang berbeda. Biarkan PostgreSQL di `5432`, kecuali Anda memang mengubah konfigurasi server PostgreSQL secara khusus.

## Langkah 3: Buat file konfigurasi lokal

Salin template `.env.example` menjadi `.env`.

Di PowerShell:

```powershell
Copy-Item .env.example .env
```

Di macOS/Linux:

```bash
cp .env.example .env
```

Buka `.env` dengan editor teks. Template sudah berisi username dan nama default semua akun seed yang sama dengan `prisma/seed.js`. Pertahankan nilai itu atau ubah sesuai kebutuhan, lalu ganti seluruh password placeholder dengan password kuat dan unik. Contoh berikut hanya menunjukkan variabel inti; simpan semua variabel akun seed dari template lengkap.

```env
DATABASE_URL=postgresql://NAMA_PENGGUNA:PASSWORD@localhost:5432/rekapbaris_db?schema=public
JWT_SECRET=GANTI_DENGAN_SECRET_ACAK_PANJANG
NEXTAUTH_URL=http://localhost:3001
AUTH_TRUST_HOST=true
VITE_ADMIN_WHATSAPP=
```

`DATABASE_URL` di atas menggunakan PostgreSQL sesuai provider Prisma saat ini. Penggunaan MySQL memerlukan pengubahan `provider` pada `prisma/schema.prisma` menjadi `mysql` sebelum migrasi. `GANTI_...` adalah placeholder, bukan nilai yang dapat dipakai. Setiap password seed harus unik, minimal 8 karakter, serta mengandung huruf, angka, dan simbol. `JWT_SECRET` dipakai bersama oleh Express dan NextAuth untuk cookie sesi yang sama; jangan atur secret NextAuth terpisah. Jangan bagikan atau commit file `.env`.

Jika `.env` sudah ada, menyalin atau memperbarui `.env.example` **tidak** mengubahnya. Pertahankan secret/kredensial yang sudah ada, lalu perbarui hanya nilai `SEED_*_USER_NAME` dan `SEED_*_NAME` yang ingin disamakan dengan default di template; jangan menimpa `.env` lama secara keseluruhan.

Pengaturan integrasi Google, Midtrans, Fonnte, dan SMTP boleh dikosongkan jika belum digunakan. Gunakan kunci **Sandbox** Midtrans saat mencoba pembayaran.

Untuk mengaktifkan tombol WhatsApp admin, isi `VITE_ADMIN_WHATSAPP` dengan nomor WhatsApp resmi dalam format internasional Indonesia (awalan `62`, tanpa `+`, spasi, atau tanda hubung; contoh format: `6281234567890`). Nilai ini dipakai oleh tombol chat aplikasi Vite, kontak merchandise di API, dan halaman Tentang Next.js. Nomor tersebut memang dikirim ke bundle browser sebagai kontak publik—jangan pernah memakai variabel `VITE_*` untuk token atau secret. Setelah mengubah `.env`, restart server pengembangan; untuk production, rebuild aplikasi agar nomor baru masuk ke bundle.

## Langkah 4: Siapkan struktur database dan akun staf

Semua paket Prisma proyek dipatok ke versi stabil `6.19.3`, sesuai format schema dan riwayat migrasi. Jalankan perintah standar berikut dari root proyek:

```bash
npx prisma validate
npx prisma generate
npx prisma migrate status
npx prisma migrate deploy
npm run prisma:seed
```

Pada setup pertama, `migrate deploy` menerapkan migrasi yang sudah tersedia di proyek ke database lokal. Perintah ini tidak membuat migrasi baru. Jika revisi mengubah skema database, ikuti alur revisi lokal di bawah; langkah migrasi database hanya dijalankan bila skema memang berubah.

Portal peserta menyimpan daftar personil dan metadata foto pada tabel `RegistrationMember` melalui migrasi `20261204100000_registration_roster`. Foto roster disimpan di direktori privat server dan hanya dapat diakses pemilik pendaftaran setelah autentikasi; saat deployment, jalankan migrasi sebelum aplikasi versi baru menerima data roster.

Seed menyiapkan 19 akun default yang langsung aktif dan terverifikasi:

| Peran | Username | Email |
| --- | --- | --- |
| Super Admin | `monkey_d_luffy` | `admin@rekapbaris.com` |
| Tim Rekap 1-9 | `rekap1` sampai `rekap9` | `rekap1@rekapbaris.com` sampai `rekap9@rekapbaris.com` |
| Peserta 1-5 | `peserta1` sampai `peserta5` | `peserta1@rekapbaris.com` sampai `peserta5@rekapbaris.com` |
| Penyelenggara 1-2 | `organizer1` sampai `organizer2` | `organizer1@rekapbaris.com` dan `organizer2@rekapbaris.com` |
| Dewan Juri 1-2 | `juri1` dan `juri2` (dapat diubah melalui `SEED_JURI*_USER_NAME`) | `juri1@rekapbaris.com` dan `juri2@rekapbaris.com` |

Atur username, nama, dan password akun seed melalui variabel `SEED_*_USER_NAME`, `SEED_*_NAME`, dan `SEED_*_PASSWORD` di `.env`. `.env.example` dan `prisma/seed.js` menggunakan default yang sama untuk seluruh 19 akun: Admin `monkey_d_luffy`, Tim Rekap `rekap1`–`rekap9`, Peserta `peserta1`–`peserta5`, Penyelenggara `organizer1`–`organizer2`, serta Juri `juri1`–`juri2`; nama tampilan juga sudah diisi sesuai peran dan nomor akun. Ubah nilai identitas bila diperlukan, tetapi pastikan username tetap unik. Password tetap wajib diganti dengan nilai kuat dan unik. Akun Juri memakai role tunggal `DEWAN_JURI`, berstatus aktif dan terverifikasi setelah seed; akses kategori ditentukan per event oleh Admin. Seluruh password seed harus berbeda dan bukan placeholder sebelum menjalankan seed. Login memakai username yang dikonfigurasi atau email yang tercantum di tabel. Jangan memakai password contoh di lingkungan yang dapat diakses publik.

### Tutorial: daftar akun dan membuka Dashboard Dewan Juri

1. **Pastikan pilihan peran terlihat.** Jalankan aplikasi utama dengan `npm run dev:server` dan `npm run dev:client` (dua terminal), lalu buka <http://localhost:5173>. Tekan **Daftar** dan pilih **Dewan Juri**. Lengkapi nama, nomor WhatsApp, asosiasi/instansi, email, dan password. Jika opsi tidak terlihat, pastikan Anda membuka aplikasi utama pada port `5173`, bukan halaman lama atau aplikasi Next.js pada port `3001`.
2. **Tunggu persetujuan untuk akun yang didaftarkan sendiri.** Pendaftaran Dewan Juri publik dibuat menunggu persetujuan Admin/Tim Rekap; akun tersebut belum dapat masuk sampai statusnya disetujui dan aktif. Jika ingin akun juri seed yang langsung aktif, isi `SEED_JURI1_PASSWORD` dan/atau `SEED_JURI2_PASSWORD` pada `.env`, lalu jalankan `npm run prisma:seed`. Username dan nama default sudah dicantumkan di `.env.example` dan dapat Anda ubah.
3. **Masuk dan buka dashboard.** Login menggunakan username seed yang dipilih (default `juri1` atau `juri2`), email juri seed, atau kredensial akun yang telah disetujui. Pilih **Dashboard** pada navigasi, lalu ikuti alur **pilih event → pilih tingkatan → pilih peserta**. Daftar peserta menunjukkan status penilaian dan apakah nilai sudah terkirim ke server.
4. **Jika tugas belum muncul, periksa penugasan.** Admin harus menyetujui event, mengatur konfigurasi kriteria penilaian, lalu menetapkan akun juri dan kategori yang dinilai pada event itu. Perubahan tugas disimpan per event; memegang role Dewan Juri saja tidak otomatis memberi akses ke event atau kategori.
5. **Atur tema sesuai kebutuhan.** Tombol tema di header beralih antara tema Terang berlatar putih dan tema Gelap Royal Blue. Preferensi tema disimpan di browser.

**Pemecahan masalah:** Jika pendaftaran berhasil tetapi login ditolak, akun kemungkinan masih menunggu persetujuan—minta Admin/Tim Rekap mengaktifkannya. Jika login berhasil tetapi dashboard kosong, periksa status verifikasi, status event, dan penugasan juri/kategori; jalankan kembali `npm run prisma:seed` hanya bila ingin membuat atau memperbarui akun seed. Jangan menghapus atau menimpa `.env`; salin template terlebih dahulu, lalu edit hanya nilai yang diperlukan. Jangan pernah mengirim isi `.env` karena file tersebut menyimpan kredensial.

Setelah Admin mengatur kategori dan format penilaian event, buka konfigurasi penilaian event untuk menetapkan kategori kepada akun juri. Penugasan disimpan terpisah pada `JudgeAssignment` dan dapat diperbarui melalui `PUT /api/admin/events/:eventId/judge-assignments`; hanya akun Dewan Juri aktif dan terverifikasi yang dapat dipilih. Langkah 13 menampilkan preview berupa tabel dengan jumlah/warna kolom yang sama seperti input Juri; nama sekolah/tim tidak diulang pada tabel karena sudah ada di kop. Juri tampil di kop di samping nomor tampil. Jalankan `npx prisma migrate deploy` dan `npm run prisma:generate` setelah perubahan skema sebelum menjalankan aplikasi.

Pada Form Penilaian Juri, tombol **Rekam Koreksian** merekam audio WebM/MP4/Ogg berbitrate rendah dan menampilkan preview sebelum dikirim. Rekaman ikut tersimpan bersama nilai saat juri memilih **Simpan Penilaian** atau **Kirim Penilaian**; file privat ditempatkan di `private-uploads/judge-voice-notes/` (atau di bawah `PRIVATE_UPLOAD_DIR` bila dikonfigurasi), bukan di folder publik. Backend menghapus file dan metadata setelah tujuh hari saat proses mulai, setiap 24 jam, dan saat peserta memuat daftar rekaman. Setelah menarik perubahan, terapkan migrasi `JudgeVoiceNote` dengan `npx prisma migrate deploy`, lalu jalankan `npm run prisma:generate`. Pastikan direktori unggahan privat berada dalam kebijakan backup VPS yang sesuai.

### Wizard Konfigurasi Nilai

Admin membuka **Dashboard → Konfigurasi Nilai**, memilih event aktif, lalu mengisi wizard per tingkatan dalam urutan: **tingkatan dan waktu maksimal → unsur penilaian → bagian → item dan skala nilai → penalti → rumus nilai akhir → tie-break → penugasan juri → aturan nama/warna/jumlah kolom dan pratinjau**. Daftar unsur pada penugasan mengikuti unsur konfigurasi aktif. Aturan kolom dapat ditambah, diedit langsung pada tabel, dan dihapus; contoh `KS = 1 kolom` atau `K = 2 kolom` menentukan pewarnaan tombol nilai juri. Tombol **Berikutnya/Kembali** menampilkan satu langkah pada satu waktu.

Tombol **Simpan draft** menyimpan perubahan konfigurasi di penyimpanan lokal browser, bukan ke format aktif. Waktu tampil dan pinalti dicatat manual Admin melalui tabel penilaian/rekap di dashboard; akun juri hanya mengisi unsur penilaian yang ditugaskan. Skala setiap item menghasilkan bilangan bulat dari nilai terendah, jumlah kolom, dan kenaikan; server menolak skor di luar rentang atau yang tidak mengikuti kenaikan tersebut. Perubahan rentang tidak dapat diterapkan jika akan membuat nilai yang sudah tersimpan menjadi tidak valid. Penugasan juri disimpan terpisah saat disimpan pada langkah penugasan.

### Konfigurasi Peringkat

Admin membuka **Dashboard → Konfigurasi Peringkat**, memilih event aktif, lalu mengatur peringkat per tingkatan dalam urutan: **tingkatan → nama kategori kejuaraan dan nomor kategori → jenis nilai dan urutan peringkat → preview**. Pilihan tingkatan dipilih terlebih dahulu, lalu diterapkan dengan **Berikutnya**, seperti pada Konfigurasi Nilai. Setiap langkah memiliki tombol simpan; daftar event juga menandai konfigurasi yang sudah diatur. Pilihan jenis nilai mengikuti rumus Konfigurasi Nilai, atau dapat ditandai untuk diinput manual melalui **Konfigurasi Pengumuman** dengan nomor tampil, nama sekolah, dan total nilai. Konfigurasi peringkat disimpan bersama format penilaian aktif dan dapat disimpan sebagai draft lokal sebelum diterapkan.

### Pengumuman

Menu **Dashboard → Pengumuman** menampilkan hasil per event melalui alur **pilih event → pilih tingkatan → pilih jenis nilai → tabel pengumuman**. Tabel mengikuti leaderboard pada tingkatan dan jenis nilai yang dipilih, menambahkan nomor tampil serta kolom kejuaraan dari Konfigurasi Peringkat, dan menyertakan logo Rekap Baris pada cetak/PDF. Untuk nomor yang ditandai input manual di Konfigurasi Peringkat, isi nomor tampil, nama sekolah, dan total nilai langsung pada tabel lalu simpan.

### Manajemen Akun

Menu **Dashboard → Manajemen Akun** mengikuti rancangan verifikasi pengguna: kartu kategori menampilkan jumlah akun dan badge pengajuan belum diverifikasi; pilih kartu untuk menyaring, lalu gunakan **Seluruh akun** atau **Verifikasi akun** untuk berpindah daftar. Setiap akun memiliki aksi **Cek Data**. Menu ini juga menyediakan formulir **Buat akun baru**. Akun peserta yang dibuat dari dashboard langsung aktif; akun penyelenggara dan Dewan Juri menunggu verifikasi. Pembuatan akun dibatasi pada peran tersebut dan tidak dapat membuat Admin atau Tim Rekap.

Leaderboard dan pengumuman berbagi kolom inti: No., nomor tampil, nama tim, asal sekolah, nilai kategori, waktu tampil, pinalti, lalu total. Leaderboard menambahkan Rank, sedangkan pengumuman menambahkan Kejuaraan. Lebar kolom menyesuaikan isi, teks panjang dibungkus, dan cetak/PDF menggunakan kertas A4 portrait agar seluruh kolom tetap terlihat. Angka pinalti dan waktu diambil dari rekap admin.

Pada pembuatan event, tingkatan dipilih melalui dropdown dan disimpan sebagai pilihan pendaftaran peserta. Peserta memilih tingkatan saat mendaftar atau saat kelanjutannya setelah login. Daftar Peserta Per Event menampilkan tingkatan dan mengizinkan Admin mengubahnya dengan dropdown. Konfigurasi Nilai dan Konfigurasi Peringkat menggunakan dropdown tingkatan dari data event tersebut, bukan kolom nama tingkatan yang diketik bebas.

> Seed membuat akun yang belum ada dan memperbarui data/password serta status verifikasi akun seed dengan username yang sama. Jalankan hanya pada database yang memang ingin diisi atau diperbarui dengan akun default.

### Mencegah dan mengatasi bentrok saat seed

Seed memakai kombinasi **username** dan **email** untuk menemukan akun yang sudah ada. Email seed (misalnya `juri1@rekapbaris.com`) ditetapkan di kode; mengubah `SEED_JURI1_USER_NAME` hanya mengganti username, bukan email. Jika username dan email seed sudah menunjuk ke dua akun berbeda, atau identitas yang ditemukan memiliki role yang tidak sesuai, seed akan berhenti agar akun/data tidak tertimpa. Username seed yang sama, password seed yang sama, atau password placeholder juga ditolak sebelum akun diproses.

Untuk menghindari konflik:

1. **Pastikan `.env` menunjuk ke database yang benar.** Gunakan database development khusus dan pastikan `DATABASE_URL` tidak mengarah ke production.
2. **Periksa akun sebelum seed.** Jalankan `npx prisma studio`, buka model `User`, lalu cari username default/configured dan email seed (contoh `juri1`, `juri1@rekapbaris.com`). Pastikan username tidak dipakai dua akun dan email seed tidak dimiliki akun lain. Tutup Studio setelah pemeriksaan.
3. **Pilih identitas dengan sengaja.** Atur setiap `SEED_*_USER_NAME` agar unik, dan gunakan password kuat yang berbeda untuk semua akun seed. Untuk juri, email tetap `juri1@rekapbaris.com` dan `juri2@rekapbaris.com`; jika email tersebut sudah terpakai akun non-seed, jangan mencoba mengakalinya dengan mengganti username.
4. **Cocokkan atau rapikan konflik secara aman.** Jika akun yang ada memang akun seed, pertahankan atau sesuaikan username agar username dan email mengarah ke akun yang sama. Jika email/username milik akun lain, minta Admin memeriksa pemilik dan relasi datanya; pindahkan akun yang benar melalui proses administrasi resmi atau gunakan database development kosong. Jangan menghapus baris `User` langsung dari database sebelum memastikan seluruh relasi dan riwayatnya aman.
5. **Jalankan seed hanya setelah konflik selesai.** Gunakan `npm run prisma:seed`, lalu periksa output dan akun melalui dashboard. Seed memperbarui password dan status verifikasi akun seed yang cocok, jadi jangan menjalankannya sembarangan pada database production.

Jika seed menampilkan pesan bahwa username dan email dimiliki dua akun berbeda, cari kedua nilai itu di `User` dan tentukan akun mana yang benar sebelum melanjutkan. Jika pesan menyebut role berbeda, jangan mengubah role akun secara manual hanya untuk melewati seed; verifikasi bahwa database/akun target memang benar, atau gunakan database development kosong. Jika terjadi unique-constraint error (`P2002`), periksa bentrok username/email yang sama dengan langkah di atas. Seed berjalan dalam transaksi, sehingga kegagalan tidak boleh dianggap sebagai seed yang berhasil; selesaikan penyebabnya lalu jalankan ulang.

### Akses khusus Super Admin

Fitur hapus akun hanya tersedia untuk akun dengan username tepat `monkey_d_luffy`. Akun Super Admin default dari seed menggunakan username tersebut dan email `admin@rekapbaris.com`. Pastikan password `SEED_ADMIN_PASSWORD` disimpan dengan aman.

Penghapusan bersifat permanen dan tombol hanya terlihat oleh Super Admin. Beberapa akun mungkin belum bisa dihapus jika masih terhubung ke catatan transaksi atau data lain yang perlu dipertahankan; server akan menolak permintaan tersebut agar riwayat tidak ikut hilang.

## Langkah 5: Jalankan web dan backend

Pastikan PostgreSQL sedang berjalan dan migrasi database berhasil. Cara paling sederhana: **satu perintah untuk semua** (portal peserta/juri, dashboard, dan API sekaligus di satu alamat):

```bash
npm run dev
```

Setelah semua layanan siap (sekitar 1 menit), buka **<http://localhost:5173>** saja. Semua rute dilayani dari port itu, meniru Nginx di production: portal peserta/juri Next.js, dashboard dan halaman publik React/Vite, serta API dan Socket.IO Express. Anda tidak perlu berpindah port.

Bila ingin menguji **satu modul saja** (paling hemat RAM bila sisa memori sangat sedikit), jalankan salah satu perintah ini, satu per sesi:

```bash
npm run dev:server   # backend/API Express + Socket.IO (port 3000)
npm run dev:client   # aplikasi React/Vite (port 5173) untuk dashboard & halaman publik
npm run dev:next     # portal peserta/juri Next.js (port 3001)
```

Port tetap dipakai (5173, 3000, 3001, dan port internal Vite 5174 saat mode satu-port). Pemeriksaan awal berjalan per modul, sehingga `npm run dev:client` tidak terganggu oleh port Next.js. Jangan menyalakan dua proses untuk port yang sama.

Portal peserta/juri Next.js dan halaman Vite sama-sama memakai backend Express di port 3000.

Pada Windows, sebelum Next.js dijalankan, skrip otomatis mengarahkan cache development `.next/dev` ke `%LOCALAPPDATA%\RekapBarisWeb\next-dev-cache` melalui junction. Source code dan hasil production build tetap berada di folder proyek. Peringatan `Slow filesystem detected` adalah hasil pengukuran waktu akses filesystem Next.js, bukan error aplikasi; Next.js masih dapat berjalan normal. Bila peringatan tetap muncul, hentikan server Next.js dengan `Ctrl+C` dan jalankan ulang. Jika perlu menghilangkannya, pindahkan proyek ke disk lokal/Dev Drive yang lebih cepat dan periksa dampak antivirus—jangan mengecualikan seluruh drive.

Jika peringatan tetap muncul setelah restart, kemungkinan I/O folder lokal diperlambat antivirus. Periksa performa Microsoft Defender atau solusi antivirus lain. Jika memilih pengecualian Defender, tambahkan hanya folder proyek yang dipercaya melalui Windows Security; jangan mengecualikan seluruh drive.

Buka alamat berikut di browser:

- **Semua lewat satu port (mode `npm run dev`):** <http://localhost:5173> — dashboard, halaman publik, portal peserta/juri, dan API.
- **Login dan portal peserta (mode `npm run dev:next`):** <http://localhost:3001/login> dan <http://localhost:3001/peserta/dashboard>

## Langkah pembaruan setelah revisi lokal dan VPS

Setiap revisi kode perlu diuji di komputer lokal terlebih dahulu. Jalankan perintah dari root proyek (`C:\RekapBarisWeb`) di PowerShell. Jangan menjalankan reset database; jika revisi menambah/mengubah skema, pastikan migrasi yang dihasilkan bersifat aditif dan sudah ditinjau sebelum diterapkan.

### Uji dan jalankan revisi secara lokal

```powershell
cd C:\RekapBarisWeb
git status --short
npx prisma validate
npx prisma generate
npm run typecheck
npm run build:client
npm run build:next
```

Bangun satu target pada satu waktu pada laptop dengan RAM terbatas. Untuk perubahan backend, cek juga sintaks dengan `node --check backend\server.cjs`; backend Express berjalan lewat `npm run dev:server`, aplikasi Vite lewat `npm run dev:client`, dan portal Next.js lewat `npm run dev:next`. Jangan menerapkan migrasi ke database VPS dari komputer lokal.

Jika skema Prisma berubah, tinjau file `prisma\migrations\<timestamp>_<nama>\migration.sql`, pastikan migrasi tidak menghapus/mereset data, lalu arahkan `DATABASE_URL` ke database development lokal sebelum menjalankan:

```powershell
npx prisma migrate status
npx prisma migrate deploy
```

### Terapkan revisi ke VPS

Setelah revisi sudah diuji dan perubahan sudah tersedia di branch/repository yang benar, masuk ke VPS melalui SSH dan jalankan perintah di folder deployment proyek. Simpan backup database sebelum migrasi, cek branch/commit yang dituju, dan jangan pernah menjalankan `prisma migrate reset` di VPS.

```bash
cd /path/ke/RekapBarisWeb
git status --short
git pull --ff-only
npm ci
npx prisma validate
npx prisma generate
npx prisma migrate status
npx prisma migrate deploy
npm run typecheck
npm run build:client
npm run build:next
```

`npm ci` hanya diperlukan bila dependency/lockfile berubah (atau instalasi VPS perlu dipulihkan). Jalankan `migrate deploy` hanya setelah memastikan `.env` menunjuk ke database production yang benar dan backup tersedia. Setelah build berhasil, restart proses aplikasi menggunakan pengelola proses yang memang dikonfigurasi di VPS (misalnya PM2 atau systemd), lalu periksa health check dan log backend, Vite, serta Next.js. Jangan menyalin `.env` dari komputer lokal dan jangan menaruh secret di Git.

**Ringkasan langkah revisi untuk terminal:** cek status Git → tinjau diff/migrasi → validasi & generate Prisma bila diperlukan → type-check → build backend/Vite/Next secara terpisah → uji lokal → backup database VPS → fast-forward pull → migrasi aditif → build ulang → restart layanan → verifikasi health check/log.
- **Pemeriksaan server/database:** <http://localhost:5173/api/health> (satu-port) atau <http://localhost:3000/api/health> (mode terpisah)

Untuk melihat revisi dashboard dan form juri saat mode pengembangan aktif, buka **<http://localhost:5173>** (`npm run dev` atau `npm run dev:client`), lalu masuk menggunakan akun ber-role Dewan Juri. Status verifikasi peserta membuatnya tampil di daftar, tetapi penilaian juga membutuhkan item aktif pada tingkat peserta yang termasuk kategori tugas juri. Tombol **Pilih Event** tetap dapat dibuka; jika penugasan atau konfigurasi nilai tidak cocok, dashboard menampilkan petunjuknya. Alur juri: pilih event → pilih tingkatan → pilih peserta. Form menggunakan tabel, jumlah kolom, dan warna dari Langkah 13 Konfigurasi Nilai. Nilai 0 memerlukan alasan. **Simpan Penilaian** menyimpan draft di browser dan langsung kembali ke daftar dengan status sudah dinilai/belum terkirim; **Kirim Penilaian** mengirim ke server lalu kembali ke daftar. Jika koneksi/server gagal, penilaian tersimpan lokal dan dapat dikirim ulang dari daftar peserta.

Jika ingin membuka **website dan API bersama-sama di port 3000** pada komputer lokal, buat build frontend lalu jalankan server utama:

```bash
npm run build:client
npm start
```

Sebelum menjalankan cara ini, hentikan proses lama dengan `Ctrl+C`, jalankan `npm run build:client`, lalu `npm start` agar halaman port 3000 memakai frontend terbaru dan menjalankan backend terbaru. Setiap kali mengubah kode frontend, ulangi build; setiap kali mengubah backend, restart `npm start`. Untuk revisi form/dashboard Juri ini, tidak perlu migrasi atau reset database. Ubah `APP_URL` di `.env` menjadi `http://localhost:3000`. Jika Google OAuth diaktifkan, ubah juga `GOOGLE_CALLBACK_URL` menjadi `http://localhost:3000/api/auth/google/callback` dan samakan alamat callback di Google Cloud Console. Setelah itu buka <http://localhost:3000> dan lakukan hard refresh dengan `Ctrl+F5`. Untuk kembali ke pengembangan dengan Vite dan hot reload, hentikan `npm start`, kembalikan `APP_URL=http://localhost:5173` serta callback Google ke port `5173`, lalu jalankan `npm run dev`.

Mode `npm start` hanya menjalankan aplikasi utama Express; halaman Next.js tetap perlu dijalankan terpisah dengan `npm run start:next` dan diakses pada port 3001.

Jika halaman web dapat dibuka tetapi data event tidak muncul, periksa **API dan PostgreSQL** secara terpisah. Buka <http://localhost:3000/api/health>: status `200` dengan `{"ok":true,...}` berarti API berhasil terhubung ke database. Pengajuan event oleh akun penyelenggara berstatus `PENDING` dan belum tampil di halaman publik sampai Admin/Tim Rekap menyetujuinya pada Dashboard Admin > Manajemen Event.

Jika peserta terverifikasi terlihat di Dashboard Dewan Juri tetapi form penilaian memberi pesan bahwa item belum tersedia, verifikasi bukan masalahnya. Admin perlu membuka **Konfigurasi Nilai** untuk memastikan peserta memiliki tingkat yang benar dan item penilaian aktif, lalu membuka **Penugasan Juri** pada event dan mencocokkan kategori tugas dengan kategori item aktif tersebut. Setelah menyimpan konfigurasi/penugasan, Juri muat ulang dashboard. Perubahan data tersebut tidak memerlukan reset database atau migrasi; untuk perubahan kode saat mode `npm start`, jalankan ulang `npm run build:client`, hentikan server lama dengan `Ctrl+C`, lalu jalankan `npm start` dan tekan `Ctrl+F5` di browser.

Jika log backend menunjukkan **`PrismaClientInitializationError`**, **`Can't reach database server`**, atau menyebut `prisma.event.findMany` / `prisma.product.findMany`, query gagal karena backend tidak tersambung ke PostgreSQL; lokasi query pada stack trace bukan berarti baris query itu sendiri pasti salah. Pastikan service PostgreSQL sedang berjalan (di Windows, periksa **Services** atau jalankan `Get-Service *postgres*` di PowerShell), lalu periksa `Test-NetConnection localhost -Port 5432`. Jika port tidak terbuka, mulai service PostgreSQL yang dipasang—jangan menyalakan SQL Server/MSSQL, karena proyek ini memakai PostgreSQL. Jika port sudah terbuka tetapi koneksi tetap gagal, periksa host, port, nama database, dan kredensial pada `DATABASE_URL` tanpa menyalin nilainya ke chat. Setelah itu jalankan `npx prisma migrate status`. Jika status migrasi menyebut schema sudah up to date, restart `npm run dev:server` dan uji `/api/health` lagi. Jika hanya `/api/health` yang gagal, semua request database—termasuk daftar event dan merchandise—akan ikut gagal sampai koneksi pulih.

**`TypeError: eventSchema.partial is not a function`** adalah error kode, bukan error koneksi database. Route PATCH event harus memakai `eventPatchSchema` dari `backend/event-schema.cjs`; jangan memanggil `.partial()` setelah schema Zod sudah dibungkus `.refine()`/`superRefine()`. Perbaikan ini sudah diterapkan. Jika error yang sama masih muncul, pastikan file terbaru tersedia dan proses backend memakai kode tersebut: hentikan server dengan `Ctrl+C`, lalu jalankan kembali `npm run dev:server` dari root proyek. Jika tetap terjadi, catat pesan error penuh serta file dan nomor baris terbaru; jangan mengirim `.env`.

Hentikan server dengan menekan `Ctrl+C` di terminal yang menjalankannya.

## Langkah 6: Uji perubahan lokal

```bash
npm run test:auth
npm run build:client
```

Untuk menguji perubahan Next.js, buka halaman lokal di port 3001 dan gunakan `npm run build:next`. Perintah `npm run build` membuat build untuk Vite serta Next.js.

## Jika nanti ada revisi pada proyek lokal

Gunakan **satu alur berikut untuk semua revisi**—database, backend, frontend, dependency, atau gabungan semuanya. Langkah database dan dependency hanya dijalankan jika memang bagian tersebut berubah.

### Format langkah pembaruan yang harus disertakan setiap revisi

Setiap kali ada revisi kode, orang yang mengerjakan (termasuk asisten AI) harus menyertakan pada jawaban akhir langkah terminal yang bisa langsung diikuti, bukan hanya mengatakan bahwa revisi sudah selesai. Sesuaikan perintah dengan file/modul yang benar-benar berubah dan gunakan path proyek lokal `C:\RekapBarisWeb`.

Jawaban revisi setidaknya mencantumkan:

1. Ringkasan file/area yang berubah.
2. Perintah PowerShell untuk memeriksa dan menjalankan tes/build yang relevan di komputer lokal. Jangan menjalankan semua build berat secara otomatis untuk perubahan kecil; sebutkan tes yang dilewati dan alasannya.
3. Cara menjalankan ulang modul lokal yang berubah (`npm run dev` untuk semua layanan, atau salah satu `npm run dev:server`, `npm run dev:client`, `npm run dev:next`). Ingatkan untuk menghentikan proses dengan `Ctrl+C` sebelum build atau memulai server lain.
4. Status langkah GitHub/VPS: jelaskan apakah perubahan masih lokal, perlu di-commit/push/merge, atau sudah terpasang. Deploy otomatis hanya terjadi setelah commit masuk ke `main` dan workflow GitHub Actions berhasil. Jangan menyatakan VPS sudah diperbarui tanpa memeriksa hasil deploy.
5. Jika pengguna memang perlu deploy manual, sertakan perintah SSH/VPS tahap demi tahap atau tunjukkan bagian **Revisi dan pemeriksaan langsung di VPS** di bawah. Jangan mendorong perubahan kode langsung di VPS sebagai cara rutin.

Contoh pemeriksaan lokal di Windows PowerShell (jalankan dari terminal proyek):

```powershell
Set-Location C:\RekapBarisWeb
git status --short
git diff --check
npm run typecheck
npm run build
```

Jalankan hanya tes yang relevan bila tersedia, misalnya `npm run test:auth` untuk perubahan autentikasi. `npm run build` membangun Vite dan Next.js; hentikan server development lebih dahulu agar tidak membebani RAM 4GB. Untuk uji interaktif lokal, jalankan `npm run dev`, buka <http://localhost:5173>, lalu tekan `Ctrl+C` setelah selesai.

Alur produksi yang dianjurkan adalah: selesaikan revisi lokal → jalankan pemeriksaan yang relevan → buat branch dan commit → push branch → buat/merge Pull Request ke `main` → periksa hasil workflow **Deploy Rekap Baris to VPS** pada GitHub Actions. Jika workflow belum tersedia atau gagal karena koneksi server, ikuti perintah deploy manual pada bagian **4** (revisi manual) dan **Revisi dan pemeriksaan langsung di VPS**. Jangan menjalankan deploy manual bersamaan dengan workflow otomatis.

### Lindungi perubahan sebelum mulai

Sebelum mengedit, lihat perubahan yang sudah ada:

```bash
git status --short
```

Jika ada file yang berubah atau belum dilacak, anggap perubahan itu pekerjaan yang harus dipertahankan. Jangan menjalankan `git reset`, `git checkout` untuk membatalkan file, `git clean`, menghapus folder, atau menimpa file secara massal. Tinjau diff dan buat checkpoint di branch/commit setelah memastikan isinya aman, atau salin file yang sedang dikerjakan ke backup di luar folder proyek. Pastikan backup mencakup file baru yang belum dilacak. Jangan masukkan `.env`, kredensial, atau secret ke commit maupun backup yang dibagikan.

Sebelum revisi database, buat backup database dengan tool PostgreSQL yang tepercaya dan pastikan backup tersimpan di lokasi aman di luar folder proyek. Jangan mengandalkan salinan file migrasi sebagai backup data. Untuk migrasi yang berisiko atau database production, verifikasi backup dapat dipulihkan sebelum melanjutkan.

1. Pastikan terminal berada di folder root proyek yang berisi `package.json`. Hentikan aplikasi yang sedang berjalan dengan `Ctrl+C` di terminalnya; biarkan PostgreSQL tetap aktif. Jangan membuka proses server kedua.
2. Buat perubahan pada file yang diperlukan. Jangan mengubah `.env`, menghapus database, atau menjalankan seed ulang sebagai langkah rutin.
3. Jika menambah atau mengubah dependency, jalankan `npm install` agar `package.json` dan `package-lock.json` diperbarui bersama. Jika hanya perlu memasang ulang dependency yang sudah tercatat di lockfile, gunakan `npm ci`—tidak perlu menjalankan keduanya berurutan.
4. **Hanya jika mengubah model atau struktur di `prisma/schema.prisma`**, pastikan PostgreSQL dan `DATABASE_URL` menunjuk ke database development yang benar, backup database, lalu buat sekaligus terapkan migrasi:

   ```bash
   npx prisma migrate dev --name update_aplikasi
   ```

   `update_aplikasi` adalah nama migrasi umum yang bisa dipakai untuk perubahan skema apa pun; Prisma menambahkan penanda waktu sehingga nama itu boleh digunakan lagi untuk migrasi berikutnya. Nama tersebut hanya label riwayat migrasi, bukan perintah ajaib untuk mengubah database. Perubahan backend atau frontend saja **tidak** memerlukan migrasi dan tidak perlu menjalankan perintah ini. Jika mengubah skema, lanjutkan dengan:

   ```bash
   npx prisma validate
   npx prisma generate
   ```

5. Jalankan pemeriksaan proyek dari root. Langkah ini aman dijalankan untuk revisi database, backend, frontend, maupun gabungan:

   ```bash
   npm run test:auth
   npm run build:client
   ```

   Bila Anda mengubah aplikasi Next.js tambahan, periksa juga dengan `npm run build:next`. Jika sebuah pemeriksaan gagal, perbaiki error sebelum melanjutkan.
6. Jalankan satu server pengembangan (semua layanan di satu port):

   ```bash
   npm run dev
   ```

   Buka <http://localhost:5173>, uji layar dan alur yang berubah, lalu periksa API di <http://localhost:5173/api/health>. Semua rute (dashboard, halaman publik, portal peserta/juri, API) dilayani dari satu port itu. Bila hanya ingin menguji satu bagian, gunakan `npm run dev:server`, `npm run dev:client`, atau `npm run dev:next` satu per sesi. Sebelum berpindah ke mode lain, hentikan server dengan `Ctrl+C`; jangan menjalankan `npm start` bersamaan.

Jangan gunakan `prisma db push` untuk mengganti riwayat migrasi proyek. `migrate dev` membuat dan menerapkan migrasi di pengembangan lokal; untuk VPS, terapkan migrasi yang sudah tersimpan di Git dengan `npx prisma migrate deploy` setelah backup.

### Jika revisi menimbulkan error Prisma atau migrasi

Perubahan pada `schema.prisma` saja belum mengubah database. Prisma Client yang dibuat dari schema baru bisa meminta kolom yang belum tersedia di database, sedangkan database yang sudah berubah tetapi client lama masih dipakai juga dapat menyebabkan query gagal.

1. **`P2022: The column ... does not exist`** — schema/client dan database belum sinkron. Pastikan PostgreSQL aktif dan aplikasi memakai database yang benar, lalu dari root proyek jalankan:

   ```powershell
   npx prisma@6.19.3 migrate status
   # Buat backup, pastikan database development benar, lalu jalankan migrasi
   npx prisma@6.19.3 migrate dev --name sync_schema
   npx prisma@6.19.3 validate
   npx prisma@6.19.3 generate
   ```

   Setelah berhasil, periksa `npx prisma@6.19.3 migrate status`, hentikan dan mulai ulang `npm run dev:server`. Jika `migrate status` menyatakan database sudah up to date tetapi error tetap muncul, periksa apakah proses aplikasi memakai `DATABASE_URL` yang sama. Jangan menyalin atau mengirim isi `.env`; pastikan nama database dan host saja. Jangan menambahkan kolom manual sebelum memeriksa migrasi dan database target.

2. **`P3015: Could not find the migration file at migration.sql`** — ada direktori di `prisma/migrations` tanpa `migration.sql`, biasanya akibat migrasi kosong/terpotong. Jalankan `npx prisma@6.19.3 migrate status`, lalu periksa direktori migrasi yang disebutkan. Jika file SQL semestinya ada, pulihkan file itu dari Git/backup dengan nama persis `migration.sql`. Hanya jika direktori tersebut terbukti kosong dan tidak mewakili migrasi yang diterapkan atau tercatat di database, hapus direktori kosong itu saja, lalu ulangi `npx prisma@6.19.3 migrate status`. Jangan menghapus direktori migrasi lain atau file migrasi yang sudah dipakai.

3. **`P1001: Can't reach database server`** — PostgreSQL tidak berjalan atau host/port pada `DATABASE_URL` tidak dapat dijangkau. Periksa layanan PostgreSQL di Windows Services dan pastikan port database aktif (umumnya `5432`). Setelah layanan siap, jalankan kembali `npx prisma@6.19.3 migrate status`. Jangan mengubah kredensial `.env` tanpa memastikan nilai pengganti yang benar.

4. **`P3009` atau `P3018` (migrasi sebelumnya gagal)** — Prisma menghentikan migrasi berikutnya sampai migrasi gagal dipulihkan. Jangan reset database. Baca pesan SQL lengkap dan jalankan `npx prisma@6.19.3 migrate status` untuk mengetahui nama migrasinya. Sebelum mengubah database, buat backup PostgreSQL dan pastikan file backup tidak kosong serta dapat dibaca/didaftar oleh `pg_restore --list`.

   **Pemulihan khusus jika `20261202160000_event_registration_flow` gagal dengan `42701: column "paymentProofKey" ... already exists`:** kolom mungkin sudah dibuat oleh `prisma db push` atau percobaan terdahulu, sedangkan catatan migration masih gagal. Pastikan database yang dituju benar dan backup tersedia. Migration proyek ini menggunakan `ADD COLUMN IF NOT EXISTS` dan operasi indeks `IF EXISTS`/`IF NOT EXISTS` agar dapat melanjutkan dari kondisi parsial. Jika migration ini belum pernah berhasil diterapkan di lingkungan lain, jalankan dari root proyek:

   ```powershell
   npx prisma@6.19.3 migrate resolve --rolled-back 20261202160000_event_registration_flow
   npx prisma@6.19.3 migrate deploy
   npx prisma@6.19.3 migrate status
   ```

   Perintah pertama hanya memperbarui catatan status migration Prisma; ia tidak membatalkan atau menghapus perubahan tabel. `migrate deploy` kemudian menjalankan ulang SQL yang sudah dibuat idempoten. Pastikan hasil akhirnya menyatakan database up to date. Jika pesan error berbeda, objek/index yang ada tidak sesuai, migration sudah diterapkan di lingkungan lain, atau backup belum terverifikasi, **berhenti** dan minta pemeriksaan sebelum menjalankan `migrate resolve`, mengedit migration yang sudah diterapkan, atau membuat perubahan SQL manual. Jangan pernah memakai `migrate reset` untuk kasus ini.

   Di Windows, contoh membuat backup dari PowerShell dengan `pg_dump` (gunakan executable PostgreSQL yang terpasang dan sesuaikan nama server/database):

   ```powershell
   $backup = "$env:USERPROFILE\Documents\rekapbaris-backup.dump"
   & "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" --format=custom --no-owner --no-acl --file=$backup --host=localhost --port=5432 --username=postgres --dbname=rekapbaris
   if ($LASTEXITCODE -ne 0) { throw "Backup gagal; jangan lanjutkan migrasi." }
   & "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" --list $backup
   ```

   `pg_dump` akan meminta password PostgreSQL jika diperlukan. Ganti path versi PostgreSQL, username, dan database sesuai instalasi Anda. Simpan backup di luar folder proyek dan jangan mengirimkan password atau isi `.env`.

5. **`EPERM` saat `prisma generate` di Windows** — versi lama Prisma Client memakai DLL query engine native yang dikunci Windows selama backend berjalan. Proyek kini menggunakan Prisma Client `engineType = "client"` dengan adapter PostgreSQL (`pg`), sehingga Client tidak lagi memuat `query_engine-windows.dll.node` saat runtime dan generate tidak perlu mengganti DLL yang sedang dipakai. Setelah instalasi dependency dan satu kali regenerate berikut, error lock DLL ini seharusnya tidak muncul lagi:

   ```powershell
   npm install
   npm run prisma:generate
   ```

   Untuk migrasi awal dari Client lama, hentikan backend dari terminalnya dengan `Ctrl+C` sebelum generate pertama kali. Jangan menghapus atau mengganti file di `node_modules` secara manual.

Jika Prisma menawarkan reset database atau migrasi meminta menghapus/mengubah data, **batalkan dan berhenti dahulu**. Jangan menjalankan `prisma migrate reset`, menghapus database, atau menghapus riwayat migrasi untuk menghilangkan error; buat backup dan minta pemeriksaan sebelum tindakan yang berisiko data.

Ticket memiliki `ticketCode` unik secara global. Setelah migrasi guest checkout diterapkan, kode tiket baru dibuat melalui `src/utils/ticketCode.js`; indeks unik database tetap menjadi perlindungan terakhir terhadap benturan kode bersamaan.

Halaman publik E-Voting dan E-Ticketing dapat dibuka tanpa login, mengirim detail pembeli ke endpoint pembayaran Express, dan menampilkan pembayaran Midtrans Snap. Terapkan migrasi Prisma yang sudah tersedia sebelum checkout guest digunakan. Saat development, halaman Next.js tersedia di port `3001` (`/e-voting` dan `/e-ticketing`); pada Nginx, kedua path tersebut serta path lama `/ticketing` diarahkan ke Next.js. Checkout publik dibatasi 10 percobaan per IP dalam 15 menit; pembelian merchandise tetap memerlukan login.

Webhook Midtrans menerbitkan satu record per tiket setelah pembayaran lunas, menyimpan tautan QR PNG di setiap tiket, dan mengirim kode serta tautan QR lewat WhatsApp Fonnte. Vote yang lunas juga mengirim konfirmasi WA. Pastikan `FONNTE_TOKEN` tersedia dan `PUBLIC_APP_URL` (atau `APP_URL`) menunjuk ke host publik yang dapat mengakses `/api/tickets/{kode}/qr`. Pengiriman dicatat agar webhook duplikat tidak mengirim pesan berulang; bila pengiriman gagal, endpoint mengembalikan error supaya notifikasi dapat dicoba lagi.

## Tahap Awal — Push dari VS Code ke GitHub

Repositori proyek ini adalah <https://github.com/maximumaziz-pixel/RekapBarisWeb>. **Tahap Awal** memandu mengisi repositori itu dari VS Code di komputer Anda: menyiapkan Git dan login GitHub, mengenali remote `origin`, men-stage serta commit perubahan, lalu mengirimnya (**Push**) ke `main` melalui panel **Source Control**. Kegagalan yang khas pada kondisi repo ini—riwayat lokal dan GitHub yang tidak berhubungan—ditangani di bagian **C.5**.

Setelah perubahan masuk ke `main`, GitHub Actions memicu deploy otomatis ke VPS. Pemasangan aplikasi di VPS Helipod (bagian **1**), penghubungan GitHub ke VPS (bagian **2**), deploy ke VPS dan Hostinger/Cloudflare (bagian **3**), revisi manual (bagian **4**), dan auto deploy (bagian **5**) dibahas tepat di bawah.

### C. Push branch ke GitHub

Panduan ini menjelaskan koneksi VS Code ke repository GitHub untuk pengguna yang baru pertama kali melakukannya. **GitHub menyimpan salinan remote; VS Code mengelola salinan lokal.** Klik **Commit** hanya menyimpan snapshot di komputer. Perubahan baru terkirim ke GitHub setelah **Push**, **Sync Changes**, atau **Publish Branch** berhasil.

#### C.1. Siapkan GitHub dan VS Code

1. Pastikan Anda dapat masuk ke akun GitHub di <https://github.com>. Repository tujuan proyek ini adalah <https://github.com/maximumaziz-pixel/RekapBarisWeb>; buka halamannya dan pastikan pemilik serta nama repository benar. Jangan membuat repository baru karena repository ini sudah ada.
2. Pasang Git for Windows jika belum tersedia: <https://git-scm.com/download/win>. Setelah instalasi, tutup dan buka kembali VS Code.
3. Buka VS Code, klik ikon **Accounts** di kiri bawah, pilih **Sign in with GitHub**, lalu selesaikan otorisasi di browser dan kembali ke VS Code. Jika jendela browser menanyakan izin membuka VS Code, izinkan. Login ini menghubungkan akun VS Code; Git mungkin tetap meminta otorisasi saat Push pertama kali melalui browser atau Git Credential Manager.
4. Buka folder proyek melalui **File → Open Folder...**. Untuk proyek ini pilih `C:\RekapBarisWeb`, yaitu folder yang berisi `package.json`. Jangan membuka subfolder `src` sebagai workspace.
5. Buka panel **Source Control** dengan ikon cabang di Activity Bar atau `Ctrl+Shift+G`. Jika panel menawarkan **Initialize Repository**, berarti folder yang dibuka belum memiliki metadata Git. Jangan klik itu untuk proyek ini jika panel sudah menampilkan **Changes**, **Staged Changes**, atau riwayat commit—repository lokal sudah ada.

#### C.2. Kenali repository lokal dan remote

Sebelum menghubungkan atau mengirim perubahan, buka **Terminal → New Terminal** di VS Code dan jalankan:

```powershell
Set-Location C:\RekapBarisWeb
git status -sb
git remote -v
git branch -vv
```

- `git status -sb` menunjukkan branch aktif serta perubahan lokal. `M` berarti file berubah, `A` file baru yang di-stage, `??` file baru yang belum di-stage, dan `D` file terhapus. Jangan membatalkan perubahan yang tidak Anda kenali.
- `git remote -v` menunjukkan alamat GitHub bernama remote. Nama yang lazim adalah `origin`.
- `git branch -vv` menunjukkan branch aktif dan branch remote yang dilacak (upstream), jika sudah tersambung.

Jika repository **benar-benar belum memiliki remote**, tambahkan alamat dari halaman GitHub repository melalui **Code → HTTPS**:

```powershell
git remote add origin https://github.com/PEMILIK/NAMA-REPOSITORY.git
git remote -v
```

Ganti kedua bagian contoh dengan pemilik dan nama repository yang benar. Alternatif lewat VS Code: tekan `Ctrl+Shift+P`, jalankan **Git: Add Remote**, masukkan URL repository, lalu beri nama `origin`. Jika `git remote -v` sudah menampilkan `origin`, **jangan menambahkannya lagi**. Untuk memperbaiki URL remote yang keliru, pastikan URL tujuan lebih dahulu lalu gunakan:

```powershell
git remote set-url origin https://github.com/PEMILIK/NAMA-REPOSITORY.git
git remote -v
```

#### C.3. Stage dan commit dari Source Control

1. Pastikan perubahan yang akan disimpan sudah selesai diperiksa dan tes yang relevan sudah dijalankan. Panel Source Control menampilkan perubahan dalam **Changes** dan **Staged Changes**.
2. Di **Changes**, klik ikon **`+`** di samping file untuk men-stage file tersebut. Untuk men-stage semua file yang tampil, klik ikon **`+`** pada judul **Changes**. Jangan memilih Stage All sebelum memeriksa semua file—terutama jika workspace berisi perubahan lama atau pekerjaan lain.
3. Klik file di **Staged Changes** untuk membuka diff. Pastikan hanya perubahan yang memang akan menjadi satu commit. Jangan masukkan `.env`, token/password, file backup database, data pribadi, `node_modules`, atau output build yang tidak seharusnya dilacak. Untuk mengeluarkan file dari staging, klik ikon **`-`** di sampingnya (Unstage).
4. Isi kotak **Message** di bagian atas panel Source Control, misalnya `Perbaiki alur pendaftaran peserta`. Klik **Commit**. Jika VS Code menawarkan **Yes/Always** untuk stage otomatis, baca daftar file terlebih dahulu; pilih hanya jika memang ingin commit semua perubahan yang ditawarkan.
5. Setelah Commit, perubahan tersimpan di riwayat **lokal**. Commit belum mengirim apa pun ke GitHub. Pastikan branch dan status di status bar/panel Source Control sesuai tujuan sebelum melanjutkan.

#### C.4. Push dari VS Code ke GitHub

VS Code menyediakan tiga tombol berbeda di panel **Source Control**. Pilih sesuai kondisi branch:

| Tombol | Kapan muncul | Yang dijalankan |
| --- | --- | --- |
| **Publish Branch** | Branch aktif belum punya upstream di GitHub | `git push -u origin <branch>` |
| **Sync Changes** | Upstream sudah ada dan ada commit untuk dikirim/diambil | Pull (fetch + merge) lalu Push |
| **`...` → Push / Pull / Fetch** | Kapan saja, aksi terpisah | Hanya operasi yang dipilih |

1. Selesaikan commit dahulu (bagian C.3). Push tidak mengirim perubahan yang belum di-commit.
2. Perhatikan nama branch di sudut kiri bawah status bar VS Code.
3. Untuk branch baru yang belum pernah dikirim, klik **Publish Branch**, lalu selesaikan login GitHub bila diminta (pilih **Allow** saat browser menawarkan membuka VS Code).
4. Jika branch sudah punya upstream dan hanya ada commit lokal untuk dikirim, klik **Sync Changes** atau **`...` → Push**.

> **Jangan menekan Sync Changes secara membabi buta.** Sync menjalankan Pull lebih dahulu. Bila riwayat lokal dan GitHub berbeda, Pull dapat memicu konflik atau penolakan. Untuk repository ini, ikuti **C.5** sebelum menekan Sync.

#### C.5. Mengisi repository ini saat riwayat lokal dan GitHub berbeda

**Masalah yang terjadi pada `maximumaziz-pixel/RekapBarisWeb`:** `origin/main` di GitHub hanya berisi satu `Initial commit` yang tidak berhubungan dengan riwayat `main` lokal Anda. Karena tidak ada commit leluhur bersama (*unrelated histories*), Push/Sync biasa akan ditolak, dan Pull dapat gagal. Ketika hal ini terjadi:

- **Jangan** menekan **Sync Changes**, **Publish Branch**, atau memakai `git push --force`, `git reset`, atau menghapus `.git`.
- Ini bukan masalah login; yang diperlukan adalah menyatukan riwayat terlebih dahulu.

**Prosedur yang dianjurkan (tidak menghapus apa pun).** Buka **Terminal → New Terminal** di VS Code (`Ctrl+Backtick`), pastikan bekerja di `C:\RekapBarisWeb`, lalu:

1. **Amankan pekerjaan lokal.** Commit semua perubahan yang memang ingin dikirim (bagian C.3) dan pastikan `.env`, token, `node_modules/`, serta `uploads/` **tidak** ikut ter-commit. Folder tersebut sudah ada di `.gitignore`.
2. **Ambil informasi terbaru dari GitHub dan lihat posisinya:**

   ```powershell
   git fetch origin
   git log --oneline --graph --decorate --all -20
   ```

   Grafik akan menunjukkan dua riwayat yang tidak menyatu.
3. **Satukan commit GitHub ke `main` lokal tanpa menghapus riwayat Anda:**

   ```powershell
   git merge origin/main --allow-unrelated-histories --no-edit
   ```
4. **Jika muncul konflik**, VS Code membuka file yang bentrok dengan penanda `<<<<<<<` dan tombol di atasnya:
   - **Accept Current Change** = pakai versi lokal Anda (biasanya ini yang benar untuk README proyek).
   - **Accept Incoming Change** = pakai versi dari GitHub.
   Konflik dapat muncul di **lebih dari satu file**, bukan hanya `README.md`. Setelah menyelesaikan semua penanda, periksa daftar konflik dan stage seluruh file yang sudah ditinjau sebelum melanjutkan merge:

   ```powershell
   git status
   git add <file-yang-konflik>
   git commit --no-edit
   ```

   Ganti `<file-yang-konflik>` dengan setiap path yang tertulis sebagai *both modified* pada `git status`. Merge belum selesai sampai tidak ada lagi file berstatus konflik.
5. **Kirim ke GitHub** (sekarang menjadi Push normal, tanpa paksa):

   ```powershell
   git push origin main
   ```

   Atau klik **Sync Changes** di panel Source Control. Saat pertama kali, selesaikan otorisasi GitHub melalui browser bila diminta.

**Alternatif lanjutan (merusak, hanya bila disengaja).** Jika Anda yakin tidak memerlukan `Initial commit` di GitHub sama sekali, Anda boleh menimpanya:

```powershell
git push --force-with-lease origin main
```

Gunakan hanya bila paham bahwa ini **mengganti riwayat di GitHub**. Selalu gunakan `--force-with-lease`, jangan `--force` biasa, dan jangan pernah pada branch bersama yang sudah dipakai orang lain.

#### C.6. Setelah Push berhasil

1. Buka <https://github.com/maximumaziz-pixel/RekapBarisWeb>, periksa commit dan daftar file pada branch `main`. Untuk import awal ini, semua commit terkirim langsung ke `main`.
2. Untuk revisi berikutnya, biasakan bekerja di branch terpisah lalu buka Pull Request: pilih **Compare & pull request** atau **Pull requests → New pull request**, atur **base** `main` dan **compare** branch revisi, tinjau diff, lalu **Merge pull request** → **Confirm merge**.
3. Deploy otomatis berjalan **setelah workflow pada Tahap 5 disiapkan dan berhasil**; perubahan yang masuk ke `main` akan memicu workflow tersebut. Periksa tab **Actions** sebelum menyatakan VPS sudah diperbarui.
4. Untuk menyegarkan `main` lokal, gunakan **`...` → Pull** atau:

   ```powershell
   git switch main
   git pull origin main
   ```

> **Penting:** GitHub Actions hanya memulai deploy production ketika ada perubahan yang masuk ke `main`. Push ke branch kerja dan Pull Request yang belum di-merge **belum** memasang perubahan ke VPS.

## 1. Cara Setup Awal VPS Helipod.io (Ubuntu 22.04)

VPS: **Helipod.io `VPS B - Jakarta`** (`ap-jakarta`, 2 vCPU, 4 GB RAM, 60 GB SSD, Ubuntu 22.04). IP publik `43.173.53.91`, pengguna `ubuntu`, port `22`.

### 1.1. Akses SSH dan update sistem

Dari terminal **VS Code di komputer Anda**:

```bash
ssh ubuntu@43.173.53.91
```

Saat pertama kali, SSH menanyakan konfirmasi host; ketik `yes`. Lalu di dalam VPS:

```bash
# Ganti password user ubuntu (wajib saat pertama kali)
passwd

# Update dan upgrade sistem
sudo apt update && sudo apt upgrade -y
```

### 1.2. Buat Swap File 2 GB

Swap mencegah `npm run build` Next.js kehabisan RAM pada 4 GB.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile

# Permanen agar aktif setelah reboot
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Verifikasi
free -h
```

### 1.3. Konfigurasi Firewall (UFW)

> **Selalu buka port 22 lebih dahulu**, jika tidak Anda bisa terkunci dari VPS.

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status verbose
```

Pengingat: cek juga tab **Firewall** di dashboard Helipod.io. Helipod sudah mengizinkan port 22 dan 80; pastikan **TCP 443** ditambahkan di sana sebelum mengaktifkan HTTPS.

### 1.4. Install Stack Runtime (Git, Node.js v24.x, PM2, Nginx, PostgreSQL)

```bash
# Paket dasar
sudo apt install -y git curl build-essential ca-certificates gnupg

# Node.js v24.x (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
node --version
npm --version

# PM2 (process manager)
sudo npm install -g pm2

# Nginx
sudo apt install -y nginx
sudo systemctl enable --now nginx

# PostgreSQL + Certbot
sudo apt install -y postgresql postgresql-contrib certbot python3-certbot-nginx

# Verifikasi
nginx -v
psql --version
pm2 --version
```

### 1.5. Setup Database PostgreSQL

```bash
sudo -u postgres psql
```

Di prompt PostgreSQL, jalankan:

```sql
CREATE ROLE rekapbaris_user LOGIN PASSWORD 'GANTI_DENGAN_PASSWORD_DATABASE_YANG_KUAT';
CREATE DATABASE rekapbaris_db OWNER rekapbaris_user;
GRANT ALL PRIVILEGES ON DATABASE rekapbaris_db TO rekapbaris_user;
\q
```

Alternatif yang tidak meninggalkan password di riwayat perintah: buat role tanpa password, lalu set password secara interaktif dengan `\password`:

```sql
CREATE ROLE rekapbaris_user LOGIN;
\password rekapbaris_user
CREATE DATABASE rekapbaris_db OWNER rekapbaris_user;
GRANT ALL PRIVILEGES ON DATABASE rekapbaris_db TO rekapbaris_user;
\q
```

Uji koneksi (masukkan password saat diminta):

```bash
psql -h 127.0.0.1 -U rekapbaris_user -d rekapbaris_db -c '\conninfo'
```

---

## 2. Cara Hubungkan GitHub dan VPS

Deploy memakai **SSH Deploy Key** supaya VPS dapat menarik repo dari GitHub tanpa password. Jalankan di dalam VPS sebagai user `ubuntu`.

### 2.1. Generate SSH Key di VPS

```bash
ssh-keygen -t ed25519 -C "helipod-rekapbaris" -f ~/.ssh/id_ed25519 -N ""
```

### 2.2. Tampilkan Public Key

```bash
cat ~/.ssh/id_ed25519.pub
```

Salin keluaran di atas, lalu tempel ke **GitHub Repository → Settings → Deploy keys → Add deploy key**. Beri judul misalnya `Helipod VPS`, biarkan **Allow write access** tidak dicentang (cukup read-only untuk `git pull`), lalu **Add key**. Jangan pernah membagikan file private key (`~/.ssh/id_ed25519`).

### 2.3. Uji Koneksi SSH ke GitHub

```bash
ssh -T git@github.com
```

Jawab `yes` bila ditanya fingerprint. Jika berhasil, muncul pesan `Hi maximumaziz-pixel/RekapBarisWeb! You've successfully authenticated...`.

---

## 3. Cara Deploy Penerapan Project ke VPS dan ke Hostinger

### A. Deploy Aplikasi di VPS Helipod.io (`ubuntu@43.173.53.91`)

#### A.1. Siapkan folder dan clone repository

```bash
sudo mkdir -p /var/www/rekapbaris
sudo chown -R ubuntu:ubuntu /var/www/rekapbaris

git clone git@github.com:maximumaziz-pixel/RekapBarisWeb.git /var/www/rekapbaris
cd /var/www/rekapbaris
```

#### A.2. Buat file `.env` produksi

```bash
cp .env.example .env
nano .env
```

Isi template berikut (ganti semua nilai `GANTI_...`). Simpan dengan `Ctrl+O`, Enter, keluar dengan `Ctrl+X`:

```env
NODE_ENV=production

# Database PostgreSQL di VPS. DATABASE_POOL_MAX mengatur ukuran pool per proses agar kuat saat lonjakan vot/leaderboard.
DATABASE_URL=postgresql://rekapbaris_user:GANTI_PASSWORD_DATABASE@127.0.0.1:5432/rekapbaris_db?schema=public
DATABASE_POOL_MAX=20
DATABASE_IDLE_TIMEOUT_MS=60000
DATABASE_CONNECTION_TIMEOUT_MS=30000

# Express utama (port 3000)
PORT=3000
APP_URL=https://rekapbaris.com
CORS_ORIGINS=https://rekapbaris.com,https://www.rekapbaris.com
COOKIE_SECURE=true
UPLOAD_DIR=uploads
TRUST_PROXY_HOPS=2

# NextAuth / Next.js (port 3001)
NEXTAUTH_URL=https://rekapbaris.com
AUTH_TRUST_HOST=true
JWT_SECRET=GANTI_DENGAN_SECRET_ACAK_PANJANG_MINIMAL_32_KARAKTER

# Google OAuth (callback harus sama dengan Google Cloud Console)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=https://rekapbaris.com/api/auth/google/callback

# Integrasi Midtrans
MIDTRANS_SERVER_KEY=
MIDTRANS_CLIENT_KEY=
MIDTRANS_IS_PRODUCTION=false

# Integrasi Fonnte (WhatsApp)
FONNTE_TOKEN=
FONNTE_API_URL=https://api.fonnte.com/send

# SMTP Hostinger (email transaksional / reset password)
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_USER=noreply@rekapbaris.com
SMTP_PASS=GANTI_DENGAN_PASSWORD_MAILBOX
SMTP_FROM=noreply@rekapbaris.com

# Kontak admin WhatsApp di frontend
VITE_ADMIN_WHATSAPP=
```

> Jika password database memuat `@`, `/`, `:`, `#`, atau `?`, encode karakter tersebut (mis. `@` → `%40`) sebelum dimasukkan ke `DATABASE_URL`.

Kunci file agar hanya user `ubuntu` yang dapat membacanya:

```bash
chmod 600 .env
```

#### A.3. Install dependency, migrasi, dan build

```bash
cd /var/www/rekapbaris

npm ci
npx prisma generate
npx prisma migrate deploy
npm run build

# Folder upload yang dipakai aplikasi
mkdir -p uploads private-uploads
```

#### A.4. Jalankan aplikasi dengan PM2

```bash
cd /var/www/rekapbaris
pm2 start ecosystem.config.js --env production
pm2 save
```

Agar PM2 otomatis jalan setelah reboot, jalankan `pm2 startup`, jalankan perintah `sudo` yang dicetak, lalu simpan ulang daftar proses:

```bash
pm2 startup
# salin dan jalankan baris yang dicetak, contohnya:
# sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u ubuntu --hp /home/ubuntu

# Setelah unit startup terpasang, simpan ulang daftar proses:
pm2 save
```

Verifikasi:

```bash
pm2 status
curl --fail http://127.0.0.1:3000/api/health
```

PM2 menjalankan dua proses: `rekapbaris-web` (Express, port 3000) dan `rekapbaris-next` (Next.js, port 3001).

#### A.5. Pasang Nginx (HTTP sementara)

Konfigurasi produksi repo (`deploy/nginx/rekapbaris.conf`) memakai `listen 443 ssl` dengan sertifikat Let's Encrypt, sehingga **belum dapat dimuat sebelum sertifikat terbit** (bagian **B.5**). Untuk saat ini, pasang virtual host **HTTP saja** agar aplikasi dapat diuji melalui IP VPS:

```bash
sudo tee /etc/nginx/sites-available/rekapbaris >/dev/null <<'NGINX'
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    listen [::]:80;
    server_name rekapbaris.com www.rekapbaris.com 43.173.53.91;

    client_max_body_size 35m;

    location /socket.io/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
        proxy_socket_keepalive on;
    }

    location ^~ /_next/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ^~ /login { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
    location ^~ /register { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
    location ^~ /peserta/ { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
    location ^~ /e-voting { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
    location ^~ /e-ticketing { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
    location ^~ /e-tiketing { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGINX

sudo ln -sfn /etc/nginx/sites-available/rekapbaris /etc/nginx/sites-enabled/rekapbaris
sudo rm -f /etc/nginx/sites-enabled/default

sudo nginx -t
sudo systemctl reload nginx

# Uji dari dalam VPS
curl -I http://127.0.0.1/api/health
```

Konfigurasi HTTPS lengkap dari repo dipasang pada **B.5** setelah sertifikat terbit.

#### A.6. Backup otomatis harian (cron)

Skrip backup sudah tersedia di repo (`deploy/backup/rekapbaris-backup.sh`). Buat salinannya di home user:

```bash
cp /var/www/rekapbaris/deploy/backup/rekapbaris-backup.sh /home/ubuntu/backup-rekapbaris.sh
chmod +x /home/ubuntu/backup-rekapbaris.sh
```

Simpan password PostgreSQL untuk `pg_dump` (mode 0600):

```bash
echo '127.0.0.1:5432:rekapbaris_db:rekapbaris_user:GANTI_PASSWORD_DATABASE' > /home/ubuntu/.pgpass
chmod 600 /home/ubuntu/.pgpass
```

Uji sekali secara manual, lalu jadwalkan harian:

```bash
PGPASSFILE=/home/ubuntu/.pgpass DATABASE_NAME=rekapbaris_db PGUSER=rekapbaris_user PGHOST=127.0.0.1 PGPORT=5432 APP_DIR=/var/www/rekapbaris /home/ubuntu/backup-rekapbaris.sh
ls -lh /var/backups/rekapbaris

crontab -e
```

Tambahkan baris berikut (backup tiap hari pukul 02:15):

```cron
15 2 * * * PGPASSFILE=/home/ubuntu/.pgpass DATABASE_NAME=rekapbaris_db PGUSER=rekapbaris_user PGHOST=127.0.0.1 PGPORT=5432 APP_DIR=/var/www/rekapbaris BACKUP_DIR=/var/backups/rekapbaris RETENTION_DAYS=14 /home/ubuntu/backup-rekapbaris.sh >> /home/ubuntu/backup-rekapbaris.log 2>&1
```

Skrip mencadangkan database (`pg_dump`), folder `uploads/` dan `private-uploads/`, menghapus arsip lebih tua dari `RETENTION_DAYS`, dan menyalin ke penyimpanan luar bila `REMOTE` (rclone) diisi.

### B. Setup Email Hostinger hPanel dan DNS Cloudflare (`rekapbaris.com`)

#### B.1. Buat email di Hostinger hPanel

1. Masuk hPanel Hostinger → **Emails** → buat mailbox `noreply@rekapbaris.com` dengan password kuat.
2. Buka detail mailbox, catat: **SMTP host** `smtp.hostinger.com`, **port** `465` (SSL), **user** `noreply@rekapbaris.com`.
3. Catat record email dari halaman DNS Hostinger: **MX**, **TXT (SPF)**, **CNAME/DKIM**, dan **TXT (DMARC)**.

#### B.2. Pindahkan Nameserver ke Cloudflare (Free)

1. Cloudflare → **Add a site** → masukkan `rekapbaris.com` → pilih **Free**.
2. Salin dua nama nameserver Cloudflare (`xxx.ns.cloudflare.com`).
3. hPanel Hostinger → **Domain** → **DNS / Nameservers** → **Custom nameservers** → ganti dengan nameserver Cloudflare.
4. Tunggu status situs **Active** di Cloudflare.

#### B.3. Tabel DNS Records di Cloudflare

Di Cloudflare → **DNS** → **Records**:

| Jenis | Nama | Nilai | Proxy |
| --- | --- | --- | --- |
| A | `@` | `43.173.53.91` | **Proxied** (awan oranye) |
| A | `www` | `43.173.53.91` | **Proxied** (awan oranye) |
| MX | `@` | host MX Hostinger (prioritas dari panel) | **DNS only** (awan abu-abu) |
| TXT | `@` | nilai SPF Hostinger (`v=spf1 include:...`) | **DNS only** |
| CNAME | `hostinger._domainkey` | nilai DKIM Hostinger | **DNS only** |
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:dmarc@rekapbaris.com` | **DNS only** |

Salin nilai MX/SPF/DKIM **persis** dari Hostinger. Selama sertifikat HTTPS belum terbit (bagian **B.5**), biarkan record `A` sebagai **DNS only**; setelah HTTPS aktif, ubah `@` dan `www` ke **Proxied**.

#### B.4. Pengaturan Cloudflare

1. **SSL/TLS → Overview** → mode **Full (Strict)**.
2. **Speed → Optimization** → **Rocket Loader: OFF**. CSP di `backend/server.cjs` hanya mengizinkan skrip dari origin sendiri dan Midtrans, sehingga Rocket Loader harus dimatikan agar halaman tidak rusak.

#### B.5. Pasang SSL (Certbot / Cloudflare Origin SSL)

> Pastikan **TCP 443** sudah terbuka di tab **Firewall** dashboard Helipod.io.

Saat record `A` masih **DNS only** (bagian B.3), minta sertifikat untuk origin. Karena Nginx sudah memuat virtual host `rekapbaris.com` dari A.5, Certbot dapat mengenali domainnya:

```bash
sudo certbot --nginx -d rekapbaris.com -d www.rekapbaris.com --redirect
```

Setelah sertifikat terbit, **baru** pasang konfigurasi produksi dari repo (inilah yang berisi blok HTTPS, `real_ip_header CF-Connecting-IP` + rentang IP Cloudflare, dan Socket.IO). Certbot sudah menulis blok `443` pada file sementara A.5, sehingga Anda menggantinya dengan versi repo:

```bash
sudo cp /var/www/rekapbaris/deploy/nginx/rekapbaris.conf /etc/nginx/sites-available/rekapbaris
sudo ln -sfn /etc/nginx/sites-available/rekapbaris /etc/nginx/sites-enabled/rekapbaris
sudo nginx -t
sudo systemctl reload nginx
```

Ubah record `A` di Cloudflare menjadi **Proxied** dan pastikan mode SSL **Full (Strict)**. Verifikasi dari komputer Anda:

```bash
nslookup rekapbaris.com
curl -I https://rekapbaris.com/api/health
```

Jika pembaruan sertifikat otomatis nanti bentrok dengan proxy Cloudflare, kecualikan `/.well-known/acme-challenge/*` dari aturan *Always Use HTTPS*, atau pakai **Cloudflare Origin Certificate** di Nginx.

---

## 4. Cara Penerapan Jika Ada Revisi Setelah Online (Manual Update via Terminal)

### Di Terminal VS Code Lokal

```bash
cd C:\RekapBarisWeb
git status
git add .
git commit -m "Update rekapbaris"
git push origin main
```

### Di Terminal VPS Helipod.io

```bash
ssh ubuntu@43.173.53.91
```

Satu blok berurutan (backup dulu sebelum migrasi):

```bash
cd /var/www/rekapbaris && \
PGPASSFILE=/home/ubuntu/.pgpass APP_DIR=/var/www/rekapbaris DATABASE_NAME=rekapbaris_db /home/ubuntu/backup-rekapbaris.sh && \
git pull origin main && \
npm ci && \
npx prisma generate && \
npx prisma migrate deploy && \
npm run build && \
mkdir -p uploads private-uploads && \
pm2 reload ecosystem.config.js --env production --update-env && \
pm2 status && \
curl --fail http://127.0.0.1:3000/api/health
```

Jika `pm2 reload` gagal karena proses belum pernah dibuat, gunakan `pm2 start ecosystem.config.js --env production` lalu `pm2 save`. Jangan jalankan `prisma migrate reset` di VPS dan jangan menyalin `.env` dari komputer lokal.


### 4.3. Revisi dan pemeriksaan langsung di VPS

Perintah di bagian ini dijalankan **setelah masuk ke VPS melalui SSH**, dari folder `/var/www/rekapbaris`.

#### Jika hanya ingin memeriksa aplikasi

```bash
ssh ubuntu@43.173.53.91
cd /var/www/rekapbaris
pm2 status
pm2 logs rekapbaris-web --lines 100
pm2 logs rekapbaris-next --lines 100
curl --fail http://127.0.0.1:3000/api/health
```

Keluar dengan `exit`. Jangan menjalankan `npm run dev` di VPS untuk aplikasi production.

#### Jika hanya mengubah konfigurasi rahasia di VPS

Untuk perubahan SMTP, Midtrans, Fonnte, atau `APP_URL`, edit `.env` **di VPS**. Jangan mengunduh `.env` lalu mengirimnya ke GitHub:

```bash
cd /var/www/rekapbaris
nano .env
chmod 600 .env
pm2 reload ecosystem.config.js --env production --update-env
pm2 save
pm2 status
```

Uji endpoint dengan `curl --fail http://127.0.0.1:3000/api/health`. Jangan menaruh secret server pada variabel frontend `VITE_*`.

#### Jika mengubah kode aplikasi

Cara yang dianjurkan: ubah kode di komputer, jalankan tes, commit dan push branch, lalu merge Pull Request ke `main`. Setelah merge, GitHub Actions memperbarui VPS secara otomatis. Jangan mengedit file kode langsung di `/var/www/rekapbaris`: perubahan tersebut tidak ada di GitHub dan dapat hilang saat deploy berikutnya.

Jika GitHub Actions belum disiapkan atau perlu deploy manual sebagai pemulihan, jalankan blok pada bagian **4** di atas. Jalankan `npx prisma migrate deploy` hanya untuk migrasi yang sudah masuk ke Git, dan buat backup sebelum migrasi berisiko. Jika deploy otomatis sedang berjalan, tunggu status **Success** pada tab GitHub **Actions** dan jangan menjalankan deploy manual bersamaan.

Jangan menjalankan seed saat setiap deploy; seed hanya untuk membuat atau memperbarui akun awal. Simpan file `.env` dan folder `uploads/` saat memperbarui kode.

---
---

## 5. Atur Workflow Auto Deploy (GitHub Actions CI/CD)

### 5.1. Setup SSH Key CI/CD di VPS

```bash
ssh ubuntu@43.173.53.91

# Key khusus GitHub Actions (tanpa passphrase agar bisa dipakai non-interaktif)
ssh-keygen -t ed25519 -f ~/.ssh/github_actions_deploy -N ""

# Izinkan key ini login sebagai ubuntu
cat ~/.ssh/github_actions_deploy.pub >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys

# Batasi izin private key
chmod 600 ~/.ssh/github_actions_deploy

# Tampilkan private key HANYA untuk disalin ke GitHub Secret pada Langkah 5.2.
# Jangan tempelkan hasilnya ke chat, commit, PR, log, atau percakapan AI mana pun.
cat ~/.ssh/github_actions_deploy
```

Salin keluaran `cat` di atas **hanya** ke kolom nilai Secret `VPS_SSH_KEY` di GitHub. Setelah disimpan di GitHub, private key cukup berada di VPS (`~/.ssh/github_actions_deploy`) dan tidak perlu dibagikan ke mana-mana. Jika Anda memakai Copilot/AI untuk membantu, minta ia merujuk **nama** Secret, bukan isinya.

### 5.2. Setup Secrets di GitHub

**GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**:

| Nama | Nilai |
| --- | --- |
| `VPS_HOST` | `43.173.53.91` |
| `VPS_USER` | `ubuntu` |
| `VPS_SSH_KEY` | isi private key `~/.ssh/github_actions_deploy` |
| `VPS_PORT` | `22` |

### 5.3. File `.github/workflows/deploy.yml`

File di bawah otomatis jalan setiap `push` ke branch `main` dan menjalankan backup database beserta `uploads/` dan `private-uploads/`, `npm ci`, `npx prisma generate`, pemeriksaan status migrasi tanpa menerapkannya, `npm run build`, lalu `pm2 startOrReload ecosystem.config.js --env production` di VPS. Workflow berhenti bila masih ada migrasi yang belum diterapkan.

```yaml
name: Deploy Rekap Baris to VPS

on:
  push:
    branches:
      - main

permissions:
  contents: read

concurrency:
  group: rekapbaris-production
  cancel-in-progress: false

jobs:
  deploy:
    name: Deploy production
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - name: Deploy over SSH
        uses: appleboy/ssh-action@v1.2.2
        with:
          host: ${{ secrets.VPS_HOST }}
          username: ${{ secrets.VPS_USER }}
          key: ${{ secrets.VPS_SSH_KEY }}
          port: ${{ secrets.VPS_PORT }}
          command_timeout: 15m
          script: |
            set -eu
            export PATH=$PATH:/usr/local/bin:~/.nvm/versions/node/$(ls ~/.nvm/versions/node 2>/dev/null | tail -n 1)/bin
            cd /var/www/rekapbaris

            PGPASSFILE=/home/ubuntu/.pgpass DATABASE_NAME=rekapbaris_db PGUSER=rekapbaris_user PGHOST=127.0.0.1 PGPORT=5432 APP_DIR=/var/www/rekapbaris /home/ubuntu/backup-rekapbaris.sh

            git fetch origin main
            git merge --ff-only origin/main
            npx prisma migrate status
            npm ci
            npx prisma generate
            npm run build
            mkdir -p uploads private-uploads

            pm2 startOrReload ecosystem.config.js --env production --update-env
            pm2 save
            curl --fail --silent --show-error --retry 5 --retry-delay 2 --retry-connrefused http://127.0.0.1:3000/api/health
            curl --fail --silent --show-error --retry 5 --retry-delay 2 --retry-connrefused http://127.0.0.1:3001/login
```

Setelah membuat file ini, commit dan push ke `main`. Buka tab **Actions** di GitHub dan pastikan run terbaru berstatus **Success**.

> **Jika database berubah:** sertakan migrasi Prisma (`prisma/migrations/`) yang sudah diuji dan ditinjau. Workflow hanya menjalankan `npx prisma migrate status` untuk memeriksa status tanpa mengubah database; deploy akan berhenti jika migrasi belum diterapkan. Terapkan migrasi secara manual setelah persetujuan dan backup terverifikasi. Jangan memakai `migrate dev` di VPS.

---

## Integrasi opsional

- **Midtrans:** mulai dengan Sandbox. Atur server key dan client key di `.env`. Endpoint notifikasi production adalah `https://rekapbaris.com/api/payments/midtrans/notification`.
- **Google OAuth:** callback production adalah `https://rekapbaris.com/api/auth/google/callback`. Google OAuth dipakai akun publik, bukan login username staf.
- **Fonnte:** isi `FONNTE_TOKEN` untuk mengirim pemulihan password ke nomor WhatsApp akun publik yang terdaftar.
- **SMTP:** isi pengaturan `SMTP_*` (Hostinger) untuk email transaksi.

## Jika terjadi masalah

| Masalah | Yang perlu diperiksa |
| --- | --- |
| `Can't reach database server` | PostgreSQL berjalan dan `DATABASE_URL` menunjuk ke database yang benar. |
| `P1000` atau autentikasi database gagal | Nama pengguna/password PostgreSQL di `DATABASE_URL`; encode karakter khusus URL. |
| Port 3000 sudah digunakan | Hentikan proses aplikasi lain yang memakai port tersebut. |
| Login staf gagal | Username benar dan password berasal dari `.env` saat seed terakhir dijalankan. |
| Domain tidak bisa dibuka | DNS `@` dan `www` di Cloudflare, status Nginx, firewall (termasuk TCP 443 di Helipod), serta sertifikat HTTPS. |
| Halaman 502 Bad Gateway | PM2 tidak berjalan. Jalankan `pm2 status` dan `pm2 logs`; pastikan kedua proses `online`. |
| Upload pendaftaran gagal | `client_max_body_size` di Nginx (35m) dan `client_body_timeout`; periksa juga batas 32 MB di aplikasi. |
| API tidak sehat di VPS | `pm2 status`, `pm2 logs rekapbaris-web`, dan `curl http://127.0.0.1:3000/api/health`. |
| Rocket Loader bentrok CSP | Pastikan **Rocket Loader OFF** di Cloudflare (Speed → Optimization). |
| Next.js gagal start karena cache terkunci | Tidak ada proses `npm run dev:next` lain yang aktif. Hentikan dengan `Ctrl+C` lalu jalankan ulang |

## Menjaga keamanan

- Jangan mengirimkan atau memasukkan `.env` ke Git.
- Gunakan password unik untuk database dan semua akun staf.
- Batasi akses SSH (`chmod 600 ~/.ssh/*`) dan simpan backup database di tempat aman.
- Aktifkan HTTPS sebelum menerima login atau pembayaran publik.
- Jangan menaruh secret server pada variabel frontend `VITE_*`.
