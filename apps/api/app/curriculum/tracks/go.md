---
title: Go
group: languages
summary: Write simple, explicit Go, then learn how slices, interfaces, goroutines and the runtime behave.
aliases: Golang, Go lang
---

# Basic

## Zero values and short declarations
Every Go variable has a value from the start. If you do not set one, it gets the zero value of its type: `0`, `false`, `""`, or `nil` for pointers, slices, maps, channels, functions and interfaces. A struct is filled with the zero values of its fields. Good Go types work without setup because of this, and a `sync.Mutex` is ready to use as declared. Inside a function, `:=` declares and assigns in one step. The trap is shadowing. A `:=` inside an inner block makes a new variable with the same name, so the outer one keeps its old value.

```go
package main

import "fmt"

type User struct {
	Name  string
	Age   int
	Admin bool
}

func main() {
	var user User
	fmt.Printf("%q %d %t\n", user.Name, user.Age, user.Admin)

	limit := 10
	if user.Age == 0 {
		limit := 99 // A new variable, only for this block.
		_ = limit
	}
	fmt.Println(limit)
}
```

Output:
```text
"" 0 false
10
```

Question: You assign to a variable with := inside an if block, but the outer variable does not change. Why?
Answer: The := declared a new variable with the same name that exists only in the inner block. This is called shadowing. Use = to assign to the outer variable.

## Slices share an array
An array in Go has a fixed length. A slice is a small value that describes part of an array: a pointer to the first item, a length and a capacity. Copying or cutting a slice does not copy the items, so two slices can change the same data. `append` writes into the same array while there is spare capacity. When there is none, it creates a bigger array and copies the items there. This is why you must always keep the result of `append`, and why appending to one slice can overwrite items of another. Use `slices.Clone`, or a full slice expression such as `a[:2:2]`, to avoid that.

```go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3, 4}
	b := a[:2]
	fmt.Println(len(b), cap(b))

	b = append(b, 99)
	fmt.Println(a)

	c := a[:2:2] // The capacity ends here too.
	c = append(c, 7)
	fmt.Println(a, c)
}
```

Output:
```text
2 4
[1 2 99 4]
[1 2 99 4] [1 2 7]
```

Question: You append to a slice cut from a larger slice, and an item in the larger one changes. Why?
Answer: Both slices use the same array. The smaller slice still had spare capacity, so append wrote into the next place of that array, which is an item of the larger slice. Limit the capacity or clone the slice first.

## Maps and the comma ok form
A map stores values by key. Reading a key that is missing gives the zero value, not an error. So a count of `0` may mean "stored as zero" or "not there". The second result, usually called `ok`, tells you which. A map declared with `var` and never made is `nil`: you can read from it, but writing to it panics, so create it with `make` or a literal. The order of a `range` over a map is not fixed. Sort the keys when the order matters. A plain map is not safe when one goroutine writes while others read or write.

```go
package main

import (
	"fmt"
	"maps"
	"slices"
)

func main() {
	stock := map[string]int{"pen": 0, "bag": 4, "lamp": 2}
	count, ok := stock["pen"]
	fmt.Println(count, ok)
	count, ok = stock["desk"]
	fmt.Println(count, ok)

	delete(stock, "bag")
	for _, name := range slices.Sorted(maps.Keys(stock)) {
		fmt.Println(name, stock[name])
	}
}
```

Output:
```text
0 true
0 false
lamp 2
pen 0
```

Question: How do you tell the difference between a key that is missing and a key whose value is zero?
Answer: Use the two result form, value, ok := m[key]. The value is zero in both cases, but ok is true only when the key is in the map.

## Errors are returned values
Go has no exceptions for normal failures. A function that can fail returns an `error` as its last result, and the caller checks it right away. This makes every failure path visible in the code. Add context as the error goes up with `fmt.Errorf` and `%w`, which wraps the original. Then `errors.Is` checks for a known error anywhere in the chain, and `errors.As` finds an error of a given type. Do not compare the text of errors, because the text changes. Also avoid both logging an error and returning it, since the same failure then appears many times in the log.

```go
package main

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

func find(id int) (string, error) {
	if id != 1 {
		return "", ErrNotFound
	}
	return "Mina", nil
}

func load(id int) (string, error) {
	name, err := find(id)
	if err != nil {
		return "", fmt.Errorf("load user %d: %w", id, err)
	}
	return name, nil
}

func main() {
	_, err := load(7)
	fmt.Println(err)
	fmt.Println(err == ErrNotFound, errors.Is(err, ErrNotFound))
}
```

Output:
```text
load user 7: not found
false true
```

Question: Why should you use errors.Is instead of == to check for a known error?
Answer: The error may have been wrapped with extra context on its way up, so it is no longer the same value. errors.Is looks through the whole chain of wrapped errors.

