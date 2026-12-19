# Master Role & Permission Matrix — Rekap Baris

> **Jenis dokumen:** acuan desain final dan analisis kesenjangan implementasi statis.  
> **Batas:** dokumen ini tidak mengubah atau menyatakan bahwa sistem telah memenuhi desain. Referensi source menunjukkan kode yang diperiksa, bukan bukti runtime, deployment aktif, atau kondisi database produksi. Tidak ada test, build, migrasi, deployment, atau query database yang dijalankan untuk penyusunan dokumen ini.

## 1. Tujuan dan ruang lingkup

Dokumen ini menjadi acuan desain tunggal bagi role resmi, akses modul, CRUD/action, ownership, permission Panitia, authority scoring, pelaporan keuangan, retensi, dan penghapusan data. Matriks memisahkan:

- **DESAIN FINAL** — aturan produk yang harus ditegakkan server-side.
- **IMPLEMENTASI SAAT INI** — bukti statis yang ditemukan di repository, dengan status kesenjangan.

Ruang lingkup mencakup tujuh role resmi, API Express, Next.js Route Handlers, NextAuth, model Prisma, jalur frontend, kebijakan audit, acceptance criteria, dan rencana pengujian. Alias lama serta model legacy dibahas sebagai kompatibilitas implementasi, bukan sebagai role atau sumber kewenangan tambahan.

### Status yang digunakan

Status dalam matriks akses:

- `ALLOWED` — diizinkan sesuai batas pada kolom scope/batasan.
- `DENIED` — dilarang.
- `CONDITIONAL` — hanya diizinkan jika prasyarat yang tertulis terpenuhi.
- `NOT APPLICABLE` — operasi tidak relevan untuk resource tersebut.
- `UNVERIFIED` — belum ada bukti cukup untuk menetapkan perilaku implementasi.

Status kesenjangan implementasi:

- `COMPLIANT` — bukti yang diperiksa sesuai dengan aturan desain.
- `PARTIAL` — sebagian aturan tersedia, belum lengkap.
- `CONFLICT` — bukti implementasi bertentangan dengan desain.
- `MISSING` — kontrol/kemampuan yang diwajibkan tidak ditemukan.
- `UNVERIFIED` — tidak dapat dipastikan dari bukti statis yang diperiksa.

Status `ALLOWED` pada tabel adalah ketentuan desain, bukan klaim kemampuan aplikasi saat ini. Status kesenjangan aktual ditulis terpisah pada bagian 15.

## 2. Prinsip dasar otorisasi

### DESAIN FINAL

1. Express adalah sumber tunggal business logic dan otorisasi backend. Next.js adalah frontend produksi yang dituju; Next.js Route Handlers yang berfungsi sebagai BFF hanya memvalidasi transport seperlunya dan meneruskan permintaan, tanpa menjadi policy engine kedua atau mengakses Prisma untuk aturan domain.
2. Setiap request sensitif harus memeriksa identitas, role resmi hasil pemetaan, status akun, permission aktual, ownership/tenant, assignment, status workflow, dan hubungan objek yang relevan di backend.
3. Otorisasi berlaku untuk setiap resource ID dalam request. Keberhasilan pemeriksaan terhadap suatu `eventId` tidak memberi izin atas `registrationId`, `judgeId`, `paymentId`, atau child resource lain tanpa memastikan relasinya.
4. UI, sidebar, menu, tombol, route guard frontend, dan klaim role di session bukan kontrol keamanan. Endpoint langsung harus tetap menolak akses yang dilarang.
5. Backend membaca permission Panitia terkini pada setiap request. Perubahan atau pencabutan izin berlaku pada request berikutnya tanpa logout/login; cache tidak boleh memperpanjang izin yang sudah dicabut.
6. Default untuk role atau alias yang tidak dikenal adalah deny. Alias lama harus dipetakan eksplisit dan tidak boleh memperoleh hak lebih luas daripada role resmi tujuannya.
7. Hak akses bersifat terpisah per aksi: boleh membaca tidak berarti boleh membuat, mengubah, menghapus, memfinalisasi, menerbitkan, mengoreksi, memindai, atau mengakses bukti transaksi.
8. Aksi istimewa yang memengaruhi nilai final, uang, identitas, kepemilikan, publikasi, atau penghapusan harus diaudit secara append-only dengan aktor, role, objek, nilai sebelum/sesudah yang relevan, alasan, waktu, dan correlation/reference ID.
9. Penghapusan permission/assignment operasional tidak sama dengan menghapus riwayat. Revoke dicatat dan riwayat audit dipertahankan.
10. Respons publik hanya boleh mengandung field yang memang dipublikasikan. Menemukan suatu record lewat endpoint publik tidak boleh mengungkap field privat melalui include/serialisasi yang tidak dibatasi.

### IMPLEMENTASI SAAT INI

