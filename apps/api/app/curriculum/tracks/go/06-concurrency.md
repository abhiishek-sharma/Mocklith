---
title: Concurrency
level: intermediate
---

## Goroutines and WaitGroup
A server talks to a thousand clients at once. A program loads ten files, and most of the time it waits for the disk. Doing one thing after the other wastes that time. Go's answer is the **goroutine**: a function that runs independently of the rest, managed by the Go runtime. You start one with the word `go`.

```go
package main

import (
	"fmt"
	"sync"
	"time"
)

func load(name string) string {
	time.Sleep(20 * time.Millisecond) // stands for a slow network call
	return name + " loaded"
}

func main() {
	names := []string{"users", "orders", "prices"}
	results := make([]string, len(names))
	start := time.Now()

	var wg sync.WaitGroup
	for i, name := range names {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i] = load(name)
		}()
	}
	wg.Wait()

	fmt.Println(results)
	fmt.Println("fast:", time.Since(start) < 50*time.Millisecond)
}
```

Output:
```text
[users loaded orders loaded prices loaded]
fast: true
```

Three calls of 20 milliseconds each take about 20 together, because they wait at the same time.

### Why the WaitGroup is needed

`go f()` starts `f` and returns at once. The program does not wait for it. And when `main` returns, the program ends, and all other goroutines simply stop. So you must wait on purpose.

A `sync.WaitGroup` is a counter. `Add(1)` says that one more goroutine is running, `Done()` says that one has finished, and `Wait()` blocks until the counter is zero. Two details matter:

- Call `Add` **before** the `go` statement. Inside the goroutine it might run after `Wait` has already looked at the counter.
- Call `Done` with `defer`, so it runs even if the function returns early.

Since Go 1.25, `wg.Go(func() { ... })` does all three steps: it adds, starts and marks as done.

### Each goroutine writes to its own place

In the example, every goroutine writes to a different index of `results`, so they do not disturb each other. If they all did `results = append(results, ...)`, they would change the same slice at the same time. That is a **data race**, and results would get lost. Do not share data between goroutines unless you protect it. The next lessons show the tools.

The order in which goroutines run is not defined. If each one printed a line, the order would change from run to run.

### How cheap are they?

A goroutine starts with a stack of a few kilobytes, which grows when needed. A thread of the operating system reserves much more. So a program can have a hundred thousand goroutines that wait. The runtime spreads them over a few threads.

Cheap does not mean free. A goroutine that never ends keeps its memory forever. Before you write `go`, you should be able to answer two questions: **when does it end, and who waits for it?**

### Concurrency and parallelism

**Concurrency** is a way to structure a program as several tasks that make progress independently. **Parallelism** means that things really happen at the same moment on several processors. A program with a thousand goroutines on one processor is concurrent but not parallel. More goroutines help when tasks wait for something. For pure calculation, more goroutines than processors bring no gain.

### Panics

If a goroutine panics and does not recover itself, the **whole program** ends. The function that started it cannot catch the panic. In a server, code that may panic in its own goroutine needs a deferred `recover` inside that goroutine.

### Exercise

This program often prints nothing. Say why, and repair it.

```go
package main

import "fmt"

func main() {
	go fmt.Println("saved")
}
```

### Solution

`main` ends right after the `go` statement, and the program ends with it, usually before the other goroutine has run.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		fmt.Println("saved")
	}()
	wg.Wait()
}
```

Output:
```text
saved
```

A `time.Sleep` in `main` would seem to help, but it only makes the error rarer. Never use sleeping to wait for another goroutine.

### Key points

- `go f()` starts a function that runs independently, and nobody waits for it by itself.
- When `main` returns, the program ends, whatever other goroutines are doing.
- Call `wg.Add` before `go` and `defer wg.Done()` inside, or use `wg.Go`.
- Know for each goroutine when it ends and who waits for it.

### Questions

Question: What is the difference between a goroutine and a thread?
Answer: A thread belongs to the operating system and has a large stack and a costly switch. A goroutine belongs to the Go runtime, starts with a few kilobytes of stack, and many of them share a few threads. So you can have very many that wait.

Question: Why must wg.Add be called before the go statement?
Answer: If it is called inside the goroutine, Wait may run first, see a counter of zero and return before the work has even started. Calling Add before go makes sure that the counter already includes the new goroutine.

Question: What is the difference between concurrency and parallelism?
Answer: Concurrency means that several tasks are in progress and can be interleaved, also on one processor. Parallelism means that they run at the same instant on several processors. Goroutines give you concurrency, and the runtime uses the available processors for parallelism.

Question: What happens to the program when one goroutine panics?
Answer: If that goroutine does not recover, the whole program ends with a stack trace. A recover in the goroutine that started it does not help, because each goroutine unwinds only its own stack.

## Channels
Goroutines must pass results and signals to each other. A **channel** is a typed pipe: one goroutine sends a value into it, and another receives it.

```go
package main

