# Gate 2H-R1 - Single VPS Testing-First Strategy Reassessment

**Jenis:** audit dokumenter read-only  
**Tanggal pemeriksaan:** 16 Desember 2026  
**Status Gate 2H-R1:** **NOT READY**  
**Status strategi:** strategi satu VPS testing-first adalah **keputusan desain yang dapat diterima sebagai rencana**, bukan bukti bahwa host/VPS, database, storage, network, atau credential sudah aman untuk testing.  
**Larangan:** laporan ini tidak memberi izin mengakses atau mengubah Helipod, VPS B, PostgreSQL, firewall, DNS, domain, storage, data, atau provider.

## 1. Keputusan arsitektur terbaru

Pengguna menetapkan strategi fase sebagai berikut:

1. VPS B Helipod/Jakarta digunakan khusus untuk testing selama seluruh migrasi Rekap Baris.
2. Testing dan production tidak dijalankan bersamaan.
3. Setelah migrasi, audit, dan verifikasi selesai, VPS yang sama dialihkan menjadi production.
4. Tidak ada VPS kedua pada fase ini.

Keputusan ini mengubah urutan pemakaian resource, bukan sifat kondisi aktual resource. Keputusan desain:

- **Disetujui sebagai target penggunaan:** satu VPS test-first, lalu production pada resource yang sama.
- **Belum disetujui sebagai izin implementasi:** tidak ada tindakan VPS, database, migration, seed, deployment, provider, atau pemindahan data yang diotorisasi oleh laporan ini.
- **Belum terbukti:** apakah VPS saat ini bersih atau memiliki data existing, apakah PostgreSQL memiliki database/role/data penting, apakah backup tersedia dan pulih, apakah storage dapat dipisahkan dari data existing, apakah firewall/egress aman, atau apakah trust verifier/credential test tersedia.

Website belum dipublikasikan tidak membuktikan database kosong atau environment production aman. This audit treats the existing VPS and PostgreSQL as potentially stateful and unknown.

## 2. Perbedaan desain dan kondisi aktual

| Aspek | Keputusan desain terbaru | Kondisi aktual yang terbukti | Kondisi belum diketahui |
|---|---|---|---|
| Host | Satu VPS B dipakai testing dulu, lalu production sesudah gate/approval. Tidak ada testing dan production bersamaan. | Dideskripsikan sebagai Helipod, VPS B, Jakarta, Ubuntu 22.04, 2 vCPU, RAM 4 GB, disk 60 GB. VPS belum dipublikasikan menurut konteks. | Identitas resource terkini, owner, masa berlaku, status/health, snapshot, disk free actual, data existing, dan konfigurasi aktif. |
| Database | Testing memakai database yang terisolasi secara logis dan aman; data existing harus dipertahankan sampai identitas/backup terverifikasi. | PostgreSQL sudah terpasang pada VPS yang sama. Source mendukung PostgreSQL/Prisma dan adapter membaca `DATABASE_URL`. | Cluster/database/role aktif, data existing, PostgreSQL version/config, backup, restore test, privilege, route, maupun target runtime. |
| Storage | Upload/cache/test files dipisahkan dari data yang akan dipertahankan dan production. | Source memiliki `UPLOAD_DIR`, `PRIVATE_UPLOAD_DIR`, dan default `uploads/`, `private-uploads/` relatif terhadap project. | Lokasi/mount/ACL existing, isi file, symlink/shared volume, capacity actual, retensi, backup dan recovery. |
| Network | Testing hanya pada layanan yang disetujui; no live provider; production exposure ditunda; peralihan melindungi endpoint/callback. | Repository mengandung konfigurasi Nginx/PM2/deploy production dan dokumentasi firewall TCP 443. Tidak ada bukti policy VPS aktual. | Firewall/ingress/egress actual, DNS/domain, public exposure, routes/peering, provider allowlist, dan status external provider. |
| Credential | Test dan production memiliki credential/reference terpisah; production credentials disiapkan atau rotasi saat transisi. | Repository/source memiliki nama variable untuk database, OAuth, Midtrans, SMTP, Fonnte, JWT. | Nilai/issuance/role/expiry/rotation actual, secret store, dan pemisahan test/production credential. |
| Trust/verifier | Evidence dan trust root independen wajib sebelum preflight implementation/runtime. | Gate 2G mendefinisikan trust/evidence contract; Gate 2E hanya memiliki unit-mock orchestrator. | Trust root, verifier identity/build digest, key custody, revocation, evidence binding, dan evidence resource aktor. |
| Test runner | Runner test terpisah dari production dan tidak mengakses VPS production lain. | Repository tidak membuktikan runner/CI terisolasi; existing unit tests/mocks tersedia. | Browser runner, host runner, disk/network isolation, capacity, akun test, fixture dan observability. |
| Transisi | Stop testing, secure test data, prepare production database/file, migrate with approval, reconfigure and verify. | Tidak ada bukti prosedur aktual atau tes recovery. | Owner approval, cutover window, data migration policy, rollback, DNS/endpoint timing, callback verification. |

