# Stage 3D — Audit Paritas Dashboard Admin/Super Admin Next.js

## 1. Ringkasan eksekutif

Dashboard staff dapat dibuka melalui route Next.js `/dashboard`, tetapi UI domain Admin belum dimigrasikan menjadi UI Next yang mandiri. `app/dashboard/page.jsx` memvalidasi sesi Express lalu merender `AdminDashboardClient`; client itu mengimpor `DashboardPage` dari `src/App.jsx`, yang berisi menu dan panel Admin serta memakai banyak komponen `src/components/` dan utility `src/utils/`. Route `/admin` hanya redirect. Jadi, saat ini Next menyediakan routing, boundary sesi, bootstrap data, dan callback aksi, sedangkan tampilan serta sebagian state/interaksi dashboard tetap berasal dari frontend Vite.

Dashboard memanggil API Express melalui URL `/api/...`; middleware role, kepemilikan event, dan permission tetap berada di Express. Tidak ditemukan pemakaian Prisma dari UI dashboard. Namun ada route Next terpisah `app/api/payments/webhook/route.ts` yang mengakses Prisma dan mengimplementasikan settlement/notifikasi sendiri. Jalur produksi yang terlihat pada Nginx mengarahkan prefix `/api/` ke Express dan konfigurasi Next juga me-rewrite `/api/payments/:path*` ke Express, sehingga keberadaan file Next tersebut **tidak membuktikan bahwa route itu aktif**. Endpoint/provider yang benar-benar digunakan harus dikonfirmasi sebelum perubahan apa pun.

Status Stage 3C pada source saat audit ini: `/api/admin/payments` memakai `requireAdmin`; `/api/admin/merch/orders` tetap memakai `requireStaff` dan response non-`ADMIN` menghilangkan properti `payment`. Ringkasan agregat tetap memakai akses staff dan PATCH PO tetap memakai `requireStaff`.

**Kesimpulan: migrasi UI dashboard Admin/Super Admin masih parsial dan belum siap untuk memensiunkan Vite.** Audit baca-saja ini tidak mengedit source/config/test, tidak menjalankan operasi database, dan tidak melakukan deployment. Worktree telah memuat banyak perubahan lokal sebelum audit; hanya laporan ini yang dibuat untuk Stage 3D.

## 2. Kondisi routing dan rendering

| Route / entry | Perilaku aktual | Status UI |
|---|---|---|
| `/dashboard` | `app/dashboard/page.jsx` memanggil `getExpressUser()`. Tanpa sesi diarahkan ke `/login`; `ADMIN`, `TEAM`, dan `TIM_REKAP` merender `AdminDashboardClient`; Organizer/Event Staff menggunakan `MemberDashboardClient`; Peserta dan Juri dialihkan ke route masing-masing. Role lain jatuh ke `LegacyAppClient`. | Route Next dengan pemeriksaan sesi, tetapi UI Admin masih memakai source `src/`. (`app/dashboard/page.jsx:1-15`) |
| `/admin` | `app/admin/page.jsx` melakukan redirect ke `/dashboard`. | Alias Next, bukan dashboard tersendiri. (`app/admin/page.jsx:1-5`) |
| `/[...legacyPath]` | Catch-all memanggil `LegacyAppClient`, yang secara dinamis memuat default export `src/App.jsx` dengan SSR dimatikan. | Fallback tetap menjalankan aplikasi Vite untuk path yang tidak memiliki route Next khusus. (`app/[...legacyPath]/page.jsx:1-5`, `app/legacy-vite/LegacyAppClient.jsx:1-13`) |
| UI Admin dalam `/dashboard` | `AdminDashboardClient` melakukan dynamic import named export `DashboardPage` dari `src/App.jsx`; `ProfileSettingsModal`, `compressImageFile`, dan validator tanggal juga diimpor dari `src/`. | Next wrapper + komponen Vite; bukan port UI native Next. (`app/dashboard/AdminDashboardClient.jsx:1-9`) |

`src/App.jsx` mendefinisikan `DashboardPage`, navigasi sidebar/mobile, seluruh section Admin, dan lazy import panel seperti `UserManagementDashboard`, `EventManagementSection`, `RegistrationManagement`, `ScoringModule`, `VotingConfigCard`, `TicketingConfigCard`, `QRScanner`, `CatalogManagementSection`, dan `MerchandiseAdminSection` (`src/App.jsx:1-48`, `2502-2545`, `2614-2685`). Dengan demikian route Next tetap bergantung pada graf modul Vite tersebut.

### Rendering dan state

- `DashboardPage` memilih section lewat state client `section`, bukan route per fitur. Komponen sidebar dan drawer mobile berada di `src/App.jsx:2439-2496`; dashboard memakai keduanya di `2556-2695`.
- Wrapper Next memiliki state untuk pengguna, summary, data staff, section, form event/produk, busy/error/notice, dan profil (`app/dashboard/AdminDashboardClient.jsx:87-100`).
- Next mengambil sesi lagi di client melalui `/auth/me` setelah route server sudah memanggil `getExpressUser()` (`AdminDashboardClient.jsx:127-140`). Ini memberi pemeriksaan server untuk render route dan pemeriksaan client untuk bootstrap; endpoint bisnis tetap membutuhkan autentikasi Express.
- `src/App.jsx` menggunakan browser History API, `window.location`, `sessionStorage`, `localStorage`, `createPortal`, lazy loading, dan state React lokal; tidak ditemukan React Router, `BrowserRouter`, atau context provider yang menjadi syarat rendering dashboard (`src/App.jsx:1-48`, `62-80`, `205-275`, `2430-2510`).
- Next dashboard mematikan SSR untuk `DashboardPage` dan menampilkan loading fallback saat chunk dimuat (`AdminDashboardClient.jsx:10-13`). Kesamaan route Next tidak sama dengan migrasi seluruh UI.

## 3. Peta ketergantungan Vite

### Dependency langsung Next dashboard ke source Vite

