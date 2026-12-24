---
title: Correct concurrency
level: advanced
---

## Data races and the memory model
Two goroutines use the same variable, at least one of them writes, and nothing puts the two accesses in an order. That is a **data race**. The result is not "one of the two values". It is undefined behavior in the practical sense: updates disappear, a slice can have the pointer of one version and the length of another, and a map can stop the program.

```go
package main

import "fmt"

func main() {
	done := false
	message := ""
	go func() {
		message = "ready"
		done = true
	}()
	for !done { // a race: this loop may never end
	}
	fmt.Println(message)
}
```

Two things can go wrong here, and both surprise people. The compiler may read `done` once and never again, since nothing in this loop changes it. And even if the loop ends, `message` may still look empty, because processors and compilers may reorder writes. So "it is only a bool" is no excuse.

### Happens before

The **memory model** of Go says when one goroutine is sure to see what another has written. The idea is called **happens before**. Within one goroutine, things happen in the order of the code. Between goroutines, an order exists only through **synchronization**:

| This | happens before |
|---|---|
| the `go` statement | the start of the new goroutine |
| a send on a channel | the matching receive completes |
| closing a channel | a receive that sees the close |
| a receive from an unbuffered channel | the send completes |
| `Unlock` of a mutex | a later `Lock` returns |
| `wg.Done()` | the `Wait` that it releases returns |
| the function in `once.Do(f)` returns | any `once.Do` returns |
| an atomic write | an atomic read that sees the value |

The end of a goroutine is **not** in the table. It gives no guarantee to anyone, unless it signals in one of these ways.

The rule carries over a chain. In the repaired program, the write to `message` comes before the close, the close comes before the receive, and so the print sees the text:

```go
package main

import "fmt"

func main() {
	message := ""
	done := make(chan struct{})
	go func() {
		message = "ready"
		close(done)
	}()
	<-done
	fmt.Println(message)
}
```

Output:
```text
ready
```

You do not need to think about processors. If every shared access is ordered by a channel, a mutex or another tool from the table, the program behaves as if everything ran in one sequence.

### The race detector

Go can find races while the program runs:

```bash
go test -race ./...
go run -race .
go build -race -o server-race .
```

For the first program, the report looks like this, shortened:

```text
WARNING: DATA RACE
Write at 0x00c000012345 by goroutine 7:
  main.main.func1()
      /app/main.go:10 +0x3c
Previous read at 0x00c000012345 by main goroutine:
  main.main()
      /app/main.go:12 +0x9e
```

It names both places and the goroutines. Read it as "these two lines touch the same memory without an order". Then decide who owns the data, and protect **all** accesses, not only the two in the report.

The detector has no false alarms: what it reports is a race. But it sees only what happens in this run. Code that no test runs concurrently is not checked. It makes the program several times slower and uses much more memory, so use it in tests, and perhaps on one machine of many with real traffic. It also needs a C compiler on most systems.

### Races that hide well

- **A map** read by many and written by one. The runtime sometimes notices and stops the program with `fatal error: concurrent map read and map write`. That cannot be recovered.
- **A loop that appends** to one slice from several goroutines.
- **An outer `err`**: `err = work()` inside a goroutine, where `err` belongs to the function around it. Write `err := work()`.
- **Configuration that is replaced** while requests read it. Use an `atomic.Pointer`.
- **A buffer that is reused** after it was handed to another goroutine.

### A race that the detector does not see

A program without a data race can still be wrong:

```go
if stock.Get("ink") > 0 { // locks and unlocks
	stock.Take("ink") // locks and unlocks
}
```

Each call is protected, but between the two another goroutine can take the last bottle. This is a **race condition** in the logic, not a data race. The check and the action must be one step under one lock: a method `TakeIfAvailable`.

### Exercise

`go test -race` passes for a cache type. Its test calls `Set` and `Get` one after the other in the test function. Does this prove that the cache is safe for several goroutines? What would you add?

### Solution

