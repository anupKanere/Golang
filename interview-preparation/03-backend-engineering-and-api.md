# C. Backend Engineering & API Development

## Must-Know

### REST API design: HTTP methods, status codes, resource naming, pagination, filtering --- Must-Know

**Core Concept**
- **Method Semantics:** `GET` (safe, idempotent), `PUT` (idempotent full replace), `DELETE` (idempotent), `POST` (non-idempotent create/action unless paired with an `Idempotency-Key`), `PATCH` (partial update).
- **Status Codes:** `200 OK`, `201 Created` (with `Location` header), `202 Accepted` (async job queued), `204 No Content`, `400 Bad Request` (malformed syntax/validation), `401 Unauthorized` (unauthenticated), `403 Forbidden` (authenticated but lacks permission), `409 Conflict` (state/version conflict), `422 Unprocessable Entity` (semantic validation), `429 Too Many Requests` (`Retry-After`), `500`/`502`/`503`/`504`.
- **Resource Naming & Filtering:** Use plural nouns (`/v1/partners/{id}/merchants`) and query parameters for filtering/sorting/pagination (`?status=active&limit=50&cursor=...`); return consistent error envelopes (`{"error":{"code":"...","message":"..."}}`).

**Example**
```go
// Returning 202 Accepted for an async CRM sync request
w.Header().Set("Content-Type", "application/json")
w.WriteHeader(http.StatusAccepted)
_ = json.NewEncoder(w).Encode(map[string]string{
	"job_id": jobID,
	"status": "queued",
})
```

