# Stage 3A — Audit Migrasi Dashboard Admin & Super Admin

## 1. Ringkasan kondisi saat ini

Dashboard Admin dapat dibuka melalui `/dashboard`; `/admin` mengalihkan pengguna ke `/dashboard`. Route Next memeriksa sesi melalui `getExpressUser()` dan memilih dashboard berdasarkan role. `ADMIN`, `TEAM`, dan `TIM_REKAP` diarahkan ke `AdminDashboardClient`.

Sebagian besar UI Admin yang tampil di Next bukan implementasi Next yang berdiri sendiri. `AdminDashboardClient` memuat `DashboardPage` dari `src/App.jsx` secara dinamis dengan SSR dimatikan. `DashboardPage` selanjutnya memakai komponen-komponen `src/components/` yang juga merupakan sumber UI Vite. Dengan demikian, fitur dashboard memang terhubung di route Next, tetapi masih memiliki ketergantungan langsung pada source frontend Vite. Vite belum dapat dipensiunkan hanya berdasarkan keberadaan route ini.

Data dan aksi Admin dipanggil melalui `/api/...` ke Express; pada konfigurasi Nginx yang diperiksa, prefix umum `/api/` diteruskan ke backend Express. Handler Express yang diperiksa melakukan pemeriksaan sesi dan/atau pemeriksaan role, kepemilikan event, atau permission per event sesuai endpoint. Tidak ditemukan indikasi bahwa panel Admin utama menggunakan data contoh/statis.

**Status keseluruhan: parsial untuk migrasi arsitektur; fungsi utama telah dirender dan dihubungkan pada route Next melalui komponen bersama.** Temuan kebijakan akses detail transaksi perlu ditinjau sebelum menyatakan kesiapan produksi.

Audit ini bersifat baca-saja. Tidak ada source, konfigurasi, akun, role, assignment, database, atau deployment yang diubah. Stage 2A tidak diaudit ulang; route sesi Express diperlakukan sebagai kontrak yang telah disepakati.

Worktree sudah memiliki perubahan lokal sebelum audit, termasuk pada `src/App.jsx`, `backend/server.cjs`, `prisma/schema.prisma`, dan konfigurasi deployment. Temuan di bawah menggambarkan source yang ada pada working tree; audit ini tidak mengatribusikan perubahan tersebut ke pekerjaan Stage 3A atau menyatakan seluruhnya sudah committed.

## 2. Inventaris fitur Admin

