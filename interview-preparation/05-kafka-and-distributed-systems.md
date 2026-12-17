# E. Kafka & Distributed Systems

## Must-Know

### Kafka architecture: brokers, topics, partitions, producers, consumers, consumer groups --- Must-Know

**Core Concept**
- **Distributed Commit Log:** A Kafka **topic** is split into **partitions** (ordered, immutable, append-only logs) distributed across **brokers**. Unlike traditional queues that delete messages on read, Kafka retains messages for a configured time/size (`retention.ms`), enabling multiple independent **consumer groups** to read and replay the same stream.
- **Replication & Durability:** Each partition has 1 **Leader** broker (handles reads/writes) and $N-1$ **Follower** brokers; followers caught up within `replica.lag.time.max.ms` form the **In-Sync Replicas (ISR)**. Producer `acks=all` + topic `min.insync.replicas=2` (with replication factor 3) prevents committed data loss on single-broker failure.
- **Consumer Group Parallelism:** Within a single consumer group, **1 partition is assigned to at most 1 consumer instance** at a time. Max active consumer parallelism equals the number of partitions.

**Example**
```text
Topic: partner.events (6 partitions, RF=3, min.insync.replicas=2)
Consumer Group A (CRM Sync): 3 instances -> each reads 2 partitions
Consumer Group B (Audit Log): 2 instances -> each reads 3 partitions independently
```

**Interview Angle**
- What happens if you scale a consumer group from 6 instances to 10 instances on a 6-partition topic? (4 instances sit idle; you must either increase partition count—which changes key-hash routing for new events—or process messages concurrently within a consumer using key-sharded worker pools.)
- Why does Kafka achieve high throughput compared to traditional brokers? (Sequential disk I/O, OS page cache, zero-copy `sendfile`, and producer/consumer batching.)

**Common Pitfall**
- Setting `acks=1` for critical financial/CRM events and assuming no data loss—if the leader crashes before followers replicate, acknowledged messages are lost.

### Partitioning: partition keys, ordering guarantees, parallel consumption --- Must-Know

**Core Concept**
- **Ordering Scope:** Kafka guarantees strict message ordering **only within a single partition**, never across an entire topic.
- **Key-Based Routing:** Producers hash the message key (`murmur2(key) % num_partitions`) so all events for the same entity (e.g., `partner_id` or `merchant_id`) land on the same partition in exact emit order. Without a key, Kafka uses sticky partitioning for batch throughput.
- **Hot Partition Skew:** If one whale merchant generates 60% of events and you partition by `merchant_id`, that single partition and its assigned consumer become a bottleneck.

**Example**
```go
msg := kafka.Message{
	Topic: "crm.partner_type.changed",
	Key:   []byte(event.PartnerID), // guarantees per-partner ordering
	Value: payload,
}
```

**Interview Angle**
- What happens to ordering if you increase a topic's partition count from 6 to 12? (`hash(key) % 12` routes existing keys to different partitions, so in-flight old events and new events for the same key can be consumed out of order during the transition.)
- How do you handle a single slow partition consumer without losing per-key ordering? (Inside the consumer, read sequentially from the partition and fan out to $N$ in-memory worker goroutines sharded by `hash(key) % N`, committing the offset only up to the lowest contiguous completed offset.)

**Common Pitfall**
- Publishing entity updates without a partition key (or with a random UUID key), causing `CREATED` and `UPDATED` events for the same entity to be processed out of order.

### Consumer offsets: offset commits, replay, duplicate processing --- Must-Know

**Core Concept**
- **Offsets & Commits:** Each message in a partition has a monotonic 64-bit **offset**. Consumers track their position by committing offsets to Kafka's internal `__consumer_offsets` topic.
- **Commit Timing:** Auto-commit (`enable.auto.commit=true`) commits on a timer and can commit offsets for messages still being processed in memory (causing data loss on crash) or not yet committed after processing (causing duplicates). Production consumers should **disable auto-commit** and commit offsets explicitly *after* durable processing.
- **Rebalances & Replay:** When a consumer crashes, joins, or exceeds `max.poll.interval.ms`, a group rebalance reassigns partitions; the new owner resumes from the last committed offset, replaying any uncommitted messages. Seeking offsets backward enables full replay for bug recovery or backfills.

**Example**
```go
// Explicit manual commit after durable DB write
msg, err := reader.FetchMessage(ctx)
if err != nil { return err }

if err := handleIdempotently(ctx, msg); err != nil {
	return err // do not commit; will retry/DLQ
}
return reader.CommitMessages(ctx, msg)
```