import "fmt"

func main() {
	messages := make(chan string)

	go func() {
		messages <- "ready"
		messages <- "steady"
		close(messages)
	}()

	first := <-messages
	fmt.Println(first)
	for message := range messages {
		fmt.Println(message)
	}
}
```

Output:
```text
ready
steady
```

`messages <- "ready"` sends, and `<-messages` receives. `make(chan string)` creates an **unbuffered** channel. On it, sender and receiver must meet: a send waits until somebody receives, and a receive waits until somebody sends. So a channel does two things at once: it passes a value, and it makes two goroutines wait for each other.

### Closing

`close` says "no more values will come". A `range` over the channel then ends after the last value. Without the `close`, the loop above would wait forever.

- A receive from a closed channel returns at once with the zero value. `value, ok := <-ch` tells the difference: `ok` is false when the channel is closed and empty.
- A **send** on a closed channel panics, and so does closing it twice.

So only the sending side closes, and only when it is sure that nobody sends any more. With several senders, one goroutine waits for all of them and then closes. You need to close only if a receiver waits for the end. An unused open channel is simply cleaned up like other memory.

### Buffered channels

`make(chan int, 3)` creates a channel with room for three values. A send waits only when the buffer is full, and a receive waits only when it is empty.

```go
package main

import "fmt"

func main() {
	queue := make(chan int, 3)
	queue <- 1
	queue <- 2
	fmt.Println(len(queue), cap(queue))
	close(queue)
	for n := range queue {
		fmt.Print(n, " ")
	}
	fmt.Println()
}
```

Output:
```text
2 3
1 2 
```

Without a buffer, the first send would wait forever here, since nobody receives. A buffer smooths short bursts. It does not cure a receiver that is too slow: it only fills up later. Choose a size for a reason that you can state, such as "one place for each result".

### What blocks and what panics

| Operation | nil channel | open channel | closed channel |
|---|---|---|---|
| send | waits forever | waits for a receiver or room | panics |
| receive | waits forever | waits for a value | zero value at once, `ok` false |
| close | panics | works | panics |

This table is a classic interview question. The first column looks useless, but it helps with `select`, as you will see.

### Direction in the type

A function should say what it does with a channel. `chan<- int` can only be sent to, and `<-chan int` can only be received from. The compiler checks it.

```go
package main

import "fmt"

func produce(limit int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for n := 1; n <= limit; n++ {
			out <- n
		}
	}()
	return out
}

func sum(in <-chan int) int {
	total := 0
	for n := range in {
		total += n
	}
	return total
}

func main() {
	fmt.Println(sum(produce(4)))
}
```

Output:
```text
10
```

The function that creates the channel also starts the sender and closes the channel. That is a good pattern, because the owner is clear.

### Deadlock

If all goroutines wait and none can go on, the runtime stops the program:

```text
fatal error: all goroutines are asleep - deadlock!

goroutine 1 [chan receive]:
main.main()
```

The text in brackets says what each goroutine is waiting for. The usual causes are a missing `close`, a send without a receiver, or a `Wait` before the results are read. In a server you will not see this message, because some goroutine is always active. There, the stuck ones just pile up.

### Exercise

Three goroutines each send one result to a channel. Collect the sum of `1`, `2` and `3` with `range`, and close the channel at the right moment.

### Solution

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	results := make(chan int)
	var wg sync.WaitGroup
	for n := range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results <- n + 1
		}()
	}
	go func() {
		wg.Wait()
		close(results)
	}()

	total := 0
	for value := range results {
		total += value
	}
	fmt.Println(total)
}
```

Output:
```text
6
```

