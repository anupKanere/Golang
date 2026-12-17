# I. Japanese Company Interview Nuances

## Must-Know

### Code readability: consistent naming, formatting, simple functions, maintainable code --- Must-Know

**Core Concept**
- **Optimize for the Reader & On-Call Teammate:** Many engineering teams in Japan emphasize long-term maintainability and shared team ownership over clever one-liners—code should be immediately understandable by any teammate during a 2 AM incident or six months later.
- **Idiomatic Consistency:** Follow `gofmt`, project linting rules, consistent domain terminology across API/DB/code, and shallow control flow with early returns.
- **Explicit Over Implicit:** Prefer straightforward, explicit Go code (clear error handling, explicit constructors, obvious control flow) over reflection magic or hidden global side effects.

**Example**
```go
// Readable, explicit validation + early return over nested if-else blocks
func (s *Service) UpdatePartnerType(ctx context.Context, id, pType string) error {
	if id == "" {
		return ErrMissingPartnerID
	}
	if !isValidPartnerType(pType) {
		return ErrInvalidPartnerType
	}
	return s.repo.UpdateType(ctx, id, pType)
}
```

**Interview Angle**
- When an interviewer asks "What makes Go code maintainable in a multi-person team?" (Consistent conventions, small cohesive packages, explicit error context, avoiding premature abstractions, and keeping PRs small and focused.)

**Common Pitfall**
- Writing overly "clever" or overly abstracted code in live-coding or take-home assignments when a clean, idiomatic, easy-to-review implementation is preferred.

### Testability: independently testable code and dependency isolation --- Must-Know

**Core Concept**
- **Design for Verification:** Inject external dependencies (DB, Kafka, HTTP clients, clock) via narrow interfaces so core domain logic can be tested deterministically without network calls or `time.Sleep`.
- **Confidence Across Layers:** Combine fast unit tests for edge cases/state machines with containerized integration tests for SQL queries, migrations, and serialization.
- **Reliability Mindset:** High-reliability product teams (especially in fintech/SaaS) treat missing tests or flaky CI checks as deployment blockers, not afterthoughts.

**Example**
```go
// Injecting a Clock function makes TTL/expiration logic 100% deterministic in tests
type OutboxCleaner struct {
	repo OutboxRepo
	now  func() time.Time
}
```

**Interview Angle**
- How do you prove a bug fix is permanent before merging? (Write a regression test that reproduces the exact failure condition first, watch it fail, apply the fix, and verify it passes in CI.)

**Common Pitfall**
- Treating tests as an optional step after implementation, leading to tightly coupled code that cannot be unit-tested without refactoring.

### Technical documentation: API documentation, architecture decisions, operational procedures --- Must-Know

**Core Concept**
- **Why Documentation Matters Here:** In bilingual or distributed teams, clear written specs (OpenAPI/Protobuf, ADRs, runbooks) align product, QA, infra, and engineering asynchronously (*nemawashi* / upfront alignment) and reduce single-person knowledge silos.
- **Architecture Decision Records (ADRs):** Briefly capture context, options considered, trade-offs, and why a choice was made (e.g., Transactional Outbox vs. dual-write) so future engineers don't re-litigate or break assumptions.
- **Operational Runbooks:** Document alerts, health checks, rollback steps, DLQ replay commands, and escalation paths alongside new services.

**Example**
```markdown
## ADR-004: Transactional Outbox for SuperLeap Sync
- Context: Direct SuperLeap HTTP calls inside DB tx risk partial failures.
- Decision: Persist `api_outbox` row in same MySQL tx + async relay with idempotency key.
- Consequence: At-least-once delivery; downstream must handle duplicate PUTs safely.
```

**Interview Angle**
- What should a good PR description or design doc include before asking teammates for review? (Problem statement, scope/non-goals, schema/API changes, failure modes/rollback plan, and how it was tested.)

**Common Pitfall**
- Writing documentation that repeats line-by-line *what* the code does (which goes stale) instead of *why* a design was chosen and *how* to operate/recover it in production.

