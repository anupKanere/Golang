# G. Coding & Problem-Solving

## Must-Know

### Arrays and slices: traversal, insertion, removal, in-place modification --- Must-Know

**Core Concept**
- **In-Place Compaction ($O(N)$ time, $O(1)$ space):** Instead of allocating a new slice or shifting elements on every removal ($O(N^2)$), maintain a slow `write` pointer and fast `read` pointer to filter or deduplicate in one pass.
- **Prefix Sums:** Precompute `prefix[i]` so any subarray sum `[l..r]` is answered in $O(1)$ via `prefix[r+1] - prefix[l]`.
- **Go Slice Edge Cases:** Handle `len(s) == 0` / `nil` slices cleanly, and beware of `append` mutating shared backing arrays when returning sub-slices.

**Example**
```go
// In-place removal of target value in O(N) time, O(1) extra space
func removeElement(nums []int, val int) int {
	w := 0
	for _, x := range nums {
		if x != val {
			nums[w] = x
			w++
		}
	}
	return w
}
```

**Interview Angle**
- How do you merge overlapping intervals (e.g., rate-limit windows or booking slots)? (Sort by start time $O(N \log N)$, then iterate once merging when `curr.Start <= prev.End`.)

**Common Pitfall**
- Deleting elements from a slice while ranging over it with `append(s[:i], s[i+1:]...)`, which skips the next element and turns an $O(N)$ pass into $O(N^2)$.

### Hash maps: frequency counting, lookup, duplicate detection --- Must-Know

**Core Concept**
- **Time-Space Trade-off:** Hash maps trade $O(N)$ memory to turn $O(N^2)$ nested-loop lookups into $O(1)$ average-case lookups (Two Sum, duplicate detection, frequency counting, grouping anagrams).
- **Prefix Sum + Map:** Combining running prefix sums with a `map[int]int` (count or earliest index) solves "subarray sum equals $K$" in $O(N)$ even with negative numbers (where sliding window fails).
- **Go Map Practicalities:** Pre-size large maps (`make(map[K]V, n)`) to reduce rehashing; use `struct{}{}` as the value type for sets (`map[string]struct{}`) so values occupy zero bytes.

**Example**
```go
// Subarray sum equals k in O(N) time, O(N) space
func subarraySum(nums []int, k int) int {
	count, prefix := 0, 0
	seen := map[int]int{0: 1}
	for _, x := range nums {
		prefix += x
		count += seen[prefix-k]
		seen[prefix]++
	}
	return count
}
```

**Interview Angle**
- Why can't you use a Go slice or a struct containing a slice as a map key? (Map keys in Go must be `comparable`; slices, maps, and funcs are not comparable—use a fixed-size array `[26]int` or serialized string key instead.)

**Common Pitfall**
- Forgetting to seed `seen[0] = 1` in prefix-sum-equals-$K$ problems, missing subarrays that start at index `0`.

### Strings: palindrome, anagram, substring, character-frequency problems --- Must-Know

**Core Concept**
- **Bytes vs. Runes in Go:** Indexing `s[i]` accesses a `byte` (UTF-8 code unit), whereas `for _, r := range s` decodes `rune`s (Unicode code points). Clarify with the interviewer whether input is ASCII or full Unicode (e.g., Japanese/emoji) before choosing `[26]int` vs. `map[rune]int`.
- **Immutability & Building Strings:** Go `string`s are immutable—concatenating in a loop (`s += x`) is $O(N^2)$ allocations. Use `strings.Builder` (with `Grow` if size is known) for $O(N)$ construction.
- **Anagram Canonicalization:** Compare character frequency arrays (`[26]int` for lowercase ASCII, which is directly comparable as a map key in Go!) instead of sorting each string ($O(N)$ vs. $O(N \log N)$).

**Example**
```go
// Group anagrams in O(N * K) using [26]int as a comparable map key
func groupAnagrams(strs []string) [][]string {
	groups := make(map[[26]int][]string)
	for _, s := range strs {
		var freq [26]int
		for i := 0; i < len(s); i++ {
			freq[s[i]-'a']++
		}
		groups[freq] = append(groups[freq], s)
	}
	res := make([][]string, 0, len(groups))
	for _, g := range groups {
		res = append(res, g)
	}
	return res
}
```

