# Canonical Role Design — Rekap Baris

**Status dokumen:** Acuan desain untuk implementasi berikutnya  
**Cakupan:** Identitas role, batas kewenangan, assignment domain, lifecycle akun, session, rekonsiliasi role lama, migrasi, dan acceptance criteria  
**Batas:** Dokumen ini menetapkan target desain, bukan deskripsi bahwa repository atau database saat ini telah menerapkannya. Tidak ada kondisi database production yang diasumsikan.

## 1. Tujuan dan prinsip

Dokumen ini menjadi acuan desain Canonical Role Rekap Baris sebelum implementasi. Target role akun tepat enam:

1. `SUPER_ADMIN`
2. `ADMIN`
3. `ORGANIZER`
4. `PANITIA`
5. `JURI`
6. `PESERTA`

`PENGUNJUNG` adalah konteks pengguna anonim, bukan akun dan bukan role database. Tidak boleh ada role akun tambahan tanpa persetujuan eksplisit.

Prinsip desain:

- Satu akun hanya memiliki satu role canonical pada satu waktu. Satu akun tidak boleh menjalankan beberapa role operasional berbeda secara bersamaan.
- Jika seseorang membutuhkan role operasional berbeda, ia harus menggunakan akun terpisah untuk setiap role. Contohnya, seseorang yang menjadi Organizer di Event A dan Juri di Event B menggunakan dua akun berbeda.
- Satu akun `PANITIA` boleh memiliki beberapa assignment event dan beberapa divisi. Semua assignment tetap berada dalam role `PANITIA` dan permission masing-masing assignment tetap berlaku terpisah.
- Assignment event tidak mengubah role canonical akun.
- Kewenangan platform dipisahkan dari kewenangan pada event tertentu.
- Relasi domain adalah sumber kebenaran atas ownership, assignment, dan partisipasi.
- Otorisasi harus diperiksa oleh backend untuk setiap request dan setiap resource terkait; UI atau klaim client tidak memberikan kewenangan.
- Role yang tidak dikenal, status yang tidak diakui, assignment yang tidak terbukti, dan relasi yang ambigu harus gagal tertutup, bukan mendapat akses berdasarkan tebakan.
- Riwayat dan relasi historis yang dibutuhkan untuk integritas sistem tidak dihapus untuk mempermudah pemetaan.

## 2. Canonical roles dan batas kewenangan

| Role | Cakupan kewenangan |
|---|---|
| `SUPER_ADMIN` | Kewenangan platform; mewarisi kemampuan Admin yang relevan serta menjalankan tindakan khusus Super Admin melalui prosedur terlindungi dan diaudit. |
| `ADMIN` | Administrasi platform sesuai kebijakan. Tidak membuat Admin, tidak menghapus data, dan tidak mengambil tindakan khusus yang secara eksplisit dibatasi untuk Super Admin. |
| `ORGANIZER` | Mengelola hanya event yang dimilikinya menurut `Event.organizerId`, termasuk pengelolaan Panitia event tersebut. Tidak memperoleh akses platform atau event lain hanya karena role. |
| `PANITIA` | Menjalankan tugas operasional hanya pada event yang memiliki assignment aktif dan hanya untuk permission yang diberikan pada event itu. |
| `JURI` | Mengakses event dan kategori penilaian hanya berdasarkan assignment yang berlaku; tidak memperoleh akses ke event/kategori lain. |
| `PESERTA` | Mengakses data dan alur peserta berdasarkan relasi pendaftaran miliknya sendiri (`EventRegistration`) dan kebijakan event. |

`PENGUNJUNG` hanya dapat berinteraksi dengan fitur publik yang memang dirancang untuk anonim. Pengunjung tidak memiliki akses ke data privat, fungsi administratif, atau assignment domain.

### Identitas akun, role platform, dan kewenangan operasional event

- **Identitas akun** mengidentifikasi orang/akun yang melakukan autentikasi. Penugasan atau perubahan assignment tidak membuat identitas baru dan tidak mengubah identitas akun.
- **Role canonical akun** adalah tepat satu dari enam role yang terdaftar pada satu akun pada satu waktu. Perubahan role administratif tetap mengikuti lifecycle khusus di Bagian 4–6.
- **Role platform** adalah `SUPER_ADMIN` atau `ADMIN`, yang mengatur kewenangan administratif platform. Role ini tidak dengan sendirinya membuktikan ownership atau assignment pada event.
- **Role operasional** (`ORGANIZER`, `PANITIA`, `JURI`, atau `PESERTA`) menentukan jenis tanggung jawab akun; kewenangan pada event tertentu tetap harus dibuktikan oleh relasi domain.
- **Kewenangan operasional event** berasal dari relasi domain pada event yang dimaksud: `Event.organizerId`, `EventStaffAccess`, `JudgeAssignment`, atau `EventRegistration`. Akses dibatasi oleh event, kategori, resource, dan permission yang relevan.
- Assignment tidak otomatis mengganti identitas akun atau role canonical. Assignment harus konsisten dengan role akun yang bersangkutan; assignment bukan sarana untuk menjalankan role operasional lain.

