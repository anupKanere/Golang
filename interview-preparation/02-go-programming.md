# B. Go Programming

## Must-Know

### Go fundamentals: slices, arrays, maps, structs, pointers, methods, interfaces, type assertions --- Must-Know

**Core Concept**
- **Slices vs. Arrays:** An array `[3]int` is a fixed-size value type; a slice `[]int` is a 24-byte header `(Data, Len, Cap)` pointing to a backing array. Passing a slice copies the header cheaply, so element mutations affect the caller, but `append` exceeding `Cap` allocates a new backing array that the caller will not see unless returned.
- **Maps:** Hash tables that are reference-like headers; reading a `nil` map returns the zero value safely, but writing to a `nil` map panics. Map iteration order is randomized by the runtime, and concurrent read/write without synchronization causes a fatal runtime error (not a recoverable panic).
- **Pointers & Value/Pointer Receivers:** Use pointer receivers `(s *Service)` when mutating state, avoiding large struct copies, or maintaining consistency across all methods of a type (if one method needs a pointer receiver, all should use pointer receivers so the type implements interfaces predictably).

**Example**
```go
// Slice backing-array pitfall: use full slice expression s[low:high:max] to prevent append overwrite.
base := []int{1, 2, 3, 4}
sub := base[:2:2]       // len=2, cap=2 (forces new allocation on append)
sub = append(sub, 99)   // base[2] remains 3

// Safe type assertion using comma-ok idiom.
if str, ok := val.(string); ok {
	_ = str
}
```

**Interview Angle**
- What happens if you take a pointer to an element inside a slice and then `append` to the slice? (If `append` triggers reallocation, the pointer still points to the old backing array, causing silent divergence.)
- Why can't you call a pointer-receiver method on a non-addressable value (like a map value `m[k].Set(...)`)? (Map elements can move during rehashing, so they are not addressable.)

**Common Pitfall**
- Using `s := base[:2]` without a capacity cap and then `append`ing to `s`, silently mutating `base[2]`.

### Goroutines: lifecycle, scheduling, concurrency, common pitfalls --- Must-Know

**Core Concept**
- **GMP Scheduler:** Go multiplexes lightweight goroutines (**G**, ~2 KB initial stack) onto OS threads (**M**) via logical processors (**P**, count = `GOMAXPROCS`). When a G blocks on a syscall, M detaches from P and P attaches to another M so other Gs keep running; idle Ps steal work from other Ps' local queues.
- **Preemption & Lifecycle:** Since Go 1.14, tight CPU loops are asynchronously preemptible via signals, but goroutines are *not* garbage-collected—a goroutine blocked forever on a channel or mutex leaks memory and resources until process exit.
- **Bounded Concurrency:** Never spawn unbounded goroutines per item in a batch or per incoming request; bound concurrency with a worker pool, semaphore, or `errgroup.Group.SetLimit(n)`.

**Example**
```go
g, ctx := errgroup.WithContext(ctx)
g.SetLimit(10) // max 10 concurrent workers

for _, id := range merchantIDs {
	id := id
	g.Go(func() error {
		return syncMerchant(ctx, id)
	})
}
if err := g.Wait(); err != nil {
	return err
}
```

**Interview Angle**
- How do you prevent goroutine leaks in production services? (Always tie goroutine lifetime to `context.Context` cancellation or a `done` channel, and verify with `goleak` in tests or `pprof` goroutine profiles.)
- What is the difference between concurrency and parallelism in Go's GMP model? (Concurrency is structuring independent Gs; parallelism is executing multiple Gs simultaneously across `GOMAXPROCS` Ps.)

**Common Pitfall**
- Spawning a goroutine inside an HTTP handler without a `context` timeout or wait mechanism, leaking goroutines when downstream calls hang.

### Channels: buffered vs. unbuffered, direction, closing, deadlocks --- Must-Know

**Core Concept**
- **Unbuffered vs. Buffered:** Unbuffered channels (`make(chan T)`) enforce synchronous handoff (sender blocks until receiver is ready); buffered channels (`make(chan T, n)`) decouple sender and receiver up to capacity `n`, useful for bounded queues or preventing a single-sender goroutine from leaking when a receiver times out.
- **Channel Direction & Ownership:** Restrict channel direction in function signatures (`chan<- T` send-only, `<-chan T` receive-only) to enforce at compile time that only the **sender** closes the channel.
- **Axioms:** Sending to a closed channel panics; receiving from a closed channel returns the zero value immediately with `ok == false`; sending/receiving on a `nil` channel blocks forever.

