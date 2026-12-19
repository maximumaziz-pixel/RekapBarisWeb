# Implementasi Pemusatan Autentikasi ke Express

## Ringkasan

Next.js kini meneruskan autentikasi ke Express. UI Next tidak lagi memverifikasi password, membaca User melalui Prisma, atau memutuskan kelayakan akun. Express tetap memvalidasi sesi, status, role, dan `authVersion`. Tidak ada perubahan schema, kredensial, konfigurasi deployment, atau data database.

## 1. File yang diubah

- `auth.ts` dan `lib/participant-api.ts` dihapus setelah seluruh pemanggil dialihkan.
- `app/api/auth/[...nextauth]/route.ts` diganti dengan BFF terbatas di `app/api/auth/[...authPath]/route.ts`.
- Ditambahkan `lib/express-auth.ts`, `utils/express-auth-proxy.js`, `utils/express-auth-client.js`, dan `tests/express-auth-proxy.test.mjs`.
- Login, reset password, logout, callback redirect, route dashboard, dan layout Juri/Peserta dialihkan: `app/login/page.jsx`, `app/page.jsx`, `app/HomePageClient.jsx`, `app/auth/redirect/page.jsx`, `app/dashboard/page.jsx`, `app/juri/dashboard/page.jsx`, `app/juri/layout.jsx`, `app/peserta/layout.jsx`, `app/peserta/profile/page.jsx`, serta `app/events/[eventId]/register/page.jsx`.
- Guard Next yang sebelumnya melindungi API peserta dihapus dari `app/api/participant/events/[eventId]/register/route.ts`, `app/api/participant/registrations/[registrationId]/voice-notes/route.ts`, dan `app/api/participant/voice-notes/[noteId]/audio/route.ts`; pemeriksaan terkait dipindahkan ke Express.
- Tombol logout portal dipindahkan ke Express di `src/components/ResponsivePortalShell.jsx`.
- BFF proxy peserta yang sudah ada, termasuk `app/api/participant/register/route.ts`, dipertahankan.

## 2. Alur sebelum dan sesudah

**Sebelum:** `auth.ts` memakai Prisma Adapter dan mengakses User untuk autentikasi Credentials/Google; halaman dan komponen memakai `auth()`, `signIn()`, atau `signOut()`. Sebagian endpoint peserta juga memeriksa role/status di Next.

**Sesudah:** login, logout, reset password, dan Google OAuth diteruskan ke endpoint Express. Endpoint BFF mengizinkan hanya jalur/metode autentikasi yang dikenal dan meneruskan body/cookie. Untuk Google OAuth, proxy mempertahankan redirect manual, header `Location`, dan semua header `Set-Cookie`. Pemeriksaan sesi server-side memanggil `/api/auth/me` milik Express dengan cookie browser.

UI login menggunakan `POST /api/auth/login`; permintaan lupa password kini mengirim kontrak Express `{ phone }`; form reset mengirim `{ token, password }`. Callback Google Express yang kembali ke `/?auth=...` kini ditangani, dan tautan reset dari Express yang kembali dengan `resetToken` diarahkan ke form reset Next.

Endpoint sumber kebenaran tetap di `backend/server.cjs`: login `POST /api/auth/login` (baris 691), sesi `GET /api/auth/me` (925), logout (920), forgot/reset password (736, 773), serta Google OAuth dan callback (802, 841). Cookie/JWT diterbitkan dan diperiksa oleh fungsi Express `signIn`/`requireAuth` (312, 323). Pemeriksaan role peserta/verifikasi dan middleware upload pendaftaran ada pada baris 1056, 1065, dan 3364; endpoint voice note peserta ada pada baris 2459 dan 2490.

## 3. Callsite NextAuth

Callsite runtime `auth()`, `signIn()`, `signOut()`, dan `useSession()` sudah dialihkan; pencarian source `app/`, `src/`, dan `lib/` tidak menemukan pemanggil NextAuth aktif.

Role dari sesi Express masih dipakai untuk memilih tujuan/navigasi UI, bukan sebagai otoritas izin. Layout Juri/Peserta meminta validasi role/verifikasi dari Express melalui `GET /api/auth/me?requiredRole=...`; API bisnis tetap menjadi penentu izin resource.