It proves nothing about that, because only one goroutine ever touched the cache. Add a test that starts many goroutines which call `Set`, `Get` and `Delete` on the same few keys, waits for them with a WaitGroup, and run it with `-race`. The result hardly matters. The point is to make the accesses overlap, so that the detector can see them.

### Key points

- A data race is two unordered accesses to one variable, at least one of them a write.
- Channels, mutexes, WaitGroups, `sync.Once` and atomics create an order between goroutines.
- `-race` reports only races that really happen in the run, so tests must use the code concurrently.
- Locking each call does not make a sequence of calls one step.

### Questions

Question: go test -race reports nothing. Does this prove that your program has no data races?
Answer: No. The detector finds only races that actually happen while it runs. Code paths or timings your tests do not reach can still have races, so tests need to run the concurrent code realistically.

Question: What does "happens before" mean?
Answer: It is the relation that guarantees that one goroutine sees what another wrote. It exists within a goroutine in program order, and between goroutines only through synchronization, such as a channel operation or a mutex. Without it, a write may never become visible or appear in another order.

Question: Is it safe for one goroutine to write a bool and another to read it without a lock?
Answer: No, it is a data race. The compiler may keep the old value forever, and other writes may appear in a different order. Use atomic.Bool, a channel or a mutex.

Question: What is the difference between a data race and a race condition?
Answer: A data race is an unsynchronized access to memory, and the detector can find it. A race condition is a wrong result that depends on timing, and it can happen even if every access is locked, for example when a check and the following action are two separate steps.

## Goroutine leaks and testing with a fake clock
A goroutine that waits forever is a **leak**. Its stack and everything it refers to stay in memory. One leaked goroutine for each request is invisible in a test and stops a server after two days.

### How leaks happen

```go
package main

import (
	"fmt"
	"runtime"
	"time"
)

func leaky() int {
	result := make(chan int)
	go func() {
		time.Sleep(5 * time.Millisecond)
		result <- 42 // waits forever when nobody receives
	}()
	select {
	case value := <-result:
		return value
	case <-time.After(time.Millisecond):
		return 0
	}
}

func main() {
	before := runtime.NumGoroutine()
	for range 10 {
		leaky()
	}
	time.Sleep(50 * time.Millisecond)
	fmt.Println("leaked:", runtime.NumGoroutine()-before)
}
```

Output:
```text
leaked: 10
```

The usual causes, and the cure for each:

| Cause | Cure |
|---|---|
| sending after the receiver has gone | a buffer of one, or `select` with `ctx.Done()` |
| `range` over a channel that nobody closes | the sender closes it with `defer close(ch)` |
| waiting for a reply without a timeout | a context with a deadline |
| a loop with a ticker and no way to stop | a case for `ctx.Done()`, and `defer ticker.Stop()` |
| a response body that was not closed | `defer response.Body.Close()` |

### Find them in a running program

Watch the number of goroutines as a metric. If it rises steadily while the traffic stays the same, something leaks. The goroutine profile then shows where they wait. A server that imports `net/http/pprof` offers it:

```bash
curl -s 'localhost:6060/debug/pprof/goroutine?debug=1' | head -20
```

```text
goroutine profile: total 5012
4980 @ 0x43e1d6 0x40a9ac 0x40a5b2 0x6d1f05 0x46f3c1
#   0x6d1f04  shop/price.(*Client).fetch.func1+0x64  /app/price/client.go:58
```

Nearly five thousand goroutines wait at one line. That is your bug. Go 1.27 also offers a profile named `goroutineleak`, which lists only goroutines that can provably never go on. Keep the pprof address reachable from the inside only, because it shows inner details.

### Tests that depend on time

Code with timeouts, retries and tickers is hard to test. With real time, tests are slow, or they fail now and then because the machine was busy. The package `testing/synctest`, stable since Go 1.25, runs a test in a **bubble** with its own clock.

