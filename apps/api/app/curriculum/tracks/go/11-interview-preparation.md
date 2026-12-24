---
title: Interview preparation
level: advanced
---

## Core questions and how to answer them
A Go interview usually mixes three things: questions about how the language works, reading or writing a piece of code, and a talk about concurrency and services. The language is small, so interviewers go deep. "What is a slice?" is not a beginner's question. It is an invitation to show how much you know about memory.

### The shape of a good answer

1. **Answer in one sentence.** "A slice is a small value with a pointer to an array, a length and a capacity."
2. **Give the consequence.** "So a copy shares the items, and an append may or may not write into the same array."
3. **Say what you do about it.** "I clone a slice before I store it, and I always assign the result of append."

The third step shows experience. Stop there and let the interviewer ask on.

### The topics that nearly always come up

| Topic | What to be able to explain |
|---|---|
| Slices | pointer, length, capacity, append, sharing |
| Maps | comma ok, nil map, random order, not safe for concurrent use |
| Interfaces | satisfied without a declaration, type and value, the nil trap |
| Methods | pointer and value receivers, method sets |
| Errors | wrapping with `%w`, `errors.Is`, `errors.As`, when to panic |
| `defer` | order, arguments evaluated at once, named results |
| Goroutines | cheap, G-M-P, leaks, who waits for them |
| Channels | buffered or not, closing, nil and closed behavior |
| `select`, context | timeouts, cancellation, passing it on |
| Races | happens before, `-race`, mutex or channel |
| Memory | stack and heap, escape analysis, `GOGC`, `GOMEMLIMIT` |
| Tools | `go test`, benchmarks, pprof, modules |

Take each line and speak about it for one minute without notes. Where you get stuck, go back to the lesson.

### Compare Go with what you know

You will be asked why you like Go, or how it differs from Java, Python or Node. A good answer names both sides.

- **For it:** fast builds, one file to deliver, simple language, strong standard library, cheap concurrency, one format for all code.
- **Against it:** error handling is repetitive, no union types, a small type system, a nil pointer can still crash, and data races are possible.

Say also where you would choose something else: a page with much interaction in the browser, data science, or a system without a garbage collector.

### Small code with a point

A favorite task is a short program: "What does it print?" Practice saying the reason, not only the result.

```go
package main

import "fmt"

type Point struct{ X int }

func change(items []int, table map[string]int, point Point, ref *Point) {
	items[0] = 100
	items = append(items, 9)
	table["new"] = 1
	point.X = 100
	ref.X = 100
}

func main() {
	items, table := []int{1, 2}, map[string]int{}
	point, other := Point{1}, Point{1}
	change(items, table, point, &other)
	fmt.Println(items, table, point, other)
}
```

Output:
```text
[100 2] map[new:1] {1} {100}
```

Everything was passed by value. The slice head was copied, so `items[0]` is shared, but the longer slice stays inside the function. The map value refers to the same table. The struct was copied completely. The pointer was copied, and it still points to `other`.

This one example answers "does Go pass by reference?" better than any definition.

### Words that interviewers listen for

Use the exact terms, and only if you can explain them: method set, zero value, shadowing, comma ok, sentinel error, happens before, escape analysis, preemption, minimal version selection. If you do not know something, say so, and say how you would find out: "I am not sure, I would look at it with `-gcflags=-m`." That is a good answer.

### Key points

- Give the point, the consequence and what you do about it.
- Go deep on a few topics: slices, interfaces, errors, channels, context and races.
- Everything is passed by value, and some values contain pointers.
- Know the weak sides of Go as well as its strengths.

### Questions

Question: Why does Go have no exceptions?
Answer: Its designers wanted failures to be visible in the normal flow. A function returns an error, and the caller decides at once. That makes code longer but leaves no hidden exits. Panic exists for bugs and impossible states, and it is not meant for expected failures.

Question: What is the difference between make and new?
Answer: new(T) gives a pointer to a zero value of any type. make works only for slices, maps and channels and returns a ready value, not a pointer. For structs, most people write &T{} in place of new.