**Interview Angle**
- What causes a "rebalance storm" and duplicate processing? (Slow message processing exceeding `max.poll.interval.ms` triggers Kafka to kick the consumer out of the group, reassign its partitions, and re-deliver uncommitted messages—fix by bounding batch size `max.poll.records`, optimizing processing, or increasing `max.poll.interval.ms`.)
- How do you avoid losing an event if a consumer processes in an async goroutine? (Never commit the Kafka offset until the async worker confirms durable completion.)

**Common Pitfall**
- Enabling `enable.auto.commit=true` while pushing messages to an async worker pool, which commits offsets before work finishes and silently drops messages on pod restart.

### Delivery semantics: at-most-once, at-least-once, and limitations of exactly-once processing --- Must-Know

**Core Concept**
- **At-Most-Once:** Commit offset *before* processing. Fast, no duplicates, but crashes after commit lose messages.
- **At-Least-Once:** Process *first*, then commit offset. No data loss on crash, but crashes between processing and commit cause redelivery (duplicates). This is the standard production default.
- **Exactly-Once Semantics (EOS) Limitations:** Kafka's `enable.idempotence=true` + transactions (`read-process-write` within Kafka) only guarantees exactly-once *within Kafka* (broker deduplication + atomic offset/output commit). It **cannot** by itself make an external side effect (sending an email, calling SuperLeap REST API, or writing to an external MySQL DB without storing the offset in the same DB transaction) execute exactly once.
- **Effective Exactly-Once:** Achieved via **at-least-once delivery + idempotent consumers** (dedup key / conditional upsert).

**Example**
```sql
-- Idempotent consumer deduplication in the same DB transaction as business state
INSERT INTO processed_events (event_id, processed_at) VALUES (?, NOW());
-- If duplicate event_id arrives, PRIMARY KEY violation rolls back/no-ops safely.
```

