---
title: Memory layout, performance and modern features
level: advanced
---

## Object layout and the processor cache
C++ lets you decide how data lie in memory. That decision often matters more for speed than clever code, because reading from main memory takes about a hundred times as long as a simple calculation.

### Alignment and padding

Most types must start at an address that is a multiple of their size: a 4-byte `int` at a multiple of 4, an 8-byte `double` at a multiple of 8. This is **alignment**. To keep it, the compiler adds unused bytes between members, called **padding**. It never changes the order of your members.

```cpp
#include <cstdint>
#include <iostream>

struct Loose {
    std::uint8_t kind;
    std::uint64_t id;
    std::uint8_t flags;
    std::uint32_t count;
};

struct Tight {
    std::uint64_t id;
    std::uint32_t count;
    std::uint8_t kind;
    std::uint8_t flags;
};

struct Empty {};
struct Plain { std::int64_t value; };
struct WithVirtual {
    virtual ~WithVirtual() = default;
    std::int64_t value;
};

int main() {
    std::cout << sizeof(Loose) << " " << sizeof(Tight) << "\n";
    std::cout << alignof(Loose) << " " << sizeof(Empty) << "\n";
    std::cout << sizeof(Plain) << " " << sizeof(WithVirtual) << "\n";
}
```

Output:
```text
24 16
8 1
8 16
```

These numbers are for common 64-bit systems. `Loose` has 7 unused bytes after `kind` and 3 after `flags`. Putting the large members first removed most of them. `Tight` still has 2 at the end, because the size must be a multiple of the alignment, so that arrays work. With ten million objects the difference is 80 megabytes.

An empty class has size 1, so that two objects have different addresses. As a base class it takes no extra space, and with `[[no_unique_address]]` neither as a member. The virtual function adds the hidden pointer of 8 bytes.

### Cache lines

The processor does not read single bytes from main memory. It loads **cache lines**, usually 64 bytes, into small fast memories close to the core, the **caches**. The next value in the same line then costs almost nothing. The hardware also notices when you walk through memory in order and loads the next lines early.

| Where the data are | Rough time |
|---|---|
| first level cache | 1 nanosecond |
| second level cache | 4 nanoseconds |
| third level cache | 10 to 40 nanoseconds |
| main memory | about 100 nanoseconds |

This explains many surprises. A `std::vector` beats a `std::list`, although both take O(n) to visit. Going through a matrix row by row is much faster than column by column when the rows lie side by side in memory, because column steps jump to a new line each time. A `std::map` with a million nodes loses against a sorted vector for lookups.

### Hot and cold data

Ask which members the inner loop really reads. If a particle has a position, a speed, a name and a history, and the loop needs only the first two, then the name and the history fill the cache with useless bytes.

```cpp
#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Particles {
    std::vector<float> x;
    std::vector<float> speed;
    std::vector<std::string> name;

    void add(float px, float s, std::string n) {
        x.push_back(px);
        speed.push_back(s);
        name.push_back(std::move(n));
    }
    void step(float seconds) {
        for (std::size_t i = 0; i < x.size(); ++i) x[i] += speed[i] * seconds;
    }
};

int main() {
    Particles p;
    p.add(1.0f, 2.0f, "a");
    p.add(5.0f, -1.0f, "b");
    p.step(0.5f);
    std::cout << p.x[0] << " " << p.x[1] << " " << p.name[1] << "\n";
}
```

Output:
```text
2 4.5 b
```

This is a **structure of arrays**. The usual vector of structs is an **array of structures**. In the first form each cache line holds only useful numbers, and the compiler can process several of them with one instruction. The code is less comfortable, so use it for the few loops that are proven to be slow.

### False sharing

Two threads that write to two different variables can still slow each other down, if both variables lie in the same cache line. Each write takes the line away from the other core. This is **false sharing**. A typical case is an array of counters with one per thread. Let each thread count in a local variable and write the result once, or give each counter its own line with `alignas(64)`.

### Exercise

Order the members of `struct Event { bool urgent; double time; short code; int user; char type; };` so that it becomes as small as possible. Give both sizes for a common 64-bit system and check them with a program.

### Solution

