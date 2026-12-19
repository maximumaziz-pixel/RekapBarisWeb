# Stage 2A — Verifikasi Sentralisasi Autentikasi Express

## 1. Ringkasan perubahan yang terverifikasi

Pemeriksaan dilakukan terhadap working tree saat ini, bukan hanya laporan implementasi sebelumnya. Login, sesi server-side, logout, reset password, dan Google OAuth memakai endpoint Express. Next.js tidak memiliki callsite runtime NextAuth atau query User untuk autentikasi. Pemeriksaan dilakukan secara statis dan melalui tes unit/build; tidak ada staging/provider atau database yang dipakai untuk pengujian autentikasi end-to-end.

Satu regresi otorisasi ditemukan dan diperbaiki: kebijakan NextAuth lama mensyaratkan akun selain role peserta/penyelenggara/staf memiliki `status=ACTIVE`, `isVerified=true`, `isApproved=true`, dan `approvalStatus=APPROVED`. Login/sesi Express sebelumnya hanya memeriksa `status=ACTIVE` (dan login Juri juga `isVerified`), sehingga akun dengan status persetujuan yang belum lengkap dapat memperoleh atau mempertahankan sesi. Kebijakan sebelumnya kini diterapkan di Express melalui `backend/account-auth-policy.cjs`, dipakai pada login, pemeriksaan sesi dan callback Google. Cookie/JWT tidak diubah.

## 2. File yang berubah selama implementasi dan revisi

Perubahan Tahap 2A yang teridentifikasi dari implementasi dan revisi:

- **Dihapus:** `auth.ts`, `lib/participant-api.ts`, `app/api/auth/[...nextauth]/route.ts`.
- **Ditambahkan:** `app/api/auth/[...authPath]/route.ts`, `lib/express-auth.ts`, `utils/express-auth-proxy.js`, `utils/express-auth-client.js`, `backend/account-auth-policy.cjs`, `tests/express-auth-proxy.test.mjs`, `tests/account-auth-policy.test.cjs`, dan laporan implementasi/verifikasi.
- **Dialihkan atau diperbarui:** `app/login/page.jsx`, `app/page.jsx`, `app/HomePageClient.jsx`, `app/auth/redirect/page.jsx`, `app/dashboard/page.jsx`, `app/juri/dashboard/page.jsx`, `app/juri/layout.jsx`, `app/peserta/layout.jsx`, `app/peserta/profile/page.jsx`, `app/events/[eventId]/register/page.jsx`, `app/api/participant/events/[eventId]/register/route.ts`, `app/api/participant/registrations/[registrationId]/voice-notes/route.ts`, `app/api/participant/voice-notes/[noteId]/audio/route.ts`, `src/components/ResponsivePortalShell.jsx`, `backend/server.cjs`, dan `package.json`.
- BFF multipart yang telah ada di `app/api/participant/register/route.ts` dipertahankan dan tidak diubah sebagai bagian revisi verifikasi ini.

Working tree sudah berisi perubahan lain yang tidak terkait dan beberapa file di atas memang telah memiliki perubahan lokal sebelumnya. Daftar ini menunjukkan file dalam alur autentikasi yang disentuh; tidak menyatakan seluruh diff file tersebut berasal dari tahap ini. Tidak ada perubahan dashboard bisnis atau domain lain yang dilakukan dalam revisi ini.

## 3. Matriks alur autentikasi

| Alur | Implementasi yang diperiksa | Hasil |
|---|---|---|
| Login kredensial | `app/login/page.jsx` mengirim `POST /api/auth/login`; Express memeriksa password/status lalu menerbitkan `rb_session`. Jalur BFF meneruskan body/cookie; production Nginx memiliki exact location langsung ke Express. | **Terverifikasi statis dan unit proxy.** Login dengan database tidak diuji. |
| Logout | UI mengirim `POST /api/auth/logout`; Express menghapus cookie pada path `/`. | **Terverifikasi pada kode.** JWT stateless tidak masuk daftar pencabutan; salinan token yang telah dicuri masih berlaku sampai kedaluwarsa atau ditolak melalui `authVersion`/status. Ini sama dengan mekanisme backend yang ada. |
| Sesi/current user | `lib/express-auth.ts` mengirim cookie request ke `GET /api/auth/me`; Express memeriksa JWT, issuer, pengguna terkini, status/approval, serta `authVersion`. Respons 401 menjadi sesi tidak ada; status lain yang gagal tidak menjadi akses sukses. | **Terverifikasi statis.** Tidak ada pengujian token/session hidup dari staging. |
| Sesi lama dan baru | Nama cookie, issuer, algoritme/format JWT, masa berlaku, dan `ver` tidak diubah; tes shared-session menguji kompatibilitas format lama dan token Express. | **Kompatibilitas format diuji; sesi production belum dibuktikan.** |
| Google OAuth | Tombol Next membuka `/api/auth/google`. Express membuat state/PKCE dan cookie OAuth, provider kembali ke callback yang dikonfigurasi, lalu Express menerbitkan `rb_session`. Proxy mempertahankan `Location`, status, dan seluruh `Set-Cookie`. | **Belum terverifikasi end-to-end.** Provider/callback live tidak diuji. |
| Forgot/reset password | UI mengirim `{ phone }`, lalu `{ token, password }` ke endpoint Express. Reset menggunakan mekanisme Express yang menaikkan `authVersion`. | **Kontrak kode cocok; pengiriman WhatsApp dan reset database tidak diuji.** |
| Registrasi | Form Next meneruskan multipart melalui `app/api/participant/register/route.ts` ke `POST /api/participant/register`. Endpoint membuat akun di Express; endpoint ini tidak menerbitkan sesi pada implementasi yang diperiksa. | **Jalur kode teridentifikasi; pembuatan akun tidak diuji.** |