Keputusan cardinality role ini telah disetujui: satu akun hanya memiliki satu role canonical pada satu waktu. Kebutuhan role operasional berbeda harus dipenuhi dengan akun terpisah, bukan dengan menggabungkan role atau mengubah role melalui assignment. Perubahan role Admin/Super Admin tetap tunduk pada prosedur khusus yang sudah ditetapkan dalam dokumen ini.

Satu akun Panitia dapat memiliki assignment pada beberapa event dan beberapa divisi. Setiap akses tetap dibatasi oleh assignment dan permission event terkait; penugasan pada satu event tidak memberikan akses ke event lain.

Hak administratif platform dan hak operasional event tidak boleh digabungkan menjadi allowlist global yang memperluas akses event kepada role operasional atau sebaliknya.

## 3. Sumber kewenangan dan arsitektur

Relasi domain berikut menjadi sumber kebenaran:

| Kewenangan | Sumber kebenaran |
|---|---|
| Organizer event | Kepemilikan `Event.organizerId`. |
| Panitia event | `EventStaffAccess`, termasuk relasi user-event, divisi, dan permission yang berlaku. |
| Juri dan kategori penilaian | `JudgeAssignment`, termasuk event dan kategori yang ditugaskan. |
| Peserta event | `EventRegistration`, dengan keterkaitan ke identitas peserta dan event. |
| Kewenangan platform | Role canonical akun serta aturan tindakan platform yang ditentukan di backend. |

Pemeriksaan harus mengikat seluruh ID resource dalam request. Memiliki assignment pada sebuah event tidak memberi akses ke registration, payment, file, score, kategori, atau resource child lain sebelum relasi resource tersebut diverifikasi.

Jangan membuat tabel role baru yang menduplikasi sumber domain seperti ownership event, `EventStaffAccess`, `JudgeAssignment`, atau `EventRegistration`. Jika implementasi memerlukan penyimpanan audit atau histori perubahan, penyimpanan itu mencatat perubahan dan tidak menggantikan relasi domain sebagai sumber assignment aktif.

### Sumber otorisasi

- **Express** adalah satu-satunya sumber autentikasi, otorisasi, dan business logic.
- **Next.js** adalah frontend. Next.js Route Handler hanya boleh menjadi BFF/proxy tipis jika diperlukan untuk meneruskan request; ia tidak boleh menjadi policy engine kedua atau menjalankan business logic domain yang menduplikasi Express.
- Keputusan akses tidak boleh bergantung pada penyembunyian menu, tombol, route guard frontend, atau role yang dikirim client.
- Hak akses harus diperiksa ulang dari sumber terbaru pada setiap request; cache dan token lama tidak boleh mempertahankan hak yang telah dicabut.

Audit repository yang tersedia menemukan perbedaan antara target ini dan beberapa implementasi saat ini. Perbedaan tersebut adalah temuan statis dan tidak membuktikan keadaan deployment/database: [Canonical Role Permission Matrix Audit](../audit/CANONICAL_ROLE_PERMISSION_MATRIX_AUDIT.md), [Canonical Role Mapping Audit](../audit/CANONICAL_ROLE_MAPPING_AUDIT.md), [Canonical Role Migration Technical Audit](../audit/CANONICAL_ROLE_MIGRATION_TECHNICAL_AUDIT.md), dan [Master Role Permission Matrix](../audit/MASTER_ROLE_PERMISSION_MATRIX.md).

## 4. Super Admin dan Admin

### Aturan pembuatan dan promosi

- Hanya `SUPER_ADMIN` boleh membuat akun dengan role `ADMIN`.
- Hanya `SUPER_ADMIN` boleh mempromosikan akun menjadi `SUPER_ADMIN`.
- Tidak ada role atau endpoint publik untuk bootstrap Super Admin.
- Super Admin pertama dibuat melalui **One-Time Bootstrap** yang terlindungi di server, bukan endpoint publik.
- Setelah bootstrap pertama, pembuatan/promosi Super Admin berikutnya memerlukan autentikasi ulang dan konfirmasi khusus.
- `SUPER_ADMIN` mewarisi kemampuan Admin yang relevan, tetapi tindakan khusus Super Admin tetap harus terpisah dan eksplisit.
- `SUPER_ADMIN` tidak boleh mengubah role dirinya melalui pengaturan profil biasa. Perubahan terhadap role Super Admin harus melewati prosedur administratif khusus.

