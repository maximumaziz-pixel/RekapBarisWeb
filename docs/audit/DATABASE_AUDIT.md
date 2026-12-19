# Database Audit

## Dasar pemeriksaan

Pemeriksaan statis membaca deklarasi Prisma di [schema.prisma](../../prisma/schema.prisma). Tidak ada koneksi database, `prisma migrate status`, query data, perubahan schema, maupun migrasi yang dijalankan. Keberadaan constraint dalam schema tidak membuktikan schema produksi sudah sejalan.

## Inventaris model dan relasi

| Model | Fungsi yang terindikasi | Relasi/constraint penting | Catatan audit |
|---|---|---|---|
| `User` | akun lintas role | `username`, `email`, `googleId`, `phone` unique; juga unique `[email, role]`; status-role index; self relation approvals; relations event/registrasi/payment/judge | Field password legacy `password` dan `passwordHash`, dua jalur reset token, role aliases; unique email sekaligus unique email+role mungkin redundancy/menentukan behavior. |
| `Event` | event utama | owner FK cascade; optional unique `title`; indexes status/date, owner, completion; relasi registration, staff, scoring, schedule, payment/tickets | `ticketPrice`, `votePrice`, beberapa scoring/voting/ticket configs JSON; nilai default dan JSON shape perlu konsistensi application-level. |
| `EventTier` | voting tiers | unique `[eventId,tierId]`; `eventId` nullable; cascade | Nullable parent event mengizinkan orphan-like tier tanpa event walau cascade tersedia. |
| `TicketCategory` | kategori harga/kuota tiket | unique `[eventId,categoryKey]`; index event/active; nullable eventId | `price` dan quota disimpan, namun perubahan harga otorisasi bermasalah di backend. |
| `EventRegistration` | pendaftaran tim/peserta | FK Event cascade, User optional SetNull; unique receipt fields/token; unique `[eventId,scoringTierId,scoringNumber]`; indexes event/status, user | Banyak state operasional dan JSON; nullable tier pada unique constraint dapat memungkinkan banyak row dengan `NULL` nomor/tier di PostgreSQL. |
| `EventStaffAccess` | izin Panitia per event | optional event/user FKs cascade; unique `[eventId,userId]`; permission string array | Permission tidak memakai enum/check constraint; `participant-config` tidak terdaftar di helper aplikasi. |
| `RegistrationMember` | roster personel | registration FK cascade; index registration/created | Photo disimpan sebagai key, file lifecycle di luar DB. |
| `RegistrationReRegistration` | pengajuan re-registration | unique registrationId; cascade; status/date index; roster JSON | File keys/state ada; approval authority ditentukan aplikasi. |
| `EventSchedule` | jadwal tiket | event FK cascade; unique event/start; index event/start | Payment/Ticket schedule `Restrict`; penghapusan jadwal berpotensi diblokir setelah transaksi. |
| `ScoringCriterion` | kriteria scoring inti | event FK cascade; unique event/tier/category/name; index event/tier/active | Bobot `Float`, rentang `Int`; cek validasi bobot/rentang ada di schema vs API. |
| `JudgeAssignment` | Juri ↔ event/category | UUID PK; unique event/judge; assignedCategories string array; index judge | Tidak ada FK/composite constraint memastikan kategori di array valid; application-level check wajib. |
| `ScoringFormat` | template scoring | creator FK Restrict; config JSON | Penghapusan creator dibatasi; validasi bentuk JSON bersifat aplikasi. |
| `CompetitionScore` | skor implementasi baru | event/registration/criterion FKs cascade/cascade/restrict; nullable judge; unique `[registrationId,criterionId,judgeLabel]` dan `[registrationId,criterionId,judgeId]` | Tidak ada status submitted/final, submit time atau immutable flag; nullable judge mempengaruhi unique semantics PostgreSQL. |
| `ScoringAuditLog` | jejak perubahan scoring | tidak ada FK untuk event/actor/registration/criterion; index event/tier/date dan registration/date | Old/new/actor fields ada; tidak ada kolom reason dan relasi FK; siapa/apa yang menulis perlu diuji. |
| `JudgeVoiceNote` | audio note Juri | event/registration cascade, judge SetNull; `fileKey` unique; expiry index | File ada di storage terpisah; retention/cleanup tidak diverifikasi. |
| `Product` | produk katalog | relasi variant, payment/order | Terlihat sebagai merchandise aktif baru; bedakan dengan model legacy `Merchandise`. |
| `ProductVariant` | varian stok | unique product/size; product cascade; index stock | Cek transaksi mengunci stok untuk race. |
| `Payment` | transaksi payment aktif baru | unique `orderId`; optional FKs SetNull untuk user/event/registration/product/variant/category/order; schedule Restrict; indexes status/type/event | Tidak ada fee/refund amount terpisah; status `REFUNDED` saja tidak cukup untuk partial refund. |
| `CatalogEntry` | katalog layanan platform | unique slug; index active/sort | Tidak sama dengan product checkout; definisi bisnis perlu dipisah jelas. |
| `CatalogSeedState` | status seed katalog | singleton default id | Data bukan transaksi; validasi keberadaan row tergantung seed. |
| `MerchOrder` | pesanan merch baru | user/product Restrict, variant SetNull, unique payment relation; indexes status/user/date | Tidak menjelaskan settlement split/refund. |
| `Ticket` | tiket | `ticketCode`, `code`, `qrToken` unique; event cascade; transaction SetNull; payment/schedule Restrict; indexes | Dua kode dan flag `isRedeemed`, `isUsed`, `status`, checked-in fields berpotensi state duplication. |
| `Participant` | legacy scoring | event cascade; unique event/number; index event/category | Paralel dengan `EventRegistration`; gunakan call-site/data audit sebelum pensiun. |
| `Score` | legacy scoring | unique participant/judge; event & participant cascade, judge Restrict | Paralel dengan `CompetitionScore`, berisi kolom kriteria fixed + JSON. |
| `Order` | legacy order | optional user, related items/transactions | Status menggunakan `PaymentStatus`; model paralel terhadap `Payment`/`MerchOrder`. |
| `OrderItem` | item legacy order | order cascade, merchandise restrict; unique order/merchandise | Data kuantitas/harga historis, jangan dihapus tanpa rekonsiliasi. |
| `Transaction` | transaksi legacy | optional user/order; ticket relation; index order | Memiliki amount/payload/status paralel dengan `Payment`; model ID di webhook Next. |
| `Merchandise` | katalog merch legacy | unique name; order item relation | Paralel `Product`/`ProductVariant`. |
| `Account` | NextAuth provider accounts | unique provider/providerAccountId; user cascade; user index | OAuth tokens nullable; pastikan encryption/retention/access controls operasional. |
| `Session` | Prisma session model | unique sessionToken; user cascade; index user | NextAuth dikonfigurasi JWT strategy; model mungkin tidak dipakai pada session strategy saat ini. |
| `VerificationToken` | token verifikasi NextAuth | unique identifier/token | Penggunaan runtime tidak dapat dipastikan hanya dari schema. |