```cpp
#include <iostream>

struct Event {
    bool urgent;
    double time;
    short code;
    int user;
    char type;
};

struct SmallEvent {
    double time;
    int user;
    short code;
    bool urgent;
    char type;
};

int main() {
    std::cout << sizeof(Event) << " " << sizeof(SmallEvent) << "\n";
}
```

Output:
```text
32 16
```

In the first form there are 7 bytes after `urgent`, 2 after `code` and 7 after `type`. In the second, 8 + 4 + 2 + 1 + 1 gives exactly 16.

### Key points

- Alignment creates padding, and the compiler keeps your order, so put large members first.
- Memory arrives in lines of usually 64 bytes, so data that are used together should lie together.
- Contiguous containers are fast because the next item is already in the cache.
- Structure of arrays helps loops that read a few members of many objects.
- False sharing slows threads that write to neighbors in one cache line.

### Questions

Question: Why can sizeof a struct be larger than the sum of its members?
Answer: Each member must start at an address that fits its alignment, so the compiler inserts padding between members and at the end. The end padding keeps array elements aligned. Ordering members from large to small usually reduces it. A virtual function also adds a hidden pointer.

Question: Why is iterating over a vector faster than over a linked list of the same length?
Answer: The vector's items are contiguous, so each cache line brings several of them and the hardware loads the next lines in advance. List nodes are spread over the heap, so nearly every step may wait for main memory, and the address of the next node is known only after the current one is loaded.

Question: What is false sharing?
Answer: Threads on different cores write to different variables that lie in the same cache line. The hardware keeps moving the line between the cores, so both are slow, although the program shares no data. Separate the variables by alignment or accumulate in local variables.

## The optimizer, copy elision and allocations
With `-O2` the compiler rewrites your program into one that does the same visible things with less work. If you know what it does well, you can write simple code and leave the rest to it. If you know what it cannot do, you know where your own work pays off.

### What the compiler does for you

- **Inlining**: it puts the body of a small function in place of the call. This opens the way for all other steps. It cannot do it when it does not see the body, as with most virtual calls, function pointers and functions in other source files. Link time optimization (`-flto`) helps with the last case.
- **Constant folding**: `60 * 60 * 24` costs nothing.
- **Moving work out of loops**: a calculation that gives the same result each time is done once.
- **Vectorization**: simple loops over arrays of numbers use instructions that handle several values at once.
- **Removing dead code**: results that nobody uses are not computed.

All this is allowed under the **as-if rule**: the program must behave as if every line had been executed, as far as an observer can tell. An observer sees output, `volatile` access and calls into the system. An observer does not see time or memory use.

So do not write `x << 1` for `x * 2`, and do not avoid small functions. The compiler knows these tricks. Write what you mean.

### Copy elision

Returning a large object by value looks expensive and is not.

```cpp
#include <iostream>
#include <vector>

struct Table {
    Table() { std::cout << "created\n"; }
    Table(const Table&) { std::cout << "copied\n"; }
    Table(Table&&) noexcept { std::cout << "moved\n"; }
    std::vector<int> cells;
};

Table make_table() {
    return Table();
}

Table make_filled() {
    Table table;
    table.cells.assign(3, 1);
    return table;
}

int main() {
    Table a = make_table();
    Table b = make_filled();
    std::cout << b.cells.size() << "\n";
}
```

Output:
```text
created
created
3
```

No copy and no move. In `make_table` the result is a temporary, and since C++17 the language guarantees that it is built directly in `a`. For the named variable in `make_filled`, the compiler may do the same. This is called **named return value optimization**. It is not guaranteed, but common compilers do it when every `return` names the same variable. If it does not happen, the object is moved.

This is one place where the compiler may remove copies even if they print something. Therefore never put necessary work into a copy constructor.

### Allocations are the usual cost

In typical C++ programs the largest avoidable cost is the heap. An allocation takes perhaps 20 to 100 nanoseconds, may need a lock, and spreads the data in memory. Look for these patterns.

| Pattern | Better |
|---|---|
| a vector that grows step by step | `reserve` when the size is known |
| a new vector or string inside a loop | declare it outside and `clear()` it, which keeps the memory |
| `const std::string&` parameters called with literals | `std::string_view` |
| joining many strings with `a + b + c + d` | `reserve` and `+=`, or `std::format` |
| `std::shared_ptr` for everything | values, `std::unique_ptr` |
| `std::map` with small, rarely changed data | sorted vector |

