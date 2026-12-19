# Gate 2H-R3 - Owner Confirmation Reassessment and Testing-First Readiness

**Jenis:** reassessment evidence pemilik read-only  
**Tanggal pemeriksaan:** 16 Desember 2026  
**Status Gate 2H-R3:** **NOT READY**  
**Owner confirmations:** telah diterima sebagai pernyataan pemilik, bukan bukti independen.  
**Gate 2I:** belum disetujui.  
**Gate 2K:** belum disetujui.

Dokumen ini membedakan konfirmasi pemilik dari dokumentasi repository dan verifikasi independen. Konfirmasi pemilik dapat menutup beberapa ambiguity tentang izin reset atau penghentian, tetapi tidak membuktikan state aktual VPS, database, storage, firewall, outbound egress, snapshot, backup restore, credential atau proses runtime.

## 1. Ringkasan executive

Pemilik mengonfirmasi penggunaan VPS B Helipod untuk strategi testing-first dan memberikan keputusan penting:

- kapasitas host terkonfirmasi: 2 vCPU, 4 GB RAM, 60 GB SSD, Ubuntu 22.04;
- PostgreSQL terpasang lokal pada VPS;
- data aplikasi lama boleh di-reset;
- upload lama boleh di-reset;
- struktur/schema, relasi, constraint, indeks, migration history relevan, workflow dan business logic harus dipertahankan;
- aplikasi lama Vite + Express tidak melayani event aktif dan tidak menerima transaksi/data baru;
- paid auto-backup tidak aktif;
- manual snapshot tersedia;
- inbound firewall membuka TCP 22, 80, 443 dan ICMP;
- outbound default allow;
- pemilik belum perlu perubahan firewall.

Konfirmasi tersebut meningkatkan kesiapan untuk perencanaan migrasi dan memberikan otorisasi kebijakan untuk penghentian/reset yang mungkin dilakukan pada tahap terpisah. Konfirmasi tidak mengizinkan audit ini atau agent untuk:

- SSH ke VPS;
- menghentikan PM2/process;
- mengubah firewall atau network;
- membuat atau menghapus database/schema;
- menghapus upload/file;
- menjalankan migration/seed/backup/restore;
- mengakses `.env`, secret atau data existing.

Status keseluruhan tetap **NOT READY** untuk semua tujuan yang memerlukan verifikasi teknis/implementasi.

## 2. Sumber yang dievaluasi

- [Gate 2H documentary evidence review](./ADMIN_EVENT_SUMMARY_GATE_2H_DOCUMENTARY_INFRASTRUCTURE_EVIDENCE_REVIEW.md)
- [Gate 2H-R1 single-VPS reassessment](./ADMIN_EVENT_SUMMARY_GATE_2H_SINGLE_VPS_TESTING_FIRST_REASSESSMENT.md)
- [Gate 2H-R2 evidence closure plan](./ADMIN_EVENT_SUMMARY_GATE_2H_R2_EVIDENCE_CLOSURE_PLAN.md)
- [Gate 2G integration contract](./ADMIN_EVENT_SUMMARY_GATE_2G_INTEGRATION_CONTRACT_AND_ENTRY_POINT_DESIGN.md)
- [ecosystem.config.js](../../ecosystem.config.js)
- [Nginx config](../../deploy/nginx/rekapbaris.conf)
- [workflow deploy](../../.github/workflows/deploy.yml)

Konfirmasi pemilik dalam tugas ini tidak diverifikasi terhadap dashboard Helipod atau VPS, tetapi diterapkan sebagai `Owner-confirmed`.

## 3. Evidence register

### 3.1 Ketegori evidence

- **Owner-confirmed:** pernyataan pemilik yang diberikan untuk keputusan/policy.
- **Documentary evidence:** artefak repository atau laporan yang mencatat konfigurasi/desain.
- **Independently verified:** bukti teknis yang diperoleh melalui pemeriksaan terpisah dan terukur; saat ini belum tersedia untuk kondisi VPS aktual.
- **Still missing:** bukti yang belum diberikan atau belum terverifikasi.

