---
title: Errors and undefined behavior
level: intermediate
---

## Exceptions and when to use them
Files are missing, networks fail and users type nonsense. A function that cannot do its job must tell its caller. C++ has two main ways: throw an **exception**, or return a value that says "failed". This lesson explains the first one and compares it with the second.

`throw` creates an exception object and leaves the function at once. The program goes back through the calling functions, destroys their local objects, and stops at the first `try` block with a matching `catch`. If there is none, `std::terminate` ends the program.

```cpp
#include <iostream>
#include <stdexcept>
#include <string>

class ConfigError : public std::runtime_error {
public:
    ConfigError(const std::string& key, const std::string& reason)
        : std::runtime_error(key + ": " + reason), key_(key) {}
    const std::string& key() const { return key_; }
private:
    std::string key_;
};

int read_port(const std::string& text) {
    try {
        const int port = std::stoi(text);
        if (port < 1 || port > 65535) throw ConfigError("port", "out of range");
        return port;
    } catch (const std::invalid_argument&) {
        throw ConfigError("port", "not a number");
    }
}

int main() {
    for (const std::string text : {"8080", "abc", "70000"}) {
        try {
            std::cout << read_port(text) << "\n";
        } catch (const ConfigError& error) {
            std::cout << error.what() << " [" << error.key() << "]\n";
        } catch (const std::exception& error) {
            std::cout << "unexpected: " << error.what() << "\n";
        }
    }
}
```

Output:
```text
8080
port: not a number [port]
port: out of range [port]
```

### The rules

- Throw objects of classes that derive from `std::exception`. You could throw an `int`, but nobody could handle it well.
- Catch by `const` reference. Catching by value would slice the object to the base class.
- The `catch` blocks are tried from top to bottom. Put the special classes first and `std::exception` last. `catch (...)` catches everything and is meant for the outermost level.
- `throw;` without an object, inside a `catch`, passes on the same exception. `throw error;` would make a new copy, perhaps of the base type only.
- `what()` gives the message.

`read_port` shows a useful pattern: it catches a low-level error and throws one that means something to its caller. The caller should not need to know that `std::stoi` was used.

### The standard types

| Type | Meaning |
|---|---|
| `std::logic_error` | a mistake in the program, for example `invalid_argument`, `out_of_range` |
| `std::runtime_error` | something from outside went wrong, for example `overflow_error`, `system_error` |
| `std::bad_alloc` | no memory for `new` |
| `std::bad_cast` | a failed `dynamic_cast` to a reference |

### Where to catch

Catch only where you can do something useful: try again, choose a default, show a message, answer a request with an error. Most functions should neither catch nor mention exceptions. They let them pass and rely on RAII for the cleanup. A `catch` that is empty hides bugs. In a server, catch around the handling of one request, so that one bad request does not end the whole process.

An exception must not leave the function that a `std::thread` runs, because that ends the program. It must also not pass through C code.

### Exceptions or error values

| Situation | Better choice |
|---|---|
| a constructor cannot do its work | exception |
| rare failure, handled far away | exception |
| failure is common and expected, such as a missing key | `optional` or an error value |
| the direct caller must decide at once | `expected` or an error value |
| code for devices or games that is built without exceptions | error value |
| a mistake by the programmer | `assert`, not an exception |

In common implementations, code that does not throw runs at almost full speed. Throwing itself is slow, often thousands of times slower than a normal return. So never use exceptions for ordinary control flow, such as leaving a loop.

An ignored exception ends the program, so it cannot be overlooked. An ignored return value is silent. Mark functions whose result must be used with `[[nodiscard]]`, and the compiler warns when somebody drops it.

`assert(condition)` from `<cassert>` stops the program when the condition is false. It documents what must be true. It disappears when the program is built with `NDEBUG`, which release builds usually define, so never put work with an effect inside it.

### Exercise

