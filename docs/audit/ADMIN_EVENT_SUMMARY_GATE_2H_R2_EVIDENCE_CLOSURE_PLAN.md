# Gate 2H-R2 - Evidence Closure Plan (Single VPS Testing-First)

**Jenis:** rencana penutupan bukti dokumenter read-only  
**Tanggal pemeriksaan:** 16 Desember 2026  
**Status dokumen:** `NOT READY - evidence closure plan`  
**Gate 2H:** tetap `NOT READY` sampai bukti wajib diverifikasi.  
**Gate 2I:** belum disetujui.  
**Gate 2K:** belum disetujui.

Dokumen ini adalah rencana untuk mengumpulkan dan memverifikasi bukti. Dokumen ini bukan bukti bahwa VPS, PostgreSQL, storage, network, provider, verifier, atau runner sudah aman. Tidak ada resource aktual yang diperiksa atau diubah dalam penyusunan rencana ini.

## 1. Executive summary

Keputusan strategi satu VPS testing-first adalah arsitektur yang dapat direncanakan: VPS B dipakai khusus testing, tidak ada testing dan production bersamaan, lalu dialihkan menjadi production setelah migrasi dan verifikasi selesai. Keputusan itu tidak menyelesaikan kondisi aktual VPS.

Tiga laporan yang menjadi basis menemukan kondisi berikut:

- [Gate 2H awal](./ADMIN_EVENT_SUMMARY_GATE_2H_DOCUMENTARY_INFRASTRUCTURE_EVIDENCE_REVIEW.md) menyimpulkan NOT READY karena host test, database test, jaringan/egress, storage, trust root/verifier, runner dan credential belum terbukti.
- [Gate 2H-R1](./ADMIN_EVENT_SUMMARY_GATE_2H_SINGLE_VPS_TESTING_FIRST_REASSESSMENT.md) mempertahankan NOT READY dan menambahkan kebutuhan perlindungan PostgreSQL/data existing, backup/restore, filesystem existing, kapasitas aktual dan transisi.
- [Gate 2G](./ADMIN_EVENT_SUMMARY_GATE_2G_INTEGRATION_CONTRACT_AND_ENTRY_POINT_DESIGN.md) memberikan kontrak canonical config/evidence/trust, route, side-effect dan launcher, tetapi masih bergantung pada evidence dan approval pemilik.

Register ini mencakup **12 blocker**. Delapan blocker wajib ditutup sebelum Gate 2I dipertimbangkan; empat blocker dapat memerlukan bukti tambahan pada fase runtime terkontrol atau berada sebagai keputusan pemilik terpisah. Tidak ada item yang lulus karena rencana, janji pengumpulan, atau ketidakhadiran bukti repository.

## 2. Cakupan dan batas

Penutupan bukti dilakukan oleh pemilik melalui dashboard atau dokumentasi resmi. Audit ini tidak:

- melakukan SSH atau login;
- menghubungkan/menjalankan PostgreSQL;
- membaca atau mencetak `.env` atau secret;
- membuka koneksi/provider atau melakukan network probe;
- mengakses VPS filesystem atau data existing;
- mengubah firewall, DNS, domain, network, storage, backup atau resource;
- menjalankan aplikasi, PM2, Prisma, migration, seed, browser atau runtime;
- mengubah source/config/data/ZIP atau melakukan operasi Git destruktif.

Evidence diterima hanya dalam bentuk non-secret: resource ID, nama jaringan, status, owner, tanggal/expiry, scope, digest/build ID, policy export teredaksi, dan checklist sistem. Password, token, private key, connection string, dump database, PII, atau screenshot yang memperlihatkan secret tidak diminta.

## 3. Blocker register