## 3. Source dan evidence yang diperiksa

Dokumen dan source berikut direferensikan:

- [Gate 2H awal](./ADMIN_EVENT_SUMMARY_GATE_2H_DOCUMENTARY_INFRASTRUCTURE_EVIDENCE_REVIEW.md), status NOT READY.
- [Gate 2G contract](./ADMIN_EVENT_SUMMARY_GATE_2G_INTEGRATION_CONTRACT_AND_ENTRY_POINT_DESIGN.md).
- [Gate 1A infrastructure inventory](./ADMIN_EVENT_SUMMARY_GATE_1A_INFRASTRUCTURE_INVENTORY.md).
- [Gate 1D storage audit](./ADMIN_EVENT_SUMMARY_GATE_1D_FILE_STORAGE_AUDIT.md).
- [Test isolation design](./ADMIN_EVENT_SUMMARY_NEXT_STAGE_3G_TEST_ISOLATION_DESIGN.md).
- [Runtime readiness](./ADMIN_EVENT_SUMMARY_NEXT_STAGE_3G_RUNTIME_READINESS.md).
- [ecosystem.config.js](../../ecosystem.config.js).
- [deploy workflow](../../.github/workflows/deploy.yml).
- [backend/prisma-adapter.cjs](../../backend/prisma-adapter.cjs).
- [backend/server.cjs](../../backend/server.cjs).
- [README deployment evidence](../../README.md).

Pemeriksaan tidak termasuk dashboard Helipod, provider console, SSH/VPS content, `.env`, database, firewall, DNS, filesystem, atau resource external.

## 4. Matriks bukti A-G