Write `double average(const std::vector<double>& v)` that throws `std::invalid_argument` for an empty vector, and a `main` that prints the average of `{2, 4}` and the message for an empty one.

### Solution

```cpp
#include <iostream>
#include <numeric>
#include <stdexcept>
#include <vector>

double average(const std::vector<double>& v) {
    if (v.empty()) throw std::invalid_argument("average of no values");
    return std::accumulate(v.begin(), v.end(), 0.0) / v.size();
}

int main() {
    try {
        std::cout << average({2, 4}) << "\n";
        std::cout << average({}) << "\n";
    } catch (const std::invalid_argument& error) {
        std::cout << "error: " << error.what() << "\n";
    }
}
```

Output:
```text
3
error: average of no values
```

If empty input is normal in your program, `std::optional<double>` would be the better result type. The choice depends on what the caller expects.

### Key points

- Throw classes derived from `std::exception`, and catch them by const reference.
- Local objects are destroyed while the exception travels up, so RAII does the cleanup.
- Catch only where you can handle the problem.
- Exceptions are for rare failures, and values are for expected ones.
- `throw;` passes on the original exception.

### Questions

Question: Why should you catch exceptions by const reference?
Answer: Catching by value copies the object and slices a derived exception to the type in the catch clause, so its own message or data can be lost. A reference avoids the copy and keeps the real type, so virtual functions such as what() work.

Question: What is the difference between `throw;` and `throw e;` in a catch block?
Answer: `throw;` passes on the exception that is being handled, with its original type. `throw e;` throws a copy of the variable e, whose type is the one in the catch clause, so a derived type may be sliced.

Question: When would you return an error value and not throw?
Answer: When failure is a normal and frequent outcome that the direct caller handles, such as a lookup or parsing user input, or when exceptions are switched off in the project. optional says that there is no value, and expected also carries the reason.

Question: What happens if no catch block matches an exception?
Answer: std::terminate is called, which by default ends the program with abort. It is implementation-defined whether the local objects are destroyed first, so you cannot rely on cleanup in that case.

## Exception safety and noexcept
If a function can fail in the middle, what state does it leave behind? **Exception safety** is the answer to this question. It is about more than exceptions, because the same thought applies to every early return.

There are four levels.

| Level | Promise |
|---|---|
| no-throw | it never fails |
| strong | if it fails, nothing has changed |
| basic | if it fails, nothing leaks and every object is still valid, but values may have changed |
| none | anything may be broken |

Every function should give at least the basic guarantee. RAII gives you most of it for free. The strong one is worth it for operations that users see as one step, such as "place the order".

### Do the risky work first

The recipe for the strong guarantee has two steps. Do everything that can fail on the side. Then change the real object with operations that cannot fail.

```cpp
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

class Catalog {
public:
    void add_all(const std::vector<std::string>& names) {
        std::vector<std::string> next = names_;
        for (const std::string& name : names) {
            if (name.empty()) throw std::invalid_argument("empty name");
            next.push_back(name);
        }
        names_.swap(next);
    }
    std::size_t size() const { return names_.size(); }
private:
    std::vector<std::string> names_;
};

int main() {
    Catalog catalog;
    catalog.add_all({"cup", "pen"});
    try {
        catalog.add_all({"lamp", "", "desk"});
    } catch (const std::invalid_argument& error) {
        std::cout << error.what() << "\n";
    }
    std::cout << catalog.size() << "\n";
}
```

Output:
```text
empty name
2
```

If `add_all` had pushed directly into `names_`, the catalog would now hold `lamp` but not `desk`: half of an operation. The copy costs time. When the lists are large and the caller does not need all or nothing, choose the basic guarantee and say so in the comment.

The order of statements is often enough. Compare `count_ += 1; items_.push_back(x);` with `items_.push_back(x); count_ += 1;`. In the first form a failed allocation leaves a wrong count. In the second form nothing has changed.

### noexcept

