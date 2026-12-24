---
title: Interview preparation
level: advanced
---

## How C++ is asked and what each standard added
C++ interviews usually have four parts. Knowing them helps you to prepare for each in its own way.

- **Language questions.** Short questions about ownership, moves, virtual functions, containers and undefined behavior. The interviewer listens for the reason behind the rule.
- **Reading code.** You get 10 to 30 lines and are asked what they print or what is wrong.
- **Writing code.** An algorithm task, or a class such as a smart pointer, a string or a cache.
- **Design and experience.** How you would build a component, how you found a hard bug, how you made something faster.

Jobs differ in weight. Games and devices ask about memory layout, cache and virtual calls. Trading asks about latency, atomics and allocation. Backend and tools ask about design, threads and the standard library.

### How to answer a language question

A good answer has three short parts: what it is, why it exists, and when it goes wrong. For "What is a virtual destructor?" say: "It makes deleting through a base pointer run the derived destructor. Without it the behavior is undefined, and usually the derived part leaks. So a class meant as a base gets one, unless its destructor is protected." This takes 15 seconds, and it shows that you have used it.

If you do not know something, say so and reason from what you know. A wrong answer in a confident voice is worse than "I am not sure, but I would expect ...". If the rule changed with the version, say which version you mean.

### While you write code

1. Repeat the task in your own words and ask about limits: size of the input, duplicates, empty input, one thread or many.
2. Say the simple solution and its complexity first.
3. Name the types on purpose: `const` references, `std::size_t`, which container and why.
4. Test it aloud with a normal case, an empty case and one at the edge.
5. Mention what you would improve in production.

Things that make a good impression in C++: no `new` without an owner, `const` where it fits, range-based loops with `const auto&`, no copies by accident, checks for overflow. Things that make a bad one: `using namespace std;` in a header, `#include <bits/stdc++.h>`, comparing signed with unsigned, a class with a raw pointer and no thought about copying.

### What each standard brought

You will be asked which version you use and what you like in it.

| Standard | The features people ask about |
|---|---|
| C++98 | templates, the standard containers, exceptions |
| C++11 | `auto`, lambdas, move semantics, smart pointers, `nullptr`, `constexpr`, threads, `override` |
| C++14 | generic lambdas, `make_unique`, looser `constexpr` |
| C++17 | structured bindings, `if constexpr`, `optional`, `variant`, `string_view`, filesystem, guaranteed elision |
| C++20 | concepts, ranges, coroutines, modules, `<=>`, `span`, `format`, `jthread` |
| C++23 | `expected`, `print`, `generator`, `ranges::to`, explicit object parameter |

A new standard has appeared every three years since C++11. Compilers need time to support all of it. In a real project you use what your oldest compiler can do.

### Numbers and complexities to have ready

| Fact | Value |
|---|---|
| `std::sort` | O(n log n), not stable |
| `unordered_map` lookup | O(1) average, O(n) worst |
| `map` lookup | O(log n) |
| `vector::push_back` | O(1) amortized |
| `nth_element` | O(n) average |
| `priority_queue` push and pop | O(log n) |
| size of `unique_ptr` | one pointer with the default deleter |
| size of `shared_ptr` | two pointers on common systems |
| cache line | usually 64 bytes |

### Exercise

Answer this in at most five sentences, aloud, and then compare: "When would you choose a `shared_ptr`?"

### Solution

A strong answer: "Only when several parts truly own an object together and I cannot say which one ends last, for example a picture that several windows show. By default I use a value or a `unique_ptr`, because then the lifetime is clear and there is no counter. `shared_ptr` costs an extra control block and atomic counting. Cycles leak, so one direction must be a `weak_ptr`. For functions that only use the object, I pass a reference." It names the default, the reason, the cost and the danger.

### Key points

- Answer with what it is, why it exists and when it goes wrong.
- Ask about limits before you write, and test the edges aloud.
- Know which standard brought the features that you mention.
- Say what you do not know, and reason from there.

### Questions