| Fitur | Implementasi Vite | Implementasi pada route Next | Endpoint Express / alur | Status dan bukti |
|---|---|---|---|---|
| Ringkasan dashboard | `DashboardPage` di `src/App.jsx` | Route memakai `AdminDashboardClient`, yang mengimpor `DashboardPage` yang sama | `GET /api/admin/summary`; data awal juga mengambil pengguna, metrik, event, pembayaran, produk, pesanan merchandise dan katalog | **Terhubung, UI sama; migrasi source parsial.** Statistik akun/event, voting, tiket, produk dan pendapatan berasal dari response backend. |
| Navigasi desktop/mobile | Sidebar, menu kategori, dan navigasi mobile pada `DashboardPage` | Komponen yang sama dirender di Next | Perubahan section lokal pada client; data panel memakai endpoint masing-masing | **Terhubung dan shared.** Section tersimpan di state lokal, bukan route individual. |
| Manajemen akun | `UserManagementDashboard` | Komponen yang sama dipasang pada section `users` | `GET /api/admin/users`, `/metrics`, `POST /api/admin/users`, `PATCH /api/admin/users/:id/status`, `GET /api/admin/users/:id/identity-document` | **Terhubung.** Ada kategori role, filter pending, detail akun/dokumen, pembuatan akun Peserta/Penyelenggara/Juri, persetujuan dan penolakan. Tidak ditemukan form pengubahan role/permission. |
| Penghapusan akun khusus | UI konfirmasi dalam `UserManagementDashboard` | Sama, callback diteruskan oleh `AdminDashboardClient` | `DELETE /api/admin/users/:id` | **Terhubung dengan batasan backend.** Endpoint membatasi identitas Super Admin, menolak penghapusan akun sendiri/role tertentu, dan memeriksa relasi yang menghalangi penghapusan. Tidak ada operasi penghapusan yang dijalankan dalam audit ini. |
| Manajemen dan moderasi event | `EventManagementSection` pada section `events` | Komponen Vite yang sama; callback create/update/status diberikan Next wrapper | `GET /api/admin/events`, `POST /api/events`, `PATCH /api/events/:id`, `PUT /api/events/:id/poster`, `PATCH /api/admin/events/:id/status` | **Terhubung; backend membatasi status/owner.** Staff melihat daftar global, Organizer dibatasi ke event miliknya. Admin/Team dapat meninjau status. |
| Pendaftar, verifikasi, daftar ulang dan detail | `RegistrationManagement` dan `EventManagementSection` | Komponen bersama; callback memanggil Express | `GET /api/admin/events/:id/participants`, `GET /api/admin/registrations/:id/preview`, `GET /api/admin/registrations/:id/files/:key`, `PATCH /api/admin/registrations/:id/status`, `PATCH /api/admin/registrations/:id/re-registration` | **Terhubung.** Backend memeriksa staff, pemilik event, atau permission staf event sebelum membuka detail/berkas atau memproses pendaftaran. |
| Rekap event | `EventSummaryDashboard` | Komponen bersama | `GET /api/admin/events/:id/summary` | **Terhubung.** Endpoint staff; ringkasan diambil saat panel meminta event tertentu. |
| Konfigurasi peserta dan tingkatan penilaian | `ParticipantConfigurationSection`, `ScoringConfigSection` | Komponen bersama | `GET/PATCH /api/admin/scoring/:eventId`, `/tiers`, `/settings`, `/participants`, `/participants/:registrationId/tier`, serta endpoint format penilaian | **Terhubung; perlu uji alur penuh.** Endpoint terdaftar di Express dan dipanggil oleh komponen. |
| Edit nilai, penalti dan leaderboard | `ScoringModule` | Komponen bersama | `/api/admin/scoring/:eventId`, `/ranking`, `/audit`, `/participants/:registrationId/recap`, `/upload`, `/publication`, dan endpoint lock tier | **Terhubung.** UI membuka kunci submission hanya untuk role `ADMIN`; Express memakai `requireAdmin` pada endpoint unlock. Endpoint scoring lain memakai staff/owner/permission checks sesuai rute. |
| Konfigurasi peringkat dan pengumuman | `ScoringConfigSection` serta `ScoringModule` | Komponen bersama | Endpoint scoring, format, publication, ranking dan audit di atas | **Terhubung melalui komponen bersama.** Belum ada hasil uji runtime yang membuktikan setiap aksi pada Next. |
| E-Voting | `VotingConfigCard` | Komponen bersama | `GET/PUT /api/admin/events/:id/voting-config` dan scoring event | **Terhubung.** Harga hanya untuk Admin di UI dan backend; Organizer hanya dapat mengelola event miliknya. |
| E-Ticketing | `TicketingConfigCard` | Komponen bersama | `GET/PUT /api/admin/events/:id/ticket-config` | **Terhubung dengan batas role.** Backend mengizinkan Admin atau pemilik event untuk mengubah konfigurasi; data kategori yang dikembalikan berbeda untuk role tertentu. |
| QR Scanner | `QRScanner` | Komponen bersama pada section `scanner` | Request scanner dipanggil dari komponen; endpoint spesifik perlu diuji pada skenario Admin | **UI terpasang, runtime belum diuji dalam audit.** |
| Rekap transaksi | Section `payments` pada `DashboardPage` | Sama, data diambil saat bootstrap dashboard | `GET /api/admin/payments`; `GET /api/admin/summary` juga mengembalikan agregat pendapatan | **Terhubung; temuan kebijakan P1.** Endpoint detail menggunakan `requireStaff`, yang mencakup Admin, Team, dan Tim Rekap. Lihat bagian temuan. |
| Katalog dan merchandise | `CatalogManagementSection`, `MerchandiseAdminSection` | Komponen bersama; form/action callback diteruskan wrapper Next | `/api/admin/catalog`, `/api/admin/products`, `/api/admin/product-variants/:id`, `/api/admin/merch/orders`, `/api/admin/products/image` | **Terhubung.** Endpoint yang diperiksa memakai autentikasi dan `requireStaff`. |
| Profil dan logout | Modal profil serta aksi logout pada shell dashboard | Modal profil dan logout diberikan oleh wrapper Next | Profile melalui `/api/account/...`; logout lewat jalur autentikasi Express | **Terhubung sesuai wiring yang diperiksa.** Detail kontrak autentikasi tidak ditinjau ulang pada audit ini. |