The waiting and closing happens in a goroutine of its own. If `main` called `wg.Wait()` before the loop, the senders would wait for a receiver and `main` would wait for the senders, which is a deadlock.

### Key points

- An unbuffered channel makes sender and receiver meet, and a buffered one waits only when full or empty.
- The sending side closes, and closing tells receivers that no more values come.
- Sending on a closed channel panics, and a nil channel waits forever.
- Use `<-chan` and `chan<-` in signatures to show the direction.

### Questions

Question: Who should close a channel, and what does closing it tell the receiver?
Answer: The sending side, once it will send nothing more, because sending on a closed channel panics. Closing tells the receiver that no more values will come, so a range loop ends after the remaining values.

Question: What is the difference between a buffered and an unbuffered channel?
Answer: On an unbuffered channel, a send completes only when a receiver takes the value, so both sides meet. A buffered channel stores values up to its capacity, so a sender waits only when it is full. The unbuffered one gives a stronger guarantee about timing.

Question: What happens when you receive from a closed channel?
Answer: You get the values that are still in the buffer. After that, each receive returns the zero value at once. The two result form, `v, ok := <-ch`, gives ok false in that case.

Question: Your program ends with "all goroutines are asleep - deadlock!". How do you look for the cause?
Answer: Read the stack traces below the message. They show the line where each goroutine waits and whether it waits to send, to receive or on a lock. Typical causes are a missing close, a send that nobody receives, or waiting for goroutines before their results are read.

## Select and timeouts
A goroutine often waits for more than one thing: a result or a timeout, new work or the order to stop. `select` waits on several channel operations and runs the first one that is ready.

```go
package main

import (
	"fmt"
	"time"
)

func slow(answer string, delay time.Duration) <-chan string {
	out := make(chan string, 1)
	go func() {
		time.Sleep(delay)
		out <- answer
	}()
	return out
}

func main() {
	for _, delay := range []time.Duration{0, time.Second} {
		select {
		case answer := <-slow("ink", delay):
			fmt.Println("got", answer)
		case <-time.After(100 * time.Millisecond):
			fmt.Println("too slow")
		}
	}
}
```

Output:
```text
got ink
too slow
```

It looks like a `switch`, but each case is a send or a receive. `time.After` returns a channel that delivers a value after the given time.

Note the buffer of one in `slow`. After the timeout, nobody receives the answer any more. With an unbuffered channel, the goroutine would wait forever at its send. That is a **goroutine leak**. The buffer lets it finish.

### The rules

1. If no case is ready, `select` waits.
2. If one is ready, it runs.
3. If several are ready, one is chosen at **random**, so do not rely on the order of the cases.
4. With a `default` case, `select` never waits: it runs `default` when nothing else is ready.

`default` makes an attempt without waiting, for example "put it in the queue, or drop it if the queue is full":

```go
package main

import "fmt"

func offer(queue chan<- string, item string) bool {
	select {
	case queue <- item:
		return true
	default:
		return false
	}
}

func main() {
	queue := make(chan string, 1)
	fmt.Println(offer(queue, "a"), offer(queue, "b"))
}
```

Output:
```text
true false
```

Do not put a `select` with an empty `default` in a loop. It spins and uses a whole processor while it waits for nothing.

### The worker loop

Most long-running goroutines have this shape: a loop with a `select` that handles work, periodic tasks and the signal to stop.

```go
package main

import (
	"fmt"
	"time"
)

func worker(jobs <-chan string, stop <-chan struct{}, done chan<- int) {
	ticker := time.NewTicker(time.Hour)
	defer ticker.Stop()
	handled := 0
	for {
		select {
		case job := <-jobs:
			handled++
			fmt.Println("did", job)
		case <-ticker.C:
			fmt.Println("still alive")
		case <-stop:
			done <- handled
			return
		}
	}
}

func main() {
	jobs, stop, done := make(chan string), make(chan struct{}), make(chan int)
	go worker(jobs, stop, done)
	jobs <- "mail"
	jobs <- "print"
	close(stop)
	fmt.Println(<-done)
}
```

Output:
```text
did mail
did print
2
```

`stop` is a channel of `struct{}`, which carries no data, only the signal. Closing it reaches **every** goroutine that waits on it, while a single send reaches only one. A `time.Ticker` sends a value at regular intervals until it is stopped. The next lesson replaces the `stop` channel by a context, which does the same in a standard way.