`app/dashboard/AdminDashboardClient.jsx` mengimpor:

1. `DashboardPage` dari `src/App.jsx` (dynamic import, `ssr: false`).
2. `ProfileSettingsModal` dari `src/components/ProfileSettingsModal.jsx`.
3. `compressImageFile` dari `src/utils/compress-image.js`.
4. `isValidDateDdMmYyyy` dari `src/utils/eventDates.js`.

### Dependency rekursif panel yang dipakai dashboard

- `src/App.jsx` memuat panel Admin dengan lazy import; komponen utama dan pemakaiannya berada di `src/App.jsx:33-48` dan `2614-2685`.
- `EventManagementSection` bergantung pada `DateInput` dan `eventDates.js` (`src/components/EventManagementSection.jsx:1-4`).
- `RegistrationManagement`, `EventSummaryDashboard`, dan konfigurasi event memakai utility tanggal/ranking serta komponen berbagi di `src/` (`RegistrationManagement.jsx:1-7`, `EventSummaryDashboard.jsx:1-4`).
- `ScoringConfigSection` memakai `ScoringModule`, `DashboardConfigModal`, dan helper tanggal (`ScoringConfigSection.jsx:1-5`). `ScoringModule` selanjutnya memakai `ScoringFormatConfiguration`, `RankingConfiguration`, `LeaderboardCards`, utility ranking/tanggal/export, `TimeInput`, serta `socket.io-client` (`ScoringModule.jsx:1-21`).
- Voting/ticketing menggunakan `CompetitionParticipantCard`, `DateInput`, dan `TimeInput` (`VotingConfigCard.jsx:1-5`, `TicketingConfigCard.jsx:1-4`).
- `QRScanner`, account/catalog/merch panels, dan shared modal juga merupakan komponen `src/components/`.

Tidak ditemukan ketergantungan dashboard pada Vite context atau React Router; ketergantungan utamanya adalah kode UI bersama yang tersimpan di `src/`, state/navigation manual di `src/App.jsx`, komponen lazy, dan helper browser/Vite tersebut. Menghapus entry Vite atau memindahkan hanya file page Next tanpa memindahkan dependency ini akan memutus atau mengubah dashboard.

## 4. Inventaris fitur Admin/Super Admin

`TEAM` dan `TIM_REKAP` ikut menggunakan route dan dashboard staff yang sama dengan `ADMIN`. Label UI membedakan Admin dari Tim Rekap, bukan identitas Super Admin. Matriks di bawah mencatat route Next yang menaungi fitur-fitur tersebut; panel tidak memiliki route Next terpisah.