```go
package poll

import (
	"context"
	"testing"
	"testing/synctest"
	"time"
)

// Every calls work at each interval until the context ends.
func Every(ctx context.Context, interval time.Duration, work func()) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ticker.C:
			work()
		case <-ctx.Done():
			return
		}
	}
}

func TestEvery(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx, cancel := context.WithCancel(context.Background())
		calls := 0
		go Every(ctx, time.Hour, func() { calls++ })

		time.Sleep(3*time.Hour + time.Minute)
		synctest.Wait()
		if calls != 3 {
			t.Errorf("calls = %d, want 3", calls)
		}
		cancel()
	})
}
```

The test "sleeps" for three hours and finishes in a few milliseconds.

- Inside the bubble, the clock stands still while any goroutine is working. When all of them wait, it jumps to the next timer.
- `synctest.Wait()` waits until all other goroutines of the bubble are blocked. After it, you may look at the results without a race.
- At the end, all goroutines of the bubble must have finished. If one still waits forever, the test fails with a message about a deadlock. So the test also proves that `Every` does not leak: remove the case for `ctx.Done()` from it, and the test fails.

The bubble works for channels, timers and mutexes that are created inside. It does not work for real networks and files, so use fakes for those. `net.Pipe` gives a connection in memory.

### Rules for code that does not leak

1. The function that starts a goroutine is responsible for its end.
2. A function that needs a goroutine in the background gives its caller a way to stop it: a context, or a `Close` method that waits until the goroutine is really gone.
3. No goroutine in a constructor without a `Close`. Users will forget it, if they even know about it.
4. Prefer functions that do their work and return. The caller can add `go` when needed.

### Exercise

Repair `leaky` in two ways: with a change of one word, and with a context that also stops the work itself. When is the second one necessary?

### Solution

The change of one word is the buffer: `make(chan int, 1)`. The goroutine can then always send and end. The second way passes a context to the work and replaces the send by a `select` with `result <- 42` and `<-ctx.Done()`. It is necessary when the work itself is long or costly, such as a query that runs for minutes. The buffer only lets the goroutine finish later. The context stops the work as soon as nobody needs it.

### Key points

- A leaked goroutine waits forever and keeps its memory, and leaks grow with the traffic.
- Watch the number of goroutines, and use the goroutine profile to find the line where they wait.
- `testing/synctest` gives a fake clock and fails if goroutines are left over.
- Whoever starts a goroutine must know how it ends.

### Questions

Question: What is a goroutine leak, and how do you detect it in production?
Answer: A goroutine that can never finish, usually blocked on a channel. The count of goroutines rises over time. A metric shows the trend, and the goroutine profile from pprof groups them by the line where they wait.

Question: How would you test a retry with pauses of one minute?
Answer: Run it inside synctest.Test. Its clock jumps forward when all goroutines wait, so minutes pass at once. The test can check the exact times of the attempts and stays fast and repeatable.

Question: Why is a constructor that starts a goroutine a risk?
Answer: The user may not know about it and cannot stop it, so it leaks in every test and for every created object. Offer a Close method that stops and waits for it, or a Run method that takes a context and is started by the caller.

## How the scheduler runs goroutines
A server has forty thousand open connections and a goroutine for each, but the operating system sees perhaps twenty threads. The part of the Go runtime that makes this work is the **scheduler**. Interviewers like it, and knowing it explains several practical effects.

### G, M and P

- **G** is a goroutine: its stack, its state and the place where it goes on.
- **M** is a thread of the operating system (M for machine).
- **P** is a processor in the sense of a permission to run Go code. There are `GOMAXPROCS` of them.

An M must hold a P to run a G. So at most `GOMAXPROCS` goroutines run Go code at the same instant, however many exist.

```text
            global queue: [G G]

P0 [G G G]      P1 [G]        P2 []  <- idle, steals from P0
 |               |             |
 M0 runs G       M1 runs G     M2 looking for work

M3 waits in a system call with its G, and has no P
```

Each P has its own queue of goroutines that are ready to run. That avoids a fight for one common lock. When a P has nothing to do, it looks at the global queue and at the network, and then takes half of the queue of another P. This is **work stealing**.

### When a goroutine stops running