| ID | Prioritas | Temuan dan sumber | Bukti belum tersedia | Mengapa diperlukan | Pihak konfirmasi | Bentuk bukti non-secret yang diterima | Criteria PASS / FAIL | Bisa diperoleh tanpa akses teknis langsung? |
|---|---|---|---|---|---|---|---|---|
| B1 | P0 | Identitas, kepemilikan, masa berlaku dan status VPS belum terbukti. R2-R1 menyatakan identitas/owner/expiry/state actual unknown. Gate 2H awal juga menilai host test belum ada. | Resource ID/tenant VPS B, provider account, owner, region Jakarta, Ubuntu 22.04, kapasitas 2 vCPU/4 GB/60 GB, creation/expiry/renewal, status website published dan approval operasional. | Untuk memastikan satu resource dimaksudkan sebagai test-first, bukan resource lain atau resource production aktif. | Pemilik VPS / pemilik aplikasi | Inventory dashboard teredaksi, resource detail PDF/screenshot tanpa secret, owner/expiry statement, tenant/project ID. | PASS: resource yang sama dipetakan ke satu owner dan masa berlaku, tidak ada pemakaian production lain, evidence berlaku. FAIL: resource ambigu, tidak ada owner/expiry, atau ada host production lain yang mungkin dipakai. | Ya, melalui Helipod dashboard/doc/export. |
| B2 | P0 | PostgreSQL sudah dinyatakan terpasang, tetapi cluster/database/role/data existing tidak diketahui. R2-R1 menandai Existing PostgreSQL/data MISSING. | Non-secret inventory cluster/database/role, engine/version, owner, database content indicator, apakah data existing ada, database mana yang harus dipertahankan, dan apakah test database/schema dapat dibuat terpisah. | Keputusan testing tidak boleh menyentuh atau menganggap kosong database existing. | Pemilik database / pemilik VPS | Redacted inventory, confirmation form, role/principal names only, database state category (empty/has-data/unknown), no secret. | PASS: DB/data existing diinventarisasi, test target terpisah atau creation plan dapat membuktikan no-touch existing. FAIL: database bukan empty atau mungkin berisi data tanpa inventory, no-touch plan tidak jelas. | Sebagian: status/data-existence and owner can be confirmed manually; exact technical identity and separation require controlled technical verification later. |
| B3 | P0 | Belum ada bukti backup dan kemampuan restore. R2-R1 menyatakan backup/restore belum didemonstrasikan. | Backup database dan upload/private-upload existence, location, owner, age/retention, restore-last-tested, consistency scope, dan recovery responsibility. Tidak meminta dump atau PII. | Untuk melindungi existing data sebelum testing or transition. | Pemilik database / pemilik storage / pemilik VPS | Backup policy, inventory row, latest-success/redacted status, restore test record, retention/owner, no secret/dump. | PASS: backup inventory and successful restore evidence exist for scope, recovery owner and rollback window clear. FAIL: backup absent/unknown, never restored, scope incomplete, or restore not owner-approved. | Ya untuk policy/status, tetapi restore success itself needs a later controlled recovery test. |
| B4 | P0 | Lokasi upload publik/privat, cache, temp dan existing files tidak terbukti terpisah. Gate 1D/R2-R1 mencatat default source dan unknown actual state. | Canonical public/private upload roots, mount/volume/ACL, existing-file inventory category, cache/temp locations, backup scope, ownership/retention and no-shared-production-path statement. | Testing must not overwrite, move or clean existing uploads, and test storage must not become production storage accidentally. | Pemilik storage / pemilik VPS / pemilik aplikasi | Path allocation list as non-secret, volume/mount ID, ACL/export teredaksi, existing-data class, backup/retention plan. | PASS: test allocations separated and existing data preserved; canonical roots and cleanup boundary are explicit. FAIL: root/shared/mount unknown, existing files unprotected, or cleanup could touch existing data. | Sebagian: owner inventory possible via dashboard/docs; canonical path, mount and ACL final proof requires controlled host review. |
| B5 | P0 | Kapasitas aktual VPS 2 vCPU/4 GB/60 GB tidak terukur. R2-R1 menyatakan actual utilization unknown. | Current CPU/RAM/disk/free space, swap/log/cache growth, PostgreSQL/Node/Next/PM2 headroom and peak build/migration/backup estimate from measurements or owner-approved snapshot. | Satu-active-environment plan can exceed resources during build, migration or backup. | Pemilik VPS / pemilik database | Redacted current capacity snapshot, resource alert/config, disk free and memory/CPU utilization at approved snapshot. No credentials. | PASS: evidence shows sufficient headroom and one environment can run within limits with explicit stop margin. FAIL: disk low, memory/CPU unknown or peak cannot fit within 4 GB/60 GB. | Yes, only if owner supplies existing authorized snapshot; no remote probing. It cannot be self-measured from repository. |
| B6 | P0 | Inbound exposure and public DNS/domain state are unknown. Gate 2H/R2-R1 identify missing firewall/DNS evidence. | Inbound port policy, SSH restriction, public HTTP/HTTPS/DNS state, current exposure, website publication status, policy owner and expiry. | Testing first requires minimizing public ingress and preventing unintended production exposure. | Pemilik VPS / pemilik network / pemilik DNS | Firewall rule summary, public endpoint inventory, DNS zone record summary, policy owner/date. No secret/credentials. | PASS: explicit test ingress restriction and owner-verified DNS/exposure state. FAIL: public domain/listeners or SSH/HTTP rules unknown or broad. | Yes via redacted dashboard/official exports. |
| B7 | P0 | Outbound egress and no-production-route policy belum terbukti. Gate 2H/2G require deny-by-default and route isolation. | Outbound allow/deny policy, provider exceptions, DNS/proxy/IPv4/IPv6 scope, no route/peering to production/staging/other database and policy owner/date. | Prevent test runtime from reaching production DB, live provider or unapproved external endpoints. | Pemilik network / pemilik VPS | Firewall policy export teredaksi, route summary, provider allowlist/deny list, egress owner/date/expiry. | PASS: deny-by-default is documented and effective scope includes test host/process, no production/staging route. FAIL: only app flags exist, policy unknown, or live-provider route not blocked. | Some: policy exports possible manually, but effective runtime deny requires a later approved controlled check. |
| B8 | P0 | Credential isolation for DB and runtime is unknown. Gate 2H-R1/2G require test and production references separated. | Non-secret credential reference inventory and scope/owner/expiry/rotation for PostgreSQL, JWT/session, OAuth, Midtrans, SMTP, Fonnte and deployment. | Prevent test credentials, production credentials or broad privileges from crossing environments. | Pemilik database / pemilik aplikasi / pemilik provider | Reference IDs, scope/role, owner, expiry/rotation date, sandbox/live status. No secret value. | PASS: distinct test references and least-privilege scopes with rotation/expiry and no live-production cross-access. FAIL: credential use is unknown/shared or no test vs production separation. | Yes by owner confirmation if it excludes values. |
| B9 | P1 | External provider isolation decision is missing for Midtrans, Google OAuth, SMTP, Fonnte/WhatsApp and other providers. Gate 2G/2H identify active/live unknown. | Explicit disable/sandbox/sink decision per provider, test account/app reference, callback/redirect scope, outbound route policy and owner approval. | Testing must not create live transactions, notifications, email or callback actions. | Pemilik aplikasi / pemilik payment / pemilik email / pemilik komunikasi | Redacted provider account mode, sandbox/live status, callback allowlist, provider owner/approval. | PASS: every provider is disabled or sandbox/sink-only and egress no live route. FAIL: live mode possible or owner decision missing. | Yes via provider dashboard metadata and owner confirmation, but effective no-egress check remains a later technical gate. |
| B10 | P0 | Trusted verifier/trust root implementation and custody are not established. Gate 2G marks this a BLOCKER. | Trust anchor issuer/key ID non-secret, pinned verifier build ID, code custody, evidence ID/subject/audience/scope, key rotation/revocation/expiry owner and receipt authentication. | Prevent arbitrary caller/verifier or CLI/environment from making preflight appear authentic. | Pemilik security / pemilik aplikasi / pemilik infra | Trust policy export, key identifier/fingerprint non-secret, verifier build digest, evidence sample with redacted fields, revocation owner/date. | PASS: fixed verifier identity, pinned trust root, signed binding, revocation/freshness and no caller selection. FAIL: callback `{ ok:true }`, env/CLI trust selection or missing revocation/build evidence. | Partly: some design and ownership evidence is documentary; cryptographic implementation effectiveness cannot be proven until implementation and controlled unit/static verification. |
| B11 | P1 | Isolated test runner and browser runner not proven. Gate 2H-G identifies runner/fixture gap. | Host/identity, owner, disk/free capacity, network/filesystem isolation, account/fixture policy and no-production route; browser only if required. | Prevent test tools, browser sessions or fixtures from reaching production or exposing PII/token/cookie. | Pemilik test / pemilik infrastruktur / pemilik aplikasi | Redacted runner resource ID, isolation/export, capacity snapshot, synthetic account/fixture policy. | PASS: dedicated/controlled runner, scoped network/filesystem, synthetic fixture policy and no production provider route. FAIL: unknown runner host, production route possible or real PII/secrets in fixtures. | Yes for owner/resource metadata; effective isolation and browser behavior require later controlled runtime review. |
| B12 | P1 | Transition testing-to-production has no owner-approved runbook, rollback or cutover evidence. R2-R1 lists protection, backup, migration, credential rotation and verification requirements. | Stop-testing criteria, test data freeze, existing data protection, production DB preparation decision, migration policy, backup/restore, credential rotation, DNS/config cutover, endpoint/payment/auth verification and explicit approvals. | Single VPS is testing-first but must become production safely and without data loss or test data pollution. | Pemilik aplikasi / pemilik database / pemilik payment / pemilik VPS | Signed/dated checklist, runbook, rollback owner/window, backup/restore record, migration/reconciliation template, cutover approval. | PASS: complete owner-approved sequence with rollback and no test-to-production data assumption. FAIL: test DB can be reused directly without decision, no backup/rollback or payment/cutover approval. | Yes as documentary runbook/decision evidence; execution evidence cannot exist before controlled implementation/runtime gate. |