### Proteksi Super Admin terakhir

Sistem harus mencegah penonaktifan, penurunan role, atau penghapusan akun Super Admin jika perubahan tersebut menyebabkan jumlah Super Admin aktif menjadi nol. Pemeriksaan dilakukan secara atomik pada backend agar operasi bersamaan tidak melewati proteksi.

Definisi operasional “aktif” untuk proteksi ini, penanganan akun suspended/quarantined, serta prosedur pemulihan darurat perlu dirancang lebih lanjut sebelum implementasi; dokumen ini tidak menetapkan perilaku tambahan yang belum disepakati.

### Audit trail

Seluruh pembuatan Admin, promosi/demosi role, bootstrap, perubahan status sensitif, intervensi administratif, dan tindakan khusus Super Admin harus menghasilkan audit trail yang tidak dapat diubah melalui jalur aplikasi biasa.

Audit minimum untuk perubahan role/status dan tindakan istimewa:

- aktor dan role aktor;
- akun/resource target;
- nilai sebelum dan sesudah;
- alasan;
- waktu kejadian;
- hasil tindakan (berhasil/ditolak) dan referensi request atau correlation ID.

Retensi, mekanisme penyimpanan, pembatasan akses, dan tata cara pengarsipan audit perlu ditentukan pada desain implementasi; audit trail tidak boleh dihapus oleh tindakan yang dicatatnya.

## 5. Perubahan role, autentikasi, dan sesi

- Express memeriksa identitas, status akun, role, assignment, ownership, dan permission terbaru pada setiap request sensitif.
- Perubahan role harus berlaku paling lambat pada request berikutnya.
- Token/sesi lama tidak boleh mempertahankan akses yang telah dicabut atau hak dari role sebelumnya.
- Gunakan versi autentikasi, pencabutan sesi/token, atau mekanisme lain yang setara jika diperlukan untuk menegakkan invalidasi tersebut.
- Perubahan role tidak menghapus riwayat akun, pendaftaran, ownership, assignment, transaksi, nilai, aktivitas, atau audit.
- Perubahan role tidak otomatis membuat assignment baru atau mempertahankan assignment yang tidak lagi sah.
- Perubahan permission Panitia berlaku pada request berikutnya tanpa mewajibkan logout/login dan tanpa cache yang memperpanjang permission lama.
- Pengalihan ownership event hanya melalui proses yang sah, terotorisasi, tercatat, dan memvalidasi dampak terhadap relasi event. Perubahan role akun bukan pengalihan ownership.

Metode autentikasi, masa berlaku token, frekuensi refresh, dan detail protokol pencabutan sesi belum ditetapkan di sini. Implementasi harus memilih mekanisme yang memenuhi perilaku di atas tanpa membuat otorisasi frontend menjadi sumber kebenaran.

## 6. Siklus hidup akun dan assignment

Status akun adalah dimensi terpisah dari role dan status assignment event. Menonaktifkan akun tidak menghapus assignment atau data historis; assignment dapat memiliki status operasionalnya sendiri.

### Aturan yang ditetapkan

- Penonaktifan akun menghentikan login dan akses normal.
- Sesi aktif harus menjadi tidak berlaku setelah penonaktifan, paling lambat sebelum request sensitif berikutnya diterima.
- Penonaktifan tidak menghapus data historis.
- Pemulihan akun tidak otomatis mengaktifkan kembali assignment yang sudah dicabut atau selesai.
- Penghapusan akun hanya dapat dilakukan Super Admin melalui prosedur khusus dengan alasan, konfirmasi, audit trail, dan pemeriksaan ketergantungan data.
- Riwayat transaksi, pembayaran, penilaian, aktivitas, audit, serta relasi yang dibutuhkan untuk integritas historis harus dipertahankan.
- Penonaktifan Organizer yang memiliki event aktif memerlukan penyelesaian ownership yang sah sebelum atau sebagai bagian dari proses yang disetujui. Kepemilikan tidak boleh dipindahkan otomatis.
- Status assignment, tanggal efektif, dan pencabutan assignment diperiksa sebagai bagian dari otorisasi event-scoped.

### Hal yang belum menjadi keputusan final

Rincian berikut perlu dirancang lebih lanjut dan tidak ditetapkan oleh dokumen ini:

- nama dan daftar final status akun selain konsep “aktif” dan “nonaktif”;
- transisi status, aktor yang berwenang, masa tunggu, alasan wajib, banding, dan notifikasi;
- definisi tepat “event aktif” untuk penanganan ownership Organizer;
- strategi retensi/anonymization akun bila ada kewajiban legal atau operasional;
- aturan penyelesaian assignment saat akun dinonaktifkan, selain prinsip bahwa assignment yang dicabut/selesai tidak dipulihkan otomatis;
- prosedur emergency recovery dan jumlah/jenis persetujuan untuk tindakan berisiko tinggi;
- **matriks kewenangan pemulihan akun:** siapa yang dapat meminta, menyetujui, dan melaksanakan pemulihan untuk tiap role/status, termasuk pemulihan Super Admin, serta kontrol pemisahan tugas yang diperlukan.

Status `QUARANTINED` dalam konteks rekonsiliasi role pada Bagian 8 adalah status proses rekonsiliasi, bukan role. Apakah karantina juga perlu direpresentasikan sebagai status akun runtime merupakan keputusan terpisah yang belum ditetapkan di sini.

## 7. Pemetaan role lama

Tabel berikut adalah kandidat pemetaan berdasarkan audit repository, bukan kesimpulan tentang akun dalam database. Pemetaan otomatis hanya boleh dilakukan jika identitas akun dan relasi yang relevan memiliki bukti yang cukup dan konsisten.

| Role lama / bukti historis | Kandidat target | Ketentuan |
|---|---|---|
| `ADMIN` | `ADMIN` atau `SUPER_ADMIN` | Rekonsiliasi manual per akun karena target mensyaratkan satu role canonical per akun; jangan menyimpulkan Super Admin hanya dari label role lama atau marker yang belum diverifikasi. Jika satu identitas historis tampak membutuhkan dua role, jangan gabungkan role; selesaikan melalui rekonsiliasi dan kebijakan akun terpisah yang disetujui. |
| `TEAM` | Belum ditentukan | Karantina sampai tanggung jawab, identitas, dan relasi dapat direkonsiliasi. Jangan menaikkan menjadi Admin atau Panitia berdasarkan allowlist implementasi lama. |
| `TIM_REKAP` | Belum ditentukan | Karantina sampai rekonsiliasi manual; tidak otomatis `ADMIN` atau `PANITIA`. |
| `EVENT_STAFF` | `PANITIA` | Validasi identitas serta seluruh `EventStaffAccess`, divisi, dan permission; beberapa assignment/divisi tetap berada dalam satu role Panitia. |
| `ORGANIZER` | `ORGANIZER` | Validasi kepemilikan event melalui `Event.organizerId` dan konsistensi relasi. |
| `PENYELENGGARA` | `ORGANIZER` | Validasi kepemilikan event; alias role saja tidak cukup. |
| `PARTICIPANT` | `PESERTA` | Validasi identitas serta relasi pendaftaran. |
| `PESERTA` | `PESERTA` | Validasi konsistensi akun, identitas, dan relasi pendaftaran. |
| `DEWAN_JURI` | `JURI` | Validasi identitas serta `JudgeAssignment` dan kategori. |
| `JURI` historis | `JURI` | Periksa riwayat migration, identitas, relasi assignment, serta apakah nilai ini masih ada pada data sebelum mapping. |
| `JUDGE` historis | Belum ditentukan | Rekonsiliasi manual; jangan melakukan konversi otomatis tanpa bukti yang memadai. |
| Pengunjung anonim | Tidak ada pemetaan database | Bukan akun atau role database. |

Nilai legacy yang tidak tercantum atau tidak dapat dibuktikan harus ditolak/ditahan untuk rekonsiliasi; daftar ini tidak memberikan izin untuk menambah role baru.

Assignment historis yang hilang, tidak lengkap, tidak konsisten dengan identitas akun, atau tidak dapat dikaitkan secara pasti dengan event/kategori harus masuk rekonsiliasi manual. Jangan menyimpulkan assignment dari nama role atau mengarang/membangun ulang assignment otomatis tanpa bukti yang memadai.

Jika satu akun legacy memiliki bukti tanggung jawab yang membutuhkan dua role operasional berbeda, mapping tersebut tidak boleh menghasilkan multi-role pada satu akun. Tahan untuk rekonsiliasi manual; jangan menggandakan akun atau memindahkan assignment secara otomatis. Setiap pemisahan ke akun terpisah memerlukan bukti identitas, relasi, dan persetujuan sesuai prosedur migrasi.

## 8. Karantina dan rekonsiliasi

Karantina adalah status proses rekonsiliasi, bukan role baru. Akun yang ambigu tidak boleh diberi role berdasarkan tebakan atau memperoleh akses lebih tinggi saat status pemetaannya belum terselesaikan.