### Turn a case off with nil

A nil channel waits forever, so a case on it is never chosen. You can use that to switch a case off. When you merge two channels and one is closed, its case would be ready all the time with zero values. Set the variable to nil:

```go
package main

import "fmt"

func merge(a, b <-chan int) int {
	total := 0
	for a != nil || b != nil {
		select {
		case n, ok := <-a:
			if !ok {
				a = nil
				continue
			}
			total += n
		case n, ok := <-b:
			if !ok {
				b = nil
				continue
			}
			total += n
		}
	}
	return total
}

func filled(values ...int) <-chan int {
	out := make(chan int, len(values))
	for _, value := range values {
		out <- value
	}
	close(out)
	return out
}

func main() {
	fmt.Println(merge(filled(1, 2), filled(10)))
}
```

Output:
```text
13
```

### Exercise

Write `firstOf(sources ...<-chan string) string`, which returns the first value that arrives from any of them, for any number of sources. Make sure that no goroutine is left waiting. (`select` needs a fixed number of cases, so another idea is needed.)

### Solution

```go
package main

import "fmt"

func firstOf(sources ...<-chan string) string {
	found := make(chan string, len(sources))
	for _, source := range sources {
		go func() { found <- <-source }()
	}
	return <-found
}

func main() {
	fast := make(chan string, 1)
	fast <- "from the cache"
	slow := make(chan string)
	fmt.Println(firstOf(slow, fast))
	close(slow)
}
```

Output:
```text
from the cache
```

`found <- <-source` receives a value and sends it on. The buffer has room for every source, so late ones do not wait at the send. They still wait for their source, so each source must deliver or be closed at some time. With real calls, you also cancel the slower ones, which is the job of a context.

### Key points

- `select` waits for several channel operations and picks one ready case at random.
- `time.After` in a case gives a timeout, and `default` makes the attempt without waiting.
- Closing a signal channel reaches all goroutines that wait on it.
- Give a result channel a buffer when the receiver may leave early, or the sender leaks.

### Questions

Question: What does select do when several cases are ready?
Answer: It chooses one of them at random. So one busy channel cannot starve the others, and you must not rely on the order in the source. If one case has priority, check it first in a separate select with default.

Question: How can a timeout with select leak a goroutine?
Answer: After the timeout the function returns, and nobody receives from the result channel. If it has no buffer, the sending goroutine waits forever. A buffer of one lets it finish, and cancelling the work with a context is better still.

Question: How do you tell many goroutines to stop at once?
Answer: Close a channel that all of them watch in their select. A receive from a closed channel returns at once for everyone. In practice you use a context, whose Done channel works in exactly this way.

## Context
A user closes the browser while the server is still collecting data for the page. The database query, the two calls to other services and the goroutines behind them all work for nobody. A **context** carries the message "stop" through all these layers, together with a deadline.

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

func query(ctx context.Context, delay time.Duration) (string, error) {
	select {
	case <-time.After(delay): // stands for a slow database
		return "rows", nil
	case <-ctx.Done():
		return "", ctx.Err()
	}
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Millisecond)
	defer cancel()

	fmt.Println(query(ctx, time.Millisecond))
	_, err := query(ctx, time.Minute)
	fmt.Println(err, errors.Is(err, context.DeadlineExceeded))
}
```

Output:
```text
rows <nil>
context deadline exceeded true
```

`ctx.Done()` is a channel that is closed when the context ends. `ctx.Err()` then says why: `context.DeadlineExceeded` or `context.Canceled`.

### Contexts form a tree

You begin with `context.Background()`, usually in `main`, and derive others from it.

| Function | Ends when |
|---|---|
| `context.WithCancel(parent)` | you call `cancel` |
| `context.WithTimeout(parent, d)` | after the time `d`, or on `cancel` |
| `context.WithDeadline(parent, t)` | at the time `t`, or on `cancel` |
| `context.WithValue(parent, key, v)` | with the parent, and it carries a value |
| `signal.NotifyContext(parent, sig...)` | when the program receives a signal |

A child ends when its parent ends. It can only end **earlier** than the parent: a child with ten seconds under a parent with two seconds has two seconds. Cancelling a child does not touch the parent.

Always call the `cancel` function, normally with `defer`, even if the work is already done. It frees the timer and the link to the parent. `go vet` reports a lost one.

### Cancelling is a request

A context does not stop anything by force. It closes a channel, and the code must look. Functions of the standard library do, if you pass the context: `http.NewRequestWithContext`, `db.QueryContext`, `exec.CommandContext`. In your own loops, check it:

```go
package main