## 4. Owner evidence worksheet

Checklist ini dapat dilengkapi melalui pemilik/dashboard. Tidak memasukkan secret.

### A. VPS and host

- [ ] VPS B resource ID/tenant and provider account confirmed.
- [ ] Owner/operator and approver named.
- [ ] Region Jakarta and Ubuntu 22.04 recorded.
- [ ] 2 vCPU, 4 GB RAM, 60 GB disk stated and owner-approved.
- [ ] Current disk free, memory and CPU capacity attached as redacted snapshot.
- [ ] Creation/renewal/expiry date recorded.
- [ ] Website publication status confirmed.
- [ ] Confirmation this VPS is not simultaneously used for production or staging.
- [ ] No other production/staging relation assumed without evidence.

### B. PostgreSQL and existing data

- [ ] Cluster/server and database/role inventory provided without secret.
- [ ] PostgreSQL version and owner recorded.
- [ ] Confirmation selected: database empty / database contains existing data / unknown.
- [ ] Existing data type category recorded: users, events, transactions, PII, uploads or none; no data values.
- [ ] Data that must be preserved is identified.
- [ ] Test database/schema isolation plan explicitly no-touch existing objects.
- [ ] Runtime role and migration role separation confirmed as planned.
- [ ] Database backup location, owner and retention recorded.
- [ ] Latest backup success date recorded.
- [ ] Controlled restore test status recorded.
- [ ] No database dump or connection string attached.

