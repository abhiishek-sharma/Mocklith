---
title: Interview preparation
level: advanced
---

## Core Java questions and tricky snippets
A Java interview usually starts with ten to twenty minutes of short questions on the language. They look easy. The interviewer listens for something else: do you know *why*, do you know the limits, and have you met this in real code?

### How to answer a short question

Use three steps and about one minute.

1. **The answer** in one sentence.
2. **The reason** or how it works.
3. **A consequence** from practice, or a limit.

For "Why are strings immutable?" a weak answer is "for security". A good one is: "A String cannot change after it was made. That lets the pool share one object for equal literals, makes strings safe for threads and keeps their hash code valid as map keys. The price is that building text in a loop makes many objects, so I use a StringBuilder there."

If you do not know something, say what you do know and how you would find out. Guessing with confidence costs more than a gap.

### The topics that come up most

| Topic | Be ready to explain |
|---|---|
| `equals` and `hashCode` | the contract, and what breaks in a `HashMap` |
| `HashMap` | buckets, collisions, growing, trees |
| Collections | when to use which, and their complexity |
| Interfaces and abstract classes | state, constructors, default methods |
| Exceptions | checked or unchecked, try-with-resources |
| Generics | erasure, wildcards |
| Streams | laziness, `map` and `flatMap`, collectors |
| Immutability | records, defensive copies |
| Threads | visibility, atomic steps, locks, pools |
| JVM | heap and stack, garbage collection, class loading |
| Newer features | records, sealed types, pattern matching, virtual threads |

### Snippets that catch people

Interviewers like short programs with a surprising result. Think first, then read on.

```java
import java.util.HashSet;
import java.util.Set;

public class Main {
    static int value() {
        int x = 1;
        try {
            return x;
        } finally {
            x = 2;
        }
    }

    static void show(Object o) {
        System.out.println("object");
    }

    static void show(String s) {
        System.out.println("string");
    }

    public static void main(String[] args) {
        System.out.println(1 + 2 + "3" + 4 + 5);
        System.out.println('a' + 1);
        System.out.println(value());
        show(null);

        Set<Short> numbers = new HashSet<>();
        for (short i = 0; i < 100; i++) {
            numbers.add(i);
            numbers.remove(i - 1);
        }
        System.out.println(numbers.size());
    }
}
```

Output:
```text
3345
98
1
string
100
```

- `1 + 2` is calculated first, because `+` works from left to right. After the text `"3"`, everything is joined as text.
- `'a' + 1` is an `int`, because arithmetic on `char` is done in `int`.
- `return x` computes the value 1 before `finally` runs. Changing the variable later does not change the value that was already chosen. If `x` were a list, a change inside it would be visible.
- `null` fits both methods. The compiler takes the more specific one. With a third version for `Integer`, the call would be ambiguous and would not compile.
- `i - 1` is an `int`, so it is boxed to an `Integer`. An `Integer` never equals a `Short`, so nothing is removed. `remove` takes any `Object`, and the compiler does not warn.

```java
public class Main {
    static class Parent {
        private void hello() {
            System.out.println("parent");
        }

        void run() {
            hello();
        }
    }

    static class Child extends Parent {
        void hello() {
            System.out.println("child");
        }
    }

    public static void main(String[] args) {
        new Child().run();
        final String a = "ja";
        String b = "ja";
        System.out.println("java" == a + "va");
        System.out.println("java" == b + "va");
        Integer missing = null;
        try {
            int n = args.length == 0 ? missing : 0;
            System.out.println(n);
        } catch (NullPointerException e) {
            System.out.println("unboxed null");
        }
    }
}
```

Output:
```text
parent
true
false
unboxed null
```

A private method is not overridden, so `run` calls the one in its own class. `a` is a `final` constant, so the compiler joins `"ja" + "va"` itself and takes the pooled text. `b` is not, so the text is made at run time. In the conditional expression one side is an `int`, so the result type is `int` and the `null` is unboxed.

### How to work through an unknown snippet

Say aloud what you do: "First the types. Then what happens at compile time: overloads, constants, boxing. Then what happens at run time: overriding, order of evaluation, exceptions." Even with a small mistake at the end, this shows that you have a method.

### Exercise

