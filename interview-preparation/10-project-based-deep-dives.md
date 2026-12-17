# J. Project-Based Deep Dives

## Must-Know

### Razorpay Partnerships service: architecture, service responsibilities, API flows, individual contribution --- Must-Know

**Core Concept**
- **Service Scope & Architecture:** Partnerships service manages partner onboarding, partner-merchant mappings (`merchant_access_map`), partner hierarchy/types, pricing/commissions, and partner reporting—interacting with the legacy PHP API monolith, Aurora MySQL, Kafka, Redis, and downstream services (Twirp/REST).
- **Decomposition & Modernization:** Migrated partner reporting flows out of the PHP monolith into Go Partnerships & Reporting services (decomposing 2 legacy APIs) and optimized read paths like `GET Pricing`.
- **Personal Contribution Framing:** Clearly separate *your* owned deliverables (CRM migration consumer/outbox/endpoint, `GET Pricing` latency optimization, Aurora query/cursor fixes, SLIT tests, PHP->Go API decomposition, on-call RCA) from broader team architecture.

**Example**
```text
Story Structure (2-min overview):
- Problem: Legacy PHP monolith coupling + CRM migration deadline + DB/API latency bottlenecks.
- Ownership: [Verify: exact team size and whether you owned end-to-end PRs, design docs, and on-call].
- Architecture: Go services + Aurora MySQL + Kafka CDC/Outbox + Splitz A/B rollout.
```