### C. Storage and files

- [ ] Public upload allocation/path category identified.
- [ ] Private upload allocation/path category identified.
- [ ] Cache and temporary file allocations identified.
- [ ] Existing file category/count range recorded without private content.
- [ ] Mount/volume/ACL/realpath evidence supplied by owner.
- [ ] Test storage is separate from existing/production-like storage.
- [ ] Backup location and retention recorded.
- [ ] Cleanup behavior is disabled by default for existing/user data.
- [ ] Retention/expiry owner identified.

### D. Network, exposure and egress

- [ ] Public exposure and DNS/domain state recorded.
- [ ] Inbound firewall summary supplied.
- [ ] SSH restriction/owner recorded.
- [ ] Outbound policy documented: deny-by-default or exception list.
- [ ] IPv4/IPv6/DNS/proxy scope included.
- [ ] No route/peering to production/staging/other database confirmed or unknown.
- [ ] Midtrans/Google/SMTP/Fonnte/other provider route status recorded.
- [ ] Policy owner and evidence date/expiry recorded.

### E. Credential and providers

- [ ] Test database credential reference confirmed separate from existing/production.
- [ ] JWT/session test reference and owner recorded.
- [ ] OAuth provider decision: disabled or isolated test app.
- [ ] Midtrans decision: disabled or sandbox with no live callback.
- [ ] SMTP decision: disabled or sink/mock.
- [ ] WhatsApp/Fonnte decision: disabled or approved non-live test.
- [ ] Other provider list and decision provided.
- [ ] Credential scope/expiry/rotation owner recorded.
- [ ] No password/token/private key/connection string included.

