---
title: Runtime and performance
level: advanced
---

## Stacks, the heap and escape analysis
A value must live somewhere in memory, and the place decides what it costs. Go decides for you, and it can tell you what it decided.

Each goroutine has a **stack**. A function call takes a piece of it, and the return gives it back. That is almost free. The **heap** is shared memory for values that live longer. Getting memory there costs more, and the garbage collector must later find out that nobody uses it any more.

The compiler checks each value: can anything still refer to it after the function returns? If it can prove that nothing does, the value stays on the stack. Otherwise it **escapes** to the heap. This check is called **escape analysis**.

```go
package main

import "fmt"

type Point struct{ X, Y int }

func onStack() int {
	p := &Point{1, 2}
	return p.X + p.Y
}

func onHeap() *Point {
	p := Point{3, 4}
	return &p
}

func main() {
	fmt.Println(onStack(), onHeap().X)
}
```

Output:
```text
3 3
```

Ask the compiler with `go build -gcflags=-m`:

```text
./main.go:8:7: &Point{...} does not escape
./main.go:13:2: moved to heap: p
```

The first function uses `&`, and the value still stays on the stack, because the pointer does not leave the function. The second returns the address, so `p` must survive. So `&` or `new` do not decide where a value lives. What decides is what happens with the pointer.

### Common reasons to escape

- A pointer to the value is returned, or stored in a struct, map or slice that lives longer.
- The value is sent through a channel as a pointer, or used by a closure that outlives the function.
- It is put into an interface and the compiler cannot see what happens with it. That is why arguments of `fmt.Println` usually escape.
- It is very large, or a slice whose size is not known when compiling. (Newer versions keep small ones of unknown size on the stack.)

Another optimization works together with this: **inlining**. The compiler copies the body of a small function into its caller, saves the call, and then often sees that a value does not escape after all. In `main` above, `onHeap` is so small that its point can stay on the stack in the end.

### Does it matter?

Usually not. An allocation takes some tens of nanoseconds. It matters in code that runs millions of times per second, and in servers where the garbage collector takes a visible share of the time. So: write clear code, measure, and look at escape analysis only for the places that the profile shows.

### Fewer allocations

This function runs for every request. Here are the usual improvements in one place:

```go
package main

import (
	"fmt"
	"strconv"
	"testing"
)

func slowKey(user, page int) string {
	return fmt.Sprintf("user:%d:page:%d", user, page)
}

func fastKey(user, page int) string {
	var space [40]byte
	key := append(space[:0], "user:"...)
	key = strconv.AppendInt(key, int64(user), 10)
	key = append(key, ":page:"...)
	key = strconv.AppendInt(key, int64(page), 10)
	return string(key)
}

func main() {
	fmt.Println(slowKey(71234, 9) == fastKey(71234, 9))
	allocs := testing.AllocsPerRun(1000, func() { fastKey(71234, 9) })
	fmt.Println(allocs <= 1)
}
```

Output:
```text
true
true
```

`space` is an array on the stack, and `append` fills it without the heap. Only the final string is allocated. The first version is shorter and better to read, and it is the right one until a profile says otherwise.

| Habit | Why it helps |
|---|---|
| `make([]T, 0, n)` when n is known | no repeated growing |
| pass a buffer in, `func (x X) AppendTo(buf []byte) []byte` | the caller reuses memory |
| `strings.Builder` with `Grow` | one allocation for the whole text |
| values in place of pointers, `[]Point` not `[]*Point` | one block, nothing to follow |
| `sync.Pool` for large short-lived buffers | reuse between requests |

### Stacks grow

A new goroutine has a stack of about two kilobytes. When a call needs more, the runtime allocates a larger one and copies the old one over. Pointers into the stack are corrected. So deep recursion is no problem up to a limit of one gigabyte on 64-bit systems. Beyond it, the program ends with "stack overflow", and this cannot be recovered. It nearly always means a recursion without an end.

### Exercise

`func names(users []User) []*string` returns pointers to the names inside the slice, `&users[i].Name`. Does this copy the names? What is kept in memory, and what would you return instead?

### Solution

It does not copy anything. Each pointer points into the array behind `users`, so the whole array with all its users stays in memory as long as one of the pointers is in use. A later change of `users[i].Name` is also visible through the pointer. Return `[]string`. A string is only a pointer and a length, so copying it is cheap, and the rest of the users can be freed.

### Key points

- The stack is almost free, and the heap costs an allocation and later work for the garbage collector.
- A value escapes when the compiler cannot prove that it is unused after the function returns.
- `go build -gcflags=-m` shows the decisions.
- Reserve capacity, reuse buffers and prefer values, but only where a profile shows a need.