Ketentuan:

- Akun ambigu tidak masuk migrasi otomatis.
- Tidak memberikan privilege tambahan selama rekonsiliasi.
- Tidak menghapus akun, relasi, assignment, atau riwayat untuk menghilangkan konflik.
- Pertahankan identitas dan ID sumber sehingga setiap keputusan dapat ditelusuri.
- Catat sekurang-kurangnya:
  - alasan karantina;
  - role/data yang tidak cocok atau ambigu;
  - bukti yang masih diperlukan;
  - pihak yang meninjau dan menyelesaikan;
  - keputusan/pemetaan akhir dan waktu penyelesaian.
- Hanya akun dengan pemetaan dan relasi yang jelas yang boleh menjadi kandidat migrasi otomatis.
- Setiap pengecualian harus ditinjau manusia dan disetujui sesuai kewenangan sebelum perubahan data.

Detail tooling, skema ledger karantina, jalur eskalasi, retensi, dan approver belum ditetapkan oleh dokumen ini.

## 9. Perlindungan data dan migrasi

Migrasi wajib mempertahankan:

- User ID dan identitas akun;
- kepemilikan event;
- `EventStaffAccess`, divisi, dan permission;
- `JudgeAssignment` dan kategori penilaian;
- pendaftaran peserta;
- transaksi dan pembayaran;
- riwayat skor;
- aktivitas dan audit;
- relasi lain yang diperlukan untuk referential integrity dan histori domain.

Migrasi tidak boleh menghapus relasi/assignment untuk membuat pemetaan tampak konsisten, menyatukan identitas akun tanpa bukti, atau menaikkan privilege untuk mengatasi konflik. Setiap akun hasil migrasi memiliki tepat satu role canonical. Assignment lintas event tetap direpresentasikan sebagai relasi domain terpisah, tidak mengubah identitas/role akun, dan harus konsisten dengan role tersebut. Panitia boleh memiliki beberapa assignment event/divisi dengan permission masing-masing. Konflik role operasional pada satu akun legacy masuk rekonsiliasi manual; jangan otomatis membuat akun kedua atau memindahkan assignment.

### Urutan migrasi yang direkomendasikan

1. Inventaris read-only setiap environment dan batas konektivitas/akses yang disetujui.
2. Periksa migration ledger, schema aktual, data role/relasi, dan status backup tanpa mengubah data.
3. Susun mapping kandidat beserta sumber bukti, dampak, serta exception.
4. Jalankan dry-run yang tidak menulis data; hasilkan daftar mapping, invariant, dan akun karantina.
5. Rekonsiliasi manual akun dan relasi ambigu; koreksi bukti/keputusan, bukan menghapus histori.
6. Dapatkan persetujuan eksplisit atas hasil dry-run, daftar karantina, rencana pemulihan, dan jadwal eksekusi.
7. Lakukan migrasi bertahap setelah persetujuan; periksa invariant dan berhenti jika ada pelanggaran.
8. Verifikasi hasil, rekonsiliasi pascamigrasi, serta prosedur pemulihan/restore sesuai rencana yang disetujui.

Tidak ada langkah migrasi yang boleh dijalankan hanya karena dokumen desain ini dibuat. Backup harus diverifikasi sebelum eksekusi; rincian prosedur backup, restore, rollback, dan ambang penghentian merupakan bagian dari rencana operasional yang harus disetujui.

### Invariant migrasi

- Jumlah identitas akun dan User ID tetap dapat direkonsiliasi sebelum/sesudah migrasi.
- Tidak ada ownership event yang hilang atau berubah tanpa proses transfer yang disetujui.
- Seluruh assignment Panitia/Juri dan permission/kategori terkait tetap dapat direkonsiliasi.
- Registrasi, payment, transaksi, score, aktivitas dan audit tetap memiliki relasi historis yang dapat ditelusuri.
- Periksa referential integrity sebelum dan sesudah migrasi untuk seluruh relasi yang dipertahankan; rekonsiliasi jumlah record/relasi per kategori sumber (ownership, staff assignment, judge assignment/category, registration, payment/transaction, score, activity, audit) sebelum/sesudah dan jelaskan setiap selisih yang disetujui.
- Periksa orphan/missing references serta key uniqueness yang relevan sebelum dan sesudah migrasi. Selisih atau kerusakan integritas yang belum dijelaskan menghentikan migrasi dan memerlukan rekonsiliasi, bukan penghapusan data.
- Akun ambigu tetap dikarantina dan tidak memperoleh hak lebih besar.
- Pengulangan dry-run menghasilkan keputusan kandidat yang konsisten; idempotensi eksekusi harus dirancang dan dibuktikan sebelum migrasi.