**Interview Angle**
- What is the difference between `len(s)` and `utf8.RuneCountInString(s)` for `"東京"`? (`len("東京")` is `6` bytes; `utf8.RuneCountInString("東京")` is `2` runes.)

**Common Pitfall**
- Reversing a UTF-8 string by swapping `[]byte` indices, which corrupts multi-byte Unicode characters—convert to `[]rune` first if Unicode is possible.

### Two pointers: sorted arrays, pair-sum, palindrome problems --- Must-Know

**Core Concept**
- **Converging Pointers (`left = 0`, `right = n-1`):** Works on sorted arrays (Two Sum II, 3Sum, container with most water) or symmetry checks (valid palindrome) in $O(N)$ time and $O(1)$ space.
- **Same-Direction Fast/Slow Pointers:** Detects cycles, finds midpoints, or partitions arrays in-place without extra memory.
- **Invariant Discipline:** State clearly *why* moving `left++` or `right--` never skips a valid solution (monotonicity in sorted data).

**Example**
```go
func twoSumSorted(nums []int, target int) (int, int, bool) {
	l, r := 0, len(nums)-1
	for l < r {
		sum := nums[l] + nums[r]
		if sum == target {
			return l, r, true
		}
		if sum < target {
			l++
		} else {
			r--
		}
	}
	return 0, 0, false
}
```

**Interview Angle**
- How do you handle duplicates in 3Sum without using a hash set for deduplication? (Sort first, then skip consecutive equal values for `i`, `left`, and `right` after finding a triplet.)

**Common Pitfall**
- Using `l <= r` when two distinct indices are required, allowing the same element to be paired with itself.

### Sliding window: longest substring and fixed/variable window problems --- Must-Know

**Core Concept**
- **Monotonic Window (`[left..right]`):** Expand `right` to include new elements; shrink `left` while the window constraint is violated (variable window) or when `right - left + 1 > k` (fixed window). Each element enters and leaves the window at most once -> $O(N)$ total time.
- **When It Applies:** Contiguous subarray/substring problems where adding elements monotonically increases or preserves a property (e.g., non-negative numbers, distinct character counts).
- **State Tracking:** Track window validity with a frequency map (`lastSeen` index or `count` map) and an `invalidCount`/`have == need` counter for $O(1)$ per-step checks.

**Example**
```go
// Longest substring without repeating characters (ASCII/byte version)
func lengthOfLongestSubstring(s string) int {
	last := make(map[rune]int)
	left, best := 0, 0
	runes := []rune(s)
	for right, ch := range runes {
		if prev, ok := last[ch]; ok && prev >= left {
			left = prev + 1
		}
		last[ch] = right
		if cur := right - left + 1; cur > best {
			best = cur
		}
	}
	return best
}
```

**Interview Angle**
- Why does sliding window fail for "longest subarray with sum $\le K$" if the array contains negative numbers? (Shrinking `left` might *increase* the sum instead of decreasing it, breaking monotonicity.)

**Common Pitfall**
- Forgetting `prev >= left` when jumping `left` to `last[ch] + 1`, which can move `left` backward to a stale character outside the current window.

### Stack and queue: parentheses validation, basic monotonic stack, breadth-first search (BFS) queue use --- Must-Know

**Core Concept**
- **Stack (LIFO):** Implemented cleanly with a Go slice (`append` to push, `s[len(s)-1]` to peek, `s[:len(s)-1]` to pop). Used for bracket matching, expression evaluation, and **monotonic stacks** (next greater element, daily temperatures in $O(N)$).
- **Queue (FIFO):** Used for level-order tree traversal and shortest-path BFS in unweighted graphs. In Go, avoid `q = q[1:]` on huge long-lived queues if it leaks backing-array prefixes—use a ring buffer or reset when empty (`q = q[:0]`).
- **Monotonic Stack Insight:** Pop elements that violate the monotonic order (each element is pushed and popped at most once -> $O(N)$).