### Code review: reviewing pull requests, constructive feedback, responding to review comments --- Must-Know

**Core Concept**
- **Constructive & Objective Feedback:** Focus on correctness, edge cases, failure modes, test coverage, and readability—not personal style preferences (let `gofmt`/`golangci-lint` handle formatting). Distinguish blocking issues (`[blocker]`) from optional suggestions (`[nit]`).
- **Receiving Feedback Gracefully:** Treat review comments as collaborative quality checks rather than criticism; if a requirement or trade-off is unclear, explain the reasoning calmly or update the code/comment so the next reader has context.
- **Small PRs:** Keep PRs small (~200–400 lines) with clear context so reviewers can catch subtle concurrency or SQL bugs instead of rubber-stamping.

**Example**
```text
Constructive review comment:
"[suggestion] Consider adding `AND id > ?` to this keyset query—if two rows share the exact same `updated_at` at the page boundary, `updated_at > ?` alone could skip rows."
```

**Interview Angle**
- How do you handle a PR review comment you disagree with? (Check if you missed a constraint first; if you still disagree, share concrete evidence—benchmark, spec, or failure scenario—politely and align on team standards.)

**Common Pitfall**
- Opening massive 2,000-line PRs with no description, or responding defensively to review questions instead of clarifying intent.

### Ownership: responsibility from implementation through deployment and production support --- Must-Know

**Core Concept**
- **End-to-End Lifecycle:** "Done" means tested, documented, deployed safely (canary/feature flag), monitored with dashboards/alerts, and verified in production—not just merged to `main`.
- **Proactive Risk Mitigation:** Anticipate migration locks, backward compatibility during rolling deploys, and cleanup of temporary feature flags/gating code after rollout.
- **On-Call & Follow-Through:** When incidents occur, stay engaged through mitigation, customer/partner impact check, and permanent preventive fixes.

**Example**
```text
Feature Rollout Checklist:
1. Expand-and-contract DB migration
2. Deploy behind feature flag (1% -> 10% -> 50% -> 100%)
3. Monitor p99 latency, 5xx, and DB CPU at each step
4. Remove dead gating code after stabilization
```

**Interview Angle**
- Tell me about a time you caught or prevented a production issue during or after a release. (Prompt: adapt to your Splitz rollout monitoring, Aurora CPU fix, or Outbox window change—emphasize what you checked, how you mitigated, and what you cleaned up.)

**Common Pitfall**
- Treating deployment as "someone else's job" (QA/SRE) and moving to the next ticket without verifying metrics or cleaning up temporary experiment flags.

### Root cause analysis: finding underlying causes rather than only fixing symptoms --- Must-Know

**Core Concept**
- **Blameless Culture:** Focus on *what* system gap allowed the failure (missing index, unbounded retry, missing CI test, unclear runbook) rather than *who* made a mistake.
- **5 Whys & Timeline:** Build an accurate timeline (detection, mitigation, recovery), separate immediate mitigation (e.g., restarting/rolling back) from true root cause, and define concrete, assignable **action items** with owners.
- **Prevent Recurrence:** A strong RCA ends with a systemic guard (e.g., query lint rule, keyset pagination test, alert on DLQ/lag) so the class of bug cannot silently recur.

**Example**
```text
Symptom: 2.5K commission transactions stuck.
Immediate Mitigation: Safe replay/reconciliation without double-crediting.
Root Cause: [Verify exact cause from your incident]
Preventive Action: Add state-transition guard / DLQ alert / integration test.
```

**Interview Angle**
- What is the difference between a workaround and a root-cause fix? (Restarting a crashing pod or manually re-running a stuck batch job is a workaround; fixing the memory leak, cursor bug, or missing index + adding an automated test is the root-cause fix.)

**Common Pitfall**
- Closing an incident RCA with vague action items like "be more careful next time" instead of automated tests, alerts, or architectural guardrails.

### Technical trade-offs: explaining choices of database, architecture, and technology --- Must-Know

