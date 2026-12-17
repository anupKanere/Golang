# H. DevOps, Cloud & Production Engineering

## Must-Know

### Docker: Dockerfiles, multi-stage builds, images, containers --- Must-Know

**Core Concept**
- **Multi-Stage Builds:** Compile the Go binary in a full SDK stage (`golang:1.25-alpine`), then copy only the static binary (plus `ca-certificates` and `tzdata`) into a minimal runtime stage (`alpine:3.22`, `distroless`, or `scratch`). Shrinks image size from ~800 MB to ~15–25 MB and drastically reduces CVE attack surface.
- **Layer Caching & Static Binaries:** Copy `go.mod` and `go.sum` and run `go mod download` *before* copying source code so dependency layers cache across builds. Set `CGO_ENABLED=0` for pure-Go static binaries so Alpine/musl vs. glibc mismatches don't cause `not found` errors at runtime.
- **Security & PID 1:** Run as a non-root user (`USER nonroot` / `adduser`), never bake secrets into `ENV`/`ARG` layers, and use exec-form `ENTRYPOINT ["/app/api"]` so `SIGTERM` reaches the Go process directly (shell form wraps in `/bin/sh -c`, which may swallow signals).

**Example**
```dockerfile
FROM golang:1.25-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

FROM alpine:3.22
RUN apk add --no-cache ca-certificates tzdata && adduser -D -u 10001 appuser
USER appuser
COPY --from=builder /out/api /api
ENTRYPOINT ["/api"]
```

**Interview Angle**
- Why did a Go binary compiled on Debian/Ubuntu fail with `exec /api: no such file or directory` inside an Alpine container? (Dynamic linking against `glibc` when `CGO_ENABLED=1`—Alpine uses `musl libc`, so the dynamic linker `/lib64/ld-linux-x86-64.so.2` is missing; fix with `CGO_ENABLED=0` or compile on Alpine.)
- Why is `ca-certificates` critical in minimal Go containers? (HTTPS outbound calls to AWS, SuperLeap, or Stripe fail with `x509: certificate signed by unknown authority` without root CA certs.)

**Common Pitfall**
- Using `CMD ./api` (shell form) or running as `root` inside the container, breaking graceful `SIGTERM` shutdown and violating container least-privilege.

### CI/CD: automated builds, testing, deployment, rollback strategies --- Must-Know

**Core Concept**
- **CI Quality Gates:** Automate `gofmt`/`golangci-lint`, `go test -race ./...`, integration tests against ephemeral DB/Kafka containers, vulnerability/dependency scanning, and immutable container image tagging (Git SHA, never `:latest`).
- **Deployment Strategies:**
  - **Rolling Update:** Replaces pods gradually; simple, zero extra infra, requires backward-compatible DB/API changes (two versions run concurrently!).
  - **Blue/Green:** Two full environments; instant traffic switch and instant rollback, 2x compute during cutover.
  - **Canary:** Route 1% -> 10% -> 50% -> 100% traffic while watching error rates and $p_{99}$ latency, automating rollback on SLO breach.
- **Safe Rollbacks:** Application rollbacks only work if database migrations follow **expand-and-contract** (never drop/rename a column in the same deploy as code that stops reading it).

**Example**
```text
Safe DB + Code Rollout:
Deploy 1 (Expand): Add new nullable column `sales_poc_id` (old code still works)
Deploy 2 (Dual-write/Migrate): Backfill + app writes both, reads new
Deploy 3 (Contract): Drop old column once rollback window has passed
```

**Interview Angle**
- Why can't you safely roll back a service deploy if it ran a destructive `ALTER TABLE DROP COLUMN` migration? (The previous binary version still queries the dropped column and crashes; separate schema cleanup into a later deploy.)

**Common Pitfall**
- Tagging production Docker images as `:latest`, making rollbacks non-deterministic and debugging which exact commit is running in production painful.

### Linux fundamentals: processes, signals, permissions, networking, resource troubleshooting --- Must-Know