import (
	"context"
	"fmt"
)

func process(ctx context.Context, items []int) (int, error) {
	done := 0
	for _, item := range items {
		if err := ctx.Err(); err != nil {
			return done, err
		}
		done += item // stands for real work
	}
	return done, nil
}

func main() {
	ctx, cancel := context.WithCancel(context.Background())
	fmt.Println(process(ctx, []int{1, 2, 3}))
	cancel()
	fmt.Println(process(ctx, []int{1, 2, 3}))
}
```

Output:
```text
6 <nil>
0 context canceled
```

Every send and receive that may wait belongs in a `select` with `<-ctx.Done()`.

### The reason

`context.WithCancelCause` lets you give an error when you cancel, and `context.Cause(ctx)` reads it. It helps when a log says only "context canceled" and nobody knows who did it.

### Values

A context can carry data that belongs to one request, such as a request id for the logs or the user who is logged in. The key should have a private type of its own, so that no other package uses the same key by accident.

```go
package main

import (
	"context"
	"fmt"
)

type requestIDKey struct{}

func WithRequestID(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, requestIDKey{}, id)
}

func RequestID(ctx context.Context) string {
	id, ok := ctx.Value(requestIDKey{}).(string)
	if !ok {
		return "unknown"
	}
	return id
}

func main() {
	ctx := WithRequestID(context.Background(), "r-17")
	fmt.Println(RequestID(ctx), RequestID(context.Background()))
}
```

Output:
```text
r-17 unknown
```

Do not pass normal arguments this way. A function that needs a database or a user id should have a parameter for it. Values in a context are invisible in the signature, and a missing one shows up only at run time.

### The rules in short

- The context is the first parameter and is named `ctx`.
- Do not store it in a struct. It belongs to one call.
- Never pass `nil`. Use `context.TODO()` where you do not know yet which one to use.
- If work must go on after the request ends, such as writing an audit record, use `context.WithoutCancel(ctx)`. It keeps the values and drops the cancellation. Give it a timeout of its own.

### Exercise

Write `retry(ctx, attempts, pause, work)`, which calls `work(ctx) error` until it succeeds. It waits `pause` between attempts and stops at once when the context ends. It returns the last error, or the error of the context.

### Solution

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

func retry(ctx context.Context, attempts int, pause time.Duration,
	work func(context.Context) error) error {
	var err error
	for attempt := range attempts {
		if attempt > 0 {
			select {
			case <-time.After(pause):
			case <-ctx.Done():
				return ctx.Err()
			}
		}
		if err = work(ctx); err == nil {
			return nil
		}
	}
	return err
}

func main() {
	calls := 0
	work := func(context.Context) error {
		calls++
		if calls < 3 {
			return errors.New("busy")
		}
		return nil
	}
	err := retry(context.Background(), 5, time.Millisecond, work)
	fmt.Println(calls, err)
}
```

Output:
```text
3 <nil>
```

A plain `time.Sleep(pause)` would ignore a cancelled context. In production, let the pause grow with each attempt and add a random part, so that many clients do not return at the same moment.

### Key points

- A context carries cancellation, a deadline and request data through all layers of a call.
- A child context ends with its parent or earlier, never later.
- Cancelling only closes a channel, so your code must check `ctx.Done()` or `ctx.Err()`.
- Pass `ctx` as the first parameter, call `cancel` with `defer`, and keep normal arguments out of it.

### Questions

Question: You cancel a context, but the goroutine keeps running. What is the likely reason?
Answer: Cancelling only closes the Done channel as a signal. The goroutine must check it, for example with select beside each blocking step, or pass the context to calls that respect it.

Question: Why must you call the cancel function even after the work is finished?
Answer: The context keeps a timer and is registered with its parent until it is cancelled or its time runs out. Calling cancel frees both at once. With defer you cannot forget it, and calling it twice does no harm.

