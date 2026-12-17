# D. Database Engineering

## Must-Know

### SQL fundamentals: joins, subqueries, common table expressions (CTEs), grouping, window functions, aggregations --- Must-Know

**Core Concept**
- **CTEs vs. Subqueries:** Common Table Expressions (`WITH ... AS (...)`) improve readability for multi-step queries and allow recursive hierarchies (`WITH RECURSIVE`), though in older MySQL/Postgres versions CTEs could act as optimization fences (Postgres 12+ inlines non-recursive CTEs by default unless `MATERIALIZED` is specified).
- **Window Functions vs. `GROUP BY`:** `GROUP BY` collapses rows into one row per group; window functions (`ROW_NUMBER()`, `RANK()`, `SUM(...) OVER (PARTITION BY ... ORDER BY ...)`) compute aggregates across related rows while preserving individual row detail—ideal for "latest record per partner" or running balances.
- **Logical Execution Order:** `FROM/JOIN` -> `WHERE` -> `GROUP BY` -> `HAVING` -> `SELECT` / Window Functions -> `ORDER BY` -> `LIMIT`. Filtering before grouping (`WHERE`) is much cheaper than filtering after (`HAVING`).

**Example**
```sql
-- Get the latest commission settlement per partner without self-joins
WITH ranked AS (
    SELECT partner_id, amount_cents, settled_at,
           ROW_NUMBER() OVER (PARTITION BY partner_id ORDER BY settled_at DESC, id DESC) AS rn
    FROM settlements
    WHERE status = 'completed'
)
SELECT partner_id, amount_cents, settled_at
FROM ranked
WHERE rn = 1;
```

**Interview Angle**
- What is the difference between `LEFT JOIN ... WHERE right.col = 'x'` and `LEFT JOIN ... ON ... AND right.col = 'x'`? (`WHERE` filters out `NULL` right-side rows, silently turning the `LEFT JOIN` into an `INNER JOIN`; putting the condition in `ON` preserves unmatched left rows.)
- When should you use `EXISTS` instead of `IN` with a subquery? (`EXISTS` short-circuits on the first match and handles `NULL`s safely, whereas `NOT IN (subquery)` returns zero rows if the subquery yields any `NULL`.)

**Common Pitfall**
- Using `NOT IN (SELECT partner_id FROM ...)` when `partner_id` can be `NULL`, causing the entire query to return 0 rows due to SQL three-valued logic (`UNKNOWN`).

### Indexing: B-tree indexes, composite indexes, covering indexes, index trade-offs --- Must-Know

**Core Concept**
- **B+Tree & Clustered vs. Secondary Indexes:** Relational DBs store indexes in balanced B+Trees ($O(\log N)$ lookup + efficient range scans). In MySQL InnoDB, table rows live inside the **Clustered Index** (Primary Key), and secondary indexes store `(indexed_cols, PK)`, requiring a second lookup to fetch non-indexed columns; in PostgreSQL, all indexes are secondary and point to heap tuple IDs (`ctid`).
- **Composite Index Leftmost-Prefix Rule:** An index on `(a, b, c)` accelerates predicates on `(a)`, `(a, b)`, and `(a, b, c)`, but **not** `(b)` or `(c)` alone. Place equality (`=`) columns first and range (`>`, `<`, `BETWEEN`) or `ORDER BY` columns last.
- **Covering Index & Write Amplification:** Including all `SELECT`ed columns in the index (or `INCLUDE` in Postgres) lets the DB answer from the index alone (`Using index` / `Index Only Scan`). Every extra index slows `INSERT`/`UPDATE`/`DELETE` and consumes RAM/disk.

**Example**
```sql
-- Supports: WHERE status = 'pending' AND created_at >= ? ORDER BY created_at ASC
-- Covering for id & aggregate_id lookups without touching table rows
CREATE INDEX idx_outbox_status_created ON api_outbox (status, created_at, id);
```

**Interview Angle**
- Why does wrapping an indexed column in a function (`WHERE DATE(created_at) = '2026-01-01'`) disable the B-tree index? (The index stores raw `created_at` values, not `DATE(...)` outputs; rewrite as a half-open range `created_at >= '2026-01-01' AND created_at < '2026-01-02'`.)
- Why are random UUIDv4 primary keys problematic for InnoDB clustered indexes at scale? (Random inserts cause frequent B+Tree page splits, fragmentation, and poor buffer pool locality; prefer monotonic IDs like `BIGINT AUTO_INCREMENT` or UUIDv7/ULID.)