| Fitur | Route Next / komponen utama | Implementasi aktual dan dependency | API Express / otorisasi utama | Native Next / Prisma / paritas |
|---|---|---|---|---|
| Dashboard, ringkasan, navigasi | `/dashboard`; `AdminDashboardClient` → `DashboardPage` | Shell/data state di `app/dashboard/AdminDashboardClient.jsx`; panel/menu di `src/App.jsx`. | `GET /api/admin/summary`; bootstrap juga memuat users, metrics, events, payments (ADMIN saja), products, merch orders, catalog. Summary memakai `requireAuth + requireStaff` (`backend/server.cjs:4924`). | UI bukan native Next; tidak ada Prisma di komponen. Summary/data berasal dari Express. Perilaku wrapper hanya sebagian setara dan belum diuji E2E. |
| Manajemen pengguna | `/dashboard`, section `users`; `UserManagementDashboard` | Panel `src/components/UserManagementDashboard.jsx`; state form/action dari wrapper Next. Fitur mencakup filter, detail dokumen, create akun yang didukung, approve/reject, dan tombol hapus kondisional. | `GET /api/admin/users`, `/metrics`, `POST /api/admin/users`, `PATCH /api/admin/users/:id/status`, `GET /api/admin/users/:id/identity-document`, `DELETE /api/admin/users/:id` (`server.cjs:6390-6550`). Pembacaan/approval staff; delete memeriksa `isSuperAdminUser`. | UI Vite; tidak ada edit role/permission yang ditemukan. Data melalui Express; tidak ada Prisma UI. Wrapper dan callback sebagian setara; belum E2E. |
| Penghapusan khusus Super Admin | Dalam section users; tombol pada `UserManagementDashboard` | UI memakai `canDeleteUsers`, yang diteruskan `DashboardPage` dari user session. `src/App.jsx:2502-2504`, `2633-2643`; tombol di `UserManagementDashboard.jsx:210`, dialog `268`. | `publicUser()` membentuk `canDeleteUsers` dari `isSuperAdminUser`; DELETE memeriksa predicate itu lagi (`server.cjs:302-310`, `6544-6547`). Predicate username/email ada di `backend/super-admin.cjs:1-9`. | UI hanya affordance. Sumber otorisasi adalah Express. Tidak ada role `SUPER_ADMIN` terpisah dan tidak ada dashboard/menu khusus Super Admin. |
| Pengelolaan event | `/dashboard`, section `events`; `EventManagementSection` | Panel dan form di `src/components/EventManagementSection.jsx`; form/action wrapper di `AdminDashboardClient.jsx:21-28`, `152-222`. | `GET /api/admin/events`, `POST/PATCH /api/events`, upload poster, `PATCH /api/admin/events/:id/status`, upload asset receipt bila disediakan. Handler event di `server.cjs:2941`, `3000`, `3157`, `6596`, `6658`, `7438`. | Shared Vite UI. Date validation/payload conversion/upload handling ada di client; otorisasi/transisi tetap backend. Partial parity; ada perbedaan refresh dan kegagalan upload pada edit (lihat §8). |
| Review pendaftaran | `/dashboard`, sections `registrations` dan `events`; `RegistrationManagement`, `EventManagementSection` | Kedua panel berada di `src/components/`; form preview/berkas/status dan export CSV merupakan interaksi Vite. | Participants/preview/files/status/reregistration: `GET /api/admin/events/:id/participants`, `/api/admin/registrations/:id/preview`, `/files/:key`, dan `PATCH` status/reregistration (`server.cjs:6713-6842`, `7354`, `7486`). Handler memeriksa staff, event owner atau permission `registrations` sesuai operasi. | Shared Vite UI; tanpa Prisma langsung. Preview/unduh bukti memerlukan hak yang sama dari endpoint Express. Paritas E2E belum diverifikasi. |
| Konfigurasi peserta/tingkatan dan scoring | `/dashboard`, sections `participant-config`, `scoring-config`, `score-edit`; `ParticipantConfigurationSection`, `ScoringConfigSection`, `ScoringModule` | Source panel/helper di `src/components/`, `src/utils/`; ScoringModule juga memakai Socket.IO client dan membuat draft/edit/export pada client (`ScoringModule.jsx:1-21`, `124`, `670-820`). | `/api/admin/scoring/*`, `/api/admin/scoring-formats*`, assignment/recap/lock/publication/audit dan upload; handlers antara `server.cjs:2137`, `5202-6384`. Unlock submission memakai `requireAdmin` (`server.cjs:2137`). | Shared Vite UI. Ada kalkulasi draft/format/export di frontend; endpoint Express juga menghitung/menyimpan scoring/ranking. Sumber aturan final harus dipertahankan dan dibandingkan sebelum porting. Paritas runtime belum dibuktikan. |
| Ranking, leaderboard, pengumuman, rekap event | `/dashboard`, sections `leaderboard`, `ranking-config`, `announcement`, `event-summary`; `ScoringModule`, `ScoringConfigSection`, `EventSummaryDashboard` | Semua panel `src/components/`; event summary mengisi detail ketika event dipilih. | `GET /api/admin/events/:id/summary`, `/api/admin/scoring/:eventId/ranking`, scoring config/publication. Summary memakai `requireStaff`; scoring route staff/owner/permission (`server.cjs:6384`, `7285`). | Shared Vite UI; hasil utama dibaca dari Express. Frontend juga membentuk tampilan penghargaan/export. Belum ada uji parity browser. |
| Konfigurasi E-Voting | `/dashboard`, section `voting-config`; `VotingConfigCard` | `src/components/VotingConfigCard.jsx`; `DashboardPage` memberi `canSetPrice` hanya ketika role ADMIN (`src/App.jsx:2627-2630`). | `/api/admin/events/:id/voting-config` dan scoring event (`server.cjs:6889`, `6932`); backend menolak perubahan harga untuk non-ADMIN. | UI shared. Flag harga hanya UI; backend tetap enforcement. Partial, belum E2E. |
| Konfigurasi E-Ticketing | `/dashboard`, section `ticketing-config`; `TicketingConfigCard` | `src/components/TicketingConfigCard.jsx`; diberi `canSetPrice` sesuai ADMIN. | `/api/admin/events/:id/ticket-config`; GET `requireStaffOrOwnedEvent`, PUT `requireAdminOrOwnedEvent` (`server.cjs:7120`, `7176`). | UI shared; role/owner enforced server-side. Partial, belum E2E. |
| QR scanner | `/dashboard`, section `scanner`; `QRScanner` | Komponen `src/components/QRScanner.jsx`; menggunakan kamera/BarcodeDetector atau input token manual, pencarian manual, dan feedback/error lokal. | `POST /api/scan/search`, `/scan/re-registration`, `/scan/ticket` (`server.cjs:4418`, `4505`, `4565`); endpoint dapat mengubah status setelah scan valid. | UI shared, tidak ada Prisma. Backend melakukan operasi scan. Perlu test terisolasi karena aksi stateful; runtime belum diverifikasi. |
| Katalog, stok, merchandise dan pesanan | `/dashboard`, section `merch`; `CatalogManagementSection`, `MerchandiseAdminSection` | Panel `src/components/`; wrapper Next menyediakan product/catalog/order callbacks, upload gambar dan refresh (`AdminDashboardClient.jsx:142-148`, `223-301`). | Catalog/products/product image/variants/merch orders/PO PATCH (`server.cjs:3184`, `7600-7676`, `7700-7734`). `GET/PATCH` PO memakai staff; response GET memisahkan detail payment untuk role non-ADMIN pada source saat ini. | Shared Vite UI; Next wrapper bisa memproses PO tanpa nested payment. UI status payment memakai fallback `—` bila objek tiada (`MerchandiseAdminSection.jsx:89`). Partial parity, tidak E2E. |
| Rekap transaksi individual | `/dashboard`, section `payments`; cabang `DashboardPage` | Source panel di `src/App.jsx:2664-2666`; Next bootstrap tidak meminta data tersebut kecuali `ADMIN` (`AdminDashboardClient.jsx:33-40`, `102-105`). | `GET /api/admin/payments` kini `requireAuth + requireAdmin` (`server.cjs:7591-7597`). | Stage 3C tampak konsisten: detail hanya Admin, bukan agregat. Tidak ada Prisma dari UI. Menu/panel shared; perlu mempertahankan perbedaan ini dalam porting. |
| Profil dan logout | Modal dalam `/dashboard`; `ProfileSettingsModal` dan dashboard shell | Modal berasal dari `src/components/ProfileSettingsModal.jsx`, diimpor Next wrapper. | Profile `/api/profile` dan `/api/profile/photo` diproxy Next account route ke Express; logout `POST /api/auth/logout` (`server.cjs:926`, `1053`, `3198`, `3225`). | Shared modal + Next action wrapper. Express menerima sesi/perubahan. Tidak ada Prisma UI. Paritas belum diuji browser. |
| Pengelolaan staf event dari menu Admin | Tidak ditemukan pada navigasi Admin | `EventStaffManagement` digunakan pada alur Organizer di `src/App.jsx`, bukan section Admin. | Endpoint `/api/organizer/events/:eventId/staff*` mengizinkan owner/Admin (`server.cjs:948-1023`). | API ada tetapi UI dashboard Admin tidak ditemukan. Jangan menganggap endpoint sebagai fitur Admin yang sudah termigrasi. |
| Manajemen role/permission global | Tidak ditemukan | User panel dapat memfilter role, tetapi tidak ditemukan form untuk mengubah role atau permission. | Tidak ditemukan endpoint dashboard untuk mengubah role/permission user. | Tidak ditemukan sebagai fitur existing; jangan ditambahkan sebagai bagian migrasi tanpa keputusan produk. |