### Questions

Question: What does it mean that a value escapes to the heap, and why do you care in hot code?
Answer: The compiler could not prove the value is unused after the function ends, so it is placed on the heap instead of the stack. Each such allocation costs time and gives the garbage collector more work.

Question: Does `new(T)` or `&T{}` always allocate on the heap?
Answer: No. The compiler decides by how the pointer is used. If it stays inside the function, the value can live on the stack. And a normal variable moves to the heap when its address is returned.

Question: How do you find out where a program allocates?
Answer: Run benchmarks with -benchmem to see how much, and take a heap or allocation profile with pprof to see where. For a single function, -gcflags=-m explains why a value escapes.

Question: How large is the stack of a goroutine?
Answer: It starts at about 2 KB and grows by copying to a larger block when needed, up to a limit of 1 GB on 64-bit systems. That is why many goroutines are possible, and why deep recursion usually works.

## The garbage collector
Go frees memory for you. The **garbage collector** finds values on the heap that nobody can reach any more. You need not know its inner life to write programs, but it explains memory graphs, and a few settings can prevent outages.

### How it works

The collector starts from the **roots**: global variables and the stacks of all goroutines. It follows every pointer and marks what it finds. What is not marked at the end is unreachable, and its memory can be used again. This is called **mark and sweep**.

Most of this happens **while your program runs**. Only two very short phases stop all goroutines, usually for much less than a millisecond. During marking, your program goes on changing pointers, so the compiler adds a small extra step to pointer writes, the **write barrier**, which tells the collector about changes.

It uses three colors to explain its state. White values have not been seen, grey ones are seen but their pointers have not been followed yet, and black ones are finished. When no grey values are left, all white ones are garbage.

Two consequences matter in practice.

- The cost depends mainly on the amount of **live** memory with pointers in it, and on how often a cycle runs, which follows from how fast you allocate. Dead objects cost almost nothing.
- During a cycle, the collector takes about a quarter of the processors. If your goroutines allocate very fast, they must help with marking. Then requests get slower, though no "pause" appears anywhere.

### GOGC: when does it run?

With the default `GOGC=100`, the next cycle starts when the heap has grown by about 100 percent since the last one. If 200 MB are alive, the next cycle comes near 400 MB.

| `GOGC` | Effect |
|---|---|
| 50 | less memory, more work |
| 100 | the default |
| 200 | fewer cycles, more memory |
| off | no cycles, unless a memory limit is set |

So a Go program normally needs about twice the memory of its live data. That is no leak.

### GOMEMLIMIT: do not die in a container

A container has a fixed memory limit. With only `GOGC`, a program with 600 MB of live data may grow to 1.2 GB and be killed at a limit of 1 GB, although 400 MB of it were garbage. `GOMEMLIMIT` gives the runtime a soft limit. When it comes near, the collector runs earlier.

```bash
GOMEMLIMIT=900MiB ./server
```

Set it to about 90 percent of the limit of the container, since the runtime does not count everything, such as memory of C code. "Soft" means that the program may still go over it. If the live data itself is larger than the limit, the collector runs nearly all the time and the program crawls. A memory limit is no cure for a real leak.

### Look at the numbers

```bash
GODEBUG=gctrace=1 ./server
```

```text
gc 84 @31.2s 2%: 0.05+3.1+0.02 ms clock, ..., 180->196->97 MB, 194 MB goal, 8 P
```

This is cycle 84. So far, 2 percent of the processor time went into collection. The three times are the short stop at the start, the marking that runs at the same time as your program, and the short stop at the end. The heap was 180 MB at the start and 196 MB at the end of marking, and 97 MB of it are alive. In a program, `runtime/metrics` gives the same figures for your monitoring.

### What helps

If a profile shows much time in `runtime.gcBgMarkWorker` or `runtime.mallocgc`, allocate less. The last lesson listed the ways. Fewer pointers help too: a `[]Point` is one block without pointers, which the collector need not look into. After that, raising `GOGC` is a cheap way to trade memory for speed, if memory is free.

`sync.Pool` keeps used objects for reuse. The collector may empty it at any time, so it is only for things that are cheap to lose, such as buffers. Reset an object before you put it back, and do not put back a buffer that has grown huge.

### Leaks in a language with a collector

Memory can still leak, if something keeps a reference:

- a map used as a cache that never removes entries,
- leaked goroutines,
- a small slice of a huge array,
- a list of callbacks that nobody unregisters.

A map also keeps the space of its table when you delete entries. If it was once very large, create a new one.