# Intermediate

## Value and pointer receivers
A method with a value receiver works on a copy. A method with a pointer receiver, such as `func (c *Counter) Add()`, works on the original. Use a pointer receiver when the method changes the value, when the struct is large, or when it holds something that must not be copied, such as a mutex. If one method needs a pointer, use pointers for all methods of the type. There is a catch with interfaces. Methods with pointer receivers belong only to the pointer type, so `*Counter` satisfies an interface that needs `Add`, and a plain `Counter` does not.

```go
package main

import "fmt"

type Counter struct{ total int }

func (c Counter) AddCopy() { c.total++ }
func (c *Counter) Add()    { c.total++ }

type Adder interface{ Add() }

func main() {
	var counter Counter
	counter.AddCopy()
	fmt.Println(counter.total)
	counter.Add()
	fmt.Println(counter.total)

	var adder Adder = &counter // Plain counter would not compile here.
	adder.Add()
	fmt.Println(counter.total)
}
```

Output:
```text
0
1
2
```

Question: A method changes a field, but the change is gone after the call. What is the likely cause?
Answer: The method has a value receiver, so it changed a copy of the struct. Give it a pointer receiver so that it works on the caller's value.

## Interfaces and the nil trap
A type satisfies an interface by having its methods. There is no `implements` keyword. So the package that uses a behavior can define a small interface for it, which keeps packages apart and makes tests easy. A common guideline is to accept interfaces and return concrete types. An interface value has two parts: a type and a value. It equals `nil` only when both are empty. If you put a nil pointer of a real type into it, the type part is set, so the interface is not `nil`. The usual victim is a function that returns a typed nil pointer as an `error`. Return a plain `nil` for success.

```go
package main

import "fmt"

type InputError struct{ Field string }

func (e *InputError) Error() string { return "bad " + e.Field }

func checkBadly(age int) error {
	var problem *InputError
	if age < 0 {
		problem = &InputError{Field: "age"}
	}
	return problem
}

func check(age int) error {
	if age < 0 {
		return &InputError{Field: "age"}
	}
	return nil
}

func main() {
	fmt.Println(checkBadly(5) == nil)
	fmt.Println(check(5) == nil)
	fmt.Println(check(-1))
}
```

Output:
```text
false
true
bad age
```

Question: A function returns a nil *InputError as an error, and the caller's err != nil check is true. Why?
Answer: The interface holds a type and a value. Here the type is *InputError and only the value is nil, so the interface as a whole is not nil. Return a plain nil when there is no error.

## Goroutines and channels
`go f()` starts a function in a goroutine, a very light thread managed by Go. A channel passes values between goroutines and also makes them wait for each other. On an unbuffered channel, a send waits until someone receives. A buffered channel lets a limited number of values wait. The sender closes the channel to say that no more values will come, and `range` then ends. Sending on a closed channel panics, so only the sending side should close it. When `main` returns, the program ends without waiting for other goroutines, so use a channel or a `sync.WaitGroup` to wait.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	jobs := make(chan int)
	results := make(chan int, 6)
	var workers sync.WaitGroup
	for range 3 {
		workers.Add(1)
		go func() {
			defer workers.Done()
			for n := range jobs {
				results <- n * n
			}
		}()
	}
	for n := 1; n <= 6; n++ {
		jobs <- n
	}
	close(jobs)
	workers.Wait()
	close(results)

	total := 0
	for square := range results {
		total += square
	}
	fmt.Println(total)
}
```

Output:
```text
91
```

Question: Who should close a channel, and what does closing it tell the receiver?
Answer: The sending side, once it will send nothing more, because sending on a closed channel panics. Closing tells the receiver that no more values will come, so a range loop ends after the remaining values.

## Defer, panic and recover
`defer` runs a call when the surrounding function returns, for any reason, in last in, first out order. Put it right after you open or lock something, so cleanup cannot be forgotten. Its arguments are evaluated at the `defer` line, not at the end. Deferred calls wait for the function, not the block, so a `defer` in a long loop keeps every file open until the end. `panic` is for broken assumptions, not for normal errors. It unwinds the stack and ends the program unless a deferred function calls `recover`. A panic in a goroutine can be recovered only in that same goroutine. If nobody does, the whole program stops.

```go
package main

import "fmt"

func safely(work func()) (err error) {
	defer func() {
		if reason := recover(); reason != nil {
			err = fmt.Errorf("recovered: %v", reason)
		}
	}()
	work()
	return nil
}