## 5. Matriks status migrasi

| Lapisan | Status | Bukti / implikasi |
|---|---|---|
| URL dan server-side session guard | **Sudah di Next** | `/dashboard` memanggil `getExpressUser()` dan memilih route staff berdasarkan role (`app/dashboard/page.jsx:1-15`). |
| Super Admin identity | **Express sebagai sumber** | `isSuperAdminUser` hanya mempengaruhi `canDeleteUsers` dan endpoint delete; bukan role/route baru (`backend/server.cjs:302-310`, `6544-6547`; `backend/super-admin.cjs:1-9`). |
| Data staff/dashboard | **Express API; Next wrapper** | Browser memanggil `/api/...`; role guard dan business handlers ada di `backend/server.cjs`. Tidak ditemukan Prisma dalam dashboard components. |
| UI/Admin panels | **Belum dimigrasikan** | `DashboardPage` dan semua panel penting berasal dari `src/App.jsx`/`src/components/`. |
| Helper/interaksi frontend | **Campuran, masih Vite source** | Event transforms, scoring draft/presentation/export, browser scanner dan state tetap hidup di `src/`; Next wrapper memiliki duplikasi sebagian action logic. |
| Route fallback selain route Next khusus | **Masih Vite** | `app/[...legacyPath]` render `LegacyAppClient` → `src/App.jsx`. |
| Runtime parity dan akses per role | **Tidak dapat dinyatakan lulus dari source/build** | Tidak ada browser/E2E lintas-role untuk fitur Admin yang dilakukan dalam audit ini. |
| Next direct DB/business API | **Perlu klarifikasi arsitektur** | Route webhook Next menggunakan Prisma dan business settlement (`app/api/payments/webhook/route.ts:1-5`, `88-177`, `265-290`); jalur produksinya tampak tertutup oleh proxy Express. |

**Ringkasan status fitur:** tidak ada panel Admin utama yang terbukti sebagai UI Next native. Sebagian besar fitur **tersedia melalui reuse/shared Vite source**, bukan migrasi UI. Beberapa interaksi memiliki wrapper khusus Next dan berpotensi berbeda; semua fitur interaktif tetap memerlukan verifikasi perilaku.

## 6. Audit autentikasi dan otorisasi

1. `getExpressUser()` adalah helper server-only; meneruskan cookie request ke `GET /api/auth/me` dengan `cache: no-store`, mengembalikan `null` untuk 401 dan melempar error untuk 403/response gagal (`lib/express-auth.ts:1-45`). Dashboard tidak meminta `requiredRole` dari helper; page memeriksa role hasil session untuk memilih tampilan (`app/dashboard/page.jsx:7-15`).
2. Pemilihan role Next hanya mengatur routing/presentasi. `ADMIN`, `TEAM`, dan `TIM_REKAP` berada di jalur staff; API Express tetap mengautentikasi dan memeriksa role/pemilik/permission per route (`backend/server.cjs:324-398`, `4924`, `6390`, `6596`, `6713`, `6889`, `7591`, `7662`).
3. Identitas Super Admin bukan role. `publicUser()` menambahkan boolean dari predicate backend; delete memanggil predicate yang sama kembali di Express. UI `DashboardPage` memakai boolean sesi dan juga fallback username untuk menampilkan affordance (`backend/server.cjs:302-310`, `6544-6547`; `src/App.jsx:2502-2504`, `2633-2643`; `UserManagementDashboard.jsx:210`, `268`). Ini bukan kontrol otorisasi; endpoint Express yang menentukan akses.
4. Kontrol UI lain juga tidak berdiri sendiri: UI memberi flag untuk harga voting/ticketing dan unlock submission berdasarkan role, sedangkan Express memiliki pengecekan endpoint sesuai kebijakan (`src/App.jsx:2627-2633`; `backend/server.cjs:2137`, `6932-6934`, `7176`).
5. Tidak ada bukti bahwa UI Next mengakses API sensitif dengan hak istimewa server tanpa meneruskan sesi. Dashboard `request()` memakai `credentials: 'include'` dan endpoint Express memerlukan `requireAuth` atau pemeriksaan sesuai resource (`AdminDashboardClient.jsx:43-64`; `backend/server.cjs` pada handlers di tabel §4).

**Stage 3C — source aktual dan regresi yang diperiksa:** `/api/admin/payments` memerlukan `requireAdmin`; endpoint PO tetap `requireStaff` dan PATCH PO tidak berubah. `requireAuth` berjalan sebelum role middleware, sehingga pola handler mempertahankan 401 untuk sesi tanpa autentikasi dan 403 untuk role yang ditolak. `/api/admin/summary` serta `/api/admin/events/:id/summary` tetap `requireStaff`. Response PO non-ADMIN tidak menyertakan properti `payment`. Ini berbeda dari beberapa temuan dalam audit Stage 3A/3B yang mencerminkan snapshot sebelum Stage 3C; source terkini dipakai sebagai bukti untuk laporan ini (`backend/server.cjs:4924`, `7285`, `7591-7597`, `7662-7676`).

## 7. Audit API dan sumber data

### Jalur API dashboard