**Core Concept**
- **No Silver Bullets:** Every choice trades off complexity, latency, consistency, cost, and team familiarity. Strong mid-level engineers articulate *why* an option fits current constraints and *when* they would revisit it.
- **Context-Driven Reasoning:** Explain choices in terms of concrete requirements (e.g., OLTP ACID vs. OLAP columnar scans; Kafka durable log vs. NATS low-latency pub/sub; monolith vs. service extraction).
- **Reversibility:** Highlight whether a decision is easy to change later (two-way door, e.g., caching library) vs. hard to change (one-way door, e.g., DB schema/partition key).

**Example**
```text
Trade-off Framing:
"We chose Transactional Outbox with a polling relay over Debezium CDC for `merchant_access_map` because [verify: simpler ops / existing infra], accepting slightly higher polling latency in exchange for zero new Kafka Connect infrastructure."
```

**Interview Angle**
- Tell me about a technical decision you made that you later realized had a downside, and how you handled it. (Shows maturity, objectivity, and growth mindset.)

**Common Pitfall**
- Answering "Why did you use X?" with "Because X is faster / industry standard" instead of tying it to workload characteristics, operational cost, and alternatives considered.

### Cross-team communication: coordination with product, QA, infrastructure, and engineering teams --- Must-Know

**Core Concept**
- **Shared Context Across Roles:** Translate backend constraints (eventual consistency, migration windows, rate limits, backward compatibility) into clear product/QA impact (e.g., "CRM sync may lag by a few seconds" or "we need a 2-step deploy").
- **Proactive Status Updates (*Ho-Ren-So*: Report, Contact, Consult):** Surface blockers, scope risks, or schedule impacts early—especially before hard org deadlines—with proposed options rather than waiting until the deadline slips.
- **Clear Contracts:** Agree on API schemas, error codes, and test environments early with frontend/partner/QA teams so integration doesn't stall at the end.

**Example**
```text
Proactive Update Template:
- Status: CRM sync consumer tested in staging; found edge case on out-of-order `partner_type` events.
- Impact: Needs 1 extra day for version-check guard before 10% rollout.
- Options: (A) Add guard now (recommended) vs. (B) Run daily reconciliation script during cutover.
```

**Interview Angle**
- How do you communicate a complex backend delay or production risk to a non-technical product manager? (Lead with user/business impact, explain the risk concisely without jargon, and present 2–3 concrete options with trade-offs.)

**Common Pitfall**
- Going silent when stuck on a cross-team dependency or surfacing breaking API/schema changes at the last minute before QA/release.

### Handling disagreements: resolving technical disagreements through evidence and discussion --- Must-Know

**Core Concept**
- **Disagree and Commit with Data:** Anchor disagreements in objective evidence—benchmarks, `EXPLAIN` plans, error-budget metrics, maintenance cost, or a small time-boxed prototype (POC)—rather than personal preference.
- **Understand the Other View First:** Restate the teammate's concern accurately (e.g., "You're worried Debezium adds ops overhead for a small table") before proposing an alternative; this builds trust and often reveals a real constraint.
- **Escalate Constructively When Stuck:** If two options are close, document both in a brief ADR/comparison table and ask a tech lead/architect to break the tie, then commit fully to the chosen path.

**Example**
```text
Comparing Options Objectively:
| Option | Latency | Ops Complexity | Rollback Risk |
| Dual-write | Low | Low | High (inconsistent state) |
| Outbox + Relay | Low-Med | Low-Med | Low (ACID + retryable) |
```

**Interview Angle**
- Tell me about a time you disagreed with a senior engineer or teammate on a design. (Use STAR: Situation, Task, Action—how you gathered data/listened to their constraint—and Result.)

**Common Pitfall**
- Turning architectural discussions into ego battles, or staying silent during design review and complaining after the code is merged.

### Ambiguous requirements: clarifying requirements before implementation --- Must-Know