**Example**
```go
func isValidParens(s string) bool {
	match := map[rune]rune{')': '(', ']': '[', '}': '{'}
	var stack []rune
	for _, ch := range s {
		if open, isClose := match[ch]; isClose {
			if len(stack) == 0 || stack[len(stack)-1] != open {
				return false
			}
			stack = stack[:len(stack)-1]
		} else {
			stack = append(stack, ch)
		}
	}
	return len(stack) == 0
}
```

**Interview Angle**
- How does a monotonic decreasing stack solve "Daily Temperatures" (days until a warmer day) in $O(N)$? (Store indices on the stack; when a warmer day arrives, pop all cooler indices and record `i - poppedIdx`.)

**Common Pitfall**
- Forgetting to check `len(stack) == 0` at the *end* of parentheses validation, returning `true` for unclosed inputs like `"((("`.

### Binary search: sorted-array search and search-space problems --- Must-Know

**Core Concept**
- **Overflow-Safe Midpoint & Invariant:** Compute `mid := lo + (hi-lo)/2`. Choose either closed `[lo, hi]` (`for lo <= hi`) or half-open `[lo, hi)` (`for lo < hi`) and stick to it consistently.
- **Lower Bound (`sort.Search`):** Finding the *first* index where `condition(mid)` is true (`if ok { hi = mid } else { lo = mid + 1 }` with `lo < hi`) handles duplicates, rotated arrays, and **binary search on the answer** (e.g., minimum worker capacity to finish jobs within $D$ days).
- **Complexity:** $O(\log N)$ for array search; $O(\log(\text{range}) \cdot \text{checkCost})$ for search-space problems.

**Example**
```go
// Lower bound: first index where nums[i] >= target
func lowerBound(nums []int, target int) int {
	lo, hi := 0, len(nums)
	for lo < hi {
		mid := lo + (hi-lo)/2
		if nums[mid] >= target {
			hi = mid
		} else {
			lo = mid + 1
		}
	}
	return lo
}
```

**Interview Angle**
- How do you search in a rotated sorted array with unique elements? (At every `mid`, at least one half `[lo..mid]` or `[mid..hi]` is strictly sorted—check if `target` lies in the sorted half to discard the other half.)

**Common Pitfall**
- Infinite loop when using `lo < hi` with `lo = mid` (when `hi == lo + 1`, `mid == lo`, so `lo` never advances).

### Sorting: complexity and comparator-based sorting --- Must-Know