Question: What belongs in a context value and what does not?
Answer: Data that belongs to the request and crosses many layers, such as a request id or trace data. Dependencies and normal parameters do not belong there, because they become invisible in the signature and are not checked by the compiler.

Question: A parent context has a timeout of 2 seconds. You derive a child with 10 seconds. When does the child end?
Answer: After 2 seconds at the latest, because a child always ends with its parent. A derived context can only shorten the time.

## Mutex, sync and atomic
Channels are good for passing work. But often several goroutines just need to read and change one thing: a counter, a cache, a set of connections. Look at what happens without protection. `count++` consists of three steps: read, add, write. If two goroutines read 7 at the same time, both write 8, and one count is lost.

A **mutex** (short for mutual exclusion) lets only one goroutine at a time into a piece of code.

```go
package main

import (
	"fmt"
	"sync"
)

type Visits struct {
	mu     sync.Mutex // guards counts
	counts map[string]int
}

func NewVisits() *Visits {
	return &Visits{counts: map[string]int{}}
}

func (v *Visits) Add(page string) {
	v.mu.Lock()
	defer v.mu.Unlock()
	v.counts[page]++
}

func (v *Visits) Get(page string) int {
	v.mu.Lock()
	defer v.mu.Unlock()
	return v.counts[page]
}

func main() {
	visits := NewVisits()
	var wg sync.WaitGroup
	for range 500 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			visits.Add("home")
		}()
	}
	wg.Wait()
	fmt.Println(visits.Get("home"))
}
```

Output:
```text
500
```

`Lock` waits until the mutex is free and takes it. `Unlock` gives it back. Some rules make this reliable:

- Put the mutex next to the data that it guards, and say so in a comment.
- Lock for **reading** too. A read during a write is also a data race.
- Hold the lock for a short time. Do not make a network call while you hold it, because everybody waits.
- Never copy a struct with a mutex. Use pointer receivers. `go vet` finds copies.
- A Go mutex cannot be locked twice by the same goroutine. If a method that holds the lock calls another method that locks, the program stands still. Split the inner part into a private function that expects the lock to be held.
- Do not return the inner map or slice. The caller would use it without the lock. Return a copy.

### RWMutex

`sync.RWMutex` allows many readers at once or one writer. Readers use `RLock` and `RUnlock`. It has a higher cost of its own, so it pays only when reads are much more frequent than writes **and** each read takes some time. For a short map lookup, a plain mutex is often just as fast. Measure before you change.

### Atomic values

For one number or one flag, the package `sync/atomic` has types whose operations cannot be interrupted:

```go
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
)

func main() {
	var requests atomic.Int64
	var ready atomic.Bool
	ready.Store(true)

	var wg sync.WaitGroup
	for range 1000 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			requests.Add(1)
		}()
	}
	wg.Wait()
	fmt.Println(requests.Load(), ready.Load())
}
```

Output:
```text
1000 true
```

`atomic.Pointer[T]` holds a pointer that can be exchanged as a whole. That fits settings that are read constantly and replaced now and then: build a new struct, then `Store` it. Two atomic variables together are **not** one atomic step. If two values must fit each other, use a mutex.

### Once and friends

| Tool | Use |
|---|---|
| `sync.Once` | run a setup exactly once, however many goroutines ask |
| `sync.OnceValue(f)` | the same with a result, which is remembered |
| `sync.Map` | a map for special cases: keys written once and read often, or separate keys per goroutine |
| `sync.Pool` | keeps used objects for reuse, to save allocations |
| `sync.Cond` | wait for a condition; rare, since channels usually read better |

```go
package main

import (
	"fmt"
	"sync"
)

var settings = sync.OnceValue(func() string {
	fmt.Println("loading")
	return "blue"
})

func main() {
	fmt.Println(settings(), settings())
}
```

Output:
```text
loading
blue blue
```

### Channel or mutex?

Ask what you want to express. Passing **ownership** of a value, handing out work, or sending a signal: use a channel. **Protecting** the state of an object: use a mutex. A cache behind a channel and a goroutine is longer and slower than one with a mutex. Neither tool is more "Go" than the other.

### Exercise

Two transfers run at the same time: one from account A to B, the other from B to A. `transfer(from, to *Account, amount int)` locks `from.mu`, then `to.mu`. Sometimes the program hangs. Why, and how do you prevent it?