| What happens | Effect |
|---|---|
| it waits on a channel, a mutex or a timer | the G is parked, and the thread takes the next G at once |
| it waits for the network | the G is parked, and the **network poller** wakes it when data arrives |
| it makes a blocking system call, such as reading a file | the thread is blocked with it, and the P moves to another thread |
| it calls C code that takes long | the same as a blocking system call |
| it runs for more than about 10 milliseconds | it is **preempted**, so others get a turn |

The first two rows explain the magic of the forty thousand connections. A waiting goroutine costs memory but no thread. In Go you write simple code that seems to block, and the runtime turns it into efficient waiting.

The third row explains a surprise: many goroutines that read slow disks or call C code can create hundreds of threads. Limit such work with a semaphore.

Preemption by time exists since Go 1.14. Before that, a tight loop without function calls could keep a processor for itself.

### GOMAXPROCS

By default, it is the number of processors that the program may use. Since Go 1.25, the runtime on Linux also respects the CPU limit of a container and follows changes. Older versions saw all processors of the machine. In a container with a limit of 2 on a machine with 64, they started 64 Ps, used up the allowance in a burst and were then stopped for the rest of the period. If you run an older version, set `GOMAXPROCS` to the limit yourself.

```go
package main

import (
	"fmt"
	"runtime"
)

func main() {
	old := runtime.GOMAXPROCS(2)
	fmt.Println(old >= 1, runtime.GOMAXPROCS(0))
}
```

Output:
```text
true 2
```

With the argument 0, the function only reports the value.

A higher value does not help a program that waits for a database. For calculations, more goroutines than Ps only add switching.

### Look at it

```bash
GODEBUG=schedtrace=1000 ./server
go test -trace=trace.out ./...
go tool trace trace.out
```

The first prints a line each second with the number of Ps, threads and waiting goroutines. The trace opens a page in the browser that shows, for each P, which goroutine ran when, and why it stopped. Use it when a program is slow although the processors are not busy: you see goroutines that wait for a lock or for each other.

### What the scheduler does not promise

There is no order between goroutines, no priority, and no guarantee when a ready goroutine starts. `runtime.Gosched()` lets others run first, and `time.Sleep(0)` returns at once. If your program is correct only with one of them, it needs real synchronization. There is also no way to stop a goroutine from outside. It must look at a context.

### Exercise

A service resizes images, which is pure calculation, and starts one goroutine per request. With 8 processors and 500 requests at once, every request takes a very long time, and the memory is full. Explain with G, M and P, and improve it.

### Solution

Only 8 goroutines calculate at any moment. The other 492 have already loaded their image and wait in the queues, so they use memory without progress. All of them advance in small slices, and therefore all finish late. Put a semaphore with about 8 places in front of the calculation, and take the place **before** loading the image. Requests then finish one group after the other, and the memory stays small. If the line gets too long, answer some requests with "try again later" instead of accepting all of them.

### Key points

- A goroutine (G) runs on a thread (M) that holds a processor slot (P), and `GOMAXPROCS` sets the number of slots.
- Waiting for channels, timers and the network parks a goroutine and frees its thread.
- Blocking system calls and C code hold a thread, so limit how many run at once.
- Idle Ps steal work, and long-running goroutines are interrupted after about 10 milliseconds.

### Questions

Question: Why can a Go server handle thousands of waiting connections with only a few threads?
Answer: A goroutine that waits for the network is parked by the runtime and does not hold a thread. The thread runs other goroutines in the meantime, and the waiting one is put back in a queue when its data arrives.

Question: What do G, M and P stand for?
Answer: G is a goroutine, M is an operating system thread, and P is a slot that a thread needs to run Go code. The number of Ps is GOMAXPROCS, which limits how much Go code runs in parallel.

Question: What happens to other goroutines when one makes a blocking system call?
Answer: The thread is blocked together with the goroutine. The runtime takes the P away from it and gives it to another thread, so the other goroutines go on. That is why the number of threads can be larger than GOMAXPROCS.

Question: Can one goroutine with an endless loop block all others?
Answer: Since Go 1.14, no. The runtime interrupts a goroutine that runs too long, so others get time. The loop still uses up a whole processor, and in older versions a loop without function calls could really block a P.