Question: Is Go object-oriented?
Answer: It has types with methods, and interfaces give polymorphism, but there are no classes and no inheritance. Code is reused by embedding and composition. An interface is satisfied by having the methods, so types stay independent of each other.

Question: What does `struct{}` cost, and where do you use it?
Answer: It takes no memory. It is used where only the presence counts: as the value type of a map that serves as a set, and for channels that carry a signal and no data.

Question: What is the zero value good for in API design?
Answer: If a type works without setup, users need no constructor and cannot forget it. sync.Mutex and bytes.Buffer are examples. For option structs, the zero value of each field should mean the default.

## Tricky code and live tasks
Read each program, decide what it does, and only then look at the answer. All of them are based on questions that are asked again and again.

### Six small traps

```go
package main

import (
	"errors"
	"fmt"
	"os"
)

type Custom struct{}

func (*Custom) Error() string { return "custom" }

func mayFail(fail bool) error {
	var err *Custom
	if fail {
		err = &Custom{}
	}
	return err
}

func named() (result int) {
	defer func() { result *= 2 }()
	return 5
}

func main() {
	fmt.Println(mayFail(false) == nil) // 1

	fmt.Println(named()) // 2

	a := []int{1, 2, 3}
	b := a[:1]
	b = append(b, 50)
	fmt.Println(a) // 3

	var m map[string][]int
	fmt.Println(len(m["x"]), m == nil) // 4

	err := fmt.Errorf("open config: %w", os.ErrNotExist)
	fmt.Println(err == os.ErrNotExist, errors.Is(err, os.ErrNotExist)) // 5

	text := "né"
	fmt.Println(len(text), text[1]) // 6
}
```

Output:
```text
false
10
[1 50 3]
0 true
false true
3 195
```

1. The interface holds the type `*Custom` with a nil pointer, so it is not nil.
2. `return 5` sets `result` to 5, then the deferred function doubles it.
3. `b` has capacity 3, so the append writes into the array of `a`.
4. Reading a nil map is allowed and gives the zero value, a nil slice of length 0.
5. The wrapped error is another value, and `errors.Is` looks inside.
6. `é` takes two bytes, so the length is 3, and index 1 is the first of the two.

### Print in turn with two goroutines

*"Two goroutines print the numbers 1 to 6 in order. One prints the odd ones and the other the even ones."* This tests whether you can make goroutines wait for each other.

```go
package main

import (
	"fmt"
	"sync"
)

func printer(name string, first, last int, turn <-chan int, next chan<- int,
	wg *sync.WaitGroup) {
	defer wg.Done()
	for n := range turn {
		fmt.Print(name, n, " ")
		if n == last {
			close(next)
			return
		}
		next <- n + 1
	}
}

func main() {
	odd, even := make(chan int, 1), make(chan int, 1)
	var wg sync.WaitGroup
	wg.Add(2)
	go printer("odd", 1, 6, odd, even, &wg)
	go printer("even", 2, 6, even, odd, &wg)
	odd <- 1
	wg.Wait()
	fmt.Println()
}
```

Output:
```text
odd1 even2 odd3 even4 odd5 even6 
```

The number itself travels between the two channels, so only the one who holds it may print. The one who prints the last number closes the other channel, and that ends the other loop. Say aloud how the program ends, since interviewers look for exactly that.

### Write a cache with a time limit

*"Write a thread-safe cache whose entries expire."* Work in small steps and speak: the data, the lock, then expiry, then cleaning up.

```go
package main

import (
	"fmt"
	"sync"
	"time"
)

type entry[V any] struct {
	value   V
	expires time.Time
}

type Cache[K comparable, V any] struct {
	mu      sync.Mutex
	entries map[K]entry[V]
	ttl     time.Duration
	now     func() time.Time
}

func NewCache[K comparable, V any](ttl time.Duration) *Cache[K, V] {
	return &Cache[K, V]{entries: map[K]entry[V]{}, ttl: ttl, now: time.Now}
}

func (c *Cache[K, V]) Set(key K, value V) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.entries[key] = entry[V]{value: value, expires: c.now().Add(c.ttl)}
}

func (c *Cache[K, V]) Get(key K) (V, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	found, ok := c.entries[key]
	if !ok || !c.now().Before(found.expires) {
		delete(c.entries, key)
		var zero V
		return zero, false
	}
	return found.value, true
}

func main() {
	clock := time.Unix(0, 0)
	cache := NewCache[string, int](time.Minute)
	cache.now = func() time.Time { return clock }
	cache.Set("ink", 4)
	fmt.Println(cache.Get("ink"))
	clock = clock.Add(time.Minute)
	fmt.Println(cache.Get("ink"))
}
```