Short strings need no heap at all. Common implementations store about 15 characters inside the `std::string` object itself. This is the **small string optimization**. It is also the reason why moving a short string is not faster than copying it.

### Custom memory

When a program creates very many small objects and drops all of them together, for example while handling one request, a general allocator does too much work. The library offers **polymorphic allocators** in `<memory_resource>`.

```cpp
#include <array>
#include <cstddef>
#include <iostream>
#include <memory_resource>
#include <vector>

int main() {
    std::array<std::byte, 4096> buffer;
    std::pmr::monotonic_buffer_resource arena(
        buffer.data(), buffer.size(), std::pmr::null_memory_resource());

    std::pmr::vector<int> numbers(&arena);
    for (int i = 0; i < 100; ++i) numbers.push_back(i);

    const auto* first = reinterpret_cast<std::byte*>(numbers.data());
    const bool inside = first >= buffer.data()
                        && first < buffer.data() + buffer.size();
    std::cout << numbers.size() << (inside ? " in the buffer\n" : " on the heap\n");
}
```

Output:
```text
100 in the buffer
```

A `monotonic_buffer_resource` hands out memory by moving a pointer forward and gives everything back at once when it is destroyed. This is called an **arena**. `null_memory_resource()` makes it throw if the buffer is full, where the default would go to the heap. The blocks that the vector gives up while growing are not reused, so `reserve` still helps.

### How to work on speed

First measure with a profiler, as described earlier. Then go from large to small: a better algorithm, less work, fewer allocations, a better layout, and only at the end details. Keep a benchmark for the important path so that a later change cannot make it slow again without anybody noticing. Check for branches that are hard to predict: a loop over sorted data can be several times faster than over the same data in random order, because the processor guesses the way through an `if` in advance.

### Exercise

This function is called a million times: `std::string line(const std::vector<std::string>& parts) { std::string r; for (auto p : parts) r = r + p + ","; return r; }`. Name three costs that can be avoided and write a better version.

### Solution

```cpp
#include <iostream>
#include <string>
#include <vector>

std::string line(const std::vector<std::string>& parts) {
    std::size_t length = 0;
    for (const auto& part : parts) length += part.size() + 1;
    std::string result;
    result.reserve(length);
    for (const auto& part : parts) {
        result += part;
        result += ',';
    }
    return result;
}

int main() {
    std::cout << line({"a", "bb", "c"}) << "\n";
}
```

Output:
```text
a,bb,c,
```

The loop variable copied every string. `r = r + p + ","` built a new string from the whole text in each round, which makes the work quadratic. And the result grew step by step. The new version allocates at most once.

### Key points

- Write clear code and let the optimizer handle small tricks.
- Returning a local object by value is cheap, thanks to copy elision and moves.
- Heap allocations are the most common avoidable cost.
- Short strings live inside the string object.
- Measure first, change one thing, measure again.

### Questions

Question: What is return value optimization?
Answer: The compiler constructs the returned object directly in the caller's variable, so no copy or move happens. For a returned temporary this is guaranteed since C++17. For a named local variable it is allowed and common, and otherwise the object is moved.

Question: Why does std::move on a short std::string bring no gain?
Answer: Short strings are stored inside the string object, not on the heap. There is no pointer to hand over, so the characters are copied either way. The gain from a move appears with longer strings that own heap memory.

Question: How would you speed up a function that builds a large string in a loop?
Answer: Avoid `s = s + part`, which copies the whole text each time. Compute the final length, reserve it once, and append with +=. Take the parts by const reference. Then measure in an optimized build to confirm the gain.

Question: What is the as-if rule?
Answer: The compiler may change the program in any way as long as its observable behavior, such as output and access to volatile objects, stays the same. This permits inlining, reordering and removal of unused work. Copy elision goes further, because it may even remove copies that have visible effects.

## Ranges and views
Loops that filter, change and combine data often need temporary containers. With the **ranges** library from C++20 you describe the steps as a pipeline, and the items flow through one by one.