**Interview Angle**
- Why do distributed systems engineers say "exactly-once delivery is impossible across network boundaries, only effectively-once processing exists"? (The Two Generals' Problem: a consumer can crash after executing a side effect and before acknowledging it; only idempotent state transitions prevent duplicate effects.)

**Common Pitfall**
- Turning on Kafka `isolation.level=read_committed` and claiming the entire end-to-end payment/CRM pipeline is "exactly-once" without idempotency in the downstream DB or API.

### Retries and Dead Letter Queues (DLQs): transient failures, retry policies, poison messages --- Must-Know

**Core Concept**
- **Poison Pill Problem:** If a consumer blocks indefinitely retrying a malformed JSON payload or permanent `400` error, that partition stalls and consumer lag grows unboundedly.
- **Retry Topics + DLQ:** Distinguish **transient** errors (`503`, timeouts, DB deadlocks) from **non-retryable** errors (`400`, schema mismatch). Retry transient errors briefly in-memory or via non-blocking delayed retry topics (`retry-1m`, `retry-10m`), and route exhausted/permanent failures to a **Dead Letter Queue (DLQ)** topic with original headers, error reason, and stack/metadata.
- **Operational Ownership:** A DLQ is useless without alerting (e.g., `dlq_messages_total > 0`) and a documented replay tool/runbook after fixing the bug.

**Example**
```text
Main Topic -> Consumer
  ├─ transient error -> Retry Topic (exponential backoff) -> max retries exceeded -> DLQ Topic
  └─ permanent error (bad schema) -> immediately to DLQ Topic + alert
```

**Interview Angle**
- How do retry topics affect per-key ordering? (Moving a failing event for `partner_123` to a retry topic lets subsequent events for `partner_123` on the main partition overtake it—if strict ordering is required, either pause/block or check event version/timestamp on consumption.)
- What metadata must you attach when publishing to a DLQ? (Original topic, partition, offset, key, timestamp, failure reason, and retry count.)

**Common Pitfall**
- Infinite synchronous `while` loop retries inside a Kafka consumer, halting the entire partition for one bad message.

### Transactional Outbox pattern: database/event consistency and reliable event publication --- Must-Know

**Core Concept**
- **The Dual-Write Problem:** Updating a DB and publishing to Kafka (or calling an external API) are two separate systems without a shared atomic transaction. If DB commits and Kafka fails, downstream misses the event; if Kafka publishes and DB rolls back, downstream acts on phantom data.
- **Outbox Solution:** Write the domain change (e.g., `merchant_access_map`) **and** an `outbox` row inside the **same local ACID DB transaction**. A separate relay (polling worker or CDC tailing the `outbox` table) reads unpublished rows and publishes them to Kafka/downstream API, then marks them processed.
- **Guarantee & Requirement:** Guarantees **at-least-once** event publication (if relay crashes after publishing and before marking processed, it will re-publish), so consumers must be idempotent.

**Example**
```sql
BEGIN;
UPDATE merchant_access_map SET partner_type = 'reseller' WHERE merchant_id = 'm_123';
INSERT INTO api_outbox (id, aggregate_id, event_type, payload, status)
VALUES ('evt_99', 'm_123', 'ACCESS_UPDATED', '{"partner_type":"reseller"}', 'PENDING');
COMMIT;
```

**Interview Angle**
- Polling Relay vs. CDC (Debezium) on the `outbox` table: what are the trade-offs? (Polling is simpler to operate with no Debezium dependency, but adds periodic DB query load and polling latency; CDC has near-zero latency and no polling load, but adds Debezium operational complexity.)
- How do you keep the `api_outbox` table from growing indefinitely and hurting query performance? (Index `(status, created_at)`, bound the fetch window, and run a periodic cleanup/archive job for `PROCESSED` rows older than retention.)

**Common Pitfall**
- Publishing to Kafka inside a DB transaction *before* `COMMIT`—if `COMMIT` fails or rolls back, the Kafka message is already out; or if Kafka hangs, the DB transaction holds locks and starves the pool.

### Change Data Capture (CDC): how CDC works and how it can support data migration --- Must-Know

**Core Concept**
- **Log-Based CDC:** Tools like Debezium/Maxwell tail the database's transaction log (MySQL **binlog**, PostgreSQL **WAL**) instead of polling tables. Every committed `INSERT`, `UPDATE`, and `DELETE` is emitted as an ordered event (`before`, `after`, `op`, `ts_ms`) to Kafka.
- **Advantages over Polling:** Zero extra `SELECT` load on the OLTP primary, captures hard `DELETE`s, preserves exact transaction commit order, and catches updates from legacy monoliths/scripts that don't emit domain events.
- **Migration Pattern:** Snapshot existing rows -> stream live binlog/WAL changes via CDC -> dual-write/validate parity between old (Salesforce) and new (SuperLeap) systems -> cut over reads/writes.

**Example**
```json
{
  "op": "u",
  "ts_ms": 1735689600000,
  "before": { "partner_id": "p_1", "partner_type": "aggregator" },
  "after":  { "partner_id": "p_1", "partner_type": "reseller" }
}
```

**Interview Angle**
- What happens if a CDC connector falls behind and the DB purges old binlog/WAL files? (The connector loses its position and requires a new snapshot/resync—monitor replication slot lag in Postgres and binlog retention in MySQL!)
- Why might a CDC consumer need to handle duplicate or out-of-order events across restarts? (At-least-once snapshotting + log streaming can redeliver events; compare `ts_ms`/LSN or fetch latest state from source/DB if needed.)

**Common Pitfall**
- Coupling downstream microservices directly to raw internal DB table schemas via CDC—any column rename in the source DB breaks downstream consumers unless mapped to a versioned event contract.

### Event-driven architecture: asynchronous communication and event-based integration --- Must-Know

**Core Concept**
- **Decoupling Producers & Consumers:** Producers emit facts (`OrderPaid`, `PartnerTypeChanged`) without knowing which downstream services react (CRM sync, invoicing, notifications, analytics).
- **Event Notification vs. Event-Carried State Transfer (ECST):** Notification carries only IDs (consumer calls back for details—fresh data, but couples availability); ECST carries the full changed payload (high autonomy, but consumers must handle out-of-order updates and stale snapshots).
- **Trade-offs:** Improves resilience to downstream spikes and decouples deployments, at the cost of **eventual consistency**, harder end-to-end debugging (requires correlation/trace IDs), and schema evolution discipline.

**Example**
```go
type EventEnvelope struct {
	EventID       string          `json:"event_id"`
	EventType     string          `json:"event_type"`
	SchemaVersion int             `json:"schema_version"`
	OccurredAt    time.Time       `json:"occurred_at"`
	TraceID       string          `json:"trace_id"`
	Payload       json.RawMessage `json:"payload"`
}
```

**Interview Angle**
- How do you trace a bug when a user action triggers 4 asynchronous Kafka hops? (Propagate a `trace_id`/`correlation_id` in Kafka headers across every producer and consumer, and export OpenTelemetry spans + structured logs.)

**Common Pitfall**
- Building an "event-driven monolith" where services emit commands disguised as events and implicitly depend on exact synchronous execution order.

### Distributed transactions: eventual consistency, Saga, compensation --- Must-Know

**Core Concept**
- **Why Avoid 2PC (Two-Phase Commit):** Distributed 2PC locks resources across services/DBs, has a coordinator single-point-of-failure, and tanks availability during network partitions.
- **Saga Pattern:** Models a distributed workflow as a sequence of local ACID transactions. If step $k$ fails, execute **compensating transactions** ($k-1 \dots 1$) to semantically undo prior steps (e.g., `RefundPayment`, `ReleaseInventory`).
- **Choreography vs. Orchestration:** **Choreography** (services react to events) has no central coordinator but becomes hard to trace past 3–4 steps; **Orchestration** (a central workflow engine/service issues commands and tracks state) is explicit, debuggable, and easier to handle timeouts/retries.

**Example**
```text
Orchestrated Payment Saga:
1. ReserveBalance -> 2. CallAcquirer -> 3. CreditMerchant
Failure at Step 2 -> Compensate Step 1 (ReleaseReservedBalance)
```

**Interview Angle**
- What is a **pivot transaction** in a Saga, and what happens if a compensating action fails? (The pivot transaction is the point of no return—after it succeeds, forward steps must retry until completion. Compensating actions must be **idempotent** and retried with backoff/alerting because they cannot simply "fail and give up".)

**Common Pitfall**
- Assuming a compensating transaction restores the exact prior state invisibly—in reality, intermediate states are visible to concurrent readers (lack of isolation), requiring careful UX/state-machine design (e.g., `PENDING` -> `CANCELLED`).

### CAP theorem: consistency, availability, partition tolerance, and trade-offs --- Must-Know

**Core Concept**
- **CAP Reality:** In distributed systems, network partitions (**P**) are inevitable—nodes *will* lose connectivity. During a partition, a system must choose between **CP** (reject writes/reads that cannot reach a quorum to preserve linearizable consistency) or **AP** (serve potentially stale reads or accept divergent writes to stay available).
- **PACELC Refinement:** Even when there is *no* partition (**E**lse), systems trade off **L**atency vs. **C**onsistency (e.g., synchronous quorum replication adds latency vs. async replication).
- **Domain-Driven Choice:** Payment ledgers and inventory locks choose **CP** (never double-spend); product catalogs, caches, and user feeds choose **AP** with eventual consistency.

**Example**
```text
Payment Ledger (CP): Reject charge if primary/quorum DB is unreachable (503).
Partner Profile Cache (AP): Serve slightly stale Redis entry if origin DB is degraded.
```

**Interview Angle**
- Does a single-node PostgreSQL database satisfy CAP? (CAP applies to distributed data stores across network partitions; a primary + async replica trades consistency for read availability/latency during replica lag.)

**Common Pitfall**
- Claiming a system is "CA" (Consistent + Available) in production—networks partition, so "CA" is not an option in distributed systems.

### Fault tolerance: retries, exponential backoff, circuit breakers, timeouts --- Must-Know

**Core Concept**
- **Timeouts Everywhere:** Never make an unbounded network call. Set connect, TLS, and overall `context.WithTimeout` deadlines shorter than the caller's budget.
- **Retries with Exponential Backoff + Jitter:** Only retry **idempotent** operations on transient failures (`429`, `502`, `503`, `504`, network timeouts)—never retry `400`/`401`/`403`/`404`. Add **random jitter** (`full jitter`) so thousands of clients don't retry at the exact same millisecond (thundering herd).
- **Circuit Breaker:** Tracks recent failure rate; when failures exceed a threshold, trips to **Open** (fails fast immediately for a cooldown period to let downstream recover), then **Half-Open** (allows a few probe requests to test recovery before closing).

**Example**
```go
// Full jitter exponential backoff: sleep = rand(0, min(cap, base * 2^attempt))
maxSleep := min(30*time.Second, 200*time.Millisecond*(1<<attempt))
sleep := time.Duration(rand.Int64N(int64(maxSleep)))
```

**Interview Angle**
- Why can aggressive retries *cause* an outage (retry amplification)? (If a 3-hop call chain retries 3x at each hop, 1 user request becomes $3^3 = 27$ requests hitting an already-overloaded DB—use retry budgets or circuit breakers and avoid retrying at every layer simultaneously.)

**Common Pitfall**
- Retrying non-idempotent `POST` requests without an `Idempotency-Key`, or retrying `400 Bad Request` errors until max attempts are exhausted.

### Service communication: REST vs. messaging; synchronous vs. asynchronous calls --- Must-Know

**Core Concept**
- **Synchronous (REST / gRPC / Twirp):** Simple request-response when the caller *needs* the result immediately to proceed (e.g., `GET /v1/partner/sales_poc`, auth check). Downside: temporal coupling—if downstream is slow or down, upstream latency spikes or fails.
- **Asynchronous (Kafka / NATS / SQS):** Decouples producer and consumer availability, smooths traffic spikes (load leveling), and enables fan-out to multiple consumers. Downside: eventual consistency, broker ops, and duplicate/DLQ handling.
- **Hybrid Pattern:** Accept synchronous request -> validate & persist locally (+ outbox) -> return `202 Accepted` -> process slow/external work asynchronously.

**Example**
```text
Sync:  API Gateway -> Auth Service (must know if token is valid now)
Async: Payment Service -> Kafka -> Email Receipt + Partner Commission + Analytics
```

**Interview Angle**
- When decomposing a monolith, how do you decide if two services should talk over HTTP/gRPC vs. Kafka? (Use HTTP/gRPC for synchronous queries/commands where the caller blocks on the answer; use Kafka for domain state-change notifications and cross-domain side effects.)

**Common Pitfall**
- Chaining 5+ synchronous microservices in a single user-facing request—if each has 99.9% availability, combined availability drops and tail latency ($p_{99}$) compounds.

---

## Good-to-Know

### NATS: messaging, subjects, subscriptions, differences from Kafka --- Good-to-Know

**Core Concept**
- **Core NATS vs. JetStream:** Core NATS is ultra-lightweight, low-latency, fire-and-forget pub/sub (at-most-once—if no subscriber is listening, the message is dropped). **NATS JetStream** adds persistence, streams, consumer acks, and at-least-once replay.
- **Subject Hierarchies & Wildcards:** Supports hierarchical subjects (`scan.linux.oscap.*`, `events.>`) and built-in queue groups for load-balanced workers without managing partition counts.
- **NATS vs. Kafka:** NATS excels at low-latency control planes, request-reply RPC, IoT/agent fan-out, and lightweight deployments; Kafka excels at massive durable commit logs, strict per-partition ordering, high-throughput event streaming, and long retention/replay.

**Example**
```go
// Core NATS queue subscription: only one worker in "scanners" group handles each message
_, err := nc.QueueSubscribe("scan.tasks.*", "scanners", func(m *nats.Msg) {
	handleTask(m.Data)
})
```

**Interview Angle**
- Why might a security scanning platform use NATS for agent task dispatch while a payments platform uses Kafka for ledger/CDC events? (NATS gives low-latency wildcard routing and easy request-reply/worker queues; Kafka gives durable, ordered, replayable audit logs.)

**Common Pitfall**
- Using Core NATS (without JetStream) for critical tasks assuming messages are persisted if all worker pods are restarting.

### gRPC and Protocol Buffers: remote procedure calls, serialization, service contracts --- Good-to-Know

**Core Concept**
- **Strict Contracts & Codegen:** Define messages and RPCs in `.proto` files; generates strongly-typed client/server stubs across Go, Rust, Python, etc., eliminating manual JSON DTO drift.
- **Binary Protobuf over HTTP/2:** Compact binary encoding (smaller/faster than JSON) with HTTP/2 multiplexing, deadlines/cancellation propagation, and unary + bidirectional streaming.
- **Schema Evolution Rules:** Never reuse or change field numbers (`= 1`, `= 2`); mark removed fields `reserved`; new fields are optional by default in proto3.

**Example**
```protobuf
syntax = "proto3";
package partner.v1;

service PartnerService {
  rpc GetSalesPOC (GetSalesPOCRequest) returns (GetSalesPOCResponse);
}
```

**Interview Angle**
- What is a common operational gotcha when load-balancing gRPC in Kubernetes? (Standard L4 TCP load balancers pin a single long-lived HTTP/2 connection to one backend pod, causing uneven load—use L7 HTTP/2 load balancing like Envoy/Linkerd or client-side load balancing.)

**Common Pitfall**
- Renumbering `.proto` field tags during a refactor, which silently corrupts wire decoding between rolling-deployed services.