Output:
```text
4 true
0 false
```

Then name the weak points before you are asked. Entries that nobody reads again are never removed, so a periodic cleaning is needed, with a way to stop it. The size has no limit. Many goroutines share one lock, and if that is a problem, split the map into parts with a lock each. A `RWMutex` does not fit as it stands, since `Get` also deletes.

### Tasks to practice by hand

Write each of these in twenty minutes without help, then run it with `-race`:

- a function that calls ten addresses at once, with at most three running, and returns the first error
- a counter of words in a file that streams the file
- a middleware that limits requests per second
- a stack and a linked list with generics
- merging several channels into one

### Exercise

What is wrong with this function, and what do you say in the interview? `func total(items []int) int { sum := 0; for _, n := range items { go func() { sum += n }() }; return sum }`

### Solution

There are two faults. The function returns before the goroutines have finished, so the result is usually 0 or some part of the sum. And all of them change `sum` without protection, which is a data race. A WaitGroup repairs the first, and a mutex or an atomic value the second. But the best answer is a third point: adding numbers is so little work that goroutines make it slower. A plain loop is right. If the list were huge, split it into one part per processor, add each part into its own variable, and join the parts at the end.

### Key points

- Say why a program prints what it prints, in terms of copies, interfaces and capacity.
- For each concurrent program, explain how every goroutine ends.
- Build a live solution in steps, and name its limits yourself.
- Question whether concurrency is useful before you add it.

### Questions

Question: What does `defer` do with a named result?
Answer: The return statement first stores the value in the named result, then the deferred calls run, and they can still change it. So a function that returns 5 can give 10 to its caller. It is mainly used to add the error of a Close.

Question: How would you make a map safe for concurrent use?
Answer: Put it in a struct with a mutex and allow access only through methods that lock. For many reads and few writes, a RWMutex may help. sync.Map fits special patterns, such as keys that are written once and read often.

Question: How do you find out whether a channel is closed, without receiving from it?
Answer: You cannot, and you should not need it. A receive with two results tells you, but it may take a value. Design it so that one side owns the channel and closes it, or use a context as the signal.

Question: You start 1,000 goroutines, and each sends one result on an unbuffered channel. The receiver stops after the first error. What happens?
Answer: The others wait forever at their send and leak. Give the channel a buffer for all results, or let each goroutine select between the send and ctx.Done, and cancel the context when the receiver stops.

## Scenario questions with full answers
In the last part, the interviewer describes a situation. There is no single right answer. Show an order: first find out, then protect the users, then repair the cause, then prevent it. Answer each one aloud before you read on.

### Scenario 1: memory grows

*"The memory of our service grows by 50 MB per hour until it is restarted."*

First I separate the possible causes, since they look alike from outside. I check the number of goroutines. If it grows in the same way, goroutines leak, and the goroutine profile shows the line where they wait, often a send without a receiver or a call without a timeout. If it is stable, I take two heap profiles an hour apart and compare them: `go tool pprof -base old.out new.out` shows what was added. Typical findings are a map used as a cache without a limit, or small slices that hold large buffers. If the Go heap is stable too, the memory lies outside of it, for example in C code. Until the repair is ready, a restart at a quiet time is acceptable, as long as everybody knows that it is not the solution.

### Scenario 2: slow only under load

*"Requests take 20 milliseconds normally and 4 seconds at noon. The processors are at 30 percent."*

Idle processors and slow requests mean waiting. I look at the goroutine profile at noon. Many goroutines in `database/sql` point to a pool that is too small, or to connections that are held too long, and `db.Stats()` shows the number of waits. Many in `sync.(*Mutex).Lock` point to a contested lock, and the mutex profile names it. Many in the HTTP client point to a slow service behind us. The repair depends on the cause: shorter transactions, no network call under a lock, a timeout and a limit for the slow service. I would not just raise the pool, because the database may be the bottleneck, and more connections make it worse.

