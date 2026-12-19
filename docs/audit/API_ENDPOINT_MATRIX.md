# API Endpoint Matrix

## Status, sumber, dan batas interpretasi

Inventaris berikut mencakup **119 deklarasi `app.get/post/put/patch/delete` di `backend/server.cjs`** (termasuk health dan wildcard fallback), ditambah handler Next API yang ditemukan. Ekstraksi statis route tidak membuktikan endpoint terpanggil, deployed, atau lulus uji. File route/controller di root `routes/` dan `controllers/` tidak ditemukan di import aktif `server.js`/`backend/server.cjs`; endpoint di sana ditandai **dormant/legacy (indikasi statis)**, bukan kerentanan live.

### Policy middleware Express

| Kode | Middleware/guard | Akses yang ditentukan kode |
|---|---|---|
| P0 | Tanpa middleware auth yang tampak | Public atau internal; cek handler dan network boundary. |
| AUTH | `requireAuth` | Sesi JWT Express aktif; role/resource check dapat tetap berada di handler. |
| STAFF | `requireAuth, requireStaff` | `ADMIN`, `TEAM`, atau `TIM_REKAP`; bukan hanya Admin/Super Admin target. |
| OWNER-STAFF | `requireAuth, requireStaffOrOwnedEvent` | STAFF; Organizer owner; Panitia `EVENT_STAFF` dengan `score-edit`, kecuali ranking memerlukan `leaderboard`. Ada pengecualian larangan pada konfigurasi/publication/lock di helper. |
| OWNER-ADMIN | `requireAuth, requireAdminOrOwnedEvent` | Literal `ADMIN` atau pemilik Organizer; saat ini dipakai ticket config dan mengizinkan Organizer mengubah harga. |
| EVENT-OWNER | `requireAuth, requireEventOwnerOrAdmin` | Literal Admin atau Organizer pemilik event. |
| CUSTOM | `requireAuth` atau middleware terbatas; handler memeriksa role/ownership/permission sendiri | Jangan anggap aman tanpa pemeriksaan body handler. |
| LIMIT | Rate limiter/cache/public middleware sesuai deklarasi | Tidak memberi authorization. |

Validasi input umumnya berada dalam handler (sering memakai Zod `parse`), bukan middleware route. Kolom validasi pada matrix menjelaskan bukti yang dapat disimpulkan dari route declaration; validasi per payload harus diverifikasi saat implementation review/test.

## Express routes

