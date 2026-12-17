# A. Core Engineering Fundamentals

## Must-Know

### Object-Oriented Programming (OOP): encapsulation, abstraction, inheritance, polymorphism --- Must-Know

**Core Concept**
- **Encapsulation & Abstraction:** Hide internal state behind well-defined boundaries (unexported fields in Go, private fields in Java/Python) and expose only behavior contracts so callers depend on *what* an object does, not *how* it stores state.
- **Polymorphism without Inheritance:** In Go, polymorphism is achieved via interfaces (behavioral subtyping) rather than class hierarchies—any type implementing the required methods satisfies the contract without explicit `implements` declarations.
- **Practical Boundary:** Over-abstracting early creates indirection without value; introduce abstractions at real seams (external APIs, storage, payment gateways) where multiple implementations or test doubles are needed.

**Example**
```go
// PaymentProcessor abstracts the gateway behind a behavioral contract.
type PaymentProcessor interface {
	Charge(ctx context.Context, amountCents int64, idempotencyKey string) error
}

type StripeClient struct {
	apiKey string // encapsulated unexported state
}

func (s *StripeClient) Charge(ctx context.Context, amountCents int64, key string) error {
	// HTTP call using s.apiKey
	return nil
}
```

**Interview Angle**
- How do you achieve polymorphism and code reuse in Go without classical inheritance? (Interfaces + struct embedding for delegation, not subtyping.)
- When does encapsulation break down in Go? (Returning pointers to internal mutable slices/maps without copying, or exporting struct fields used in invariants.)

**Common Pitfall**
- Confusing Go struct embedding with inheritance—an embedded struct's methods are promoted, but the outer struct is not a subtype of the inner struct and cannot be passed where the inner concrete type is expected.

### SOLID principles: SRP, OCP, LSP, ISP, DIP --- Must-Know

**Core Concept**
- **SRP (Single Responsibility Principle) & ISP (Interface Segregation Principle):** A module/struct should have one reason to change (one actor/domain), and callers should depend only on small, focused interfaces (e.g., `io.Reader` rather than a 15-method `Repository` interface).
- **OCP (Open/Closed Principle) & DIP (Dependency Inversion Principle):** Extend behavior by adding new implementations of an abstraction (e.g., a new `Notifier` or `DiscountRule`) rather than editing `switch` statements across core business logic; high-level domain services should define and depend on interfaces, not concrete database or HTTP clients.
- **LSP (Liskov Substitution Principle):** Any implementation of an interface must honor its behavioral contract (error semantics, nil-return guarantees, thread-safety, idempotency), not just its method signatures.

**Example**
```go
// ISP + DIP: Consumer defines only the narrow interface it needs.
type UserStore interface {
	GetByID(ctx context.Context, id string) (User, error)
}

type OrderService struct {
	users UserStore // depends on abstraction, not *sql.DB or *PostgresRepo
}
```

**Interview Angle**
- Give an example of violating LSP even when code compiles. (e.g., a `ReadOnlyStore` implementing a `Store` interface that panics or returns `ErrUnsupported` on `Save`, breaking callers expecting persistence.)
- Why does Go favor defining interfaces in the *consumer* package rather than the *provider* package? (Enforces ISP and DIP naturally and avoids circular dependencies.)

**Common Pitfall**
- Treating SRP as "one function per file" or creating premature single-implementation interfaces everywhere, which bloats navigation and hurts readability.

### Composition vs. inheritance, especially Go's composition and interfaces --- Must-Know

**Core Concept**
- **Fragile Base Class Problem:** Inheritance tightly couples subclasses to parent internals and execution order; changing a parent method can silently break subclasses.
- **Go Composition (Embedding + Interfaces):** Struct embedding provides *delegation* (method promotion) without subtyping, while interfaces provide *polymorphism*. You can swap or wrap behavior (decorator pattern) at runtime without altering the underlying type.
- **Explicit vs. Implicit:** Embedding promotes methods automatically, but if the outer struct needs to intercept calls (e.g., logging or validation), you override the method and explicitly call the embedded field.