### Scenario 3: a crash once a week

*"About once a week, the service dies with `fatal error: concurrent map writes`."*

Two goroutines changed a map at the same time. The message contains the stacks of both, so I start there. This error cannot be recovered, so a middleware does not help. I add a mutex around **all** accesses to this map, reads included, or give the map to a type that locks. Then I write a test that uses it from many goroutines, and run all tests with `-race`, now and in every build. A crash once a week suggests that other races exist that give wrong results without a crash, so I look at what the race detector finds elsewhere.

### Scenario 4: design a worker

*"Users upload videos, and each takes minutes to convert. Design the part in Go."*

I would not do the work in the request. The handler stores the upload, writes a job to a durable queue, for example a table or a message system, and answers 202 with an address for the status. Separate worker processes take jobs. In each one, a fixed number of goroutines works, matched to the processors, since conversion needs calculation. Then I talk about failure, because that is the real subject. A worker may die in the middle, so a job is taken with a time limit and becomes free again. Therefore a job can run twice, and writing the result must be harmless when repeated. After a few failures, a job goes to a separate list for people to look at. On `SIGTERM`, a worker takes no new jobs and finishes or releases the current ones. I measure the length of the queue and the age of its oldest job.

### Scenario 5: review this change

*"A colleague adds an interface for every struct and a package `utils`. What do you write?"*

I begin with the reason and stay friendly. An interface with one implementation adds a step for the reader and hides nothing. We can add it later in the package that needs it, without touching the type. If the purpose was testing, I look at that case: perhaps one small interface at one border is enough. For `utils`, I suggest names by topic, such as `money` or `textcut`, because a package with a vague name collects unrelated code, and soon everybody imports it. If the team has a rule on this, I point to it. If not, I propose to discuss it once and write it down.

### Your own questions

- Which Go version do you use, and how do you keep dependencies current?
- Do tests run with `-race`?
- How do you find out why a service is slow in production?
- How large are your services, and who is called when one fails?

### Exercise

*"Our API calls three other services one after the other, and each takes 200 milliseconds. Make it faster."* Prepare an answer that covers the change, its risks and one measurement.

### Solution

If the three calls do not depend on each other, I run them at the same time with `errgroup.WithContext`, so the request takes about 200 instead of 600 milliseconds. The context comes from the request, with a timeout, say of 500 milliseconds, and the first error cancels the others. The risks: all three services now get their load at the same moment, and the slowest one decides the total, so rare slow answers hurt more. For a part of the page that is not essential, I would accept a missing result and log it, instead of failing everything. I compare the 50th and the 99th percentile of the request time before and after, since the average hides the slow cases. If the data changes rarely, a short cache may save more than all of this.

### Key points

- Separate the possible causes with one measurement each before you change anything.
- Idle processors with slow requests mean waiting: goroutine, block and mutex profiles show where.
- In designs, talk about failure, repeats, limits and shutdown, not only about the normal case.
- Measure before and after, and look at slow percentiles, not only at averages.

### Questions

Question: Why is a larger connection pool not always the answer to a slow database?
Answer: If the database is already at its limit, more connections add work and make every query slower. First find out why connections are held long: slow queries, long transactions or leaks. Then set the pool to what the database handles well.

Question: How do you roll out a risky change to a Go service?
Answer: Behind a flag or to a small share of the traffic first, with metrics for errors and response time next to the old version. Keep the old version ready. Make changes to the database in steps that both versions can work with, so going back stays possible.

Question: What do you do when a dependency of your service is down?
Answer: Short timeouts, so requests do not pile up. A few retries with growing pauses for calls that are safe to repeat. A circuit breaker, so we stop calling for a while. And a reduced answer where possible, for example cached data. The rest of the service must keep working.

Question: How do you decide between one service and several?
Answer: I start with one program with clear packages. I split only for a real reason: another team, a very different load, or separate releases. Each split adds network errors, versions and operations. Clear package borders make a later split easy.