### Solution

The first transfer holds the lock of A and waits for B. The second holds B and waits for A. Neither can go on. This is a **deadlock**. Always take several locks in the same order, for example by account number:

```go
package main

import (
	"fmt"
	"sync"
)

type Account struct {
	ID      int
	mu      sync.Mutex
	Balance int
}

func transfer(from, to *Account, amount int) {
	first, second := from, to
	if second.ID < first.ID {
		first, second = second, first
	}
	first.mu.Lock()
	defer first.mu.Unlock()
	second.mu.Lock()
	defer second.mu.Unlock()
	from.Balance -= amount
	to.Balance += amount
}

func main() {
	a, b := &Account{ID: 1, Balance: 100}, &Account{ID: 2, Balance: 100}
	var wg sync.WaitGroup
	for range 200 {
		wg.Add(2)
		go func() { defer wg.Done(); transfer(a, b, 1) }()
		go func() { defer wg.Done(); transfer(b, a, 1) }()
	}
	wg.Wait()
	fmt.Println(a.Balance, b.Balance)
}
```

Output:
```text
100 100
```

One problem is left: a transfer from an account to itself would lock the same mutex twice and hang. Refuse it at the start.

### Key points

- A mutex lets one goroutine at a time use the data it guards, for reads as well as writes.
- Keep the lock near the data, hold it briefly, and never copy it.
- `sync/atomic` fits single counters, flags and pointers.
- Use channels to pass work and signals, and a mutex to protect state.
- Take several locks always in the same order.

### Questions

Question: When do you use a mutex and when a channel?
Answer: A mutex protects shared state that several goroutines read and change, such as a cache or a counter in a struct. A channel passes values or signals from one goroutine to another, such as jobs or results. Choose the one that makes the code simpler to explain.

Question: Is a read without a lock safe if only one goroutine writes?
Answer: No. A read at the same time as a write is a data race, and the result is undefined. For a map, the program may even crash. Reads need the lock too, or an atomic value.

Question: When does RWMutex help?
Answer: When reads are far more frequent than writes and hold the lock long enough that readers would really wait for each other. For very short critical sections, its extra bookkeeping can make it slower than a plain mutex.

Question: How do you prevent deadlocks with several mutexes?
Answer: Always lock them in one fixed order, for example by id. Hold locks for a short time, do not call unknown code while holding one, and avoid needing two locks at all when one can guard both values.

## Patterns: worker pools, pipelines and limits
A few shapes appear in nearly every concurrent Go program. Once you know them, you recognize them in other people's code and need not invent your own.

### A limit on work at the same time

Starting one goroutine for each of 50,000 files opens 50,000 files. The system refuses at some point. You need a limit. The shortest way is a buffered channel used as a counter, called a **semaphore**:

```go
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

func main() {
	var wg sync.WaitGroup
	var running, highest atomic.Int64
	slots := make(chan struct{}, 3)

	for range 12 {
		wg.Add(1)
		slots <- struct{}{} // waits while three are running
		go func() {
			defer wg.Done()
			defer func() { <-slots }()
			now := running.Add(1)
			for old := highest.Load(); now > old; old = highest.Load() {
				if highest.CompareAndSwap(old, now) {
					break
				}
			}
			time.Sleep(time.Millisecond)
			running.Add(-1)
		}()
	}
	wg.Wait()
	fmt.Println("never more than 3:", highest.Load() <= 3)
}
```

Output:
```text
never more than 3: true
```

A send takes a slot, and a receive gives it back. The counting with `highest` is there only to prove the limit.

### A worker pool

Here a fixed number of goroutines take jobs from one channel. It fits long streams of small jobs.

```go
package main

import (
	"fmt"
	"slices"
	"sync"
)

type Result struct {
	Job, Square int
}

func squares(numbers []int, workers int) []Result {
	jobs := make(chan int)
	results := make(chan Result)

	var wg sync.WaitGroup
	for range workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for n := range jobs {
				results <- Result{Job: n, Square: n * n}
			}
		}()
	}
	go func() {
		for _, n := range numbers {
			jobs <- n
		}
		close(jobs)
		wg.Wait()
		close(results)
	}()

	var all []Result
	for result := range results {
		all = append(all, result)
	}
	slices.SortFunc(all, func(a, b Result) int { return a.Job - b.Job })
	return all
}

func main() {
	fmt.Println(squares([]int{1, 2, 3, 4}, 2))
}
```