### Data, pencarian, filter, pagination, dan state

- Manajemen akun menyediakan filter kategori role dan filter status `PENDING`, tetapi tidak ditemukan pencarian teks atau pagination pada `UserManagementDashboard`.
- `GET /api/admin/users` membatasi hasil ke maksimum 500 akun. UI tidak menyediakan indikator atau pemuatan halaman berikutnya; daftar lebih dari 500 berpotensi tidak lengkap.
- `GET /api/admin/payments` membatasi hasil ke 100 pembayaran terbaru. Panel tidak menyediakan pencarian, filter, atau pagination dan tidak menampilkan empty-state khusus ketika array kosong.
- Daftar event dimuat sekaligus. Event management mengelompokkan event berdasarkan status terlaksana dan memiliki detail/aksi pendaftaran; tidak ditemukan pagination di jalur panel Admin yang diperiksa.
- UI akun, event, serta modal memiliki empty/error/loading state. `AdminDashboardClient` menampilkan error untuk kegagalan bootstrap dan action. Berbeda dari jalur Vite yang membungkus `DashboardPage` dengan `SectionErrorBoundary`, wrapper Next tidak memasang boundary tersebut; kegagalan render komponen dapat memiliki pemulihan yang berbeda.
- Scanner menggunakan `/api/scan/search`, `/api/scan/re-registration`, dan `/api/scan/ticket`. Route memeriksa role dan, untuk Organizer/staf event, membatasi event/permission. Endpoint scan tiket dan daftar ulang mengubah status pemakaian saat dipanggil; tidak ada scan yang dilakukan dalam audit.

## 3. Inventaris fitur Super Admin

Tidak ditemukan role literal `SUPER_ADMIN` pada enum `UserRole` maupun pada set `STAFF_ROLES`. `prisma/seed.js` mendefinisikan akun bernama Super Admin sebagai role `ADMIN` dengan default username `monkey_d_luffy`. Backend `backend/super-admin.cjs` mengidentifikasi hak khusus dari username tersebut atau email yang cocok dengan `SUPER_ADMIN_EMAIL`.

Hak khusus yang ditemukan pada dashboard adalah `canDeleteUsers`, yang dikirim dari Express pada objek pengguna. UI menampilkan tombol hapus berdasarkan flag itu; backend memeriksa ulang `isSuperAdminUser` pada `DELETE /api/admin/users/:id`. Admin biasa tidak diberi izin oleh pemeriksaan backend kecuali identitasnya cocok dengan kriteria khusus tersebut. UI konfirmasi juga menyebut tindakan Super Admin dan menjelaskan bahwa relasi/riwayat tertentu menjadi blocker atau tetap dipertahankan.

Implikasi:

- Tidak ada dashboard, menu, badge, atau role terpisah bernama “Super Admin”; akun khusus ditampilkan sebagai “Admin”.
- Tidak boleh menyimpulkan hak Super Admin dari label atau role Admin saja. Sumber hak khusus adalah predicate backend, bukan nama menu.
- Form UI pembuatan akun secara eksplisit tidak menawarkan role Admin/Team; tidak ditemukan UI manajemen role atau permission.
- Identitas berdasarkan username/email merupakan aturan yang benar-benar ditemukan di source; audit ini tidak memverifikasi konfigurasi environment atau akun produksi.

## 4. Perbandingan Vite dan Next.js