What does this print, and how do you explain it?

```java
List<Integer> list = new ArrayList<>(List.of(1, 2, 3));
for (int i = 0; i < list.size(); i++) {
    list.remove(i);
}
System.out.println(list);
```

### Solution

It prints `[2]`. In the first round, `remove(0)` takes away the 1, and the other items move to the left: `[2, 3]`. Then `i` is 1, and `remove(1)` takes away the 3. Now the size is 1 and `i` is 2, so the loop ends. `i` is an `int`, so `remove` works by index. No exception appears, because a loop with an index has no iterator that could notice the change. To empty a list call `clear()`, and to remove by a condition call `removeIf`.

### Key points

- Answer in three steps: the fact, the reason, the consequence.
- Separate what the compiler decides from what happens at run time.
- Overloads, constants and boxing are fixed by the compiler, and overriding happens at run time.
- Say openly what you do not know, and how you would check it.
- Practice explaining `HashMap`, `equals` and immutability aloud.

### Questions

Question: What does `return x` give back when the finally block changes the variable x afterwards?
Answer: For a primitive or a new assignment, the old value, because the result is computed before finally runs. If x refers to an object and finally changes that object, the caller sees the change, since both have the same reference.

Question: Which method runs for `show(null)` with overloads for Object and String?
Answer: The String version. Both fit, and the compiler picks the most specific type. If there were also a version for Integer, neither String nor Integer would be more specific, and the call would not compile.

Question: Which Java features added after version 8 do you use, and why?
Answer: A good answer names a few with a reason: records for small data types without boilerplate, switch expressions and sealed types so that the compiler finds missing cases, text blocks for SQL and JSON, var for obvious types, and virtual threads for services that mostly wait.

Question: How would you explain polymorphism with an example from work?
Answer: Code that sends a message depends on an interface Notifier. In production it gets an email version, in tests a recording one. The same call runs different code depending on the real object, so the sender never changes when a new channel is added.

Question: What is the difference between final, finally and finalize?
Answer: final is a keyword: a variable that is assigned once, a method that cannot be overridden or a class that cannot be extended. finally is the block that runs after a try. finalize is an old method that the collector might call, and it is deprecated for removal.

## Concurrency and production scenarios
For a role with experience, the second part of the interview is about scenarios. "Your service is slow." "Memory grows every day." "Two users booked the same seat." There is no single right answer. The interviewer wants to see how you search.

### A structure for every scenario

1. **Clarify.** Since when? For all users or some? What changed? How large is the load?
2. **Look before you change.** Name the data you want: logs, metrics, thread dump, GC log, recording.
3. **Make a guess and say what would prove it.**
4. **Stop the damage**: roll back, restart, limit the load.
5. **Fix the cause** and explain why it works.
6. **Prevent it**: a test, an alert, a limit.

### Two users get the last seat

```java
if (seats.isFree(id)) {
    seats.book(id, user);
}
```

*Clarify*: one server or several? *Guess*: check then act without protection. Two requests pass the check before either one books.

On one server a lock around both steps would be enough. With several servers a Java lock is useless, because each has its own memory. The decision must be made where the data is, in the database.

```sql
UPDATE seat SET user_id = 42 WHERE id = 7 AND user_id IS NULL;
```

If one row changed, the booking worked. If none did, someone was faster. The check and the change are one step. A unique constraint on the pair of event and seat is a second line of defense. Good candidates say both sentences: why `synchronized` is not enough, and how the program notices that it lost.

### Memory grows until the restart

*Look*: heap after old collections. If it rises, take a histogram twice and compare. Then a heap dump and the path to the GC root. If the heap is stable and only the process grows, the cause is outside the heap: threads, metaspace or direct buffers, and native memory tracking shows which.

*Usual causes*: a map without a limit, a `ThreadLocal` in a pool, listeners that are never removed. *Prevention*: a bound on every cache, and an alert on the heap after collection, not on the used heap, which always goes up and down.

### Everything hangs, the processor is idle

Take three thread dumps, some seconds apart. Look at what most threads wait for.

```text
"http-31" #58 WAITING
    at com.example.pool.ConnectionPool.borrow(ConnectionPool.java:88)
    at com.example.OrderRepository.find(OrderRepository.java:41)
    at com.example.PriceClient.loadAll(PriceClient.java:27)
```

