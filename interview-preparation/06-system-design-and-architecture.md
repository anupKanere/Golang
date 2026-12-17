# F. System Design & Architecture

## Must-Know

### Monolith vs. microservices: when to split services and the operational costs --- Must-Know

**Core Concept**
- **Modular Monolith First:** A well-structured monolith has zero network hop latency, single-DB ACID transactions, simple local debugging, and atomic deployments. Split only when clear drivers exist: independent scaling bottlenecks (e.g., heavy reporting vs. low-latency checkout), independent team release cadences, or incompatible runtimes (e.g., Python ML/scanning vs. Go APIs).
- **Hidden Operational Costs:** Microservices replace in-process function calls with network failures, distributed tracing, contract versioning, separate CI/CD pipelines, eventual consistency, and cross-service incident triage.
- **Safe Extraction (Strangler Fig):** Route a specific domain endpoint to a new service at the API gateway, optionally shadow-compare responses with the monolith, gradually shift traffic (1% -> 100%), then decouple the shared DB and delete legacy code.

**Example**
```text
Strangler Fig Extraction (e.g., PHP Monolith -> Go Service):
Client -> API Gateway
            ├─ 90% -> Legacy PHP Monolith
            └─ 10% -> New Go Reporting Service (shadow/canary verified)
```

**Interview Angle**
- What is a "distributed monolith" and how do you avoid building one? (Services split into separate repos/deployments that still share the same DB tables and must be deployed in lockstep; avoid by enforcing strict data ownership and API/event contracts.)
- When is a monolith actually better than microservices? (Small teams, early-stage products with evolving domain boundaries, or workflows requiring strict multi-entity ACID transactions without Saga complexity.)

**Common Pitfall**
- Splitting a service prematurely by technical layer or tiny entity ("User Service", "Address Service") instead of cohesive business domain boundaries.

### Service boundaries: domain ownership, separation of responsibilities, data ownership --- Must-Know

**Core Concept**
- **Single Source of Truth per Data Domain:** Each service owns its private tables/schemas; other services must read/mutate that data only via the owning service's APIs or published events—never by querying another service's database directly.
- **Align with Business Capabilities (DDD Bounded Contexts):** Group data and logic that change together for the same business reason (e.g., Partnerships owns partner hierarchy & `merchant_access_map`; Settlements owns payout batches & ledger entries).
- **Cross-Service Joins:** Replace SQL joins across service boundaries with API composition, event-replicated read projections, or async enrichment.

**Example**
```text
Partnerships Service (owns partner_profiles, merchant_access_map)
   -- publishes PartnerTypeChanged --> Kafka
Reporting Service (owns denormalized partner_report_views)
   -- consumes event & updates local read table
```

