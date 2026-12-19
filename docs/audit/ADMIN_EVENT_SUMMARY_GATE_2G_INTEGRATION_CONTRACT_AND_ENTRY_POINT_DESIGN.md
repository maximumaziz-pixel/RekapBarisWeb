# Gate 2G — Integration Contract and Entry Point Design

**Jenis:** audit desain teknis read-only  
**Tanggal:** 16 Desember 2026  
**Status desain:** **READY sebagai kontrak awal untuk Gate 2H yang terbatas pada pengumpulan dan verifikasi bukti infrastruktur.**  
**Status implementasi/runtime:** **NOT READY.** Gate 2G tidak menyetujui Gate 2I atau Gate 2K.

## 1. Executive summary

Laporan ini menetapkan kontrak konseptual test-runtime: manifest konfigurasi kanonis, evidence bundle, trust anchor/policy, verifier independen, digest binding, route manifest, entry-point enforcement, side-effect policy, dan satu launcher test-only.

Keputusan utama:

1. Konfigurasi runtime harus inert, versioned, closed-schema, dan tidak mengandung nilai secret, token, password, credential, atau connection string. Ia merujuk ke credential dan resource dengan ID non-secret.
2. Validator Gate 2B hanya memeriksa konsistensi payload yang diberikan. Ia tidak mengautentikasi trust/evidence. Jalankan sesuai urutan Gate 2E: validator → verifier → loader; hasil validator bukan “trust verified”.
3. Gate 2E saat ini **tidak memenuhi trusted-verifier boundary**: caller dapat memasok callback `verifyEvidence`, verifier hanya perlu mengembalikan `{ ok: true }`, verifier tidak menerima config untuk binding, dan referensi trust/config tidak dijadikan snapshot immutable. Bootstrap Gate 2E tetap berguna sebagai pure orchestration/test seam, tetapi tidak boleh menjadi enforcement runtime tunggal.
4. Runtime launcher masa depan harus memiliki verifier dan loader internal yang terikat ke kode/identitas tepercaya; tidak menerima verifier, loader, trust root, path aplikasi, atau target backend sebagai pilihan bebas dari caller/CLI/environment. Receipt harus mengikat digest config + trust + route manifest + evidence, audience runtime, owner/expiry, dan verifier identity.
5. Semua entry point langsung yang dapat melewati launcher harus ditolak dalam test-runtime atau dilindungi sebelum side effect. Satu wrapper tidak menutup `server.js`, `dev-server.js`, Express langsung, Next, Vite, Prisma CLI, PM2, atau Next direct Prisma dengan sendirinya.
6. API/backend target harus berasal dari satu canonical backend resource dalam manifest. Resolver child environment memproyeksikannya ke variable yang memang dibaca source; semua fallback hilang/ditolak. Nilai target runtime saat ini **UNKNOWN**.
7. Voice-note cleanup, upload/cache mutation, Next payment webhook langsung ke Prisma, OAuth, Midtrans, WhatsApp/Fonnte, SMTP, callback eksternal, dan egress tetap dilarang pada test-runtime kecuali keputusan owner dan bukti kontrol terpisah mengizinkan scope tertentu.
8. Tidak ada bukti test DB, no-route/no-peering, outbound deny-by-default, storage terpisah, owner/expiry, atau runtime browser terisolasi. Semuanya tetap **UNKNOWN**.

### Keputusan menuju Gate 2H

Kontrak ini cukup jelas untuk dibawa ke **Gate 2H sebagai pengumpulan/verifikasi dokumen dan bukti operator saja**, setelah Gate 2H disetujui secara terpisah. Gate 2H tidak boleh menjalankan aplikasi, menghubungkan database, menguji egress, memulai provider, atau mengubah storage. Kelulusan Gate 2H sendiri baru dapat dipertimbangkan setelah bukti independen tersedia dan ditinjau.

Kesiapan tersebut **bukan** pernyataan bahwa runtime aman/tersedia; bukan persetujuan implementasi Gate 2I; bukan izin runtime Gate 2K; dan tidak menyelesaikan keputusan payment webhook, seluruh bypass entry point, maupun side effect aplikasi.

## 2. Evidence yang diperiksa

### Laporan Gate sebelumnya

- [Gate 2B — Pure Validator](ADMIN_EVENT_SUMMARY_GATE_2B_PURE_VALIDATOR_REPORT.md): PASS hanya untuk validator pure dan unit test sintetis.
- [Gate 2C — Runtime Guard Integration Audit](ADMIN_EVENT_SUMMARY_GATE_2C_RUNTIME_GUARD_INTEGRATION_AUDIT.md): mencatat side effect, target divergence, Prisma direct, dan prasyarat yang belum terbukti.
- [Gate 2D — Entrypoint and Side-Effect Architecture Audit](ADMIN_EVENT_SUMMARY_GATE_2D_ENTRYPOINT_SIDE_EFFECT_ARCHITECTURE_AUDIT.md): peta import, target/proxy, Prisma, side effect dan rancangan gates.
- [Gate 2E — Import-Safe Bootstrap](ADMIN_EVENT_SUMMARY_GATE_2E_IMPORT_SAFE_BOOTSTRAP_REPORT.md): 10 test mock/static lulus, tidak terintegrasi ke runtime.
- [Gate 2F — Bootstrap Integration Design Audit](ADMIN_EVENT_SUMMARY_GATE_2F_BOOTSTRAP_INTEGRATION_DESIGN_AUDIT.md): NOT READY untuk integrasi/runtime; mengidentifikasi callback verifier dan binding sebagai gap.

### Source dan deployment evidence yang diperiksa