### F. Trust and verifier

- [ ] Trust-root/issuer identity and owner recorded.
- [ ] Verifier implementation/build digest recorded.
- [ ] Evidence key custody/rotation/expiry owner recorded.
- [ ] Revocation/freshness mechanism identified.
- [ ] Evidence subject/audience/scope format approved.
- [ ] Caller/CLI/environment cannot replace trust root or verifier in intended design.
- [ ] Receipt includes config/trust/routes/evidence digests and expiry.
- [ ] Secret/key material not attached.

### G. Runner and transition

- [ ] Runner type/host/owner and network/filesystem isolation recorded.
- [ ] Current runner disk/RAM/CPU snapshot attached.
- [ ] Browser runner required? yes/no.
- [ ] Synthetic fixture/account policy approved.
- [ ] Testing stop criteria identified.
- [ ] Existing and test data protection plan identified.
- [ ] Production database preparation decision identified.
- [ ] Migration/data reconciliation and rollback plan approved.
- [ ] Cutover owner and backup/restore window identified.
- [ ] Production credential rotation checklist approved.
- [ ] No test database assumed as production.

## 5. Urutan penutupan blocker

### Wave 0 - prioritas mutlak sebelum keputusan test action

Selesaikan terlebih dahulu:

1. **B1 Identitas VPS** - memastikan resource yang ditinjau memang satu VPS B yang ditentukan.
2. **B2 Kondisi PostgreSQL/data existing** - prevent touching existing data.
3. **B3 Backup/restore** - evidence recovery before testing or migration.
4. **B4 Storage existing/uploads** - prevent overwrite/cleanup/mount confusion.
5. **B6 Network/public exposure** - reduce accidental public/production access.
6. **B7 Outbound egress** - prevent live provider and production route.

Owner evidence dapat mengisi checklist ini tanpa koneksi teknis, tetapi klasifikasi final hanya sah setelah evidence unik, dated dan scope cocok.

### Wave 1 - wajib sebelum Gate 2I dipertimbangkan

Selesaikan:

1. **B5 Capacity actual** - resource sizing and headroom.
2. **B8 Credential isolation**.
3. **B9 External provider isolation**.
4. **B10 Trusted verifier/trust root**.
5. **B12 Transition plan** if implementation scope includes the later cutover or if evidence is required to authorize test boundaries.