**Interview Angle**
- Why is sharing a database across two microservices dangerous even if one only has read-only access? (Schema changes in the owning service break the reader, and heavy reporting queries from the reader can exhaust CPU/IOPS on the owner's OLTP database.)

**Common Pitfall**
- Letting a new Go microservice query the legacy monolith's internal tables directly "temporarily", creating permanent tight coupling that blocks schema refactoring.

### High-level design: requirements, APIs, databases, caches, queues, service interactions --- Must-Know

**Core Concept**
- **Structured Interview Flow:** (1) Clarify functional & non-functional requirements (QPS, read/write ratio, latency SLO, consistency vs. availability, data retention), (2) Define core APIs & data model, (3) Sketch high-level components (Gateway -> Services -> DB/Cache/Queue), (4) Deep-dive bottlenecks, failure modes, and observability.
- **Back-of-the-Envelope Sizing:** Estimate QPS (peak = 2–3x average), storage growth per year, and whether traffic fits a single primary + read replicas or needs caching/async queues.
- **Async Offloading:** Keep synchronous user-facing paths minimal; push emails, webhooks, analytics, and third-party CRM syncs onto durable queues (Kafka/SQS).

**Example**
```text
Requirements Check (e.g., Partner Pricing API):
- 2,000 RPS peak, p99 < 80ms, read-heavy (98% reads), slight staleness (30s) acceptable
-> Go API + Redis Cache-Aside (30s TTL + singleflight) + Read Replica DB
```

**Interview Angle**
- How do you handle a sudden 10x traffic spike on a write-heavy endpoint? (Rate limit/shed excess load at the gateway, buffer non-blocking writes into Kafka/SQS so workers drain at DB-safe concurrency, and autoscale stateless API pods.)

**Common Pitfall**
- Jumping straight into drawing Kafka, Redis, and Kubernetes before clarifying QPS, consistency requirements, and failure expectations.

### Low-level design: interfaces, structs, methods, object boundaries, database schemas --- Must-Know

**Core Concept**
- **Clean Layering:** Separate **Transport** (HTTP/gRPC request/response DTOs, validation), **Domain/Service** (state machines, business rules, transaction orchestration), and **Repository/Client** (SQL queries, external HTTP calls).
- **Explicit State Machines:** Model lifecycle states (`CREATED -> AUTHORIZED -> CAPTURED -> SETTLED` or `PENDING -> PROCESSING -> COMPLETED/FAILED`) with explicit allowed transitions and DB `CHECK` or conditional `UPDATE ... WHERE status = ?` guards.
- **Schema + Code Alignment:** Design indexes around actual access patterns (primary lookups, cursor pagination, outbox polling) before writing repository code.

**Example**
```go
// Conditional state transition prevents concurrent double-capture races
const query = `
UPDATE payments SET status = 'CAPTURED', updated_at = NOW()
WHERE id = ? AND status = 'AUTHORIZED'`
```

**Interview Angle**
- How do you design a Go package so business rules can be tested without a real DB or external HTTP server? (Define narrow interfaces like `PaymentRepo` and `GatewayClient` in the service package, inject them via constructor, and swap in-memory fakes in unit tests.)

**Common Pitfall**
- Modeling state updates as blind `UPDATE payments SET status = ? WHERE id = ?` without checking the current `status` in the `WHERE` clause, allowing out-of-order events to overwrite terminal states.

### Scalability: horizontal vs. vertical scaling and bottleneck identification --- Must-Know

**Core Concept**
- **Stateless Compute vs. Stateful Data:** Stateless Go APIs scale horizontally behind a load balancer easily (as long as sessions/rate-limits live in Redis/DB, not pod memory). Databases are the hardest layer to scale horizontally.
- **Finding the Real Bottleneck:** Use metrics and profiling before scaling—CPU-bound (JSON parsing, crypto, tight loops), I/O-bound (slow SQL, N+1 queries, unpooled connections), or lock-bound (hot DB row, global mutex).
- **Scaling Progression:** Fix queries/indexes & N+1 calls -> add connection pooling -> add Redis cache-aside -> add read replicas -> offload async work to queues -> partition/shard data.

**Example**
```text
Bottleneck Diagnosis:
API pods at 20% CPU, p99 latency spikes to 3s, DB CPU at 95%
-> Scaling API pods won't help (may worsen DB connection pressure!); fix slow DB query/add cache.
```

**Interview Angle**
- Why can autoscaling Go API pods from 10 to 50 actually *crash* your system during a DB slowdown? (50 pods open 5x more DB connections and send more retries, saturating DB CPU and connection limits.)

**Common Pitfall**
- Adding more application instances or bigger instances without checking whether the bottleneck is a single hot DB row lock or downstream rate limit.

### Reliability: service failures, timeouts, retries, graceful degradation --- Must-Know

**Core Concept**
- **Blast Radius Isolation (Bulkheads):** Separate thread/goroutine pools, DB connection pools, and rate limits for critical vs. non-critical paths so a slow reporting query or third-party CRM outage cannot starve core payment processing.
- **Timeouts + Budgets:** Propagate `context` deadlines end-to-end; fail fast when remaining deadline is too small to succeed.
- **Graceful Degradation:** When a non-critical dependency fails (e.g., recommendation widget, secondary enrichment), return a partial response or cached fallback instead of failing the entire request with `500`.

**Example**
```go
// Graceful degradation: enrichment failure logs a warning and returns core data
poc, err := s.crmClient.GetSalesPOC(enrichmentCtx, partnerID)
if err != nil {
	s.logger.Warn("crm enrichment failed, returning partial response", "err", err)
	return corePartnerResponse, nil
}
```

**Interview Angle**
- What is load shedding, and when do you use it? (Rejecting excess low-priority requests early with `503` when queue depth or latency exceeds a threshold, keeping core traffic healthy instead of letting all requests time out.)

**Common Pitfall**
- Making non-essential enrichment calls synchronous and fatal on a critical read path, turning a minor downstream blip into a full `500` outage.

### Observability: logs, metrics, traces, correlation IDs, distributed tracing --- Must-Know

**Core Concept**
- **Three Pillars:**
  - **Metrics (Prometheus/CloudWatch):** Low-cardinality numeric time-series for alerting and dashboards (RED: Rate, Errors, Duration; USE: Utilization, Saturation, Errors). Never put unbounded values like `user_id` or `request_id` in metric labels!
  - **Structured Logs (JSON `slog`/`zap`):** Discrete event context with `trace_id`, `request_id`, `partner_id`, `err` for debugging specific failures.
  - **Distributed Traces (OpenTelemetry):** End-to-end waterfall across HTTP/gRPC/Kafka/SQL spans showing where time was spent.
- **Correlation:** Propagate `traceparent` / `X-Request-ID` across HTTP headers and Kafka message headers so logs and spans tie together across async hops.

**Example**
```go
logger.InfoContext(ctx, "outbox relay succeeded",
	slog.String("trace_id", traceID),
	slog.String("merchant_id", evt.MerchantID),
	slog.Duration("elapsed", time.Since(start)),
)
```

**Interview Angle**
- Why does putting `merchant_id` or `order_id` as a Prometheus metric label crash Prometheus? (High-cardinality labels create millions of unique time series, blowing up Prometheus RAM and query latency; keep high-cardinality IDs in logs and traces.)

**Common Pitfall**
- Logging unstructured plain text without request/trace IDs, making it impossible to correlate concurrent requests in production logs.

### Load balancing: reverse proxies, health checks, traffic distribution --- Must-Know

**Core Concept**
- **L4 vs. L7 Load Balancing:** L4 (TCP/UDP) routes packets fast without inspecting HTTP (good for raw TCP/gRPC if client-side LB is used); L7 (ALB/Nginx/Envoy) terminates TLS, inspects HTTP paths/headers, supports sticky routing/canary weights, and distributes individual HTTP/2/gRPC requests across pods.
- **Health Checks (Liveness vs. Readiness):** **Liveness** (`/livez`) checks if the process is alive/not deadlocked (failure restarts container); **Readiness** (`/readyz`) checks if the pod can serve traffic (DB pool connected, warmup done, not shutting down—failure removes pod from LB pool without killing it).
- **Zero-Downtime Deploys:** On `SIGTERM`, mark `/readyz` failing (drain LB traffic) -> wait briefly for LB propagation -> drain in-flight requests via `srv.Shutdown`.

**Example**
```go
// /readyz fails immediately when shutdown begins so ALB/K8s stops routing new traffic
if shuttingDown.Load() {
	http.Error(w, "draining", http.StatusServiceUnavailable)
	return
}
```

**Interview Angle**
- Why should `/livez` NOT check downstream dependencies like Redis or an external API? (If Redis has a 10-second blip, failing `/livez` causes Kubernetes to restart all healthy API pods simultaneously, turning a blip into a full cold-start outage!)

**Common Pitfall**
- Stopping the HTTP server immediately on `SIGTERM` before the load balancer stops sending new requests, causing `502 Bad Gateway` errors during rolling deployments.

### Payment system design: idempotency, transaction state, failure handling, reconciliation --- Must-Know

**Core Concept**
- **Double-Entry Ledger & Immutability:** Never overwrite balances blindly; record immutable debit/credit ledger entries so every balance change is auditable and verifiable (`SUM(credits) - SUM(debits)`).
- **State Machine & Ambiguous Outcomes:** Model payments explicitly (`INITIATED -> PENDING -> AUTHORIZED/CAPTURED/FAILED/EXPIRED`). If an acquirer/bank call times out, the outcome is **UNKNOWN** (not `FAILED`!)—mark `PENDING_RECONCILIATION` and query status or wait for webhook before retrying/refunding.
- **Idempotency & Reconciliation:** Require `Idempotency-Key` on all mutating payment/payout APIs; run scheduled **reconciliation** jobs comparing internal ledger state against gateway/bank settlement files to catch silent drift or stuck transactions.

**Example**
```text
Payment Flow:
1. Validate + store idempotency key & payment (INITIATED) in ACID DB
2. Call Acquirer with timeout ->
   - Success -> CAPTURED + Ledger entry
   - Hard decline (4xx) -> FAILED
   - Network timeout (unknown) -> PENDING -> Async status poll / webhook / reconciliation
```

**Interview Angle**
- A user clicks "Pay" and the acquirer call times out after 10s. Should you mark the payment `FAILED` and tell them to retry? (No—the acquirer may have actually charged the card! Mark `PENDING`, verify via status-check API or webhook, and prevent duplicate charges with the same acquirer idempotency key.)

**Common Pitfall**
- Treating a gateway network timeout as a definitive payment failure, causing double charges when the user or client retries.

### Notification system design: asynchronous email/SMS/push delivery, retries, queues --- Must-Know

**Core Concept**
- **Decoupled Pipeline:** Core services emit notification requests to a queue/topic (or API -> Outbox -> Kafka) -> dedicated workers render templates, check user preferences/opt-outs, and call third-party providers (SES/SendGrid, Twilio, FCM/APNs).
- **Priority Queues & Provider Failover:** Separate critical transactional notifications (OTPs, payment receipts) into high-priority topics/queues from bulk marketing blasts so marketing campaigns never delay OTPs; support fallback providers if primary SMS/email provider degrades.
- **Deduplication & Rate Limiting:** Store notification `event_id` to avoid spamming users on Kafka retries, and rate-limit per provider quota and per user.

**Example**
```text
Topic: notify.otp (high priority)  -> OTP Worker Pool -> Primary SMS (fallback Secondary SMS)
Topic: notify.bulk (low priority)  -> Bulk Worker Pool (rate-limited) -> Email Provider
```

**Interview Angle**
- How do you prevent sending duplicate payment receipt emails if a worker crashes after calling SendGrid and before committing the Kafka offset? (Record `notification_id` status in DB/Redis before sending or use provider idempotency keys where supported; at-least-once delivery means deduplication must be explicit.)

**Common Pitfall**
- Sharing one single FIFO queue for both OTPs and 100k-user promotional newsletters, starving time-sensitive OTP delivery.

---

## Good-to-Know

### URL shortener design: API design, key generation, storage, caching --- Good-to-Know

**Core Concept**
- **Write vs. Read Path:** Write (`POST /urls`) generates a short unique 6–8 char Base62 code (`[0-9a-zA-Z]`, $62^7 \approx 3.5\text{T}$ keys) via counter/KGS/hash+collision-check and stores `(short_code, long_url, expires_at)`. Read (`GET /{code}`) checks Redis cache first -> DB on miss -> returns `302 Found` (allows analytics tracking) or `301 Moved Permanently` (browser caches, less server load).
- **Scalability:** Heavy read-to-write ratio (100:1+) makes Redis caching + CDN/edge caching the primary scaling lever.

**Example**
```text
GET /aB3x9Z -> Redis GET url:aB3x9Z -> Hit: 302 Location: https://...
                                    -> Miss: DB SELECT -> Redis SET (TTL) -> 302
```

**Interview Angle**
- `301` vs `302` redirect: which do you choose if product requires click analytics? (`302` or `307`, because `301` is cached aggressively by browsers and future clicks bypass your server.)

**Common Pitfall**
- Using raw `MD5(url)[:7]` without checking for hash collisions or handling two users shortening the same URL with different expiration/analytics needs.

### Command Query Responsibility Segregation (CQRS): separation of read and write models --- Good-to-Know

**Core Concept**
- **Separate Write & Read Models:** Commands (`CreatePartner`, `UpdateAccess`) validate invariants against a normalized OLTP write DB; Queries (`SearchPartnerDashboard`) read from a denormalized, query-optimized read store (e.g., Elasticsearch, Redis, or materialized view) updated asynchronously via events/CDC.
- **When It's Worth It:** When read and write workloads have vastly different shapes, schemas, or scaling needs (e.g., complex search/filtering across 10 tables vs. strict normalized writes).
- **Trade-off:** Introduces eventual consistency between write and read models—UI/callers must tolerate slight lag or handle read-your-own-writes explicitly.

**Example**
```text
Write: POST /partners -> Normalized PostgreSQL -> Outbox/CDC -> Kafka
Read:  Kafka Consumer -> Denormalized Elasticsearch/Read Replica -> GET /partners/search
```

**Interview Angle**
- How do you handle a user who creates a record and immediately refreshes the list page before the async read projection updates? (Return the created object in the `POST` response, or pass a version/timestamp token to fall back to the write DB if the read model hasn't caught up.)

**Common Pitfall**
- Applying CQRS + separate databases to simple CRUD services, doubling infrastructure and sync-bug surface area for no benefit.

### Event Sourcing: event-based state reconstruction and trade-offs --- Good-to-Know

**Core Concept**
- **Append-Only Event Log as Source of Truth:** Instead of storing only current state (`balance = 500`), store every immutable domain event (`AccountOpened`, `Credited(1000)`, `Debited(500)`) and reconstruct current state by replaying events (with periodic **snapshots** to bound replay time).
- **Strengths & Costs:** Gives a complete, tamper-evident audit trail and temporal queries ("state as of Tuesday 14:00"), which fits ledgers and compliance logs; however, querying across entities requires CQRS projections, and event schema evolution (upcasting old events) is non-trivial.

**Example**
```text
Events for Account A: [Credited(+1000, v1), Debited(-300, v2)]
Snapshot at v2: balance = 700 (next read replays only events > v2)
```

**Interview Angle**
- What is the difference between Event Sourcing and Transactional Outbox + CDC? (Outbox/CDC still stores mutable current state in the DB and emits events for integration; Event Sourcing makes the event log itself the primary database.)

**Common Pitfall**
- Adopting Event Sourcing across an entire microservice when an immutable audit/ledger table alongside standard state tables would meet compliance needs at 10% of the complexity.

### Multi-tenant architecture: tenant isolation and data separation --- Good-to-Know

**Core Concept**
- **Isolation Models:**
  - **Shared DB, Shared Schema (`tenant_id` column):** Cheapest and easiest to migrate, but requires strict query scoping (middleware/context + PostgreSQL Row-Level Security) to prevent cross-tenant leaks, and noisy-neighbor limits.
  - **Shared DB, Separate Schemas:** Better logical isolation, harder connection pooling and schema migrations across 1,000+ tenants.
  - **Separate DBs per Tenant:** Strongest isolation and compliance (e.g., government/enterprise tenants), highest cost and operational overhead.
- **Noisy Neighbor Protection:** Enforce per-tenant rate limits, queue fairness, and query timeouts so one large tenant cannot degrade shared infrastructure.

**Example**
```sql
-- PostgreSQL Row-Level Security (RLS) defense-in-depth
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON audit_logs
    USING (tenant_id = current_setting('app.current_tenant_id'));
```

**Interview Angle**
- How do you prevent a developer from forgetting `WHERE tenant_id = ?` in a single SQL query? (Enforce tenant context in repository wrappers, use Postgres RLS as defense-in-depth, and write integration tests asserting Tenant A cannot read Tenant B.)

**Common Pitfall**
- Passing `tenant_id` from an untrusted request body/query param instead of deriving it from the verified authentication token.