`noexcept` after the parameter list promises that a function does not let an exception out. If one tries to leave it anyway, the program ends through `std::terminate`. The compiler does not check your promise, so give it only when it is true.

It is not just a comment. The library asks for it and changes its behavior.

```cpp
#include <iostream>
#include <vector>

template <bool Safe>
struct Item {
    Item() = default;
    Item(const Item&) { ++copies; }
    Item(Item&&) noexcept(Safe) { ++moves; }
    inline static int copies = 0;
    inline static int moves = 0;
};

template <typename T>
void grow(const char* name) {
    std::vector<T> v(3);
    v.reserve(v.capacity() + 1);
    std::cout << name << " copies " << T::copies << " moves " << T::moves << "\n";
}

int main() {
    grow<Item<false>>("may throw:");
    grow<Item<true>>("noexcept: ");
}
```

Output:
```text
may throw: copies 3 moves 0
noexcept:  copies 0 moves 3
```

When a vector grows, it wants to keep the strong guarantee. If the second of three moves threw, the first item would already have left the old block. So a vector moves only if the move cannot throw, or if there is no copy constructor. `noexcept(Safe)` is the form with a condition: the promise holds if the constant in the parentheses is true.

Mark these as `noexcept`: move constructors and move assignments, `swap`, and destructors, which have it by default. Simple getters may have it. Do not add it everywhere. To remove it later changes the interface, and a function that today cannot fail may need to allocate memory tomorrow.

### Two resources, one constructor

What if a constructor needs two resources and the second one fails? The destructor does not run, since the object was never complete. But members that are already built are destroyed. So if each resource is held by its own member object, such as a `unique_ptr`, nothing leaks. With two plain pointers and two `new`, the first block leaks. This is one more reason to let each class manage one resource at most.

### A guard for one place

Sometimes you must undo something and there is no ready class for it. A small **scope guard** runs a function at the end of the block.

```cpp
#include <iostream>
#include <utility>

template <typename F>
class ScopeGuard {
public:
    explicit ScopeGuard(F action) : action_(std::move(action)) {}
    ~ScopeGuard() { if (active_) action_(); }
    void dismiss() { active_ = false; }
    ScopeGuard(const ScopeGuard&) = delete;
    ScopeGuard& operator=(const ScopeGuard&) = delete;
private:
    F action_;
    bool active_ = true;
};

bool transfer(int& from, int& to, int amount) {
    from -= amount;
    ScopeGuard undo([&] { from += amount; });
    if (to + amount > 100) return false;
    to += amount;
    undo.dismiss();
    return true;
}

int main() {
    int a = 80;
    int b = 50;
    std::cout << transfer(a, b, 70) << " " << a << " " << b << "\n";
    std::cout << transfer(a, b, 30) << " " << a << " " << b << "\n";
}
```

Output:
```text
0 80 50
1 50 80
```

When the transfer is complete, `dismiss` turns the guard off. The type `F` is found by the compiler from the constructor argument.

### Exercise

`void Cart::replace(std::vector<int> ids)` should first check that no id is negative, throw if one is, and keep the old content in that case. Write it in as few lines as you can.

### Solution

```cpp
#include <algorithm>
#include <iostream>
#include <stdexcept>
#include <utility>
#include <vector>

class Cart {
public:
    void replace(std::vector<int> ids) {
        if (std::ranges::any_of(ids, [](int id) { return id < 0; })) {
            throw std::invalid_argument("negative id");
        }
        ids_ = std::move(ids);
    }
    std::size_t size() const { return ids_.size(); }
private:
    std::vector<int> ids_{1};
};

int main() {
    Cart cart;
    try { cart.replace({4, -2}); } catch (const std::exception&) {}
    std::cout << cart.size() << " ";
    cart.replace({4, 5});
    std::cout << cart.size() << "\n";
}
```

Output:
```text
1 2
```

