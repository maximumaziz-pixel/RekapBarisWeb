# Role and Permission Matrix

## Konteks role aktual

Target produk menetapkan tujuh role: Super Admin, Admin, Organizer, Panitia, Juri, Peserta, Pengunjung. Prisma justru mendeklarasikan sembilan nilai enum: `ADMIN`, `TEAM`, `EVENT_STAFF`, `ORGANIZER`, `PARTICIPANT`, `PESERTA`, `PENYELENGGARA`, `DEWAN_JURI`, `TIM_REKAP` ([schema.prisma](../../prisma/schema.prisma#L11)). Alias Organizer/Peserta/Juri dipetakan secara tidak seragam pada helper dan auth.

Backend `isStaffRole` mengenali `ADMIN`, `TEAM`, `TIM_REKAP`; `isOrganizerRole` mengenali `ORGANIZER`, `PENYELENGGARA` ([roles.cjs](../../backend/roles.cjs#L1)). `EVENT_STAFF` adalah Panitia. Super Admin diidentifikasi lewat username khusus atau email konfigurasi, tetapi role database tetap `ADMIN` ([super-admin.cjs](../../backend/super-admin.cjs#L1)). Karena itu matriks ini membedakan **label role target** dari **implementasi teknis**.

## Matriks kewenangan

Legend: **Ya** = terdapat implementasi/policy statis; **Terbatas** = hanya sebagian atau helper umum; **Tidak ditemukan** = tidak ada bukti dalam pemeriksaan; **Target** = batasan yang harus dipertahankan.

| Kapabilitas | Super Admin | Admin | Organizer | Panitia | Juri | Peserta | Pengunjung |
|---|---|---|---|---|---|---|---|
| Dashboard/navigasi terpisah | Target: harus terpisah; implementasi menggunakan ADMIN + hak identitas khusus, dashboard Vite terlihat shared | Dashboard Admin Vite | Dashboard event Vite | Dashboard berdasar akses event | Next dashboard tersedia, tetapi routing produksi belum diarahkan | Next portal tersedia; Vite auth juga mengakomodasi peserta | View publik Vite/Next |
| Mengelola seluruh pengguna | `canDeleteUsers` khusus; API staff user management tersedia | API staff user management | Tidak untuk semua pengguna | Tidak | Tidak | Profil sendiri | Tidak |
| Menghapus akun | Khusus `isSuperAdminUser`; bukan semua `ADMIN` | Ditolak kecuali identitas Super Admin | Tidak | Tidak | Tidak | Tidak | Tidak |
| Mengelola event | Semua event melalui staff route | Staff route | Event milik sendiri pada route yang mengecek owner | Tidak kecuali diberi aksi eksplisit | Tidak | Registrasi sendiri | Baca event publik |
| Mengatur kriteria/bobot/kategori/penalti inti | Staff access; tidak dipisah dengan role Super Admin secara sistematis | Staff access | **Target: dilarang**; route tertentu staff-only | **Target: dilarang** | Tidak | Tidak | Tidak |
| Mengelola/menugaskan Juri | Staff API | Staff API | Target: dilarang; endpoint judge assignment `requireStaff` | Target: dilarang | Tidak | Tidak | Tidak |
| Mengelola peserta/nomor/tier/Grand Final | Staff dan event owner route | Ya | Ya untuk event sendiri | Target: perlu permission `participant-config`; implementasi saat ini menggunakan `score-edit` | Tidak | Kelola data milik sendiri terbatas | Tidak |
| Mengubah nilai/penalti/reka ulang | Staff; beberapa route staff scoped | Staff | Route owner tertentu dapat mengakses recap/config; perlu granular boundary | `score-edit` diberikan oleh event | Hanya nilai sendiri dan assignment | Tidak | Tidak |
| Submit nilai/final lock | Mengunci tier via API staff | Mengunci tier; koreksi khusus belum terverifikasi | Tidak | Hanya jika score-edit | Assignment/category checks ada; lock level tier | Tidak | Baca hasil yang dipublikasikan |
| Registrasi dan status peserta | Staff | Staff | Event owner | Permission `registrations` pada status/registrasi tertentu | Tidak | Mengajukan sendiri | Tidak |
| Scanner registrasi | Staff | Staff | API search juga mengizinkan Organizer | `registration-scanner` tersedia pada route scanner khusus | Tidak | QR sendiri | Tidak |
| Leaderboard | Staff / publikasi | Staff | Owner event | Permission `leaderboard` pada ranking route | Tidak | Riwayat sendiri | Hasil yang dipublikasikan |
| Ticket scanner | Staff | Staff | Organizer/API search | `ticket-scanner` pada scanner tiket | Tidak | Tiket milik sendiri | Tidak |
| Harga tiket | Admin yang role literal `ADMIN` | Ya | **Saat ini ya melalui ticket-config owner route; bertentangan dengan target** | Tidak | Tidak | Tidak | Tidak |
| Ringkasan keuangan event | Staff route ada; akses aggregate | Staff route | Target: aggregate event sendiri; endpoint ringkasan yang ditinjau `requireStaff` saja | Tidak | Tidak | Riwayat sendiri | Tidak |
| Detail transaksi | Target: Ya | Ya | Target: tidak | Tidak | Tidak | Transaksi sendiri | Tidak |

## Permission Panitia

Permission string yang backend izinkan: `registrations`, `registration-scanner`, `score-edit`, `leaderboard`, `ticket-scanner` ([backend/server.cjs](../../backend/server.cjs#L393)). Permission target tambahan `participant-config` **tidak ada**. UI pembagian kerja juga hanya menampilkan lima permission ([EventStaffManagement.jsx](../../src/components/EventStaffManagement.jsx#L5)).

| Permission | Route/functionality yang terindikasi | Catatan enforcement |
|---|---|---|
| `registrations` | verifikasi status dan akses operasional registrasi | Beberapa handler melakukan pemeriksaan `hasEventStaffPermission`. |
| `registration-scanner` | scan daftar ulang | Handler scanner memeriksa izin scanner secara khusus. |
| `score-edit` | scoring, recap, konfigurasi peserta yang memakai `requireStaffOrOwnedEvent` | Helper memperlakukan semua route non-ranking sebagai score-edit; ini mencampur edit skor dengan konfigurasi peserta. |
| `participant-config` | **Tidak diimplementasikan** | Harus dibuat tersendiri; jangan menganggap `score-edit` setara. |
| `leaderboard` | akses ranking oleh staf | Helper memiliki cabang khusus route yang berakhiran `/ranking`. |
| `ticket-scanner` | scan tiket | Handler scanner memeriksa izin ini secara khusus. |

Organizer dapat menambah/mengubah/menghapus akses staf untuk event miliknya melalui route `/api/organizer/events/:eventId/staff*`; route memakai ownership check. Tidak ditemukan bukti permission Juri dapat dikelola Organizer, dan endpoint assignment Juri ditemukan di bawah `/api/admin/` dengan `requireStaff`.

## Temuan pengendalian otorisasi

1. **Batas harga tiket:** backend helper `requireAdminOrOwnedEvent` menerima literal `ADMIN` atau pemilik Organizer. Body ticket config menerima array kategori yang mencakup `price`. UI menyetel `canManagePrice = canSetPrice || organizerMode`. Ini pelanggaran target, bukan sekadar UI issue ([server.cjs](../../backend/server.cjs#L371), [server.cjs](../../backend/server.cjs#L6286), [TicketingConfigCard.jsx](../../src/components/TicketingConfigCard.jsx#L8)).
2. **Permission Panitia terlalu luas:** `requireStaffOrOwnedEvent` memeriksa `score-edit` untuk seluruh route event-scoped, selain ranking; endpoint tier, nomor, Grand Final dan rekap menggunakan helper. `participant-config` tidak tersedia ([server.cjs](../../backend/server.cjs#L339), [server.cjs](../../backend/server.cjs#L5073)).
3. **Staff vs Admin:** `requireStaff` memberi izin kepada tiga role teknis (`ADMIN`, `TEAM`, `TIM_REKAP`); `requireAdmin` membatasi literal `ADMIN`, tetapi hanya sebagian route menggunakannya. Tinjau apakah `TEAM`/`TIM_REKAP` setara Admin/Super Admin untuk tiap data keuangan, scoring, user dan event.
4. **Kepemilikan:** beberapa route menggunakan owner helper; route lain hanya `requireAuth` dan melakukan check di handler. Setiap mutation/read lintas event harus dites dengan user dari Organizer lain. Jangan menyimpulkan seluruh API owner-safe hanya karena dashboard menyembunyikan kontrol.
5. **Super Admin:** penghapusan akun adalah satu aksi yang terbukti memiliki guard terpisah; tidak membuktikan seluruh route Admin punya scope/UX terpisah.
6. **Juri:** Next handler menguji penugasan event/kategori dan range nilai dalam alur yang diperiksa. Route handler itu sendiri direct Prisma dan belum dijangkau routing Nginx yang ditemukan; pengujian role denial harus dilakukan pada endpoint yang benar-benar dipakai production.

## Acceptance criteria otorisasi migrasi

- Hanya tujuh role target yang terlihat pada kontrak API/UI, dengan mapping legacy eksplisit dan rencana migrasi data yang disetujui.
- Super Admin dan Admin memiliki route, menu, dashboard, policy, dan negative tests terpisah.
- Organizer hanya mengakses event milik sendiri; tidak dapat mengubah scoring inti, menambah Juri, mengubah harga, membuka detail transaksi atau konfigurasi keuangan platform.
- Permission Panitia dicek per aksi di server: `registrations`, `registration-scanner`, `score-edit`, `participant-config`, `leaderboard`, `ticket-scanner`.
- Juri terikat ke assignment event/kategori; nilai final immutability dan koreksi Admin dengan old/new/reason/time/actor ditegakkan server-side.
- Uji setiap route langsung tanpa UI untuk role valid, role salah, event milik lain, resource ID tidak ada, permission dicabut dan sesi nonaktif.