**Example**
```go
type BaseLogger struct{}
func (BaseLogger) Log(msg string) { fmt.Println(msg) }

type AuditService struct {
	BaseLogger // promoted method, but AuditService is NOT a BaseLogger
}

func (a AuditService) Process() {
	a.Log("audit event")
}
```

**Interview Angle**
- What happens if two embedded structs in Go define a method with the same name? (Compile-time ambiguity error if called directly on the outer struct; must disambiguate via `outer.InnerA.Method()`.)
- Why is composition preferred for middleware, retry wrappers, and metrics decorators in backend services? (Each wrapper adds one orthogonal concern around a shared interface.)

**Common Pitfall**
- Embedding a `sync.Mutex` directly in an exported struct—this promotes `Lock()` and `Unlock()` to the public API, allowing external callers to corrupt locking invariants.

### Clean code: naming, small functions, separation of concerns, readable error handling --- Must-Know

**Core Concept**
- **Early Returns & Shallow Nesting:** Handle error and edge cases first and return early (happy path stays unindented on the left), keeping functions scannable in one screen.
- **Separation of Concerns:** Keep HTTP transport decoding/validation, domain/business logic, and SQL/external I/O in distinct layers so business rules can be unit-tested without spinning up HTTP servers or databases.
- **Intent-Revealing Naming:** Name functions by domain action (`ReserveInventory`, `ValidateWebhookSignature`) and avoid stuttering (`partner.PartnerService` -> `partner.Service`).

**Example**
```go
func (s *Service) CapturePayment(ctx context.Context, id string) error {
	if id == "" {
		return ErrInvalidPaymentID
	}
	p, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return fmt.Errorf("find payment %s: %w", id, err)
	}
	if p.Status != StatusAuthorized {
		return ErrInvalidStateTransition
	}
	return s.gateway.Capture(ctx, p)
}
```

**Interview Angle**
- How do you decide when a function is too long or doing too much? (Multiple levels of abstraction in one function, deep nesting, or needing mocks for unrelated subsystems to unit-test one branch.)
- Why do Japanese engineering teams place strong emphasis on naming and small, predictable PRs? (Reduces cognitive load during asynchronous code reviews and makes on-call incident debugging faster for any team member.)

**Common Pitfall**
- Over-splitting trivial 3-line helpers into dozens of tiny functions scattered across files, forcing reviewers to jump constantly to understand a linear flow.

### Design patterns: Factory, Strategy, Adapter, Observer, Repository, Dependency Injection --- Must-Know

**Core Concept**
- **Strategy & Factory:** Strategy swaps algorithms behind an interface at runtime (e.g., different commission calculators or retry backoff policies); Factory centralizes complex object/client construction based on config.
- **Adapter & Repository:** Adapter translates an external SDK/API into your domain interface (isolating vendor changes like Salesforce -> SuperLeap); Repository abstracts persistence behind domain-oriented methods (`FindPendingOutbox`) rather than leaking SQL details.
- **Observer & Dependency Injection (DI):** Observer decouples event producers from multiple subscribers (in-process hooks or message brokers); DI passes dependencies explicitly via constructors (`NewService(repo, producer)`) rather than global singletons, making dependencies visible and testable.

**Example**
```go
// Strategy + DI: FeeCalculator is injected into PaymentService.
type FeeCalculator interface {
	Calculate(amount int64) int64
}

type PaymentService struct {
	repo Repository
	fee  FeeCalculator
}

func NewPaymentService(repo Repository, fee FeeCalculator) *PaymentService {
	return &PaymentService{repo: repo, fee: fee}
}
```

**Interview Angle**
- When does the Repository pattern become an anti-pattern? (When it becomes a leaky pass-through for arbitrary SQL/ORM queries or prevents using necessary DB features like bulk upserts or explicit transaction boundaries.)
- Manual constructor DI vs. DI frameworks (like `wire` or `fx`) in Go: what are the trade-offs? (Manual DI in `main.go` is explicit, debuggable, and has zero magic; DI frameworks help only when wiring graphs grow very large, at the cost of indirection.)