| ID | Evidence | Owner-confirmed | Documentary evidence | Independently verified | Still missing |
|---|---|---|---|---|---|
| E-H1 | VPS B Helipod, 2 vCPU, 4 GB RAM, 60 GB SSD, Ubuntu 22.04 | Ya, resource specification. | README mencatat VPS B Jakarta dengan spesifikasi tersebut dan Ubuntu 22.04. | Tidak ada kontrol dashboard/host saat ini. | Resource/tenant ID, owner/expiry, capacity dan free disk actual saat assessment, OS package/security state. |
| E-H2 | PostgreSQL terinstal lokal pada VPS | Ya, placement PostgreSQL lokal. | Adapter/Prisma, README dan PM2 evidence mendukung host PostgreSQL lokal. | Tidak ada koneksi/inventory actual. | Cluster/database/role/version, listening scope, database target, role privilege dan target existing. |
| E-H3 | Database lama berisi data aplikasi versi lama; data boleh di-reset | Ya, permis/reset dan sifat lama. | R1/R2/R3 prior reports already warn existing data must not be assumed empty. | Tidak ada inventaris data aktual. | Database list, data category/count range, which database belongs to app, migration history, backup and restore state. |
| E-H4 | Upload lama boleh di-reset | Ya, permis reset file lama. | Gate 1D identifies public/private upload roots, private file categories and source path defaults. | Tidak ada pemeriksaan remote path. | Actual root/mount/ACL, contents, symlinks/shared paths, cache/temp, backup scope and paths not intended for reset. |
| E-H5 | Skema/relasi/constraint/index/migration history/workflow/business logic dipertahankan | Ya, sebagai requirement owner. | Schema/migrations/source exist in repository; relevant history and migration state may differ from current VPS. | Tidak ada inventory atau diff terhadap database actual. | Database migration state, drift, constraints/indexes, applied migration history and exact preservation baseline. |
| E-H6 | Aplikasi lama Vite+Express tidak melayani event aktif dan tidak menerima transaksi/data baru | Ya, scope lama. | PM2 config documents Express/Next production processes; source documents Vite/Express entrypoints. | Tidak ada pemeriksaan PM2/process/listener/public endpoint saat ini. | Active process names, startup config, port/listener, Nginx upstream, current health and dependent services. |
| E-H7 | Paid auto-backup tidak aktif | Ya. | README/workflow describes manual or deploy-time backup, not a tested paid backup. | Tidak ada pemeriksaan backup service. | Manual snapshot existence/location/age/completeness/owner and successful restore evidence. |
| E-H8 | Manual snapshot tersedia | Ya, ada snapshot menurut owner. | Gate 2H-R1/R2 require snapshot/restore evidence. | Tidak ada verifikasi snapshot content, integrity or restorable state. | Snapshot ID/location/age/type, scope, integrity, restore test and recovery owner. |
| E-H9 | Firewall membuka TCP 22, 80, 443, ICMP; outbound default allow | Ya, owner state. | README/source mention port 22/80/443 and firewall dashboard. | Tidak ada export/effective policy verification. | Inbound/outbound effective policy, process/host scope, DNS/proxy/IPv6, route/peering and provider egress rules. |
| E-H10 | Pemilik menyatakan belum perlu firewall change | Ya, policy decision. | Repository has no test policy and no dedicated test firewall evidence. | Tidak ada effective policy technical check. | Outbound block/deny-not-live, no-route production/staging and provider exception policy. |

### 3.2 Konfirmasi yang mengubah prioritas

Pemilik telah menutup beberapa keputusan kebijakan:

- VPS tidak perlu dipertahankan sebagai production-surface karena aplikasi lama tidak aktif.
- Data lama dan upload lama boleh di-reset.
- Database/skema tidak boleh diganti secara sembarang; preserve constraints/history/workflow/business logic.
- Auto-backup paid tidak menjadi asumsi.
- Firewall tidak perlu diubah oleh pemilik; dengan demikian outbound default allow tetap merupakan gap material.

Konfirmasi tidak menurunkan kebutuhan:

- inventory database/file;
- snapshot and restore proof;
- target database/path identification;
- independent network verification;
- provider/credential isolation;
- trusted verifier/trust root.

## 4. Fresh start evaluation

### 4.1 Yang boleh di-reset

Owner-confirmed:

- isi data aplikasi lama dalam scope database yang benar-benar dipastikan sebagai database lama;
- direktori/file upload lama dalam scope yang benar-benar dipastikan sebagai upload lama;
- cache/temp lama hanya jika termasuk scope inventory dan bukti ownership yang disetujui.

Status reset merupakan keputusan bisnis/owner, bukan bukti bahwa reset aman untuk dijalankan.

### 4.2 Yang harus dipertahankan

The following must be preserved and reconciled even during a fresh start:

- Prisma schema and migration history yang relevan;
- table/column names and relationships;
- primary/foreign keys;
- unique constraints and check constraints;
- indexes and query-critical structure;
- enum/type and business predicates;
- roles and permission semantics;
- migration state and deployment history;
- Express business logic and authorization;
- webhook/payment flow, until separately reviewed;
- existing account/role policy unless explicitly and separately approved for migration.

No schema replacement or `drop schema` is approved by this report. There must be no destructive schema recreation based on assumptions.

### 4.3 Prasyarat sebelum reset

Before any future reset action:

1. Identify the exact database/cluster and confirm it is the old application database.
2. Inventory databases and roles to ensure no personal/system/unknown database is included.
3. Inventory migration history and applied schema, drift and relevant constraints/indexes.
4. Inventory public/private upload roots and mount/ACL/realpath.
5. Inventory files and classify old files vs shared/system/user/unknown files.
6. Create manual snapshot for database and file scope.
7. Verify snapshot manifest/integrity and successful recovery into an approved non-destructive target.
8. Record rollback owner, recovery window and stop criteria.
9. Obtain explicit approval for exact database and directory targets.
10. Confirm no application/service/job writes to the target during reset.
11. Execute only an approved reset/migration plan; no wildcard/drop against shared targets.

No reset can proceed from owner confirmation alone. Current target identity and snapshot success remain blockers.

## 5. Old application shutdown reassessment

Owner-confirmed that Vite + Express old app has no active event and no active transaction/data intake. This removes the presumption of active business traffic, but it does not prove that no process, scheduler or listener remains.

### 5.1 Shutdown planning prerequisites

Before any future stop action, inventory:

1. **Processes and services**
   - PM2 process names for Express and Next/Vite.
   - systemd/cron/supervisor/other service entries.
   - scheduled cleanup, cron, queue or webhook callbacks.

2. **PM2 and startup configuration**
   - ecosystem config currently effective.
   - startup script and reboot behavior.
   - process cwd, script, args, env mode, autorestart and cluster/fork mode.

3. **Ports and reverse proxy**
   - listeners on 3000, 3001, Nginx 80/443 and any other app port.
   - Nginx upstreams, server_name, proxy routes and certificate/DNS state.

4. **PostgreSQL service and dependencies**
   - PostgreSQL service state and startup mode.
   - database roles/apps that depend on it.
   - no test process, migration or backup job that may write.

5. **Upload and private upload paths**
   - exact effective `UPLOAD_DIR`, `PRIVATE_UPLOAD_DIR`;
   - project defaults and mount/ACL;
   - public/private serving routes;
   - voice-notes and cleanup paths.

6. **Target confirmation**
   - confirm process names and listeners belong to old app;
   - confirm no child/descendant or external caller depends on them;
   - confirm DNS/domain and public exposure point to old app or should be disabled;
   - obtain explicit stop/cutover approval.