Proxy di `utils/express-auth-proxy.js` menggunakan allowlist method/path, meneruskan query, cookie, body, dan content type; redirect tidak diikuti otomatis. Status dan body upstream dipertahankan, header lokasi/error retry yang relevan diteruskan, serta beberapa `Set-Cookie` tidak digabung. Kegagalan koneksi menghasilkan 502, tidak memberi sesi fallback. Jalur produksi yang exact-matched Nginx menuju Express tidak melewati BFF; route auth lainnya memakai catch-all Next sebagai relay ke Express.

Callback URI Express berasal dari `GOOGLE_CALLBACK_URL`, atau default `APP_URL + /api/auth/google/callback` (`backend/server.cjs`). `.env.example` tidak mengisi nilai callback maupun kredensial provider. Nginx memiliki route exact untuk Google start dan callback ke Express. Nilai runtime/provider aktual tidak diperiksa atau ditampilkan.

## 4. Matriks otorisasi dan endpoint

| Pengguna/role | Pemeriksaan yang ditemukan | Kesimpulan berbasis kode |
|---|---|---|
| Tanpa autentikasi | `requireAuth` di Express menolak request tanpa/ber-token tidak valid; halaman login/registrasi tetap publik. | API tidak mengandalkan guard UI sebagai otorisasi. Tidak diuji melalui request runtime. |
| Peserta | `/api/auth/me?requiredRole=PARTICIPANT` memakai `requireParticipantProfile`; endpoint pendaftaran event dan voice note memeriksa role/verifikasi di Express. Voice note dikaitkan dengan `registration.userId=req.user.id`; endpoint audio juga memfilter kepemilikan pendaftaran. | Perubahan menghapus guard Next hanya setelah validasi backend ditambahkan. Pembatasan lintas-peserta terkonfirmasi pada query yang diperiksa. |
| Juri | `/api/auth/me?requiredRole=DEWAN_JURI` harus role Juri; kebijakan sesi juga memerlukan status aktif dan approval lengkap. Scoring memanggil `assertApprovedJudge` dan mengambil konteks berdasarkan `judgeId`/penugasan. | Kelayakan penilaian tetap diputus Express. Tidak diuji dengan akun/assignment nyata. |
| Organizer/staf event | Helper Express memeriksa role, event owner, atau `EventStaffAccess` dan permission sesuai endpoint. | Tidak ada pemilihan role Next yang memberikan akses API. Owner/resource checks berada di Express. |
| Admin/Super Admin | Endpoint Express memakai `requireStaff`, `requireAdmin`, dan pemeriksaan `isSuperAdminUser` pada operasi khusus. | Pemeriksaan tidak dipindahkan ke UI Next. Tidak ada uji runtime per akun. |
| Role lain / role tidak dikenal | `requireAuth` hanya menerima akun yang memenuhi kebijakan status/approval; endpoint bisnis memiliki middleware role masing-masing. | Perlu pengujian integrasi role penuh di staging. |

Halaman/layout Next yang sebelumnya memakai `auth()` dan kini memakai sesi Express: `/dashboard`, `/juri/dashboard`, layout Juri dan Peserta, `/auth/redirect`, dan redirect pendaftaran event. Pemilihan dashboard berdasarkan role masih merupakan routing/presentasi UI; bukan pengganti otorisasi endpoint.

## 5. Sisa NextAuth dan Prisma auth

- Pencarian `app/`, `src/`, `lib/`, `utils/`, dan `types/` tidak menemukan pemanggil aktif `auth()`, `signIn()`, `signOut()`, `useSession()`, `SessionProvider`, `PrismaAdapter`, atau query Prisma User untuk autentikasi.
- `next-auth`, `@auth/prisma-adapter`, `types/next-auth.d.ts`, variabel contoh di `.env.example`/README, referensi `NEXTAUTH_URL` di `scripts/next-dev-launcher.cjs`, test helper shared-session, serta dokumentasi audit lama masih ada. Tidak ada pemanggil auth NextAuth dalam runtime yang diperiksa; residu ini belum dihapus karena dependency/dokumentasi tidak perlu dibersihkan untuk cutover dan belum semua penggunaan tooling/dokumen dibuktikan tidak diperlukan.
- Next tetap mempunyai `lib/prisma.ts`; pemakaian langsung yang ditemukan di `app/` adalah handler webhook pembayaran. Itu bukan query autentikasi dan tidak diubah pada audit ini.