**Core Concept**
- **Signals & Process Lifecycle:** `SIGTERM` (15) requests graceful shutdown (catchable); `SIGKILL` (9) terminates immediately (uncatchable—sent by OOM killer or after K8s `terminationGracePeriodSeconds`). Zombie (`Z`) processes are exited children whose parent hasn't called `wait()`.
- **Permissions & File Descriptors:** Every open socket, file, and pipe consumes a file descriptor (`ulimit -n`); hitting the FD limit causes `too many open files` errors on new HTTP/DB connections.
- **Triage Toolkit:** CPU/memory (`top`/`htop`, `ps`, `free -h`, `dmesg | grep -i oom`), disk (`df -h`, `du -sh`, `iostat`), network/ports (`ss -tulpn`, `dig`, `curl -v`, `nc -zv`), logs (`journalctl`).

**Example**
```bash
# Quick production host triage: check open sockets, disk, and OOM kills
ss -s
df -h
dmesg -T | grep -i "killed process"
```

**Interview Angle**
- A service reports `no space left on device`, yet `df -h` shows 30% free space. What are two likely causes? (1: Inode exhaustion `df -i` from millions of tiny files; 2: A deleted log file is still held open by a running process—check `lsof +L1` and restart/signal the process.)

**Common Pitfall**
- Confusing `RSS` (Resident Set Size) with virtual memory (`VSZ`), or ignoring `OOMKilled` (exit code 137) events in `dmesg`/container status.

### AWS fundamentals: EC2, RDS, S3, IAM, VPC, CloudWatch --- Must-Know

**Core Concept**
- **Compute & Storage:** **EC2** (VMs, Auto Scaling Groups) / ECS / EKS for compute; **RDS / Aurora** for managed relational DBs (Multi-AZ for HA, read replicas for read scaling); **S3** for durable object storage (Parquet audit logs, backups, static assets—lifecycle rules to Glacier).
- **Networking (VPC) & Security (IAM):** **VPC** isolates resources into public subnets (ALB/NAT Gateway with IGW route) and private subnets (app servers, RDS, Kafka—no direct public IP). **Security Groups** are stateful virtual firewalls; **IAM** enforces least-privilege roles/policies (attach IAM roles to EC2/ECS/IRSA rather than hardcoding static `AWS_ACCESS_KEY_ID`s).
- **Observability (CloudWatch):** Aggregates logs, metrics (CPU, `DatabaseConnections`, `FreeableMemory`, `ReadLatency`), and alarms.

**Example**
```text
Standard Production VPC Layout:
Internet -> ALB (Public Subnet) -> Go API (Private Subnet) -> Aurora RDS (Private DB Subnet)
                                                          -> S3 via VPC Gateway Endpoint
```

**Interview Angle**
- Why use an S3 VPC Gateway Endpoint when Go services or DuckDB workers in private subnets read/write large Parquet files to S3? (Traffic stays on the AWS internal network instead of routing through a paid NAT Gateway, saving significant data-processing costs and improving throughput.)

**Common Pitfall**
- Placing RDS or Redis in a public subnet or using `0.0.0.0/0` in a database Security Group, or embedding static IAM user keys in app config instead of IAM roles.

### Production troubleshooting: CPU spikes, memory issues, database bottlenecks, failed deployments --- Must-Know

**Core Concept**
- **Systematic Triage (Observe -> Hypothesize -> Mitigate -> RCA):** First **mitigate** user impact (roll back bad deploy, shed load, scale/restart stuck pod if safe) before spending 45 minutes deep-diving; preserve evidence (heap/CPU profile, `EXPLAIN`, logs) while mitigating.
- **Common Signatures:**
  - **Go CPU Spike:** Tight loop, heavy JSON/regex/crypto, or GC thrashing when heap approaches `GOMEMLIMIT`. Capture `pprof` CPU profile.
  - **Memory / OOM (Exit 137):** Unbounded cache, goroutine leak, or large response buffering. Inspect `pprof` `heap` (`inuse_space`) & `goroutine` count.
  - **DB Bottleneck:** High `DatabaseConnections`, lock waits, slow queries, or buffer pool misses. Check Performance Insights / `SHOW PROCESSLIST` / `pg_stat_activity`.
- **Failed Deployments:** Check readiness probe failures, missing env vars/secrets, bad DB migrations, or `CrashLoopBackOff` logs.