**Common Pitfall**
- Using global package-level variables (`var db *sql.DB`) instead of constructor injection, which hides dependencies and makes parallel unit tests race or interfere with each other.

### Error handling: error wrapping, propagation, sentinel errors, custom errors in Go --- Must-Know

**Core Concept**
- **Errors as Values:** Go treats errors as explicit return values rather than exceptions; every boundary should add context (`fmt.Errorf("sync partner %s: %w", id, err)`) without losing the underlying cause.
- **Sentinel Errors vs. Custom Error Types:** Use sentinel errors (`var ErrNotFound = errors.New(...)`) for simple, fixed conditions checked via `errors.Is`; use custom error structs implementing `Error() string` (and optionally `Unwrap() error`) when callers need structured metadata (HTTP status, retryability, field name) checked via `errors.As`.
- **Log Once at the Boundary:** Do not log an error and also return it at every layer (creates noisy duplicate logs); wrap and return it up to the handler/worker boundary where it is logged with request/trace context.

**Example**
```go
var ErrDuplicateKey = errors.New("duplicate idempotency key")

type DownstreamError struct {
	StatusCode int
	Err        error
}

func (e *DownstreamError) Error() string { return fmt.Sprintf("status %d: %v", e.StatusCode, e.Err) }
func (e *DownstreamError) Unwrap() error { return e.Err }

// Caller inspection:
// errors.Is(err, ErrDuplicateKey)
// var dsErr *DownstreamError; errors.As(err, &dsErr)
```

**Interview Angle**
- What is the difference between `%v` and `%w` in `fmt.Errorf`? (`%w` preserves the error chain for `errors.Is`/`errors.As`; `%v` formats it as a string and breaks the chain—useful only if you intentionally want to hide internal error types at a public API boundary.)
- Why should you avoid string-matching `err.Error()` in production logic? (Error messages are for humans and can change; `errors.Is` and `errors.As` are refactor-safe.)

**Common Pitfall**
- Using `==` to compare errors (`err == ErrNotFound`) instead of `errors.Is(err, ErrNotFound)`, which silently fails as soon as any layer wraps the error with `%w`.

### Testing fundamentals: unit, integration, end-to-end, mocking, table-driven tests, coverage --- Must-Know

**Core Concept**
- **Test Pyramid & Trade-offs:** Unit tests verify pure business logic quickly with in-memory fakes/mocks; integration tests verify real SQL queries, migrations, Kafka serialization, and HTTP wiring against real dependencies (Docker/Testcontainers); end-to-end (E2E) tests verify critical user flows across services but are slower and flakier.
- **Mocks vs. Fakes:** Mocks assert specific method call expectations (can couple tests to implementation); fakes (e.g., an in-memory map implementing `Repository`) test observable behavior and survive refactoring better.
- **Coverage as a Signal, Not a Goal:** High line coverage does not guarantee correctness if assertions are weak or edge cases (timeouts, nil inputs, concurrency, transaction rollbacks) are untested.

**Example**
```go
func TestCalculateFee(t *testing.T) {
	tests := []struct {
		name   string
		amount int64
		want   int64
	}{
		{name: "zero amount", amount: 0, want: 0},
		{name: "standard fee", amount: 1000, want: 20},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := CalculateFee(tc.amount); got != tc.want {
				t.Fatalf("got %d, want %d", got, tc.want)
			}
		})
	}
}
```

**Interview Angle**
- How do you test database transactions, SQL locks, or Kafka consumer offsets if unit tests mock the DB/broker? (You cannot meaningfully test SQL behavior or isolation with mocks—use integration tests against a real DB/broker instance in CI.)
- What makes a test suite flaky in CI, and how do you fix it? (Shared mutable DB state across parallel tests, reliance on `time.Sleep` instead of polling/channels, and non-deterministic map iteration or timestamps.)

**Common Pitfall**
- Mocking the database driver (`sqlmock`) for complex queries—it tests that you wrote a specific SQL string, not that the SQL actually executes, uses indexes, or handles constraints in MySQL/PostgreSQL.