## 10. Acceptance criteria

Desain dianggap terimplementasi hanya jika acceptance criteria berikut lulus pada lingkungan uji yang aman:

1. Sistem mengenali tepat enam role akun canonical; `PENGUNJUNG` tidak dibuat sebagai akun/role database.
2. Setiap akun memiliki tepat satu role canonical pada satu waktu; satu akun tidak menjalankan beberapa role operasional berbeda secara bersamaan.
3. Pengguna yang memerlukan role operasional berbeda menggunakan akun terpisah untuk setiap role; assignment tidak mengubah role atau identitas akun.
4. Satu akun Panitia dapat memiliki beberapa assignment event dan beberapa divisi; permission dievaluasi secara terpisah untuk setiap assignment.
5. Hak platform tidak memberikan akses event tanpa pemeriksaan ownership/assignment yang relevan; assignment event tidak memberikan hak platform.
6. Organizer hanya dapat mengakses event yang cocok dengan `Event.organizerId`.
7. Panitia hanya dapat mengakses event dengan `EventStaffAccess` yang sesuai dan permission yang diberikan pada event tersebut.
8. Juri hanya dapat mengakses event/kategori yang ditetapkan oleh `JudgeAssignment`.
9. Peserta hanya dapat mengakses relasi/data registrasi yang terkait dengan identitasnya melalui `EventRegistration`.
10. Hanya Super Admin dapat membuat Admin atau mempromosikan akun menjadi Super Admin; jalur publik dan profil biasa tidak dapat melakukannya.
11. One-Time Bootstrap bukan endpoint publik; bootstrap hanya dapat berhasil satu kali sesuai prosedur server terlindungi.
12. Pembuatan/promosi Super Admin setelah bootstrap memerlukan autentikasi ulang, konfirmasi khusus, pemeriksaan backend dan audit trail.
13. Operasi terhadap Super Admin terakhir ditolak jika akan menjadikan jumlah Super Admin aktif nol.
14. Perubahan role/status/permission segera diterapkan pada request berikutnya; sesi atau token lama tidak mempertahankan hak yang dicabut.
15. Penonaktifan menghentikan login dan akses normal tanpa menghapus histori; pemulihan tidak menghidupkan kembali assignment yang telah dicabut/selesai.
16. Penghapusan hanya tersedia melalui prosedur Super Admin khusus dengan alasan, konfirmasi, audit trail, serta pemeriksaan ketergantungan; histori yang diperlukan tetap terjaga.
17. Penonaktifan Organizer dengan event aktif tidak dapat selesai tanpa penyelesaian ownership yang sah.
18. Role lama yang ambigu masuk karantina; tidak ada pemetaan otomatis atau privilege escalation tanpa bukti.
19. Migrasi mempertahankan seluruh ID, ownership, assignment, pendaftaran, transaksi, skor, aktivitas, audit dan relasi yang diwajibkan.
20. Audit trail perubahan role/status dan tindakan istimewa mencatat aktor, target, before/after, alasan, waktu, dan hasil.
21. Next.js tidak membuat keputusan otorisasi atau menjalankan business logic domain yang berbeda dari Express.
22. Tidak ada klaim bahwa database production sudah sesuai tanpa pemeriksaan yang sah dan terpisah.

Kriteria yang bergantung pada status akun runtime, definisi “aktif”, tindakan destructive, dan pemulihan darurat perlu diselesaikan dalam desain lanjutan sebelum dijadikan test oracle.

## 11. Test plan

Test berikut adalah rencana untuk implementasi mendatang; tidak ada test yang dijalankan sebagai bagian dari dokumen desain ini.