The copy is made when the argument is passed, so a failure there does not touch the cart. The check comes next, and the move assignment of a vector cannot fail.

### Key points

- Basic guarantee: no leaks and valid objects. Strong guarantee: all or nothing.
- Do the work that can fail on a copy, then swap or move it into place.
- `noexcept` is a promise that ends the program when it is broken.
- Without `noexcept` on the move constructor, a growing vector copies its items.
- Give each resource its own owning member, so that a half-built object cleans up.

### Questions

Question: What are the exception safety guarantees?
Answer: The no-throw guarantee says that an operation never fails. The strong guarantee says that a failed operation leaves everything as it was. The basic guarantee says that nothing leaks and all objects stay valid, though values may have changed. Every function should offer at least the basic one.

Question: How do you give an operation the strong guarantee?
Answer: Make a copy or build the new state separately, where exceptions do no harm. When everything has succeeded, put it in place with an operation that cannot throw, such as swap or a noexcept move. The price is the extra copy.

Question: What happens when a noexcept function throws?
Answer: If the exception would leave the function, std::terminate is called and the program ends. Callers cannot catch it. An exception that is thrown and caught inside the function is fine.

Question: A constructor allocates two blocks with new, and the second allocation throws. What leaks, and how do you prevent it?
Answer: The destructor does not run for an object whose constructor failed, so the first block leaks if it is held by a raw pointer. If each block is owned by its own member, such as a unique_ptr or vector, the finished members are destroyed and nothing leaks.

## Undefined behavior and how to avoid it
The C++ standard describes what a correct program does. For some mistakes it gives no description at all. This is called **undefined behavior**. It does not mean "a random result". It means that the standard makes no promise about the whole program: it may crash, print the right answer, print a wrong one, or seem fine until you change the compiler.

Why would a language allow this? Checking every index and every addition costs time. C++ leaves the check to you, and compilers use the freedom to make programs faster.

### The optimizer believes you

The surprising part is that the compiler assumes that undefined behavior never happens, and builds on this assumption.

```cpp
int read(const int* p) {
    int value = *p;
    if (p == nullptr) return -1;
    return value;
}
```

The first line follows `p`. If `p` were null, that would be undefined behavior, so the compiler may conclude that `p` is not null. Then the test is useless, and an optimizing compiler may remove it. In a debug build the check seems to work, and in the release build it is gone. The check must come before the use.

The same happens with signed overflow. `if (x + 100 < x)` looks like a test for overflow. The compiler may assume that a signed addition never overflows, so the condition is always false and disappears.

### The common cases

| Mistake | Prevention |
|---|---|
| reading or writing outside an array or vector | `at()`, range loops, `std::span`, algorithms |
| using an object after its end | clear ownership, no references to locals |
| dereferencing a null pointer or empty optional | test first, use references |
| reading an uninitialized variable | initialize always |
| signed integer overflow | check first, use a wider type |
| dividing an integer by zero | test the divisor |
| shifting by a negative number or by the width of the type or more | test the count |
| data race between threads | mutex or atomic |
| deleting twice, or with the wrong form | smart pointers and containers |
| no `return` in a function with a result | warnings as errors |
| reading memory through a pointer of an unrelated type | `std::bit_cast`, `std::memcpy` |
| changing an object that was created `const` | do not cast `const` away |

Do not mix this up with two weaker terms. **Unspecified behavior** has several allowed results, for example the order in which function arguments are evaluated. **Implementation-defined behavior** is chosen and documented by the compiler, for example the size of `long`. Both are legal, but do not depend on them in portable code.

### Checking before the operation