If 200 threads stand in `borrow`, the connection pool is empty. Then ask who holds the connections. Perhaps a method calls a slow partner inside a transaction, or a connection is not closed on one path. Two pools can also block each other: a task waits for a second task that never gets a thread. The JVM reports a real deadlock of locks at the end of the dump.

*Quick help*: restart and lower the load. *Fix*: no remote calls inside a transaction, time limits everywhere, connections in try-with-resources.

### Response times jump every few minutes

Compare the times with the GC log. If the pauses match, look at how much garbage is made and what survives. More heap or ZGC can help, but often one method creates huge lists for each request. If they do not match, think of a scheduled job, an expiring cache that all requests refill at once, or a neighbor on the same machine.

### Which tool for which problem

| Problem | First choice |
|---|---|
| one flag, one writer | `volatile` |
| one counter | `AtomicLong` or `LongAdder` |
| shared map | `ConcurrentHashMap` with `merge` or `compute` |
| several values that change together | a lock or one immutable object |
| hand work to other threads | a bounded `BlockingQueue` or an executor |
| many calls that wait | virtual threads and a semaphore |
| a few calls in parallel, then join | `CompletableFuture` or an executor with futures |
| the same data on several servers | the database or another shared store |

### Exercise

You are asked: "A nightly job reads 10 million orders, calls a tax service for each and writes the result. It takes 14 hours. The business wants 2." Outline your answer in the interview.

### Solution

**Clarify**: How long does one tax call take, does the service have a limit on calls, and can it take many orders at once? Is the order of processing important? What happens after a crash in the middle?

**Calculate**: 14 hours are about 50,000 seconds, so today the job does about 200 orders in a second. The goal is about 1,400 in a second. If a call takes 5 ms, one thread can do 200 each second, which fits: the job waits for the network, one call at a time.

**Improve in this order**: First ask for a bulk call, since 100 orders in one request remove most of the waiting. Next, remember results for equal inputs, such as the same product and region. Then run calls in parallel, with virtual threads and a semaphore set to what the partner allows, perhaps 20. Read the orders in pages by id, not all at once, and write in batches of some hundred rows.

**Make it safe**: store the last finished id, so that the job continues after a crash. Make the write repeatable, for example with an update by order id. Retry a failed call a few times and put lasting failures in a separate table.

**Prove it**: measure with 100,000 orders before the full run, and watch the error rate of the partner.

### Key points

- Clarify, look at data, form a guess, limit the damage, fix, prevent.
- A Java lock protects one process. For several servers the database must decide.
- Thread dumps explain waiting, and heap dumps explain memory.
- Do the arithmetic aloud. It often shows where the time goes.
- Every queue, cache and call needs a limit.

### Questions

Question: Your fix for a double booking uses synchronized and works in the test, but the bug is still there in production. Why?
Answer: Production runs several instances, and a Java lock works only inside one JVM. The check must be part of one database statement or protected by a unique constraint, or use a lock that all instances share.

Question: How do you find out whether a slow service is limited by the processor or by waiting?
Answer: Look at the processor load and at thread dumps. High load with runnable threads in the same methods means calculation, so profile it. Low load with many threads in the same waiting call means a slow partner, a full pool or a lock.

Question: How would you test code for race conditions?
Answer: A normal test rarely finds them. Reason about shared data first, and keep it small. Then run many threads that start together through a latch, repeat it thousands of times and check a rule, such as the final sum. The tool jcstress of the JDK project is made for low level cases.

Question: You find a thread dump with "Found one Java-level deadlock". What do you do now and later?
Answer: The threads will never recover, so save the dump and restart the instance. The dump names both locks and the lines. Then change the code so that both paths take the locks in the same order, or need only one lock.

Question: When would you not use a cache to make a service faster?
Answer: When the data changes often and must be correct, when each request asks for something different so that hits are rare, or when the slow part is something else. A cache adds stale data and memory use, so measure first and plan how entries expire.

## Coding and design rounds in Java
In the coding round you get a problem and 30 to 45 minutes. The interviewer sees how you think, how you use the language and whether your code works. Java is a good choice, if you know its tools without looking them up.