**Common Pitfall**
- Creating separate single-column indexes on `status` and `created_at` instead of one composite index `(status, created_at)`, forcing the DB to scan thousands of rows or do expensive index merges.

### Query optimization: `EXPLAIN`, `EXPLAIN ANALYZE`, slow queries, execution plans --- Must-Know

**Core Concept**
- **`EXPLAIN` vs. `EXPLAIN ANALYZE`:** `EXPLAIN` shows the optimizer's *estimated* plan and row counts without running the query; `EXPLAIN ANALYZE` actually executes the query (careful with `INSERT`/`UPDATE`/`DELETE`—wrap in a rolled-back transaction) and reports actual execution time, loops, and rows scanned.
- **Red Flags in Plans:** Full table scans (`type: ALL` in MySQL, `Seq Scan` on large tables in Postgres), `Using filesort` / `Using temporary` on large result sets, `rows` examined vastly exceeding rows returned, and nested-loop joins with high loop counts (N+1 or missing join index).
- **Optimizer Statistics:** Outdated table statistics (`ANALYZE TABLE` / `VACUUM ANALYZE`) or low-cardinality leading columns can mislead the planner into picking a bad index or join order.

**Example**
```sql
EXPLAIN ANALYZE
SELECT id, merchant_id
FROM api_outbox
WHERE status = 'PENDING' AND created_at >= NOW() - INTERVAL 1 DAY
ORDER BY created_at ASC
LIMIT 100;
```

**Interview Angle**
- Walk through how you diagnose a sudden production DB CPU spike. (Check Performance Insights / `pg_stat_statements` / slow query log for top queries by total CPU time or lock wait -> inspect `EXPLAIN ANALYZE` -> check for missing indexes, stale stats, or sudden data-volume growth -> fix query/index or shed load.)
- Why might the query planner intentionally choose a full table scan over an index? (When the predicate matches a large percentage of rows—e.g., >15–20%—sequential I/O is faster than random index-to-heap lookups.)

**Common Pitfall**
- Testing `EXPLAIN` on a 1,000-row local dev database and assuming the plan will stay the same on a 50M-row production table.

### Transactions: ACID properties, commit, rollback, transaction boundaries --- Must-Know