Output:
```text
[{1 1} {2 4} {3 9} {4 16}]
```

Follow the end of it, since that is where mistakes happen. After the last job, `jobs` is closed, so the loops of the workers end. When all workers are done, `results` is closed, so the loop in the caller ends. The results arrive in any order, therefore each carries its job, and they are sorted at the end.

How many workers? For calculations, about `runtime.GOMAXPROCS(0)`, the number of processors in use. For work that waits for a network, as many as the other side can bear.

### Stop at the first error

With real work, one failure should stop the rest. The module `golang.org/x/sync/errgroup` from the Go project is the usual tool:

```go
import "golang.org/x/sync/errgroup"

func loadAll(ctx context.Context, urls []string) ([]string, error) {
	pages := make([]string, len(urls))
	group, ctx := errgroup.WithContext(ctx)
	group.SetLimit(8)
	for i, url := range urls {
		group.Go(func() error {
			page, err := load(ctx, url)
			pages[i] = page
			return err
		})
	}
	if err := group.Wait(); err != nil {
		return nil, err
	}
	return pages, nil
}
```

It combines a WaitGroup, a limit, the first error and a context that is cancelled when that error occurs. For most programs, it replaces a pool that you wrote yourself.

### Pipelines

A **pipeline** is a chain of steps connected by channels, each running in its own goroutine. Every step must be able to stop early, or it leaks when the last step gives up:

```go
package main

import (
	"context"
	"fmt"
)

func generate(ctx context.Context) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for n := 1; ; n++ {
			select {
			case out <- n:
			case <-ctx.Done():
				return
			}
		}
	}()
	return out
}

func double(ctx context.Context, in <-chan int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for n := range in {
			select {
			case out <- n * 2:
			case <-ctx.Done():
				return
			}
		}
	}()
	return out
}

func main() {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	for n := range double(ctx, generate(ctx)) {
		fmt.Print(n, " ")
		if n == 8 {
			break
		}
	}
	fmt.Println()
}
```

Output:
```text
2 4 6 8 
```

After the `break`, `cancel` ends both goroutines. Pipelines are elegant and slower than a loop when each step is tiny, since every value costs two channel operations. Use them when the steps really wait for different things.

### Start simple

Write the program without goroutines first. Then find the place that waits, and add concurrency there. Keep it inside one function, so callers see a normal function that returns when everything is finished.

### Exercise

Many goroutines ask a cache for the same missing key at the same moment, and all of them run the expensive query. Describe a solution with the tools you know.

### Solution

Keep, for each key that is being loaded, one entry with a `done` channel, a value and an error, in a map guarded by a mutex. The first goroutine creates the entry, releases the lock, runs the query, stores the result and closes `done`. All others find the entry, release the lock and wait for `<-entry.done`. Closing the channel wakes them all. Afterwards the entry is removed. The module `golang.org/x/sync/singleflight` does exactly this, and in production you would use it.

### Key points

- Limit work at the same time with a semaphore channel, a worker pool or `errgroup.SetLimit`.
- Close the jobs channel when the work is handed out, and the results channel when all workers are done.
- Every goroutine in a pipeline needs a way to stop early, usually `ctx.Done()`.
- Hide concurrency inside a function that returns when everything has finished.

### Questions

Question: How do you limit the number of goroutines that call another service?
Answer: Use a buffered channel as a semaphore, a pool with a fixed number of workers, or errgroup with SetLimit. All of them let only n calls run at once. The limit should follow from what the other service can handle.

Question: In a worker pool, who closes which channel?
Answer: The producer closes the jobs channel after the last job, which ends the loops of the workers. After all workers have finished, seen by a WaitGroup, one goroutine closes the results channel, which ends the loop of the collector.

Question: What does errgroup add to a WaitGroup?
Answer: Its functions return errors. Wait gives the first one, and the context of the group is cancelled when it occurs, so the other goroutines can stop. It can also limit how many run at the same time.

Question: When does adding goroutines make a program slower?
Answer: When the work is pure calculation and more goroutines run than there are processors, when each piece of work is so small that starting and communicating costs more than the work, or when all of them wait for the same lock.