**Interview Angle**
- When do you return `401` vs `403` vs `404`? (`401` when credentials are missing/invalid; `403` when identity is known but unauthorized; `404` sometimes intentionally instead of `403` to avoid leaking existence of a tenant's resource.)
- Why return `202 Accepted` instead of `200 OK` for slow downstream workflows? (Avoids holding HTTP connections open across slow external calls and prevents client/gateway timeouts.)

**Common Pitfall**
- Returning `200 OK` with `{"success": false, "error": "..."}` in the JSON body, which breaks HTTP monitoring, client retry logic, and API gateway observability.

### API versioning: backward compatibility and safe introduction of breaking changes --- Must-Know

**Core Concept**
- **Additive vs. Breaking Changes:** Adding optional JSON fields, new endpoints, or new optional query parameters is backward-compatible; renaming/removing fields, changing field types, tightening validation, or changing error codes is breaking.
- **Versioning Strategies:** URI path versioning (`/v1/...`, `/v2/...`) is explicit, easy to route at API gateways, and easy to cache/debug; header versioning (`Accept: application/vnd.api.v2+json`) keeps URLs clean but is harder to test in browsers/curl.
- **Deprecation Lifecycle:** Run `v1` and `v2` concurrently (often translating `v1` -> `v2` internally), emit `Deprecation` / `Sunset` headers, track `v1` caller metrics, and only retire `v1` after traffic drops to zero.

**Example**
```go
// Additive evolution: add new field while keeping old field populated during migration
type SalesPOCResponse struct {
	POCEmail    string `json:"poc_email"`               // existing field
	OwnerUserID string `json:"owner_user_id,omitempty"` // new optional field
}
```

**Interview Angle**
- How do you handle breaking changes in an internal microservice API vs. a public partner API? (Internal services can coordinate schema changes via Protobuf/Twirp + consumer-driven contract tests, though still requiring expand-and-contract rollouts; public APIs require long deprecation windows.)
- What is the "expand and contract" pattern for API/schema changes? (Expand: add new field/endpoint alongside old; migrate callers; Contract: remove old field/endpoint once unused.)

**Common Pitfall**
- Using `json.Decoder.DisallowUnknownFields()` in internal clients, which turns *any* additive field from an upstream service into a breaking deserialization error.

### Authentication vs. authorization: JWT, sessions, OAuth 2.0, role-based access control (RBAC) --- Must-Know

**Core Concept**
- **AuthN vs. AuthZ:** Authentication (**AuthN**) verifies *who* the caller is; Authorization (**AuthZ**) verifies *what* that identity may do on a specific resource (including tenant/merchant ownership checks, not just role checks).
- **JWT vs. Stateful Sessions:** JWTs (JSON Web Tokens) are self-contained and signed (stateless verification at edge/services), making revocation hard before `exp` (needs short TTL + refresh tokens or a Redis blocklist). Stateful opaque session tokens stored in Redis allow instant revocation and smaller cookies at the cost of a Redis lookup per request.
- **OAuth 2.0 & RBAC:** OAuth 2.0 delegates authorization via scoped access tokens (e.g., `client_credentials` for service-to-service, Authorization Code + PKCE for user login); RBAC maps users to roles and roles to permissions, always enforced server-side on every endpoint.

**Example**
```go
// Always enforce both role AND resource/tenant ownership (prevents BOLA/IDOR).
func (h *Handler) GetMerchant(w http.ResponseWriter, r *http.Request) {
	claims := auth.ClaimsFromCtx(r.Context())
	merchantID := r.PathValue("id")
	if !claims.HasRole("partner_admin") || !h.authz.CanAccessMerchant(r.Context(), claims.PartnerID, merchantID) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	// proceed
}
```

**Interview Angle**
- Why should you never put sensitive PII or mutable permissions into a long-lived JWT? (JWT payloads are Base64-encoded, not encrypted, and stale permissions persist until token expiry.)
- What is Broken Object Level Authorization (BOLA / IDOR) and how do you prevent it? (A user with valid AuthN accesses another tenant's `/merchants/{other_id}`; prevent by scoping every DB query by `partner_id`/`tenant_id` from the verified token, never from the request body.)

**Common Pitfall**
- Accepting `jwt` with `alg: "none"` or trusting unverified JWT claims before signature, `exp`, `iss`, and `aud` validation.

### Middleware: authentication, logging, request IDs, recovery, rate limiting --- Must-Know

**Core Concept**
- **Execution Order Matters:** Outer middleware wraps inner middleware. Typical safe order: `RequestID` -> `Recovery` -> `Metrics/Tracing` -> `StructuredLogging` -> `RateLimit` -> `AuthN` -> `Handler`. Putting `Recovery` outside `Logging` ensures panics still get logged with request IDs.
- **Request IDs & Correlation:** Read `X-Request-ID` / `traceparent` if provided by an upstream gateway (or generate a UUID), attach it to `r.Context()`, set it on the response header, and include it in all structured logs and outbound HTTP/Kafka headers.
- **ResponseWriter Wrapping:** Standard `http.ResponseWriter` does not expose the written status code; wrap it in middleware to capture `statusCode` and `bytesWritten` for accurate access logs and Prometheus metrics.

**Example**
```go
func RequestIDMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		reqID := r.Header.Get("X-Request-ID")
		if reqID == "" {
			reqID = uuid.NewString()
		}
		w.Header().Set("X-Request-ID", reqID)
		ctx := context.WithValue(r.Context(), requestIDKey, reqID)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
```

**Interview Angle**
- Why should `RateLimit` run before expensive `AuthN` (e.g., bcrypt/DB lookup) for unauthenticated endpoints, vs. after `AuthN` for per-tenant quotas? (IP-based rate limiting early protects CPU/DB from floods; per-merchant rate limiting requires knowing the authenticated `merchant_id`.)
- What sensitive fields must be scrubbed in logging middleware? (`Authorization`, `Cookie`, API keys, PAN/card numbers, tokens, and PII.)

**Common Pitfall**
- Reading `r.Body` in logging/HMAC middleware without restoring it (`r.Body = io.NopCloser(bytes.NewReader(body))`), causing the downstream handler to read an empty body.

### Idempotency: preventing duplicate payment or transaction processing --- Must-Know

**Core Concept**
- **Why It's Mandatory:** Networks fail *after* a server processes a request and *before* the client receives the response. Retrying a `POST /payments` or `POST /payouts` without idempotency causes double charges or duplicate ledger entries.
- **Idempotency Key Mechanism:** Client generates a unique key (e.g., UUIDv4) per logical operation and sends `Idempotency-Key`. The server stores `(idempotency_key, request_hash, status, response_body)` in an ACID DB (unique constraint) or Redis (`SET NX` + DB fallback).
- **Payload Mismatch & Concurrency:** Hash the request payload—if the same key arrives with a *different* payload, return `422`/`409`. If a duplicate request arrives while the first is still `IN_PROGRESS`, return `409 Conflict` (or wait briefly) rather than executing concurrently.

**Example**
```sql
CREATE TABLE idempotency_keys (
    idempotency_key VARCHAR(64) PRIMARY KEY,
    request_hash    CHAR(64) NOT NULL,
    status          VARCHAR(16) NOT NULL, -- IN_PROGRESS, COMPLETED
    response_code   INT,
    response_body   JSONB,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

**Interview Angle**
- Why is Redis alone risky as the sole source of truth for payment idempotency? (If Redis evicts a key or crashes before AOF flush, a retry could double-charge; store the idempotency record in the *same* ACID DB transaction as the payment/ledger write, using Redis only as a fast cache if needed.)
- What should happen if the first attempt fails with a `500` or downstream timeout vs. a `400` validation error? (If it failed before side effects, either delete/mark key failed so the client can safely retry with the same key, or cache deterministic `4xx` responses.)

**Common Pitfall**
- Using `INSERT IGNORE` or Redis `SETNX` without comparing the request payload hash, allowing a client bug that reuses an old idempotency key for a *new* payment amount to silently return the old receipt.

### Rate limiting: token bucket, leaky bucket, API abuse handling --- Must-Know

**Core Concept**
- **Algorithms:**
  - **Token Bucket:** Bucket refills at rate $r$ up to burst capacity $b$; allows short traffic bursts while enforcing average rate $r$ (e.g., `golang.org/x/time/rate` in-memory).
  - **Leaky Bucket / GCRA:** Smooths output to a constant rate, preventing downstream bursts.
  - **Fixed vs. Sliding Window:** Fixed window has boundary-burst issues (2x limit at minute boundary); Sliding Window Log/Counter in Redis smooths boundary spikes.
- **Distributed Rate Limiting:** In-memory limiters work per-pod only; for cluster-wide per-merchant limits, use Redis with an atomic Lua script (or Redis `INCR` + `EXPIRE` / sorted-set sliding window).
- **Client Signals:** Return `429 Too Many Requests` with `Retry-After` and `X-RateLimit-Remaining` headers; fail-open vs. fail-closed depends on whether availability or downstream protection is prioritized if Redis goes down.

**Example**
```go
// In-memory per-pod token bucket (10 req/s, burst 20)
limiter := rate.NewLimiter(10, 20)
if !limiter.Allow() {
	w.Header().Set("Retry-After", "1")
	http.Error(w, "rate limit exceeded", http.StatusTooManyRequests)
	return
}
```

**Interview Angle**
- Why use a Lua script in Redis for distributed rate limiting instead of separate `GET`, `INCR`, and `EXPIRE` commands? (Multiple round-trips create a race condition where two concurrent requests read the same count, or a crash between `INCR` and `EXPIRE` leaves a key with no TTL forever.)
- How do you handle `429` responses from an external API like SuperLeap? (Respect `Retry-After` header, apply exponential backoff + jitter, and use a client-side token bucket to stay below their quota.)

**Common Pitfall**
- Keying rate limits solely on `r.RemoteAddr` behind a load balancer or NAT—all traffic appears to come from the load balancer's IP unless you inspect trusted `X-Forwarded-For` or authenticate by `partner_id`/`api_key`.

### Caching: cache-aside, time-to-live (TTL), invalidation, Redis --- Must-Know

**Core Concept**
- **Cache-Aside (Lazy Loading):** Read path checks Redis -> on miss, queries DB, writes to Redis with a TTL, and returns. Write path updates DB and **deletes** (invalidates) the cache key rather than updating it, avoiding race conditions where stale concurrent writes overwrite newer ones.
- **Failure Modes & Mitigations:**
  - **Cache Stampede (Thundering Herd):** Many requests miss an expired hot key simultaneously and hammer the DB. Fix with `singleflight.Group` in Go (coalesces concurrent misses per pod) or probabilistic early expiration.
  - **Cache Penetration:** Queries for non-existent IDs always miss cache and hit DB. Fix by caching negative results (`NOT_FOUND` sentinel with short TTL) or Bloom filters.
  - **Cache Avalanche:** Many keys expire at the exact same second. Fix by adding random jitter to TTLs.
- **Redis Eviction & Persistence:** Understand `allkeys-lru` vs. `volatile-lru` and never treat a non-persistent cache as the source of truth.

**Example**
```go
// singleflight prevents DB stampede when a hot key expires.
var sf singleflight.Group

val, err, _ := sf.Do("partner:"+id, func() (any, error) {
	if cached, ok := r.redisGet(ctx, id); ok {
		return cached, nil
	}
	p, err := r.db.GetPartner(ctx, id)
	if err == nil {
		_ = r.redisSet(ctx, id, p, 5*time.Minute+jitter())
	}
	return p, err
})
```

**Interview Angle**
- Why delete the cache key on DB update instead of updating the cache value directly? (Two concurrent updates `T1` and `T2` can commit to DB in order `T1 -> T2` but write to Redis in order `T2 -> T1`, leaving stale `T1` data in Redis until TTL expires.)
- What happens if Redis is unreachable on the read path? (Design for graceful degradation: log/alert on cache errors and fall back to DB with circuit-breaking/rate-limiting so a Redis outage doesn't cascade into a full API outage.)

**Common Pitfall**
- Caching unbounded data without a TTL or eviction policy, causing Redis to hit `maxmemory` and fail writes.

### API security: input validation, SQL injection prevention, secrets management, OWASP API risks --- Must-Know

**Core Concept**
- **Input Validation & SQL Injection:** Validate types, lengths, ranges, and allowlisted enums at the API boundary. Always use parameterized queries (`db.QueryContext(ctx, "... WHERE id = ?", id)`)—never string-concatenate user input into SQL (including dynamic `ORDER BY` columns, which must be allowlisted).
- **Secrets Management:** Never commit secrets to Git or bake them into Docker images; inject via secrets managers (AWS Secrets Manager / Parameter Store / Vault) or K8s secrets, rotate regularly, and mask in logs.
- **OWASP API Top Risks:** Prevent BOLA/IDOR (verify object ownership per tenant), Mass Assignment (bind request JSON into explicit input DTOs, never directly into DB models), Excessive Data Exposure (return response DTOs, not raw DB structs), and SSRF (validate/restrict outbound webhook URLs against private/metadata IPs like `169.254.169.254`).

**Example**
```go
// Allowlist dynamic ORDER BY columns because SQL parameters cannot bind identifiers.
var allowedSortCols = map[string]string{
	"created_at": "created_at",
	"amount":     "amount_cents",
}
col, ok := allowedSortCols[req.SortBy]
if !ok {
	return ErrInvalidSortColumn
}
```

**Interview Angle**
- How do you verify webhook authenticity from a payment gateway or CRM? (Verify HMAC-SHA256 signature using constant-time comparison `hmac.Equal`, check a timestamp header to prevent replay attacks, and read the raw body before JSON unmarshaling.)
- Why is `==` unsafe for comparing API tokens or HMAC signatures? (Short-circuits on first mismatched byte, leaking timing side-channel information; always use `subtle.ConstantTimeCompare` or `hmac.Equal`.)

**Common Pitfall**
- Using `fmt.Sprintf("SELECT * FROM users ORDER BY %s", sortField)` with unvalidated query parameters, opening a SQL injection vector even when `WHERE` clauses are parameterized.

### Pagination: offset vs. cursor-based pagination and performance implications --- Must-Know

**Core Concept**
- **Offset Pagination (`LIMIT 20 OFFSET 100000`):** Simple and supports jumping to arbitrary page numbers, but degrades linearly ($O(\text{offset} + \text{limit})$) because the DB must scan and discard `OFFSET` rows. Also suffers from duplicate/skipped rows if records are inserted or deleted between page fetches.
- **Cursor (Keyset) Pagination:** Uses a deterministic, unique sort tuple `(updated_at, id)` and `WHERE (updated_at, id) > (?, ?) ORDER BY updated_at ASC, id ASC LIMIT ?`. Uses a composite index for $O(\log N + \text{limit})$ seek performance regardless of depth and prevents cross-page drift.
- **Trade-offs:** Cursor pagination cannot jump to "page 47" directly and requires encoding the cursor opaquely (e.g., Base64 JSON/token) so clients don't couple to internal columns.

**Example**
```sql
-- Keyset pagination: deterministic even when multiple rows share the exact same updated_at
SELECT id, partner_id, updated_at
FROM merchant_access_map
WHERE (updated_at > ?)
   OR (updated_at = ? AND id > ?)
ORDER BY updated_at ASC, id ASC
LIMIT 100;
```

**Interview Angle**
- Why does `WHERE updated_at > :last_ts` without `id` cause silent data loss in batch jobs? (If 50 rows share the exact same `updated_at` timestamp and the page limit cuts off at row 20, `updated_at > :last_ts` skips the remaining 30 rows!)
- How do you know if there is a `has_next` page without running an expensive `SELECT COUNT(*)`? (Query `LIMIT N + 1` rows; if `N + 1` rows are returned, `has_next = true` and return only the first `N`.)

**Common Pitfall**
- Running `SELECT COUNT(*)` on a 50M-row table on every paginated API request, turning a fast indexed page query into a full index/table scan.

---

## Good-to-Know

### GraphQL: queries, mutations, resolvers, REST trade-offs --- Good-to-Know

**Core Concept**
- **Schema-Driven & Client-Selected Fields:** Clients query a single `/graphql` endpoint using typed schemas (`Query` for reads, `Mutation` for writes) and request exact fields, avoiding over-fetching and under-fetching across multiple REST round-trips.
- **N+1 Resolver Problem:** Nested resolvers (`partner -> merchants -> invoices`) easily trigger $1 + N$ DB queries unless batched per-request using the **DataLoader** pattern.
- **Trade-offs vs. REST:** HTTP caching (CDN/browser GET caching) is harder with GraphQL `POST` queries, rate limiting by request count is misleading (one query can be deeply nested—needs query complexity/depth limits), and REST/gRPC remain simpler for service-to-service backend APIs.

**Example**
```graphql
type Query {
  partner(id: ID!): Partner
}
type Partner {
  id: ID!
  name: String!
  merchants(limit: Int = 20): [Merchant!]!
}
```

**Interview Angle**
- When would you recommend GraphQL vs. REST vs. gRPC? (GraphQL for BFF/aggregation layers serving diverse mobile/web UIs; REST for public partner APIs and simple CRUD; gRPC/Twirp for internal high-throughput service-to-service calls.)

**Common Pitfall**
- Exposing a GraphQL API without max query depth/complexity limits, allowing a single malicious nested query to DoS the backend.

### WebSockets: persistent connections and real-time communication --- Good-to-Know

**Core Concept**
- **Full-Duplex Persistent TCP:** Upgrades an HTTP/1.1 connection (`101 Switching Protocols`) to a long-lived bidirectional frame stream, avoiding HTTP polling overhead for live notifications, dashboards, or chat.
- **Operational Complexity:** Stateful connections complicate load balancing (need sticky sessions or L4/WebSocket-aware proxies), horizontal scaling (instances need Redis Pub/Sub or NATS to fan out messages across pods), and graceful shutdowns.
- **Liveness & Backpressure:** Use periodic ping/pong heartbeats to detect half-open dead TCP connections, and enforce per-connection send buffers/timeouts so slow clients don't exhaust server memory.

**Example**
```go
// Fan-out pattern across multiple Go API pods:
// Pod A publishes event -> Redis Pub/Sub / NATS -> All Pods -> matching local WebSocket connections.
```

**Interview Angle**
- When is Server-Sent Events (SSE) or short polling a better choice than WebSockets? (SSE is simpler when updates are strictly server-to-client over standard HTTP with automatic browser reconnection; polling is fine when updates are infrequent.)

**Common Pitfall**
- Spawning unbounded writer goroutines or blocking broadcasts on a slow client's WebSocket write, stalling delivery to all other connected clients.