| Area | Skenario minimum | Hasil yang diharapkan |
|---|---|---|
| Batas enam role | Uji request yang sama menggunakan masing-masing dari enam role, tanpa role, dan role legacy/tidak dikenal. | Hanya hak yang dirancang diberikan; role tidak dikenal gagal tertutup. |
| Visitor | Request anonim ke endpoint publik dan privat. | Endpoint publik hanya mengembalikan data yang dipublikasikan; endpoint privat menolak. |
| Platform vs event | Admin/Super Admin, Organizer, Panitia, Juri, Peserta mencoba aksi platform dan event lintas cakupan. | Kewenangan platform/event terpisah; tidak ada akses lintas event tanpa relasi yang sah. |
| Tanggung jawab lintas event / akun terpisah | Seseorang membutuhkan role Organizer di Event A dan Juri di Event B, lalu mencoba menjalankan kedua tanggung jawab dengan satu akun. | Satu akun hanya menjalankan satu role canonical; gunakan dua akun terpisah. Assignment tidak mengubah role atau identitas akun. |
| Organizer vs Juri | Akun Organizer memanggil endpoint khusus Juri; akun Juri memanggil endpoint khusus Organizer. | Kedua akses lintas-role ditolak; hak domain hanya berlaku dengan role akun dan relasi yang sesuai. |
| Peserta vs Panitia | Akun Peserta memanggil endpoint khusus Panitia. | Akses ditolak; registrasi peserta tidak memberikan permission Panitia. |
| Akun Panitia multi-event/divisi | Akun Panitia yang sama memiliki assignment pada beberapa event dan beberapa divisi, dengan permission berbeda per event; uji endpoint yang sesuai untuk masing-masing permission. | Assignment tetap berada dalam role Panitia; permission hanya berlaku pada event/aksi yang ditetapkan. |
| Konflik akses lintas event | Panitia/Juri/Organizer/Peserta yang sah pada Event A meminta data atau aksi Event B dengan role yang sama; uji ID event valid tetapi tanpa relasi assignment/ownership pada B. | Akses ke B ditolak; hak pada Event A tidak memberi kewenangan lintas event. |
| Akses langsung child resource | Gunakan ID langsung registration, payment, file, score, kategori, atau resource child lain yang berasal dari event berbeda atau tidak terkait dengan parent yang telah diotorisasi. Uji pula pasangan parent-ID/child-ID yang tidak sepadan. | Backend memverifikasi relasi child ke parent/event dan assignment/ownership/pemilik yang tepat; ID yang diketahui atau pemeriksaan parent saja tidak cukup. |
| Ownership | Organizer mengakses event milik sendiri dan event milik akun lain; uji pula child resource dengan ID tidak sepadan. | Hanya event milik sendiri dan child resource yang relasinya cocok dapat diakses. |
| Assignment Panitia | Panitia dengan permission tertentu mengakses event assigned, event lain, dan endpoint di luar permission. | Hanya event dan aksi dengan permission eksplisit diizinkan. |
| Assignment Juri | Juri membuka event/kategori assigned dan yang tidak assigned; assignment dicabut. | Hanya assignment aktif berlaku; kategori/event lain dan akses setelah revoke ditolak. |
| Peserta | Peserta membaca/mengubah registrasi sendiri dan mencoba ID peserta lain serta child resource dari registrasi lain. | Akses hanya pada relasi registrasi miliknya dan resource child yang terhubung kepadanya. |
| Pembuatan/promosi Admin | Admin mencoba membuat Admin; Super Admin membuat Admin; role biasa mencoba promosi Super Admin. | Hanya Super Admin dapat membuat Admin/promosi sesuai alur dan semua perubahan diaudit. |
| One-Time Bootstrap | Bootstrap pertama, pengulangan, endpoint publik, konfigurasi tidak sah. | Hanya bootstrap terlindungi yang pertama dapat berhasil; tidak ada endpoint publik atau pemakaian ulang. |
| Promosi Super Admin | Uji tanpa re-auth, tanpa konfirmasi, konfirmasi salah, dan prosedur lengkap. | Semua jalur tidak lengkap ditolak; prosedur sah menghasilkan audit lengkap. |
| Super Admin terakhir | Nonaktifkan, demosi, hapus SA terakhir; uji request bersamaan. | Perubahan yang mengakibatkan nol SA aktif ditolak secara atomik. |
| Token/sesi | Ubah role/status/permission saat sesi berjalan lalu kirim request berikutnya dengan token lama. | Hak lama ditolak; data terbaru menjadi sumber keputusan. |
| Nonaktifkan/pulihkan akun | Login, request aktif, penonaktifan, pemulihan, lalu akses assignment lama yang dicabut/selesai. | Sesi dihentikan saat nonaktif; pemulihan tidak memulihkan assignment yang telah berakhir/dicabut. |
| Kewenangan pemulihan akun | Setelah matriks kewenangan pemulihan disetujui, uji requester/approver/executor yang diizinkan dan tidak diizinkan untuk tiap role/status. | Hanya kombinasi kewenangan yang disetujui dapat memulihkan akun; pemisahan tugas dan audit trail ditegakkan. |
| Karantina role ambigu | Kandidat `TEAM`, `TIM_REKAP`, `ADMIN` ambigu, alias tidak konsisten, relasi hilang. | Tidak dimigrasikan otomatis; privilege tidak naik; catatan rekonsiliasi lengkap. |
| Assignment historis tidak lengkap | Assignment Panitia/Juri hilang, tidak lengkap, atau tidak dapat dipasangkan secara pasti dengan identitas/event/kategori. | Ditahan untuk rekonsiliasi manual; tidak ditebak atau dibangun ulang otomatis tanpa bukti. |
| Integritas migrasi | Dry-run, mapping deterministik, akun quarantine, assignment, payment, score, audit, dan relasi historis; hitung jumlah setiap relasi sebelum/sesudah; periksa foreign/reference integrity dan orphan records. | Dry-run tidak menulis; jumlah dan referential integrity direkonsiliasi; semua selisih dijelaskan/disetujui; invariant terjaga; hasil dapat direkonsiliasi dan pemulihan diuji sesuai approval. |
| Audit trail | Perubahan role/status, assignment sensitif, bootstrap, koreksi, delete yang diizinkan dan ditolak. | Aktor, target, before/after, reason, timestamp, hasil dan referensi tercatat; jejak tidak bisa dihapus melalui alur biasa. |
| Frontend/BFF | Panggil langsung endpoint Express dan Next/BFF, termasuk manipulasi role dari client. | Express tetap sumber keputusan; Next hanya meneruskan request dan tidak memperluas akses. |