### 5.2 Planned shutdown sequence

This sequence is design-only and cannot be executed by this audit:

1. inventory and freeze evidence;
2. confirm no active event/transaction/callback;
3. snapshot database and upload scope;
4. disable external callbacks/providers only under separate approval;
5. stop only owner-approved app processes;
6. stop or isolate reverse proxy/listeners only after target identity is confirmed;
7. verify processes/ports are stopped through independently approved evidence;
8. retain evidence and rollback procedure.

No stop, kill, disable, uninstall or cleanup is performed here.

## 6. Updated blocker register

| Blocker | Previous status | Owner confirmation effect | Current status | Independent evidence still required |
|---|---|---|---|---|
| VPS identity/owner/expiry | Missing | Capacity/spec and owner test plan confirmed. | **PARTIALLY OWNER-CONFIRMED** | Actual resource ID/tenant/owner/expiry and dashboard snapshot. |
| PostgreSQL/data existing | Missing | PostgreSQL local and old data reset allowed. | **STILL OPEN** | Exact database/role/version/inventory, old target identity and no-other-database scope. |
| Schema/relational preservation | Missing | Owner requires preservation. | **STILL OPEN** | Migration history/applied state, constraints/indexes/drift baseline and approval of relevant migrations. |
| Backup/snapshot/restore | Missing | Manual snapshot exists and paid auto-backup inactive. | **STILL OPEN** | Snapshot location/age/scope, integrity, successful restore evidence and recovery owner. |
| Upload/private upload storage | Missing | Old upload reset allowed. | **STILL OPEN** | Actual root/mount/ACL, existing file/category inventory, shared path exclusion and backup scope. |
| Database/storage identity | Missing | Existing old data may be replaced. | **STILL OPEN** | Exact target database and directory identity; no ambiguity around system/shared files. |
| Runtime entrypoint/PM2 | Missing | Vite+Express no active events. | **STILL OPEN** | PM2 process/config, startup, listener/ports, Nginx routes and target process identity. |
| Route/API/proxy coverage | Missing | No owner confirmation of effective route state. | **STILL OPEN** | Exhaustive route manifest, Next/Vite/Express/Nginx effective precedence and direct Prisma route decision. |
| Inbound firewall | Owner-confirmed | TCP 22/80/443/ICMP confirmed; no change required. | **OWNER-CONFIRMED / NOT INDEPENDENTLY VERIFIED** | Effective rule export or independently controlled verification. |
| Outbound egress/default allow | Missing | Outbound remains default allow. | **CRITICAL BLOCKER** | Effective deny-block policy for providers/production/staging routes, scope and policy owner. |
| Credential/provider isolation | Missing | No owner confirmation of live provider isolation. | **CRITICAL BLOCKER** | Test credential references, sandbox/live policy for Midtrans/OAuth/SMTP/Fonnte/others and effective egress. |
| Trusted verifier/trust root | Missing | No owner evidence supplied. | **CRITICAL BLOCKER** | Trust root, verifier build, key custody/rotation/revocation, evidence binding and replacement prevention. |
| Isolated test runner | Missing | No owner confirmation. | **OPEN / CONTINGENT** | Required if browser/E2E is used: runner host, network/filesystem isolation, capacity and fixtures. |
| Capacity actual | Nominal only | 2 vCPU/4 GB/60 GB confirmed. | **PARTIALLY OWNER-CONFIRMED** | Free disk/memory/CPU actual, peak build/migration/log/snapshot headroom. |
| Snapshot/restore | Missing | Manual snapshot exists. | **STILL OPEN** | Snapshot success and restore test. |

## 7. Readiness assessment