| Area | Vite | Next.js saat ini | Kesimpulan |
|---|---|---|---|
| Entry dashboard | `src/App.jsx` mengenali `/dashboard` dan `/admin`, lalu merender `DashboardPage` untuk `ADMIN`, `TEAM`, `TIM_REKAP` | `app/dashboard/page.jsx` memeriksa sesi dan role; `app/admin/page.jsx` redirect ke `/dashboard` | **Setara pada akses dasar**, tetapi route Admin adalah alias; section belum menjadi route tersendiri. |
| UI dan komponen | `DashboardPage` serta panel berada di `src/App.jsx` dan `src/components/` | `AdminDashboardClient` mengimpor `DashboardPage` dan beberapa helper/componen Vite langsung | **Fungsi tersedia tetapi belum dipisahkan dari frontend Vite.** Ini merupakan blocker migrasi arsitektur, bukan bukti panel tidak dapat tampil di Next. |
| Pengambilan data | Vite menggunakan delapan request staff yang sama dan mempertahankan data terakhir bila suatu request gagal | Next memakai delapan request paralel dengan `Promise.allSettled`; jika ada kegagalan, nama data gagal dilaporkan | **Sebagian besar setara.** Penanganan data/error berbeda: di Next, hasil gagal tidak selalu mengganti nilai lama, tetapi error bootstrap dapat menghentikan tampilan jika ringkasan tidak tersedia. |
| Aksi event | Handler event pada `src/App.jsx` mengirim payload dan upload ke Express | Handler terpisah di `AdminDashboardClient` mengirim endpoint/payload yang sepadan | **Paritas source tampak**, belum dibuktikan melalui E2E Next. |
| Kegagalan upload poster saat edit event | Vite menangkap error poster secara terpisah, melaporkan bahwa detail event sudah tersimpan, lalu meneruskan refresh | Next wrapper membiarkan error upload keluar ke handler umum; event mungkin sudah tersimpan di Express tetapi refresh dashboard terlewati dan UI melaporkan pembaruan gagal | **Perbedaan perilaku terverifikasi di source;** perlu samakan penanganan partial success. |
| Refresh setelah create/edit event | Vite juga memanggil `refreshPublicData()`; pesan create menyatakan bahwa event Admin langsung aktif | Next wrapper hanya memanggil `refreshDashboard()` dan menampilkan pesan umum “Event berhasil diajukan.” | **Perbedaan perilaku/feedback.** Event dashboard ter-refresh, namun data publik tidak di-refresh dari wrapper dan informasi status Admin lebih umum. |
| Aksi akun, produk, order, dan katalog | Vite memasok callback dan refresh data | Next memasok callback serupa dari `AdminDashboardClient` ke `DashboardPage` | **Terhubung.** Masih memakai UI Vite; backend menjadi pemilik aturan. |
| Perlindungan UI | Menu dashboard tersedia untuk staff; beberapa aksi dibedakan oleh role | Role routing Next membatasi halaman staff; panel dan conditional UI yang sama tetap dipakai | **UI bukan kontrol otorisasi.** Endpoint Express perlu tetap menjadi enforcement, sebagaimana handler yang diperiksa. |
| Layout responsif | Sidebar desktop, menu mobile/drawer di komponen bersama | Komponen yang sama digunakan di Next | **UI responsif terbawa**, belum ada verifikasi browser/resolusi berbeda. |
| Error boundary | Vite membungkus dashboard staff dengan `SectionErrorBoundary` | `AdminDashboardClient` tidak membungkus `DashboardPage` dengan boundary itu | **Perbedaan perilaku** pada kegagalan render; rekomendasi uji dan samakan fallback sebelum memindahkan UI. |
| Data statis | Data dashboard berasal dari API Express | Data dashboard berasal dari API Express | **Tidak ditemukan data contoh/statis** untuk panel Admin utama dalam wiring yang diperiksa. |
| Komponen tidak terpakai | Komponen dashboard utama dipakai oleh entry Vite | Semua panel utama terhubung melalui section `DashboardPage` | **Tidak ditemukan panel Admin utama yang orphan** pada jalur yang diperiksa. `EventStaffManagement` digunakan pada menu Organizer, bukan menu Admin. |

## 5. Pemetaan endpoint Express dan otorisasi yang diperiksa