## 6. Hasil pengujian aktual

| Perintah/pemeriksaan | Hasil |
|---|---|
| `node --test tests/account-auth-policy.test.cjs tests/express-auth-proxy.test.mjs tests/shared-session-token.test.mjs tests/judge-score-submissions.test.cjs` | **18 lulus, 0 gagal**. Memeriksa kebijakan status/approval akun, forwarding cookie/body, redirect/`Set-Cookie`, batas proxy, format sesi, serta aturan approval penilaian Juri. |
| `npm run test:auth` | **62 lulus, 0 gagal**. Termasuk tes kebijakan akun tambahan. |
| `npm run typecheck` | **Lulus**. |
| `npm run build:next` | **Lulus**; kompilasi, validasi TypeScript, dan route generation selesai. |
| `git diff --check` | **Lulus**; tidak ada whitespace error. |
| Pencarian pemanggil NextAuth/Prisma auth di source | **Tidak ditemukan pemanggil runtime.** Residu dependency, tipe dan dokumentasi dicatat di atas. |

Tes unit tidak membuktikan login aktual, status/role database, `authVersion` pada sesi hidup, cookie browser production, OAuth provider, atau isolasi resource melalui deployment.

## 7. Masalah ditemukan dan perbaikan

1. **Regresi eligibility/approval akun.** Kebijakan NextAuth lama membedakan role yang tidak perlu approval akun dari role yang memerlukan `isVerified`, `isApproved`, dan `approvalStatus=APPROVED`, selain `status=ACTIVE` dan penolakan status approval `REJECTED`. Express awal di laporan implementasi lebih longgar pada login dan `requireAuth`. Ditambahkan `isAccountActiveForSession` dan dipakai pada login, pemeriksaan semua sesi Express, serta callback Google. Tes baru mencakup role tanpa approval, role yang approval-gated, status tidak aktif, nilai approval pending/rejected, dan Admin.
2. **Pemetaan pesan login** kini menampilkan pesan verifikasi untuk akun yang belum disetujui; tidak mengubah keputusan akses.
3. Tidak ditemukan bukti bahwa sesi dapat diterbitkan ketika Express tidak tersedia atau bahwa halaman memberi akses melalui fallback.

Tidak ditemukan kebutuhan perubahan dashboard bisnis; tidak ada perubahan domain dashboard pada revisi.

## 8. Risiko dan blocker eksternal

- Tidak ada staging/provider Google yang diuji; callback aktual Google, domain `APP_URL`, path cookie di browser, pembatalan, dan pertukaran token belum dibuktikan end-to-end.
- Sesi aktif production tidak diperiksa. Tes shared-session membuktikan kompatibilitas token format dengan secret uji, bukan secret atau cookie pengguna production.
- Tidak ada integration test database untuk login gagal/berhasil, seluruh status dan role, registrasi, forgot/reset, sesi lama/baru, atau perubahan `authVersion`.
- Logout menghapus cookie browser tetapi tidak mencabut token JWT stateless yang telah tersalin. Tidak ada mekanisme revocation server-side yang ditemukan; mengubahnya memerlukan desain tersendiri dan tidak dilakukan.
- Deploy Nginx dan konfigurasi runtime tidak diubah. Jalur exact Nginx auth diketahui dari file lokal; konfigurasi callback dan deployment live belum dibuktikan.

## 9. Dampak terhadap database, cookie, token, dan akun

Tidak ada koneksi atau operasi database, migration, seed, perubahan akun, password, role, assignment, kredensial, secret, maupun deployment. Kebijakan eligibility tambahan berjalan saat autentikasi; tidak mengubah data pengguna.

Nama cookie `rb_session`, issuer `rekapbaris.com`, struktur JWT, `authVersion`, dan masa berlaku token Express tetap sama. Perubahan policy hanya membuat Express menolak akun yang sebelumnya sudah ditolak oleh pemeriksaan NextAuth lama. Tidak ada invalidasi atau logout massal.

## 10. Rekomendasi langkah berikutnya

1. Uji di staging dengan akun uji untuk setiap role/status, termasuk akun aktif Juri yang approval-nya pending/rejected; pastikan login, `/api/auth/me`, dashboard, scoring, serta `authVersion` konsisten.
2. Uji Google OAuth memakai callback URI provider yang benar-benar terdaftar dan domain deployment yang sama; verifikasi state cookie dan seluruh redirect/cookie pada browser.
3. Uji logout, reset password dan registrasi end-to-end tanpa memakai database produksi.
4. Setelah tahap verifikasi disetujui, bersihkan dependency/tipenya NextAuth hanya dalam perubahan terpisah setelah memastikan tidak dipakai tooling lain.
5. Jangan memulai migrasi dashboard sebelum hasil verifikasi ini ditinjau dan blocker staging diselesaikan.

## Status

**PARTIALLY VERIFIED**