### Finalizers and cleanups

`runtime.AddCleanup` runs a function some time after a value has become unreachable. It is a safety net for memory from C libraries. You do not know when it runs, or whether it runs at all before the program ends. Use a `Close` method with `defer` for files, connections and locks.

### Exercise

A service in a container with a limit of 512 MB is killed about once a day at the peak. `gctrace` shows about 230 MB alive, and the goal is 460 MB. There is no leak. What do you change first, and what next?

### Solution

The heap may grow to 460 MB, and with stacks and other runtime memory the total passes 512 MB. First set `GOMEMLIMIT=460MiB`. Near the limit, the collector then runs earlier and keeps the total below it. The price is some processor time at the peak. Next, look at a heap profile to see what the 230 MB are, and reduce allocations in the busiest path. If the live data grows with the traffic, the container simply needs more memory.

### Key points

- The collector marks what is reachable from globals and stacks, mostly while the program runs.
- Its cost comes from live memory with pointers and from the rate of allocation.
- `GOGC` trades memory for processor time, and the heap normally grows to about twice the live data.
- `GOMEMLIMIT` keeps a program below the limit of its container, but it does not cure a leak.

### Questions

Question: Does the Go garbage collector stop the program?
Answer: Only for two very short phases per cycle, normally far below a millisecond. The marking runs at the same time as the program. The larger cost is processor time, and goroutines that allocate a lot may have to help.

Question: What do GOGC and GOMEMLIMIT do?
Answer: GOGC says how much the heap may grow, relative to the live data, before the next cycle. GOMEMLIMIT is a soft limit for the total memory of the runtime, and the collector works harder near it. Together they allow a relaxed setting in normal times and safety near the limit.

Question: How can a program with a garbage collector leak memory?
Answer: By keeping references that it no longer needs, such as a cache without a limit, goroutines that never end, or a small slice that holds a large array. The collector frees only what is unreachable.

Question: What is sync.Pool good for, and what is it not for?
Answer: It reuses short-lived objects, such as buffers, to reduce allocations in busy code. It is not a cache and not a pool of connections, because the collector may drop its contents at any time.

## Memory layout, reflection and unsafe
What do the common types really look like in memory? The answers explain sizes, copies and some limits of the language.

### Sizes

```go
package main

import (
	"fmt"
	"unsafe"
)

type Loose struct {
	Active  bool
	Balance int64
	Admin   bool
}

type Tight struct {
	Balance int64
	Active  bool
	Admin   bool
}

func main() {
	fmt.Println(unsafe.Sizeof(Loose{}), unsafe.Sizeof(Tight{}))
	fmt.Println(unsafe.Sizeof(""), unsafe.Sizeof([]int{}), unsafe.Sizeof(any(1)))
}
```

Output:
```text
24 16
16 24 16
```

On a 64-bit machine:

| Type | Bytes | Content |
|---|---|---|
| `string` | 16 | pointer and length |
| slice | 24 | pointer, length, capacity |
| interface | 16 | type and pointer to the value |
| map, channel, pointer, function | 8 | one pointer |
| `struct{}` | 0 | nothing |

`Sizeof` counts only this head, not the data behind the pointer.

Why does `Loose` need 24 bytes for 10 bytes of data? An `int64` must start at an address that can be divided by 8. So the compiler adds seven empty bytes after `Active`, called **padding**, and seven more at the end. Go keeps the order in which you write the fields. Sorting them from large to small saves memory. Do this only for types that exist in millions. For all others, group fields by meaning.

### Neighbors are fast

A processor loads memory in blocks of usually 64 bytes, a **cache line**. Going through `[]Point` touches neighbors, so most of the data is already there. With `[]*Point`, every step may jump to another place and wait. That is why simple slices often beat clever structures in Go.

The opposite effect hits concurrent code. If two goroutines change two different counters that lie in the same cache line, the processors take the line from each other all the time. This is **false sharing**. It is rare, and it shows up as code that gets slower with more processors.

### Maps inside

A map hashes the key and uses the result to choose a small group of places. Since Go 1.24, maps use a design known as Swiss tables: one step compares a short piece of the hash with eight places at once. When a map becomes too full, parts of it are split or moved to larger tables. That is why values have no fixed address and why the order is not defined.

### Reflection

The package `reflect` looks at types and values while the program runs. `encoding/json` uses it to find fields and tags.