Gate 2I implementation planning must not start until required evidence for the exact target scope is closed and owner decisions are explicit.

### Wave 2 - dapat ditunda sampai runtime-controlled/isolated phase

- Final **effective** egress test for B7.
- Restore test execution for B3.
- Mount/realpath/ACL final verification for B4.
- Verifier cryptographic implementation and revocation behavior for B10.
- Browser runner behavior and isolated fixture execution for B11.
- Some cutover endpoint/payment verification for B12.

These items require controlled technical access or execution and cannot be closed by a document alone.

### Owner decisions that block progress

The following require explicit owner choices rather than document collection only:

- Whether existing database and files contain data that must be preserved.
- Whether test database can be provisioned separately.
- Midtrans live vs sandbox vs disabled.
- Google OAuth live vs test app vs disabled.
- SMTP live vs sink vs disabled.
- Fonnte/WhatsApp live vs non-live vs disabled.
- Whether a dedicated browser runner is required.
- Whether and how testing data will be replaced, retained or removed before production cutover.
- Whether any existing database should become production or a new production database is created.

## 6. Bukti yang dapat ditutup hanya dokumenter dan bukti yang tidak

Dokumenter saja dapat menutup ownership, version strategy, policy declarations, provider mode declarations, retention/rotation responsibility and proposed test/production boundaries.

Dokumenter saja tidak cukup untuk menutup:

- effective firewall/egress behavior;
- route/peering absence;
- current disk/memory/CPU performance;
- database identity and separation;
- restore success;
- storage realpath/mount/ACL/junction behavior;
- verifier cryptographic implementation and revocation;
- browser runner network behavior;
- actual cutover and payment callback behavior.

Those items require controlled technical evidence and separate approvals. They must not be treated as PASS from screenshots or a checkbox alone.

## 7. Kriteria Gate dan status

Gate 2H-R2 is complete as a closure plan but not as an evidence closure.

`Gate 2H`:

- remains **NOT READY**;
- changes to PASS only if all mandatory P0/P1 evidence is independently verified and no conflict/blocker remains;
- changes neither by owner promise nor by a complete checklist without evidence.

`Gate 2I`:

- **NOT APPROVED**;
- may be planned/started only after a later explicit decision and closure of implementation-required blockers.

`Gate 2K`:

- **NOT APPROVED**;
- may only be considered after P0/P1 documentary and controlled evidence, plus separate runtime approval.

The plan itself does not authorize resource collection, implementation or runtime.

## 8. Evidence worksheet submission format

The owner may submit a non-secret evidence packet containing:

- evidence ID and description;
- source system/document;
- resource/issuer/owner;
- scope/audience;
- issue date and expiry/review date;
- redacted export or signed statement;
- linked blocker ID and pass/fail reason.

Secret values, dump data, connection strings and PII must not be included.

## 9. Git baseline and verification

| Item | Before | After |
|---|---|---|
| Branch | `audit/master-repository` | `audit/master-repository` |
| HEAD | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` | `78801e3f8760a05be8b73da7f6cd8de622d6f84b` |
| Modified | 42 | 42 |
| Deleted | 67 | 67 |
| Untracked | 35 | 35 |
| Added report | none | only `ADMIN_EVENT_SUMMARY_GATE_2H_R2_EVIDENCE_CLOSURE_PLAN.md` |

The final `git diff --check` will be run as the only verification command. No staging or commit is performed.

## 10. Prohibited activities statement

This audit did not:

- SSH/login to Helipod or VPS B;
- access or query PostgreSQL;
- inspect remote filesystem/storage;
- run server, PM2, Prisma, migration, seed or browser;
- change firewall, DNS, domain, network, storage or backup;
- read `.env`, secret, credential or connection string;
- open, extract or modify ZIP files;
- change source/config/schema/data;
- stage, commit, reset, checkout, restore or stash.

All 67 intentional deletions and all existing local changes remain unchanged.