| Method dan path | File:baris | Middleware / akses | Fungsi dan validasi / status integrasi |
|---|---|---|---|
| `GET /api/health` | [backend/server.cjs:451](../../backend/server.cjs#L451) | P0 | Health response; runtime dependency check belum dipastikan. |
| `POST /api/internal/scoring/updated` | [backend/server.cjs:456](../../backend/server.cjs#L456) | CUSTOM bearer-token check | Internal scoring update/broadcast; membandingkan bearer token dengan `SCORING_INTERNAL_TOKEN` atau JWT secret secara constant-time. Eksposur runtime dan rotasi token belum diverifikasi. |
| `POST /api/auth/register` | [backend/server.cjs:496](../../backend/server.cjs#L496) | LIMIT | Register; schema role/password dan rate limiter di handler/middleware. |
| `POST /api/auth/login` | [backend/server.cjs:559](../../backend/server.cjs#L559) | LIMIT | Login dengan IP/attempt limit dan payload validation. |
| `POST /api/auth/forgot-password` | [backend/server.cjs:604](../../backend/server.cjs#L604) | LIMIT | Reset request via WhatsApp; generic response, throttle. |
| `POST /api/auth/reset-password` | [backend/server.cjs:641](../../backend/server.cjs#L641) | LIMIT | Reset token/password; hash token, expiry, authVersion increment. |
| `GET /api/auth/google` | [backend/server.cjs:670](../../backend/server.cjs#L670) | LIMIT | OAuth start; provider configuration runtime-dependent. |
| `GET /api/auth/google/callback` | [backend/server.cjs:709](../../backend/server.cjs#L709) | LIMIT | OAuth callback; provider verification runtime-dependent. |
| `POST /api/auth/logout` | [backend/server.cjs:788](../../backend/server.cjs#L788) | P0 | Clears Express cookie. |
| `GET /api/auth/me` | [backend/server.cjs:793](../../backend/server.cjs#L793) | AUTH | Current authenticated user. |
| `GET /api/organizer/events/:eventId/staff` | [backend/server.cjs:794](../../backend/server.cjs#L794) | EVENT-OWNER | List event staff. |
| `POST /api/organizer/events/:eventId/staff` | [backend/server.cjs:808](../../backend/server.cjs#L808) | EVENT-OWNER | Add event staff/access; payload checks in handler. |
| `PATCH /api/organizer/events/:eventId/staff/:accessId` | [backend/server.cjs:852](../../backend/server.cjs#L852) | EVENT-OWNER | Update staff access/permissions. |
| `DELETE /api/organizer/events/:eventId/staff/:accessId` | [backend/server.cjs:869](../../backend/server.cjs#L869) | EVENT-OWNER | Revoke event staff access. |
| `GET /api/event-staff/dashboard` | [backend/server.cjs:877](../../backend/server.cjs#L877) | AUTH + handler | Staff event assignment/dashboard; handler must enforce role/active access. |
| `GET /api/profile` | [backend/server.cjs:899](../../backend/server.cjs#L899) | AUTH | Current profile. |
| `GET /api/dashboard` | [backend/server.cjs:1562](../../backend/server.cjs#L1562) | AUTH + handler | Role-specific dashboard payload; Juri and participant scopes are filtered in Express. |
| `GET /api/juri/scoring/:eventId/:participantId` | [backend/server.cjs:2098](../../backend/server.cjs#L2098) | AUTH + handler | Read assigned score entry; event/category assignment check resides in handler. |
| `GET /api/juri/voice-notes/:noteId/audio` | [backend/server.cjs:2203](../../backend/server.cjs#L2203) | AUTH + handler | Read judge audio; ownership/assignment and expiry check required. |
| `POST /api/juri/scoring/:eventId/:participantId` | [backend/server.cjs:2427](../../backend/server.cjs#L2427) | AUTH + upload + handler | Submit individual Juri score/voice note; Express checks assignment and lock state and writes the submission lifecycle/audit via the retained helper. |
| `GET /api/participant/registrations/:registrationId/voice-notes` | [backend/server.cjs:2431](../../backend/server.cjs#L2431) | AUTH + handler | Participant registration voice notes; verify registration ownership. |
| `GET /api/participant/voice-notes/:noteId/audio` | [backend/server.cjs:2461](../../backend/server.cjs#L2461) | AUTH + handler | Read audio; verify participant/resource relationship. |
| `GET /api/events` | [backend/server.cjs:1861](../../backend/server.cjs#L1861) | LIMIT/cache | Public event directory. |
| `GET /api/events/:id` | [backend/server.cjs:1927](../../backend/server.cjs#L1927) | LIMIT/cache | Public event detail. |
| `POST /api/events` | [backend/server.cjs:2100](../../backend/server.cjs#L2100) | AUTH + handler | Create event; handler checks allowed role/data. |
| `PATCH /api/events/:id` | [backend/server.cjs:2159](../../backend/server.cjs#L2159) | AUTH + handler | Update event; handler must verify owner/staff; payload includes event/scoring details. |
| `PUT /api/events/:id/poster` | [backend/server.cjs:2316](../../backend/server.cjs#L2316) | AUTH + MIME/upload + handler | Upload poster; allowed role and event ownership checked in handler. |
| `POST /api/admin/products/image` | [backend/server.cjs:2343](../../backend/server.cjs#L2343) | STAFF + MIME/upload | Admin/staff product image upload. |
| `PATCH /api/profile` | [backend/server.cjs:2357](../../backend/server.cjs#L2357) | AUTH | Update own profile; input/uniqueness logic in handler. |
| `POST /api/profile/photo` | [backend/server.cjs:2384](../../backend/server.cjs#L2384) | AUTH + MIME/upload | Upload profile image; verify actual file bytes/storage behavior. |
| `POST /api/events/:id/register` | [backend/server.cjs:2433](../../backend/server.cjs#L2433) | AUTH + LIMIT + upload | Submit registration and files; user/event validation in handler. |
| `GET /api/events/:eventId/participants/:registrationId/logo` | [backend/server.cjs:2687](../../backend/server.cjs#L2687) | LIMIT + handler | Read participant logo; public release policy needs review. |
| `POST /api/participant/registrations/:registrationId/roster` | [backend/server.cjs:2718](../../backend/server.cjs#L2718) | AUTH + upload + handler | Update roster; ownership check required. |
| `GET /api/participant/registrations/:registrationId/file/:kind` | [backend/server.cjs:2911](../../backend/server.cjs#L2911) | AUTH + handler | Read private registration file; check ownership/kind allowlist. |
| `GET /api/participant/roster/:memberId/photo` | [backend/server.cjs:2937](../../backend/server.cjs#L2937) | AUTH + handler | Read roster photo; check registration ownership. |
| `GET /api/registrations/:id/payment-proof` | [backend/server.cjs:2961](../../backend/server.cjs#L2961) | AUTH + handler | Read payment proof; check event ownership/admin/participant policy. |
| `GET /api/catalog` | [backend/server.cjs:3075](../../backend/server.cjs#L3075) | LIMIT | Public platform catalog. |
| `GET /api/merch` | [backend/server.cjs:3084](../../backend/server.cjs#L3084) | LIMIT | Public merchandise listing. |
| `GET /api/merch/orders/mine` | [backend/server.cjs:3093](../../backend/server.cjs#L3093) | AUTH | Current user's merch orders. |
| `POST /api/merch/orders` | [backend/server.cjs:3103](../../backend/server.cjs#L3103) | AUTH | Create merch order; validate stock/price server-side. |
| `POST /api/payments/ticket` | [backend/server.cjs:3443](../../backend/server.cjs#L3443) | LIMIT | Public ticket checkout; amount calculation in `createPayment`. |
| `POST /api/payments/vote` | [backend/server.cjs:3444](../../backend/server.cjs#L3444) | LIMIT | Public voting checkout; server-side price/limits. |
| `POST /api/payments/merch` | [backend/server.cjs:3445](../../backend/server.cjs#L3445) | AUTH | Merch checkout. |
| `GET /api/payments/:id` | [backend/server.cjs:3447](../../backend/server.cjs#L3447) | AUTH + owner query | Payment is queried by both payment ID and current user ID. |
| `GET /api/tickets/:ticketCode/qr` | [backend/server.cjs:3461](../../backend/server.cjs#L3461) | LIMIT | Public QR image by code; code entropy/cache/revocation need runtime review. |
| `POST /api/scan/search` | [backend/server.cjs:3484](../../backend/server.cjs#L3484) | AUTH + handler | Search/check-in support; handler allows staff, Organizer and event staff under conditions. |
| `POST /api/scan/re-registration` | [backend/server.cjs:3571](../../backend/server.cjs#L3571) | AUTH + handler | Scan participant re-registration; verifies scanner permission. |
| `POST /api/scan/ticket` | [backend/server.cjs:3631](../../backend/server.cjs#L3631) | AUTH + handler | Ticket scan; staff or `ticket-scanner` required by handler. |
| `POST /api/public/ticket-payments/:id/receipt` | [backend/server.cjs:3688](../../backend/server.cjs#L3688) | LIMIT + handler | Public receipt/confirmation action; validate one-time/idempotent token semantics. |
| `POST /api/payments/midtrans/notification` | [backend/server.cjs:4722](../../backend/server.cjs#L4722) | P0 + signature check | Active Express Midtrans notification; validates signature and amount and updates the `Payment` model. README documents this callback URL; provider configuration was not inspected. |
| `GET /api/admin/summary` | [backend/server.cjs:3990](../../backend/server.cjs#L3990) | STAFF | Platform-wide summary; confirm `TEAM`/`TIM_REKAP` are authorized for global aggregates. |
| `GET /api/results` | [backend/server.cjs:4146](../../backend/server.cjs#L4146) | LIMIT/cache | Public results/leaderboard; publication controls in handler. |
| `PATCH /api/admin/scoring/:eventId/publication` | [backend/server.cjs:4268](../../backend/server.cjs#L4268) | OWNER-STAFF | Publish results; helper explicitly denies event staff for publication. |
| `PATCH /api/admin/scoring/:eventId/tiers/:tierId/lock` | [backend/server.cjs:4306](../../backend/server.cjs#L4306) | OWNER-STAFF | Lock/unlock tier; event staff excluded by helper. |
| `GET /api/admin/scoring/:eventId` | [backend/server.cjs:4332](../../backend/server.cjs#L4332) | OWNER-STAFF | Scoring event/config summary; Organizer own event and scoring Panitia may enter. |
| `GET /api/admin/scoring/:eventId/audit` | [backend/server.cjs:4359](../../backend/server.cjs#L4359) | OWNER-STAFF | Scoring audit records; role and event scope inherited from helper. |
| `POST /api/admin/scoring/:eventId/participants` | [backend/server.cjs:4385](../../backend/server.cjs#L4385) | STAFF | Create/add scoring participant data. |
| `POST /api/admin/scoring/:eventId/upload` | [backend/server.cjs:4427](../../backend/server.cjs#L4427) | OWNER-STAFF | Upload/import scoring data; helper can grant score-edit staff/Organizer owner. |
| `GET /api/admin/scoring-formats` | [backend/server.cjs:4672](../../backend/server.cjs#L4672) | STAFF | List global scoring formats. |
| `GET /api/admin/events/:eventId/judge-assignments` | [backend/server.cjs:4803](../../backend/server.cjs#L4803) | STAFF | Read Juri assignments. |
| `PUT /api/admin/events/:eventId/judge-assignments` | [backend/server.cjs:4842](../../backend/server.cjs#L4842) | STAFF | Replace/update assignments and categories; Organizer excluded by middleware. |
| `POST /api/admin/assign-judge` | [backend/server.cjs:4910](../../backend/server.cjs#L4910) | STAFF | Assign Juri; validate judge and event/category. |
| `POST /api/admin/scoring-formats` | [backend/server.cjs:4964](../../backend/server.cjs#L4964) | STAFF | Create scoring format. |
| `PUT /api/admin/scoring-formats/:formatId` | [backend/server.cjs:4980](../../backend/server.cjs#L4980) | STAFF | Update format. |
| `DELETE /api/admin/scoring-formats/:formatId` | [backend/server.cjs:4996](../../backend/server.cjs#L4996) | STAFF | Delete format; linked events behavior must be checked. |
| `PATCH /api/admin/scoring/:eventId/tiers` | [backend/server.cjs:5013](../../backend/server.cjs#L5013) | STAFF | Configure event tiers (not owner-scoped Organizer route). |
| `PATCH /api/admin/scoring/:eventId/participants/:registrationId/tier` | [backend/server.cjs:5073](../../backend/server.cjs#L5073) | OWNER-STAFF | Update participant tier; staff permission resolves to `score-edit`, not `participant-config`. |
| `PATCH /api/admin/scoring/:eventId/participants/:registrationId/grand-final` | [backend/server.cjs:5107](../../backend/server.cjs#L5107) | OWNER-STAFF | Update Grand Final assignment; same broad permission issue. |
| `PATCH /api/admin/scoring/:eventId/participants/:registrationId/number` | [backend/server.cjs:5137](../../backend/server.cjs#L5137) | OWNER-STAFF | Update participant number; same broad permission issue. |
| `POST /api/admin/scoring-formats/apply` | [backend/server.cjs:5180](../../backend/server.cjs#L5180) | STAFF | Apply global format to event. |
| `PATCH /api/admin/scoring/:eventId/settings` | [backend/server.cjs:5316](../../backend/server.cjs#L5316) | STAFF | Update scoring settings; no Organizer/Panitia via middleware. |
| `POST /api/events/:eventId/scores` | [backend/server.cjs:5342](../../backend/server.cjs#L5342) | AUTH + handler | Handler allows staff roles and validates event registration/criterion/assignment/lock/value; changes logged. |
| `PUT /api/admin/scoring/:eventId/participants/:registrationId/recap` | [backend/server.cjs:5414](../../backend/server.cjs#L5414) | OWNER-STAFF | Update penalty/time recap; `score-edit` staff or Organizer owner; not a separate correction policy. |
| `GET /api/admin/scoring/:eventId/ranking` | [backend/server.cjs:5494](../../backend/server.cjs#L5494) | OWNER-STAFF | Ranking; event staff must have `leaderboard`. |
| `GET /api/admin/users` | [backend/server.cjs:5500](../../backend/server.cjs#L5500) | STAFF | List users. |
| `POST /api/admin/users` | [backend/server.cjs:5522](../../backend/server.cjs#L5522) | STAFF | Create user; review assignable roles/admin escalation. |
| `GET /api/admin/users/:id/identity-document` | [backend/server.cjs:5566](../../backend/server.cjs#L5566) | STAFF | Sensitive identity document; verify audit/access policy and ownership. |
| `GET /api/admin/users/metrics` | [backend/server.cjs:5586](../../backend/server.cjs#L5586) | STAFF | User metrics. |
| `PATCH /api/admin/users/:id/status` | [backend/server.cjs:5609](../../backend/server.cjs#L5609) | STAFF | Update account status/approval; review admin escalation and audit trail. |
| `DELETE /api/admin/users/:id` | [backend/server.cjs:5654](../../backend/server.cjs#L5654) | AUTH + Super Admin handler guard | Only `isSuperAdminUser`; blocks self-delete and protected target roles/relations. |
| `GET /api/admin/events` | [backend/server.cjs:5706](../../backend/server.cjs#L5706) | AUTH + handler | Staff all events; Organizer query filtered to own events. |
| `PATCH /api/admin/events/:id/status` | [backend/server.cjs:5768](../../backend/server.cjs#L5768) | AUTH + handler | Event status update; handler role policy must be checked per state. |
| `GET /api/admin/events/:id/participants` | [backend/server.cjs:5823](../../backend/server.cjs#L5823) | AUTH + handler | Participant data; handler permits staff/Organizer owner/registration permission. |
| `GET /api/admin/registrations/:id/preview` | [backend/server.cjs:5878](../../backend/server.cjs#L5878) | AUTH + handler | Registration preview; verify owner/staff access. |
| `GET /api/admin/registrations/:id/files/:key` | [backend/server.cjs:5952](../../backend/server.cjs#L5952) | AUTH + handler | Private registration file; verify resource ownership and key allowlist. |
| `GET /api/admin/events/:id/voting-config` | [backend/server.cjs:5999](../../backend/server.cjs#L5999) | OWNER-STAFF | Read voting config; event staff is permission-filtered by helper. |
| `PUT /api/admin/events/:id/voting-config` | [backend/server.cjs:6042](../../backend/server.cjs#L6042) | OWNER-STAFF | Update voting config; helper blocks event staff on voting config path. |
| `GET /api/admin/events/:id/ticket-config` | [backend/server.cjs:6230](../../backend/server.cjs#L6230) | OWNER-STAFF | Read ticket config and summary. |
| `PUT /api/admin/events/:id/ticket-config` | [backend/server.cjs:6286](../../backend/server.cjs#L6286) | OWNER-ADMIN | Update categories/price; Organizer owner is currently allowed to send price. |
| `GET /api/admin/events/:id/summary` | [backend/server.cjs:6395](../../backend/server.cjs#L6395) | STAFF | Returns participant/score/sales aggregates; Organizer owner not allowed by middleware seen. |
| `PATCH /api/admin/registrations/:id/status` | [backend/server.cjs:6464](../../backend/server.cjs#L6464) | AUTH + handler | Staff, Organizer event owner, or Panitia `registrations`; updates status/receipt. |
| `POST /api/organizer/events/:eventId/receipt-assets` | [backend/server.cjs:6548](../../backend/server.cjs#L6548) | EVENT-OWNER + file upload | Upload stamp/signature; owner/admin and MIME/file limits. |
| `GET /api/receipts/verify/:code` | [backend/server.cjs:7432](../../backend/server.cjs#L7432) | LIMIT | Public receipt verification by code; Next verification page consumes this response. |
| `PATCH /api/admin/registrations/:id/re-registration` | [backend/server.cjs:6596](../../backend/server.cjs#L6596) | AUTH + handler | Review re-registration; verify staff/owner/permission. |
| `GET /api/admin/payments` | [backend/server.cjs:6701](../../backend/server.cjs#L6701) | STAFF | Payment details; includes `TEAM`/`TIM_REKAP`, not just Admin/Super Admin. |
| `GET /api/admin/products` | [backend/server.cjs:6710](../../backend/server.cjs#L6710) | STAFF | List products. |
| `GET /api/admin/catalog` | [backend/server.cjs:6731](../../backend/server.cjs#L6731) | STAFF | List catalog entries. |
| `POST /api/admin/catalog` | [backend/server.cjs:6739](../../backend/server.cjs#L6739) | STAFF | Create catalog entry. |
| `PATCH /api/admin/catalog/:id` | [backend/server.cjs:6750](../../backend/server.cjs#L6750) | STAFF | Update catalog entry. |
| `DELETE /api/admin/catalog/:id` | [backend/server.cjs:6762](../../backend/server.cjs#L6762) | STAFF | Delete catalog entry. |
| `GET /api/admin/merch/orders` | [backend/server.cjs:6772](../../backend/server.cjs#L6772) | STAFF | List merch orders. |
| `PATCH /api/admin/merch/orders/:id` | [backend/server.cjs:6786](../../backend/server.cjs#L6786) | STAFF | Update merch order status. |
| `POST /api/admin/products` | [backend/server.cjs:6810](../../backend/server.cjs#L6810) | STAFF | Create product. |
| `PATCH /api/admin/products/:id` | [backend/server.cjs:6827](../../backend/server.cjs#L6827) | STAFF | Update product. |
| `PATCH /api/admin/product-variants/:id` | [backend/server.cjs:6844](../../backend/server.cjs#L6844) | STAFF | Update variant/stock. |
| `GET *` | [backend/server.cjs:6863](../../backend/server.cjs#L6863) | P0 fallback | Serves static assets and Vite SPA fallback; not a business API route. |

## Next.js Route Handlers

All paths below are Next handlers. In the Nginx config reviewed, `/api/auth/*` and `/api/participant/*` are routed to Next (with exact auth routes mapped to Express first). Other `/api/*` paths fall through to Express. These endpoints require explicit routing before the Next handlers can be relied on at the public hostname.

| Method/path | Handler | Auth/permission/validation | Status / caller evidence |
|---|---|---|---|
| `GET /api/auth/[...nextauth]` | [route.ts](../../app/api/auth/%5B...nextauth%5D/route.ts#L1) | NextAuth provider/session logic | Catch-all; Nginx exact legacy auth paths are routed to Express, while other `/api/auth/*` paths route Next. |
| `POST /api/auth/[...nextauth]` | same | NextAuth handlers | As above; dev proxy exact login/register paths instead targets Next, unlike Nginx. |
| `GET /api/account/profile` | [route.ts](../../app/api/account/profile/route.ts) | Thin Next proxy to Express `GET /api/profile` | Called by Juri shell only when requested. |
| `PATCH /api/account/profile` | [route.ts](../../app/api/account/profile/route.ts) | Thin Next proxy to Express `PATCH /api/profile`; Express validates and updates profile | Called by Juri shell; Nginx routes `/api/account/*` to Next. |
| `GET /api/account/profile/photo` | [route.ts](../../app/api/account/profile/photo/route.ts) | Thin Next proxy to Express; Express verifies the authenticated user's current image key before reading the legacy private file | Preserves access to previously stored private profile photos. |
| `POST /api/account/profile/photo` | same | Thin Next proxy to Express `POST /api/profile/photo`; Express validates image and stores the profile image | New uploads use the existing Express `/uploads` storage. |
| `GET /api/juri/score` | [route.ts](../../app/api/juri/score/route.ts) | Thin Next proxy to Express `GET /api/juri/scoring/:eventId/:participantId`; Express verifies judge assignment and scoring scope | UI/API data logic remains in Express. |
| `POST /api/juri/score` | same | Thin Next proxy to Express `POST /api/juri/scoring/:eventId/:participantId`; preserves JSON and voice-note submission requests | Submission validation, persistence, and lock rules remain in Express. |
| `GET /api/juri/voice-notes/:noteId/audio` | [route.ts](../../app/api/juri/voice-notes/%5BnoteId%5D/audio/route.ts) | Thin proxy to Express; Express verifies judge ownership/assignment and streams audio | Supports range headers and private response headers. |
| `GET /api/participant/dashboard` | [route.ts](../../app/api/participant/dashboard/route.ts) | Thin Next proxy to Express `GET /api/dashboard`; Express returns participant registration, payment, profile, and assessment data | Dashboard query and assessment history use Express; Next transforms no business data. |
| `GET /api/participant/events` | [route.ts](../../app/api/participant/events/route.ts) | Thin Next proxy to Express; Express checks participant role/verification and returns events with quota and registration state | Event listing and registration metadata use Express. |
| `GET /api/participant/orders` | [route.ts](../../app/api/participant/orders/route.ts) | Thin Next proxy to Express; Express scopes registrations, payments, tickets, and unpaid merchandise orders to the authenticated participant | Transaction history remains backend-owned. |
| `GET /api/participant/profile` | [route.ts](../../app/api/participant/profile/route.ts) | Thin Next proxy to Express `GET /api/participant/profile`; role, verification, and user data checks stay in Express | Express returns a profile without password fields. |
| `PATCH /api/participant/profile` | same | Thin Next proxy to Express `PATCH /api/participant/profile`; validation, phone uniqueness, password verification/hash, and persistence stay in Express | Preserves profile/security form response shape. |
| `GET /api/participant/profile/photo` | [route.ts](../../app/api/participant/profile/photo/route.ts) | Thin Next proxy; Express checks participant role and profile-owned key before reading the private file | Existing private photo-key format remains supported. |
| `POST /api/participant/profile/photo` | same | Thin Next proxy; Express checks role, MIME/signature, size, stores the file, and updates the profile | Profile photo file/database changes no longer run in Next. |
| `POST /api/participant/register` | [route.ts](../../app/api/participant/register/route.ts) | Bounded multipart Next proxy; Express validates identity file, role-specific account data, uniqueness, status, and organizer event creation | Identity document storage and account creation now execute in Express. |
| `GET /api/participant/registrations` | [route.ts](../../app/api/participant/registrations/route.ts) | Thin Next proxy to Express; Express scopes registrations, payments, re-registration state, and roster records to the authenticated participant | Registration history and associated records remain backend-owned. |
| `GET /api/participant/registrations/:registrationId/voice-notes` | [route.ts](../../app/api/participant/registrations/%5BregistrationId%5D/voice-notes/route.ts#L6) | Session/resource checks | Routed to Next. |
| `POST /api/participant/registrations/:registrationId/roster` | [route.ts](../../app/api/participant/registrations/%5BregistrationId%5D/roster/route.ts) | Bounded multipart Next proxy to Express; Express verifies ownership and creates the existing pending re-registration request | Vite/Express workflow is retained; Next no longer mutates current roster rows directly. |
| `GET /api/participant/registrations/:registrationId/receipt` | [route.ts](../../app/api/participant/registrations/%5BregistrationId%5D/receipt/route.ts) | Thin Next proxy to Express; Express verifies ownership, approval, and issued receipt fields before generating PDF | Receipt content, QR verification link, and private event stamp/signature files are served by Express. |
| `GET /api/participant/registrations/:registrationId/qr` | [route.ts](../../app/api/participant/registrations/%5BregistrationId%5D/qr/route.ts) | Thin Next proxy to Express; Express verifies ownership and approved re-registration state before creating the QR image | QR token remains owned by the participant and generated by Express. |
| `GET /api/participant/voice-notes/:noteId/audio` | [route.ts](../../app/api/participant/voice-notes/%5BnoteId%5D/audio/route.ts#L6) | Auth/resource checks | Routed to Next. |
| `GET /api/participant/roster/:memberId/photo` | [route.ts](../../app/api/participant/roster/%5BmemberId%5D/photo/route.ts) | Thin Next proxy to existing Express handler; Express checks registration ownership before serving the image | Roster image authorization and file access stay in Express. |
| `POST /api/participant/events/:eventId/register` | [route.ts](../../app/api/participant/events/%5BeventId%5D/register/route.ts) | Bounded multipart proxy to Express `POST /api/events/:id/register`; Express validates and processes the registration | Registration mutation remains in Express. |
| `GET /api/participant/assessment-history/:registrationId` | [route.js](../../app/api/participant/assessment-history/%5BregistrationId%5D/route.js) | Thin Next proxy to Express; Express checks participant role, registration ownership/status, and generates the scoring summary | History calculation and assessment data remain in Express. |
| `POST /api/scoring/submit` | [route.ts](../../app/api/scoring/submit/route.ts) | Next handler returns `410 Gone`; it no longer writes scores | Legacy submission path is disabled; use the assigned Juri scoring route. Production Nginx `/api/` falls through to Express, where no matching route was found. |
| `POST /api/payments/webhook` | [route.ts](../../app/api/payments/webhook/route.ts) | Legacy Next handler verifies Midtrans signature and settles the `Transaction`/`Order` models directly through Prisma | Nginx `/api/` fallback routes this path to Express, which does not define the route. Legacy Next reachability/provider configuration is unverified; do not proxy it to the active `Payment` webhook without reconciliation. |

The route inventory also includes `app/api/participant/events` only once; it is shared by portal discovery and registration. The separate `app/api/participant/events/:eventId/register` handler is listed above.

## Dormant/legacy root route modules

| File | Static evidence | Assessment |
|---|---|---|
| `routes/payment.js` | Not imported/mounted by active `server.js` or `backend/server.cjs` in static import search; includes an unauthenticated route that accepts client-supplied payment amount according to code review summary. | Mark **dormant/unsafe if mounted**. Do not report as an active production vulnerability absent proof of mounting. |
| `routes/scoring.js` | Not mounted by active entrypoint; route relies on body-supplied judge identity per code review summary. | Mark **dormant/unsafe if mounted**; verify no alternate process imports it. |
| `routes/auth.js` | Not found mounted by active entrypoint. | Legacy duplicate auth surface; caller/runtime status unverified. |
| `controllers/scoring.js`, `controllers/midtrans-notification.js` | Not found mounted by active entrypoint. | Potential abandoned implementation; compare with Express active code before cleanup. |

## API gaps, duplication, and runtime verification

- **Path/routing mismatch:** Nginx and dev proxy have different API target rules. Nginx routes exact auth login/register/reset endpoints to Express; dev proxy `nextExactPaths` targets those same paths at NextAuth catch-all.
- **Next Juri route:** Nginx routes `/api/juri/*` to Next; the Next scoring and audio handlers proxy to Express. Runtime proxy behavior still requires environment-level verification.
- **Next account endpoints:** Nginx routes `/api/account/*` to Next; profile reads/updates and photo operations proxy to Express. Legacy private photo files remain under the protected Express endpoint.
- **Next webhook and legacy score:** paths `/api/payments/webhook` and `/api/scoring/submit` fall to Express; separate Express notification path exists. Verify actual payment provider callback URL.
- **Express/Next duplicate domains:** registrations and scoring are implemented across both; active caller/payload parity not exhaustively runtime-tested.
- **Validation details:** route declarations and selected handlers were reviewed, but this document does not claim a payload/security test of all 106 endpoints. Every mutation, file endpoint, finance route, user route and cross-tenant read requires direct API tests.
- **Uncalled endpoints:** absence of a client reference from static search is an indication only; third-party callbacks/mobile clients/external integrations may call routes.

## Migration execution updates (2026-12-15)

- Account and participant profile reads/updates, profile photo upload/read, participant dashboard data, participant event discovery, and roster photo reads now forward through Next route handlers to Express. Their database queries, role/ownership checks, validation, and writes are handled by Express.
- Juri score retrieval/submission and voice-note audio handlers also proxy to Express; Express remains responsible for assignment, resource, validation, and submission-state checks.
- Participant assessment history is now calculated by Express and returned through a thin Next proxy.
- Participant roster updates now reach the existing Express re-registration workflow, preserving its pending review state instead of writing roster rows directly from Next.
- Participant registration history, transaction history, and re-registration QR image retrieval now use Express-owned handlers through Next proxies.
- Official participant receipt PDF generation now runs in Express after ownership and issued-receipt checks.
- Multipart account registration now proxies to Express for identity-document validation/storage and account creation, using the existing backend role activation policy.
- Express `/api/dashboard` now includes the profile and event identifier required by the Next participant dashboard; existing Vite response properties remain present.
- This is a partial migration update, not proof of full Vite/Next parity. Other participant endpoints listed above, scoring, and operational role dashboards still require review and runtime testing.
- The Next Juri dashboard now reads its role-filtered event and scoring summary from Express `/api/dashboard`; Next no longer queries Prisma directly for this view.
- The public receipt verification page now reads `/api/receipts/verify/:code` from Express instead of querying Prisma in a Server Component.
- The Juri dashboard response adds a competition-date display field derived by the existing Express date/configuration helpers; no scoring or access rule changed.
- Next `/api/payments/webhook` retains the pre-existing direct-`Transaction` settlement and ticket/notification lifecycle because repository evidence shows that model's separate legacy checkout implementation in `routes/payment.js` and webhook controller. Those route/controller modules are not mounted by the active Express entrypoint, and Nginx `/api/` routes to Express, so the Next handler's production reachability is not established. Do not proxy its callback payload to the `Payment` endpoint without confirming provider configuration and a compatible legacy Express handler.