Question: Which C++20 features do you find most useful, and why?
Answer: Name two or three with a reason. For example, concepts give clear errors at the call and document templates. Ranges and std::erase_if make common loops shorter and safer. std::jthread joins by itself, so an exception cannot end the program through a forgotten join. std::span replaces a pointer with a separate length.

Question: What are the main differences between C and C++?
Answer: C++ adds classes with constructors and destructors, templates, overloading, exceptions, references and a large library of containers and algorithms. The most important one in practice is RAII: cleanup is tied to object lifetime. Much C code compiles as C++, but not all of it, for example the implicit conversion from void* is not allowed.

Question: What do you look for when you review C++ code?
Answer: Ownership first: who frees each resource, and are there raw new or stored pointers and references that can dangle. Then copies by accident, missing const, unchecked input and index arithmetic, shared data without a lock, and missing tests for the edges. Layout is left to a formatter.

Question: How do you keep a large C++ code base safe?
Answer: Warnings as errors, sanitizer builds for all tests, static analysis, and rules such as no owning raw pointers. Prefer types that make mistakes impossible, like unique_ptr, span and enum class. Fuzz everything that parses foreign input, and review changes with these points in mind.

## Classes you should be able to write
Two tasks come up again and again: write a vector and write a smart pointer. They test whether you understand construction, destruction, copying, moving and exceptions together.

You need not write them without a mistake at the first try. The interviewer wants to see an order in your work. Start with the data members and say what is always true for them. For the vector: `data_` is null or points to memory for `capacity_` items, and the first `size_` places hold living objects. Then write the constructor and the destructor, because they show who owns what. Then copying and moving. Only then come the functions that the user calls. At each step say which operation can throw and what state is left behind.

If time is short, ask which part interests them most, and describe the rest in words. A correct class with four functions is better than ten half-finished ones.

### A small vector

The important part of a real vector is that memory and objects are separate things. When the capacity is 10 and the size is 3, only three objects exist. `new T[10]` would create ten objects, so it is wrong here: it needs a default constructor and does useless work. `std::allocator` gives raw memory, `std::construct_at` builds an object in it, and `std::destroy_n` ends objects without freeing the memory.

```cpp
#include <algorithm>
#include <iostream>
#include <memory>
#include <string>
#include <utility>

template <typename T>
class SmallVector {
public:
    SmallVector() = default;
    SmallVector(const SmallVector& other) {
        reserve(other.size_);
        for (const T& item : other) push_back(item);
    }
    SmallVector(SmallVector&& other) noexcept { swap(other); }
    SmallVector& operator=(SmallVector other) noexcept {
        swap(other);
        return *this;
    }
    ~SmallVector() {
        std::destroy_n(data_, size_);
        if (data_) std::allocator<T>{}.deallocate(data_, capacity_);
    }

    void push_back(T item) {
        if (size_ == capacity_) reserve(std::max<std::size_t>(1, capacity_ * 2));
        std::construct_at(data_ + size_, std::move(item));
        ++size_;
    }
    void reserve(std::size_t wanted) {
        if (wanted <= capacity_) return;
        T* fresh = std::allocator<T>{}.allocate(wanted);
        std::uninitialized_move_n(data_, size_, fresh);
        std::destroy_n(data_, size_);
        if (data_) std::allocator<T>{}.deallocate(data_, capacity_);
        data_ = fresh;
        capacity_ = wanted;
    }
    T& operator[](std::size_t i) { return data_[i]; }
    const T* begin() const { return data_; }
    const T* end() const { return data_ + size_; }
    std::size_t size() const { return size_; }
    std::size_t capacity() const { return capacity_; }

private:
    void swap(SmallVector& other) noexcept {
        std::swap(data_, other.data_);
        std::swap(size_, other.size_);
        std::swap(capacity_, other.capacity_);
    }
    T* data_ = nullptr;
    std::size_t size_ = 0;
    std::size_t capacity_ = 0;
};

int main() {
    SmallVector<std::string> words;
    for (const char* w : {"red", "green", "blue"}) words.push_back(w);
    SmallVector<std::string> copy = words;
    copy[0] = "black";
    const SmallVector<std::string> moved = std::move(words);
    std::cout << moved.size() << moved.capacity() << words.size() << " ";
    for (const auto& w : moved) std::cout << w << " ";
    std::cout << copy[0] << "\n";
}
```