Daftar enum lain: `UserStatus`, `ApprovalStatus`, `EventStatus`, `RegistrationStatus`, `ReRegistrationStatus`, `PaymentType`, `PaymentStatus`, `TransactionType`, `TicketStatus`, `MerchOrderStatus` ([schema.prisma](../../prisma/schema.prisma#L23)).

## Relasi bisnis penting

- **User–role:** satu field enum `role` dengan sembilan nilai; Super Admin tidak menjadi role DB tersendiri.
- **Event–Organizer:** required `Event.organizerId → User.id` dengan `onDelete: Cascade`; penghapusan Organizer dapat memicu cascade event apabila tidak ditahan oleh aplikasi/relasi lain.
- **Event–Panitia:** `EventStaffAccess` optional FK event/user, unique event/user, permissions array; division dan permissions tidak di-enum-kan.
- **Event–Juri:** `JudgeAssignment` unique event/judge; kategori disimpan string array, bukan tabel relasi kategori yang ter-normalisasi.
- **Peserta–registrasi:** `EventRegistration` adalah model registrasi baru; `Participant` model lama tetap ada.
- **Penilaian:** model baru `CompetitionScore` menghubungkan event, registration, criterion, optional judge; `Score` adalah jalur legacy. Tidak ada entity submit/final per assignment.
- **Payment/ticket:** model baru `Payment` berhubungan dengan event, category, schedule, ticket; model `Transaction` legacy juga menghubungkan `Ticket`.
- **Order/merch:** `Product`/`ProductVariant`/`MerchOrder`/`Payment` berdampingan dengan `Merchandise`/`Order`/`OrderItem`/`Transaction`.

## Temuan database

1. **Dua generasi domain aktif/legacy (indikasi statis):** `Participant`/`Score` berdampingan dengan `EventRegistration`/`CompetitionScore`; `Order`/`Transaction`/`Merchandise` berdampingan dengan `Payment`/`MerchOrder`/`Product`. Route Next `app/api/scoring/submit` menggunakan generasi lama; Next webhook memakai `Transaction`. Express scoring dan payment menggunakan generasi baru. Data aktual belum diperiksa.
2. **Financial model tidak mendukung Opsi C dengan eksplisit:** `Payment` menyimpan `amount`, `status`, `settledAt`; tidak ditemukan kolom fee, refund amount, platform cut, net amount atau refund ledger. `REFUNDED` hanyalah status pada enum.
3. **Final score metadata tidak ada:** `CompetitionScore` tidak menyimpan submitted/final state atau submit time. Penguncian tier berada di JSON configuration dan tidak menyatakan per-juri finality.
4. **Audit log tidak terikat FK dan tidak memiliki reason:** `ScoringAuditLog` dapat mempertahankan snapshot teks/JSON, tetapi tidak ada foreign key ke actor/event/resource dan tidak ada alasan koreksi terstruktur.
5. **State tiket redundan:** `Ticket` memiliki `status`, `isUsed`, `usedAt`, `isRedeemed`, `checkedInAt`; perlu invariant satu status kanonik dan test transaksi scan concurrency.
6. **JSON/array memindahkan constraint ke aplikasi:** event config, roster dan assignment categories perlu schema validation, referential checks dan migration compatibility tests.
7. **Cascade behavior berisiko data utama:** `Event.organizer` cascade; event kemudian cascade ke registration/scores/tickets. Periksa delete guard dan backup/recovery. Pemeriksaan ini tidak menghapus data atau menguji cascade runtime.
8. **Uniqueness dan nullability:** unique dengan nullable key di PostgreSQL tidak selalu menolak beberapa baris `NULL`; verifikasi kebutuhan nomor peserta, kategori dan judge null secara eksplisit.

## Migration/index/DB runtime yang belum diperiksa

- 33 file migration diketahui ada dari pemeriksaan repository; tidak dibandingkan satu per satu dengan schema produksi.
- Tidak ada `prisma migrate status`, introspection, query index, data quality scan, orphan scan, atau PostgreSQL version check.
- Tidak dapat dipastikan apakah seluruh FK/constraint telah diterapkan di database yang aktif atau apakah data historis sudah memakai model legacy.
- Jangan menjalankan `db push`, migrate, seed, atau drop selama tahap audit.

## Rekomendasi untuk tahap implementasi (belum dilakukan)

1. Petakan call-site dan tabel produksi untuk dua generasi scoring dan payment/order.
2. Putuskan canonical registration/scoring/payment/order model dengan rencana backfill dan rollback yang disetujui.
3. Rancang ledger keuangan immutable yang memisahkan gross, fee, refunds, net serta idempotency/reference provider.
4. Tambahkan audit reason/final submission state sebagai perubahan terencana dengan constraint dan migration review.
5. Definisikan policy cascade/soft-delete untuk User/Event dan uji terhadap backup database.
6. Tambahkan database-level invariant yang dapat diterapkan tanpa menyimpan permission/category sebagai string bebas.