| Domain | Endpoint yang dipakai/terkait UI | Pemeriksaan backend yang ditemukan |
|---|---|---|
| Ringkasan | `/api/admin/summary` | `requireAuth`, `requireStaff` |
| Akun | `/api/admin/users`, `/metrics`, `/:id/identity-document`, `POST /api/admin/users`, `PATCH /:id/status` | `requireAuth`, `requireStaff`; status menolak target staff. |
| Penghapusan akun | `DELETE /api/admin/users/:id` | `requireAuth`, kemudian `isSuperAdminUser`; ada batas role target, larangan hapus diri sendiri, pemeriksaan relasi dan blocker. |
| Event | `/api/admin/events`, `/api/admin/events/:id/status`, `/api/events`, `/api/events/:id`, `/api/events/:id/poster` | Daftar membatasi role di handler dan menyaring event Organizer berdasarkan `organizerId`; perubahan status memeriksa staff/owner dan transisi status. Create/update juga memiliki pemeriksaan role/owner di handler yang sesuai. |
| Pendaftar | `/api/admin/events/:id/participants`, `/api/admin/registrations/:id/preview`, `/files/:key`, `PATCH /status`, `PATCH /re-registration` | Pengecekan staff, owner event, atau permission `registrations` staf event pada resource terkait. |
| Rekap event | `/api/admin/events/:id/summary` | `requireAuth`, `requireStaff` |
| Scoring | `/api/admin/scoring/*`, `/api/admin/scoring-formats*`, `/api/admin/events/:eventId/judge-assignments`, `/api/admin/assign-judge` | Campuran `requireStaff`, `requireStaffOrOwnedEvent`, dan `requireAdmin`; endpoint spesifik memeriksa akses event/permission. Unlock submission memakai `requireAdmin`. |
| Voting | `/api/admin/events/:id/voting-config` | Staff/owner; perubahan `pricePerVote` ditolak selain `ADMIN`. |
| Ticketing | `/api/admin/events/:id/ticket-config` | Baca memakai staff/owner; perubahan memakai `requireAdminOrOwnedEvent` (Admin atau Organizer pemilik). |
| Pembayaran | `/api/admin/payments` | `requireAuth`, `requireStaff`; response berisi pembayaran dan identitas dasar pengguna, event/produk. |
| Katalog/merchandise | `/api/admin/catalog*`, `/api/admin/products*`, `/api/admin/product-variants/:id`, `/api/admin/merch/orders*` | Endpoint yang diperiksa memakai `requireAuth`, `requireStaff`. |
| Manajemen staf event | `/api/organizer/events/:eventId/staff*` | `requireEventOwnerOrAdmin`; komponen `EventStaffManagement` berada pada menu Organizer, tidak pada menu Admin. API memungkinkan Admin tetapi tidak ditemukan tombol/menu Admin untuk memanggilnya. |

`requireStaff` secara eksplisit terdiri dari role `ADMIN`, `TEAM`, dan `TIM_REKAP`. `requireAdmin` hanya menerima role `ADMIN`. Role Organizer dan staf event memiliki pembatasan kepemilikan/permission pada handler yang diperiksa; tidak ditemukan alasan untuk menganggap akses admin UI memberi akses lintas event kepada mereka.

## 6. Temuan berdasarkan prioritas

### P1

1. **Detail transaksi dapat diakses oleh Team/Tim Rekap, bukan hanya Admin/Super Admin.** Panel Next/Vite menampilkan daftar pembayaran dari `GET /api/admin/payments`; handler memakai `requireStaff`, dan `STAFF_ROLES` mencakup `TEAM` serta `TIM_REKAP`. Response memuat nama/email pengguna, `orderId`, status, tanggal, event/produk, dan nominal. Ini tidak sesuai dengan kebijakan yang diberikan bahwa detail transaksi terbatas pada Admin/Super Admin. Ringkasan dashboard juga mengirim agregat pendapatan ke role staff. Tidak ada source yang diubah; kebijakan agregat perlu dikonfirmasi, sedangkan akses detail perlu ditangani sebelum produksi jika batas yang disepakati berlaku.

### P2

2. **Dashboard Next masih bergantung pada source Vite.** `AdminDashboardClient` melakukan dynamic import `DashboardPage` dari `src/App.jsx`; sebagian panel juga diimpor dari `src/components/`. Menghapus/mengubah source Vite saat pensiun dapat memutus dashboard Next. Migrasi arsitektur belum selesai walaupun route Next tersedia.

3. **Super Admin bukan role terpisah dan tidak divisualisasikan sebagai role khusus.** Role schema tidak mencantumkan `SUPER_ADMIN`; seed menggunakan role `ADMIN`; hak spesifik berasal dari username atau email konfigurasi. UI menampilkan label “Admin”. Pertahankan predicate backend dan proses manual reconciliation; jangan mengubah/menaikkan role berdasarkan label.

4. **Tidak ditemukan manajemen role/permission pengguna pada UI Admin.** Kategori akun hanya filter; aksi akun yang ada adalah pembuatan jenis terbatas, approval/rejection, detail, dan penghapusan khusus. Tidak ditemukan endpoint dashboard untuk mengubah role atau hak akses pengguna. Jika kebutuhan audit mengharuskan fitur itu, treat sebagai belum tersedia—jangan menganggap filter kategori sebagai manajemen role.