Output:
```text
340 red green blue black
```

Points to say while you write it:

- `push_back` takes the item by value. If somebody pushes an item of the same vector, the copy is made before the memory moves.
- The assignment operator takes its argument by value and swaps. One function covers copy and move assignment.
- `reserve` moves the items. If a move threw in the middle, some items would be lost. The real vector uses `std::move_if_noexcept`, which copies in that case. If `uninitialized_move_n` throws here, `fresh` also leaks. Say this before the interviewer does.
- If the copy constructor throws halfway, the destructor does not run, so the memory would leak. A real implementation keeps the memory in a member object of its own.

### A shared pointer

```cpp
#include <iostream>
#include <utility>

template <typename T>
class Shared {
public:
    explicit Shared(T* object) : object_(object), count_(nullptr) {
        try {
            count_ = new long(1);
        } catch (...) {
            delete object;
            throw;
        }
    }
    Shared(const Shared& other) noexcept
        : object_(other.object_), count_(other.count_) {
        if (count_) ++*count_;
    }
    Shared(Shared&& other) noexcept
        : object_(std::exchange(other.object_, nullptr)),
          count_(std::exchange(other.count_, nullptr)) {}
    Shared& operator=(Shared other) noexcept {
        std::swap(object_, other.object_);
        std::swap(count_, other.count_);
        return *this;
    }
    ~Shared() {
        if (count_ && --*count_ == 0) {
            delete object_;
            delete count_;
        }
    }
    T& operator*() const { return *object_; }
    T* operator->() const { return object_; }
    long use_count() const { return count_ ? *count_ : 0; }
private:
    T* object_;
    long* count_;
};

struct Noisy {
    int id;
    ~Noisy() { std::cout << "free " << id << "\n"; }
};

int main() {
    Shared<Noisy> a(new Noisy{1});
    Shared<Noisy> b(new Noisy{2});
    Shared<Noisy> c = a;
    std::cout << a.use_count() << b.use_count() << "\n";
    b = a;
    std::cout << a.use_count() << " " << b->id << "\n";
}
```

Output:
```text
21
free 2
3 1
free 1
```

What differs from the real one? The counter is not atomic, so two threads that copy it have a data race. There is no weak count, no custom deleter, and no single allocation as in `make_shared`. The increment can be a relaxed atomic operation. The decrement needs acquire and release, so that all uses of the object happen before its deletion.

### Follow-up questions you should expect

After the vector: why does the capacity double, and what would happen with a fixed step? What does `push_back` do to iterators? How would `erase` work, and what does it cost? After the shared pointer: how would you add a weak pointer? You would keep a second count in the block, free the object when the owners reach zero, and free the block when both counts are zero. How does `make_shared` save an allocation? It puts the object and the counts into one block. Prepare these answers together with the code, because the questions nearly always follow.

### Exercise

Write a `UniquePtr<T>` with constructor, destructor, move constructor, move assignment, `get`, `*`, `->`, `release` and `reset`. Copying must be impossible. Show that a move leaves the source empty.

### Solution

```cpp
#include <iostream>
#include <utility>

template <typename T>
class UniquePtr {
public:
    explicit UniquePtr(T* p = nullptr) noexcept : p_(p) {}
    ~UniquePtr() { delete p_; }
    UniquePtr(const UniquePtr&) = delete;
    UniquePtr& operator=(const UniquePtr&) = delete;
    UniquePtr(UniquePtr&& other) noexcept : p_(other.release()) {}
    UniquePtr& operator=(UniquePtr&& other) noexcept {
        reset(other.release());
        return *this;
    }
    T* get() const noexcept { return p_; }
    T& operator*() const { return *p_; }
    T* operator->() const noexcept { return p_; }
    T* release() noexcept { return std::exchange(p_, nullptr); }
    void reset(T* p = nullptr) noexcept { delete std::exchange(p_, p); }
private:
    T* p_;
};

int main() {
    UniquePtr<int> a(new int(5));
    UniquePtr<int> b = std::move(a);
    std::cout << (a.get() == nullptr) << *b << "\n";
    b = std::move(b);
    std::cout << *b << "\n";
}
```