**Example**
```go
func fetchWithTimeout(ctx context.Context) (Result, error) {
	// Buffer size 1 prevents goroutine leak if ctx times out before send.
	ch := make(chan Result, 1)
	go func() {
		ch <- slowRPC()
	}()
	select {
	case res := <-ch:
		return res, nil
	case <-ctx.Done():
		return Result{}, ctx.Err()
	}
}
```

**Interview Angle**
- Why does `fetchWithTimeout` above use `make(chan Result, 1)` instead of an unbuffered channel? (If `ctx.Done()` fires first, an unbuffered `ch <- slowRPC()` would block forever and leak the goroutine.)
- How do you safely close a channel when multiple producers write to it? (Don't let producers close it; use a `sync.WaitGroup` in a coordinator goroutine that waits for all producers to finish, then closes the channel.)

**Common Pitfall**
- Calling `close(ch)` from the receiver side or closing a channel twice, causing a runtime panic when a sender writes to it.

### `select`: multiple channel operations, timeouts, cancellation --- Must-Know

**Core Concept**
- **Multiplexing & Fairness:** `select` blocks until one of its `case` channel operations is ready; if multiple cases are ready simultaneously, Go chooses one pseudo-randomly to prevent starvation.
- **Non-Blocking & Timeouts:** Adding `default` makes `select` non-blocking (useful for try-send/try-receive); pairing `select` with `ctx.Done()` or `time.NewTimer` bounds waiting time.
- **Disabling Cases Dynamically:** Setting a channel variable to `nil` inside a `select` loop disables that `case` without breaking out of the loop (e.g., waiting for two input channels to close).

**Example**
```go
timer := time.NewTimer(2 * time.Second)
defer timer.Stop()

select {
case msg := <-inCh:
	process(msg)
case <-ctx.Done():
	return ctx.Err()
case <-timer.C:
	return ErrTimedOut
}
```

**Interview Angle**
- Why prefer `time.NewTimer` + `defer timer.Stop()` over `time.After` inside a `for { select { ... } }` loop? (Prior to Go 1.23, `time.After` inside a loop leaked unreferenced timers until they fired; explicit `Timer.Reset`/`Stop` is clean and version-safe.)
- How do you prioritize one channel over another in `select` since Go picks ready cases randomly? (Nested `select` with a `default` branch checking the high-priority channel first.)

**Common Pitfall**
- Forgetting that `select` without `default` blocks forever if all channel cases are `nil` or never become ready, causing a goroutine deadlock.

### `sync.Mutex` vs. `sync.RWMutex`: shared-state protection and race conditions --- Must-Know

**Core Concept**
- **`sync.Mutex` vs. `sync.RWMutex`:** `Mutex` grants exclusive access for all operations; `RWMutex` allows multiple concurrent readers (`RLock`) while writers (`Lock`) are exclusive. Use `RWMutex` only when reads vastly outnumber writes and critical sections are non-trivial—otherwise `RWMutex` atomic-counter overhead can be slower than `Mutex`.
- **Channels vs. Mutexes:** Use channels for transferring ownership of data or coordinating pipelines; use mutexes for protecting in-memory state (caches, counters, registries).
- **Non-Reentrant & Copy Safety:** Go mutexes are **not** reentrant (calling `Lock()` twice in the same goroutine deadlocks), and a struct containing a `Mutex` must never be copied after first use (`go vet` flags this).

**Example**
```go
type SafeCache struct {
	mu    sync.RWMutex
	items map[string]string
}

func (c *SafeCache) Get(k string) (string, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	v, ok := c.items[k]
	return v, ok
}
```

**Interview Angle**
- How does `sync.RWMutex` prevent writer starvation? (When a writer calls `Lock()`, new `RLock()` calls block until existing readers drain and the writer completes.)
- When is `sync/atomic` better than `sync.Mutex`? (Simple counters, boolean flags, or lock-free pointer swaps via `atomic.Pointer[T]`.)

**Common Pitfall**
- Calling a helper method that acquires `mu.Lock()` while already holding `mu.Lock()`, causing an immediate self-deadlock.

### `sync.WaitGroup`: coordinating goroutines and synchronization --- Must-Know

**Core Concept**
- **Barrier Synchronization:** `WaitGroup` tracks a counter of active tasks: `Add(n)` increments, `Done()` decrements, and `Wait()` blocks until the counter reaches zero.
- **Happens-Before Guarantee:** Calling `wg.Add(1)` *before* launching the `go func()` guarantees `Add` happens before `Wait()` is reached; calling `Add` inside the goroutine races with `Wait()`.
- **Passing by Pointer:** Always pass `*sync.WaitGroup` (never by value) so all goroutines mutate the same counter.

**Example**
```go
var wg sync.WaitGroup
for _, job := range jobs {
	wg.Add(1)
	go func(j Job) {
		defer wg.Done()
		run(j)
	}(job)
}
wg.Wait()
```

**Interview Angle**
- When would you choose `errgroup.Group` over `sync.WaitGroup`? (Whenever worker goroutines can return errors or share a `context` that should cancel remaining workers on first failure—`WaitGroup` has no built-in error propagation.)
- Can a `WaitGroup` be reused after `Wait()` returns? (Only if no concurrent `Add` calls happen while `Wait` is returning; safer to create a new `WaitGroup` per batch.)

**Common Pitfall**
- Calling `wg.Add(1)` inside the spawned goroutine instead of before `go func()`, allowing `wg.Wait()` to return prematurely before the goroutine even starts.

### `context` package: cancellation, deadlines, timeouts, request-scoped values --- Must-Know

**Core Concept**
- **Cancellation Propagation:** `context.Context` forms a tree; canceling a parent context (`WithCancel`, `WithTimeout`, `WithDeadline`) immediately closes `ctx.Done()` for all derived children, allowing DB queries, HTTP calls, and worker goroutines to abort cleanly.
- **Always `defer cancel()`:** `WithTimeout` and `WithCancel` allocate timer/goroutine resources in the parent context; always call `defer cancel()` to release them even if the operation finishes early.
- **Request-Scoped Values:** `context.WithValue` should only carry cross-cutting request metadata (trace/request ID, auth principal) using unexported key types to prevent collisions—never pass required function parameters or optional config via `context`.

**Example**
```go
type ctxKey string
const requestIDKey ctxKey = "request_id"

func fetchPartner(ctx context.Context, db *sql.DB, id string) error {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	_, err := db.ExecContext(ctx, "SELECT 1 FROM partners WHERE id = ?", id)
	return err
}
```

**Interview Angle**
- What happens in an HTTP handler when the client disconnects mid-request? (`r.Context()` is canceled by `net/http`, which aborts downstream `QueryContext`/HTTP calls—unless you intentionally detach with `context.WithoutCancel(ctx)` for fire-and-forget audit writes.)
- Why should `context.Context` always be the first parameter of a function and never stored inside a struct? (Contexts are per-request/per-operation lifetimes, not object state.)

**Common Pitfall**
- Using `context.Background()` inside a service/repository method instead of propagating the caller's `ctx`, which ignores client disconnects and request timeouts.

### Memory management: stack vs. heap, escape analysis, garbage collection, memory leaks --- Must-Know

**Core Concept**
- **Stack vs. Heap & Escape Analysis:** The Go compiler uses escape analysis (`go build -gcflags="-m"`) at compile time to decide whether a variable lives on the goroutine stack (cheap, freed on return) or escapes to the heap (managed by GC). Common escape triggers: returning a pointer to a local variable, storing values in `interface{}`/`any`, or slices with unknown/large runtime size.
- **Garbage Collection (GC):** Go uses a concurrent, tri-color mark-and-sweep collector with write barriers and very short stop-the-world (STW) pauses. GC CPU cost scales with allocation rate and live heap size (tuned via `GOGC` and `GOMEMLIMIT`).
- **Memory Leaks in a GC Language:** Go can still leak memory via unclosed goroutines holding references, global caches/maps that never evict keys, unstopped `time.Ticker`s, and sub-slicing a tiny slice from a huge backing array (`huge[:10]` pins the entire `huge` array in memory).

**Example**
```go
// Sub-slicing leak fix: copy small portion so large backing array can be GC'd.
func extractHeader(payload []byte) []byte {
	hdr := make([]byte, 16)
	copy(hdr, payload[:16])
	return hdr
}
```

**Interview Angle**
- How does `GOMEMLIMIT` (introduced in Go 1.19) help containerized services in Kubernetes/ECS? (Sets a soft memory ceiling so the GC runs more aggressively as heap approaches the container limit, preventing OOM kills without sacrificing throughput at low memory.)
- How do you reduce GC pressure on a hot API path? (Pre-allocate slices with `make([]T, 0, n)`, avoid unnecessary `fmt.Sprintf`/`any` boxing, and reuse scratch buffers with `sync.Pool`.)

**Common Pitfall**
- Assuming Go cannot leak memory because it has a garbage collector, while keeping references alive in blocked goroutines or unbounded in-memory maps.

### Interfaces: implicit implementation, interface composition, nil-interface pitfalls --- Must-Know

**Core Concept**
- **Implicit Satisfaction & Composition:** Types implement interfaces automatically by defining matching methods; small interfaces (`io.Reader`, `io.Closer`) compose cleanly (`io.ReadCloser`), keeping dependencies decoupled.
- **Internal Representation:** An interface value is a two-word pair `(concreteType, concreteValue)`. It equals `nil` **only** when both `concreteType` and `concreteValue` are `nil`.
- **Typed-Nil Pitfall:** Returning a typed `nil` pointer (`var err *MyError = nil; return err`) as an `error` interface produces `( *MyError, nil )`, which evaluates `err != nil` as `true`!

**Example**
```go
type ValidationError struct{ Msg string }
func (e *ValidationError) Error() string { return e.Msg }

func validate(ok bool) error {
	var err *ValidationError // nil pointer
	if !ok {
		err = &ValidationError{Msg: "invalid"}
		return err
	}
	return nil // GOOD: return untyped nil, NOT `return err`
}
```

**Interview Angle**
- How can you verify at compile time that a struct implements an interface? (`var _ MyInterface = (*MyStruct)(nil)`.)
- Why is `func Process(v []any)` not callable with `[]string`? (Memory layouts differ: `[]any` is a slice of 16-byte interface headers, `[]string` is a slice of 16-byte string headers; Go does not do implicit slice covariance—use generics `[]T` if needed.)

**Common Pitfall**
- Returning a typed `nil` pointer from a helper function whose return type is `error`, causing `if err != nil` checks in callers to trigger on success.

### `defer`, `panic`, and `recover`: execution order, cleanup, panic recovery --- Must-Know

**Core Concept**
- **`defer` Semantics:** Deferred calls execute in LIFO (Last-In, First-Out) order when the surrounding function returns or panics. Arguments to a `defer`red function are evaluated **immediately** when the `defer` statement runs, not when it executes.
- **`panic` and `recover`:** `panic` unwinds the stack running deferred functions; `recover()` only catches a panic when called **directly** inside a deferred function in the *same* goroutine.
- **When to Use:** Use `error` values for all expected failures; reserve `panic` for truly unrecoverable programmer bugs/startup invariants, and use `recover()` in HTTP/worker middleware to prevent one bad request from crashing the entire process.

**Example**
```go
func recoveryMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("panic recovered: %v\n%s", rec, debug.Stack())
				http.Error(w, "internal error", http.StatusInternalServerError)
			}
		}()
		next.ServeHTTP(w, r)
	})
}
```

**Interview Angle**
- What happens if a `defer`red `file.Close()` returns an error on a write? (`defer f.Close()` discards the error; for write paths, explicitly call `f.Close()` and check its error before returning, because buffered writes may flush on close.)
- Why doesn't a `recover()` in the parent goroutine catch a `panic` in a child goroutine? (Each goroutine has its own call stack; an unrecovered panic in any goroutine crashes the whole Go process.)

**Common Pitfall**
- Using `defer rows.Close()` inside a `for` loop—deferred calls don't run until the *function* returns, exhausting DB connections or file descriptors across iterations.

### Go testing: table-driven tests, `httptest`, benchmarks, race detector --- Must-Know

**Core Concept**
- **Table-Driven Subtests (`t.Run`):** Idiomatic Go pattern for testing multiple cases cleanly, allowing targeted execution (`go test -run TestFoo/case_name`) and parallel subtests (`t.Parallel()`).
- **`httptest` & Benchmarks:** `httptest.NewRecorder()` tests `http.Handler`s in-process without opening sockets; `httptest.NewServer()` spins up a real local HTTP server to test client timeouts, retries, and status handling. Benchmarks (`func BenchmarkX(b *testing.B)`) measure ns/op and allocations (`-benchmem`).
- **Race Detector (`go test -race`):** Instruments memory accesses at runtime to detect unsynchronized concurrent reads/writes; essential in CI for any concurrent Go code.

**Example**
```go
func TestWebhookClientTimeout(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(100 * time.Millisecond)
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	client := NewClient(srv.URL, 20*time.Millisecond)
	if err := client.Send(context.Background()); err == nil {
		t.Fatal("expected timeout error, got nil")
	}
}
```

**Interview Angle**
- Why does `go test -race` sometimes miss a race condition? (The race detector is dynamic—it only detects races on code paths that actually execute concurrently during the test run.)
- How do you avoid compiler dead-code elimination skewing `Benchmark` results? (Assign the result to a package-level sink variable or `b.ReportAllocs()`, and call `b.ResetTimer()` after setup.)

**Common Pitfall**
- Running `t.Parallel()` inside a table-driven loop without capturing loop variables in older Go versions (<1.22) or sharing a single mutable mock/DB row across parallel subtests.

### Go project structure: package design, `internal` packages, dependency injection, modularity --- Must-Know

**Core Concept**
- **Domain-Oriented Packages & `internal/`:** Organize by domain (`internal/partner`, `internal/outbox`) rather than technical layer (`models/`, `controllers/`) to avoid circular imports and keep cohesive code together. Code under `internal/` is enforced by the Go compiler to be unimportable outside the module.
- **Explicit Wiring in `cmd/`:** Keep `cmd/api/main.go` thin—load config, initialize DB/Kafka/clients, wire dependencies via constructors, and start/gracefully shut down the server.
- **Avoid `util` / `common` Dumping Grounds:** Name packages after what they provide (`idempotency`, `retry`, `clock`) rather than generic `utils`.

**Example**
```text
service/
├── cmd/api/main.go          # entrypoint & dependency wiring
├── internal/
│   ├── partner/             # domain types, service, HTTP handler, repo
│   ├── outbox/              # outbox relay & store
│   └── platform/postgres/   # shared DB pool & migration helpers
└── go.mod
```

**Interview Angle**
- How do you break a circular dependency between two packages in Go? (Extract the shared interface/types into the consumer package or a small third package, or invert the dependency via interfaces.)
- Why is `internal/` preferred over `pkg/` for microservice codebases? (`internal/` prevents external modules from coupling to your service's internal types, allowing safe refactoring.)

**Common Pitfall**
- Creating `init()` functions that open DB connections or read environment variables at import time, making tests impossible to configure cleanly.

### HTTP server development: middleware, handlers, routing, request validation, graceful shutdown --- Must-Know

**Core Concept**
- **Explicit Timeouts:** Never use `http.ListenAndServe` with default zero timeouts in production—set `ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, and `IdleTimeout` on `http.Server` to prevent Slowloris and hung-connection resource exhaustion.
- **Middleware Chain:** Compose cross-cutting concerns (`RequestID` -> `Recovery` -> `StructuredLogging` -> `Auth` -> `RateLimit`) as `func(http.Handler) http.Handler`.
- **Graceful Shutdown:** Listen for `SIGINT`/`SIGTERM`, call `srv.Shutdown(shutdownCtx)` with a deadline (e.g., 15s) to stop accepting new connections and let in-flight requests finish before closing DB/Kafka pools.

**Example**
```go
srv := &http.Server{
	Addr:              ":8080",
	Handler:           mux,
	ReadHeaderTimeout: 5 * time.Second,
	WriteTimeout:      15 * time.Second,
}

ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
defer stop()
go func() { _ = srv.ListenAndServe() }()
<-ctx.Done()

shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()
_ = srv.Shutdown(shutdownCtx)
```

**Interview Angle**
- What happens to in-flight requests and background goroutines during `srv.Shutdown(ctx)`? (`Shutdown` waits for active HTTP handlers to return, but does *not* wait for detached background goroutines or WebSocket connections—track those separately with a `WaitGroup` or `RegisterOnShutdown`.)
- Why limit request body size with `http.MaxBytesReader` before `json.NewDecoder(r.Body).Decode(...)`? (Prevents a single malicious or buggy large payload from exhausting server memory.)

**Common Pitfall**
- Using `http.DefaultClient` (which has no timeout) or `http.ListenAndServe` (which has no timeouts and no graceful shutdown) in production services.

---

## Good-to-Know

### Reflection: practical uses and trade-offs of `reflect` --- Good-to-Know

**Core Concept**
- **When It's Justified:** Reflection (`reflect.TypeOf`, `reflect.ValueOf`) is essential for generic serialization (`encoding/json`), struct-tag validation, and SQL row-scanning libraries where types are unknown at compile time.
- **Trade-offs:** Sacrifices compile-time type safety (wrong kinds panic at runtime), adds heap allocations and CPU overhead, and makes code harder to read and refactor.
- **Modern Alternative:** For type-safe reusable containers or helpers, prefer Go generics (1.18+) over `reflect`.

**Example**
```go
// Typical legitimate use: reading struct validation tags via reflect.StructField.
t := reflect.TypeOf(req)
for i := 0; i < t.NumField(); i++ {
	if tag := t.Field(i).Tag.Get("validate"); tag != "" {
		// apply validation rule
	}
}
```

**Interview Angle**
- Why did `encoding/json` historically use reflection, and how do teams avoid its cost on hot paths? (Reflection inspects struct fields at runtime; for extreme throughput, teams use code generation like `easyjson` or `protobuf`.)

**Common Pitfall**
- Calling `v.Interface()` or `v.Field(i)` without checking `v.Kind()` or `CanInterface()`, causing runtime panics on pointers or unexported fields.

### Generics: type parameters, constraints, practical use cases --- Good-to-Know

**Core Concept**
- **Where Generics Shine:** Type-safe data structures, slice/map utilities (`slices`, `maps` standard packages), pagination wrappers (`Page[T]`), and retry/circuit-breaker helpers (`Retry[T](ctx, fn)`).
- **Constraints:** Type parameters use interface constraints (`comparable`, `cmp.Ordered`, or custom union constraints like `~int64 | ~float64`).
- **Interfaces vs. Generics:** Use **interfaces** when behavior varies across types; use **generics** when the *exact same* algorithm/container operates across multiple concrete types without boxing into `any`.

**Example**
```go
type Page[T any] struct {
	Items      []T    `json:"items"`
	NextCursor string `json:"next_cursor,omitempty"`
}

func Ptr[T any](v T) *T { return &v }
```

**Interview Angle**
- What does the tilde `~` mean in a type constraint like `~string`? (Matches `string` and any defined type whose *underlying* type is `string`, e.g., `type PartnerID string`.)

**Common Pitfall**
- Overusing generics where a simple concrete type or small interface would be clearer and faster to compile.

### Profiling: `pprof`, CPU profiling, heap profiling, benchmarking --- Good-to-Know

**Core Concept**
- **`net/http/pprof` & Profiles:** Exposing `pprof` (only on an internal/localhost admin port, never public) lets you capture live CPU (`profile`), heap (`heap`/`allocs`), goroutine (`goroutine`), and mutex/block contention profiles.
- **`inuse_space` vs. `alloc_space`:** `inuse_space` shows what is currently retained on the heap (useful for memory leaks); `alloc_space` shows cumulative allocations (useful for finding GC pressure/churn on hot paths).
- **Workflow:** Reproduce or capture under realistic load -> inspect flamegraph (`go tool pprof -http=:6060`) -> benchmark before/after (`benchstat`) to verify improvement.

**Example**
```bash
# Capture 30s CPU profile from internal admin endpoint and view flamegraph
go tool pprof -http=:6060 http://localhost:6061/debug/pprof/profile?seconds=30
# Inspect cumulative allocations
go tool pprof -alloc_space http://localhost:6061/debug/pprof/heap
```

**Interview Angle**
- How do you distinguish a memory leak from normal high GC churn in `pprof`? (In a leak, `inuse_space` grows monotonically over time; in GC churn, `inuse_space` stays flat after GC while `alloc_space` and `alloc_objects` skyrocket.)

**Common Pitfall**
- Exposing `/debug/pprof` on the public internet port, leaking internal memory/goroutine data and allowing attackers to trigger expensive CPU profiles.