func main() {
	n := 1
	defer fmt.Println("deferred first, n was", n)
	defer fmt.Println("deferred second")
	n = 5

	fmt.Println(safely(func() { panic("bad state") }))
	fmt.Println(safely(func() {}), n)
}
```

Output:
```text
recovered: bad state
<nil> 5
deferred second
deferred first, n was 1
```

Question: Your server recovers from panics in its request handler, but a panic in a goroutine started by the handler still ends the program. Why?
Answer: recover works only in the goroutine that panicked. The new goroutine has its own stack, so it needs its own deferred recover, or better, should return its errors to the handler.

# Advanced

## Cancel work with context and avoid leaks
A goroutine that waits forever is a leak: its memory and everything it refers to stay in use. The usual cause is a send or receive that nobody will ever answer, for example after the caller stopped waiting. A `context.Context` carries a deadline and a cancel signal through your calls. Pass it as the first argument, watch `ctx.Done()` in a `select` next to every blocking step, and always call the cancel function, usually with `defer`. Cancelling only sends a signal. Code that never looks at the context keeps running. A buffer of one on a result channel also lets a late sender finish. Watch the goroutine count in production, since steady growth points to a leak.

```go
package main

import (
	"context"
	"fmt"
	"time"
)

func slowQuery(ctx context.Context) (string, error) {
	select {
	case <-time.After(5 * time.Second):
		return "rows", nil
	case <-ctx.Done():
		return "", ctx.Err()
	}
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	_, err := slowQuery(ctx)
	fmt.Println(err)
}
```

Output:
```text
context deadline exceeded
```

Question: You cancel a context, but the goroutine keeps running. What is the likely reason?
Answer: Cancelling only closes the Done channel as a signal. The goroutine must check it, for example with select beside each blocking step, or pass the context to calls that respect it.

## Data races and the race detector
A data race happens when two goroutines use the same memory, at least one writes, and nothing orders them. The result is unpredictable, and a passing test proves little. Protect the data with a `sync.Mutex`, use a type from `sync/atomic` for single values, or give the data to one goroutine and talk to it over a channel. Channels fit passing work and ownership. A mutex fits guarding a field and is often simpler. Keep the lock beside the data it guards and never copy it. Run tests with `go test -race`. It reports only the races that really happen in that run, and it slows the program, so use it in tests and not usually in production.

```go
package main

import (
	"fmt"
	"sync"
)

type Visits struct {
	mu     sync.Mutex
	counts map[string]int
}

func (v *Visits) Add(page string) {
	v.mu.Lock()
	defer v.mu.Unlock()
	v.counts[page]++
}

func main() {
	visits := Visits{counts: map[string]int{}}
	var wait sync.WaitGroup
	for range 500 {
		wait.Add(1)
		go func() {
			defer wait.Done()
			visits.Add("home")
		}()
	}
	wait.Wait()
	fmt.Println(visits.counts["home"])
}
```

Output:
```text
500
```

Question: go test -race reports nothing. Does this prove that your program has no data races?
Answer: No. The detector finds only races that actually happen while it runs. Code paths or timings your tests do not reach can still have races, so tests need to run the concurrent code realistically.

## How the scheduler runs goroutines
Go runs many goroutines on few operating system threads. The runtime calls a goroutine G, a thread M and a scheduling slot P. An M needs a P to run Go code, and `GOMAXPROCS` sets how many P exist, so it limits how much Go code runs at the same moment. Each P has its own queue, and an idle P takes work from others. When a goroutine waits for the network, it is parked and costs no thread. When it is stuck in a blocking system call or C code, its thread is held, and another thread takes over the P. So blocking calls can raise the thread count. More goroutines do not speed up CPU work beyond the number of cores.

```bash
go test -bench=. -cpu=1,2,4 ./...
GODEBUG=schedtrace=1000 ./server
go tool pprof http://localhost:6060/debug/pprof/goroutine
```

Question: Why can a Go server handle thousands of waiting connections with only a few threads?
Answer: A goroutine that waits for the network is parked by the runtime and does not hold a thread. The thread runs other goroutines in the meantime, and the waiting one is put back in a queue when its data arrives.

## Escape analysis and garbage collection
The compiler decides where each value lives. If it can prove that a value is not used after the function returns, it can keep it on the goroutine's stack, which is cheap to clean. Otherwise the value escapes to the heap, and the garbage collector must track it. Returning a pointer to a local variable is safe in Go for this reason, but it may cost an allocation. The collector works mostly at the same time as your program, so the pauses are short, and the main cost is CPU time that grows with the allocation rate. Measure first with `pprof`. Then allocate less: set slice capacity in advance and reuse buffers. `GOGC` trades memory for CPU, and `GOMEMLIMIT` sets a soft memory limit.

```bash
go build -gcflags=-m ./...
go test -bench=. -benchmem ./...
GOGC=200 GOMEMLIMIT=900MiB ./server
```

Question: What does it mean that a value escapes to the heap, and why do you care in hot code?
Answer: The compiler could not prove the value is unused after the function ends, so it is placed on the heap instead of the stack. Each such allocation costs time and gives the garbage collector more work.