Output:
```text
15
5
```

Assigning to itself is safe: `release` empties the pointer first, and `reset` then deletes null and stores the pointer again. `delete` on a null pointer does nothing.

### Key points

- A vector separates raw memory from living objects.
- An assignment operator that takes its argument by value and swaps covers copy and move.
- `std::exchange` makes move constructors short and correct.
- Name the weak points of your own code: exceptions during growth, counters that are not atomic.

### Questions

Question: Why does a vector not use new T[capacity] for its memory?
Answer: That would construct an object in every place, including the unused ones. It would need a default constructor and waste work. A vector allocates raw memory and constructs items one by one as they are added, and destroys them one by one when they are removed.

Question: Why is the counter of a shared_ptr atomic, and what memory order does it need?
Answer: Copies in different threads change the same counter. The increment can be relaxed, since a new owner comes from an existing one. The decrement needs release, and the last one needs acquire before deleting, so that every earlier use of the object by other threads happens before the deletion.

Question: How does an assignment operator that takes its parameter by value work?
Answer: The argument is copied or moved into the parameter before the body runs. The body swaps the contents and returns. The old contents are destroyed with the parameter. It handles self-assignment and, since the copy is made first, gives the strong guarantee.

## Tricky code and longer scenarios
The last lesson trains two things: seeing what is wrong in a few lines, and talking through an open problem in a clear order.

### What does it print?

Try each one before you read on.

```cpp
#include <iostream>
#include <string>
#include <vector>

struct Base {
    Base() { hello(); }
    virtual ~Base() = default;
    virtual void hello() const { std::cout << "base "; }
    void show(int n = 1) const { std::cout << "B" << n << " "; }
};
struct Derived : Base {
    void hello() const override { std::cout << "derived "; }
    void show(int n = 2) const { std::cout << "D" << n << " "; }
};

int main() {
    Derived d;
    const Base& b = d;
    b.hello();
    b.show();
    d.show();
    std::cout << "\n";

    std::vector<int> v{1, 2, 3};
    auto total = 0u;
    for (int n : v) total += n;
    std::cout << (total - 7 > 0) << " " << sizeof(char) << " "
              << (std::string("b") > "a") << "\n";

    int i = 5;
    auto by_value = [i] { return i; };
    auto by_reference = [&i] { return i; };
    i = 6;
    std::cout << by_value() << by_reference() << "\n";
}
```

Output:
```text
base derived B1 D2
1 1 1
56
```

The constructor of `Base` calls its own version, because `Derived` does not exist yet. `show` is not virtual, so the type of the reference decides. If it were virtual, `b.show()` would run the derived function but with the default argument of the **base**, since default arguments are chosen while compiling. `0u` makes `total` unsigned, so `6 - 7` wraps around to a huge number.

### What is wrong?

| Code | Problem |
|---|---|
| `const char* p = make_name().c_str();` | the temporary string dies at the end of the line, so p dangles |
| `for (auto x : big) x.update();` | changes copies |
| `v.push_back(v[0]); int& r = v[0]; v.push_back(1); r = 2;` | r may be invalid after the second push_back |
| `if (a < b < c)` | compares a bool with c |
| `std::unique_ptr<int> p(new int[5]);` | uses the wrong delete, `unique_ptr<int[]>` is right |
| `delete this_object; this_object->log();` | use after free |
| `std::string s = nullptr;` | undefined behavior, and an error since C++23 |
| `memset(&order, 0, sizeof order);` for a class with a string | destroys the inner state of the string |
| `while (n --> 0)` with an unsigned n | works: it is `n-- > 0`, but n has wrapped around after the loop |