- `AdminDashboardClient` memiliki bootstrap daftar request staff: summary, users, userMetrics, events, payments, products, merchOrders dan catalog (`app/dashboard/AdminDashboardClient.jsx:33-41`). Dengan role bukan `ADMIN`, request payments dikeluarkan dari bootstrap (`102-105`).
- Wrapper Next dan Vite mengirim request melalui `fetch('/api...')`; tidak ditemukan import Prisma pada dashboard UI atau komponen Admin.
- `deploy/nginx/rekapbaris.conf:401-407` meneruskan generic `/api/` ke Express. Dev single-port juga meneruskan `/api/` ke Express (`scripts/dev-proxy.cjs:25-54`). `next.config.mjs:4-17` me-rewrite beberapa prefix/API tertentu, tetapi tidak mendefinisikan rewrite generik `/api/admin/*`. Karena itu pola deploy/ingress merupakan dependency nyata: standalone Next tanpa Nginx/dev proxy tidak otomatis memiliki forwarding admin yang sama.
- Profile Next memakai BFF `app/api/account/profile/route.ts` dan `photo/route.ts` untuk meneruskan cookie ke Express. Ini proxy tipis, bukan query database dari client (`route.ts:5-23`; `photo/route.ts:5-36`).

### Ketergantungan Prisma dan business logic

- Tidak ditemukan pemakaian Prisma di `AdminDashboardClient`, `src/App.jsx`, atau komponen dashboard Admin.
- Pemakaian Prisma dalam route API Next yang ditemukan adalah `app/api/payments/webhook/route.ts`: route mengimpor Prisma/client, memvalidasi payload/signature, membaca/mengubah `Transaction`, mengubah order, membuat tiket dan memproses notifikasi (`route.ts:1-5`, `28-85`, `88-177`, `179-289`). Itu adalah business logic/persistence di Next, bertentangan dengan sasaran akhir “Express satu-satunya backend/API”, walaupun bukan request dari dashboard Admin.
- Di Express juga ada handler Midtrans `/api/payments/midtrans/notification` (`backend/server.cjs:4755`) dan Nginx mengarahkan generic `/api/` ke backend. `next.config.mjs` me-rewrite `/api/payments/:path*` ke backend. Karena itu file webhook Next mungkin tidak menerima traffic dalam topologi normal yang diperiksa; audit source tidak membuktikan route/provider aktif. Jangan mengubah atau memensiunkan salah satu jalur sebelum pemilik deployment mengonfirmasi callback yang terdaftar dan handler yang digunakan.
- `app/api/scoring/submit/route.ts` tidak mengakses Prisma; POST mengembalikan 410 dan menyuruh memakai submission Juri (`route.ts:1-9`). Tidak ditemukan bahwa dashboard Admin memakai endpoint tersebut.
- Tidak ditemukan mock/sample data untuk bootstrap dashboard Admin. Summary, pengguna, event, scoring, payments, katalog, produk dan pesanan datang dari response API Express. Nilai fallback seperti array kosong/form awal adalah state UI, bukan fixture backend.

### Payload dan error handling

- Next `request()` memeriksa content type, 204, HTTP status, dan JSON response; error menjadi `Error` dengan pesan server atau status HTTP (`AdminDashboardClient.jsx:43-64`). Vite `api()` juga memeriksa HTTP/JSON, tetapi menyimpan `status` dan memberi pesan khusus ketika koneksi API tidak terjangkau (`src/App.jsx:80-103`).
- Kedua bootstrap menggunakan `Promise.allSettled` agar request dashboard independen; kegagalan dicatat. Next mengumpulkan label failed dan melempar error dari `refreshDashboard`; bila summary juga gagal dan belum ada, komponen menampilkan layar error/retry (`AdminDashboardClient.jsx:102-123`, `331-338`). Vite mengisi data berhasil, mempertahankan data lama untuk request gagal dan menampilkan toast error (`src/App.jsx:340-379`). Jadi kegagalan summary dan recovery tidak sepenuhnya sama.
- Komponen review/scanner/scoring mempunyai state error/loading lokal; tidak ada verifikasi browser pada audit ini untuk memastikan semua kegagalan fetch tampil tepat di semua panel. Ini perlu cakupan E2E sebelum porting.

## 8. Perbandingan perilaku Vite vs Next.js