```go
package main

import (
	"fmt"
	"reflect"
)

type User struct {
	Name  string `label:"full name"`
	Age   int
	token string
}

func labels(value any) []string {
	t := reflect.TypeOf(value)
	if t == nil || t.Kind() != reflect.Struct {
		return nil
	}
	var found []string
	for field := range t.Fields() {
		if !field.IsExported() {
			continue
		}
		label, ok := field.Tag.Lookup("label")
		if !ok {
			label = field.Name
		}
		found = append(found, label+" "+field.Type.String())
	}
	return found
}

func main() {
	fmt.Println(labels(User{}))
}
```

Output:
```text
[full name string Age int]
```

`Type` describes the type, `Kind` its basic form (struct, slice, int and so on). In older versions you loop with `for i := 0; i < t.NumField(); i++` and `t.Field(i)`. To change a value through reflection, you must pass a pointer and call `Elem()`.

Reflection is slow compared with normal code, the compiler cannot check it, and a mistake panics. Use it for libraries that must handle any type. For everything else, an interface, a generic function or generated code is better.

### unsafe and cgo

The package `unsafe` gets around the type system: it can read memory as another type. A rule broken there gives wrong results without any message. `Sizeof` is harmless. The rest belongs into very few low-level packages, and only with a benchmark that justifies it. For example, converting `[]byte` to `string` without a copy breaks the promise that strings never change, if somebody writes to the bytes later.

**cgo** lets Go call C code. It is useful for an existing library, and it has a price: each call costs more than a Go call, builds for other systems become harder, a crash in C ends the program, and the tools of Go see nothing inside. If a version written in pure Go exists, it is usually the better choice.

### Exercise

You keep ten million records in a slice: `struct { Seen bool; ID int64; Kind uint8; Score float32 }`. Give the size of one record, a better order, and the memory saved.

### Solution

In this order: `Seen` takes 1 byte plus 7 of padding, `ID` 8, `Kind` 1 plus 3 of padding, `Score` 4. That is 24 bytes.

```go
package main

import (
	"fmt"
	"unsafe"
)

type Before struct {
	Seen  bool
	ID    int64
	Kind  uint8
	Score float32
}

type After struct {
	ID    int64
	Score float32
	Kind  uint8
	Seen  bool
}

func main() {
	before, after := unsafe.Sizeof(Before{}), unsafe.Sizeof(After{})
	fmt.Println(before, after, (before-after)*10_000_000/1_000_000, "MB")
}
```

Output:
```text
24 16 80 MB
```

The second order needs 14 bytes plus 2 of padding, so 16. For ten million records, that saves 80 MB.

### Key points

- A string is a pointer and a length, a slice has a capacity too, and an interface has a type and a value.
- Fields are aligned, and ordering them from large to small avoids padding.
- Data that lies together is read faster than data behind pointers.
- Reflection and `unsafe` are for libraries, not for everyday code.

### Questions

Question: Why can the order of struct fields change its size?
Answer: Each field must start at an address that fits its size, so the compiler inserts padding. Go does not reorder fields. A small field before a large one leaves a gap, and sorting from large to small avoids most gaps.

Question: What happens in memory when you pass a string or a slice to a function?
Answer: Only the small head is copied, 16 bytes for a string and 24 for a slice. The data behind the pointer is shared. That is cheap, and for slices it means that the function can change the items of the caller.

Question: When is reflection justified?
Answer: When code must handle types that it cannot know, such as a JSON encoder, a validator or a database mapper. It is slower and errors appear only at run time. If the set of types is known, use interfaces, generics or generated code.

## Find slow code with profiles and traces
The slow part of a program is rarely where you think it is. A **profile** shows it. Go has profiling built in, and it is cheap enough to use in production.

### Get a profile

From a benchmark:

```bash
go test -bench=Report -cpuprofile=cpu.out -memprofile=mem.out
go tool pprof -http=:8081 cpu.out
```

From a running server, add one import and a separate port:

```go
import (
	"log"
	"net/http"
	_ "net/http/pprof"
)

func startDebugServer() {
	go func() {
		log.Println(http.ListenAndServe("localhost:6060", nil))
	}()
}
```

```bash
go tool pprof -http=:8081 'http://localhost:6060/debug/pprof/profile?seconds=30'
go tool pprof http://localhost:6060/debug/pprof/heap
```

The blank import registers addresses below `/debug/pprof/` on the default router. Do not let the outside world reach them.

### Which profile answers which question?

| Profile | Question |
|---|---|
| CPU (`profile`) | where is processor time spent? |
| `heap` | what uses memory **now**? (`inuse_space`) |
| `allocs` | who has allocated most since the start? (`alloc_space`) |
| `goroutine` | where do goroutines wait? |
| `mutex` | which locks make others wait? (must be turned on) |
| `block` | where do goroutines block on channels and locks? (must be turned on) |

