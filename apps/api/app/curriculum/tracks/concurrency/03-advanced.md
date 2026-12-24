---
title: In depth
level: advanced
---

## Visibility and the memory model
A lock does more than keep others out. It also makes changes visible. Compilers and processors may reorder operations and keep values in registers or caches, as long as one thread alone sees no difference. So another thread can see changes late or in a different order: a flag is already true, but the data it announces is not there yet. A memory model defines when you can rely on seeing a write. It uses the relation "happens before", which you create by releasing and then taking the same lock, by writing and reading a `volatile` field in Java, or with atomic operations and channels. Without such a relation you have a data race, and testing on one processor does not prove that it works on another. In C, C++ and Go, avoid data races completely.

```java
public class Main {
    static int data = 0;
    static volatile boolean ready = false;   // without volatile: no guarantee

    public static void main(String[] args) throws Exception {
        Thread reader = new Thread(() -> {
            while (!ready) { Thread.onSpinWait(); }
            System.out.println(data);
        });
        reader.start();
        data = 42;
        ready = true;                        // publishes data as well
        reader.join();
    }
}
```

Output:
```text
42
```

### Key points

- Nothing makes the writes visible in that order.

### Questions

Question: One thread sets data and then a normal flag. Another waits for the flag and then reads data. Why can this fail?
Answer: Nothing makes the writes visible in that order. The reader may never see the flag change, or may see it before the data. A lock, a volatile field or an atomic flag creates the needed order.

## Compare and swap
Processors offer an operation that does three things in one step: compare a value with what you expect, replace it if they are equal, and report whether it worked. With this compare and swap you can update a value without a lock. Read the old value, calculate the new one, and try. If another thread was faster, start again with the new value. No thread holds anything, so a paused thread does not block the others. It suits single values, such as counters. When many threads fight for the same value, most attempts fail and waste processor time. There is also the ABA problem: the value changed from A to B and back to A, and the check notices nothing. A version number that always grows solves that. Databases use the same idea with a version column.

```java
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    static final AtomicInteger seats = new AtomicInteger(3);

    static boolean take() {
        while (true) {
            int left = seats.get();
            if (left == 0) return false;
            if (seats.compareAndSet(left, left - 1)) return true;
        }
    }

    public static void main(String[] args) throws Exception {
        AtomicInteger sold = new AtomicInteger();
        Thread[] buyers = new Thread[10];
        for (int i = 0; i < buyers.length; i++) {
            buyers[i] = new Thread(() -> { if (take()) sold.incrementAndGet(); });
            buyers[i].start();
        }
        for (Thread buyer : buyers) buyer.join();
        System.out.println("sold " + sold.get() + ", left " + seats.get());
    }
}
```

Output:
```text
sold 3, left 0
```

### Key points

- A buyer succeeds only if the number of seats is still the one they read.

### Questions

Question: Ten buyers try to take three seats without any lock. How does compare and swap make sure that no seat is sold twice?
Answer: A buyer succeeds only if the number of seats is still the one they read. If someone else was faster, the swap fails and the buyer reads again, so each successful swap stands for exactly one seat.

## Async code and structured tasks
With async code, one thread runs an event loop. A task gives up control only at certain points, such as `await`, and the loop then continues another. Between two awaits nothing else runs on that loop, so many small races disappear. They come back when you read a value, await something and then write, because others ran in between. One blocking call stops every task, so use async libraries or move that work to a thread.

The harder question is lifetime. A task started and forgotten can fail without anyone noticing. Structured concurrency ties tasks to a block: the block ends only when all its tasks have ended, and if one fails, the others are cancelled. Set a time limit there as well, and clean up when you are cancelled instead of ignoring it.

```python
import asyncio


async def slow():
    try:
        await asyncio.sleep(10)
    except asyncio.CancelledError:
        print("slow: cleaned up")
        raise


async def broken():
    await asyncio.sleep(0.01)
    raise ValueError("no connection")


async def main():
    try:
        async with asyncio.TaskGroup() as group:
            group.create_task(slow())
            group.create_task(broken())
    except* ValueError as errors:
        print("failed:", errors.exceptions[0])


asyncio.run(main())
```

Output:
```text
slow: cleaned up
failed: no connection
```

### Key points

- The block waits for all its tasks, passes on their errors and cancels the others when one fails.

### Questions

Question: What does a task group give you that starting tasks one by one and forgetting them does not?
Answer: The block waits for all its tasks, passes on their errors and cancels the others when one fails. So no task keeps running unnoticed and no failure is lost.