### Git: branching, rebasing, cherry-picking, conflict resolution, pull-request reviews --- Must-Know

**Core Concept**
- **Merge vs. Rebase:** `git merge` preserves exact branch history and merge commits; `git rebase` replays commits onto a new base for a linear history. Never rebase shared/public branches that others are committing to, because rewriting commit hashes forces history divergence.
- **Cherry-Pick & Bisect:** `git cherry-pick <sha>` copies a specific commit (e.g., a production hotfix) onto a release branch; `git bisect` binary-searches commits to pinpoint when a regression was introduced.
- **PR Reviews & Conflict Resolution:** Keep pull requests small and single-purpose; when resolving merge/rebase conflicts, understand *both* sides' intent and re-run tests after resolution rather than blindly picking "ours" or "theirs".

**Example**
```bash
# Update feature branch cleanly before opening PR (only on unshared branch)
git fetch origin
git rebase origin/main
# If conflict occurs: edit files, stage, then continue
git add internal/partner/service.go
git rebase --continue
```

**Interview Angle**
- When would you choose `git revert` over `git reset --hard`? (On `main` or any shared branch—`revert` creates a new compensating commit without rewriting shared history.)
- How do you handle a production hotfix when `main` already has unreleased features? (Branch from the production tag/release commit, apply and test the fix, deploy, then cherry-pick or merge the fix back into `main`.)

**Common Pitfall**
- Running `git push --force` instead of `git push --force-with-lease` after a rebase, risking silently overwriting a teammate's commits if the remote branch moved.

---

## Good-to-Know

### Code refactoring: improve structure without changing observable behavior --- Good-to-Know

**Core Concept**
- **Behavior-Preserving Changes:** Refactoring restructures internals (extracting interfaces, reducing duplication, simplifying state) while keeping external inputs, outputs, and side effects identical.
- **Safety Net First:** Add characterization/regression tests around existing behavior *before* refactoring legacy code—especially undocumented code—so regressions are caught immediately.
- **Separate Refactor PRs from Feature PRs:** Mixing large structural refactors with behavior changes makes code review hard and incident rollbacks risky.

**Example**
```go
// Step 1: Write characterization test for legacy handler.
// Step 2: Extract pure calculation into a testable function without changing HTTP response.
// Step 3: Open refactor PR; once merged, open feature PR on clean code.
```

**Interview Angle**
- How do you safely refactor a critical payment or reporting path with poor test coverage? (Add black-box integration tests or shadow-traffic response diffing first, refactor in small increments behind feature flags if needed, and verify parity before removing old paths.)

**Common Pitfall**
- Refactoring and changing business logic in the same commit, making it impossible to tell whether a bug came from the new requirement or an accidental behavioral change.

### UML and diagrams: basic class, sequence, and component diagrams --- Good-to-Know

**Core Concept**
- **Sequence Diagrams:** Best for backend interviews and design docs—they show exact request/event ordering, synchronous vs. asynchronous calls, retries, and failure paths across services over time.
- **Component / Architecture Diagrams:** Show service boundaries, data stores, message brokers, and network trust boundaries (VPC, public vs. internal).
- **Class / ER Diagrams:** Useful for modeling domain entities, cardinalities (`1:N`, `M:N`), and database foreign-key relationships; keep them focused on core aggregates rather than every helper struct.

**Example**
```text
Client -> API Gateway -> PartnerService: POST /v1/access
PartnerService -> MySQL: BEGIN; INSERT merchant_access_map + outbox; COMMIT
PartnerService --> Client: 202 Accepted
OutboxRelay -> MySQL: SELECT unpublished outbox rows
OutboxRelay -> SuperLeapAPI: PUT /access (idempotency-key)
```

**Interview Angle**
- Which diagram do you put in an Architecture Decision Record (ADR) or design doc for a distributed flow? (A component diagram for ownership/dependencies plus a sequence diagram highlighting failure modes and timeouts.)

**Common Pitfall**
- Drawing "boxes and arrows" diagrams without labeling protocols, sync vs. async boundaries, or data ownership, which leaves reviewers guessing how failures behave.