**Example**
```text
Incident Triage Flow:
1. Alert: p99 latency > 2s, 5xx rate 8%
2. Correlate deploy timeline (did a release happen 5 mins ago?) -> if yes, rollback
3. Check DB CPU & active queries (SHOW FULL PROCESSLIST) vs App CPU/pprof
4. Mitigate -> Write blameless RCA with root cause & preventive action
```

**Interview Angle**
- How do you handle an incident where a new deployment passes `/livez` and `/readyz` checks but starts returning `500`s under real traffic? (Immediately roll back or shift canary traffic back to 0%, capture logs/traces of the failing requests, and add a CI integration/smoke test for the missed case.)

**Common Pitfall**
- Restarting pods or DB instances immediately without capturing `pprof`/query state, destroying the evidence needed to find the root cause.

### Networking: TCP, HTTP/HTTPS, DNS, TLS, connection lifecycle --- Must-Know

**Core Concept**
- **TCP Lifecycle & Pooling:** 3-way handshake (`SYN`, `SYN-ACK`, `ACK`) + TLS handshake adds multiple RTTs; HTTP/1.1 `Keep-Alive` and HTTP/2 multiplexing reuse persistent TCP connections via `http.Transport` pooling.
- **DNS & Caching:** DNS resolves hostnames to IPs with a TTL; stale DNS caching in long-lived connection pools can route traffic to terminated IPs (e.g., Aurora failover).
- **TLS & Certificates:** TLS provides confidentiality, integrity, and server (or mutual mTLS) authentication via asymmetric handshake -> symmetric session keys. Watch for expired certs and missing intermediate CAs.

**Example**
```go
// Production http.Transport tuning: avoid default MaxIdleConnsPerHost=2 bottleneck
tr := &http.Transport{
	MaxIdleConns:        100,
	MaxIdleConnsPerHost: 20,
	IdleConnTimeout:     90 * time.Second,
}
client := &http.Client{Transport: tr, Timeout: 5 * time.Second}
```

**Interview Angle**
- Why does `http.DefaultTransport` cause latency spikes or `TIME_WAIT` port exhaustion when calling a single downstream microservice at 500 RPS? (`http.DefaultTransport` has `MaxIdleConnsPerHost = 2`! With 500 concurrent requests, 498 TCP+TLS connections are opened and closed per cycle—increase `MaxIdleConnsPerHost`!)

**Common Pitfall**
- Creating a new `&http.Client{}` per request inside a handler, which disables connection pooling, leaks idle sockets, and incurs TCP+TLS handshake latency on every call.

### Monitoring and alerting: latency, throughput, error rates, saturation --- Must-Know

**Core Concept**
- **Golden Signals:** **Latency** (track $p_{50}$, $p_{95}$, $p_{99}$—averages hide tail spikes!), **Traffic** (RPS / messages per sec), **Errors** (`5xx` rate, failed jobs, DLQ rate), **Saturation** (CPU, memory, DB connections, Kafka consumer lag).
- **Actionable Alerting:** Page on **symptoms** (SLO burn rate, high `5xx` rate, growing Kafka lag, DLQ > 0) rather than noisy causes (transient 70% CPU for 30s). Every page should link to a runbook.
- **SLI / SLO / Error Budget:** SLI = measured indicator (e.g., 99.9% of `GET /pricing` < 150ms); SLO = target over a window (30 days); Error Budget = allowed unreliability before freezing risky releases.

**Example**
```text
Alert Rule (Symptom-based):
- Page: 5xx error rate > 1% for 5m OR Kafka consumer lag > 10,000 for 10m
- Ticket/Slack: Redis cache hit rate < 80% for 30m
```

**Interview Angle**
- Why is monitoring `average` API latency misleading in production? (If 99% of requests take 10ms and 1% take 10s, the average is ~110ms—seemingly fine—while 1 in 100 users experiences a 10-second hang; always use histograms/percentiles $p_{95}/p_{99}$.)

**Common Pitfall**
- Creating dozens of noisy CPU/memory alerts that page engineers at 3 AM without user impact, causing alert fatigue where real incidents get ignored.

---

## Good-to-Know