`types/next-auth.d.ts`, dependency `next-auth`/`@auth/prisma-adapter`, dan beberapa dokumentasi lama masih menyebut NextAuth, tetapi tidak dipakai oleh callsite runtime. Dependency dan deklarasi tipe sengaja belum dihapus dalam tahap ini.

## 4. Cookie dan sesi

Kontrak Express tidak diubah:

- Cookie tetap bernama `rb_session`.
- Express tetap menandatangani JWT dengan issuer `rekapbaris.com`, masa berlaku tujuh hari, dan claim `ver` yang bersumber dari `authVersion` (`backend/server.cjs`, fungsi `signIn` dan `requireAuth`).
- Validasi sesi Express tetap memuat User terkini dan menolak akun yang tidak `ACTIVE` atau `authVersion` yang tidak cocok.
- Tidak ada perubahan pada secret, hash password, akun, atau sesi aktif; tidak ada logout massal.

Tes `shared-session-token.test.mjs` memeriksa kompatibilitas format token dan verifikasi issuer/signature. Ini **bukan** pemeriksaan cookie atau sesi aktif dari production.

## 5. Pengujian dan hasil

- `node --test tests/express-auth-proxy.test.mjs tests/shared-session-token.test.mjs` — **6 lulus**, mencakup forwarding login/cookie, redirect Google dan beberapa `Set-Cookie`, penolakan jalur/metode yang tidak diizinkan, serta kontrak token bersama.
- `npm run test:auth` — **59 lulus**.
- `npm run typecheck` — **lulus**.
- `npm run build:next` — **lulus**, termasuk kompilasi, validasi TypeScript, dan pembuatan route.
- `git diff --check` — tidak menemukan whitespace error.

Build awal menemukan validator route lama di cache `.next/dev` yang masih menunjuk nama route NextAuth sebelumnya. Hanya file validator hasil-generate yang kedaluwarsa itu dihapus; setelah itu typecheck dan build lulus.

Belum ada pengujian request autentikasi yang terhubung ke database pengujian untuk skenario login berhasil/gagal, logout/session, seluruh status akun dan role, registrasi/reset, atau `authVersion` pada sesi aktif. Tidak ada database yang diakses atau diubah selama implementasi.

## 6. Risiko dan blocker

- Kredensial Google dan URL callback provider production tidak diverifikasi atau diuji dengan provider sungguhan. Implementasi memakai alur OAuth Express yang sudah ada tanpa mengubah kontraknya; keberhasilan callback production masih perlu diuji di staging.
- Kompatibilitas sesi production belum dibuktikan terhadap cookie pengguna yang sedang aktif. Tes yang lulus hanya memverifikasi format shared JWT dari helper dan Express verifier.
- Integrasi login, logout, reset-password, pemeriksaan status akun, dan role memerlukan pengujian end-to-end dengan database **pengujian/staging**, bukan database produksi.
- Nginx saat ini memiliki route autentikasi eksplisit yang meneruskan endpoint tertentu langsung ke Express. Konfigurasi deployment tidak diubah; jalur tersebut harus tetap dicocokkan dengan host/callback provider ketika staging.
- Dependensi dan deklarasi tipe NextAuth masih ada sebagai residu cleanup. Tidak ada pemanggil runtime NextAuth yang tersisa.

## 7. Dampak data dan langkah berikutnya

Tidak ada operasi database, migration, seed, perubahan akun, penghapusan data, atau perubahan kredensial yang dilakukan. Password hash, identitas Super Admin, role, assignment, cookie name, issuer, dan `authVersion` Express dipertahankan.

Sebelum menyatakan cutover production aman:

1. Uji login/logout, sesi lama dan baru, status `ACTIVE`/`PENDING`/`REJECTED`, semua role, Super Admin, dan `authVersion` pada staging.
2. Uji registrasi, forgot/reset password, Google OAuth termasuk callback dan pembatalan, serta cookie di jalur Nginx yang digunakan.
3. Pastikan route API bisnis menolak akses lintas role dan akses resource yang bukan milik pengguna.
4. Setelah seluruh pengujian dan kompatibilitas production disetujui, bersihkan dependency/konfigurasi NextAuth yang tersisa dalam perubahan terpisah.

## Status

**PARTIALLY COMPLETED**