```cpp
#include <iostream>
#include <ranges>
#include <string>
#include <vector>

struct Order {
    std::string customer;
    int cents;
    bool paid;
};

int main() {
    namespace views = std::views;
    const std::vector<Order> orders{
        {"Ana", 1200, true}, {"Bo", 300, false}, {"Cy", 4500, true},
        {"Di", 800, true},   {"Ed", 9900, true}};

    auto large_paid = orders
        | views::filter([](const Order& o) { return o.paid && o.cents > 1000; })
        | views::transform([](const Order& o) { return o.customer; })
        | views::take(2);

    for (const auto& name : large_paid) std::cout << name << " ";
    std::cout << "\n";

    for (int n : views::iota(1, 6) | views::reverse) std::cout << n << " ";
    std::cout << "\n";
}
```

Output:
```text
Ana Cy
5 4 3 2 1
```

A **range** is anything with a begin and an end: a vector, a string, a map. A **view** is a cheap range that does not own its items and looks at another range. `|` passes the range on its left into the view on its right.

### Views are lazy

The line that defines `large_paid` does no work. Each item is computed when the loop asks for it. The next example shows the order.

```cpp
#include <iostream>
#include <ranges>
#include <vector>

int main() {
    const std::vector<int> v{1, 2, 3, 4};
    auto even_squares = v
        | std::views::filter([](int n) {
              std::cout << "test " << n << "\n";
              return n % 2 == 0;
          })
        | std::views::transform([](int n) { return n * n; });

    std::cout << "nothing computed yet\n";
    std::cout << *even_squares.begin() << "\n";
}
```

Output:
```text
nothing computed yet
test 1
test 2
4
```

Items 3 and 4 were never touched. No temporary vector was created. This makes it possible to work with ranges that never end, such as `std::views::iota(1)`, as long as something later stops, for example `take`.

### Views and the algorithms

An algorithm such as `std::ranges::sort` does its work at once and may change the items. A view only describes a way of looking and changes nothing. The two work together: most functions in `std::ranges` accept a view as their input. So you can count, search or copy the result of a pipeline without writing a loop. A pipeline cannot be sorted when it ends in `filter`, because sorting needs random access and a filter must walk from item to item. Copy the items into a vector first and sort that.

The compiler can usually inline the small functions of a pipeline, so in an optimized build the speed is close to that of a loop written by hand. In a debug build, pipelines are clearly slower.

### The common views

| View | Gives |
|---|---|
| `filter(test)` | items that pass the test |
| `transform(f)` | the result of f for each item |
| `take(n)`, `drop(n)` | the first n, all but the first n |
| `take_while(test)`, `drop_while(test)` | up to, or from, the first item that fails |
| `reverse` | from back to front |
| `keys`, `values`, `elements<N>` | one part of each pair or tuple |
| `split(x)` | parts between separators |
| `join` | one flat range from a range of ranges |
| `iota(a, b)` | the numbers a to b - 1 |

C++23 adds more, such as `zip`, `enumerate` and `chunk`, and `std::ranges::to<std::vector>()`, which collects the result in a container. In C++20 you do this by hand: `std::vector<int> result(view.begin(), view.end());` when both ends have the same type, or a loop with `push_back`.

### Traps

- **Dangling.** A view refers to its source. If you return a view of a local vector from a function, it dangles. The library helps in some cases: `std::ranges::find(make_vector(), 3)` returns the special type `std::ranges::dangling`, and any use of it is a compile error.
- **Repeated work.** Going through a view twice computes everything twice. If `transform` holds an expensive function, store the results in a vector.
- **Filter after transform.** `transform(f) | filter(test)` calls `f` once for the test and again when the item is read. Filter first if you can.
- **Changing while filtering.** If you change an item through a filter view so that it no longer passes the test, the behavior is undefined.
- **Long compile times and messages.** A simple loop is sometimes the better choice.

### Split and convert

```cpp
#include <iostream>
#include <map>
#include <ranges>
#include <string>
#include <string_view>

int main() {
    const std::string_view line = "10,20,30";
    int sum = 0;
    for (const auto part : line | std::views::split(',')) {
        sum += std::stoi(std::string(part.begin(), part.end()));
    }
    std::cout << sum << "\n";

    const std::map<std::string, int> stock{{"cup", 3}, {"pen", 0}, {"tea", 8}};
    int total = 0;
    for (int n : stock | std::views::values) total += n;
    std::cout << total << "\n";
}
```