5. **Endpoint manajemen staf event dapat digunakan Admin tetapi tidak mempunyai menu Admin.** `EventStaffManagement` dipakai pada section Organizer dan endpoint Express menerima Admin atau pemilik event. Tidak ditemukan akses dari navigasi Admin. Catat sebagai API yang belum memiliki akses UI Admin, bukan sebagai fitur Admin yang sudah dipindahkan.

6. **Batas data akun/pembayaran dapat menyebabkan daftar tidak lengkap.** API akun maksimum 500 dan API pembayaran maksimum 100, sementara UI tidak menyediakan pencarian/pagination. Perlu verifikasi volume produksi dan desain pagination sebelum menilai kelengkapan data.

### P3

7. **Penanganan partial success upload poster saat edit event berbeda.** Vite melaporkan bahwa event sudah disimpan dan tetap memuat ulang data setelah upload poster gagal. Next dapat menampilkan kegagalan umum dan melewati refresh meskipun patch event berhasil. Samakan pesan dan refresh state agar status tersimpan tidak ambigu.

8. **Refresh event publik dan pesan create berbeda.** Vite menyegarkan data publik dan memberi keterangan bahwa event Admin langsung aktif; wrapper Next hanya menyegarkan dashboard dan memberi pesan generik. Verifikasi UX setelah menavigasi antar-route Next.

9. **Error boundary tidak sama.** Jalur Vite membungkus dashboard dengan `SectionErrorBoundary`; wrapper Next tidak. Uji error render komponen lazy dan sediakan pemulihan yang konsisten.

10. **Panel transaksi tidak menunjukkan empty state khusus.** Jika data pembayaran kosong, cabang panel hanya merender hasil `map`; perbaiki setelah mengonfirmasi UX yang diinginkan.

## 7. Fitur yang belum dimigrasikan atau belum terbukti

- Panel Admin tersedia pada Next, tetapi implementasi UI masih berasal dari `src/App.jsx` dan `src/components/`; pemisahan/porting ke source Next belum dilakukan.
- Tidak ditemukan UI Admin untuk mengubah role/permission. Tidak diasumsikan bahwa fitur ini pernah tersedia pada Vite.
- Pengelolaan staf event hanya terlihat pada navigasi Organizer; meski endpoint mengizinkan Admin, menu Admin tidak menyediakannya.
- Pagination/search pada manajemen akun dan transaksi belum ditemukan; batas API 500/100 berpotensi menampilkan subset.
- Tidak ada verifikasi runtime di browser untuk seluruh aksi, responsif, upload file, QR scanner, atau status empty/error.
- Tidak ada tes E2E per role/permission yang dijalankan pada audit ini. Koneksi endpoint dari source bukan bukti perilaku runtime.
- Endpoint QR yang mengubah status tiket/daftar ulang dan respons setelah duplikasi/pemakaian bersamaan belum diuji di environment test.

## 8. Urutan rekomendasi migrasi

1. Selesaikan keputusan kebijakan akses informasi finansial; tegaskan apakah agregat pendapatan juga terbatas atau hanya rincian transaksi, lalu uji akses role pada API.
2. Pertahankan aturan backend sebagai sumber otorisasi. Jangan memberi privilege `SUPER_ADMIN` berdasarkan label UI; verifikasi konfigurasi identitas khusus melalui proses aman/manual sebelum migrasi atau rekonsiliasi akun.
3. Tetapkan kriteria pensiun Vite: identifikasi setiap import dashboard Vite dari Next dan pindahkan hanya komponen yang diperlukan ke lokasi frontend Next, tanpa mengubah endpoint atau business logic Express.
4. Migrasikan dan uji per kelompok: ringkasan/navigasi; pengguna; event/pendaftaran; scoring; voting/ticketing/scanner; pembayaran; katalog/merchandise.
5. Tambahkan pagination/search sesuai kebutuhan volume dan pastikan batas API tidak menyembunyikan data tanpa indikator.
6. Putuskan apakah pengelolaan staf event memang perlu dapat diakses Admin. Jika ya, sambungkan UI ke endpoint yang sudah ada dengan otorisasi backend yang sama; jika tidak, dokumentasikan bahwa UI hanya untuk Organizer.
7. Samakan error boundary/empty state, lalu jalankan matriks E2E pada Next sebelum menghapus atau menonaktifkan entry Vite. Jangan melakukan migrasi data/role dalam proses UI ini.