### A plan for 40 minutes

1. **Understand** (5 minutes). Repeat the task in your own words. Ask about size, empty input, duplicates, negative numbers and what to return when there is no answer.
2. **Example** (3 minutes). Do one by hand, and one at the edge.
3. **Idea** (7 minutes). Say the simple solution and its cost first. Then improve it. Agree on the approach before you write.
4. **Code** (15 minutes). Use good names and small methods. Say what you do.
5. **Check** (10 minutes). Go through the example line by line, then the edges. State time and memory.

### Your toolbox

| Need | Java |
|---|---|
| count items | `map.merge(x, 1, Integer::sum)` |
| group items | `map.computeIfAbsent(k, x -> new ArrayList<>()).add(v)` |
| seen before | `if (!set.add(x))` |
| stack, queue | `Deque<Integer> d = new ArrayDeque<>()` |
| smallest first | `new PriorityQueue<>()` |
| largest first | `new PriorityQueue<>(Comparator.reverseOrder())` |
| sort pairs | `Arrays.sort(a, Comparator.comparingInt(p -> p[0]))` |
| letters a to z | `int[] count = new int[26]; count[c - 'a']++` |
| text to letters | `s.toCharArray()` |
| middle without overflow | `lo + (hi - lo) / 2` |
| list to array | `list.stream().mapToInt(Integer::intValue).toArray()` |
| largest start value | `Integer.MIN_VALUE` for a maximum |

`Arrays.sort` cannot use a comparator with an `int[]`, only with objects. Watch for overflow in sums, and use `long` when in doubt.

### A worked example

"Given a text, find the length of the longest part without a repeated character." For `abcabcbb` the answer is 3.

The simple way tests every start and every end, which is at least O(n * n). The better idea keeps a **window** from `start` to the current character. If the character was seen inside the window, move `start` behind its last position.

```java
import java.util.HashMap;
import java.util.Map;

public class Main {
    static int longestUnique(String text) {
        Map<Character, Integer> lastSeen = new HashMap<>();
        int start = 0;
        int best = 0;
        for (int i = 0; i < text.length(); i++) {
            Integer previous = lastSeen.put(text.charAt(i), i);
            if (previous != null && previous >= start) {
                start = previous + 1;
            }
            best = Math.max(best, i - start + 1);
        }
        return best;
    }

    public static void main(String[] args) {
        System.out.println(longestUnique("abcabcbb"));
        System.out.println(longestUnique("abba"));
        System.out.println(longestUnique(""));
    }
}
```

Output:
```text
3
2
0
```

`put` returns the old value, so one call reads and writes. The check `previous >= start` is the point where many fail: in `abba`, the last `a` was seen before the window began, and moving `start` back would be wrong. Each character is looked at once, so the time is O(n), and the map needs at most one entry for each different character.

### Design a class

Many Java interviews ask for a small design instead of an algorithm: an LRU cache, a rate limiter, a parking lot, a logger. Start with the public methods, then the data, then threads, then growth.

Here is a **rate limiter**: at most `limit` calls for each user in any period of a given length.

```java
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;
import java.util.function.LongSupplier;

public class Main {
    static class RateLimiter {
        private final int limit;
        private final long periodMs;
        private final LongSupplier clock;
        private final Map<String, Deque<Long>> calls = new HashMap<>();

        RateLimiter(int limit, long periodMs, LongSupplier clock) {
            this.limit = limit;
            this.periodMs = periodMs;
            this.clock = clock;
        }

        synchronized boolean allow(String user) {
            long now = clock.getAsLong();
            Deque<Long> times =
                calls.computeIfAbsent(user, u -> new ArrayDeque<>());
            while (!times.isEmpty() && now - times.peekFirst() >= periodMs) {
                times.pollFirst();
            }
            if (times.size() == limit) {
                return false;
            }
            times.addLast(now);
            return true;
        }
    }

    public static void main(String[] args) {
        long[] now = {0};
        RateLimiter limiter = new RateLimiter(2, 1_000, () -> now[0]);
        for (long time : new long[] {0, 400, 900, 1_000, 1_100, 1_400}) {
            now[0] = time;
            System.out.print(limiter.allow("asha") + " ");
        }
        System.out.println();
    }
}
```