Output:
```text
60
11
```

Each `part` is a small view into `line`. For a map, `keys` and `values` are more readable than `first` and `second`.

### Exercise

Print the first three numbers above 50 that can be divided by 7, without a fixed upper limit and without `while`.

### Solution

```cpp
#include <iostream>
#include <ranges>

int main() {
    auto wanted = std::views::iota(51)
        | std::views::filter([](int n) { return n % 7 == 0; })
        | std::views::take(3);
    for (int n : wanted) std::cout << n << " ";
    std::cout << "\n";
}
```

Output:
```text
56 63 70
```

`iota(51)` has no end. It works because the views are lazy and `take` stops after three items. Without `take`, the loop would run on until the `int` overflows.

### Key points

- A view does not own or copy items, and it computes them only when asked.
- `|` builds a pipeline that reads from left to right.
- A view must not outlive the range that it looks at.
- Store the results if you go through an expensive view more than once.

### Questions

Question: What does it mean that views are lazy?
Answer: Building a view only stores the source and the function. The work happens item by item while something iterates over it. So no temporary containers are needed, items that nobody asks for are never computed, and even endless ranges can be used.

Question: What is the difference between a container and a view?
Answer: A container owns its items, and copying it copies them. A view only refers to items elsewhere or creates them on demand, so copying it is cheap. The price is that the source must stay alive as long as the view is used.

Question: Your pipeline `v | transform(slow) | filter(ok)` calls slow more often than there are items. Why?
Answer: The filter calls transform once to test an item and the loop calls it again to read the same item, because views store no results. Filter first if the test can use the original value, or save the transformed values in a vector.

## Coroutines
A normal function runs from start to end, and its local variables are gone when it returns. A **coroutine** can stop in the middle, give control back to its caller, and later go on exactly where it stopped, with all its local variables. C++20 has language support for this.

A function is a coroutine when its body contains one of three words.

- `co_yield value` hands out a value and pauses.
- `co_await something` pauses until something is ready.
- `co_return` ends the coroutine, with or without a result.

There are two large uses. A **generator** produces a sequence of values on demand. An **asynchronous task** waits for a network or a disk without blocking a thread, so that a few threads can serve thousands of connections.

### A generator

C++20 gives you only the mechanism, not finished types. C++23 adds `std::generator`. With C++20 you write a small type yourself or take it from a library. Here is a minimal one, so that you can see what happens.

```cpp
#include <coroutine>
#include <exception>
#include <iostream>
#include <utility>

class Generator {
public:
    struct promise_type {
        int current = 0;
        Generator get_return_object() {
            return Generator(Handle::from_promise(*this));
        }
        std::suspend_always initial_suspend() { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        std::suspend_always yield_value(int value) {
            current = value;
            return {};
        }
        void return_void() {}
        void unhandled_exception() { std::terminate(); }
    };
    using Handle = std::coroutine_handle<promise_type>;

    explicit Generator(Handle handle) : handle_(handle) {}
    Generator(Generator&& other) noexcept
        : handle_(std::exchange(other.handle_, nullptr)) {}
    Generator& operator=(Generator&&) = delete;
    ~Generator() { if (handle_) handle_.destroy(); }

    bool next() {
        handle_.resume();
        return !handle_.done();
    }
    int value() const { return handle_.promise().current; }

private:
    Handle handle_;
};

Generator countdown(int from) {
    std::cout << "[start] ";
    for (int n = from; n > 0; --n) co_yield n;
    std::cout << "[end] ";
}

int main() {
    Generator numbers = countdown(3);
    std::cout << "created ";
    while (numbers.next()) std::cout << numbers.value() << " ";
    std::cout << "\n";
}
```

Output:
```text
created [start] 3 2 1 [end]
```

Follow the order. The call `countdown(3)` prints nothing. It only creates the coroutine and returns the `Generator`. The first `next()` runs the body up to the first `co_yield`. Each further `next()` goes on from there.

### The parts