## 9. Tes yang diperlukan

Tes berikut merupakan rekomendasi; tidak dijalankan sebagai bagian dari audit baca-saja.

- **Akses role dan backend:** `ADMIN`, `TEAM`, `TIM_REKAP`, identitas Super Admin, Organizer pemilik/non-pemilik, `EVENT_STAFF` dengan/tanpa permission, Juri, Peserta, dan tanpa sesi. Pastikan API menolak role yang tidak berhak meskipun UI dipanggil langsung.
- **Batas Super Admin:** Admin biasa tidak dapat menghapus; identitas khusus dapat melihat aksi yang tepat; larangan hapus diri sendiri, role target, blocker relasi, dan penanganan riwayat diuji pada database test/fixture terisolasi tanpa menyentuh data produksi.
- **Kebijakan keuangan:** akses `GET /api/admin/payments` dan ringkasan pendapatan per role, terutama `TEAM`/`TIM_REKAP`, dibandingkan dengan kebijakan resmi sebelum dinyatakan lulus.
- **Manajemen akun:** daftar di atas batas 500, filter kategori, pending, detail/berkas, pembuatan jenis akun, approval, rejection dan notifikasi gagal; pastikan tidak ada perubahan role/permission yang tidak disediakan.
- **Event dan pendaftaran:** create/edit/upload poster, status transisi, kepemilikan, daftar peserta, preview/berkas, approval/rejection, kuota, daftar ulang dan perubahan tier.
- **Scoring:** konfigurasi format/tingkatan, edit recap/penalty, upload, lock/publication, audit, leaderboard/PDF, serta unlock hanya role Admin.
- **Voting dan ticketing:** akses event owner, role Admin vs Team, perubahan harga, kuota/kategori, ringkasan penjualan dan akses lintas event.
- **Katalog/merchandise:** katalog CRUD, unggah gambar, produk/varian, status PO, serta pemuatan ulang data.
- **QR scanner:** pencarian manual, scan kamera/token, batas event Organizer/staf event, tiket pada tanggal berlaku, token yang sudah dipakai, dan dua scan bersamaan. Gunakan fixture/database test terisolasi karena scan sukses mengubah status tiket/pendaftaran.
- **UX Next:** navigasi desktop/mobile, `/admin` alias, reload/back, loading/error/empty states, error boundary, halaman panjang dan pembatasan pagination/search.
- **Paritas implementasi:** bandingkan skenario yang sama di Vite dan Next sebelum Vite dipensiunkan; jangan menganggap build sebagai bukti paritas fungsi.

## 10. Kesimpulan kesiapan migrasi

Dashboard Admin utama sudah dapat dirender dari route Next, terhubung ke endpoint Express, dan memakai komponen yang sama dengan jalur Vite. Bukti source mendukung bahwa banyak aksi dashboard telah di-wire, tetapi ini adalah reuse, bukan migrasi UI yang terlepas dari Vite. Karena itu kesiapan migrasi penuh adalah **parsial dan belum siap untuk memensiunkan Vite**.

Sebelum implementasi tahap berikutnya, tinjau temuan P1 mengenai rincian transaksi, sepakati perlakuan Super Admin tanpa mengubah role akun, dan setujui urutan migrasi. Tidak ada implementasi dashboard dimulai oleh audit ini.

### Referensi source

- [Dashboard route Next](../../app/dashboard/page.jsx)
- [Admin client Next](../../app/dashboard/AdminDashboardClient.jsx)
- [Alias route `/admin`](../../app/admin/page.jsx)
- [Vite app dan komponen `DashboardPage`](../../src/App.jsx)
- [UI manajemen akun](../../src/components/UserManagementDashboard.jsx)
- [UI manajemen event](../../src/components/EventManagementSection.jsx)
- [Helper identitas Super Admin](../../backend/super-admin.cjs)
- [Role backend](../../backend/roles.cjs)
- [Express API dan middleware](../../backend/server.cjs)
- [Role schema](../../prisma/schema.prisma)
- [Seed role Admin khusus](../../prisma/seed.js)
- [Nginx routing API](../../deploy/nginx/rekapbaris.conf)