- Gate code: [`backend/test-runtime-config-validator.cjs`](../../backend/test-runtime-config-validator.cjs#L1), [`backend/test-runtime-bootstrap.cjs`](../../backend/test-runtime-bootstrap.cjs#L1), [`tests/test-runtime-bootstrap.test.cjs`](../../tests/test-runtime-bootstrap.test.cjs#L174).
- Entry point/runtime: [`server.js`](../../server.js#L1), [`dev-server.js`](../../dev-server.js#L1), [`backend/server.cjs`](../../backend/server.cjs#L1), [`backend/prisma-adapter.cjs`](../../backend/prisma-adapter.cjs#L1), [`lib/prisma.ts`](../../lib/prisma.ts#L1), [`app/api/payments/webhook/route.ts`](../../app/api/payments/webhook/route.ts#L1).
- API target/proxy: [`lib/express-auth.ts`](../../lib/express-auth.ts#L1), [`next.config.mjs`](../../next.config.mjs#L1), [`vite.config.js`](../../vite.config.js#L1), [`scripts/dev-proxy.cjs`](../../scripts/dev-proxy.cjs#L1).
- Launchers/cache: [`scripts/dev-single.cjs`](../../scripts/dev-single.cjs#L1), [`scripts/dev-run.cjs`](../../scripts/dev-run.cjs#L1), [`scripts/dev-preflight.cjs`](../../scripts/dev-preflight.cjs#L1), [`scripts/next-dev-launcher.cjs`](../../scripts/next-dev-launcher.cjs#L1), [`scripts/prepare-next-dev-cache.cjs`](../../scripts/prepare-next-dev-cache.cjs#L1).
- Prisma/production: [`prisma/seed.js`](../../prisma/seed.js#L1), [`package.json`](../../package.json#L5), [`ecosystem.config.js`](../../ecosystem.config.js#L1), `.github/workflows/deploy.yml` (selected PM2/Prisma command references only).
- Side effects: [`backend/judge-voice-notes.cjs`](../../backend/judge-voice-notes.cjs#L39), [`backend/whatsapp.cjs`](../../backend/whatsapp.cjs#L1), [`utils/email.js`](../../utils/email.js#L1).

Tidak membuka `.env`, secret store, connection string, nilai credential, password, token, atau private key. Tidak membaca isi ZIP. Pencarian statis pada route Next hanya menemukan satu jalur import `lib/prisma.ts`, yaitu payment webhook; ini bukan bukti bahwa route tersebut aktif atau tidak aktif pada runtime.

## 3. Canonical configuration, evidence, dan trust schema

### 3.1 Pemisahan dokumen

Kontrak menyimpan tiga objek terpisah. Hanya payload `config` dan policy payload `trust` yang diproyeksikan ke validator Gate 2B. `evidence` diverifikasi terpisah setelah validator lulus. Trust anchor tidak boleh berasal dari payload config atau evidence yang sedang diverifikasi.

```text
Runtime profile envelope (inert):
  format, schemaVersion, snapshotId, createdAt, profileExpiresAt,
  owner, runtimeId, config, routeManifestDigest

Trust policy envelope (terpisah):
  format, schemaVersion, policyId, policyVersion, issuedAt, expiresAt,
  revocationSnapshotId, trustPayload, trustPolicySignature

Evidence bundle (terpisah):
  format, schemaVersion, bundleId, bundleVersion, issuedAt, expiresAt,
  signed attestations[], signed route manifest, revocation evidence

Trust anchor:
  key/issuer identity and permitted algorithms, provisioned and pinned
  independently of the profile, evidence bundle, .env, and caller input
```

`trustPayload` harus tepat berbentuk input yang diterima `validateTestRuntimeConfig`: `environmentIds`, `attestationIssuers`, `databaseTargets`, `databaseConnections`, `backendTarget`, `proxyTargets`, `applicationTargets`, `uploadAllocations`, dan `egressPolicies`. `config` harus tepat berbentuk root Gate 2B saat ini: `mode`, `environment`, `database`, `backend`, `apiTargets`, `proxyTargets`, `applicationTargets`, `upload`, `secrets`, `providers`, dan `egress`.

Karena validator Gate 2B menolak unknown fields, metadata (`schemaVersion`, owner, expiry, snapshot ID, evidence refs, route manifest digest) berada pada envelope di luar kedua payload itu dan harus diverifikasi/binding oleh verifier. Adapter tidak boleh menambahkan field ke payload Gate 2B secara diam-diam.

### 3.2 Field contract dan status wajib

| Area | Field kontrak | Status / constraint |
|---|---|---|
| Envelope | `format`, `schemaVersion`, `snapshotId`, `createdAt`, `profileExpiresAt`, `owner`, `runtimeId` | Wajib. Format dan versi dikenal secara eksplisit; owner/runtime ID non-empty dan diikat evidence. Expiry harus masa depan serta tidak melewati maksimum policy. |
| Environment | `config.mode`, `config.environment` | Wajib. Mode/tier harus `test`; environment ID, name, dan resource scope cocok dengan allowlist trust dan evidence. |
| Database | `config.database` dengan target ID, tier, environment/resource identity, serta `connections[]` | Wajib. Connection berisi nama env var yang diizinkan, reference ID non-secret, target ID, dan attestation. `DATABASE_URL` wajib menurut validator; `DIRECT_URL` hanya jika runtime/schema benar-benar memerlukannya dan harus ikut diikat. Tidak ada URL/username/password. |
| Backend/API | `config.backend`, `apiTargets[]` | Wajib. Satu backend resource ID/origin untuk semua backend-directed API; semua target aliases yang diwajibkan validator harus sama. `fallbackUsed=false` adalah klaim sampai verifier mencocokkan manifest/runtime. |
| Frontend | Frontend target IDs/origins dalam application/route manifest | Wajib untuk frontend yang akan dijalankan; Vite, Next, dev proxy bukan backend target. Harus eksplisit per service, port/origin, dan environment. |
| Proxy/route | `proxyTargets[]`, `routeManifestDigest`, signed route manifest | Wajib. Route ID, canonical path pattern, methods, ingress, destination service/resource, target ID, side-effect class dan owner. Duplicate/overlap yang ambiguous ditolak. |
| Socket/callback/redirect | `applicationTargets.socket`, `.callback`, `.redirect` | Wajib sebagai daftar tertutup untuk runtime yang diizinkan; daftar kosong tidak mengizinkan endpoint tersembunyi. Socket harus mengikat backend target dan websocket path; callback/redirect allowlist membatasi scheme/host/path. |
| Upload/cache | `config.upload` + allocation evidence; cache allocation terpisah | Wajib jika capability diaktifkan. Harus berupa allocation ID/resource ID, environment, root claim, owner, expiry dan policy. Cache Next adalah capability terpisah. Path string saja bukan bukti isolasi. |
| Secrets | `config.secrets` hanya credential reference ID, availability/scope/environment dan attestation | Wajib hanya untuk secret yang diperlukan oleh runtime yang diizinkan. Secret values tidak masuk config, evidence, digest input, log, atau receipt. |
| Provider | Semua provider keys Gate 2B (`oauth`, `payment`, `email`, `smtp`, `whatsapp`, `fonnte`, `external`) | Semua wajib eksplisit `false` pada baseline. Mengubah capability menjadi aktif memerlukan gate/approval lain dan egress policy baru; environment flag bukan enforcement. |
| Egress | `config.egress` status, policy ID, environment, `denyByDefault=true`, attestation | Wajib. Verifier harus membuktikan kontrol efektif dan scope, bukan hanya membaca deklarasi. |
| Evidence refs | Evidence ID, version, issuer, subject, audience, scope, issued/not-before/expiry, revocation version | Wajib untuk setiap resource/policy yang dituntut. Missing, duplicate, stale, revoked, ambiguous atau scope mismatch menolak seluruh preflight. |
| Trust anchor | Key/issuer fingerprint, allowed algorithm, policy version dan expiry | Wajib dari sumber independen yang disetujui. Trust anchor tidak boleh diambil dari config, `.env`, callback, atau key yang disertakan evidence yang sama tanpa chain ke anchor. |

### 3.3 Schema version, parser, canonical serialization, dan digest

- Gunakan envelope version awal yang eksplisit (mis. `rekapbaris.test-runtime/v1`); unknown version ditolak. Perubahan kontrak yang mengubah meaning harus menaikkan versi, bukan ditafsirkan sebagai kompatibel otomatis.
- Input serialisasi dibatasi ke JSON UTF-8 dengan parser yang menolak duplicate object keys sebelum objek JavaScript terbentuk. `JSON.parse` tanpa duplicate-key detection saja tidak memenuhi kontrak.
- Tolak unknown fields, missing required fields, `null` yang tidak disetujui, non-finite/out-of-range numeric values, duplicate IDs, duplicate routes, duplicate connection names, duplicate issuer/key IDs, malformed Unicode, prototype-bearing/non-data objects, dan array sparse/accessor.
- Canonicalize dengan algoritma canonical JSON yang ditetapkan dan berversi (JCS/RFC 8785 atau format equivalently specified). Before canonicalization, normalize URL/route/path fields using explicit per-field rules; reject ambiguous origin, userinfo, fragment, unexpected scheme, path traversal, host aliases, and non-canonical route patterns. Filesystem canonical identity tetap harus diverifikasi OS-side; string normalization bukan realpath proof.
- `snapshotId` adalah identifier envelope; cryptographic content identity berasal dari digest, bukan ID caller.
- Definisikan domain-separated SHA-256 digests:

```text
configDigest = SHA256("rekapbaris-test-config/v1\0" || canonical(config))
trustDigest  = SHA256("rekapbaris-test-trust/v1\0"  || canonical(trustPayload + signed policy metadata))
routesDigest = SHA256("rekapbaris-test-routes/v1\0" || canonical(routeManifest))
evidenceDigest = SHA256("rekapbaris-test-evidence/v1\0" || canonical(evidence bundle))
bindingDigest = SHA256(
  "rekapbaris-test-binding/v1\0" ||
  configDigest || trustDigest || routesDigest || evidenceDigest ||
  runtimeId || audience || owner || profileExpiresAt
)
```

Digest format, encoding, concatenation boundaries, and schema version must be normative in implementation contract and test vectors. Canonicalization/digest is not proof of authenticity: signatures, signer chain, revocation, source, resource identity and policy must be independently verified.

### 3.4 Snapshot immutability dan loader identity

1. Parse source bytes into fresh, inert data; do not accept arbitrary JS object/Proxy from caller.
2. Validate schema/duplicates, canonicalize once, compute all digests, then create detached immutable snapshots. Freeze recursively or pass canonical byte representations and have a controlled decoder construct a new frozen snapshot.
3. The Gate 2B validator receives the exact normalized `config`/`trustPayload` snapshots whose digests are computed. Since validator reflection cannot rule out Proxy traps, only parser-created plain data may enter it.
4. The verifier accepts canonical bytes/digests and evidence bytes, not mutable caller objects. It must not be able to mutate the snapshots or replace fields.
5. Verifier receipt must name the exact `configDigest`, `trustDigest`, `routesDigest`, `evidenceDigest`, `bindingDigest`, runtime/audience, expiry, and verifier identity.
6. Before loader invocation, launcher recomputes digests from the actual snapshots to detect mutation/TOCTOU; mismatch fails closed. Loader receives those exact frozen snapshots plus the verified receipt/capability. No re-read of profile, env, `.env`, or fallback occurs after verification.
7. Resource state may change after evidence is checked. Use short evidence validity, lease/revocation freshness, and an independently enforced OS/network boundary. Snapshot immutability alone does not prevent infrastructure TOCTOU.

Gate 2E currently neither snapshots/freezes the inputs nor rechecks digest, and its verifier callback does not receive config. Closing this gap requires an explicitly approved implementation design; this report changes no source.

## 4. Trusted verifier contract

### 4.1 Verifier identity and trust-root

- Production runtime verifier must be a fixed, reviewed implementation bound to a known version/build digest and loaded by the test launcher itself. Its executable/module identity cannot be selected by config, CLI, environment, plugin, or untrusted callback.
- Gate 2E's `verifyEvidence` callback remains a test seam only. Passing an arbitrary callback that returns `{ ok: true }` is not an acceptable runtime trust boundary. Future runtime facade must keep verifier selection internal (fixed import/verified executable) and keep application loader internal to the launcher; tests may substitute mocks only in an explicitly non-runtime test harness.
- Trust root is provisioned out-of-band and independently pinned/controlled. It authenticates issuer keys and signed trust policy, including policy version, allowed algorithms, scope, owner, expiry, key rotation, revocation source/version and permitted evidence types. A trust bundle carried by the profile is only candidate data until this chain is authenticated.
- Use an approved asymmetric signature scheme and strict algorithm/key allowlist. Reject `none`, algorithm downgrade, unknown issuer/key, expired/revoked key, invalid chain, duplicate key IDs, unknown critical claims, or invalid signature. Concrete key custody, rotation/revocation service, verifier code digest and operator authority are **UNKNOWN** and must be specified by infrastructure/security owners before Gate 2I.

### 4.2 Evidence verification requirements

For each signed attestation, verifier must authenticate:

- `evidenceId`, immutable `version`, issuer identity, signer key ID, signature and evidence digest;
- exact `subject` resource ID and resource type, environment ID, project/account/cluster/instance/role or storage/network identity as applicable;
- `audience` bound to this repository/runtime profile, not a generic statement reusable in another environment;
- explicit `scope` and action/claim coverage: DB identity/role, network routes/peering, egress, credential references, storage/cache allocation, runtime owner and expiry;
- `issuedAt`, `notBefore`, `expiresAt`, maximum permitted age, trusted clock source/uncertainty, and revocation/freshness snapshot;
- consistency between issuer-authorized claims, Gate 2B trust payload, config fields and exhaustive signed route/resource manifest;
- linkage to expected `configDigest`, `trustDigest`, `routesDigest`, `runtimeId`, `owner` and test audience.

No evidence, unverifiable source, stale revocation state, unknown signer, mismatch, duplicate/contradictory claims, expiry, or inability to bind resource ID results in deny. Environment variables, static trust files, “local” hostnames, validator pass, health route, or `{ ok: true }` do not establish authenticity.

### 4.3 Verification receipt

Successful verification yields an auditable, non-secret receipt with at minimum:

```text
receiptFormat, verifierId, verifierBuildDigest, trustAnchorId/version,
evidenceIds/versions/digests, configDigest, trustDigest, routesDigest,
evidenceDigest, bindingDigest, runtimeId, audience, owner, issuedAt,
expiresAt, revocationSnapshotId, verified resource IDs, decision=allow
```

Receipt must be authenticated by the independently trusted verifier identity (signature or equivalent unforgeable capability under an approved trust model), and must be checked immediately before loader use. It must not contain secret material or raw connection URLs. The authenticated receipt mechanism and signer/key custody are **UNKNOWN**; do not substitute a locally fabricated JSON object.

### 4.4 Gate 2E compatibility finding

Current [`backend/test-runtime-bootstrap.cjs`](../../backend/test-runtime-bootstrap.cjs#L153) invokes `validateTestRuntimeConfig(config, trust, now)`, then callback `verifyEvidence(evidence, trust)` at line 178, then `loadApplication({ config, trust })` at line 188. `isEvidenceVerified` accepts an object with exactly `{ ok: true }` (lines 68–85). Therefore:

- the verifier can be replaced by any caller who invokes this exported function;
- the verifier cannot cryptographically bind config because config is not an argument;
- verifier receives the same trust object reference later handed to loader and may mutate it;
- an external alias can mutate config while async verification awaits;
- `{ ok: true }` carries no evidence IDs/digests/subject/audience/expiry;
- bootstrap returns a failure object; it does not exit the process or stop a caller that ignores failure.

These are design blockers for runtime trust, not defects to fix in this read-only task. Keep Gate 2E test PASS scoped to its mock orchestration tests only.

## 5. Entry-point coverage and enforcement matrix

| Jalur aktual | Import / bukti source | Side effect sebelum guard / bypass | Keputusan untuk test-runtime |
|---|---|---|---|
| `npm start` → `server.js` | `package.json:20`; `server.js:1` static-imports `backend/server.cjs`. | Express module top-level executes immediately: dotenv, Prisma, Socket.IO/timer setup, then listen. Direct invocation bypasses a separate wrapper. | **Reject direct entry** for test-runtime. Future refactor/guard must execute before loading app; maintain production path and obtain approval before modifying. |
| `dev-server.js` | `dev-server.js:1–4` sets defaults, then dynamic-imports `server.js`. | Environment mutation then the same eager Express import. | **Reject direct entry** for test-runtime; allowed only as production/development path outside test profile. |
| `backend/server.cjs` direct | `server.js` imports it; `backend/server.cjs:1,18–44,75,125–126,7783,7806`. | `dotenv.config()` is first, then eager imports, Prisma creation, Socket.IO/timer, listen. Async verifier cannot be inserted after static imports. | **Reject direct import/load** from any test path. A test launcher may load it only after approved gates and only if a future bootstrap boundary is proven. |
| `scripts/dev-single.cjs` | `package.json:7–8`; `dev-single.cjs:15–19,79,106`. | Copies all `process.env`; starts Express, Vite, Next launcher, proxy without security preflight/readiness gate. | **Reject** as test-runtime launcher. Do not extend or assume its child plan provides isolation. |
| `scripts/dev-run.cjs` | `package.json:9,11,13`; `dev-run.cjs:20–23`. | Generic child spawn with `env: process.env`; arbitrary command may bypass test entrypoint. | **Reject** for launching test runtime or any child requiring trusted environment. |
| `scripts/dev-proxy.cjs` | `dev-proxy.cjs:1–3,8–11,152`. | Loads dotenv, resolves fallbacks, starts listener and proxies requests/WebSocket. Import/execution itself is not guard-first. | **Reject standalone** in test-runtime. Future launcher may start only a refactored/approved proxy after canonical route manifest validation. |
| Next dev launcher | `package.json:13`; `next-dev-launcher.cjs:6–24`; cache helper `prepare-next-dev-cache.cjs:57–110`. | Reads/changes `NODE_PATH`/`NEXTAUTH_URL`; mutates cache via mkdir/copy/rename/junction/rm before Next CLI. | **Reject** until a test-only cache allocation and non-mutating/approved cache contract exists. |
| Next CLI / `start:next` | `package.json:21` runs `next start -p 3001`; production `ecosystem.config.js:3–10` starts Next CLI. | Next starts outside test launcher; route import timing and active Next runtime config are unknown. | **Reject direct Next start** in test profile. Allow as a launcher-owned child only after route/payment blocker, cache and target mapping are resolved. |
| Vite CLI / `dev:client` | `package.json:11`; `vite.config.js:17–35` calls `loadEnv`, defines proxy and WebSocket routing. | Direct CLI bypasses trust gate; config reads loaded env and defaults API target to localhost. | **Reject standalone** for test-runtime; future Vite child only after backend and frontend targets are derived from verified snapshot. Build commands are not runtime and were not run. |
| Prisma CLI / migration / seed | `package.json:22–31`; `prisma/seed.js:1,148–176`. | Seed loads dotenv and creates Prisma client; migrate/push/seed may read/write DB/schema. `migrate status` may connect. | **Reject** in test launcher. Each CLI operation requires separate DB/operator approval and explicit target proof; no migration/seed/DB utility was run. |
| Next direct Prisma payment webhook | `app/api/payments/webhook/route.ts:2–5,83–257,265–277`; `lib/prisma.ts:15–18`. | Next imports Prisma client at module evaluation; handler can read/update transactions and send WhatsApp, bypassing Express. Route reachability/runtime precedence is **UNKNOWN**. | **Block Next test runtime** until payment owner decides the supported architecture and test route enforcement guarantees no direct Prisma/provider path. Do not delete/move/alter payment flow here. |
| PM2 / production entrypoint | `ecosystem.config.js:3–10` starts Next CLI; `:22–28` starts `./server.js`. `package.json:32`; deploy workflow selected commands run Prisma status/generate and `pm2 startOrReload ecosystem.config.js --env production --update-env`, then save. | Production process manager starts both service paths; production env config values were not inspected. This is separate from local test runtime and does not prove a test boundary. | **Never invoke/reload production PM2 from test launcher.** Preserve production entrypoints. Test environment must use a distinct project/process identity and deny access to production resources. |

`ecosystem.config.js` facts above come from selected non-secret fields only. Environment blocks and secret values were not read. No repository evidence shows a dedicated test-runtime PM2 application; status **UNKNOWN**.

### Enforcement rule

An unreferenced wrapper cannot prevent direct execution of another command. The eventual model must combine:

1. one official test-only launcher and a child allowlist;
2. explicit deny/reject of all direct entry points above for the test profile;
3. a pre-side-effect guard at every application entry boundary that could be invoked in the isolated test environment, or OS-level invocation/isolation controls that make bypass impossible;
4. network/firewall and filesystem controls independent of application code;
5. static tests proving import/spawn order and complete entry-point inventory.

No current repository source proves these enforcement controls exist. A signed environment variable/flag alone is not enforcement. Production entrypoints must remain operational according to owner-approved production behavior and must never implicitly accept test trust.

## 6. Direct Next Prisma dan payment webhook decision

Source mengandung dua path payment notification yang berbeda:

- Express: Midtrans transaction creation di `backend/server.cjs:4338`; notification route `/api/payments/midtrans/notification` pada baris 4755.
- Next: `/api/payments/webhook` mengimpor `lib/prisma.ts`, melakukan transaction/order operations, dan dapat memanggil WhatsApp (`app/api/payments/webhook/route.ts:83–257`).

Selain itu, `next.config.mjs:16` memiliki rewrite `/api/payments/:path*` ke backend, yang pattern-nya overlap dengan Next file route `/api/payments/webhook`. Prioritas/route resolution efektif tidak dibuktikan dalam audit read-only ini dan harus ditandai **UNKNOWN**, bukan dianggap route Next tidak aktif atau pasti terproxy.

Keputusan wajib dari payment/backend owner sebelum Gate 2I:

1. Otoritas tunggal untuk persistence, payment state transition, signature validation, idempotency, transaction boundaries, QR/ticket issuance, dan notifikasi harus ditetapkan. Prinsip yang berlaku: Express tetap authority; tidak mengubah business semantics tanpa review dan approval.
2. Tentukan apakah Next webhook produksi dipertahankan dengan jalur terkontrol/relay tipis ke Express, atau keputusan arsitektur lain disetujui dengan parity, callback URL, idempotency dan rollback semantics yang terdokumentasi. Laporan ini tidak memilih perubahan flow dan tidak mengusulkan penghapusan.
3. Untuk test-runtime, tentukan route enforcement sebelum Next import. Sekadar mematikan provider flag atau tidak mengirim request ke route tidak membuktikan direct Prisma module tidak dievaluasi.
4. Konflik route handler vs rewrite harus dibuktikan melalui route manifest dan verification yang disetujui; jangan mengasumsikan rewrites meniadakan file route.
5. Jika Next direct-Prisma path belum diisolasi/ditangani, Next tidak boleh dijalankan dalam test-runtime; Express-only launcher tidak cukup.

**Status:** blocker arsitektur terbuka. Webhook tidak dianggap nonaktif. Tidak ada payment flow yang diubah.

## 7. API/proxy/callback/upload route manifest

### 7.1 Manifest conceptual record

Setiap entry manifest yang ditandatangani harus memiliki setidaknya:

```text
routeId, routeManifestVersion, surface, canonicalPathPattern, methods,
ingressId, destinationService, destinationResourceId, targetId,
environmentId, authOwner, sideEffectClass, websocket, uploadClass,
callbackClass, enabledInTest, evidenceId/version
```

Rules:

- Normalisasi path dan method sebelum comparison; reject duplicate IDs, duplicate method/path tuples, overlapping patterns dengan precedence tidak eksplisit, encoded traversal, ambiguous slash/case handling, wildcard tidak diketahui, dan destination yang tidak tercantum.
- Manifest harus exhaustif untuk semua route yang dapat dijangkau dari ingress test, termasuk direct Next handler, Next BFF, rewrites, Express routes, Socket.IO, uploads, callbacks/redirects, webhook, dan internal fetch.
- Setiap route target harus menunjuk resource ID yang sudah diverifikasi. Nama path sendiri bukan bukti ingress atau listener aktif.
- Manifest berada di luar Gate 2B payload yang closed-schema saat ini; digest manifest tetap diikat ke envelope, trust, evidence dan receipt. Gate 2B `proxyTargets` coverage tidak membuktikan seluruh route inventory lengkap.
- Current active/runtime routes dan ingress **UNKNOWN**. Table berikut adalah source mapping, bukan pernyataan route runtime aktif.

### 7.2 Current source mapping dan proposed canonical test mapping

| Surface / path family | Mapping yang tampak pada source | Target/fallback dan gap | Kontrak test-runtime |
|---|---|---|---|
| Express API/business routes | Express memiliki `/api/**`, termasuk `/api/admin/*` (mis. `backend/server.cjs:2137,3184,5340,7629`). | Server-side business/persistence authority. Side effects route perlu classified per handler; ingress aktif **UNKNOWN**. | Seluruh route yang diizinkan harus tercantum exhaustively. Semua persistence tetap melalui satu Express target. |
| Next BFF/auth routes | Route families account profile/photo; auth catch-all; juri score/voice audio; participant dashboard/events/register/orders/profile/registrations/file/QR/receipt/roster/voice notes/photo/history. Banyak handler melakukan `fetch` ke Express. | Campuran `BACKEND_INTERNAL_URL || API_TARGET || 127.0.0.1`; beberapa hanya `BACKEND_INTERNAL_URL || 127.0.0.1`. Nilai aktual **UNKNOWN**. | Relay tipis, tidak menambah business/auth policy; destination manifest must equal same Express resource. Next direct persistence tidak diizinkan. |
| Next rewrites | `/api/events/:path*`, `/api/merch/:path*`, `/api/catalog`, `/api/auth/me`, `/api/payments/:path*` di `next.config.mjs:10–17`. | `API_TARGET || http://127.0.0.1:3000`; tidak memuat `/api/admin/*` atau `/socket.io`. Rewrite/payment overlap dengan file route webhook belum diverifikasi. | Entry-by-entry route manifest; any ambiguity rejects launch. One canonical backend origin projection only. |
| Next direct payment webhook | `/api/payments/webhook` di `app/api/payments/webhook/route.ts`. | Prisma direct; potentially updates payment state and sends WhatsApp. It may overlap rewrite; runtime reachability **UNKNOWN**. | Disabled/blocked for test until approved payment architecture and import-level enforcement are established. |
| Vite proxy | `/api` and `/socket.io` → `API_TARGET`; WebSocket enabled (`vite.config.js:18–35`). | `API_TARGET || http://localhost:${PORT || 3000}`; does not define `/uploads` proxy. | Derive API/socket destination from canonical backend; explicitly include WebSocket route and no localhost fallback. |
| One-port dev proxy | Express target from `API_TARGET`/`PORT`; Next from `NEXT_DEV_TARGET`/port; Vite from `VITE_DEV_TARGET`/port (`scripts/dev-proxy.cjs:8–11`). Next exact/prefix precedence then Express prefixes `/api/`, `/socket.io/`, `/uploads/`, `/private-uploads/` (`:27–60`). | Three services and loopback defaults; loads dotenv and starts listener. Admin API falls through Express prefix in this proxy; this is not evidence that Next rewrites all admin routes. | Existing proxy rejected as test launcher. If ever used, each origin/path mapping must be in signed manifest, and it starts only after verified backend. |
| Nginx ingress | Gate 2D source audit records distinct Nginx route rules for Next BFF prefixes, Express catch-all, Socket.IO and uploads (`deploy/nginx/rekapbaris.conf`). | Different precedence/routing from dev one-port; active Nginx/runtime configuration **UNKNOWN**. | Nginx not part of local launcher by default. If included, its config/version/digest and effective route table are separate evidence and owner approval. |
| Socket.IO | Express attaches Socket.IO to HTTP server at `backend/server.cjs:125–126`; Vite and dev proxy route `/socket.io` to API/Express. | Next rewrites do not route Socket.IO; origin/CORS/runtime unknown. | Explicit WebSocket `routeId`, path, origin, backend resource and owner; deny unknown upgrades. |
| Public/private upload | Express derives `UPLOAD_DIR`/`PRIVATE_UPLOAD_DIR` at `backend/server.cjs:78–79`; `/uploads` static at `:7749`; dev proxy routes both upload prefixes to Express (`dev-proxy.cjs:47`). Vite proxy has only `/api` and `/socket.io`. | Root defaults are project-relative; storage isolation, canonical filesystem identity and Nginx private route **UNKNOWN**. | Separate public and private allocations with resource/volume IDs, ACL and owner evidence; no writes or static serving until explicitly enabled. |
| OAuth | Express `/api/auth/google` and callback (`backend/server.cjs:806,845`), callback derived from `APP_URL`/`GOOGLE_CALLBACK_URL` around `:86–88`. | Source fallback is local origin; external Google redirect/token exchange exists. Runtime URI and provider status **UNKNOWN**. | Disabled and deny egress in baseline; any OAuth test is separate approval and isolated provider/mock contract. |
| Payment callback | Express `/api/payments/midtrans/notification` (`backend/server.cjs:4755`); Next `/api/payments/webhook`. | Two source paths with different owners/implementations; Next can direct Prisma/WhatsApp. Actual callback registered at provider **UNKNOWN**. | Provider disabled; callback allowlist empty for baseline; synthetic/mock path only under another approval. |
| Redirects/external requests | OAuth redirects/token exchange; payment finish/public URLs use environment-derived URLs; Next webhook QR URL fallback is public site (`route.ts:77`). | Source contains local and public fallbacks; runtime targets unknown. | Reject all external redirect/callback targets by default; exact scheme/host/path must be manifest-bound and outbound network independently denied. |
| Internal backend requests | `lib/express-auth.ts` and BFF handlers use varied env/fallback expressions. | Multiple aliases and fallback to `127.0.0.1:3000`; route-specific choices differ. | One resolver yields a canonical `backend.resourceId` and origin. Each child receives only explicit projections of that origin; disagreeing aliases or missing mappings fail closed. |

### 7.3 Canonical backend target

Recommended source of truth is **one typed field** in the verified config (e.g. `config.backend.targetId + canonicalOrigin`), not whichever process environment variable wins. The launcher derives a child-specific environment projection from that field:

- Backend origin used for Next/Vite/proxy/BFF: exact same origin and target ID.
- Existing source projections that may need explicit values include `API_TARGET`, `BACKEND_INTERNAL_URL`, and dev-proxy `API_TARGET`; `NEXT_DEV_TARGET` and `VITE_DEV_TARGET` identify frontend service origins and must remain distinct, signed target IDs.
- `VITE_API_TARGET` and `NEXT_API_TARGET` are required by the Gate 2B validator but are not the names read by current Vite/Next config source. Treat them as validator aliases only; they must not be mistaken for effective runtime env without an explicit adapter mapping.
- `PORT`, `DEV_PORT`, `VITE_INTERNAL_PORT`, `NEXT_DEV_PORT`, `NEXTAUTH_URL`, `UPLOAD_DIR`, `PRIVATE_UPLOAD_DIR`, and provider/callback settings must also be exact allowlisted projections or absent. No default/fallback is permitted in test profile.
- `API_TARGET` alone currently influences Vite and Next rewrites and is used by BFF fallback logic; value must be derived once. A missing variable must be a startup error, never a localhost/public default.

Resolver output is an immutable mapping from `childId -> allowed variable name -> value/reference`, derived from the verified snapshot. It must reject extra inherited variables and duplicate/conflicting backend origins. Secret values, once authorized, are fetched separately from an approved secret store and injected only into the child requiring them; values are never included in manifest, digest, error, or logs. Secret-store mechanism/status **UNKNOWN**.

## 8. Cleanup, providers, storage, dan child lifecycle policy

| Capability | Baseline test policy | Enable only with |
|---|---|---|
| Voice-note initial cleanup and daily scheduler | **Disabled.** Do not schedule timer or initial cleanup; do not query/delete expired rows or unlink files. Source: `backend/server.cjs:7783–7808`, `backend/judge-voice-notes.cjs:39–63`. | Data owner approval, isolated/disposable DB and storage evidence, reviewed retention semantics, explicit separate gate and mock tests. No auto-cleanup of user files/resources. |
| Public/private upload | **Disabled for writes by default.** Do not create directories or write/delete files during preflight. | Separate signed allocation and path identity/ACL/mount evidence; test owner approval and explicit permitted operations. |
| Next `.next` cache/junction helper | **Do not call existing helper.** It may mkdir/copy/rename/symlink/rm (`prepare-next-dev-cache.cjs:57–110`). | Dedicated disposable cache allocation and explicit approval; no project cache mutation before launch. |
| Midtrans | Disabled; no client network call, payment creation, live callback, or notification. | Payment owner approval, mock/sandbox identity evidence and network policy; provider sandbox is external and not implicitly approved. |
| Google OAuth | Disabled; no authorization redirect or token exchange. | Identity owner approval, isolated OAuth app/callback, test credentials, egress approval. |
| WhatsApp/Fonnte | Disabled; no fetch to provider. | Provider owner approval, non-production account proof and network allowlist approval. |
| SMTP/email | Disabled; no transport/sendMail. Whether current helper has reachable app callsites is **UNKNOWN**. | Mail owner approval, sink/mock or isolated provider evidence, deny real outbound. |
| External callback/redirect | Deny all external destinations in baseline; do not infer safety from local fallback. | Exact signed origin/path and owner approval; egress remains independently controlled. |
| Next direct payment webhook | Block Next process until direct Prisma path and route/rewrite precedence have approved resolution. | Payment owner decision with persistence authority/idempotency and import-level bypass tests. |
| Child startup/shutdown | No child process before preflight. Track exact owned child IDs and descendants; on failure stop only launcher-owned processes and return non-zero. Never kill a process based on port/name alone. | Gate2I/J tests for spawn order, partial startup, signal handling, child tree ownership, timeout, readiness, and no retry/fallback. Windows job/process-tree semantics **UNKNOWN** until selected/verified. |
| Database connection/health | No connection during pure validation or evidence verification. `/api/health` is not an identity probe; it executes `SELECT 1` (`backend/server.cjs:461–462`). | Gate2H evidence and separate operator approval for narrowly scoped identity/read-only verification. |

Flags such as `providers=false`, `cleanup=false`, or `denyByDefault=true` are declarative only. Enforcement must include route capability policy plus operating-system/network controls. For local runtime safety, deny-by-default must cover IPv4/IPv6, DNS, proxy, alternate interfaces and process children; effectiveness is **UNKNOWN**.

## 9. Fail-closed startup sequence

Gate 2E ordering remains validator → verifier → loader. Candidate trust data is not authentic until the independent verifier succeeds.

1. **Minimal launcher entry:** dedicated test-only executable, no static app/framework/Prisma/provider imports; only fixed, reviewed parsing/crypto/verifier dependencies.
2. **Approved source read:** read profile/evidence bytes from an operator-approved, access-controlled location. No `.env`, no ambient discovery, no public/default URL, and no secrets in manifest.
3. **Strict parse and normalization:** reject duplicate/unknown fields, malformed values, ambiguous IDs/routes, stale profile and unsupported schema version; emit detached plain data.
4. **Canonical snapshot:** canonicalize config, trust policy payload, route manifest and evidence bundle; calculate domain-separated digests; freeze snapshots and keep bytes/digests immutable.
5. **Gate 2B validation:** validate normalized config against candidate trust with explicit `now`. Failure logs only an approved static code, exits non-zero, and does not invoke verifier/loader or spawn.
6. **Independent authenticity verification:** fixed trusted verifier validates trust-root chain, signatures, evidence issuer, scope, subject, audience, freshness, revocation, resource facts and all digest bindings. It is not selected by caller/config/env.
7. **Authenticated binding receipt:** require exact snapshot digests, verifier identity, runtime ID, audience, owner, evidence IDs/versions, expiry and revocation snapshot. `{ ok: true }` or an environment flag fails.
8. **Pre-load integrity check:** recompute digests from the exact frozen snapshot; compare to the receipt; ensure evidence still within validity window and policy. Mismatch or elapsed/unknown freshness rejects.
9. **Failure behavior:** report only approved static code; no raw exception/config/evidence; set process exit code non-zero; no import, spawn, retry, fallback, DB connection, cleanup, temp-file removal or child kill of non-owned processes.
10. **Lazy load one Express backend:** invoke an internal loader once, after allow receipt; no caller-supplied module path. Ensure the actual Express entrypoint does not load dotenv or create Prisma before the verified test context is enforced. This requires a future approved integration change.
11. **Clean child environment:** create a new allowlisted environment map from the verified snapshot; no spread/merge of `process.env`, no dotenv file discovery, no undeclared values. Secrets are resolved only after approval and are passed by approved mechanism, never logged.
12. **Backend readiness:** start only one Express process. Use a liveness signal that does not query DB for process readiness. Any database identity check is separate, narrowly scoped and occurs only after independent host/network/database evidence and explicit approval.
13. **Frontend/proxy startup:** only after backend identity/target is accepted, start approved Vite/Next/proxy children, with exact route manifest and same backend resource. Next remains blocked until its direct Prisma webhook path is addressed.
14. **Owned lifecycle:** on error, terminate only launcher-owned children and descendants using the approved platform mechanism; never perform generic port cleanup or delete files/data. No retry/fallback to localhost/production/staging.

```mermaid
sequenceDiagram
    actor O as Operator
    participant L as Fixed test launcher
    participant P as Strict parser / normalizer
    participant V as Gate 2B validator
    participant T as Pinned independent verifier
    participant R as Binding receipt verifier
    participant A as Internal lazy loader
    participant E as One Express child
    participant F as Approved frontend/proxy

    O->>L: Explicit profile identity and approval
    L->>P: Read inert config, trust policy, evidence bytes
    P-->>L: Closed-schema canonical snapshots/digests
    L->>V: validate(config, candidateTrust, explicitNow)
    V-->>L: Consistency pass/fail
    alt Validation fails
        L-->>O: Static code, non-zero; no verifier/import/spawn
    else Validation passes
        L->>T: Verify signed trust/evidence and exact digest bindings
        T-->>L: Authenticated receipt or deny
        L->>R: Check receipt identity, scope, freshness and digests
        R-->>L: Valid/invalid
        alt Evidence/receipt invalid or stale
            L-->>O: Static code, non-zero; no import/spawn/retry/fallback
        else All preflight checks pass
            L->>A: Internal one-time lazy load with frozen snapshot
            A->>E: Start one Express with clean allowlisted env
            E-->>A: Non-DB liveness/readiness
            A->>F: Start only approved Next/Vite/proxy
        end
    end
```

Diagram menggambarkan kontrak, bukan implementasi yang tersedia. Sumber trust, verifier identity/build digest, signed receipt, revocation/freshness, secret broker, OS-level process boundary, dan network enforcement semuanya masih perlu dibuktikan/ditetapkan.

## 10. Risiko, bypass, dan unresolved blockers

| Risiko/blocker | Bukti | Status dan required decision |
|---|---|---|
| Test DB identity dan pemisahan dari prod/staging | Repository/config yang diperiksa tidak memberi proof runtime. | **UNKNOWN** — operator/DBA harus memberi evidence independen sebelum gate runtime. |
| Network separation, no peering/routes, outbound deny | Validator menerima klaim; tidak mengukur firewall/network. | **UNKNOWN** — network owner menyediakan topology/effective policy evidence; env flags bukan bukti. |
| Storage/cache isolation | Upload default path project; Next cache helper dapat mengubah cache/junction. | **UNKNOWN** — storage owner membuktikan allocation, ACL, mount, reparse-point protection, ownership/expiry. |
| `.env` dan runtime targets | Sengaja tidak dibuka; source mengandung dotenv/loadEnv/localhost fallback. | **UNKNOWN** — butuh proses audit operator yang tidak mengungkap nilai credential dan membuktikan resolver efektif. |
| Verifier implementation/trust root | Belum ada trusted runtime verifier yang dibuktikan. | **BLOCKER** — owner/security menentukan key custody, algorithm, signer, revocation, receipt authentication, verifier pinning. |
| Gate2E trust/config mutability | Callback verifier hanya diberi evidence/trust; loader receives shared config/trust refs; no digest. | **BLOCKER** — Gate2I contract must close verifier/loader injection and bind immutable snapshots; no code changed here. |
| Entry-point bypass | Multiple direct npm/Node/Next/Vite/Prisma/PM2 entrypoints exist. | **BLOCKER** — enumerate and enforce all test-runtime entry boundaries or use verified OS isolation; wrapper alone insufficient. |
| Next payment webhook | Direct Prisma path and WhatsApp; route/rewrite overlap. | **BLOCKER** — payment owner decides authority and route enforcement; do not assume inactive. |
| Cleanup/retention | Scheduler and initial cleanup can delete DB rows/files. | **BLOCKER** — data owner approves disable/scope; no test runtime until enforced and independently isolated. |
| API target/route exhaustiveness | Aliases/fallbacks differ; Next rewrites partial; dev proxy separate; actual ingress unknown. | **BLOCKER** — signed exhaustive route manifest and canonical resolver projection tests required. |
| Credentials/runtime identity | Config uses reference IDs but cannot prove actual secret value/rotation. | **UNKNOWN** — secret owner attests issuance/scope without revealing values; secret retrieval boundary unselected. |
| Browser E2E host/runtime | No isolated browser runtime evidence. | **UNKNOWN** — browser/test owner must specify and approve separately. |
| CI/CD vs test entry | Production deploy workflow runs Prisma status/generate and PM2 reload; no test-specific runtime proof. | Keep deploy flow separate. No workflow or PM2 command is an approved test launcher. |

## 11. Gate 2H–2K readiness matrix

| Gate | Objective / entry criteria | Pass evidence | Fail / stop conditions | Approval and allowed activity |
|---|---|---|---|---|
| **2H — Isolated Test Runtime Preconditions** | Collect independent documents for host/runtime owner+expiry, isolated DB/credential references, network separation/no peering, effective egress deny, storage/cache allocation, trust-root/verifier ownership, and browser runner if needed. No runtime probing under this report. | Each evidence item has issuer authenticity, resource subject, audience/scope, issued/expiry/revocation, owner, exact resource IDs and consistency with draft config/route manifest. All critical preconditions reviewed by owners. | Missing/ambiguous/stale evidence; any production/staging route or shared storage; no effective outbound controls; unknown verifier/root; direct Next payment path unresolved for any proposed Next runtime. Mark NOT READY. | Requires separate Gate2H approval from operator/DBA/network/storage/security/payment as applicable. Allowed: document/source review and authorized evidence custody checks. Prohibited absent separate authorization: DB connection, egress test, server, provider, browser, migration/seed, runtime. |
| **2I — Minimal Bootstrap Integration Implementation** | Gate2H preconditions pass for the exact target scope; approved Gate2G contract; owner-approved payment/cleanup/route decisions; entrypoint bypass enforcement design. | Runtime verifier is pinned/nonreplaceable; config/trust/routes/evidence digest-bound and immutable; failure prevents all imports/spawn; exactly one Express loads lazily; child env allowlist; no hidden dotenv/fallback; provider/cleanup controls enforced. | Any callback injection, mutable snapshots, missing route coverage, unguarded direct entrypoint, unresolved Next Prisma, or reliance on env flag/validator-only claims. | Separate explicit implementation approval. Only code changes within approved scope; no runtime/DB/provider without extra gate. |
| **2J — Unit and Static Integration Verification** | Gate2I implementation exists; test vectors for canonicalization/digests/signatures/expiry/revocation and complete entrypoint/route inventory agreed. | Mock/static tests prove order and binding, duplicate/unknown rejection, callback substitution failure, mutation/TOCTOU prevention, static import graph, clean environment, spawn ownership, route target consistency and failure output redaction. | Any test requires external service/runtime; verifier can be swapped; test does not include bypasses/ambiguous paths; unexpected mutation or side effects. | Separate test-only approval. Mock/static/unit tests only; no server/browser/database/network/PM2. |
| **2K — Controlled Local Runtime Readiness** | Gate2H pass, Gate2I/2J pass, exact host/profile/window/operator, incident/stop plan, route/capability allowlist and synthetic data approved. | Independent evidence matches host/database/network/storage; process and route ownership confirmed; no prod/staging reachability or provider egress; health/readiness check is non-DB; data handling scope approved. | Any target mismatch, expired/revoked evidence, unexpected process/route, egress possibility, shared path, direct DB/provider path, unauthorized cleanup/write. Stop before side effect. | Requires fresh explicit runtime approval. Only operations explicitly listed are permitted; browser, DB write, migration, seed, provider sandbox, or callback are not implicitly approved. |

**Readiness decision:** kontrak ini dapat dibawa ke Gate 2H hanya sebagai dokumen kriteria pengumpulan bukti operator. Gate 2H tidak otomatis PASS dan tidak mengizinkan runtime. Gate 2I menunggu bukti Gate 2H serta approval implementasi tersendiri. Gate 2K menunggu seluruh gate dan approval runtime eksplisit.

## 12. Git baseline, perubahan, dan batas akhir

| Pemeriksaan | Sebelum audit | Sesudah audit |
|---|---|---|
| Branch | `audit/master-repository` | `audit/master-repository` |
| HEAD | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` |
| Modified | 42 | 42 |
| Deleted | 67 | 67 |
| Untracked status entries | 35 | 35 |
| Markdown audit files under `docs/audit/` | 41 | 42 |

Satu-satunya file yang dibuat audit ini adalah laporan baru ini di dalam `docs/audit/`, direktori yang sudah untracked pada baseline. Tidak ada source, test, config, package/dependency, schema, migration, database, data, runtime, atau file lain yang diubah. Semua 67 intentional deletions tetap dipertahankan.

Metadata ZIP sebelum/sesudah tidak berubah: `RekapBaris-01-Frontend.zip.zip` 1,541,418 byte; `RekapBaris-02-Backend.zip.zip` 161,448 byte; `next.config.zip` 502,064,021 byte. Arsip tidak dibuka, diekstrak, diubah, dipindahkan atau dihapus.

Tidak menjalankan test, build, server, aplikasi, browser, Prisma, seed, migration, runtime, PM2, database, VPS, production, staging, provider, atau layanan eksternal. Tidak ada operasi Git destruktif. Satu-satunya command validasi akhir adalah `git diff --check`; hasilnya dicatat setelah laporan dibuat.

## 13. Kesimpulan

**Kontrak desain cukup jelas untuk dibawa ke Gate 2H sebatas pengumpulan dan peninjauan bukti infrastruktur yang bersifat dokumenter.** Status infrastruktur dan verifier tetap **UNKNOWN** sampai operator memberikan bukti autentik dan ber-scope. Kontrak tidak membuat runtime aman atau resource tersedia.

Gate 2F blockers tidak dianggap selesai: payment webhook Next, direct Prisma, cleanup, API/target divergence, bypass entry points, trust-root/verifier custody, clean environment, egress, database identity, dan isolated storage tetap harus dibuktikan atau diputuskan sesuai gate di atas.

Gate 2G tidak mengimplementasikan perubahan, tidak memberikan approval Gate 2I/2K, dan tidak memulai gate berikutnya. Berhenti setelah laporan ini; tunggu persetujuan pengguna.