### A plan for open questions

For a longer scenario, go through the same steps every time. Clarify the goal and the numbers. Describe the simple solution. Say where it breaks. Improve that point only. Name how you would test and watch it. Speak in this order, and the interviewer can follow and steer.

**Scenario: memory grows for days until the service is killed.** First, find out whether it is a leak or growth by design, such as a cache without a limit. Compare the memory with the number of entries in the known containers. Run the tests with AddressSanitizer, which reports leaks at the end. For a running service, use a heap profiler and compare two snapshots. In modern C++, a classic leak is often a cycle of `shared_ptr`, a map that is never cleaned, or a detached task that keeps a capture alive. Memory that was freed can also stay with the allocator, because it is split into small pieces. Then the size stops growing after a while.

**Scenario: a function must run in 50 microseconds and sometimes takes 5 milliseconds.** The average is fine, the outliers are not. Suspects are allocations that need the system, a lock held by another thread, the operating system moving the thread away, page faults on memory that is touched for the first time, and a hash table that grows. Measure the slowest 1 percent and not the average. Then allocate everything at the start, use fixed-size buffers, take locks off that path, and move logging to another thread through a queue.

### Exercise

Design in words: a logger class for many threads. Callers must not wait for the disk. Messages must not be lost at a normal shutdown. Say which types you use, what happens when the disk is slow, and how you test it.

### Solution

Callers format the message and put it into a queue that is protected by a mutex with a condition variable. One `std::jthread` takes all waiting messages at once by swapping the queue with an empty one under the lock, and writes them outside the lock. So the lock is held only for a very short time. The destructor sets a closing flag, wakes the writer, and joins. The writer leaves only when the queue is empty, so nothing is lost.

If the disk is slow, the queue would grow without end. So it has a limit, and the class has a policy: wait, or drop messages below the level "warning" and count how many were dropped. The logger writes to a `std::ostream&`, so tests use a string stream. They check the number and the order of the messages of each thread, a shutdown with a full queue, and a run under the thread sanitizer. After a crash the last messages can be missing. If that is not acceptable, important messages must be written directly.

### Key points

- Virtual calls in constructors, default arguments and unsigned arithmetic are the favorite traps.
- Look for temporaries that die too early and references into containers that change.
- For open questions: clarify, simple solution, where it breaks, improve, test and watch.
- Talk about the slowest cases and not only about the average.

### Questions

Question: A class has a virtual function with a default argument, and the derived class overrides it with another default. Which default is used in a call through a base reference?
Answer: The one of the base. The function body is chosen at run time by the real type, but default arguments are filled in while compiling, from the type of the expression. So the derived function runs with the base's default. Do not change default arguments in overrides.

Question: The service crashes once a day in a random place. How do you proceed?
Answer: A changing place suggests damaged memory or a data race, so the crash is far from the cause. Collect core dumps and compare them, then run the tests and a copy of real traffic under the address sanitizer and, in a separate build, the thread sanitizer. Check recent changes around threads and lifetimes. Once found, add a test that fails without the fix.

Question: You must speed up an existing C++ program by a factor of two. Where do you start?
Answer: With a clear goal and a repeatable measurement on an optimized build. A profiler shows the few functions that take most of the time. Then I look for a better algorithm, fewer allocations and copies, and better memory layout, in this order, and measure after every change. Threads come last, because they add complexity and help only the part that can run in parallel.

Question: Would you rewrite a working C module in C++?
Answer: Not without a reason such as frequent bugs or planned changes. A gradual way is safer: compile it as it is, put a small C++ class with RAII around its interface, add tests at this border, and then replace the inside piece by piece. Each step can be released, and the risk stays small.

Question: How do you design a class interface that is hard to use wrongly?
Answer: Make invalid states impossible: a constructor that establishes the invariant, private data, and types like enum class or small structs in place of bare ints and bools. Show ownership in the signature, use const and nodiscard, and offer one operation where check and act belong together. Then the compiler finds most mistakes.