| Fitur/alur | Vite | Next.js saat ini | Status paritas |
|---|---|---|---|
| UI dashboard dan section | Menggunakan `DashboardPage` dari `src/App.jsx`. | Dynamic import named export komponen yang sama. | **Reuse, bukan migrasi.** UI state dan section terlihat berasal dari implementasi yang sama; tidak ada uji browser yang mengonfirmasi parity rendering. |
| Session dan route | SPA mengambil `/api/auth/me`, lalu memilih dashboard berdasarkan role. | Server page memanggil `getExpressUser()` dan kemudian client meminta `/auth/me` lagi. | **Sebagian.** Next menambah server-side redirect; kedua jalur tetap mengandalkan Express. |
| Bootstrap data | Delapan request untuk ADMIN; role non-ADMIN mengisi payment dengan array kosong tanpa request setelah Stage 3C. | Daftar request yang sama, filter payments berdasar role ADMIN, paralel dan `allSettled`. | **Sebagian besar setara di source.** Label kegagalan dan efek pada UI berbeda. |
| Summary gagal / request parsial | Gagal dicatat sebagai toast; hasil sukses lain tetap dipakai. `DashboardPage` tetap dirender di jalur staff dan summary overview memiliki loading state. | Jika summary tak tersedia, error menjadi layar penuh dengan retry; bila ada hasil parsial lain, tampil toast. | **Berbeda.** Dampak paling besar jika summary gagal saat bootstrap. (`src/App.jsx:351-379`, `979`; `AdminDashboardClient.jsx:113-139`, `331-338`) |
| Create event dan upload poster | Validasi tanggal; payload konversi; create kemudian upload poster; refresh data dashboard **dan publik**; pesan membedakan event Admin yang langsung aktif dan pengajuan lain. Upload poster create yang gagal dilaporkan sebagai partial success. | Validasi/payload dan upload poster juga ada; refresh dashboard, tetapi tidak refresh daftar event publik; pesan sukses generik. Poster create gagal juga partial success. | **Sebagian / perbedaan UX dan cache.** Perlu menyamakan refresh dan feedback tanpa mengubah aturan bisnis. (`src/App.jsx:670-710`; `AdminDashboardClient.jsx:69-84`, `171-190`) |
| Edit event dan upload | Setelah PATCH, kegagalan upload poster ditangkap dan diberitahukan sebagai partial success; refresh dashboard/public tetap dijalankan. Receipt assets di-upload melalui endpoint terpisah. | Kegagalan upload poster masuk catch umum sebelum refresh; event dapat sudah tersimpan di Express tetapi UI menampilkan gagal dan tidak menjalankan refresh/receipt-assets. | **Perbedaan perilaku terverifikasi di source; P2.** (`src/App.jsx:714-762`; `AdminDashboardClient.jsx:192-221`) |
| Pengguna dan Super Admin | User panel bersama; Vite `deleteAccount` memeriksa `user.canDeleteUsers` sebelum request. | UI panel sama, tetapi callback `deleteUser` Next langsung mengirim DELETE; button affordance bergantung pada `canDeleteUsers`. | **Backend aman, UX guard berbeda.** Express tetap menolak non-Super Admin. Pertahankan predicate server dan uji aksi langsung, jangan menjadikan guard UI otorisasi. (`src/App.jsx:610-626`; `AdminDashboardClient.jsx:302-306`; `server.cjs:6544-6547`) |
| Event/pendaftar/scoring/voting/ticketing | Komponen dan callback berada di `src/`; request menuju API Express. | Panel yang sama di-render oleh Next `DashboardPage`; sebagian aksi dibungkus callback Next. | **Reuse / parity source sebagian.** Formulir, uploads, downloads, scoring draft/export dan state belum dipisahkan atau diuji ulang pada runtime Next. |
| Merchandise dan PO | Komponen sama; refresh status melalui API. | Komponen sama; wrapper Next menjalankan callbacks setara. API response PO non-ADMIN kini tanpa `payment`, UI status non-pending memakai fallback `—`. | **Paritas operasional sebagian.** PO dapat dikelola tanpa nested payment; server permission tetap penentu. |
| Rekap pembayaran | Sekarang UI meminta dan menampilkan detail hanya untuk role `ADMIN`. | Sama: filter bootstrap dan panel berdasarkan role `ADMIN`. | **Paritas source sesuai Stage 3C.** Aggregates summary tetap diload untuk staff; jangan menggabungkan hak agregat dengan endpoint transaksi. |
| Profil dan logout | Shared modal; API profile/logout melalui helper Vite. | Modal diimpor Next dari `src/`; wrapper mengarahkan profile ke `/api/account/*`, logout ke Express lalu `router.replace('/login')`/refresh. | **Partial.** Alur endpoint setara secara source, tetapi komponen tidak native dan belum diuji browser/session. |
| Error boundary | Dashboard staff dalam `src/App.jsx` dibungkus `SectionErrorBoundary`. | `AdminDashboardClient` tidak membungkus `DashboardPage` dengan boundary tersebut. | **Berbeda.** Kegagalan render lazy panel dapat mempunyai UX/pemulihan berbeda. (`src/App.jsx:979`; `AdminDashboardClient.jsx:341-376`) |
| Empty state dan pagination | Panel memakai empty state sesuai komponen; API membatasi users/payment dan tidak ditemukan pagination di dashboard. | Panel yang sama; batas API tetap. | **Shared limitation.** Build/source tidak membuktikan kelengkapan data di atas batas endpoint. |

Tidak ada fitur yang diklasifikasikan **paritas penuh terverifikasi** karena tidak ada pengujian UI/browser Next-vs-Vite dalam audit ini. “Reuse” menandakan source komponen sama, bukan pembuktian seluruh alur interaksi.

## 9. Temuan berdasarkan prioritas

### P1

1. **UI dashboard Admin masih bergantung pada aplikasi Vite.** Route Next mengimpor `DashboardPage` dari `src/App.jsx`; semua panel utama juga berasal dari `src/components/`. Pensiun atau refactor Vite sebelum graf dependency dipindahkan dan diuji berisiko memutus dashboard. Bukti: `app/dashboard/AdminDashboardClient.jsx:1-13`; `src/App.jsx:33-48`, `2502-2545`, `2614-2685`.
2. **Ada business logic/persistence webhook di Next selain Express.** `app/api/payments/webhook/route.ts` menjalankan Prisma transaction, settlement, order/ticket update, serta notifikasi, sementara Express juga mempunyai Midtrans notification handler. Topologi Nginx/Next config saat ini tampak mengarahkan pembayaran ke Express, sehingga route Next bisa jadi tidak aktif; sumber saja tidak membuktikan jalur production aktual. Tetapkan satu handler aktif sebagai bagian dari keputusan arsitektur terpisah; jangan mengubahnya dalam migrasi UI tanpa persetujuan. Bukti: `app/api/payments/webhook/route.ts:1-5`, `88-177`, `265-289`; `backend/server.cjs:4755`; `next.config.mjs:14-16`; `deploy/nginx/rekapbaris.conf:401-407`.

### P2