| Area | Status | Bukti dokumenter lokal | Gap/bukti pemilik |
|---|---|---|---|
| **A. Host strategy** | **PARTIALLY VERIFIED** | Satu VPS test-first adalah keputusan desain terbaru. Konteks menyediakan provider Helipod, VPS B/Jakarta, Ubuntu 22.04, 2 vCPU, 4 GB RAM, 60 GB disk, dan pernyataan PostgreSQL terpasang. Repository mendokumentasikan VPS production sebelumnya. | Resource ID/tenant, owner, evidence configuration actual, availability/expiry, status published, OS package/security snapshot, actual free disk/memory/CPU, PM2/process/data state. |
| **B. Existing PostgreSQL/data** | **MISSING — REQUIRES OWNER EVIDENCE** | PostgreSQL source/adapter dan `DATABASE_URL`/Prisma ditemukan; PostgreSQL dinyatakan sudah terpasang pada VPS yang sama. | Cluster/database/role identities non-secret, data existing evidence, database size, backup existence/location/retention, restore test, no-touch list, ability to create test database/schema without modifying existing data, owner. |
| **C. Existing filesystem/uploads** | **PARTIALLY VERIFIED** / **MISSING — REQUIRES OWNER EVIDENCE** | Source mendefinisikan public/private upload roots and metadata; README/workflow mengarsipkan backup database, uploads dan private-uploads; 60 GB adalah disk documented. | Actual root/mount/ACL, existing files, backup inventory and recovery, cache/temp locations, disk free, symlink/reparse/mount/shared path, retention/cleanup. |
| **D. Testing-first capacity** | **PARTIALLY VERIFIED** | Kapasitas nominal 2 vCPU/4 GB/60 GB teridentifikasi; source adapter mengindikasikan satu 2-vCPU/4-GB VPS host PostgreSQL dan application pools. | Actual utilization/available capacity, peak build/migration/DB/backups, PostgreSQL memory, Next/Express/Vite/PM2/Nginx footprint, disk headroom, swap/temp/log growth. No measured consumption is available. |
| **E. Network/exposure** | **MISSING — REQUIRES OWNER EVIDENCE** | Source/README describes Cloudflare, Nginx, TCP 443 and production PM2. | Actual public exposure, inbound/outbound firewall, DNS/domain state, outbound provider blocks, route/peering to any production/staging/other resource, policy owner/date/expiry. |
| **F. Trust and provider isolation** | **MISSING — REQUIRES OWNER EVIDENCE** | Gate 2G requires trusted verifier/evidence; source has Midtrans, Google OAuth, SMTP, Fonnte/WhatsApp. | Trust root/verifier pin, key custody/rotation/revocation, test credential references, sandbox/sink or disable policy, independent outbound deny, provider callback/redirect list. |
| **G. Transition plan** | **NOT AVAILABLE AS IMPLEMENTED; VERIFIED AS REQUIRED DESIGN** | Repository defines backups, migrate status, manual migration approval and production PM2 deployment concepts. | Executable transition runbook, test stop proof, test data preservation, separate production DB preparation, migration mapping, restore/backup evidence, production secret rotation, cutover and rollback approval. |

### Matrix status normative

Hanya bukti lokal tidak cukup untuk PASS:

- `VERIFIED DOCUMENTARY` berarti source/contract/decision telah dituliskan atau ada, bukan bahwa resource aktif aman.
- `PARTIALLY VERIFIED` hanya untuk claim yang memiliki artefak tetapi kekurangan bukti state actual.
- `MISSING — REQUIRES OWNER EVIDENCE` harus ditutup dengan evidence non-secret pemilik/operator.

## 5. Database and existing data reassessment

PostgreSQL has been stated to be already installed. This reassessment does not assume empty, clean, or test-ready data.

Known:

- [backend/prisma-adapter.cjs](../../backend/prisma-adapter.cjs#L23-L42) reads `DATABASE_URL`; source does not prove target.
- `prisma/schema.prisma` represents application schema, but no evidence shows migration/fixture state in the existing server.
- Repository workflow backs up `rekapbaris_db` and upload directories before deployment/migration.
- Existing local/design reports explicitly say database/seed/target status is unknown and data existing must not be copied or reset.

Unknown and required:

1. PostgreSQL instance/version/config and listening scope.
2. Database names, owners and role names/privilege scope as non-secret inventory.
3. Whether a Rekap Baris database, staging database, personal database or another database already exists.
4. Whether existing data includes real users, events, transactions, PII, uploads or backups.
5. Presence, location, age, encryption, owner and retention of database and file backups.
6. Whether the latest backup has ever been restored successfully in an isolated environment.
7. Whether a separate test database/schema can be created without touching existing database objects or credentials.
8. Whether runtime and provisioning roles can be separated.

No database connection or query is performed. Therefore no actual database/cluster identity can be verified here.

**Decision:** Existing PostgreSQL/data is `MISSING — REQUIRES OWNER EVIDENCE`. A test database must not be assumed to exist, and existing data must not be migrated, reset, truncated or deleted until identity and backup evidence is approved.

## 6. Filesystem and upload reassessment

Source and audit evidence establish:

- public upload root defaults to `<projectRoot>/uploads`;
- private upload root defaults to `<projectRoot>/private-uploads`;
- environment overrides are supported by `UPLOAD_DIR` and `PRIVATE_UPLOAD_DIR`;
- voice notes, identity documents, payment proofs, roster photos and other private files may be stored locally;
- Next cache helper is a separate development cache concern and must not be used against production paths;
- workflow/README documents backup of database plus uploads/private-uploads.

The single-VPS testing-first plan makes preservation more sensitive:

- existing files must not be deleted or moved during test setup;
- test uploads must not share public/private roots with existing production-like files;
- test cleanup must not unlink existing files;
- private files must not be copied into browser fixtures, reports or logs;
- backup and restore design must preserve database-to-file consistency;
- production transition may require preserving existing file identities and metadata keys.

Disk 60 GB is a nominal capacity, not a measured allocation or free-space statement. No disk measurement or filesystem inspection was performed. The relationship between database storage, upload storage, backup storage, logs, Next cache and package/build files is unknown.

## 7. Testing-first feasibility and capacity risk

The 2-vCPU/4-GB/60-GB VPS is a plausible single-active-environment host only as a design candidate. It is not evidence of sufficient capacity.

### Risk matrix

| Resource | Known/documented | Unknown/measurement needed | Risk |
|---|---|---|---|
| CPU | 2 vCPU nominal | PostgreSQL, Next, Express, Vite/build if used, OS, backup jobs, peak concurrency | Build/test or migration may overrun; actual peak unavailable. |
| Memory | 4 GB nominal | PostgreSQL shared_buffers/work_mem, Node heaps, Next build memory, OS cache, swaps, PM2 | 4 GB may be insufficient for high-build/high-DB concurrent activity; no measured limits. |
| Disk | 60 GB nominal | Existing files/database/logs/backups/free space/overprovisioned/expansion | 60 GB can be consumed by database growth, uploads, backups, logs or Next cache; actual free space unknown. |
| Processes | PM2 production pattern exists | Service count and state, orphan processes, listener, restart policy | Testing and production process names must be stopped/isolated; no simultaneous runtime allowed. |

No values for consumption are invented. Actual capacity and performance remain **MISSING — REQUIRES OWNER EVIDENCE**.

The default source stack may run PostgreSQL + Express + Next + Vite during development, with multiple child services. Until evidence exists that only one test role is active and resource limits are controlled, the single VPS should not be used for runtime.

## 8. Network and exposure reassessment

Repository evidence shows:

- Cloudflare/Nginx/PM2 production deployment concepts;
- TCP 443 guidance;
- Express port 3000 and Next port 3001 in PM2/source;
- production workflow SSH/deploy and health endpoint access;
- no dedicated test subnet or test firewall policy in repository.

Not verified:

- whether the VPS currently accepts public HTTP/HTTPS;
- whether DNS/domain is already pointed;
- inbound firewall and SSH restrictions;
- outbound policy and provider egress;
- route/peering to production, staging or any other database/storage;
- whether GitHub Actions or external providers can reach the host;
- provider/sandbox/deny status for Midtrans, OAuth, SMTP and WhatsApp.

Testing first can reduce exposure if public ingress is prevented or restricted and external providers are denied, but no such evidence exists. Do not infer from the website not yet being published.

**Status:** `MISSING — REQUIRES OWNER EVIDENCE`.

## 9. Trust, credential, and provider reassessment

Gate 2G trust requirements remain mandatory:

- independent trust root and issuer;
- pinned verifier build identity;
- evidence subject/audience/scope/expiry/revocation;
- immutable config/trust/route/evidence digest binding;
- loader/verifier cannot be caller-selected or CLI/environment-selected;
- authenticated verification receipt.

For the single VPS, provider policy during testing should be:

| Provider | Testing policy | Evidence/decision required |
|---|---|---|
| PostgreSQL | Test database must be isolated and use test role/credential; existing data never touched without separate approval. | Owner/DBA evidence for test database, role, network and backup. |
| Midtrans | Disabled or sandbox only. Live transaction creation and notification callback prohibited. | Owner decision, sandbox credentials/reference, callback and egress evidence. |
| Google OAuth | Disabled or isolated test app. Live account/redirect must not be used. | Test app identity, approved callback, credential reference, owner. |
| SMTP | Disabled or sink/mock. No email to real recipients. | Provider/account/sink reference, deny-egrress evidence, owner. |
| WhatsApp/Fonnte | Disabled or approved non-live test/sink. No real notification. | Provider account/sandbox reference, token custody, owner/egrress. |
| Other providers | Block or enumerate. No implicit route. | Manifest/owner for each external provider. |

Credential values must not be placed in the report or `.env`; only non-secret references, scope, owner and expiry may be listed.

## 10. Testing-first resource plan

Recommended plan as design only:

1. Preserve and inventory existing VPS, database, files and backups before any testing action.
2. Obtain a named test environment profile and resource owner.
3. Confirm test DB and test storage can be created or assigned without touching existing data or production-like files.
4. Apply deny-network/egress and provider policy independently of application flags.
5. Separate application/DB/provisioning credentials and use synthetic test data.
6. Run only one application environment at a time.
7. Set upload/cache/temp allocation to test-only directories or volumes.
8. Disable voice-note cleanup until isolated test data and owner approval exist.
9. Disable live providers.
10. Leave trusted verifier, route manifest and attested evidence unresolved until evidence is supplied.
11. Record and stop the test profile after migration verification.
12. Perform transition to production only under a separate approval gate.

This is a resource plan, not an instruction to execute or an authorization to provision. Owner evidence and implementation approval remain required.

## 11. Transition plan: testing to production

The following requirements must be satisfied before transition. They are not complete by a documented strategy alone.

### 11.1 Stop testing and release resources

- Stop every test process and scheduled task, including cleanup, test callbacks and provider jobs.
- Confirm no test browser/session/child process remains through owner-approved process evidence.
- Freeze test data and record test evidence only as redacted/synthetic artifacts.
- No destructive cleanup is inferred until existing data and test data identities are verified.

### 11.2 Protect existing test and production-like data

- Inventory databases and file roots before cutover.
- Preserve existing database snapshot and upload/private-upload snapshot.
- Verify backups and restoration in an approved isolated recovery target.
- Keep test data, existing data and production data as explicitly separate sets until owner approval.
- Do not use test database as production simply because it ran on the single VPS.

### 11.3 Prepare production database

- Decide whether production DB is an independent, created database/schema or an approved migration of protected existing data.
- Use reviewed migrations; never migrate or seed until target identity is verified.
- Separate runtime and migration/provisioning roles.
- Apply least privilege, credential rotation and backup/restore procedure.

### 11.4 Data migration policy

- Enumerate source and destination, record count/field scope and PII treatment.
- No production PII into test.
- Test data should not silently overwrite production users, events, transactions or files.
- Migrations and data moves require checksum/count/reconciliation and rollback design.
- Existing database and file metadata must remain consistent.

### 11.5 Backup and recovery

- Create fresh backup immediately before cutover under owner-approved procedure.
- Verify backup integrity and restore into a non-destructive target.
- Document point-in-time and rollback window.
- Preserve upload/private-upload contents and metadata relation.

### 11.6 Production credentials

- Issue separate production secrets/credentials.
- Rotate test secrets and remove test credentials from runtime.
- Rotate database role, JWT/session, OAuth, Midtrans, SMTP, Fonnte and deployment credentials as applicable.
- Do not reveal/commit/copy secret values into reports or source.

### 11.7 Production configuration

- Set explicit database target and one canonical backend origin.
- Remove test fallbacks/allowlists and localhost defaults.
- Configure DNS/domain/TLS/Cloudflare/Nginx/PM2/Next/Express/Socket.IO/uploads.
- Ensure Express remains the business logic/persistence authority.
- Reconcile payment webhook/payment callback and direct Prisma route decisions.

### 11.8 Verification before publication

- Verify endpoint health and auth/session with approved synthetic/owner accounts.
- Verify authorization/role matrix and upload/private upload access.
- Verify database identity from an approved, separate procedure.
- Verify DNS/TLS/inbound and outbound policy.
- Verify provider callback/policy: live payment callback only after explicit approval and test.
- Verify backup/restore and rollback readiness.
- Obtain explicit operator and product/payment approval before deployment/publication.

## 12. Owner evidence still required

Required non-secret evidence includes:

1. VPS B resource ID, owner, region, capacity and current disk/memory snapshot.
2. Ubuntu 22.04 configuration/package baseline and security owner.
3. PostgreSQL cluster/database/role inventory and backup/restore evidence.
4. Confirmation and inventory of existing data and files.
5. Test database/schema creation plan that does not touch existing data.
6. File/volume/ACL/backup/retention inventory for uploads/private uploads/cache/temp.
7. Firewall/DNS/domain/public exposure and outbound policy exports.
8. Evidence no route/peering to other production/staging resources.
9. Provider disable/sandbox/sink decisions and egress evidence.
10. Trusted verifier/trust root/verifier build/key custody/revocation evidence.
11. Runner/fixture/account policy and disk/readiness evidence.
12. Explicit cutover approval and rollback owner.

Evidence may be redacted metadata and screenshots, but must not include secret values or connection strings.

## 13. Blockers and recommendation

The single VPS testing-first strategy is **architecture-compatible**, but it remains blocked by state evidence:

- VPS actual state and capacity are not measured.
- existing PostgreSQL/data and backups are unknown.
- existing filesystem/uploads/backups are unknown.
- test and production network exposure policy is unknown.
- outbound providers and credentials are unknown.
- trusted verifier/trust root are not established.
- transition/rollback and restore have not been demonstrated.
- no test runner or owner fixture policy is verified.

Recommended next activity: obtain/record documentary evidence in the owner evidence list. Do not SSH or alter the VPS while evidence is collected. This audit does not authorize implementation.

## 14. Gate 2H-R1 decision

**Status: NOT READY.**

Gate 2H-R1 recognizes that the single VPS testing-first strategy is a valid design decision. It also preserves all prior Gate 2H findings and adds:

- existing VPS/database/storage state remains unknown;
- 2 vCPU/4 GB/60 GB is nominal and actual use is not measured;
- testing and production must remain one-at-a-time with a protected cutover;
- existing data/backups/uploads must be inventoried and protected;
- no database testing or transition can start until owner evidence and separate approval are available.

Gate 2H-R1 does not:

- provide implementation permission for Gate 2I;
- provide runtime permission for Gate 2K;
- authorize VPS/SSH/database/network/firewall/storage/provider changes;
- authorize migration, seed, reset, deployment or backup/restore execution.

## 15. Git baseline and final activity

| Item | Before audit | After audit |
|---|---|---|
| Branch | `audit/master-repository` | `audit/master-repository` |
| HEAD | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` |
| Modified | 42 | 42 |
| Deleted | 67 | 67 |
| Untracked status entries | 35 | 35 |
| Added report | None | One Gate 2H-R1 report |

No source, test, config, package manifest, schema, migration, database, data, deployment, VPS, provider, firewall, DNS, storage or ZIP was changed or accessed. The only permitted final code check is `git diff --check`. 67 intentional deletions and the `struktur menu/` deletions remain untouched.
