---
title: The basics
level: basic
---

## Concurrent is not the same as parallel
Concurrent means that several tasks are in progress during the same time. Parallel means that they really run at the same instant, on different processor cores. One core can handle many concurrent tasks by switching between them. The difference tells you what will help. A program that mostly waits, for the network or a disk, gets faster with concurrency, even on one core, because other tasks use the waiting time. A program that calculates all the time gets faster only with more cores. In the standard build of Python, for example, threads help with waiting but not with pure calculation, because a global lock lets only one thread run Python code at a time. So first ask what your program waits for.

```python
import asyncio


async def download(name, log):
    log.append(f"start {name}")
    await asyncio.sleep(0.01)  # waiting, not calculating
    log.append(f"end {name}")


async def main():
    log = []
    await asyncio.gather(download("a", log), download("b", log))
    print(log[:2])


asyncio.run(main())
```

Output:
```text
['start a', 'start b']
```

### Key points

- Yes.

### Questions

Question: A program downloads 100 pages one after another. Will it get faster on one core if the downloads are concurrent? Why?
Answer: Yes. Almost all of the time is spent waiting for the network, and other downloads can go on during that time. More cores would matter only if the program were busy calculating.

## Race conditions
A race condition means that the result depends on which task happens to be faster. Adding one to a counter looks like one step but is three: read, add, write. If two threads read 5 at the same time, both write 6, and one update is lost. The same happens with "check, then act": both see that one seat is free, and both sell it. Such errors are hard to find, because they appear rarely and often disappear when you add a log line. Tests that pass a thousand times prove little. Look for data that several threads share and that at least one of them changes. Then protect it, or better, do not share it.

```python
counter = 5

# Two threads, written out in one possible order:
read_by_first = counter
read_by_second = counter
counter = read_by_first + 1
counter = read_by_second + 1

print("two updates, but the counter is", counter)
```

Output:
```text
two updates, but the counter is 6
```

### Key points

- Both read 5 before either has written.

### Questions

Question: Two threads each add one to a counter that holds 5. How can the result be 6?
Answer: Both read 5 before either has written. Each then writes 6, so the second write covers the first and one update is lost.

## A mutex guards shared data
A mutex, or lock, lets only one thread at a time into a part of the code. A thread takes the lock, works with the shared data and gives the lock back. Others wait. It works only if every access uses the same lock, reads included, so decide which lock protects which data and write it down. Always release it, also when an error happens; most languages have a form that does this for you, such as `with` in Python or `defer` in Go. Hold it for a short time, and never during a slow call to the network, because all others would wait for it too. One lock for everything is simple and safe, but slow when many threads need it.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var mu sync.Mutex
	var wg sync.WaitGroup
	total := 0
	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			mu.Lock()
			defer mu.Unlock()
			total++
		}()
	}
	wg.Wait()
	fmt.Println(total)
}
```

Output:
```text
1000
```

### Key points

- No.

### Questions

Question: A program locks every write to a shared map but reads it without the lock. Is that safe?
Answer: No. A read can happen in the middle of a write and see half-changed data, and in some languages the program can crash. Reads need the same lock, or a read lock that works together with it.