```cpp
#include <iostream>
#include <limits>
#include <optional>

std::optional<int> add(int a, int b) {
    using Limits = std::numeric_limits<int>;
    if (b > 0 && a > Limits::max() - b) return std::nullopt;
    if (b < 0 && a < Limits::min() - b) return std::nullopt;
    return a + b;
}

int middle(int low, int high) {
    return low + (high - low) / 2;
}

int main() {
    const int big = std::numeric_limits<int>::max();
    std::cout << add(2, 3).value_or(-1) << " " << add(big, 1).has_value() << "\n";
    std::cout << (middle(big - 10, big) == big - 5) << "\n";
}
```

Output:
```text
5 0
1
```

The test is written so that it cannot overflow by itself. The second function computes the middle of two positions. The simple form `(low + high) / 2` overflows for large values. This bug sat in many real binary searches for years. `std::midpoint` from `<numeric>` does it for you.

### Order of evaluation

In `f(a(), b())` the calls to `a` and `b` may happen in either order. That is only a problem when they influence each other. Worse is `i = i++ + 1` or `v[i] = i++` in older versions of the language, and `f(i++, i++)` still has no fixed order. Do not change a variable twice, or change and read it, in one expression.

### Tools that find it

You will not find these mistakes by reading alone. Compilers can add checks to the program, the **sanitizers**.

```bash
g++ -std=c++20 -g -O1 -fsanitize=address,undefined app.cpp -o app
./app
```

AddressSanitizer reports use after free, reads outside a block, and on Linux also leaks. UndefinedBehaviorSanitizer reports overflow, bad shifts and null pointers. Both report the line of the mistake, and the first one also prints where the memory was allocated and freed. AddressSanitizer stops the program at the first error. The other one only prints a message and goes on, unless you add `-fno-sanitize-recover`. The program runs about two to three times slower, which is fine for tests. They see only what really happens in a run, so your tests must reach the code. Run the whole test suite with them on every change. Also build with `-O2 -Wall -Wextra`, since some warnings need the optimizer.

### Exercise

Find three mistakes in this function: `int last(const std::vector<int>& v) { int result; for (int i = 0; i <= v.size(); ++i) result = v[i]; return result; }`. Then write a correct one that returns an optional.

### Solution

```cpp
#include <iostream>
#include <optional>
#include <vector>

std::optional<int> last(const std::vector<int>& v) {
    if (v.empty()) return std::nullopt;
    return v.back();
}

int main() {
    std::cout << last({3, 8}).value() << " " << last({}).has_value() << "\n";
}
```

Output:
```text
8 0
```

The loop goes one step too far because of `<=` and reads outside the vector. `result` has no first value, so it would be returned uninitialized if the loop never ran. And `i` is signed while `size()` is unsigned. `v.back()` on an empty vector is undefined behavior too, so the test must come first.

### Key points

- Undefined behavior removes every promise about the program, not only about one value.
- The optimizer assumes it never happens and may delete checks that come too late.
- Test before the operation, never after it.
- Unspecified and implementation-defined behavior are legal but not portable.
- Run the tests with address and undefined behavior sanitizers.

### Questions

Question: What is undefined behavior? Give three examples.
Answer: It is a situation for which the standard makes no promise at all, so the program may do anything. Examples are reading outside an array, signed integer overflow, using an object after it was destroyed, and data races. It often works by luck in one build and fails in another.

Question: Why can a null check be removed by the compiler?
Answer: If the pointer was already dereferenced before the check, the compiler may assume that it is not null, because otherwise the behavior would be undefined. The check is then always false and is removed as dead code. Check before the first use.

Question: What is the difference between undefined, unspecified and implementation-defined behavior?
Answer: Undefined behavior has no limits on the result. Unspecified behavior is one of several allowed results, and the compiler need not say which, such as the order of evaluating arguments. Implementation-defined behavior is chosen and documented by the implementation, such as the size of int.

Question: The program is correct in debug mode and crashes in release mode. What do you do?
Answer: Suspect undefined behavior, such as an uninitialized variable or a use after free. Build with address and undefined behavior sanitizers, turn on all warnings and run the failing case. If threads are involved, also run the thread sanitizer.