**Core Concept**
- **ACID:** **Atomicity** (all-or-nothing via undo/rollback), **Consistency** (constraints, FKs, invariants preserved), **Isolation** (concurrent transactions don't corrupt each other according to isolation level), **Durability** (committed data survives crashes via WAL/redo log flushed to disk).
- **Keep Transactions Short & Local:** Never hold a DB transaction open across external HTTP/RPC calls (e.g., calling Stripe or SuperLeap inside `BEGIN ... COMMIT`), because slow network I/O holds row locks, exhausts DB connection pools, and causes cascading timeouts.
- **Correct Go Rollback Pattern:** Always `defer tx.Rollback()` immediately after `db.BeginTx` (it is a no-op if `tx.Commit()` already succeeded), and explicitly check `tx.Commit()`'s error.

**Example**
```go
tx, err := db.BeginTx(ctx, nil)
if err != nil {
	return err
}
defer tx.Rollback() // safe no-op after Commit

if _, err := tx.ExecContext(ctx, "UPDATE wallets SET balance = balance - ? WHERE id = ?", amt, id); err != nil {
	return err
}
if _, err := tx.ExecContext(ctx, "INSERT INTO outbox (payload) VALUES (?)", payload); err != nil {
	return err
}
return tx.Commit()
```

**Interview Angle**
- How do you guarantee atomicity when you must update your DB *and* notify an external service? (Use the Transactional Outbox pattern: commit both state and outbox row in one local ACID transaction, then relay asynchronously.)
- What happens if `defer tx.Rollback()` is omitted and an early return occurs? (The connection remains in an open transaction state until GC/close or pool timeout, holding locks and leaking pool capacity.)

**Common Pitfall**
- Calling a third-party API inside a DB transaction, causing connection pool exhaustion and lock contention whenever the third-party API slows down.

### Isolation levels: read committed, repeatable read, serializable; dirty and non-repeatable reads --- Must-Know

**Core Concept**
- **Anomalies:** **Dirty Read** (reading uncommitted changes), **Non-Repeatable Read** (re-reading a row sees committed updates from another tx), **Phantom Read** (re-running a range query sees newly inserted/deleted rows), **Lost Update** (two read-modify-write transactions overwrite each other).
- **Standard Levels & Engine Reality:**
  - **Read Committed** (Postgres default): Each statement sees a fresh snapshot of committed data; prevents dirty reads, allows non-repeatable/phantom reads.
  - **Repeatable Read** (MySQL InnoDB default): Transaction uses a consistent snapshot from its first read; InnoDB uses Next-Key Locks (gap + record locks) on locking reads (`SELECT ... FOR UPDATE`) to prevent phantoms, while Postgres uses Snapshot Isolation (preventing phantoms, though write skew is still possible).
  - **Serializable:** Prevents all anomalies including write skew (Postgres uses Serializable Snapshot Isolation `SSI` and aborts conflicting transactions with `40001`, requiring app retries).
- **Preventing Lost Updates:** Use `SELECT ... FOR UPDATE` (pessimistic lock) or optimistic locking (`UPDATE ... SET balance = ?, version = version + 1 WHERE id = ? AND version = ?` and check `RowsAffected == 1`).

**Example**
```sql
-- Optimistic locking for safe concurrent balance/state updates without long locks
UPDATE merchant_access_map
SET partner_type = ?, version = version + 1
WHERE merchant_id = ? AND version = ?;
-- App checks RowsAffected() == 1; if 0, retry or return 409 Conflict.
```

**Interview Angle**
- In PostgreSQL `READ COMMITTED`, if two concurrent requests read `balance = 100` and both subtract `80` and write back `20`, what happens? (Lost update / race condition! Fix with atomic `UPDATE accounts SET balance = balance - 80 WHERE id = ? AND balance >= 80`, `SELECT ... FOR UPDATE`, or optimistic `version` check.)
- Why do financial systems rarely run every query at `SERIALIZABLE`? (Higher abort/retry rates and lock contention reduce throughput; teams use `READ COMMITTED` / `REPEATABLE READ` combined with explicit `FOR UPDATE`, atomic conditional updates, or unique constraints.)

**Common Pitfall**
- Assuming `REPEATABLE READ` automatically prevents lost updates when doing `SELECT balance` followed by `UPDATE SET balance = <computed>` in application code without `FOR UPDATE` or a `WHERE` version/balance guard.

### Deadlocks: causes, prevention, detection, troubleshooting --- Must-Know

**Core Concept**
- **Cause:** Circular lock wait—Transaction A holds lock X and waits for lock Y, while Transaction B holds lock Y and waits for lock X.
- **Detection & Resolution:** InnoDB and PostgreSQL run automatic deadlock detectors (wait-for graph) that abort one victim transaction (`Error 1213` in MySQL, `40P01` in Postgres) so the other can proceed.
- **Prevention:** Acquire locks in a **consistent deterministic order** (e.g., sort account/merchant IDs ascending before `SELECT ... FOR UPDATE`), keep transactions short, ensure `WHERE` clauses use indexes (missing indexes cause InnoDB to lock *every* scanned row/gap, dramatically increasing deadlocks), and retry deadlock errors idempotently.

**Example**
```go
// Prevent transfer deadlocks by always locking accounts in sorted ID order.
first, second := fromID, toID
if second < first {
	first, second = second, first
}
// SELECT ... FROM accounts WHERE id IN (?, ?) ORDER BY id ASC FOR UPDATE
```

**Interview Angle**
- Why can adding a missing index *eliminate* deadlocks in MySQL InnoDB? (Without an index, an `UPDATE` or `FOR UPDATE` scans and locks far more records and gaps than necessary; an index narrows locking to just the matching row.)
- How do you troubleshoot recurring deadlocks in production MySQL? (Run `SHOW ENGINE INNODB STATUS` to inspect the `LATEST DETECTED DEADLOCK` section, which shows both queries, the exact locks held, and the locks waited on.)

**Common Pitfall**
- Locking rows in arbitrary request order (e.g., bulk updates from an unsorted map/slice), creating frequent circular waits under concurrent traffic.

### PostgreSQL and MySQL: practical differences, query behavior, indexing --- Must-Know

**Core Concept**
- **Storage & Primary Keys:** MySQL InnoDB clusters table data by Primary Key (fast PK lookups, secondary indexes store PK); PostgreSQL stores rows in an unordered heap and all indexes store physical `ctid` (table bloat requires `VACUUM`).
- **Concurrency & MVCC:** Postgres creates new row versions in the heap (`VACUUM` reclaims dead tuples); InnoDB updates in-place and stores old versions in the undo log.
- **Transactional DDL & Types:** Postgres supports transactional DDL (can `ROLLBACK` `ALTER TABLE`), partial indexes (`WHERE status = 'PENDING'`), `JSONB` with GIN indexes, and `RETURNING` on `INSERT`/`UPDATE`; MySQL auto-commits DDL (non-transactional) and uses `utf8mb4` (must be careful not to use legacy `utf8` which is 3-byte).

**Example**
```sql
-- PostgreSQL partial index: indexes only active/pending rows, keeping index tiny
CREATE INDEX idx_outbox_pending ON api_outbox (created_at) WHERE status = 'PENDING';
```

**Interview Angle**
- Why is `ALTER TABLE` on a huge MySQL table risky without online-DDL tools (`gh-ost` / `pt-online-schema-change` / `ALGORITHM=INPLACE`)? (Certain schema changes acquire metadata/table locks that block reads/writes and cause replication lag.)
- How does `COUNT(*)` behave on a large table in Postgres vs. MySQL InnoDB? (Both must scan an index/table because MVCC visibility differs per transaction—neither maintains a free global row count for InnoDB/Postgres tables.)

**Common Pitfall**
- Assuming MySQL `utf8` supports 4-byte emojis/certain CJK characters—in MySQL, `utf8` is `utf8mb3`; always use `utf8mb4`.

### Database scaling: connection pooling, replication, read replicas, partitioning --- Must-Know

**Core Concept**
- **Connection Pooling:** DB connections are expensive (OS process/thread + memory per connection). In Go's `database/sql`, configure `SetMaxOpenConns`, `SetMaxIdleConns`, `SetConnMaxLifetime` (shorter than DB/proxy idle timeout and DNS TTL for Aurora failover), and `SetConnMaxIdleTime`. At high pod counts, use a proxy like PgBouncer (Postgres) or RDS Proxy.
- **Read Replicas & Replication Lag:** Offload heavy read/reporting queries to read replicas. Because replication is typically asynchronous, **read-after-write** immediately after a user mutation can return stale data—route critical read-after-write queries to the primary or use sticky/session tokens.
- **Table Partitioning:** Split huge tables (e.g., audit logs by `created_at` month) so queries with partition-key predicates prune partitions and old data can be dropped via `DROP PARTITION` instead of expensive `DELETE`s.

**Example**
```go
db.SetMaxOpenConns(25)
db.SetMaxIdleConns(25)
db.SetConnMaxLifetime(5 * time.Minute) // ensures Aurora failover DNS refresh
db.SetConnMaxIdleTime(2 * time.Minute)
```

**Interview Angle**
- Why set `SetConnMaxLifetime` to a few minutes in AWS Aurora? (If an Aurora writer fails over to a reader, DNS updates to the new writer IP; long-lived pooled connections pinned to the old IP will fail or hit a read-only node until recycled.)
- What happens if you set `MaxOpenConns = 100` across 50 Kubernetes pods? (5,000 potential connections—enough to overwhelm `max_connections` and cause context-switching/CPU thrashing on the DB!)

**Common Pitfall**
- Leaving `SetMaxOpenConns(0)` (unlimited) in Go's `database/sql`, allowing a traffic spike or slow query to open thousands of connections and crash the database.

### Schema design: normalization, denormalization, foreign keys, constraints --- Must-Know

**Core Concept**
- **Normalization (1NF–3NF):** Eliminates redundant data and update anomalies so each fact has one source of truth (crucial for financial/payment/ledger systems).
- **Controlled Denormalization:** Duplicate read-heavy fields (e.g., `merchant_name` on an invoice snapshot or pre-aggregated daily totals) when joins become bottlenecks or historical point-in-time snapshots are required (e.g., price/tax rate at purchase time).
- **Constraints as Last Line of Defense:** Enforce `NOT NULL`, `UNIQUE`, `CHECK` (`amount_cents > 0`), and Foreign Keys in the database—application validation alone can be bypassed by concurrent requests, scripts, or multiple services.

**Example**
```sql
CREATE TABLE ledger_entries (
    id              BIGSERIAL PRIMARY KEY,
    idempotency_key VARCHAR(64) NOT NULL UNIQUE,
    account_id      BIGINT NOT NULL REFERENCES accounts(id),
    amount_cents    BIGINT NOT NULL CHECK (amount_cents <> 0),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**Interview Angle**
- When might you intentionally omit Foreign Key constraints in a high-scale or microservice architecture? (Across service boundaries where tables live in separate databases, or on ultra-high-throughput append-only/sharded tables where FK lock checks hurt write latency.)
- How do you store monetary amounts in SQL? (Integer minor units like `BIGINT` cents/paise or fixed-point `DECIMAL(19, 4)`—never `FLOAT`/`DOUBLE` due to IEEE-754 binary rounding errors.)

**Common Pitfall**
- Storing money as `FLOAT`/`DOUBLE` or relying solely on application-level uniqueness checks (`SELECT` then `INSERT`) without a `UNIQUE` DB constraint, which fails under concurrency.

---

## Good-to-Know

### Sharding: horizontal partitioning and operational complexity --- Good-to-Know

**Core Concept**
- **When to Shard:** Only after vertical scaling, query/index optimization, caching, read replicas, and table partitioning are exhausted—sharding splits data across independent DB nodes by a shard key (e.g., `merchant_id` or `tenant_id`).
- **Shard Key Selection:** Must distribute writes evenly (avoid hot shards) and align with most queries so requests hit a single shard; changing a shard key later is painful.
- **Operational Costs:** Cross-shard joins, cross-shard transactions (2PC), global uniqueness, and rebalancing shards during growth add major complexity.

**Example**
```text
Shard Key: hash(merchant_id) % num_shards (or consistent hashing / Vitess vindex)
All tables for a merchant (orders, settlements, outbox) co-located on the same shard.
```

**Interview Angle**
- What is the "hotspot" problem in range-based sharding (e.g., sharding by `created_at` or sequential ID)? (All new writes hit the latest shard while older shards sit idle; hash-based sharding spreads writes evenly.)

**Common Pitfall**
- Sharding prematurely before fixing missing indexes, N+1 queries, and connection pooling, inheriting distributed DB complexity unnecessarily.

### Database internals: Multi-Version Concurrency Control (MVCC), Write-Ahead Logging (WAL), buffer pools --- Good-to-Know

**Core Concept**
- **MVCC:** Readers don't block writers and writers don't block readers because each transaction sees a consistent snapshot of row versions (`xmin`/`xmax` in Postgres, undo-log rollback pointers in MySQL InnoDB).
- **WAL / Redo Log:** Before modifying data pages in memory (Buffer Pool / Shared Buffers), changes are appended sequentially to the WAL/redo log and `fsync`ed on commit—turning random disk writes into fast sequential writes while guaranteeing crash durability.
- **Buffer Pool:** In-memory cache of data/index pages (`innodb_buffer_pool_size`, `shared_buffers`). When working set exceeds RAM, cache misses force disk I/O and CPU/latency spikes.

**Example**
```text
Write path: Modify page in Buffer Pool (dirty page) -> Append to WAL (fsync on COMMIT) -> Background checkpoint flushes dirty pages to data files.
```

**Interview Angle**
- Why can long-running read transactions hurt write/vacuum performance in MVCC databases? (They pin old snapshots, preventing Postgres `VACUUM` from reclaiming dead tuples or causing MySQL undo logs to grow.)

**Common Pitfall**
- Running large unindexed scans that read gigabytes of cold rows through the buffer pool, evicting hot working-set pages and degrading latency for all other queries.