## 12. Hal yang memerlukan desain lebih lanjut

Hal berikut tidak boleh dianggap sudah diputuskan oleh dokumen ini:

1. Daftar status akun final, definisi status efektif untuk Super Admin terakhir, dan transisi status yang sah.
2. Detail teknis One-Time Bootstrap: mekanisme aktivasi, operator/approval, bukti penyelesaian, dan emergency recovery. Ketentuan yang sudah final adalah bootstrap harus terlindungi di server dan bukan endpoint publik.
3. Definisi “event aktif” serta proses, persetujuan, dan audit untuk transfer ownership saat Organizer dinonaktifkan.
4. Matriks kewenangan pemulihan akun per role/status, termasuk requester, approver, executor, re-authentication, dan separation-of-duties.
5. Detail model audit trail: storage, append-only guarantees, akses pembacaan, retensi, ekspor, dan monitoring.
6. Kebijakan retensi/anonymization data akun bila dibutuhkan; tetap wajib mempertahankan histori dan relasi yang diperlukan untuk integritas.
7. Status dan siklus hidup assignment Panitia/Juri, expiry, serta aturan saat event selesai; assignment historis yang tidak lengkap harus direkonsiliasi manual.
8. Prosedur Super Admin untuk emergency recovery ketika akun tidak dapat digunakan, tanpa membuka jalur bypass publik.
9. Detail backup verification, rollback/restore, tahapan migrasi per environment, monitoring, dan kondisi penghentian.
10. Penyelesaian mapping manual untuk setiap akun legacy setelah bukti database dan relasi tersedia.

## 13. Konsistensi terhadap audit repository

Dokumen audit repository yang telah ada mencatat bahwa implementasi yang diperiksa masih menggunakan role legacy (`TEAM`, `TIM_REKAP`, `EVENT_STAFF`, `PENYELENGGARA`, `PARTICIPANT`, `PESERTA`, `DEWAN_JURI`), marker Super Admin berbasis identitas, status akun legacy, dan beberapa Next.js handler dengan logika/akses Prisma. Audit juga menegaskan bahwa database production, deployment, akun aktual, migration yang pernah diterapkan, dan backup belum diverifikasi.

Karena itu:

- desain enam role pada dokumen ini adalah target, bukan klaim representasi schema saat ini;
- tabel pemetaan adalah kandidat berbasis bukti, bukan pemetaan massal yang disetujui untuk dieksekusi;
- relasi domain yang telah ada harus diperiksa serta dipertahankan, bukan diasumsikan bersih;
- tidak ada migrasi atau implementasi yang disetujui hanya dengan penerbitan dokumen ini.

Rujukan audit:

- [Audit Canonical Role & Permission Matrix](../audit/CANONICAL_ROLE_PERMISSION_MATRIX_AUDIT.md)
- [Audit Canonical Role Mapping](../audit/CANONICAL_ROLE_MAPPING_AUDIT.md)
- [Audit Teknis Migrasi Canonical Role](../audit/CANONICAL_ROLE_MIGRATION_TECHNICAL_AUDIT.md)
- [Master Role & Permission Matrix](../audit/MASTER_ROLE_PERMISSION_MATRIX.md)

## 14. Pernyataan batas implementasi

Dokumen ini menetapkan desain dan acceptance criteria untuk tahap berikutnya. Dokumen ini tidak mengubah, menimpa, atau menyetujui perubahan source code, Prisma schema, migration, konfigurasi, database, data pengguna, deployment, atau hak akses. Pemeriksaan database production dan pelaksanaan migrasi tetap memerlukan prosedur terpisah, akses yang sah, dry-run, review, serta persetujuan eksplisit.