Output:
```text
true true false true false true 
```

Say why: the clock is passed in, so the test needs no `sleep`. Each call is added and removed once, so the cost is constant on average. One lock for all users is simple and correct. For more load, use a `ConcurrentHashMap` and do the work inside `compute`, so that only one user is locked. And name the weak points before you are asked: users who never come back stay in the map, so old entries need cleaning, and with several servers the counters must move to a shared store.

### The last week

- Days 1 and 2: strings, `equals`, `HashMap` and collections. Explain each aloud without notes.
- Days 3 and 4: threads, locks, the memory model, executors, virtual threads.
- Day 5: JVM memory, garbage collection, one leak story, one slow service story.
- Day 6: three coding problems under a clock, written in a plain editor without completion.
- Day 7: your own project. Prepare what was hard, what you would do differently and which numbers you can name.

Bring two questions of your own: which Java version they use and how they upgrade, how code gets into production, or what a new colleague does in the first month.

### Exercise

Design a class `EventBus`: code can subscribe to a type of event and publish events. Write the core, and name two decisions that you would discuss.

### Solution

```java
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

public class Main {
    static class EventBus {
        private final Map<Class<?>, List<Consumer<Object>>> handlers =
            new ConcurrentHashMap<>();

        <T> void subscribe(Class<T> type, Consumer<? super T> handler) {
            handlers.computeIfAbsent(type, t -> new CopyOnWriteArrayList<>())
                .add(event -> handler.accept(type.cast(event)));
        }

        void publish(Object event) {
            for (var handler : handlers.getOrDefault(event.getClass(), List.of())) {
                try {
                    handler.accept(event);
                } catch (RuntimeException e) {
                    System.out.println("a handler failed: " + e.getMessage());
                }
            }
        }
    }

    record OrderPaid(int id) {}

    public static void main(String[] args) {
        EventBus bus = new EventBus();
        bus.subscribe(OrderPaid.class, e -> {
            throw new IllegalStateException("mail is down");
        });
        bus.subscribe(OrderPaid.class, e -> System.out.println("ship " + e.id()));
        bus.publish(new OrderPaid(7));
        bus.publish("nobody listens");
    }
}
```

Output:
```text
a handler failed: mail is down
ship 7
```

First decision: handlers run in the thread of the publisher. That is simple and keeps the order, but one slow handler slows everyone. With an executor they run in parallel, and errors and order need more care. Second decision: a failing handler does not stop the others, and the error is reported. You could also discuss removing subscriptions, since a forgotten one keeps its object in memory, and whether subtypes of an event should be delivered. The generic `subscribe` gives the caller type safety, and `type.cast` keeps the unsafe part inside.

### Key points

- Ask, show an example, name the simple solution, then improve and write.
- Know the collection calls for counting, grouping and stacks by heart.
- Test your code by hand with the example and the edges before you say that you are done.
- In a design, start with the public methods and end with threads and growth.
- Name the weak points of your own solution first.

### Questions

Question: How do you state the complexity of a solution that sorts and then scans once?
Answer: Sorting takes O(n log n) and the scan O(n), so the total is O(n log n), because the larger part decides. For memory, sorting objects may need extra space up to O(n). Name both time and memory.

Question: How would you make an LRU cache in Java, and how does it work inside?
Answer: The short way is a LinkedHashMap with access order and removeEldestEntry. By hand it is a HashMap from key to node plus a doubly linked list. Each access moves the node to the front, and a full cache drops the last one, all in constant time.

Question: Why is it a good idea to pass a clock into the rate limiter?
Answer: The test can set the time to any value and check the exact limit without sleeping, so it is fast and always gives the same result. In production the same class gets the system clock, best one that never jumps back.

Question: You are stuck in the coding round. What do you do?
Answer: Say what you have understood and where it stops. Go back to a small example by hand and look for work that is repeated. Offer the simple solution and write it if time is short. A working simple answer is better than an unfinished clever one.

Question: Your rate limiter must work for ten servers. What changes?
Answer: The counters can no longer be in the memory of one process. Keep them in a shared store such as Redis with an atomic step and an expiry time, or give each server a tenth of the limit and accept some error. Also decide what happens if the store is down: allow or refuse.