**Core Concept**
- **Complexities:** Comparison sorts (Go's `slices.Sort` uses **pdqsort**—pattern-defeating quicksort, $O(N \log N)$ worst-case, $O(1)$–$O(\log N)$ space) vs. `slices.SortStableFunc` (merge/timsort-like, preserves relative order of equal keys). Non-comparison sorts (counting/radix) run in $O(N + K)$ when key range $K$ is small.
- **Custom Comparators in Go:** Use `slices.SortFunc(items, func(a, b Item) int { ... })` with `cmp.Compare` (faster and cleaner than legacy `sort.Slice`).
- **Stability:** Use `SortStableFunc` when secondary sort order from a prior pass must be preserved.

**Example**
```go
// Sort jobs by priority descending, then createdAt ascending
slices.SortFunc(jobs, func(a, b Job) int {
	if c := cmp.Compare(b.Priority, a.Priority); c != 0 {
		return c
	}
	return a.CreatedAt.Compare(b.CreatedAt)
})
```

**Interview Angle**
- When can you beat $O(N \log N)$ for sorting or top-K? (If you only need the top $K$ items, use a min-heap of size $K$ in $O(N \log K)$ or Quickselect in $O(N)$ average; if values are bounded integers like status codes/ages, use counting sort in $O(N)$.)

**Common Pitfall**
- Writing a non-transitive comparator (e.g., returning `a < b` as `-1` and `1` without returning `0` when equal), causing `SortFunc` to produce corrupted orderings.

### Linked lists: reverse, cycle detection, middle-node problems --- Must-Know

**Core Concept**
- **Dummy Head Node:** Prepending `dummy := &ListNode{Next: head}` eliminates special-case `nil` checks when the head itself may be removed, inserted, or merged.
- **Pointer Manipulation:** In-place reversal tracks `prev`, `curr`, `next` in $O(N)$ time, $O(1)$ space.
- **Floyd's Tortoise & Hare:** `slow` moves 1 step, `fast` moves 2 steps. Finds the middle node when `fast == nil || fast.Next == nil`, and detects cycles (`slow == fast`); resetting one pointer to `head` and moving both 1 step finds the cycle entry node.

**Example**
```go
func reverseList(head *ListNode) *ListNode {
	var prev *ListNode
	curr := head
	for curr != nil {
		next := curr.Next
		curr.Next = prev
		prev = curr
		curr = next
	}
	return prev
}
```

**Interview Angle**
- How do you implement an LRU Cache in $O(1)$ `Get` and `Put`? (Combine a `map[K]*Node` for $O(1)$ lookup with a doubly linked list—or Go's `container/list`—to move accessed nodes to the front and evict from the tail in $O(1)$.)

**Common Pitfall**
- Dereferencing `fast.Next.Next` without checking `fast != nil && fast.Next != nil`, causing a nil-pointer panic on odd/even length boundaries.

### Trees and BFS/Depth-First Search (DFS): traversal, depth, basic binary-tree problems --- Must-Know

**Core Concept**
- **DFS (Recursion / Stack):** Preorder (`root, L, R`), Inorder (`L, root, R`—yields sorted order on a BST), Postorder (`L, R, root`—bottom-up aggregation like height, diameter, or LCA). Space complexity is $O(H)$ where $H$ is tree height ($O(N)$ skewed, $O(\log N)$ balanced).
- **BFS (Queue):** Level-order traversal (`len(q)` snapshot per level), minimum depth, and shortest path in unweighted graphs/grids. Space complexity is $O(W)$ (max level width, up to $O(N/2)$).
- **BST Validation:** Pass `(min, max)` bounds down recursion—checking only `node.Left.Val < node.Val` fails when a deep node in the left subtree exceeds an ancestor.

**Example**
```go
func maxDepth(root *TreeNode) int {
	if root == nil {
		return 0
	}
	return 1 + max(maxDepth(root.Left), maxDepth(root.Right))
}
```

**Interview Angle**
- When do you choose BFS over DFS on a tree or graph? (When finding the shortest path/minimum depth or processing level-by-level; DFS is simpler for exhaustive path/subtree aggregation and uses less memory on wide balanced trees.)

**Common Pitfall**
- In BFS on a graph/grid, marking a node `visited` when *popping* from the queue instead of when *enqueuing*, causing the same node to be pushed multiple times and blowing up memory/time.

### Time and space complexity: Big-O and complexity trade-offs --- Must-Know

**Core Concept**
- **Separate Time vs. Space:** Always state both—including auxiliary space (recursion call stack $O(H)$, hash maps $O(N)$) vs. output space.
- **Amortized Complexity:** Dynamic slice `append` is $O(1)$ amortized (even though occasional capacity doubling costs $O(N)$ copy).
- **Hidden Costs in Go:** String concatenation in a loop ($O(N^2)$), `slices.Contains` inside a loop ($O(N^2)$), and copying large structs by value.

**Example**
```text
Problem: Find duplicates in N=10^5 items
- Sort + adjacent scan: O(N log N) time, O(1) extra space (in-place)
- Hash set:             O(N) time,     O(N) extra space
```

**Interview Angle**
- How do you choose between an $O(N \log N)$ / $O(1)$-space solution and an $O(N)$ / $O(N)$-space solution? (If memory is constrained or $N$ is huge and streaming/in-place matters, prefer $O(1)$ space; for API request paths with moderate $N$, $O(N)$ time with a hash map is usually faster.)

**Common Pitfall**
- Calling `O(N)` string slicing/concatenation or `fmt.Sprintf` inside an `O(N)` loop and reporting total time as `O(N)` instead of `O(N^2)`.

### Go coding exercises: implement solutions using maps, slices, structs, pointers, and error handling --- Must-Know

**Core Concept**
- **Production-Style Signals in Coding Rounds:** Even in algorithmic/design-coding exercises (e.g., in-memory rate limiter, key-value store with TTL, batch aggregator), interviewers in Go shops look for clean structs, explicit error returns, edge-case validation (`nil` input, empty slice, negative limit), and thread safety (`sync.Mutex`) if concurrency is mentioned.
- **Avoid Over-Engineering:** Start with a clear working solution, name edge cases aloud, and keep code idiomatic (`errors.New`, `time.Time` / injectable clock for testability).

**Example**
```go
// Clean in-memory TTL store skeleton suitable for a 45-min Go coding round
type entry struct {
	val       string
	expiresAt time.Time
}

type Store struct {
	mu   sync.RWMutex
	data map[string]entry
}
```

**Interview Angle**
- How do you make time-dependent Go code (like a rate limiter or TTL cache) unit-testable without `time.Sleep`? (Inject a `now func() time.Time` field defaulting to `time.Now`, and pass a deterministic fake clock in tests.)

**Common Pitfall**
- Silently ignoring errors or returning zero values on invalid input instead of returning explicit `error`s in Go coding exercises.

---

## Good-to-Know

### Heap / priority queue: top-K and scheduling problems --- Good-to-Know

**Core Concept**
- **Min-Heap vs. Max-Heap:** A binary heap supports `Push` and `Pop` in $O(\log N)$ and `Peek` in $O(1)$. For **Top-K largest**, maintain a **min-heap of size $K$** ($O(N \log K)$ time, $O(K)$ space) so the smallest of the top $K$ is evicted whenever a larger element arrives.
- **Go `container/heap`:** Requires implementing `sort.Interface` (`Len`, `Less`, `Swap`) plus `Push(x any)` and `Pop() any`, and calling `heap.Init`, `heap.Push`, `heap.Pop` (never call `h.Push`/`h.Pop` directly).

**Example**
```go
type IntMinHeap []int
func (h IntMinHeap) Len() int           { return len(h) }
func (h IntMinHeap) Less(i, j int) bool { return h[i] < h[j] }
func (h IntMinHeap) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }
func (h *IntMinHeap) Push(x any)        { *h = append(*h, x.(int)) }
func (h *IntMinHeap) Pop() any {
	old := *h
	n := len(old)
	x := old[n-1]
	*h = old[:n-1]
	return x
}
```

**Interview Angle**
- How do you merge $K$ sorted streams/files (e.g., sorted Parquet/log chunks) efficiently? (Use a min-heap of size $K$ holding the current head element of each stream -> $O(N \log K)$ total.)

**Common Pitfall**
- Using a max-heap of size $N$ for Top-K ($O(N \log N)$ time, $O(N)$ space) instead of a min-heap of size $K$ ($O(N \log K)$ time, $O(K)$ space).

### Basic dynamic programming: Fibonacci, climbing stairs, simple one-dimensional DP --- Good-to-Know

**Core Concept**
- **When DP Applies:** Optimal substructure + overlapping subproblems (naive recursion recomputes the same states exponentially).
- **Top-Down vs. Bottom-Up:** Top-down (recursion + memoization map/slice) is easy to write; bottom-up (iterative table) avoids recursion stack overflow and often optimizes space from $O(N)$ to $O(1)$ when `dp[i]` only depends on `dp[i-1]` and `dp[i-2]`.
- **State Definition First:** Explicitly define what `dp[i]` represents (e.g., "min cost to reach step `i`"), the recurrence relation, and base cases (`dp[0]`, `dp[1]`).

**Example**
```go
// House Robber / non-adjacent max sum in O(N) time, O(1) space
func rob(nums []int) int {
	prev2, prev1 := 0, 0
	for _, x := range nums {
		prev2, prev1 = prev1, max(prev1, prev2+x)
	}
	return prev1
}
```

**Interview Angle**
- How do you recognize whether a problem is greedy vs. 1D DP? (If a locally optimal choice can be invalidated by future elements—like taking `x` blocking `x+1` in House Robber—greedy fails and DP is needed.)

**Common Pitfall**
- Jumping into coding a DP table before writing down the exact meaning of `dp[i]` and verifying base cases for `n = 0` and `n = 1`.