The CPU profile interrupts the program 100 times a second and notes what is running. Functions that appear often use much time.

### Read it

```text
(pprof) top
      flat  flat%   sum%        cum   cum%
     2.10s 35.00% 35.00%      2.40s 40.00%  regexp.(*Regexp).tryBacktrack
     0.80s 13.33% 48.33%      0.80s 13.33%  runtime.mallocgc
     0.10s  1.67% 50.00%      4.90s 81.67%  shop/report.Build
```

- **flat** is the time in the function itself.
- **cum** (cumulative) also counts everything that it calls.

`Build` does little itself, but 82 percent of the time passes under it. The largest single part is a regular expression. `list Build` shows the time for each source line. In the browser, the **flame graph** shows the same as nested bars: a wide bar uses much time, and the bars below it are what it calls.

Here is a typical finding, and its cure:

```go
package main

import (
	"fmt"
	"regexp"
)

var datePattern = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

func countDates(fields []string) int {
	count := 0
	for _, field := range fields {
		// slow: regexp.MustCompile(...) inside this loop
		if datePattern.MatchString(field) {
			count++
		}
	}
	return count
}

func main() {
	fmt.Println(countDates([]string{"2026-01-05", "ink", "2026-1-5"}))
}
```

Output:
```text
1
```

Compiling a pattern costs far more than using it, so do it once. For a fixed form like this, `time.Parse` or a few comparisons are faster still.

### When the processor is idle

A service answers slowly, and the CPU profile is almost empty. Then it **waits**. Look at the goroutine profile, turn on the block and mutex profiles for a while, or record an **execution trace**:

```bash
curl -o trace.out 'http://localhost:6060/debug/pprof/trace?seconds=5'
go tool trace trace.out
```

The trace records each start, stop and wait of every goroutine. It shows which one waited for what, and how long the garbage collector was active. It produces a lot of data, so a few seconds are enough. Since Go 1.25, a **flight recorder** (`trace.NewFlightRecorder`) can keep the last seconds in memory all the time and save them when something odd happens.

### A method for performance work

1. **Set a goal.** "The report takes 2 seconds and should take 300 milliseconds."
2. **Measure** with realistic data, and keep the numbers.
3. **Profile**, and look at the largest item. If it is 5 percent, you can win at most 5 percent.
4. **Change one thing**, and measure again. If nothing improves, take the change back.
5. **Stop** when the goal is reached.

The largest wins usually come from doing less: a better algorithm, one query in place of a hundred, a result that is kept. Small tricks with memory come last.

### Let the compiler use a profile

**Profile-guided optimization** feeds a CPU profile from production into the build. Save it as `default.pgo` in the folder of the main package, and `go build` uses it, mainly to inline the functions that are called most. It usually gives a few percent for free. Refresh the file now and then.

### Exercise

`top` shows `runtime.mallocgc` with 25 percent and `runtime.gcBgMarkWorker` with 20 percent. The rest is spread over many functions. What does this tell you, and what is the next step?

### Solution

Nearly half of the time goes into getting memory and collecting it, so the program allocates too much. The CPU profile does not say who is responsible. Take an allocation profile and sort by `alloc_space`, and by `alloc_objects` for the number. Look at the top functions with `list`. Typical causes are text built with `+=` or `Sprintf`, slices that grow without a capacity, and conversions between `[]byte` and `string`. Fix the largest one and measure again.

### Key points

- Measure and profile before you change code for speed.
- `flat` is the time in a function itself, and `cum` includes what it calls.
- A CPU profile shows work, and goroutine, block and mutex profiles or a trace show waiting.
- Change one thing at a time, compare, and stop when the goal is reached.

### Questions

Question: A service is slow, but the CPU profile shows almost nothing. What next?
Answer: The time is spent waiting, not calculating. Look at the goroutine profile to see where goroutines are blocked, use the block and mutex profiles, or record a trace. Slow databases, a full connection pool and a contested lock are typical causes.

Question: What is the difference between flat and cumulative time in pprof?
Answer: Flat is the time spent in the function's own code. Cumulative also includes all functions that it calls. A high cumulative and low flat value means that the cost lies further down.

Question: What is the difference between the heap profile's inuse and alloc views?
Answer: inuse shows memory that is alive at the moment and helps with leaks and high usage. alloc shows everything allocated since the start, also what is already freed, and helps to reduce the work of the garbage collector.

Question: Is it safe to run pprof in production?
Answer: Yes, its cost is small, and it is made for that. But the address reveals inner details and lets anyone start a profile, so bind it to localhost or an internal port and never expose it to the internet.
