# Stage 3B — Audit Terarah Akses Finansial Admin

## Ruang lingkup dan metode

Audit baca-saja terhadap source working tree untuk endpoint, handler, middleware, pemanggil UI/proxy, serta tes finansial. Tidak ada source/config yang diedit, tes yang mengubah data dijalankan, database yang diakses untuk tulis, atau perubahan Git yang dilakukan. Worktree sudah berisi perubahan lokal sebelum audit; laporan ini menggambarkan source saat diperiksa dan tidak mengatribusikan perubahan sebelumnya.

Keputusan proyek yang diterapkan sebagai kriteria: rincian transaksi keuangan hanya untuk Admin dan Super Admin; Express adalah sumber otorisasi; akses agregat tidak diputuskan sehingga audit tidak merekomendasikan perubahan akses agregat. Identitas Super Admin tidak ditebak.

## 1. Implementasi `GET /api/admin/payments`

Handler ada di [backend/server.cjs](../../backend/server.cjs#L7590):

```js
app.get("/api/admin/payments", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const payments = await prisma.payment.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      user: { select: { name: true, email: true } },
      event: { select: { name: true } },
      product: { select: { name: true } }
    }
  });
  res.json({ payments });
}));
```

- Query mengembalikan sampai 100 record payment terbaru beserta data individual yang tersimpan pada `Payment` (termasuk `amount`, `status`, `type`, `orderId`, waktu, dan relasi yang disertakan melalui `include`).
- Autentikasi dilakukan `requireAuth`: validasi JWT/cookie dan status sesi sebelum menetapkan `req.user`.
- `requireStaff` menerima role di `STAFF_ROLES`: `ADMIN`, `TEAM`, `TIM_REKAP`. Tidak ada pemeriksaan tambahan `isSuperAdminUser` pada route ini.
- Akibatnya **semua akun dengan role `ADMIN`** dapat mengakses endpoint ini, termasuk akun yang kebetulan memenuhi predicate Super Admin; tetapi akses tidak dibatasi hanya ke identitas Super Admin. `TEAM` dan `TIM_REKAP` juga lolos middleware.
- Batas `take: 100` bukan pagination. Endpoint tidak memberi metadata `hasMore` atau cursor; UI tidak mengindikasikan bahwa hanya 100 transaksi terbaru yang dimuat.

### Middleware dan predicate role yang diperiksa

- [backend/roles.cjs](../../backend/roles.cjs#L1) mendefinisikan `STAFF_ROLES = { ADMIN, TEAM, TIM_REKAP }`. `isStaffRole` hanya memeriksa membership role.
- [backend/server.cjs](../../backend/server.cjs#L341) `requireStaff` mengembalikan 403 bila `req.user` tidak ada atau role bukan staff. Helper ini tidak membedakan Admin biasa dari Super Admin.
- [backend/server.cjs](../../backend/server.cjs#L395) `requireAdmin` hanya menerima `req.user.role === "ADMIN"`; `TEAM` dan `TIM_REKAP` ditolak. Ia juga tidak memeriksa predicate identitas Super Admin.
- [backend/super-admin.cjs](../../backend/super-admin.cjs#L1) menetapkan identitas khusus dari username `monkey_d_luffy` atau kecocokan email terhadap `SUPER_ADMIN_EMAIL`, case-insensitive setelah trim. Predicate ini dipakai oleh endpoint penghapusan akun dan `publicUser.canDeleteUsers` yang ditemukan pada source, bukan oleh endpoint pembayaran.
- `UserRole` tidak mempunyai enum `SUPER_ADMIN` ([prisma/schema.prisma](../../prisma/schema.prisma#L8)); akun seed khusus memakai role `ADMIN` ([prisma/seed.js](../../prisma/seed.js#L20)). Audit tidak memeriksa nilai akun/config produksi.

## 2. Endpoint yang mengembalikan rincian transaksi, pembayaran, refund, atau identitas pembayar

| Endpoint | Data finansial/identitas yang dikembalikan | Akses yang ditentukan source | Pemakai / keterangan |
|---|---|---|---|
| `GET /api/admin/payments` | Hingga 100 payment individual, nominal/status/jenis/reference/waktu dan nama/email pengguna, nama event/produk | `requireAuth` + `requireStaff`: `ADMIN`, `TEAM`, `TIM_REKAP` | Panel rekap transaksi Admin. **Tidak sesuai batas Admin/Super Admin karena dua role non-Admin staff juga lolos.** |
| `GET /api/admin/merch/orders` | Hingga 300 PO individual; user `id/name/email/phone`, barang/varian, dan relasi payment `id/status/amount` | `requireAuth` + `requireStaff`: `ADMIN`, `TEAM`, `TIM_REKAP` | Panel Admin merchandise; mencakup identitas pembeli dan nilai payment per pesanan, bukan hanya agregat. |
| `GET /api/admin/registrations/:id/preview` | Detail pendaftaran/identitas peserta; nilai registrasi dan URL bukti pembayaran dalam objek respons | `requireAuth`, lalu handler mengizinkan staff, Organizer pemilik event, atau `EVENT_STAFF` dengan permission `registrations` | Dipanggil dari panel review pendaftaran. Payment proof disajikan melalui endpoint file terpisah di bawah. |
| `GET /api/admin/events/:id/participants` | Daftar pendaftar, termasuk `registrationFee` dan boolean `hasPaymentProof`; bukan record Payment individual | `requireAuth`, lalu staff, Organizer pemilik, atau `EVENT_STAFF` dengan permission `registrations` | Data review peserta oleh panel event. |
| `GET /api/registrations/:id/payment-proof` | File bukti pembayaran privat, bukan ledger Payment | `requireAuth`; staff apa pun, Organizer pemilik event, atau `EVENT_STAFF` dengan permission `registrations` | Link “Lihat bukti pembayaran” pada UI event review. Cakupan kebijakan harus diputuskan apakah bukti ini termasuk “rincian transaksi keuangan” yang harus dibatasi ke Admin/Super Admin. |
| `GET /api/participant/registrations` | Payment terkait pendaftaran milik peserta: `id/status/amount/settledAt/createdAt/orderId`; juga biaya pendaftaran dan kwitansi | `requireAuth` + `requireParticipantProfile`; query dibatasi `userId: req.user.id`, role peserta/Peserta dan `isVerified` | Next `/peserta/registrations` memaparkan status dan nominal peserta sendiri; bukan akses lintas akun. |
| `GET /api/participant/registrations/:registrationId/receipt` | PDF kwitansi resmi berisi biaya pendaftaran, nomor kwitansi, identitas tim/peserta dan event | `requireAuth` + `requireParticipantProfile`; lookup dibatasi `registrationId`, `userId: req.user.id`, dan status approved | Tombol unduh pada [app/peserta/registrations/page.jsx](../../app/peserta/registrations/page.jsx) mengakses Next proxy [app/api/participant/registrations/[registrationId]/receipt/route.ts](../../app/api/participant/registrations/[registrationId]/receipt/route.ts), yang meneruskan cookie ke Express. Peserta hanya dapat mengambil kwitansi pendaftaran miliknya sendiri. |
| `GET /api/participant/orders` | Maks. 100 pembayaran peserta, nominal/status/reference/waktu/jenis, item/event dan tiket; data pendaftaran mengandung status payment dan jumlah | `requireAuth` + `requireParticipantProfile`; query payment dan registration dibatasi `userId: req.user.id` | Next riwayat transaksi peserta. |
| `GET /api/dashboard` (cabang Peserta) | Maks. 20 pembayaran peserta dan data tiket terkait | `requireAuth`; cabang role peserta meng-query payment dengan `userId` dari pengguna terautentikasi | Dashboard peserta Vite/legacy. Cabang Organizer mengembalikan event miliknya, bukan ledger payment. |
| `GET /api/payments/:id` | Objek payment dan tiket terkait | `requireAuth`; query menggunakan `{ id, userId: req.user.id }` | Vite/legacy menampilkan hasil checkout milik pengguna login. User lain menerima 404. |
| `POST /api/public/ticket-payments/:id/receipt` | Status payment dan tiket valid (kode/QR/tanggal), tanpa nama/email/nominal | Tidak memakai sesi; perlu token HMAC valid yang terikat payment ID dan secret backend | Kwitansi tiket publik berbasis capability. Bukan API ledger Admin. |
| `GET /api/receipts/verify/:code` | Status validasi, nomor/tanggal kwitansi, nominal, nama tim/peserta, dan event | Tidak memakai sesi; kode verifikasi format 36 karakter hex dicocokkan dengan `receiptVerificationCode` | Halaman publik [app/verifikasi-kwitansi/[code]/page.jsx](../../app/verifikasi-kwitansi/[code]/page.jsx) mengambil data langsung dari Express (tanpa proxy Next terpisah). Ini endpoint verifikasi berbasis kode; mengembalikan nominal dan label tim, bukan nama/email/telepon pembayar atau daftar transaksi. |
| `GET /api/events/:id` | Untuk pesan dukungan dari payment settled: `id` payment, `buyerName`, pesan, peserta terkait, `registrationId`, jenis dan waktu; **tidak** mengembalikan amount/email/telepon/orderId | Endpoint publik dengan limiter/cache; event harus dapat diakses publik | Dipakai tampilan publik E-Voting/E-Ticketing untuk marquee pesan pendukung. Nama pembayar adalah data individual yang sengaja ikut dalam pesan dukungan pada source; perlu memastikan persetujuan/notice pengguna, namun respons ini bukan rincian nominal/ledger lengkap. |

### Endpoint yang tidak mengembalikan ledger individual

- `GET /api/admin/summary` ([backend/server.cjs](../../backend/server.cjs#L4923)) menghitung jumlah payment settled, jumlah/total nominal agregat, kuantitas vote/tiket, serta pendapatan merchandise. Tidak menyertakan daftar payment, order ID, atau identitas pembayar.
- `GET /api/admin/events/:id/summary` ([backend/server.cjs](../../backend/server.cjs#L7284)) mengelompokkan data per `type/status` dan menghasilkan hitungan transaksi settled, kuantitas, serta revenue per event; tidak mengeluarkan record pembayaran atau identitas pembayar.
- `GET /api/admin/events/:id/voting-config` mengembalikan vote count per registration; `GET /api/admin/events/:id/ticket-config` mengembalikan penjualan/tiket per kategori dan hitungan tiket per registration. Ini statistik event/per-registration, bukan rincian payment dengan pembayar/nominal transaksi.
- `GET /api/events` mempublikasikan hitungan vote per event. `GET /api/events/:id` juga mengembalikan hitungan penjualan tiket/vote, kategori, dan daftar pesan dukungan sebagaimana dicatat di tabel endpoint individual.
- `POST /api/payments/ticket`, `/vote`, dan `/merch` membuat checkout. Respons Express berisi reference payment/order dan token/redirect checkout, bukan endpoint pencarian ledger; input ticket/vote dapat berasal dari pengunjung tanpa sesi, merchandise mewajibkan sesi.

### Refund dan webhook

- Pencarian seluruh route Express `payment/refund/transaction/order` tidak menemukan endpoint baca atau aksi refund khusus. Ada enum `REFUNDED` pada schema dan status Midtrans `refund`/`partial_refund`/chargeback diizinkan dalam skema parsing webhook Express, tetapi [backend/midtrans-notification.cjs](../../backend/midtrans-notification.cjs) hanya mengklasifikasikan settlement/capture serta deny/cancel/expire; status refund tidak diklasifikasikan dan tidak menghasilkan mutasi status melalui classifier yang diperiksa.
- Express menerima notifikasi Midtrans pada `POST /api/payments/midtrans/notification`; itu endpoint webhook yang memproses perubahan status, bukan endpoint untuk membaca detail oleh pengguna.
- Ada juga `POST /api/payments/webhook` di [app/api/payments/webhook/route.ts](../../app/api/payments/webhook/route.ts#L260) yang memproses model Prisma `Transaction` secara langsung. Route itu memvalidasi signature dan memutasi transaksi, tetapi tidak mengembalikan rincian transaksi. Ini merupakan jalur pemrosesan terpisah dari Express dan relevan terhadap keputusan arsitektur Express sebagai sumber tunggal; audit ini tidak menguji route provider/runtime atau menentukan webhook mana yang aktif di produksi.

## 3. Pemanggil endpoint dan proxy

### Dashboard Admin / Team

- [app/dashboard/AdminDashboardClient.jsx](../../app/dashboard/AdminDashboardClient.jsx#L32) memuat `/admin/payments` sebagai request bootstrap dan `/admin/merch/orders`; `refreshMerchOrders` memuat ulang PO dan produk, sedangkan perubahan status PO memakai `PATCH /admin/merch/orders/:id`.
- [src/App.jsx](../../src/App.jsx#L342) melakukan request yang sama pada bootstrap staff Vite. Callback merchandise memuat ulang `/admin/merch/orders` dan mengubah status lewat `PATCH /admin/merch/orders/:id`; section “Rekap Transaksi” merender detail payment beserta `user.name`, `orderId`, status dan nominal ([src/App.jsx](../../src/App.jsx#L2664)).
- Next memakai `DashboardPage` yang berasal dari `src/App.jsx` untuk UI Admin; sehingga callsite/panel legacy tersebut dipakai dalam route Next, tetapi callback API finansialnya ditentukan wrapper Next di atas.
- Admin event review dari `src/components/EventManagementSection.jsx` membuka file bukti di `/api/registrations/:id/payment-proof`.

### Peserta / pengguna checkout

- [app/peserta/registrations/page.jsx](../../app/peserta/registrations/page.jsx#L20) memanggil `/api/participant/registrations`; proxy [app/api/participant/registrations/route.ts](../../app/api/participant/registrations/route.ts#L5) meneruskan cookie dan request ke Express. UI hanya menunjukkan payment milik peserta aktif.
- Dari halaman yang sama, tombol “Unduh Kwitansi Resmi (PDF)” memanggil `/api/participant/registrations/:registrationId/receipt` melalui proxy [app/api/participant/registrations/[registrationId]/receipt/route.ts](../../app/api/participant/registrations/[registrationId]/receipt/route.ts), yang meneruskan cookie ke endpoint peserta Express.
- [app/peserta/history/page.jsx](../../app/peserta/history/page.jsx#L35) memanggil `/api/participant/orders`; [app/api/participant/orders/route.ts](../../app/api/participant/orders/route.ts#L5) meneruskan request/cookie ke Express.
- [app/verifikasi-kwitansi/[code]/page.jsx](../../app/verifikasi-kwitansi/[code]/page.jsx) mengambil `/api/receipts/verify/:code` secara server-side langsung dari Express dan menampilkan hasil validasi kwitansi publik.
- `src/App.jsx` memakai `/payments/:id` saat polling/retry hasil checkout; endpoint tersebut di-rewrite oleh [next.config.mjs](../../next.config.mjs#L16) ke Express dan query dibatasi `userId`.
- Jalur Vite/legacy membuat checkout melalui `src/views/TicketingPage.jsx`, `EVotingPage.jsx`, dan `MerchandisePage.jsx`; receipt ticket menggunakan token via `TicketingPage.jsx`. Riwayat dan dashboard peserta lama memanggil endpoint peserta/dashboard yang terkait.
- Detail event publik dimuat oleh [app/events/[eventId]/EventDetails.jsx](../../app/events/[eventId]/EventDetails.jsx#L19), serta halaman voting/ticketing di `src/views/`; response publik mencakup pesan dukungan. Nama buyer dalam payload dukungan juga diolah dan ditampilkan oleh [src/components/PublicLiveSupportMarquee.jsx](../../src/components/PublicLiveSupportMarquee.jsx#L1).

Tidak ditemukan pemanggil frontend untuk route refund yang melakukan pengembalian dana. Tidak ada perubahan pada proxy/API helper dalam audit ini.

## 4. Matriks akses berdasarkan source

`Ya` berarti source route mengizinkan akses untuk role/konteks itu; `Tidak` berarti ada pemeriksaan penolakan/ownership yang relevan. “Super Admin khusus” berarti predicate `isSuperAdminUser`, bukan asumsi bahwa semua Admin adalah akun khusus.

| Endpoint / data | ADMIN biasa | Identitas Super Admin (role tetap `ADMIN`) | TEAM / TIM_REKAP | Organizer pemilik | EVENT_STAFF berpermission | Peserta pemilik | Publik |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/api/admin/payments` (payment individual) | Ya | Ya, karena role `ADMIN` | **Ya — temuan batas akses** | Tidak | Tidak | Tidak | Tidak |
| `/api/admin/merch/orders` (PO + payment amount + identitas pembeli) | Ya | Ya, karena role `ADMIN` | **Ya — temuan batas akses** | Tidak | Tidak | Tidak | Tidak |
| Registration payment proof/preview | Ya | Ya, karena role `ADMIN` | Ya | Ya, hanya event miliknya | Ya, permission `registrations` | Tidak (bukan route peserta) | Tidak |
| `/api/participant/registrations`, `/participant/orders` | Tidak berdasarkan role; route membatasi ke peserta | Tidak | Tidak | Tidak | Tidak | Ya, hanya `req.user.id` dan profil peserta verified | Tidak |
| `/api/participant/registrations/:id/receipt` | Tidak berdasarkan role; route membatasi ke peserta pemilik registration | Tidak | Tidak | Tidak | Tidak | Ya, kwitansi milik sendiri dan profil verified | Tidak |
| `/api/payments/:id` | Hanya jika payment dimiliki akun itu | Hanya jika payment dimiliki akun itu | Hanya jika payment dimiliki akun itu | Hanya jika payment dimiliki akun itu | Hanya jika payment dimiliki akun itu | Hanya jika payment dimiliki akun itu | Tidak |
| `/api/public/ticket-payments/:id/receipt` | Dengan token valid | Dengan token valid | Dengan token valid | Dengan token valid | Dengan token valid | Dengan token valid | Ya, bila memegang token valid |
| `/api/receipts/verify/:code` | Dengan kode verifikasi kwitansi | Dengan kode verifikasi kwitansi | Dengan kode verifikasi kwitansi | Dengan kode verifikasi kwitansi | Dengan kode verifikasi kwitansi | Dengan kode verifikasi kwitansi | Ya, bila mengetahui kode |
| `/api/events/:id` support message | Ya | Ya | Ya | Ya | Ya | Ya | Ya (endpoint publik) |
| `/api/admin/summary`, event summary/config aggregates | Ya | Ya | Ya sesuai `requireStaff`/permission route | Event/permission sesuai route tertentu | Route tertentu memeriksa permission | Tidak | Hitungan publik terbatas tersedia dari `/api/events*` |

Predicate `isSuperAdminUser` tidak menjadi gerbang akses finansial di source yang diperiksa. Identitas khusus yang memiliki role `ADMIN` lolos karena `requireStaff`/`requireAdmin` menerima role tersebut; role non-Admin tidak menjadi Super Admin melalui predicate tanpa tetap memenuhi kebijakan endpoint.

## 5. Rincian individual vs agregat

| Kategori | Contoh data | Apakah menyertakan transaksi individual/pembayar? | Kebijakan |
|---|---|---:|---|
| Rincian transaksi keuangan | `/api/admin/payments`, payment di `/api/admin/merch/orders`, payment milik peserta di history/receipt | Ya | Endpoint global Admin seharusnya dibatasi Admin/Super Admin. Endpoint peserta dibatasi ke data milik peserta sendiri. Batas untuk bukti pembayaran/dukungan publik perlu ditetapkan eksplisit karena bukan ledger Admin biasa. |
| Bukti pembayaran pendaftaran | File bukti, registration fee, flag bukti dan link bukti | File bukti/identitas berkaitan transaksi; bukan objek Payment lengkap | Source saat ini memberi akses staff, Organizer pemilik dan staf event registration. Perlu diputuskan apakah pembatasan proyek juga mencakup bukti untuk verifikasi pendaftaran atau hanya ledger/transaksi. |
| Kwitansi pendaftaran dan verifikasi kwitansi | PDF peserta milik sendiri; halaman verifikasi publik menampilkan nominal, nomor kwitansi, nama tim/peserta dan event menggunakan kode | PDF terkait transaksi, dibatasi pemilik sesi; verifikasi publik terbatas pada pemegang kode, bukan ledger | Tercatat terpisah dari akses daftar transaksi global. Pertimbangkan sifat publik dan keterikatan kode sebagai bagian dari kebijakan data kwitansi; jangan menyamakan dengan akses ledger atau mengubah akses agregat. |
| Agregat pendapatan | `revenue`, `merchRevenue`, settled count; revenue per event dan tipe | Tidak | Dapat diakses staff pada handler summary. **Jangan ubah** sebelum keputusan akses agregat tersedia. |
| Statistik unit tanpa pembayar | Vote/tiket per event/kategori/registration | Tidak ada record Payment/pembayar; sebagian dapat terikat ke registration | Dipisahkan dari laporan transaksi. Pertahankan endpoint dan hak yang ada selama scope belum diputuskan. |
| Pesan dukungan publik | Nama buyer dan pesan yang terkait payment settled, tanpa nilai transaksi | Identitas individual, bukan data nominal/ledger | Pastikan UI notice/consent dan field yang layak dipublikasikan. Jangan menyimpulkan bahwa ini bukti akses publik seluruh rincian transaksi. |

## 6. Dampak terhadap dashboard dan fitur lain

1. Memperketat hanya `GET /api/admin/payments` agar Admin/Super Admin dapat mempertahankan ringkasan agregat yang terpisah, tetapi perlu diperiksa apakah Team/Tim Rekap memang mengandalkan daftar pembayaran. Source UI saat ini memuat endpoint tersebut pada bootstrap untuk semua role staff dan menampilkan section-nya pada navigasi staff.
2. Pembatasan role pada `/api/admin/merch/orders` berdampak pada daftar PO, identitas pembeli dan payment amount; aksi `PATCH /api/admin/merch/orders/:id` juga saat ini memakai `requireStaff`. Keputusan akses baca tidak otomatis memutuskan hak memproses status PO. Audit ini tidak merekomendasikan perubahan business action tersebut tanpa keputusan terpisah.
3. Organizer dan `EVENT_STAFF` melihat konteks pembayaran pendaftaran melalui detail peserta/proof dengan pemeriksaan owner/permission yang ada. Membatasi seluruh proof ke Admin dapat mengganggu proses verifikasi pendaftaran. Konfirmasi batas “rincian transaksi” vs “bukti yang diperlukan untuk review event” diperlukan sebelum mengubah handler.
4. Peserta memakai history/registration/dashboard untuk melihat transaksi sendiri, bukti dan status. Batas data berbasis `userId`/participant profile menjaga data individual mereka tetap terisolasi; perubahan global `requireAdmin` tidak tepat untuk endpoint self-service.
5. Kwitansi pendaftaran peserta dapat dibuka melalui endpoint khusus pemilik sesi; halaman verifikasi kwitansi menyediakan nominal dan label tim secara publik dengan kode verifikasi. Keduanya tidak memberikan akses ke seluruh payment ledger.
6. Akses summary (`/api/admin/summary`, `/api/admin/events/:id/summary`) terpisah dari endpoint detail. Jangan menambah role check baru untuk agregat sebelum keputusan final, sesuai instruksi proyek.
7. `/api/events/:id` menampilkan pesan dukungan publik, bukan menu laporan transaksi. Menghapus nama pendukung atau endpoint tersebut akan mengubah fitur publik; evaluasi consent dan kebutuhan produk secara terpisah.
8. Endpoint webhook Express dan Next sama-sama berkaitan dengan payment lifecycle tetapi bukan endpoint pembacaan user. Next webhook memakai Prisma `Transaction`, sedangkan Express memakai `Payment`; jalur aktif/provider dan rekonsiliasi harus diverifikasi sebelum menyimpulkan alur refund atau status transaksi lengkap.

## 7. Temuan berdasarkan prioritas

### P1

1. **`GET /api/admin/payments` memberi rincian semua transaksi kepada `TEAM` dan `TIM_REKAP`.** Bukti: route memakai `requireStaff`, dan `STAFF_ROLES` mencakup ketiga role. Response berisi transaksi individual, nominal, order reference dan nama/email pembayar. Ini bertentangan dengan batas akses rincian transaksi yang telah diputuskan. Menu saja bukan proteksi; backend harus menjadi titik perubahan minimal jika disetujui.
2. **`GET /api/admin/merch/orders` memberi nilai payment dan identitas pembeli kepada `TEAM`/`TIM_REKAP`.** Endpoint juga menggunakan `requireStaff`; payload memasukkan `payment.amount` serta nama/email/telepon user. Ini adalah jalur kedua di luar payment ledger utama yang tetap memaparkan detail financial individual.

### P2

3. **Endpoint preview/proof pendaftaran membuka data financial-adjacent ke Organizer dan event staff berpermission.** Source mengizinkan owner event dan `EVENT_STAFF` dengan permission `registrations`, selain seluruh staff. File bukti dapat memuat bukti transaksi; route pendaftar juga memberikan fee dan URL bukti. Tentukan tertulis apakah ini pengecualian operasional untuk review pendaftaran atau bertentangan dengan batas “rincian transaksi keuangan”.
4. **Endpoint event publik menyertakan nama pembayar pada pesan dukungan.** `GET /api/events/:id` menyeleksi buyer name dari payment settled yang memiliki support message lalu mengirimnya ke publik. Tidak ada amount/email/phone di field response itu dan fitur marquee menggunakannya; verifikasi notice/consent dan batas informasi pembayar sebelum mempertahankan exposure publik.
5. **Tidak ditemukan implementasi route/UI refund; status refund diterima tetapi tampak tidak diproses oleh classifier yang diperiksa.** Schema webhook Express menerima nilai `refund` dan `partial_refund`, tetapi `classifyNotification` tidak memetakannya ke status. Next webhook juga tidak memiliki cabang status refund pada alur yang diperiksa. Ini berarti audit tidak dapat membuktikan listing atau lifecycle refund.

### P3

6. **Endpoint transaksi global dibatasi ke 100 pembayaran tanpa pagination.** UI tidak menunjukkan apakah ada transaksi lama yang terpotong.
7. **Tes akses endpoint finansial belum tersedia.** Tes yang ada menguji signature/status notification dan validasi token receipt; tidak ditemukan tes endpoint-level untuk memastikan penolakan role pada `/api/admin/payments` atau `/api/admin/merch/orders`.
8. **Ada webhook Next dengan akses Prisma langsung di samping Express.** Ini bukan kebocoran rincian melalui response, tetapi bertentangan dengan arsitektur Express-satu-satunya jika route tersebut aktif. Aktivitas provider dan path deploy belum diverifikasi audit ini.

## 8. Rekomendasi perubahan minimal

Rekomendasi ini bukan implementasi dan tidak mengubah akses agregat:

1. Setelah persetujuan, terapkan pembatasan di backend hanya pada endpoint detail global (`/api/admin/payments` dan data payment yang disisipkan `/api/admin/merch/orders`), bukan dengan menyembunyikan navigasi. Pilih guard yang konsisten dengan keputusan Admin/Super Admin; jangan membuat role baru dan jangan menebak Super Admin.
2. Putuskan secara eksplisit apakah Super Admin memperoleh akses melalui role `ADMIN` (seperti source saat ini) atau harus dibedakan oleh predicate backend. Hindari mengubah `isSuperAdminUser` sendiri tanpa keputusan karena predicate ini saat ini dipakai untuk fungsi berbeda.
3. Untuk merchandise, pisahkan keputusan akses baca rincian payment dari hak staff memproses PO. Perubahan akses GET tidak perlu mengubah PATCH status jika tidak diminta.
4. Tetapkan pengecualian/aturan bagi bukti pembayaran pendaftaran dan metadata fee; pertahankan owner/permission scoping yang sudah ada sampai keputusan itu dibuat.
5. Jangan mengubah akses agregat (`/api/admin/summary`, `/api/admin/events/:id/summary`, ticket/voting aggregates) pada tahap ini.
6. Untuk pesan dukungan publik, verifikasi disclosure/consent yang sudah digunakan di UI dan batasi payload pada field yang disepakati; jangan menambah data payment ke respons publik.
7. Konfirmasi jalur Midtrans webhook yang benar-benar aktif sebelum mengubah dukungan refund atau route Next webhook.

## 9. Pengujian yang diperlukan

Tes berikut belum dijalankan dalam audit ini:

- Endpoint integration test untuk `/api/admin/payments`: tanpa sesi → 401; role selain staff → 403; `TEAM`/`TIM_REKAP` tidak menerima rincian jika kebijakan disetujui; Admin diizinkan; identitas Super Admin tetap hanya berdasarkan aturan backend yang disetujui. Periksa response tidak membawa kolom yang tidak diperlukan.
- Endpoint integration test untuk `/api/admin/merch/orders`: matriks role sama; periksa user phone/email dan nested payment amount tidak bocor ke role yang ditolak; verifikasi aksi PATCH PO diuji terpisah.
- Endpoint tests untuk payment-proof, registration preview/participants: Admin, Team, Organizer pemilik vs bukan pemilik, Event Staff dengan/tanpa `registrations` permission, dan pengguna lain. Gunakan berkas/fixture database test yang terisolasi.
- Tests scope self-service: `/api/payments/:id`, `/api/participant/registrations`, `/api/participant/orders`, dan `/api/dashboard`; pemilik boleh membaca miliknya, akun lain tidak dapat membaca transaksi orang lain.
- Public tests: receipt tanpa/invalid/valid token; event detail hanya memuat field support yang disepakati dan tidak mengirim payment amount/email/phone.
- Aggregate regression tests: per role response summary tetap seperti kebijakan final; jangan mengasumsikan akses berubah bersama pembatasan detail.
- Refund/webhook integration tests terhadap implementasi dan URL provider yang sudah dikonfirmasi; verifikasi settlement, failure, refund, duplicate, signature invalid, dan idempotensi pada database test.
- Jalankan suite khusus finansial/notification yang ada setelah tes baru ditambahkan; tes ini belum membuktikan akses endpoint karena pengujian saat ini hanya helper-level.

### Tes yang ditemukan pada repo

- [tests/midtrans-notification.test.js](../../tests/midtrans-notification.test.js): signature verification dan klasifikasi settlement/capture/deny/expire/cancel/pending. Tidak menguji route authorization dan tidak mencakup refund classification.
- [tests/public-ticket-receipt.test.cjs](../../tests/public-ticket-receipt.test.cjs): token receipt terikat pada payment ID dan server secret; tidak menjalankan endpoint atau memverifikasi isi response/authorization lainnya.
- Pencarian dalam `tests/` tidak menemukan integration test untuk GET admin payment, PO detail, scope owner payment, atau endpoint financial proof.

## 10. Kesimpulan kesiapan implementasi

**Belum memenuhi batas rincian transaksi yang diputuskan.** Handler `/api/admin/payments` dan `/api/admin/merch/orders` menggunakan `requireStaff`, sehingga role `TEAM` dan `TIM_REKAP` dapat menerima payment individual selain Admin. Ini terbukti dari middleware dan payload, bukan dari nama menu.

Di luar dua jalur tersebut, source memiliki scope pemilik untuk transaksi mandiri peserta dan payment-by-ID, signed capability untuk receipt tiket, serta endpoint bukti pendaftaran yang memberi akses owner/event staff untuk keperluan review. Ada juga nama pembayar yang sengaja dikirim bersama pesan dukungan publik. Kebijakan untuk bukti pembayaran dan disclosure pesan pendukung perlu ditegaskan; keduanya tidak boleh disamakan begitu saja dengan ledger global.

Agregat pendapatan berada di endpoint terpisah dan aksesnya **tidak direkomendasikan untuk diubah** dalam audit ini. Tidak ada perubahan kode, akses, data, atau konfigurasi. Rekomendasi implementasi minimal menunggu peninjauan dan persetujuan laporan.