### Kubernetes: Pods, Deployments, Services, ConfigMaps, health probes --- Good-to-Know

**Core Concept**
- **Core Objects:** **Pod** (smallest deployable unit, 1+ containers sharing network/IP); **Deployment** (manages ReplicaSets, rolling updates, rollbacks); **Service** (`ClusterIP` stable virtual IP/DNS load-balancing across Pod endpoints); **ConfigMap / Secret** (injected env vars or mounted files).
- **Resource Requests & Limits:** Set CPU `requests` (for scheduling) and memory `requests == limits` (prevents unexpected OOM kills on noisy nodes); avoid overly tight CPU `limits` that cause CFS throttling spikes on Go services.
- **Probes:** `startupProbe` (for slow starters), `livenessProbe` (restart if hung), `readinessProbe` (remove from Service endpoints when unready or draining).

**Example**
```yaml
readinessProbe:
  httpGet: { path: /readyz, port: 8080 }
  periodSeconds: 5
resources:
  requests: { cpu: "250m", memory: "256Mi" }
  limits:   { memory: "256Mi" }
```

**Interview Angle**
- What happens when a Pod exceeds its memory `limit` vs. its CPU `limit`? (Memory limit -> immediate `OOMKilled` (exit 137); CPU limit -> kernel CFS throttling, causing latency spikes without killing the Pod.)

**Common Pitfall**
- Deploying a Kubernetes `Deployment` without `readinessProbe` or `preStop` sleep, causing dropped requests during rolling updates while kube-proxy/ALB endpoints propagate.

### Terraform: infrastructure as code and reproducible environments --- Good-to-Know

**Core Concept**
- **Declarative State:** Define VPCs, RDS, IAM, Kafka topics, and ECS/EKS clusters in `.tf` files; `terraform plan` previews exact diffs before `terraform apply` mutates infrastructure.
- **Remote State & Locking:** Store `terraform.tfstate` in a versioned, encrypted remote backend (e.g., S3 + DynamoDB lock table) so teammates don't overwrite each other's changes concurrently.
- **Modularity & Drift:** Use reusable modules across `dev`/`staging`/`prod` so environments stay identical; avoid manual AWS Console clicks that cause state drift.

**Example**
```hcl
terraform {
  backend "s3" {
    bucket         = "company-tf-state"
    key            = "partnerships/prod/terraform.tfstate"
    region         = "ap-northeast-1"
    dynamodb_table = "tf-state-locks"
    encrypt        = true
  }
}
```

**Interview Angle**
- How do you handle an emergency hotfix made in the AWS Console without breaking Terraform? (Run `terraform plan` to inspect drift, update the `.tf` code to match or `terraform import` new resources, and verify a clean `No changes` plan.)

**Common Pitfall**
- Committing `terraform.tfstate` (which can contain plaintext secrets/passwords) to Git or running `terraform apply` locally without state locking.

### Prometheus and Grafana: metrics collection and dashboards --- Good-to-Know

**Core Concept**
- **Pull-Based Scraping:** Prometheus scrapes `/metrics` HTTP endpoints on a schedule; applications expose **Counter** (monotonic, e.g., `http_requests_total`), **Gauge** (up/down, e.g., `in_flight_requests`), and **Histogram** (bucketed durations for `histogram_quantile(0.99, ...)`).
- **PromQL & Rate:** Counters reset on pod restart—always wrap counters in `rate(metric[5m])` or `increase(...)` rather than reading raw values.
- **Grafana Dashboards:** Build service dashboards around RED metrics (Rate, Errors, Duration) alongside DB/Kafka saturation panels for fast incident correlation.

**Example**
```promql
# p99 HTTP request latency over 5 minutes by route
histogram_quantile(0.99, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))
```

**Interview Angle**
- Why compute quantiles on Prometheus using `Histogram` buckets instead of `Summary` metrics on the client? (`Histogram` buckets can be aggregated across all pods with `sum by (le)`, whereas client-side `Summary` percentiles cannot be mathematically averaged across instances.)

**Common Pitfall**
- Using `avg()` on pod `Summary` quantiles or forgetting `sum by (le)` in `histogram_quantile()`, producing broken latency graphs.