**Interview Angle**
- How did you decompose the 2 legacy PHP APIs into Go without breaking existing clients? (Prompt: explain Strangler Fig routing, response-parity validation, handling PHP's dynamic types/implicit DB queries in strongly-typed Go, and how data ownership was bounded.)
- What was the hardest part of working in a large payments/partnerships codebase? (Prompt: adapt to your actual experience—e.g., tracing cross-service calls, legacy edge cases, or strict financial correctness.)

**Common Pitfall**
- Saying "we" for everything without stating which components, PRs, and design choices you personally implemented and debugged.

### Salesforce-to-SuperLeap CRM migration: Kafka CDC, `partner_type` changes, data consistency, migration strategy --- Must-Know

**Core Concept**
- **Problem & Goal:** Replace Salesforce with SuperLeap CRM before an org-wide decommission deadline while keeping partner/merchant access and sales POC data consistent without downtime.
- **Data Flow:** Consumed `partner_type` change events via a **Kafka CDC consumer**, synced `merchant_access_map` via an **Outbox-pattern handler**, built a resilient **SuperLeap API client**, and exposed `GET /v1/partner/sales_poc`.
- **Consistency & Cutover:** Validate data parity between Salesforce and SuperLeap before switching read/write traffic; handle out-of-order/duplicate CDC events idempotently (version/timestamp check or latest-state fetch). `[Verify: exact CDC tool (Debezium/Maxwell/internal), whether GET /v1/partner/sales_poc reads local DB or proxies to SuperLeap, and parity-validation method]`

**Example**
```text
CDC Consumer -> Validate/Transform `partner_type` -> Update local DB + Outbox -> SuperLeap API Client
SuperLeap Client: context timeout + exponential backoff with jitter on 429/5xx + circuit breaker
```

**Interview Angle**
- What happens if a `partner_type` CDC event arrives out of order or gets retried after a SuperLeap `503`? (Prompt: explain partition key choice e.g. `partner_id`, manual offset commit, retry/DLQ policy, and idempotent upserts on SuperLeap.)
- How did you handle SuperLeap API rate limits (`429`) or downtime during bulk backfill/migration? (`[Verify: exact rate-limit/backoff config and whether backfill was throttled]`)

**Common Pitfall**
- Describing the happy path of the migration without explaining how parity was verified before Salesforce was turned off or how poison-pill CDC events were isolated.

### Transactional Outbox: `merchant_access_map` use case, failure scenarios, duplicate-event handling --- Must-Know

**Core Concept**
- **Why Outbox Was Needed:** Updating `merchant_access_map` in Aurora MySQL and calling SuperLeap (or publishing to Kafka) in the same request creates a dual-write failure risk (DB commits while SuperLeap fails, or SuperLeap updates while DB rolls back).
- **Design:** Persist the `merchant_access_map` change and an `api_outbox` record in the **same local ACID transaction**, then have an outbox relay/poller asynchronously push to SuperLeap and mark the row processed.
- **Failure & Operational Tuning:** Because the relay can crash *after* calling SuperLeap and *before* marking the outbox row processed, delivery is **at-least-once**—requiring idempotent SuperLeap writes. Also reduced `api_outbox` fetch window from **7 days to 1 day** to eliminate excessive DB scan/CPU load. `[Verify: how events >1 day old during an extended outage were handled—backfill/DLQ/alerting]`

**Example**
```sql
-- Single ACID transaction prevents dual-write inconsistency
BEGIN;
INSERT INTO merchant_access_map (merchant_id, partner_id, access_level)
VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE access_level = VALUES(access_level);
INSERT INTO api_outbox (id, aggregate_id, payload, status, created_at)
VALUES (?, ?, ?, 'PENDING', NOW());
COMMIT;
```

**Interview Angle**
- Why did reducing the `api_outbox` fetch window from 7 days to 1 day help DB CPU, and what is the trade-off? (Smaller scan window reduces InnoDB buffer pool thrashing and index/table scan work; trade-off is that an outage >24h needs a manual/automated backfill script or separate DLQ so older pending rows aren't missed.)
- How did you ensure SuperLeap handled duplicate outbox deliveries safely? (`[Verify: idempotency key header, PUT/upsert semantics, or deduplication on SuperLeap side]`)

**Common Pitfall**
- Claiming the Outbox pattern provides "exactly-once delivery"—it provides **at-least-once** delivery, and only achieves effectively-once behavior when paired with an idempotent consumer/API.

### Splitz A/B testing: rollout from 1% to 100%, experiment evaluation, safe deployment --- Must-Know

**Core Concept**
- **Optimization Context:** `GET Pricing` had redundant DB queries and redundant entity-origin API calls; eliminating them reduced latency. `[Verify: exact p50/p95/p99 latency before/after and QPS]`
- **Gradual Rollout via Splitz:** Used Splitz A/B experimentation to shift traffic progressively (**1% -> 10% -> 50% -> 100%**) rather than a risky big-bang deploy, verifying zero functional or latency regressions at each stage.
- **Tech Debt Cleanup:** Removed temporary Splitz gating code once 100% rollout stabilized, keeping the codebase clean and avoiding dead feature-flag branches.

**Example**
```text
Safe Rollout Loop:
1. Enable new code path for 1% (consistent hash on merchant_id/request_id)
2. Compare error rates (4xx/5xx), p95/p99 latency, and response parity (shadow diff if used)
3. Ramp 10% -> 50% -> 100%
4. Remove Splitz flag & legacy code path in follow-up PR
```

**Interview Angle**
- How did you find the redundant DB and entity-origin API calls in `GET Pricing`? (Prompt: adapt to your actual investigation—e.g., distributed traces, `pprof`, DB query logs, or code inspection of N+1 / repeated hydration calls.)
- Why is removing feature-flag gating code after 100% rollout important? (Dead flags double test combinations, confuse future readers, and risk accidental flag flips re-enabling stale code paths.)

**Common Pitfall**
- Rolling out an optimization at 100% without comparing response payloads/business edge cases, or leaving old experiment flags in production permanently.

### Aurora MySQL CPU spikes: investigation, query optimization, measurable performance improvements (use only verified measurements) --- Must-Know

**Core Concept**
- **Incident Scope:** Fixed **3 production DB queries** causing Aurora MySQL CPU spikes across **3 incidents**, optimized comparator batch job cursor management to prevent cross-window data loss, and reduced `api_outbox` fetch window from **7 days to 1 day**. `[Verify: exact before/after CPU %, query latency, and row-scan counts—do not guess unverified numbers]`
- **Investigation Workflow:** Identify offending queries via Aurora Performance Insights / slow query log / `SHOW PROCESSLIST` -> run `EXPLAIN` / `EXPLAIN ANALYZE` -> check for full table scans (`type: ALL`), missing composite indexes, non-sargable functions on indexed columns, or large `OFFSET` scans.
- **Comparator Cursor Fix:** Timestamp-only or `OFFSET` cursors can drop rows when multiple records share the same timestamp at a window boundary or when rows shift; deterministic keyset pagination `(updated_at, id)` prevents cross-window data loss.

**Example**
```sql
-- Keyset cursor prevents skipping rows with identical updated_at at page boundary
SELECT id, updated_at, payload
FROM comparator_records
WHERE (updated_at > :last_ts)
   OR (updated_at = :last_ts AND id > :last_id)
ORDER BY updated_at ASC, id ASC
LIMIT 500;
```

**Interview Angle**
- Walk me through one of the 3 CPU spike incidents: what was the query doing wrong, how did `EXPLAIN` reveal it, and what was your fix? (`[Verify: exact table, index, and query rewrite for your strongest incident example]`)
- Why is Aurora MySQL CPU especially sensitive when batch jobs share the cluster with live API traffic? (Batch scans thrash the InnoDB buffer pool and consume writer/reader CPU and IOPS, degrading p99 latency for live checkout/pricing APIs.)

**Common Pitfall**
- Claiming a specific percentage latency or CPU reduction without verifying the exact CloudWatch/Performance Insights numbers from your notes.

### Payment reliability: investigation of stuck transactions, prevention of recurrence (verify exact incident scope and numbers) --- Must-Know

**Core Concept**
- **Incident Scope:** Investigated and resolved **~2.5K stuck commission transactions** (`[Verify: exact count, timeframe, and whether settlement discrepancies/merchant data retrieval issues were separate incidents]`) through production debugging and root cause analysis (RCA).
- **Fintech Debugging Principles:** Never blindly re-trigger stuck transactions—first determine *where* each transaction stopped in its state machine (before/after downstream call, before/after ledger credit) to prevent double-crediting.
- **Recurrence Prevention:** Pair safe, idempotent replay/reconciliation with permanent fixes (state-transition guards, timeouts, DLQ/stuck-state alerting, and RCA action items). `[Verify: exact root cause and preventive fix shipped]`

**Example**
```text
Safe Stuck-Transaction Recovery:
1. Query stuck records (status = 'PROCESSING' AND updated_at < NOW() - INTERVAL 15 MINUTE)
2. Cross-check downstream/ledger state (avoid double credit)
3. Replay idempotently or transition to terminal state with audit log
4. Ship root-cause fix + alert on stuck-state age
```

**Interview Angle**
- How did you verify that replaying the stuck commission transactions wouldn't double-credit partners? (`[Verify: idempotency key, unique ledger constraint, or state-check before replay]`)
- What permanent alert or guardrail did you add after the RCA? (`[Verify: exact monitor/test added]`)

**Common Pitfall**
- Running a one-off manual DB `UPDATE` to unstick rows without auditing downstream state or fixing the underlying bug/monitoring gap.

### CI integration tests: integration suites, test confidence, deployment impact (verify exact suite count and contribution) --- Must-Know

**Core Concept**
- **SLIT Integration Testing:** Authored **27 integration test scenarios** across `partner`, `commission`, `merchant`, and `invoice` packages (`[Verify: exact SLIT framework mechanics—Docker Compose/Testcontainers/WireMock—and how many of the 27 scenarios you wrote]`), closing gaps that mocked unit tests miss (SQL queries, constraints, serialization, handler-to-DB wiring).
- **CI Quality Gates & Golden Images:** Enforced integration suites as CI quality gates and contributed to **Go 1.25 golden images with Alpine 3.22**. `[Verify: exact deployment impact/rollout of the golden image]`
- **Flakiness Prevention:** Isolate test data per test case (unique IDs/transactions), avoid `time.Sleep`, and ensure deterministic teardown so CI gates remain trustworthy.

**Example**
```text
Unit Tests (fast, mocked deps) -> catch logic bugs
SLIT Integration Tests (real DB/ephemeral deps) -> catch SQL, schema, & contract bugs before merge
```

**Interview Angle**
- What bug would a SLIT integration test catch that a unit test with mocks would miss? (Invalid SQL syntax, missing DB migration/column, wrong `sql.Null*` scan, transaction isolation/constraint error, or broken JSON/Twirp routing.)
- What risks do you check when upgrading a service base image to Go 1.25 + Alpine 3.22? (`CGO_ENABLED=0` static build compatibility, `musl` vs `glibc` if CGO is used, `tzdata`/`ca-certificates` presence, and Go toolchain/stdlib behavior changes.)

**Common Pitfall**
- Sharing mutable seed rows across parallel integration tests, causing intermittent CI failures that train developers to ignore failing checks.

### Connect Secure projects: Go/Rust/Python contributions, concurrency, NATS/Redis, security-system architecture --- Must-Know

**Core Concept**
- **Multi-Language Security Platform:** Contributed across **Python** (Windows/macOS vulnerability scanning & remediation; Attack Surface Mapper process management), **Go** (Linux scanning via OpenSCAP/OSCAP, concurrent REST APIs with bounded goroutines), and **Rust** (high-performance REST APIs and Attack Surface Mapper APIs).
- **Messaging & Caching:** Used **NATS** for lightweight, low-latency agent/task messaging and **Redis** for caching/coordination. `[Verify: exact NATS/Redis roles in your components and exact before/after baselines for any resume % metrics like 40%]`
- **Concurrency & Safety:** Bounded goroutines (worker pools/`errgroup`/semaphores + `context` cancellation) during concurrent scanning/API calls to avoid exhausting file descriptors or memory; parsed OSCAP XML reports safely.

**Example**
```go
// Bounded concurrency for running OSCAP / scanner tasks without exhausting FDs
g, ctx := errgroup.WithContext(ctx)
g.SetLimit(maxConcurrentScans)
for _, host := range hosts {
	host := host
	g.Go(func() error {
		return runOSCAPScan(ctx, host)
	})
}
```

**Interview Angle**
- Why use Go for some services, Rust for others, and Python for OS agents/process management? (Prompt: compare Go's fast compilation + goroutines for network/OSCAP services, Rust's memory safety/zero-cost performance for CPU/attack-surface APIs, and Python's OS/WMI/scripting ecosystem.)
- How do you back up a metric like "40% improvement" if an interviewer asks how it was measured? (`[Verify: exact baseline metric—e.g., scan duration, remediation success rate, or vulnerability exposure window—before quoting a %]`)

**Common Pitfall**
- Quoting a percentage improvement (`40%`, `60%`) without being able to explain the exact baseline, numerator/denominator, and how it was measured.

### Dubai government deployments: deployment challenges, integration requirements, responsibilities --- Must-Know

**Core Concept**
- **High-Compliance / Restricted Environments:** Government deployments typically involve strict network isolation (air-gapped or tightly firewalled VPCs, no arbitrary public internet pulls), security hardening, audit logging, and formal change-control windows.
- **Deployment & Integration Challenges:** Packaging reproducible container images/artifacts, handling private registries/CA certificates, strict IAM/RBAC, and coordinating across security/infra/client stakeholders. `[Verify: exact government agencies/projects, whether on-prem or sovereign cloud, and your specific deployment responsibilities]`
- **Operational Ownership:** Clear runbooks, health checks, deterministic rollbacks, and thorough pre-deployment verification in staging/UAT.

**Example**
```text
Restricted Environment Checklist:
- Self-contained multi-stage Docker images (no runtime `apt-get`/`go get` in prod)
- Custom internal Root CA bundle mounted/installed
- Reproducible config & documented rollback steps
```

**Interview Angle**
- What breaks when you deploy a standard cloud microservice into a locked-down government network? (External DNS/internet calls fail—need internal mirrors/registries, explicit proxy/CA cert config, offline vulnerability DBs/OSCAP feeds, and strict least-privilege firewall rules.)

**Common Pitfall**
- Assuming production hosts have internet access to pull base images, packages, or external schemas at runtime.

---

## Good-to-Know

### DuckDB and Parquet: why they were used and how they supported data processing --- Good-to-Know

**Core Concept**
- **Problem (OLTP vs. OLAP):** Querying **~200GB** of Active Directory (AD) audit logs in row-oriented PostgreSQL caused heavy disk I/O (reading unused columns), B-tree bloat, and slow analytical scans.
- **Solution (Parquet + DuckDB):** Converting audit data to **Apache Parquet** (columnar storage + dictionary/RLE/ZSTD compression) reduced storage from **200GB to ~10–15GB**, and querying with embedded **DuckDB** (column pruning, row-group min/max predicate pushdown, vectorized SIMD execution) delivered faster analytical queries. `[Verify: exact query latency baseline for the 60% speedup claim]`
- **Trade-offs:** Parquet files are immutable—append new partitioned files (e.g., by `tenant_id` / `date`) and run periodic compaction to avoid thousands of tiny files.

**Example**
```sql
-- DuckDB querying partitioned Parquet directly without a separate warehouse server
SELECT event_type, COUNT(*) AS cnt
FROM read_parquet('s3://audit-bucket/tenant=t1/date=2026-05-*/*.parquet')
WHERE status = 'FAILED'
GROUP BY event_type;
```

**Interview Angle**
- Why not just add more indexes to PostgreSQL for the 200GB audit table? (Indexes on 200GB bloat RAM/disk and slow writes; row storage still reads whole tuples, whereas columnar Parquet + DuckDB skips 90%+ of irrelevant columns and row groups.)

**Common Pitfall**
- Writing one tiny Parquet file per event instead of batching/compacting—thousands of tiny files destroy metadata/S3 listing performance.