| Stage | Readiness | Rationale | Conditions for future readiness |
|---|---|---|---|
| Planning migration | **READY WITH SAFETY CONDITIONS** | Owner has confirmed VPS capacity, old data/upload reset permission and preservation requirements. | Use separate migration plan, exact database/upload inventory and preserve migration schema/workflow. Planning must not imply reset/implementation authorization. |
| Stopping old application | **NOT READY** | Owner says no active event/transaction, but PM2/process/listeners/Nginx/PostgreSQL dependencies are not inventoried independently. | Stop plan approval after process/service/listener/upload/PostgreSQL inventory and snapshot/rollback are complete. |
| Reset database/upload | **NOT READY** | Reset is owner-approved as a policy but target identity, inventory and snapshot restore remain open. | Exact database and roots identified; migration history preserved; manual snapshot integrity and restore success; no shared/unknown target; explicit implementation approval. |
| Gate 2I | **NOT READY** | Architectural contract exists but runtime/evidence/target/egress/verifier blockers remain open. | Close P0/P1 required evidence, owner decisions, route/entrypoint coverage and implementation approval. |
| Gate 2K | **NOT READY** | No runtime infrastructure or effective isolation evidence. | Gate 2H PASS, Gate 2I/2J pass, isolated runtime evidence, snapshot/restore, controlled runtime approval and stop/rollback plan. |

## 8. Fresh-start migration guardrails

1. Preserve repository schema/migration history and review database drift.
2. Inventory existing database and file scope before reset.
3. Use manual snapshot before destructive actions.
4. Verify snapshot recovery before reset.
5. Do not drop schema or recreate without approved design.
6. Use exact database and directory identifiers, never wildcard/shared targets.
7. Keep Express as the one business-logic/persistence authority.
8. Preserve payment callback semantics and direct-Prisma route decision.
9. Keep cleanup, live provider and external egress disabled until independently verified.
10. Stop old app only after separate approval and complete process/listener dependency inventory.
11. Keep test and production process names/configuration one-at-a-time.
12. Preserve rollback and cutover owner evidence.

## 9. Evidence still required

Immediate documentary evidence:

- screenshot/export of VPS resource ID and owner/expiry (no secrets);
- PostgreSQL/database/role/version inventory (no connection string);
- backup/snapshot inventory and restore test record;
- upload/private/upload/cache/temp path inventory;
- effective firewall rule export and DNS/domain exposure summary;
- provider disable/sandbox decision and credential reference scope;
- PM2/Nginx/process/port/startup inventory;
- migration history and schema drift preservation baseline.

Evidence requiring controlled technical verification:

- snapshot and restore success;
- database exact identity and role separation;
- filesystem realpath/mount/ACL;
- outbound effective deny/no-route;
- process and listener inventory;
- trusted verifier/receipt behavior;
- isolated runner behavior if used;
- route coverage and direct Prisma bypass closure.

## 10. Status Gate

- **Gate 2H:** NOT READY. Owner confirmations reduce some policy ambiguity, but independent and technical evidence remains missing.
- **Gate 2I:** NOT APPROVED. Migration planning may proceed only under planning scope; implementation not authorized.
- **Gate 2K:** NOT APPROVED. Runtime test, DB reset, server, browser or provider is not authorized.

No PASS can be inferred from owner permission for reset, no active event, or a firewall configuration that still leaves outbound default allow.

## 11. Git baseline and verification

| Item | Before | After |
|---|---|---|
| Branch | `audit/master-repository` | `audit/master-repository` |
| HEAD | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` |
| Modified | 42 | 42 |
| Deleted | 67 | 67 |
| Untracked | 35 | 35 |
| Added report | None | One R3 reassessment report |

No source, test, config, package manifest, database, data, VPS, provider, network, firewall, storage, backup, ZIP or application process was changed or accessed.

## 12. Final statement

Owner-confirmed facts are recorded as owner evidence. They are not treated as independent verification. Migration planning is the only stage with a conditional readiness; old-app stop and database/upload reset require additional inventory, snapshot/restore, target confirmation and separate approval. Gate 2H remains NOT READY, and Gate 2I/2K remain unapproved.