3. **Wrapper Next mengimplementasikan duplikasi action logic.** `eventPayload`, validasi tanggal, upload, create/update, status, dan refresh berada di `AdminDashboardClient`, sedangkan counterpart juga berada di `src/App.jsx`. Perbedaan edit poster menunjukkan kedua cabang sudah dapat berperilaku berbeda. Saat migrasi native, risiko mempertahankan dua implementasi berlanjut sampai pemilik parity dan test matrix ditentukan. Bukti: `AdminDashboardClient.jsx:69-84`, `171-221`; `src/App.jsx:670-762`.
4. **Failure handling bootstrap berbeda.** Next mengubah gagal summary menjadi layar error/retry yang menghalangi dashboard; Vite tetap merender shell/dashboard dan melaporkan toast. Data lain mungkin berhasil pada kedua jalur. Bukti: `AdminDashboardClient.jsx:102-139`, `331-338`; `src/App.jsx:351-379`, `979`.
5. **Konfigurasi proxy merupakan dependency operasional.** `next.config.mjs` tidak memiliki generic rewrite `/api/admin/*`; request dashboard berjalan karena ingress Nginx/dev-proxy meneruskan `/api/` ke Express. Direct `next start` tanpa proxy tersebut tidak dijamin memiliki perilaku yang sama. Bukti: `next.config.mjs:4-17`; `deploy/nginx/rekapbaris.conf:401-407`; `scripts/dev-proxy.cjs:25-54`.
6. **Kebijakan Super Admin mempunyai presentasi frontend dan enforcement backend yang berbeda lapisan.** Dashboard memakai `canDeleteUsers` serta fallback username untuk menampilkan tombol, tetapi callback Next tidak memiliki guard client yang sama dengan Vite. Backend delete mengulang `isSuperAdminUser` dan tetap menjadi otoritas; risiko utamanya UX dan kemungkinan drift, bukan bypass API yang terbukti. Bukti: `src/App.jsx:610-626`, `2502-2504`; `AdminDashboardClient.jsx:302-306`; `backend/server.cjs:6544-6547`.

### P3

7. **Error boundary tidak terpasang di wrapper Next.** Vite membungkus dashboard dengan `SectionErrorBoundary`; Next tidak. Bukti: `src/App.jsx:979`; `AdminDashboardClient.jsx:341-376`.
8. **Beberapa area kompleks belum memiliki parity evidence.** Scoring memuat Socket.IO, formula draft, unlock, upload/export; QR scanner dapat memutasi state; review pendaftaran memuat berkas. Tidak ada runtime test/browser lintas-role yang membuktikan hasil dan error state sama. Bukti: `ScoringModule.jsx:1-21`, `124-132`, `670-820`, `1392-1400`; `QRScanner.jsx:40-100`; `RegistrationManagement.jsx:32-41`, `145-202`.
9. **Feature administrasi yang hanya memiliki endpoint tidak boleh dianggap sudah dimigrasikan.** Tidak ditemukan UI Admin untuk pengelolaan staf event atau pengubahan global role/permission; endpoint assignment staf ada tetapi komponen terlihat pada alur Organizer. Bukti: `src/App.jsx:33-48`, `1300-1480`; `backend/server.cjs:948-1023`.

## 10. Risiko migrasi

- **Dependency/layout:** menghapus import Vite sebelum menggantikan panel, helper tanggal, modal, scoring utilities, dan socket client akan memutus build atau fitur runtime.
- **Perubahan business rules tidak disengaja:** formula/draft scoring dan validasi/payload event dapat berubah saat dipindahkan. Backend/API yang sedang digunakan adalah kontrak; jangan mengubahnya sebagai bagian migrasi UI tanpa persetujuan.
- **Role dan identitas khusus:** `ADMIN` bukan sinonim Super Admin. Jangan menambah role baru atau menurunkan keputusan ke UI. Delete dan semua operasi sensitif tetap harus ditolak oleh Express jika tidak sah.
- **Permukaan finansial:** porting harus mempertahankan detail payments hanya untuk ADMIN, response PO staff tanpa payment object, PATCH PO, dan akses agregat staff yang tidak diputuskan untuk berubah.
- **Stateful scanner dan scoring:** scanner dapat menandai pemakaian; unlock, submission, dan update recap mengubah state. Pengujian harus menggunakan fixture/database test terisolasi, bukan environment development/production.
- **Upload/file access:** poster, asset kwitansi, identitas, bukti transfer, foto/berkas pendaftar memerlukan verifikasi tipe/ukuran, URL, hak akses, partial-success, serta refresh/preview/download.
- **Batas data API:** users dibatasi 500 dan payment 100; dashboard tidak menunjukkan pagination di source yang diperiksa. Migrasi visual tidak otomatis menyelesaikan risiko subset data.
- **Deployment routing:** direct `next start` berbeda dari Next di belakang Nginx/dev-proxy. Pastikan API ingress sebelum menyimpulkan endpoint hilang atau menambah BFF.
- **Webhook ganda/ambigu:** hanya source/deployment owner yang dapat mengonfirmasi callback Midtrans dan kode yang menerima traffic. Audit ini tidak memverifikasi URL provider atau environment production.
- **Cakupan cutover:** dashboard Admin hanyalah sebagian role/route. Catch-all Vite dan fitur publik/Peserta/Juri/Organizer juga tetap ada. Jangan memensiunkan Vite sampai seluruh role/fitur wajib sudah berpindah dan terverifikasi.

## 11. Urutan migrasi yang direkomendasikan

1. **Tetapkan baseline dan kontrak.** Simpan matriks skenario yang sama untuk Vite/Next, fixture uji, payload endpoint, role yang diharapkan, serta alur file/error. Pertahankan source Vite sebagai acuan; jangan mengubah API/aturan bisnis.
2. **Tentukan pemilik API/proxy dan webhook.** Dokumentasikan ingress production/dev dan handler pembayaran yang benar-benar aktif. Selaraskan target “Express satu-satunya backend” sebelum perubahan route webhook atau database pada Next.
3. **Bangun shell/dashboard Next dan adapter API tipis.** Migrasikan layout/menu/loading/error boundaries dan aksesibilitas sambil mempertahankan URL dan data contract; jangan menaruh role authorization atau domain logic di Next.
4. **Migrasikan ringkasan dan profil.** Cakupan kecil, mudah dibandingkan; verifikasi aggregate per role tetap sama, profile/logout/session redirect dan kegagalan API.
5. **Migrasikan manajemen user termasuk Super Admin.** Uji Admin biasa versus predicate Super Admin, list/detail/document, create/approval/rejection dan delete/blocker. Server tetap enforcement; jangan mengubah role/config akun.
6. **Migrasikan event dan review pendaftaran.** Uji seluruh form, tanggal, status, upload/partial-success, receipt assets, preview/download proof, permission Organizer/Event Staff, refresh setelah perubahan.
7. **Migrasikan katalog/merch dan transaksi.** Pertahankan kemampuan operasional staff untuk PO, pastikan data payment hilang pada response role non-ADMIN, Admin tetap melihatnya, PATCH unchanged, payments global ADMIN-only dan agregat tidak berubah.
8. **Migrasikan voting/ticketing, scoring/ranking dan pengumuman.** Komponen ini kompleks dan memakai konfigurasi/rumus, audit trail, Socket.IO, file export dan privileged unlock. Bandingkan score/ranking output dan lock/publication sebelum cutover.
9. **Migrasikan QR scanner terakhir di domain operasional.** Verifikasi event permission, tiket/daftar ulang valid/invalid/used/concurrent menggunakan database test terisolasi karena scan sukses memutasi data.
10. **Uji keseluruhan role dan cutover.** Jalankan E2E untuk semua role wajib, check direct URL/reload/back, desktop/mobile, request/error recovery, dan build. Pensiunkan Vite hanya setelah semua role dan seluruh fitur wajib (bukan hanya dashboard Admin) selesai dipindah serta disetujui.