**Core Concept**
- **Clarify Before Coding:** In both real projects and system design/coding interviews, identify unstated assumptions early: scale/QPS, consistency vs. staleness tolerance, failure behavior, idempotency, auth/tenant boundaries, and edge cases.
- **Ask Targeted Questions with Defaults:** Instead of open-ended "What do you want?", propose sensible defaults ("Should `GET /sales_poc` return cached data up to 5 minutes stale if SuperLeap is down, or fail with `503`?").
- **Confirm Acceptance Criteria:** Align on what "done" looks like (metrics, parity checks, error handling) before writing complex code.

**Example**
```text
Clarifying Questions Checklist:
1. Consistency: Is eventual consistency (seconds/minutes) acceptable, or must reads reflect writes immediately?
2. Failure mode: On downstream timeout, should we fail fast, retry async, or serve stale cache?
3. Scale & Retention: Expected RPS, payload size, and data retention period?
```

**Interview Angle**
- What do you do when a ticket or spec has conflicting or missing edge-case behavior? (List the concrete edge cases, propose the safest default for data integrity, and confirm quickly with PM/tech lead in Slack/doc before implementing.)

**Common Pitfall**
- Guessing silently on critical invariants (e.g., currency rounding, idempotency behavior, or soft vs. hard delete) and discovering the mismatch during QA or production.

---

## Good-to-Know

### Japanese technical vocabulary: 設計 (design), 開発 (development), テスト (testing), 障害対応 (incident response) --- Good-to-Know

**Core Concept**
- **Role-Dependent Expectations:** English-friendly tech companies in Tokyo/Yokohama typically conduct technical interviews in English, but knowing core Japanese engineering terms helps when reading bilingual tickets, Slack channels, or incident docs.
- **Core Lifecycle Terms:**
  - **設計 (せっけい, *sekkei*):** System/software design (基本設計 high-level design, 詳細設計 detailed design).
  - **開発 (かいはつ, *kaihatsu*):** Development / implementation.
  - **テスト (てすと, *tesuto*):** Testing (単体テスト unit test, 結合テスト integration test).
  - **障害対応 (しょうがいたいおう, *shōgai taiō*):** Incident response / troubleshooting; **再発防止 (さいはつぼうし, *saihatsu bōshi*):** Recurrence prevention (RCA action items).

**Example**
```text
Common Bilingual Ticket/Meeting Terms:
- 設計レビュー (Design review)
- 障害対応・原因調査 (Incident response & root-cause investigation)
- 本番環境 / ステージング環境 (Production / Staging environment)
```

**Interview Angle**
- How do you handle working in a team where some docs or Slack threads are in Japanese while engineering work is in English? (Be transparent about your current Japanese level, use translation tools carefully while verifying technical terms, and confirm critical specs in writing.)

**Common Pitfall**
- Overstating Japanese fluency on a resume or guessing the meaning of a Japanese production requirement without confirming.

### Japanese business communication: basic meeting etiquette, reporting, and polite workplace communication --- Good-to-Know

**Core Concept**
- **Ho-Ren-So (報連相):** **報告 (*hōkoku* — report)** progress/results promptly, **連絡 (*renraku* — inform)** stakeholders of changes/schedules, **相談 (*sōdan* — consult)** early when blocked or facing trade-offs.
- **Preparation & Punctuality:** Join meetings on time, read shared docs beforehand, state conclusions/status clearly first (Conclusion-First / *ketsuron-first*), and summarize agreed next steps in writing afterward.
- **Respectful Directness:** Be polite and collaborative, while still communicating technical risks and "no / not feasible within deadline" clearly with evidence.

**Example**
```text
Conclusion-First Update:
"Migration readiness is on track for Thursday, with one open risk on SuperLeap rate limits; here is our mitigation plan..."
```

**Interview Angle**
- Why is "bad news fast" especially valued in cross-functional teams? (Surfacing a risk early gives PMs and partner teams time to adjust rollout plans instead of discovering a blocker on launch day.)

**Common Pitfall**
- Saying "yes, no problem" to an unrealistic timeline out of politeness, then missing the deadline without warning.