Express memiliki helper role, staff, ownership, dan permission event; beberapa Next.js handlers juga melakukan otorisasi dan akses Prisma sendiri. Status arsitektur otorisasi: **CONFLICT**. Bukti: [backend/server.cjs](../../backend/server.cjs#L315), [app/api/juri/score/route.ts](../../app/api/juri/score/route.ts#L1), [app/api/scoring/submit/route.ts](../../app/api/scoring/submit/route.ts#L1), serta audit route di [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md#L153).

## 3. Definisi tujuh role resmi

### DESAIN FINAL

| Role resmi | Definisi dan batas utama |
|---|---|
| **Super Admin** | Pemegang kewenangan pengawasan dan intervensi administratif tingkat sistem. Memiliki kemampuan operasional Admin dan aksi khusus platform yang secara eksplisit dibatasi. Satu-satunya role yang boleh membuat akun Admin dan melakukan penghapusan permanen data kritis melalui prosedur khusus. Tidak boleh menghapus jejak audit tindakannya sendiri. |
| **Admin** | Mengelola operasi administrasi sesuai permission sistem, termasuk pengelolaan akun dan penugasan Juri. Tidak boleh membuat akun Admin, menghapus data, menggantikan fungsi Super Admin, atau melakukan koreksi final tanpa mekanisme audit khusus. |
| **Organizer** | Pemilik event dan pengelola operasi event yang dimilikinya. Hanya dapat mengakses event sendiri; mengelola Panitia dan permission Panitia pada event tersebut; mengelola konfigurasi operasional peserta; melihat agregat keuangan event. Tidak boleh mengubah inti scoring, harga tiket, detail transaksi/bukti pembayaran, atau menghapus data kritis. |
| **Panitia** | Pengguna operasional dengan satu atau lebih divisi rekomendasi serta permission granular per event. Divisi tidak memberikan hak akses dengan sendirinya; hak aktual hanya permission yang tersimpan dan diperiksa backend. Tidak dapat mengubah permission dirinya sendiri. |
| **Juri** | Penilai yang ditugaskan Admin/Super Admin pada event dan kategori tertentu. Hanya dapat membaca konteks penilaian minimum dan mengirim nilai pada assignment aktifnya. Submit final mengunci nilai bagi Juri. |
| **Peserta** | Pengguna yang mengakses pendaftaran, profil, roster, dokumen, pembayaran, dan riwayat miliknya sendiri sesuai status registrasi serta aturan event. Tidak dapat membaca data peserta lain atau mengubah scoring internal. |
| **Pengunjung** | Pengguna tanpa kewenangan privat. Hanya dapat membaca informasi dan hasil yang memang dipublikasikan; aksi publik seperti memulai pembelian hanya melalui alur publik yang disetujui dan tidak membuka data privat. |

### IMPLEMENTASI SAAT INI

Prisma memiliki sembilan nilai enum, bukan tujuh role eksplisit. Super Admin tidak menjadi nilai role Prisma tersendiri, sementara Panitia dan Pengunjung juga tidak memiliki representasi resmi eksplisit. Status pemetaan: **CONFLICT**. Bukti: [prisma/schema.prisma](../../prisma/schema.prisma#L11), [backend/roles.cjs](../../backend/roles.cjs#L1), [backend/super-admin.cjs](../../backend/super-admin.cjs#L1).

## 4. Hierarki kewenangan

### DESAIN FINAL

Urutan berikut adalah hierarki pengawasan, bukan pewarisan akses tanpa batas:

1. **Super Admin:** seluruh fungsi Admin yang relevan ditambah fungsi sistem yang dibatasi, termasuk membuat Admin serta aksi penghapusan kritis yang mendapat persetujuan/prosedur dan audit.
2. **Admin:** administrasi lintas event sesuai kebijakan; pembuatan akun Admin dan penghapusan data selalu ditolak. Admin dapat mengoreksi nilai final hanya melalui aksi koreksi khusus dan terdokumentasi.
3. **Organizer:** hanya event yang dimiliki. Organizer mengelola operasi event dan akses Panitia dalam cakupan itu; bukan otoritas scoring inti, harga, transaksi individual, atau penghapusan kritis.
4. **Panitia:** event dan operasi yang tepat sesuai permission aktual. Divisi tidak menambah hak.
5. **Juri:** assignment event/kategori yang aktif, tidak dapat berpindah sendiri atau mengubah nilai final sendiri.
6. **Peserta:** data miliknya sendiri, dengan validasi status dan relasi.
7. **Pengunjung:** hanya permukaan publik yang dipublikasikan.

Hak atas satu event, jabatan, atau resource tidak dapat diwariskan ke event atau resource lain. Admin/Super Admin dapat melakukan pengawasan atau intervensi administratif atas Panitia, namun pengelolaan permission rutin untuk event Organizer tetap dilakukan Organizer pemiliknya.

### IMPLEMENTASI SAAT INI

`requireStaff` saat ini memperlakukan `ADMIN`, `TEAM`, dan `TIM_REKAP` sebagai staff; helper Super Admin mengenali username khusus/email konfigurasi. Pembedaan Admin/Super Admin yang konsisten pada seluruh operasi belum terbukti. Status: **CONFLICT**. Bukti: [backend/roles.cjs](../../backend/roles.cjs#L1), [backend/super-admin.cjs](../../backend/super-admin.cjs#L1), [backend/server.cjs](../../backend/server.cjs#L329).

## 5. Master Role × Modul Matrix

### DESAIN FINAL

Setiap sel menunjukkan akses dasar ke modul; CRUD dan aksi istimewa diperinci di bagian 6.

| Modul/resource | Super Admin | Admin | Organizer | Panitia | Juri | Peserta | Pengunjung |
|---|---|---|---|---|---|---|---|
| Konfigurasi platform dan role | `ALLOWED` | `CONDITIONAL` — operasi admin non-Super Admin | `DENIED` | `DENIED` | `DENIED` | `DENIED` | `DENIED` |
| Dashboard dan navigasi role | `ALLOWED` — Super Admin khusus | `ALLOWED` — Admin khusus | `ALLOWED` — event milik sendiri | `ALLOWED` — event dan permission sendiri | `ALLOWED` — assignment sendiri | `ALLOWED` — profil/registrasi sendiri | `ALLOWED` — publik |
| Pengelolaan akun | `ALLOWED` | `CONDITIONAL` — tidak membuat Admin | `CONDITIONAL` — Panitia event sendiri | `DENIED` | `DENIED` | `CONDITIONAL` — hanya alur akun sendiri | `CONDITIONAL` — hanya pendaftaran publik |
| Event dan operasi event | `ALLOWED` | `ALLOWED` | `ALLOWED` — event sendiri | `CONDITIONAL` — aksi dengan permission | `CONDITIONAL` — konteks penugasan | `CONDITIONAL` — informasi event/registrasi sendiri | `CONDITIONAL` — event publik |
| Assignment dan akses Panitia | `CONDITIONAL` — oversight/intervensi | `CONDITIONAL` — oversight/intervensi | `ALLOWED` — kelola rutin event sendiri | `CONDITIONAL` — menggunakan permission, tidak mengubahnya | `NOT APPLICABLE` | `NOT APPLICABLE` | `NOT APPLICABLE` |
| Registrasi, roster, dan peserta | `ALLOWED` | `ALLOWED` | `ALLOWED` — event sendiri | `CONDITIONAL` — `registrations`/`participant-config` | `CONDITIONAL` — data minimum scoring | `ALLOWED` — data sendiri | `CONDITIONAL` — ringkasan yang dipublikasikan |
| Konfigurasi operasional peserta | `ALLOWED` | `ALLOWED` | `ALLOWED` — event sendiri | `CONDITIONAL` — `participant-config` | `DENIED` | `CONDITIONAL` — data/roster sendiri sesuai workflow | `DENIED` |
| Konfigurasi inti scoring | `ALLOWED` | `ALLOWED` | `DENIED` | `DENIED` | `DENIED` | `DENIED` | `DENIED` |
| Penugasan Juri | `ALLOWED` | `ALLOWED` | `DENIED` | `DENIED` | `DENIED` | `DENIED` | `DENIED` |
| Input dan koreksi nilai | `ALLOWED` — koreksi khusus | `ALLOWED` — koreksi khusus | `DENIED` | `CONDITIONAL` — `score-edit`, belum final | `CONDITIONAL` — assignment sendiri, sebelum final | `DENIED` | `DENIED` |
| Leaderboard dan publikasi | `ALLOWED` | `ALLOWED` | `ALLOWED` — event sendiri, publikasi sesuai kebijakan | `CONDITIONAL` — baca dengan `leaderboard`; tidak menerbitkan | `CONDITIONAL` — hasil yang dibutuhkan penugasan | `CONDITIONAL` — hasil yang dipublikasikan | `CONDITIONAL` — hanya publikasi aktif |
| Tiket dan ticketing | `ALLOWED` | `ALLOWED` | `CONDITIONAL` — operasi event tanpa mengubah harga | `CONDITIONAL` — scan dengan `ticket-scanner` | `NOT APPLICABLE` | `CONDITIONAL` — tiket sendiri | `CONDITIONAL` — katalog/pembelian publik |
| Ringkasan keuangan | `ALLOWED` | `ALLOWED` | `ALLOWED` — agregat event sendiri | `DENIED` | `DENIED` | `CONDITIONAL` — transaksi sendiri | `DENIED` |
| Detail transaksi dan bukti pembayaran | `ALLOWED` | `ALLOWED` | `DENIED` | `DENIED` | `DENIED` | `CONDITIONAL` — transaksi miliknya sendiri | `DENIED` |
| Audit log | `ALLOWED` — baca; tidak menghapus jejak | `CONDITIONAL` — baca sesuai fungsi | `CONDITIONAL` — hanya catatan operasional event yang diperlukan | `CONDITIONAL` — hanya riwayat yang diperlukan | `CONDITIONAL` — riwayat submission sendiri | `CONDITIONAL` — aktivitas akunnya sendiri yang dipublikasikan | `DENIED` |
| Penghapusan data kritis | `CONDITIONAL` — prosedur khusus | `DENIED` | `DENIED` | `DENIED` | `DENIED` | `DENIED` | `DENIED` |

### IMPLEMENTASI SAAT INI

Dashboard Admin/Super Admin dibedakan terbatas; Organizer/Panitia masih memiliki permukaan operasional Vite; role-specific Next.js production parity dan routing perlu verifikasi. Status dashboard/navigation: **PARTIAL**. Bukti: [FEATURE_PARITY_MATRIX.md](./FEATURE_PARITY_MATRIX.md#L28), [MASTER_REPOSITORY_AUDIT.md](./MASTER_REPOSITORY_AUDIT.md#L12), [ROLE_PERMISSION_GAP_AUDIT.md](./ROLE_PERMISSION_GAP_AUDIT.md#L440).

## 6. Master Role × CRUD/Action Matrix

### DESAIN FINAL

Definisi kolom: `R` = read, `C` = create, `U` = update, `D` = hard delete. Soft archive, revoke, scan, publish, submit-final, refund, serta koreksi dicatat sebagai **special action** dan tidak disamakan dengan `D`. Setiap status dibatasi oleh kolom ownership/scope dan batas tambahan.

| Role | Modul / resource | Read | Create | Update | Delete | Special action | Ownership scope | Batasan tambahan |
|---|---|---|---|---|---|---|---|---|
| Super Admin | Akun dan role | `ALLOWED` | `ALLOWED` | `ALLOWED` | `CONDITIONAL` | Membuat Admin; disable akun; audit semua perubahan | Seluruh sistem | Tidak boleh melakukan aksi tanpa actor/reason/audit |
| Admin | Akun dan role | `ALLOWED` | `CONDITIONAL` | `ALLOWED` | `DENIED` | Membuat/mengelola role non-Admin yang disetujui | Seluruh sistem | Tidak membuat Admin atau memberi role Super Admin |
| Organizer | Akun dan role | `CONDITIONAL` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Membuat, mengelola, revoke akses Panitia event sendiri | Event milik sendiri | Tidak membuat Juri/Admin; tidak mengelola akun lintas event |
| Panitia | Akun dan role | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Tidak ada perubahan permission sendiri | Assignment event sendiri | Tidak melihat/mengubah akun di luar tugas |
| Juri | Akun dan role | `CONDITIONAL` | `DENIED` | `CONDITIONAL` | `DENIED` | Mengelola profil sendiri | Akun sendiri | Tidak menetapkan role atau assignment |
| Peserta | Akun dan role | `CONDITIONAL` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Registrasi akun/profil melalui alur resmi | Akun sendiri | Batas approval/status mengikuti kebijakan akun |
| Pengunjung | Akun dan role | `DENIED` | `CONDITIONAL` | `DENIED` | `DENIED` | Memulai pendaftaran akun publik jika diaktifkan | Tidak ada data privat | Tidak dapat memilih role istimewa |
| Super Admin | Event | `ALLOWED` | `ALLOWED` | `ALLOWED` | `CONDITIONAL` | Archive/publish/intervensi; permanent delete hanya prosedur kritis | Seluruh sistem | Hard delete default ditolak sampai data/relasi memenuhi prosedur |
| Admin | Event | `ALLOWED` | `ALLOWED` | `ALLOWED` | `DENIED` | Moderasi/status sesuai permission | Seluruh sistem | Tidak ada hard delete |
| Organizer | Event | `ALLOWED` | `ALLOWED` | `ALLOWED` | `CONDITIONAL` | Archive/nonaktifkan sesuai kebijakan event | Event milik sendiri | Tidak dapat mengakses/mengubah event Organizer lain; hard delete ditolak |
| Panitia | Event | `CONDITIONAL` | `DENIED` | `CONDITIONAL` | `DENIED` | Aksi operasional sesuai permission | Event yang di-assign | Tidak mengubah ownership, status sistem, atau konfigurasi inti |
| Juri | Event | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Membuka konteks penilaian yang ditugaskan | Event assignment aktif | Hanya data minimum untuk menilai |
| Peserta | Event | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | `DENIED` | Mendaftar jika event terbuka | Event publik dan registrasi sendiri | Tidak melihat pendaftar lain atau data internal |
| Pengunjung | Event | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | `DENIED` | Membaca/memulai pembelian jika dipublikasikan | Data publik saja | Tidak ada akses endpoint privat melalui URL halaman |
| Super Admin | Assignment Panitia | `ALLOWED` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Oversight/intervensi; revoke dicatat, bukan hard delete | Seluruh sistem | Operasi rutin tetap oleh Organizer pemilik |
| Admin | Assignment Panitia | `ALLOWED` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Oversight/intervensi administratif | Seluruh sistem | Bukan pengelola rutin permission event |
| Organizer | Assignment Panitia | `ALLOWED` | `ALLOWED` | `ALLOWED` | `DENIED` | Revoke akses event segera; audit perubahan | Event milik sendiri | Permission hanya enam nilai resmi; user tidak dapat mengubah dirinya |
| Panitia | Assignment Panitia | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Tidak ada edit/revoke self | Assignment sendiri | Perubahan akses oleh Organizer/Admin/Super Admin sesuai batas |
| Juri | Assignment Panitia | `NOT APPLICABLE` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Peserta | Assignment Panitia | `NOT APPLICABLE` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Pengunjung | Assignment Panitia | `NOT APPLICABLE` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Super Admin | Registrasi dan roster | `ALLOWED` | `ALLOWED` | `ALLOWED` | `CONDITIONAL` | Ubah status/admin action; archive atau delete sesuai retensi | Seluruh sistem | Catat actor, reason, objek, perubahan |
| Admin | Registrasi dan roster | `ALLOWED` | `ALLOWED` | `ALLOWED` | `DENIED` | Verifikasi/status sesuai kewenangan | Seluruh sistem | Bukti pembayaran bukan untuk Organizer/Panitia |
| Organizer | Registrasi dan roster | `ALLOWED` | `CONDITIONAL` | `ALLOWED` | `DENIED` | Operasi peserta event sendiri | Event milik sendiri | Status/proof/field privat dibatasi; tidak menghapus data |
| Panitia | Registrasi dan roster | `CONDITIONAL` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Registrasi hanya dengan `registrations`; konfigurasi peserta hanya `participant-config` | Event yang di-assign | `score-edit` saja tidak cukup untuk mengubah tier/nomor/Grand Final |
| Juri | Registrasi dan roster | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Baca identitas minimum peserta yang ditugaskan | Assignment event/kategori | Tidak melihat dokumen, pembayaran, atau data yang tidak diperlukan |
| Peserta | Registrasi dan roster | `ALLOWED` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Mengubah roster/dokumen sendiri saat workflow mengizinkan | Registrasi milik sendiri | Validasi status, batas waktu, dan event |
| Pengunjung | Registrasi dan roster | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | Hasil yang dipublikasikan bukan roster privat |
| Super Admin | Konfigurasi operasional peserta | `ALLOWED` | `ALLOWED` | `ALLOWED` | `CONDITIONAL` | Atur tier/nomor/Grand Final; audit perubahan | Seluruh sistem | Jangan hapus data tanpa prosedur |
| Admin | Konfigurasi operasional peserta | `ALLOWED` | `ALLOWED` | `ALLOWED` | `DENIED` | Atur tier/nomor/Grand Final | Seluruh sistem | Terpisah dari inti scoring |
| Organizer | Konfigurasi operasional peserta | `ALLOWED` | `ALLOWED` | `ALLOWED` | `DENIED` | Atur tier/nomor/Grand Final | Event milik sendiri | Tidak mengubah criteria, weights, categories, penalties, format |
| Panitia | Konfigurasi operasional peserta | `CONDITIONAL` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Aksi hanya dengan `participant-config` | Event yang di-assign | Tidak ada hak implisit dari `score-edit` atau divisi |
| Juri | Konfigurasi operasional peserta | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Membaca field relevan untuk penilaian | Assignment sendiri | Tidak mengubah tier, nomor, atau Grand Final |
| Peserta | Konfigurasi operasional peserta | `CONDITIONAL` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Memasukkan/memperbarui data tim sendiri sesuai workflow | Registrasi sendiri | Tidak dapat mengubah nomor/tier internal yang ditetapkan |
| Pengunjung | Konfigurasi operasional peserta | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Super Admin | Inti scoring (criteria/weights/categories/penalties/format) | `ALLOWED` | `ALLOWED` | `ALLOWED` | `CONDITIONAL` | Perubahan format dengan audit dan impact check | Seluruh sistem | Tidak mengubah nilai historis secara diam-diam |
| Admin | Inti scoring (criteria/weights/categories/penalties/format) | `ALLOWED` | `ALLOWED` | `ALLOWED` | `CONDITIONAL` | Kelola konfigurasi sebelum dipakai; archive format | Seluruh sistem | D tidak berarti dapat menghapus format yang dipakai |
| Organizer | Inti scoring (criteria/weights/categories/penalties/format) | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Baca informasi yang dibutuhkan untuk event | Event milik sendiri | Tidak dapat mengubah inti scoring |
| Panitia | Inti scoring (criteria/weights/categories/penalties/format) | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | `score-edit` hanya untuk nilai non-final |
| Juri | Inti scoring (criteria/weights/categories/penalties/format) | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Baca kriteria assignment | Event/kategori assignment | Tidak dapat mengubah konfigurasi |
| Peserta | Inti scoring (criteria/weights/categories/penalties/format) | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Pengunjung | Inti scoring (criteria/weights/categories/penalties/format) | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Super Admin | Penugasan Juri | `ALLOWED` | `ALLOWED` | `ALLOWED` | `DENIED` | Tambah/ubah/cabut assignment dengan audit | Seluruh sistem | Juri tidak boleh menunjuk dirinya sendiri |
| Admin | Penugasan Juri | `ALLOWED` | `ALLOWED` | `ALLOWED` | `DENIED` | Tambah/ubah/cabut assignment dengan audit | Seluruh sistem | Organizer dan Panitia tidak boleh menetapkan Juri |
| Organizer | Penugasan Juri | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Minta penugasan kepada Admin | Event milik sendiri | Tidak membuat akun Juri atau assignment |
| Panitia | Penugasan Juri | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Juri | Penugasan Juri | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Baca assignment milik sendiri | Akun Juri sendiri | Tidak mengubah event/kategori assignment |
| Peserta | Penugasan Juri | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Pengunjung | Penugasan Juri | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Super Admin | Nilai non-final | `ALLOWED` | `CONDITIONAL` | `ALLOWED` | `DENIED` | Koreksi hanya melalui mekanisme khusus, termasuk sebelum/selepas final sesuai audit | Seluruh sistem | Tidak mengedit tanpa alasan dan catatan old/new |
| Admin | Nilai non-final | `ALLOWED` | `CONDITIONAL` | `ALLOWED` | `DENIED` | Koreksi final hanya melalui mekanisme khusus | Seluruh sistem | Bukan edit diam-diam |
| Organizer | Nilai non-final | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Baca hasil yang diizinkan saja | Event milik sendiri | Tidak dapat mengubah nilai, lock final, atau melakukan koreksi |
| Panitia | Nilai non-final | `CONDITIONAL` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Submit/edit sebelum final hanya dengan `score-edit` | Event assignment | Tidak menghapus nilai; tidak bisa edit nilai final |
| Juri | Nilai non-final | `CONDITIONAL` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Submit/edit nilai sendiri sebelum final | Event/kategori/peserta yang ditugaskan | Submit final mengunci nilai miliknya |
| Peserta | Nilai non-final | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | Tidak dapat mengubah atau membaca detail penilaian internal |
| Pengunjung | Nilai non-final | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | Hanya hasil publik final |
| Super Admin | Nilai final dan audit koreksi | `ALLOWED` | `NOT APPLICABLE` | `CONDITIONAL` | `DENIED` | Koreksi final khusus dengan old/new/reason/actor/time/reference | Seluruh sistem | Log koreksi tidak boleh dihapus oleh pelaku |
| Admin | Nilai final dan audit koreksi | `ALLOWED` | `NOT APPLICABLE` | `CONDITIONAL` | `DENIED` | Koreksi final melalui flow khusus yang diaudit | Seluruh sistem | Tidak membuka lock atau menulis langsung |
| Organizer | Nilai final dan audit koreksi | `CONDITIONAL` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Baca ringkasan yang diizinkan | Event milik sendiri | Tidak mengubah final atau melihat audit privat tanpa kewenangan |
| Panitia | Nilai final dan audit koreksi | `CONDITIONAL` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Tidak ada koreksi final | Event assignment | Permission `score-edit` tidak melewati final lock |
| Juri | Nilai final dan audit koreksi | `CONDITIONAL` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Baca status final miliknya | Assignment sendiri | Tidak dapat mengubah nilai final sendiri |
| Peserta | Nilai final dan audit koreksi | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Hanya hasil publik yang berlaku | Tidak ada akses audit privat | — |
| Pengunjung | Nilai final dan audit koreksi | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Hanya leaderboard yang dipublikasikan | Publik | — |
| Super Admin | Leaderboard/publikasi | `ALLOWED` | `ALLOWED` | `ALLOWED` | `CONDITIONAL` | Publish/unpublish sesuai workflow; audit | Seluruh sistem | Status publikasi tidak membuka data privat |
| Admin | Leaderboard/publikasi | `ALLOWED` | `ALLOWED` | `ALLOWED` | `DENIED` | Publish/unpublish sesuai workflow | Seluruh sistem | Catat perubahan publikasi |
| Organizer | Leaderboard/publikasi | `ALLOWED` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Mengajukan/melakukan publikasi event sendiri sesuai kebijakan final | Event milik sendiri | Tidak membuka akses ke scoring raw |
| Panitia | Leaderboard/publikasi | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Membaca jika memiliki `leaderboard` | Event assignment | Tidak menerbitkan/mengubah hasil |
| Juri | Leaderboard/publikasi | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Membaca yang relevan untuk assignment | Event assignment | Tidak mengubah urutan atau publikasi |
| Peserta | Leaderboard/publikasi | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Membaca hasil yang dipublikasikan | Publik atau riwayat sendiri | Tidak melihat nilai rahasia Juri |
| Pengunjung | Leaderboard/publikasi | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Membaca hasil setelah dipublikasikan | Data yang dipublikasikan | Tidak membaca draft/unpublished result |
| Super Admin | Harga dan operasi tiket | `ALLOWED` | `ALLOWED` | `ALLOWED` | `CONDITIONAL` | Mengubah harga; audit transaksi berjalan | Seluruh sistem | Jangan mengubah snapshot harga order lama |
| Admin | Harga dan operasi tiket | `ALLOWED` | `ALLOWED` | `ALLOWED` | `DENIED` | Mengelola harga/config sesuai kebijakan | Seluruh sistem | Riwayat harga dan transaksi harus konsisten |
| Organizer | Harga dan operasi tiket | `CONDITIONAL` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Mengelola kuota/nama/status; scan/operasi event | Event milik sendiri | Harga tiket selalu `DENIED` bagi Organizer |
| Panitia | Harga dan operasi tiket | `CONDITIONAL` | `DENIED` | `DENIED` | `DENIED` | Scan hanya dengan `ticket-scanner` | Event assignment | Scanner tidak membuka detail pembeli/finance |
| Juri | Harga dan operasi tiket | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Peserta | Harga dan operasi tiket | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | `DENIED` | Membaca tiket/pesanan sendiri | Akun sendiri | Tidak mengubah harga atau status pembayaran |
| Pengunjung | Harga dan operasi tiket | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | `DENIED` | Melihat harga publik dan memulai checkout | Event publik | Tidak membaca identitas pembeli atau pembayaran orang lain |
| Super Admin | Agregat keuangan | `ALLOWED` | `NOT APPLICABLE` | `NOT APPLICABLE` | `DENIED` | Laporan gross/fees/refunds/net | Seluruh sistem | Detail ledger melalui resource transaksi terpisah |
| Admin | Agregat keuangan | `ALLOWED` | `NOT APPLICABLE` | `NOT APPLICABLE` | `DENIED` | Laporan dan rekonsiliasi | Seluruh sistem | Akses detail dibatasi sesuai tugas |
| Organizer | Agregat keuangan | `ALLOWED` | `NOT APPLICABLE` | `NOT APPLICABLE` | `DENIED` | Membaca gross/fees/refunds/net agregat | Event milik sendiri | Tanpa baris transaksi, nama/email/telepon, atau bukti |
| Panitia | Agregat keuangan | `DENIED` | `NOT APPLICABLE` | `NOT APPLICABLE` | `DENIED` | Tidak ada; scanner hanya hasil validitas tiket minimum | Tidak ada finance scope | — |
| Juri | Agregat keuangan | `DENIED` | `NOT APPLICABLE` | `NOT APPLICABLE` | `DENIED` | Tidak ada | Tidak ada | — |
| Peserta | Agregat keuangan | `CONDITIONAL` | `NOT APPLICABLE` | `NOT APPLICABLE` | `DENIED` | Membaca pembayaran/receipt miliknya | Akun sendiri | Tidak membaca pembeli lain atau laporan event |
| Pengunjung | Agregat keuangan | `DENIED` | `NOT APPLICABLE` | `NOT APPLICABLE` | `DENIED` | Tidak ada | Tidak ada | — |
| Super Admin | Detail transaksi/bukti pembayaran | `ALLOWED` | `NOT APPLICABLE` | `CONDITIONAL` | `CONDITIONAL` | Refund/koreksi melalui flow terkontrol dan audit | Seluruh sistem | Jangan menulis ulang ledger historis |
| Admin | Detail transaksi/bukti pembayaran | `ALLOWED` | `NOT APPLICABLE` | `CONDITIONAL` | `DENIED` | Verifikasi/refund sesuai delegasi dan audit | Seluruh sistem | Tidak menghapus data pembayaran |
| Organizer | Detail transaksi/bukti pembayaran | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Hanya agregat; status verifikasi tanpa identitas/proof | Event milik sendiri untuk agregat | Tidak melihat transaksi individual atau bukti |
| Panitia | Detail transaksi/bukti pembayaran | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | `registrations` tidak memberikan akses proof |
| Juri | Detail transaksi/bukti pembayaran | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Peserta | Detail transaksi/bukti pembayaran | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | `CONDITIONAL` — hanya status pembayaran/nomor receipt miliknya melalui endpoint terpisah | Akun sendiri | Tidak melihat detail transaksi atau bukti pembayaran; tidak mengubah hasil provider |
| Pengunjung | Detail transaksi/bukti pembayaran | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Super Admin | Audit log | `ALLOWED` | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | Append event log; retention legal lewat mekanisme terpisah | Seluruh sistem | Tidak dapat menghapus jejak tindakannya sendiri |
| Admin | Audit log | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | `DENIED` | Membaca sesuai tugas; menambah log otomatis | Scope administrasi | Tidak dapat mengedit/menghapus log |
| Organizer | Audit log | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | `DENIED` | Membaca/membuat log aktivitas event yang relevan | Event milik sendiri | Tidak mengubah log backend atau scoring audit |
| Panitia | Audit log | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | `DENIED` | Mencatat aktivitas operasional otomatis | Event assignment | Tidak melihat audit sensitif lain |
| Juri | Audit log | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | `DENIED` | Mencatat submission/koreksi yang terkait | Assignment sendiri | Tidak menghapus log atau mengubah catatan lama |
| Peserta | Audit log | `CONDITIONAL` | `CONDITIONAL` | `DENIED` | `DENIED` | Aktivitas miliknya dapat dicatat | Akun/registrasi sendiri | Tidak mengakses log internal |
| Pengunjung | Audit log | `DENIED` | `DENIED` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |
| Super Admin | Penghapusan permanen data kritis | `CONDITIONAL` | `NOT APPLICABLE` | `CONDITIONAL` | `CONDITIONAL` | Prosedur persetujuan, MFA/reauth, alasan, impact check, konfirmasi, audit append-only | Seluruh sistem; hanya data yang diklasifikasikan eligible | Audit tindakan tetap dipertahankan; default deny jika kelas/retensi belum ditetapkan |
| Admin | Penghapusan permanen data kritis | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | Tidak memiliki kewenangan penghapusan |
| Organizer | Penghapusan permanen data kritis | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | Revoke staf bukan penghapusan data bisnis |
| Panitia | Penghapusan permanen data kritis | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | Tidak menghapus nilai, registrasi, atau audit |
| Juri | Penghapusan permanen data kritis | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | Tidak menghapus nilai final |
| Peserta | Penghapusan permanen data kritis | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Mengajukan permintaan sesuai kebijakan privasi/retensi | Akun/data sendiri | Permintaan bukan hak delete langsung |
| Pengunjung | Penghapusan permanen data kritis | `DENIED` | `NOT APPLICABLE` | `DENIED` | `DENIED` | Tidak ada | Tidak ada | — |

### IMPLEMENTASI SAAT INI

Contoh konflik langsung: organizer owner dapat mengirim harga pada ticket config; `requireStaff` memberi cakupan role teknis tambahan; DELETE scoring-format/katalog memakai staff middleware; prosedur DELETE akun memakai helper Super Admin berbasis identitas namun tidak tampak meminta alasan/audit trail. Status terkait: **CONFLICT**. Bukti: [backend/server.cjs](../../backend/server.cjs#L371), [backend/server.cjs](../../backend/server.cjs#L4996), [backend/server.cjs](../../backend/server.cjs#L5654), [backend/server.cjs](../../backend/server.cjs#L6286), [backend/server.cjs](../../backend/server.cjs#L6762).

## 7. Permission Panitia dan preset divisi

### DESAIN FINAL

Divisi adalah rekomendasi tugas; permission aktual adalah hak akses. Seorang Panitia boleh memiliki beberapa divisi dan permission berbeda pada setiap event.

| Permission resmi | Hak yang diberikan | Batas |
|---|---|---|
| `registrations` | Membaca/mengelola status dan operasi registrasi yang ditugaskan | Tidak memberi akses bukti pembayaran, identitas pembeli, finance, atau konfigurasi peserta |
| `registration-scanner` | Scan registrasi/daftar ulang untuk event yang ditugaskan | Scan hanya validasi minimum; tidak memberi hak update roster/tier |
| `score-edit` | Mengisi/memperbarui nilai yang belum final sesuai event | Tidak memberi akses `participant-config`, tidak menghapus nilai, dan tidak mengubah nilai final |
| `participant-config` | Mengatur tier/nomor/penempatan Grand Final untuk event yang ditugaskan | Terpisah dari `score-edit`; tidak memberi akses ke scoring criteria/weights/categories/penalties/format |
| `leaderboard` | Membaca leaderboard/ranking internal event sesuai kebutuhan | Tidak menerbitkan atau mengubah skor/publikasi |
| `ticket-scanner` | Memvalidasi/scan tiket pada event | Tidak membuka transaksi individual, identitas pembeli, proof, atau harga |

Preset divisi yang direkomendasikan:

| Divisi | Permission rekomendasi |
|---|---|
| Registrasi | `registrations`, `registration-scanner` |
| Penilaian | `score-edit`, `leaderboard` |
| Ticket Gate | `ticket-scanner` |
| Custom | Tidak ada otomatis; Organizer memilih permission secara eksplisit |

Organizer pemilik mengelola permission untuk event miliknya. Admin/Super Admin melakukan oversight/intervensi administratif, bukan pengelolaan rutin. Panitia tidak boleh membaca atau mengubah permission dirinya. Perubahan harus merekam actor, event, daftar sebelum/sesudah, reason, waktu; pencabutan berlaku di request berikutnya.

### IMPLEMENTASI SAAT INI

Allowlist aktual memiliki lima permission dan tidak memuat `participant-config`; preset divisi aktual terdefinisi di helper. `requireStaffOrOwnedEvent` menggunakan `score-edit` secara generik untuk sebagian besar jalur event staff, sedangkan `leaderboard` dibedakan untuk path ranking. Model hanya satu `division` per record Panitia/event dan unique event/user; beberapa divisi untuk user yang sama pada event sama belum terwakili oleh alur saat ini. Status: **CONFLICT** untuk pemisahan permission dan **PARTIAL** untuk multi-divisi. Bukti: [backend/server.cjs](../../backend/server.cjs#L339), [backend/server.cjs](../../backend/server.cjs#L391), [backend/server.cjs](../../backend/server.cjs#L794), [prisma/schema.prisma](../../prisma/schema.prisma#L267), [ROLE_PERMISSION_GAP_AUDIT.md](./ROLE_PERMISSION_GAP_AUDIT.md#L286).

## 8. Ownership dan event-scoped authorization

### DESAIN FINAL

1. Setiap operasi Organizer wajib mengikat event ke `organizerId` dari session yang tervalidasi. Body/query `organizerId` tidak dipercaya.
2. Setiap akses Panitia harus cocok pada pasangan `(userId, eventId)` dan permission yang diperlukan untuk aksi spesifik. Memiliki akses pada Event A tidak memberi akses pada Event B.
3. Setiap operasi Juri harus mencocokkan assignment aktif `(judgeId, eventId)` dan kategori/criterion yang diizinkan. ID peserta/registrasi dari request harus divalidasi masih berada pada event yang sama.
4. Peserta harus memiliki relasi langsung dengan registrasi/order/payment/berkas yang diminta. Pencocokan email/nama atau ID yang diketahui tidak cukup.
5. Query harus menerapkan scope pada database query/atomic write, bukan hanya memuat objek lalu memercayai parameter event terpisah.
6. Cache, signed URLs, upload/download key, dan QR/token harus terikat pada resource/expiry/audience dan tetap mematuhi ownership.
7. Untuk aksi lintas event Admin/Super Admin, tindakan dicatat dengan event/resource target; pembatasan Admin untuk hapus tetap berlaku.

### IMPLEMENTASI SAAT INI

Helper ownership dan beberapa jalur assignment/filter event ada. Namun pemeriksaan statis tidak membuktikan semua route dan jalur legacy/Next konsisten; pengujian runtime lintas event belum dilakukan. Status keseluruhan **PARTIAL**, dan jaminan semua jalur **UNVERIFIED**. Bukti: [backend/server.cjs](../../backend/server.cjs#L339), [backend/server.cjs](../../backend/server.cjs#L413), [app/api/juri/score/route.ts](../../app/api/juri/score/route.ts#L56), [ROLE_PERMISSION_GAP_AUDIT.md](./ROLE_PERMISSION_GAP_AUDIT.md#L460).

## 9. Hak akses konfigurasi scoring

### DESAIN FINAL

| Resource/aksi | Super Admin | Admin | Organizer | Panitia | Juri | Peserta/Pengunjung |
|---|---|---|---|---|---|---|
| Criteria, weights, categories, penalties, scoring format | Kelola | Kelola | Denied | Denied | Baca sesuai assignment | Denied |
| Tier/nomor/penempatan Grand Final | Kelola | Kelola | Kelola event sendiri | `participant-config` saja | Baca jika dibutuhkan assignment | Peserta hanya input data registrasi sendiri; tidak mengubah nilai internal |
| Input nilai non-final | Boleh melalui workflow admin | Boleh melalui workflow admin | Denied | `score-edit` | Assignment sendiri | Denied |
| Final submit dan lock | Oversight | Oversight | Tidak mengubah | Tidak bypass | Juri submit; lalu terkunci bagi Juri | Tidak ada |
| Koreksi final | Flow khusus dan audit | Flow khusus dan audit | Denied | Denied | Tidak boleh mengoreksi nilai sendiri | Denied |

Perubahan scoring configuration tidak boleh disamakan dengan konfigurasi operasional peserta. Update terhadap format/kriteria yang telah dipakai harus memiliki dampak historis yang terkontrol dan tidak boleh mengubah makna nilai yang sudah final secara diam-diam.

### IMPLEMENTASI SAAT INI

Organizer owner dapat melewati helper generik pada sejumlah endpoint scoring/lock; Panitia dengan `score-edit` dapat mencapai sebagian operasi konfigurasi peserta; allowlist permission belum memiliki `participant-config`. Status: **CONFLICT**. Bukti: [backend/server.cjs](../../backend/server.cjs#L339), [backend/server.cjs](../../backend/server.cjs#L4321), [backend/server.cjs](../../backend/server.cjs#L5073), [ROLE_PERMISSION_GAP_AUDIT.md](./ROLE_PERMISSION_GAP_AUDIT.md#L143).

## 10. Finalisasi dan koreksi nilai Juri

### DESAIN FINAL

1. Nilai discope ke satu assignment Juri, event, peserta/registrasi, kategori, dan criterion aktif.
2. Juri dapat menyimpan draft hanya bila workflow mengizinkan. Aksi `submit final` harus eksplisit, memiliki timestamp/actor, dan mengunci nilai Juri untuk submission tersebut.
3. Request Juri setelah final ditolak backend, termasuk request melalui endpoint lama, BFF, upload path, atau API alternatif. Unlock oleh Organizer/Panitia/Juri dilarang.
4. Admin/Super Admin dapat meminta koreksi melalui endpoint/flow khusus, bukan update umum. Setiap koreksi wajib memuat nilai lama, nilai baru, alasan, actor ID/role, timestamp, objek/event/category, dan correlation/reference ID.
5. Koreksi tidak menghapus submission awal. Simpan versi/jejak immutable dan hitung ulang leaderboard melalui proses konsisten.
6. Role selain Admin/Super Admin tidak dapat menulis skor langsung ke database, menghapus row nilai, mengubah lock, atau memanipulasi hasil dengan mengirim `null`.
7. Finalisasi, koreksi, publish, dan perubahan lock harus memiliki otorisasi backend yang sama di semua endpoint produksi.

### IMPLEMENTASI SAAT INI

Model `CompetitionScore` tidak menyimpan state submit-final individual. Lock yang ditemukan berada di konfigurasi tier; `ScoringAuditLog` menyimpan old/new/actor pada beberapa jalur tetapi tidak memiliki reason terstruktur. Next legacy `/api/scoring/submit` melakukan upsert ke model `Score` dan tidak memeriksa lock pada handler yang diperiksa. Status **CONFLICT** untuk finality/correction dan **PARTIAL** untuk audit perubahan biasa. Bukti: [prisma/schema.prisma](../../prisma/schema.prisma#L372), [prisma/schema.prisma](../../prisma/schema.prisma#L394), [app/api/juri/score/route.ts](../../app/api/juri/score/route.ts#L191), [app/api/scoring/submit/route.ts](../../app/api/scoring/submit/route.ts#L26), [ROLE_PERMISSION_GAP_AUDIT.md](./ROLE_PERMISSION_GAP_AUDIT.md#L304).

## 11. Keuangan dan pembatasan akses transaksi

### DESAIN FINAL

Laporan mengikuti Opsi C:

`Net Income = Gross Income - Fees/Deductions - Refunds`

- **Gross income:** total pembayaran yang berhasil diselesaikan, sebelum biaya/potongan/refund, berdasarkan definisi transaksi yang disepakati.
- **Fees/Deductions:** biaya provider, platform, pajak/potongan lain yang benar-benar dikenakan; setiap komponen, nilai, waktu, sumber, dan pihak penanggung harus teridentifikasi.
- **Refunds:** nilai pengembalian yang benar-benar diproses; refund parsial dicatat terpisah dan tidak menimpa nilai pembayaran asal.
- **Net income:** gross dikurangi fees/deductions dan refunds; dihitung dengan definisi periode, mata uang, transaksi settled, pembatalan, chargeback, dan pembulatan yang konsisten.

| Role | Data yang boleh dibaca |
|---|---|
| Super Admin | Detail transaksi dan laporan sistem; akses dengan audit |
| Admin | Detail transaksi dan laporan sesuai tugas; aksi koreksi/refund hanya melalui alur terkontrol |
| Organizer | Hanya agregat Gross/Fees/Refunds/Net untuk event miliknya |
| Panitia | Tidak ada detail atau agregat keuangan; ticket scanner hanya respons validitas minimum |
| Juri | Tidak ada |
| Peserta | Hanya status pembayaran/nomor receipt miliknya; bukan detail transaksi, identitas pembeli, atau bukti pembayaran |
| Pengunjung | Harga publik dan alur checkout; tidak ada transaksi yang sudah ada atau identitas pembeli |

Harga tiket bukan detail transaksi: Organizer tetap tidak boleh mengubah harga, sekalipun mengelola kuota/nama/status kategori tiket.

### IMPLEMENTASI SAAT INI

Route payment admin memakai middleware staff dan mengembalikan payment individual; event summary yang diperiksa juga staff-only, bukan aggregate Organizer. Model `Payment` tidak memiliki komponen fees/refunds/net eksplisit; model legacy `Transaction` berjalan berdampingan. Status: **CONFLICT** untuk batas akses Organizer/Panitia dan **MISSING** untuk ledger/laporan Opsi C. Bukti: [backend/server.cjs](../../backend/server.cjs#L6395), [backend/server.cjs](../../backend/server.cjs#L6701), [prisma/schema.prisma](../../prisma/schema.prisma#L463), [DATABASE_AUDIT.md](./DATABASE_AUDIT.md#L58).

## 12. Kebijakan penghapusan data dan audit trail

### DESAIN FINAL

Bedakan:

1. **Penghapusan operasional biasa:** default adalah nonaktifkan, revoke, archive, atau soft-delete dengan riwayat; bukan hard-delete. Admin tidak mendapat hak penghapusan data. Hak hard-delete nonkritis yang belum ditetapkan tetap `DENIED`.
2. **Penghapusan permanen data kritis:** hanya Super Admin, hanya objek/kelas yang secara eksplisit dinyatakan eligible, melalui prosedur khusus: autentikasi ulang/MFA sesuai kebijakan, alasan wajib, identitas pelaksana, waktu, konfirmasi eksplisit, impact/dependency check, referensi objek, log append-only, dan verifikasi bahwa log tetap ada. Default deny jika klasifikasi atau retensi belum ditetapkan.
3. **Retensi, arsip, dan penghapusan sesuai kebijakan:** mekanisme terpisah dari fungsi delete biasa. Jika ketentuan hukum/privasi mengharuskan penghapusan audit log, harus ada policy, otorisasi terpisah, cakupan/waktu yang jelas, bukti pelaksanaan dan pencatatan yang tetap dapat dipertanggungjawabkan. Super Admin tidak boleh menghapus jejak audit atas tindakannya sendiri.

Klasifikasi awal untuk perancangan kebijakan retensi:

| Data | Perlakuan default | Penghapusan permanen yang dapat dipertimbangkan |
|---|---|---|
| Event dan konfigurasi | Archive/nonaktifkan; pertahankan referensi historis | Hanya Super Admin melalui prosedur jika tidak ada registrasi, nilai, transaksi, tiket, atau kewajiban retensi yang bergantung padanya |
| Akun pengguna | Nonaktifkan; minimalkan/pseudonimkan field sesuai kebutuhan | Super Admin secara khusus setelah pemeriksaan blocker, relasi, pemindahan ownership, dan retensi; tidak boleh memicu cascade tak terkendali |
| Registrasi, roster, dokumen | Simpan selama event/claim/retensi; hapus atau anonymize file sesuai jadwal | Hanya setelah kelayakan dan relasi telah diperiksa; pertahankan ledger/audit yang diwajibkan |
| Assignment Panitia/Juri | Revoke dan simpan riwayat perubahan | Hapus fisik hanya jika disetujui aturan retensi; bukan tindakan rutin |
| Nilai, submission final, koreksi | Immutable; koreksi sebagai versi baru | Jangan hard-delete sebagai mekanisme koreksi; pengecualian hukum harus melalui mekanisme retensi khusus |
| Pembayaran, refund, transaksi, receipt | Ledger append-only; refund sebagai entry terpisah | Jangan menghapus ledger; file bukti boleh dipurge sesuai jadwal yang disetujui dengan metadata/audit yang cukup |
| Tiket dan scan/check-in | Pertahankan referensi transaksi dan event; archive status | Purge hanya jika tidak memutus bukti pembayaran, klaim, atau audit |
| Audit keamanan, koreksi, dan penghapusan | Append-only; terpisah dari data bisnis yang dapat dihapus | Tidak dapat dihapus oleh Super Admin melalui operasi biasa. Penghapusan retensi hukum harus memakai mekanisme independen yang dicatat |
| Upload umum/avatar | Retensi terbatas sesuai tujuan dan kebijakan | Hapus file sesuai jadwal dan verifikasi bahwa referensi privat ikut ditangani tanpa menghapus audit bisnis |

Klasifikasi di atas adalah rekomendasi konservatif untuk kebijakan implementasi, bukan konfirmasi periode retensi hukum. Tidak semua data kritis otomatis boleh dihapus. Foreign-key `Cascade`, `SetNull`, atau `Restrict` adalah dampak teknis, bukan otorisasi bisnis.

### IMPLEMENTASI SAAT INI

Beberapa relasi event/registrasi/scoring menggunakan cascade; Payment menggunakan `SetNull` pada sejumlah relasi. `ScoringAuditLog` tidak memiliki FK kuat ke actor/resource dan tidak mempunyai kolom reason. Endpoint DELETE akun memakai guard identitas Super Admin dan blocker terbatas, sedangkan endpoint DELETE format scoring/katalog memakai `requireStaff`. Tidak ditemukan prosedur umum penghapusan kritis dengan alasan, konfirmasi, dan audit trail. Status: **CONFLICT** dan **PARTIAL**. Bukti: [prisma/schema.prisma](../../prisma/schema.prisma#L141), [prisma/schema.prisma](../../prisma/schema.prisma#L394), [backend/server.cjs](../../backend/server.cjs#L4996), [backend/server.cjs](../../backend/server.cjs#L5654), [backend/server.cjs](../../backend/server.cjs#L6762), [DATABASE_AUDIT.md](./DATABASE_AUDIT.md#L63).

## 13. Pembuatan, penugasan, dan pengelolaan akun

### DESAIN FINAL

| Operasi | Otoritas |
|---|---|
| Membuat akun Admin | Hanya Super Admin |
| Membuat/mengelola akun Super Admin | Perubahan eksplisit oleh Super Admin sesuai prosedur platform; tidak melalui self-service |
| Membuat/mengelola Juri dan menetapkan event/kategori | Admin dan Super Admin saja |
| Membuat/mengelola Panitia dan permission event | Organizer pemilik event untuk operasi rutin; Admin/Super Admin hanya oversight/intervensi |
| Membuat akun Organizer/Peserta/Pengunjung | Hanya lewat workflow yang disetujui, validasi status/approval, tanpa eskalasi role dari payload publik |
| Mengubah role/status | Endpoint khusus, allowlist transisi, audit before/after, dan cek actor yang berwenang |
| Menonaktifkan/memulihkan akun | Otoritas role dan cakupan eksplisit; mencabut session/token dan berlaku pada request berikutnya |
| Menghapus akun | Admin tidak boleh. Super Admin hanya melalui klasifikasi dan prosedur penghapusan yang dibahas di bagian 12 |

Membuat Panitia per event tidak boleh menciptakan hak global; bila akun Panitia sudah ada, assignment event baru harus bisa ditambahkan tanpa menggandakan identitas dan tanpa memberi akses lintas event.

### IMPLEMENTASI SAAT INI

Route pembuatan akun admin yang diperiksa memakai staff middleware dan policy role yang tidak menyediakan pembuatan Admin; guard khusus Super Admin terlihat pada delete akun, bukan seluruh lifecycle Admin. Juri dikelola lewat route staff. Alur Organizer membuat user baru untuk Panitia dan menolak email yang sudah ada. Status: **MISSING** untuk lifecycle Admin dan **PARTIAL** untuk assignment/akun lintas event. Bukti: [backend/server.cjs](../../backend/server.cjs#L794), [backend/server.cjs](../../backend/server.cjs#L5522), [backend/server.cjs](../../backend/server.cjs#L4842), [backend/server.cjs](../../backend/server.cjs#L4910), [ROLE_PERMISSION_GAP_AUDIT.md](./ROLE_PERMISSION_GAP_AUDIT.md#L240).

## 14. Pemetaan role lama dan alias teknis

### DESAIN FINAL

Role resmi tetap tujuh. Pemetaan target awal berikut tidak memberikan hak tambahan; semua nilai lain harus default-deny sampai diputuskan dan dimigrasikan:

| Nilai/alias lama | Role resmi tujuan | Aturan pemetaan |
|---|---|---|
| `ADMIN` | Admin | Tidak otomatis menjadi Super Admin; account Super Admin harus diidentifikasi sebagai role resmi/entitlement eksplisit |
| username/email Super Admin | Super Admin hanya bila entitlement resmi terverifikasi | Hanya sebagai data migrasi awal, bukan pemeriksaan username hardcoded atau email bebas pada setiap endpoint |
| `ORGANIZER`, `PENYELENGGARA` | Organizer | Hak event tetap ownership-scoped |
| `EVENT_STAFF` | Panitia | Permission event harus diimpor eksplisit; tidak mendapat permission default karena role |
| `TEAM`, `TIM_REKAP` | Belum diputuskan: Admin operasional atau role legacy non-authoritative | Default deny untuk aksi sensitif; tidak boleh diasumsikan setara Admin/Super Admin |
| `DEWAN_JURI` | Juri | Assignment/category tetap wajib |
| `PARTICIPANT`, `PESERTA` | Peserta | Scope data sendiri |
| Tanpa akun / role publik lama | Pengunjung | Hanya akses publik, tidak disimpan sebagai role terotorisasi kecuali kebutuhan produk ditetapkan |

Migrasi harus memetakan setiap akun, izin Panitia, assignment, dan referensi audit. Tidak boleh mengubah alias secara massal sebelum dampak record dan call site diperiksa. Catat akun tidak terpetakan untuk review; jangan menaikkan hak akses sebagai fallback.

### IMPLEMENTASI SAAT INI

Enum Prisma berisi sembilan nilai; helper mengenali dua alias Organizer dan tiga role staff; NextAuth mengatur approval untuk daftar role yang berbeda. Super Admin masih helper username/email. Status: **CONFLICT**. Bukti: [prisma/schema.prisma](../../prisma/schema.prisma#L11), [backend/roles.cjs](../../backend/roles.cjs#L1), [backend/super-admin.cjs](../../backend/super-admin.cjs#L1), [auth.ts](../../auth.ts#L15), [tests/roles.test.js](../../tests/roles.test.js#L1).

## 15. Kesenjangan implementasi berdasarkan audit aktual

Ringkasan ini berdasarkan pembacaan source aktual dan audit statis; status tidak mengklaim runtime/production pass. Keterangan dan bukti audit lebih lengkap: [ROLE_PERMISSION_GAP_AUDIT.md](./ROLE_PERMISSION_GAP_AUDIT.md#L1), [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md#L1), [MASTER_REPOSITORY_AUDIT.md](./MASTER_REPOSITORY_AUDIT.md#L1), [FEATURE_PARITY_MATRIX.md](./FEATURE_PARITY_MATRIX.md#L1), [DATABASE_AUDIT.md](./DATABASE_AUDIT.md#L1), serta source yang disebut pada setiap butir.

| Area | Desain final | Implementasi saat ini | Status |
|---|---|---|---|
| Tujuh role dan identity | Tujuh role eksplisit; Super Admin terpisah dari Admin | Enum 9 alias; Super Admin berdasarkan username/email | `CONFLICT` |
| Lifecycle akun Admin | Hanya Super Admin membuat Admin | Endpoint pembuatan staff yang diperiksa tidak menyediakan Admin lifecycle khusus | `MISSING` |
| Dashboard/navigasi | Dashboard, sidebar, navigasi Admin dan Super Admin berbeda | Super Admin terutama dibedakan melalui hak tertentu; Admin/role lain masih bergantung pada UI lama | `PARTIAL` |
| Hak delete Admin/Super Admin | Admin tidak delete; Super Admin prosedur kritis + audit | Staff dapat menghapus scoring format/katalog; delete akun punya guard khusus tanpa prosedur umum yang diwajibkan | `CONFLICT` |
| Ownership Organizer | Semua read/write event harus milik sendiri | Helper ownership ada; sejumlah aksi owner terlalu luas; coverage semua endpoint/runtime belum dibuktikan | `PARTIAL` |
| Harga tiket | Organizer tidak mengubah harga | Ticket config menerima `price` dan helper mengizinkan Organizer owner | `CONFLICT` |
| Detail transaksi/proof | Hanya Admin/Super Admin; Organizer agregat | Endpoint proof mengizinkan sebagian akses Organizer/Panitia; payments terbuka pada `requireStaff` yang mencakup alias teknis | `CONFLICT` |
| Permission Panitia | Enam permission, divisi hanya rekomendasi, multi-divisi/event | Allowlist lima nilai; `participant-config` hilang; generik `score-edit` juga memberi akses konfigurasi peserta | `CONFLICT` |
| Panitia multi-divisi | Satu Panitia dapat memiliki beberapa divisi/permission per event | Model akses unik event/user dengan satu division; UI tidak menghubungkan akun yang ada | `PARTIAL` |
| Juri assignment | Admin/Super Admin saja; scope event/kategori | Endpoint `/api/admin/*` memakai `requireStaff` (termasuk `TEAM`, `TIM_REKAP`) | `PARTIAL` |
| Finalisasi nilai | Final per Juri/participant; Juri tidak dapat mengubah setelah final | Lock tier, bukan submission-final per Juri; Organizer dapat mengubah lock pada jalur yang ditinjau | `CONFLICT` |
| Koreksi final | Admin/Super Admin flow khusus dengan reason/old/new/actor/time | Tidak ditemukan flow correction khusus; audit schema tidak memiliki reason | `MISSING` |
| Peserta dan Pengunjung | Peserta hanya milik sendiri; Pengunjung hanya publik | Sebagian Next participant API menycope user; audit endpoint/route publik end-to-end belum terbukti | `PARTIAL` |
| Opsi C | Gross, fees, refunds, net; Organizer aggregate only | Tidak ada ledger fee/refund amount/net eksplisit; summary staff-only | `MISSING` |
| Express authority / Next BFF | Business logic/auth satu sumber di Express | Sejumlah Next handlers langsung melakukan policy, Prisma read/write, scoring/registration legacy | `CONFLICT` |
| Retensi dan audit deletion | Archive/retention terpisah; log tindakan delete dipertahankan | Cascade dan FK memengaruhi data; audit log tidak terikat FK/reason; retention/restore belum dibuktikan | `PARTIAL` |
| Test acceptance role | Tes API positif/negatif, IDOR, revocation, final/delete | Unit test helper ditemukan; integration suite acceptance tidak ditemukan dalam inventory yang diperiksa | `MISSING` |
| Production routing/runtime | Next satu-satunya frontend tujuan; endpoint dijangkau di production | Routing/source menunjukkan transisi Vite/Next; traffic/deployment aktual tidak diperiksa | `UNVERIFIED` |
| Isolasi lintas event | Semua role terikat event/ownership/assignment | Beberapa helper/filter ada; test/runtime untuk seluruh jalur belum dilakukan | `UNVERIFIED` |

Rujukan utama: [backend/server.cjs](../../backend/server.cjs#L339), [backend/server.cjs](../../backend/server.cjs#L371), [backend/server.cjs](../../backend/server.cjs#L391), [backend/server.cjs](../../backend/server.cjs#L5654), [backend/server.cjs](../../backend/server.cjs#L6286), [backend/server.cjs](../../backend/server.cjs#L6395), [backend/server.cjs](../../backend/server.cjs#L6701), [prisma/schema.prisma](../../prisma/schema.prisma#L372), [prisma/schema.prisma](../../prisma/schema.prisma#L394), [app/api/scoring/submit/route.ts](../../app/api/scoring/submit/route.ts#L26).

## 16. Risiko keamanan dan skenario penyalahgunaan

| Risiko/skenario | Dampak | Kontrol desain wajib |
|---|---|---|
| Organizer mengganti `eventId` pada URL/body untuk membaca/mengubah event lain | IDOR, perubahan peserta/harga/skor lintas tenant | Owner filter pada query dan write; uji owner A vs event B pada setiap endpoint |
| Panitia hanya punya `score-edit`, lalu mencoba mengubah nomor/tier/Grand Final | Privilege escalation antar permission | Permission endpoint-specific; `participant-config` terpisah; uji deny |
| Permission Panitia dicabut tetapi token/cache lama masih aktif | Akses berlanjut setelah revoke | Re-read permission per request atau cache invalidation langsung; test request berikutnya |
| Juri mengubah `judgeId`, `criterionId`, kategori, atau `participantId` | Skor tidak sah lintas assignment | Actor dari session; relasi assignment-event-category diperiksa bersama resource |
| Juri mengirim ulang nilai setelah final atau memakai endpoint legacy | Perubahan hasil final tanpa kewenangan | Satu otoritas backend, immutable submit state, endpoint lama ditutup/diarahkan; tes semua ingress |
| Admin memakai alias staff untuk DELETE | Penghapusan di luar wewenang | Gate role resmi per aksi; Admin deny semua delete; test alias role |
| Super Admin menghapus event lalu cascade skor/transaksi/audit | Kehilangan bukti historis dan rekam tindakan | Impact analysis, retention check, audit terpisah append-only, konfirmasi, recovery plan |
| Organizer/Panitia membaca payment proof melalui route file/preview | Paparan data pembeli/bukti bank | Hanya Admin/Super Admin untuk transaksi individual; private storage authorization |
| Public endpoint mengembalikan field privat karena include Prisma terlalu luas | Kebocoran PII, roster, pembayaran, atau hasil draft | Explicit field allowlist, published-state check, response-shape tests |
| Data/cache lama tetap tersedia setelah update ownership/permission | Cross-tenant data leak | Cache key memuat tenant/role, invalidate on revoke, no-store untuk data sensitif |
| Manipulasi harga saat checkout/ubah kategori setelah order dibuat | Kerugian uang dan mismatch ledger | Harga dihitung server-side; order simpan snapshot; akses Organizer ke harga ditolak |
| Double refund, pembayaran ulang, atau fee dihitung dua kali | Laporan Net tidak konsisten | Ledger append-only, idempotency key/provider reference, rekonsiliasi dan invariant |
| Dashboard menyembunyikan tombol tetapi API menerima request langsung | Authorization bypass | Backend denial sebagai sumber keputusan; direct API tests |

### IMPLEMENTASI SAAT INI

Contoh bukti konflik untuk harga, Panitia, scoring lock, transaksi, alias staff, dan legacy Next dicantumkan pada bagian 15. Risiko terhadap production traffic, cache dan data live tetap **UNVERIFIED** karena tidak ada pemeriksaan runtime.

## 17. Acceptance criteria untuk setiap role

Semua kriteria harus dipenuhi melalui request backend langsung, bukan hanya pemeriksaan UI.

| ID | Kriteria penerimaan |
|---|---|
| AC-SA-01 | Super Admin dapat membuat akun Admin; akun Admin biasa menerima `403`/penolakan setara pada endpoint yang sama. |
| AC-SA-02 | Super Admin memiliki dashboard, sidebar, menu, dan aksi platform yang berbeda dari Admin; perbedaan frontend tidak menggantikan enforcement API. |
| AC-SA-03 | Super Admin dapat memulai penghapusan kritis hanya untuk kelas yang disetujui dan setelah reason, actor, waktu, konfirmasi, impact check, dan audit tercatat. |
| AC-SA-04 | Setelah penghapusan kritis, audit tindakan tetap ada dan tidak dapat dihapus oleh Super Admin yang melakukan tindakan tersebut. |
| AC-AD-01 | Admin tidak dapat membuat Admin/Super Admin dan tidak dapat menjalankan DELETE/soft-delete/hard-delete data. |
| AC-AD-02 | Admin memiliki dashboard/navigasi yang berbeda dari Super Admin; role teknis `TEAM`/`TIM_REKAP` tidak otomatis mendapat hak Admin. |
| AC-AD-03 | Admin dan Super Admin dapat mengoreksi nilai final hanya melalui flow khusus yang menyimpan old/new/reason/actor/time/reference; jalur update biasa ditolak. |
| AC-AD-04 | Hanya Admin/Super Admin dapat membuat/mengelola Juri dan menetapkan event/kategori; Organizer/Panitia/Juri ditolak. |
| AC-OR-01 | Organizer A tidak dapat membaca atau mengubah event, registration, ticket, finance, staff, atau scoring milik Organizer B. |
| AC-OR-02 | Organizer tidak dapat mengubah harga tiket, criteria, weights, categories, penalties, scoring format, nilai Juri, lock final, atau koreksi. |
| AC-OR-03 | Organizer dapat mengelola Panitia hanya pada event sendiri dan dapat melihat agregat Gross/Fees/Refunds/Net event tersebut, tanpa detail transaksi/proof/identitas pembeli. |
| AC-PA-01 | Panitia dengan `score-edit` tanpa `participant-config` tidak dapat mengubah tier, nomor peserta, atau penempatan Grand Final. |
| AC-PA-02 | Panitia dengan beberapa divisi hanya mendapatkan permission yang benar-benar diberikan; divisi Custom tidak memberi permission otomatis. |
| AC-PA-03 | Panitia tidak dapat mengubah permission dirinya sendiri; pencabutan permission langsung menolak request berikutnya tanpa logout/login. |
| AC-PA-04 | `registrations`, `registration-scanner`, `score-edit`, `participant-config`, `leaderboard`, dan `ticket-scanner` diuji secara independen; satu permission tidak membuka modul lain. |
| AC-JU-01 | Juri hanya membaca/mengubah event, kategori, peserta, dan criterion yang ditugaskan; ID dari event/kategori lain ditolak. |
| AC-JU-02 | Setelah submit final, Juri tidak dapat mengubah atau menghapus nilainya lewat endpoint baru, legacy, atau BFF. |
| AC-JU-03 | Juri tidak dapat membuat akun Juri, menetapkan assignment, mengubah inti scoring, atau mengoreksi nilai finalnya. |
| AC-PE-01 | Peserta A tidak dapat membaca/mengubah registration, roster, receipt, file, pembayaran, atau profil Peserta B meski memiliki ID valid. |
| AC-PE-02 | Peserta tidak dapat membaca/mengubah nilai Juri atau konfigurasi scoring internal. |
| AC-PU-01 | Pengunjung hanya mendapat data publik yang berstatus publish; request langsung ke resource privat ditolak, walaupun halaman frontend dapat dibuka. |
| AC-PU-02 | Endpoint publik tidak mengembalikan roster, email/telepon, payment detail/proof, nilai draft, atau audit privat. |
| AC-DEL-01 | Semua role selain Super Admin ditolak untuk penghapusan data yang dilindungi; revoke/archive tidak menghapus jejak historis. |
| AC-DEL-02 | Audit log delete tetap tersimpan dan tidak ikut terhapus melalui cascade atau deletion workflow. |
| AC-ARCH-01 | Tidak ada kesimpulan bahwa build/test/runtime/production lulus sebelum bukti tes dan deployment terkait tersedia. |

## 18. Daftar pengujian positif dan negatif

Pengujian berikut adalah **rencana**; belum dijalankan dalam audit ini.

### Positif

1. Super Admin membuat Admin melalui endpoint khusus; audit mencatat actor dan objek.
2. Organizer mengubah roster, tier, nomor, atau Grand Final pada event sendiri sesuai izin.
3. Panitia dengan `registrations` membaca status registrasi event assigned; Panitia dengan `registration-scanner` memindai registrasi yang valid.
4. Panitia `score-edit` menulis nilai non-final untuk event assigned; Panitia `participant-config` mengubah konfigurasi peserta sesuai scope.
5. Panitia `leaderboard` membaca ranking event assigned; Panitia `ticket-scanner` memvalidasi tiket event assigned.
6. Juri yang ditugaskan membaca criterion kategori assigned, mengirim nilai dalam rentang, lalu submit final.
7. Admin/Super Admin melakukan koreksi final melalui flow khusus; old/new/reason/actor/time/reference dapat dibaca di audit.
8. Organizer membaca agregat finance milik sendiri; hasil dapat direkonsiliasi dengan gross − fees − refunds.
9. Peserta membaca dan memperbarui registrasi/berkas miliknya dalam batas waktu dan status yang berlaku.
10. Pengunjung membaca event/leaderboard yang telah dipublikasikan tanpa data privat.
11. Super Admin menjalankan prosedur penghapusan hanya terhadap class yang diizinkan; audit event bertahan sesudah operasi.

### Negatif dan lintas event

1. Admin membuat Admin; Super Admin mencoba menghapus audit action-nya sendiri — keduanya ditolak.
2. Admin mencoba setiap endpoint DELETE termasuk katalog, format scoring, akun, event, registrasi, nilai, dan transaksi — ditolak.
3. Organizer A mengirim ID Event B, registration B, payment B, staff access B, atau upload key B pada GET/POST/PATCH/DELETE — semua ditolak tanpa side effect.
4. Organizer mencoba mengubah ticket price, scoring criteria/weights/categories/penalties/format, nilai, tier lock, final score, proof, dan detail transaksi — ditolak.
5. Panitia `score-edit` tanpa `participant-config` mengubah tier/nomor/Grand Final; Panitia event A memakai ID event B; keduanya ditolak.
6. Panitia mencabut/menambah permission dirinya atau memakai permission dari divisi tanpa permission eksplisit — ditolak.
7. Cabut permission Panitia saat sesi masih aktif; request berikutnya segera ditolak.
8. Juri memakai ID peserta dari event lain, criterion kategori lain, judgeId akun lain, atau kategori yang tidak ditugaskan — ditolak tanpa menulis skor.
9. Juri mengirim update/delete setelah final melalui setiap endpoint scoring, termasuk `/api/scoring/submit`, upload/voice-note, dan route alternatif — ditolak.
10. Juri, Organizer, Panitia, Peserta, Pengunjung mencoba assignment Juri — ditolak.
11. Peserta A mencoba ID registration, roster member, file, receipt, QR, payment/order, voice note, atau profil Peserta B — ditolak.
12. Pengunjung memanggil API privat langsung, mengubah ID query, memakai file key, atau menebak ID resource draft — ditolak dan response tidak membocorkan keberadaan/metadata privat.
13. Alias `TEAM`, `TIM_REKAP`, `PENYELENGGARA`, `PESERTA`, dan alias/role tak dikenal diuji per endpoint; tidak ada hak implisit di luar mapping yang disetujui.
14. Penghapusan event/akun memicu simulasi FK cascade; operasi ditolak bila dapat menghapus skor, ledger, receipt, atau audit yang harus dipertahankan.
15. Kirim duplicate/replay checkout, refund, correction, dan scan untuk memastikan idempotency dan konsistensi transaksi.

Uji integrasi harus mencakup response code, database side effect, audit row, cache/permission refresh, response shape, semua jalur ingress yang benar-benar digunakan, serta fixture terisolasi non-production.

### IMPLEMENTASI SAAT INI

Inventory yang diperiksa memiliki unit test helper role, Super Admin, account policy, dan konfigurasi scoring Juri; test tersebut tidak membuktikan seluruh skenario API/IDOR/final/delete. Status cakupan acceptance: **MISSING**. Bukti: [tests/roles.test.js](../../tests/roles.test.js#L1), [tests/super-admin.test.js](../../tests/super-admin.test.js#L1), [tests/account-policy.test.cjs](../../tests/account-policy.test.cjs#L1), [tests/juri-scoring-config.test.mjs](../../tests/juri-scoring-config.test.mjs#L1).

## 19. Ketergantungan implementasi dan urutan pengerjaan

Urutan ini adalah dependency sequence yang direkomendasikan, bukan implementasi yang dilakukan:

1. **Tetapkan kontrak role resmi dan mapping alias** — selesaikan keputusan `TEAM`/`TIM_REKAP`, bentuk entitlement Super Admin, migrasi akun dan default-deny.
2. **Tetapkan policy model/permission terpusat di Express** — role, action, ownership, assignment, event state; daftarkan Next BFF sebagai transport tipis.
3. **Tetapkan resource scoping dan tutup IDOR** — semua endpoint, file, QR, cache, legacy, dan write atomic; tambah tes lintas event.
4. **Tetapkan lifecycle akun dan dashboard** — Super Admin/Admin terpisah; hanya Super Admin membuat Admin; Admin/Super Admin mengelola Juri; Organizer mengelola Panitia per event.
5. **Pisahkan permission Panitia** — enam permission resmi, multi-divisi, assignment event, audit perubahan, request-next refresh; migrasikan preset tanpa memperluas hak.
6. **Pisahkan konfigurasi peserta dari inti scoring** — Organizer dan `participant-config` dapat mengubah operasi peserta; Organizer/Panitia tidak mengubah inti scoring kecuali Admin/Super Admin.
7. **Selesaikan finalisasi/koreksi scoring** — submission final per Juri, lock immutable, correction versioning, audit reason, konsolidasi route legacy/new, status leaderboard konsisten.
8. **Tentukan finance ledger dan hak baca** — definisi Gross/Fees/Refunds/Net, pihak penanggung biaya, refund parsial, snapshot harga/order, akses aggregate vs transaction detail.
9. **Tentukan klasifikasi/retensi/delete** — dependency graph, archive, soft-delete, file retention, eligible hard-delete, audit retention, backup/recovery dan dry-run prosedur.
10. **Migrasikan frontend dan routing ke target Next.js** — dashboard role-specific, menu capability-based untuk UX; semua otorisasi tetap di Express; validasi URL BFF.
11. **Bangun test matrix dan release gate** — unit/policy, integration API, IDOR, permission revocation, endpoint legacy, concurrency/idempotency, audit persistence.
12. **Verifikasi staging/production secara terpisah** — migration status, Nginx routing, provider, data restore, observability; jangan menyimpulkan dari source/build saja.

Schema/migration, endpoint, konfigurasi, dan frontend apa pun yang diperlukan pada tahap implementasi memerlukan tugas dan persetujuan terpisah; dokumen ini tidak mengubahnya.

## 20. Keputusan yang masih memerlukan pembahasan

Keputusan berikut belum dapat diselesaikan dari aturan final yang diberikan dan perlu ditetapkan sebelum implementasi:

1. Apakah `TEAM` dan `TIM_REKAP` akan dipetakan ke Admin dengan subset izin, dipensiunkan, atau tetap menjadi identitas teknis non-role; endpoint mana yang harus mereka akses selama migrasi.
2. Bentuk teknis entitlement Super Admin dan proses penunjukan, rotasi, recovery, MFA/reauth, serta pencegahan self-escalation.
3. Apakah akun Organizer/Peserta/Pengunjung dibuat lewat self-registration, invitation, atau approval; field dan status mana yang dapat dikelola role tersebut.
4. Apakah Organizer boleh mempublikasikan leaderboard sendiri atau hanya mengajukan publikasi untuk persetujuan Admin.
5. Field identitas minimum yang boleh dilihat Juri/Panitia untuk scoring/registrasi, dan field event/hasil yang boleh dipublikasikan kepada Pengunjung.
6. Apakah Admin dapat memulai refund/transaksi tertentu dan batas approval/dual-control; bagaimana biaya provider/platform/pajak dibebankan pada Opsi C.
7. Definisi periode, settlement, currency, rounding, chargeback, refund parsial, dan treatment transaksi gagal untuk laporan Gross/Fees/Refunds/Net.
8. Kelas data mana yang benar-benar eligible untuk permanent deletion Super Admin, khususnya Event, akun, registrasi, file, tiket, dan nilai; dependency blockers serta approval tambahan yang dibutuhkan.
9. Jadwal retensi untuk payment, proof, roster, score, voice note, audit log, backup, dan file; otoritas serta bukti jika retensi hukum mengharuskan pemusnahan audit tertentu.
10. Mekanisme final-submit/reopen: apakah satu Juri dapat menyimpan draft, siapa yang dapat meminta koreksi, apakah perlu dua pihak menyetujui, dan bagaimana hasil yang sudah dipublikasikan diperbarui.
11. Model multi-divisi Panitia dan reuse satu akun pada beberapa event, termasuk aturan account invitation, password/reset, serta revocation global vs event-scoped.
12. Sumber publikasi status pembayaran yang boleh diketahui Organizer tanpa mengungkap transaksi individual, identitas pembeli, atau bukti.
13. Jadwal pemadaman model/table/endpoint legacy `Participant`/`Score` dan `Transaction` setelah inventaris data serta call-site/production migration tervalidasi.

## Referensi source yang diperiksa

Nomor baris di bawah merujuk source/dokumen repository yang dibaca untuk dokumen ini. Ketiadaan fitur di source berarti tidak ditemukan pada pemeriksaan statis yang dideskripsikan, bukan bukti bahwa fitur tidak ada pada production.

| Referensi | File dan baris/area |
|---|---|
| R1 | [backend/roles.cjs](../../backend/roles.cjs#L1) — daftar alias staff dan Organizer |
| R2 | [backend/super-admin.cjs](../../backend/super-admin.cjs#L1) — deteksi Super Admin username/email |
| R3 | [backend/account-policy.cjs](../../backend/account-policy.cjs#L1) — role yang dapat dihapus dan blocker |
| R4 | [backend/server.cjs](../../backend/server.cjs#L315) — auth/staff/ownership helpers |
| R5 | [backend/server.cjs](../../backend/server.cjs#L391) — allowlist permission dan preset divisi |
| R6 | [backend/server.cjs](../../backend/server.cjs#L794) — pengelolaan akses Panitia oleh Organizer/Admin |
| R7 | [backend/server.cjs](../../backend/server.cjs#L4842) dan [backend/server.cjs](../../backend/server.cjs#L4910) — assignment Juri memakai staff guard |
| R8 | [backend/server.cjs](../../backend/server.cjs#L4996) dan [backend/server.cjs](../../backend/server.cjs#L6762) — DELETE scoring format/katalog |
| R9 | [backend/server.cjs](../../backend/server.cjs#L5522) dan [backend/server.cjs](../../backend/server.cjs#L5654) — user management dan guard delete akun |
| R10 | [backend/server.cjs](../../backend/server.cjs#L6286) — ticket config; [backend/server.cjs](../../backend/server.cjs#L6395) — event summary; [backend/server.cjs](../../backend/server.cjs#L6701) — daftar payment |
| R11 | [backend/server.cjs](../../backend/server.cjs#L4321) dan [backend/server.cjs](../../backend/server.cjs#L1547) — tier lock dan pemeriksaan score lock |
| R12 | [prisma/schema.prisma](../../prisma/schema.prisma#L11) — enum role; [prisma/schema.prisma](../../prisma/schema.prisma#L141) — Event; [prisma/schema.prisma](../../prisma/schema.prisma#L267) — EventStaffAccess |
| R13 | [prisma/schema.prisma](../../prisma/schema.prisma#L348) — JudgeAssignment; [prisma/schema.prisma](../../prisma/schema.prisma#L372) — CompetitionScore; [prisma/schema.prisma](../../prisma/schema.prisma#L394) — ScoringAuditLog |
| R14 | [prisma/schema.prisma](../../prisma/schema.prisma#L463) — Payment; [prisma/schema.prisma](../../prisma/schema.prisma#L600) — legacy Score; [prisma/schema.prisma](../../prisma/schema.prisma#L658) — legacy Transaction |
| R15 | [auth.ts](../../auth.ts#L15) — approval role; [auth.ts](../../auth.ts#L166) — pembacaan user/status/authVersion untuk JWT |
| R16 | [app/api/juri/score/route.ts](../../app/api/juri/score/route.ts#L1) dan [app/api/juri/score/route.ts](../../app/api/juri/score/route.ts#L191) — Next auth, assignment/scoring, direct Prisma write |
| R17 | [app/api/scoring/submit/route.ts](../../app/api/scoring/submit/route.ts#L26) — legacy scoring route |
| R18 | [app/api/participant/registrations/route.ts](../../app/api/participant/registrations/route.ts#L1) dan [lib/participant-api.ts](../../lib/participant-api.ts#L1) — participant scope dan direct Prisma |
| R19 | [tests/roles.test.js](../../tests/roles.test.js#L1), [tests/super-admin.test.js](../../tests/super-admin.test.js#L1), [tests/account-policy.test.cjs](../../tests/account-policy.test.cjs#L1), [tests/juri-scoring-config.test.mjs](../../tests/juri-scoring-config.test.mjs#L1) — unit test terkait |
| R20 | [ROLE_PERMISSION_GAP_AUDIT.md](./ROLE_PERMISSION_GAP_AUDIT.md#L1), [ROLE_PERMISSION_MATRIX.md](./ROLE_PERMISSION_MATRIX.md#L1), [API_ENDPOINT_MATRIX.md](./API_ENDPOINT_MATRIX.md#L1) — audit role/API yang dicocokkan dengan source |
| R21 | [MASTER_REPOSITORY_AUDIT.md](./MASTER_REPOSITORY_AUDIT.md#L1), [FEATURE_PARITY_MATRIX.md](./FEATURE_PARITY_MATRIX.md#L1), [DATABASE_AUDIT.md](./DATABASE_AUDIT.md#L1) — arsitektur, parity, dan model data yang dicocokkan |

## Batas verifikasi

- Source yang disebut di atas diperiksa secara statis pada repository, bukan pada server berjalan.
- Tidak ada test, build, migrasi, deployment, pemeriksaan database produksi, atau penggunaan akun berbagai role yang dilakukan untuk dokumen ini.
- Status implementasi **tidak** berarti runtime/production telah berhasil atau sesuai.
- Perubahan source/schema/route/policy/frontend, perubahan dokumen audit lain, commit, dan push berada di luar lingkup.