## 12. Daftar pengujian yang diperlukan

Pengujian berikut adalah rekomendasi; tidak dijalankan pada audit baca-saja ini.

- **Route/session:** unauthenticated `/dashboard` ke `/login`; Admin biasa dan identitas Super Admin tetap role `ADMIN`; `TEAM`, `TIM_REKAP`, Organizer, Event Staff, Juri, Peserta diarahkan ke dashboard yang benar; role tak dikenal tidak mendapat hak API.
- **Super Admin:** Admin biasa tidak dapat menghapus; Super Admin predicate tampil dengan benar untuk username/email yang disetujui; direct DELETE tetap ditolak backend jika bukan Super Admin; uji self-delete, role target, blocker dan data relasi memakai DB test fixture.
- **Bootstrap/error:** semua request berhasil; hanya satu API gagal; summary gagal; session menjadi 401; retry; error JSON/non-JSON/204; memastikan data sukses tetap terlihat dan feedback tidak menyatakan aksi gagal bila mutasi sebenarnya berhasil.
- **Summary/aggregates:** ADMIN, TEAM, TIM_REKAP mendapat kontrak existing yang sama; event summary/statistik tidak berubah; jangan gunakan test yang mengakses database dev/production.
- **Payments dan PO Stage 3C:** tanpa sesi/role matrix; payments ADMIN-only; identitas ADMIN apa pun diizinkan; merch orders ADMIN lengkap, TEAM/TIM_REKAP tanpa nested payment/sensitive aliases namun buyer/PO tetap ada; PATCH status PO tetap bekerja sesuai aturan sebelumnya.
- **Users:** filter/detail/dokumen, create jenis akun yang tersedia, approval/rejection/notification, batas 500 dan tampilan empty/error; tidak ada mutasi role/permission baru.
- **Events/registrations:** field validation/date, owner, transisi status, poster/receipt asset success/failure, registration proof/file access, approval, daftar ulang, tier update dan refresh.
- **Scoring/ranking:** formulas and configured weights/penalties, rounding/tie-break/Grand Final, audit, upload/import/export, socket connection/reconnect, lock/publication, unlock hanya role yang ditentukan backend; bandingkan hasil Vite dan Next pada dataset fixture yang sama.
- **Voting/ticketing:** harga/hak Admin, owner/permission, konfigurasi kuota/kategori, event lintas pemilik, summary dan data penjualan.
- **QR scanner:** manual search, kamera/token, role/owner, valid/expired/used token, duplicate/concurrent scan; jalankan terhadap fixture DB terisolasi karena status dapat berubah.
- **Merch/catalog:** create/update/delete catalog, product/variant stock, image upload, pending approval, PATCH status, refresh 15 detik, status payment hilang untuk staff namun tabel PO tetap berfungsi.
- **UX/parity:** bandingkan loading/empty/error, navigation desktop/mobile, `/admin` redirect, browser back/reload, error boundary dan hasil partial-success pada Vite vs Next.
- **API architecture:** verify ingress/proxy route mapping dan handler webhook aktif di staging dengan pemilik deployment; tidak menjalankan webhook terhadap production.

## 13. Kesimpulan kesiapan migrasi

**Status: PARSIAL — belum siap untuk memensiunkan Vite atau memulai cutover penuh.**

Next telah menjadi route/session shell untuk dashboard staff dan menghubungkan data/action ke Express. Sebagian hak istimewa dan akses finansial memiliki backend enforcement sesuai source aktual. Namun tidak ada UI domain Admin yang terbukti native Next: panel utama masih berasal dari `src/App.jsx`/`src/components/`, dan wrapper action Next telah berbeda dari Vite pada refresh/error partial-success. Selain itu, ada route webhook Next dengan Prisma/business logic yang jalur runtime-nya belum dikonfirmasi.

Pertahankan Vite sebagai acuan perilaku, jangan mengubah endpoint/aturan/role/data, dan jangan memulai pensiun Vite sampai migrasi per fitur, pengujian seluruh role, validasi jalur webhook, serta persetujuan parity selesai.

### Dokumen acuan yang dibaca

- `docs/audit/ADMIN_SUPER_ADMIN_NEXT_MIGRATION_AUDIT.md`
- `docs/audit/FINANCIAL_ACCESS_AUDIT.md`
- `docs/audit/AUTH_EXPRESS_MIGRATION_IMPLEMENTATION.md`
- `docs/audit/AUTH_EXPRESS_MIGRATION_VERIFICATION.md`

### Status workspace dan batas audit

Worktree sudah memiliki perubahan lokal staged/unstaged/untracked/deleted sebelum audit, termasuk source, konfigurasi, database schema/migration, dokumentasi dan direktori asset. Audit tidak mengubah atau memulihkan perubahan tersebut. Laporan ini adalah satu-satunya file yang dibuat untuk Stage 3D. Tidak ada test yang dijalankan, query database, migration/seed, akses data production, atau deployment karena tugas ini audit baca-saja dan pembuatan dokumen.