When a coroutine is called, the compiler creates a **coroutine frame**, usually on the heap. It holds the parameters, the local variables and the place where the body stopped. Three things work together.

| Part | Job |
|---|---|
| promise type | you write it; it decides what happens at the start, at each yield, at the end and on an exception |
| coroutine handle | a small pointer to the frame, with `resume()`, `done()` and `destroy()` |
| return object | what the caller gets, here `Generator`; it owns the handle |

`initial_suspend` returns `suspend_always`, so the body does not start until somebody asks. `final_suspend` also pauses, so that the frame still exists when `done()` is called. The destructor of `Generator` destroys the frame. It is RAII once more.

### Awaiting

`co_await x` asks `x` three questions through three functions. `await_ready()`: is the result there already? If not, the coroutine is paused and `await_suspend(handle)` gets the handle, for example to store it in a network event loop. When the event happens, the loop calls `handle.resume()`. Then `await_resume()` gives the result of the whole expression. With a library, user code looks like normal code:

```cpp
Task<std::string> load_profile(int id) {
    std::string row = co_await database.query(id);
    std::string picture = co_await storage.read(row);
    co_return row + picture;
}
```

While the query runs, no thread waits. Compare this with callbacks: the same logic would be split into nested functions, and error handling would be scattered. With coroutines you can use `try` and `catch`, loops and RAII as usual.

C++ coroutines are **stackless**. Only the coroutine itself can pause, not a normal function that it calls. So `co_await` spreads: a function that awaits must be a coroutine, and so must its callers, up to the event loop.

### Dangers

- **Reference parameters.** The frame keeps references as references. If the caller passes a temporary, it is gone when the coroutine goes on after its first pause. Take parameters by value.
- **Locks.** Do not hold a `std::lock_guard` across a `co_await`. The coroutine may go on in another thread, and a mutex must be unlocked by the thread that locked it.
- **Lambda captures.** The captures belong to the lambda object. If the lambda is destroyed while its coroutine is paused, they are gone.

### When to use them

Coroutines are not threads. They run nothing in parallel by themselves. They help when many operations spend their time waiting. For heavy calculations use threads. For a short sequence of values, a vector is simpler.

### Exercise

Using the `Generator` above, write a coroutine `evens(int limit)` that yields 0, 2, 4 and so on up to and including the limit. What would change in the output if `initial_suspend` returned `std::suspend_never`?

### Solution

```cpp
Generator evens(int limit) {
    for (int n = 0; n <= limit; n += 2) co_yield n;
}
```

With `suspend_never`, the body starts at once when `evens` is called and runs up to the first `co_yield`. The first value 0 is then already waiting, and the first `next()` moves on to 2. So the caller would miss the first value. For `countdown`, the text `[start]` would be printed before `created`.

### Key points

- A coroutine can pause and go on later with its local variables intact.
- `co_yield` gives a value, `co_await` waits for a result, `co_return` ends.
- The state is kept in a coroutine frame, usually on the heap, and the promise type controls it.
- C++20 has the mechanism, C++23 adds `std::generator`, and tasks come from libraries.
- Take coroutine parameters by value, and hold no lock across a `co_await`.

### Questions

Question: What is the difference between a coroutine and a thread?
Answer: A thread is scheduled by the operating system and can run in parallel with others. A coroutine is a function that can pause and be resumed by ordinary code, on whatever thread calls resume. It costs only a small frame, so a program can have very many of them, but it gives no parallel work by itself.

Question: Where are the local variables of a coroutine stored while it is paused?
Answer: In the coroutine frame, which the compiler creates when the coroutine is called, usually with a heap allocation. It also holds the parameters, the promise object and the point where execution stopped. It is freed when the coroutine is destroyed.

Question: Why is a const reference parameter risky in a coroutine?
Answer: The frame stores the reference and not the object. If the caller passed a temporary, it is destroyed at the end of the full expression, while the coroutine is still paused. When it goes on, it reads a dead object. Passing by value moves the object into the frame.

Question: What does stackless mean for C++ coroutines?
Answer: Only the coroutine's own frame is saved, not a whole call stack. So a coroutine can pause only in its own body and not from inside a normal function it calls. Every function in the waiting chain must itself be a coroutine.
