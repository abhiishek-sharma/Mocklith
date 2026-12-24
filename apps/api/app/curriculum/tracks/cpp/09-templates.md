---
title: Templates and generic code
level: advanced
---

## Function and class templates
You need the larger of two values, for `int`, for `double` and for `std::string`. Three overloads with the same body would be a waste, and the fourth type would need another one. A **template** is a pattern for a function or class with a type left open. The compiler fills in the type and creates the real code.

```cpp
#include <array>
#include <iostream>
#include <stdexcept>
#include <string>

template <typename T>
const T& larger(const T& a, const T& b) {
    return a < b ? b : a;
}

template <typename T, std::size_t Capacity>
class FixedStack {
public:
    void push(const T& item) {
        if (size_ == Capacity) throw std::length_error("stack is full");
        items_[size_++] = item;
    }
    T pop() {
        if (size_ == 0) throw std::out_of_range("stack is empty");
        return items_[--size_];
    }
    std::size_t size() const { return size_; }
private:
    std::array<T, Capacity> items_{};
    std::size_t size_ = 0;
};

int main() {
    std::cout << larger(3, 9) << " " << larger<std::string>("ant", "bee") << "\n";
    FixedStack<std::string, 2> stack;
    stack.push("first");
    stack.push("second");
    std::cout << stack.pop() << " " << stack.size() << "\n";
}
```

Output:
```text
9 bee
second 1
```

`template <typename T>` introduces a **type parameter**. `std::size_t Capacity` is a **non-type parameter**, a value that must be known while compiling. `FixedStack<int, 2>` and `FixedStack<int, 3>` are two different types.

### Deduction

In `larger(3, 9)` the compiler finds `T` from the arguments. This is **template argument deduction**. It needs an exact match: `larger(3, 2.5)` fails, because the first argument says `int` and the second says `double`. Write `larger<double>(3, 2.5)`. In the string call the type is given too, since two literals of different lengths would be two array types.

For classes, deduction works from the constructor since C++17: `std::vector v{1, 2, 3};` is a `std::vector<int>`, and `std::pair p{1, 2.5};` finds both types.

`auto` in a parameter list is a short form. `void print(const auto& x)` is a function template since C++20.

### What the compiler does

Each combination of types that you use makes the compiler create one version of the code. This is **instantiation**. It has several results.

- There is no cost at run time. `larger<int>` is as fast as a function written for `int`, and it can be inlined.
- Every version takes space in the program and time to compile. Too many of them is called **code bloat**. Move the parts that do not depend on `T` into a normal function.
- The compiler must see the body when it creates a version. So templates go into headers. If you put the body into a source file, the other files compile, and the linker then reports an undefined reference.
- Member functions of a class template are created only if they are used. So `std::list<T>` works for a type without `<`, as long as you do not call `sort`.

There is a way to keep a body in one source file: an **explicit instantiation** such as `template class FixedStack<int, 8>;`. Then only those listed types can be used by others.

### Two-step checking

The compiler checks a template twice. First without the type: syntax, and names that do not depend on `T`. Then for each concrete type. An error in the second step appears deep in the body and mentions code you did not write. Read such messages from your own line, the one marked "required from here".

Inside a template, a name that depends on `T` and stands for a type may need the word `typename`, because the compiler cannot know yet whether it is a type or a value: `typename T::value_type first = *c.begin();`.

### Generic code makes silent demands

`larger` works only for types with `<`. Nothing in its first line says so. For pointers to characters it even compiles and compares addresses, not text. The next lesson shows how to state the demands. Until then, write them in a comment.

> A `const T&` result refers to one of the arguments. `const auto& m = larger(make_a(), make_b());` keeps a reference to a temporary that is gone after the line. `std::max` has the same trap. Store the result by value.

### Exercise

Write a function template `index_of(const std::vector<T>& items, const T& wanted)` that returns the position or -1. Try it with integers and with strings. Why does `index_of(words, "tea")` fail to compile for a vector of strings, and how can you repair the template?

### Solution

```cpp
#include <iostream>
#include <string>
#include <vector>

template <typename T, typename U>
int index_of(const std::vector<T>& items, const U& wanted) {
    for (std::size_t i = 0; i < items.size(); ++i) {
        if (items[i] == wanted) return static_cast<int>(i);
    }
    return -1;
}

int main() {
    const std::vector<std::string> words{"milk", "tea"};
    std::cout << index_of(words, "tea") << index_of(std::vector{4, 5}, 9) << "\n";
}
```

Output:
```text
1-1
```

With one parameter `T`, the vector says `std::string` and the literal says "array of 4 characters", so deduction fails. A second type parameter allows any type that can be compared with the items, and it avoids building a string.

### Key points

- A template is a pattern, and the compiler creates real code for each set of types used.
- There is no run-time cost, but compile time and program size grow.
- Template bodies belong in headers.
- Deduction needs matching types and does not convert.
- Unused member functions of a class template are not instantiated.

### Questions

Question: Why are templates usually defined in header files?
Answer: The compiler creates the code for each type at the place of use and needs the full body for that. If the body is in another source file, the call compiles but no version is created, and the linker reports an undefined reference. The exception is explicit instantiation for a fixed list of types.

Question: What is the difference between templates and virtual functions as forms of polymorphism?
Answer: Templates are resolved while compiling: each type gets its own code, calls can be inlined, and the types need no common base. Virtual functions are resolved at run time through a table, need inheritance and allow mixed types in one container. Templates cost compile time and code size, virtual calls cost an indirection.

Question: Why does max(3, 2.5) not compile?
Answer: Both parameters use the same type T. Deduction gives int for the first and double for the second, and no conversion is tried. State the type, as in `std::max<double>(3, 2.5)`, or make the arguments the same type.

## Concepts and constraints
A template without limits accepts every type and complains only when the body does not work. The message then comes from the inside of a library function, and it can fill the screen. Before C++20, people limited templates with clever tricks. Now there is a direct way: a **concept** is a named requirement on a type.

```cpp
#include <concepts>
#include <iostream>
#include <string>
#include <vector>

template <typename T>
concept Priced = requires(const T& item) {
    { item.price() } -> std::convertible_to<int>;
    { item.name() } -> std::same_as<const std::string&>;
};

class Lamp {
public:
    int price() const { return 30; }
    const std::string& name() const { return name_; }
private:
    std::string name_ = "lamp";
};

template <Priced T>
int total(const std::vector<T>& items) {
    int sum = 0;
    for (const T& item : items) sum += item.price();
    return sum;
}

int main() {
    std::cout << total(std::vector<Lamp>(3)) << "\n";
    std::cout << Priced<Lamp> << Priced<int> << "\n";
}
```

Output:
```text
90
10
```

`total(std::vector<int>{1})` is now rejected at the call. The message says that `int` does not satisfy `Priced`, and why. The class `Lamp` does not mention the concept. Any type with the right functions fits. That is different from an interface, where a class must inherit.

### The requires expression

`requires(const T& item) { ... }` asks whether some code would compile. It is never run. It can hold four kinds of requirement.

| Form | Asks |
|---|---|
| `item.price();` | does this expression compile? |
| `{ item.price() } -> std::convertible_to<int>;` | does it compile, and does the result fit? |
| `typename T::value_type;` | does this type exist? |
| `requires sizeof(T) <= 16;` | is this condition true? |

A common mistake is to write `sizeof(T) <= 16;` without the second `requires`. That only asks whether the expression compiles, which it always does, whatever the size is.

### Four places to write a constraint

```cpp
template <std::integral T> T half(T n) { return n / 2; }

template <typename T> requires std::integral<T>
T third(T n) { return n / 3; }

template <typename T>
T quarter(T n) requires std::integral<T> { return n / 4; }

auto fifth(std::integral auto n) { return n / 5; }
```

All four mean the same. Take the first or last for a single simple concept and the `requires` clause for combinations with `&&` and `||`. The third form is also used for member functions of class templates that exist only for some types.

### Ready-made concepts

The headers `<concepts>`, `<iterator>` and `<ranges>` have most of what you need.

| Concept | Means |
|---|---|
| `std::integral`, `std::floating_point` | number types |
| `std::same_as<U>`, `std::convertible_to<U>` | relation to another type |
| `std::copyable`, `std::movable` | can be copied, moved |
| `std::equality_comparable`, `std::totally_ordered` | has `==`, or also `<` and so on |
| `std::invocable<Args...>`, `std::predicate<Args...>` | can be called, gives a bool |
| `std::ranges::range`, `std::ranges::random_access_range` | has begin and end, allows jumps |

### Choosing between overloads

If two templates fit, the compiler takes the one with the stricter constraint. This lets you add a fast version for types that allow it.

```cpp
#include <iostream>
#include <iterator>
#include <list>
#include <ranges>
#include <vector>

template <std::ranges::input_range R>
int count_items(R&& r) {
    std::cout << "step by step: ";
    int n = 0;
    for (auto it = r.begin(); it != r.end(); ++it) ++n;
    return n;
}

template <std::ranges::random_access_range R>
int count_items(R&& r) {
    std::cout << "one subtraction: ";
    return static_cast<int>(r.end() - r.begin());
}

int main() {
    std::cout << count_items(std::list{1, 2, 3}) << "\n";
    std::cout << count_items(std::vector{1, 2}) << "\n";
}
```

Output:
```text
step by step: 3
one subtraction: 2
```

A vector satisfies both. `random_access_range` is built from `input_range` with more conditions, so the compiler knows that it is stricter. This works only with named concepts that build on each other. The plain condition `std::is_integral_v<T>` in two overloads would be ambiguous.

`R&&` is a **forwarding reference**. It accepts temporaries and named objects. A later lesson explains it.

### Before concepts

Older code uses a rule called **SFINAE**: "substitution failure is not an error". If putting a type into the signature gives nonsense, that overload is silently dropped, and the others are tried. People used it with `std::enable_if_t<condition, int> = 0` as an extra template parameter. You should be able to read it. For new code, concepts do the same job with clear messages.

### How strict should a concept be?

Ask for what the algorithm needs, and not for every single expression in the body. A concept like `HasPlusEquals` is too small to mean something. `Number` or `Priced` describe an idea. A concept checks only whether code compiles. That `<` gives a sensible order is a promise by the author of the type.

### Exercise

Define a concept `Addable` for types whose sum has the same type again, and a function template `sum_all(const std::vector<T>&)` that uses it and starts with `T{}`. Use it with `int` and `std::string`.

### Solution

```cpp
#include <concepts>
#include <iostream>
#include <string>
#include <vector>

template <typename T>
concept Addable = std::default_initializable<T> && requires(T a, T b) {
    { a + b } -> std::same_as<T>;
};

template <Addable T>
T sum_all(const std::vector<T>& items) {
    T sum{};
    for (const T& item : items) sum = sum + item;
    return sum;
}

int main() {
    std::cout << sum_all(std::vector{1, 2, 3}) << " "
              << sum_all(std::vector<std::string>{"a", "b"}) << "\n";
    std::cout << Addable<char> << "\n";
}
```

Output:
```text
6 ab
0
```

`char` fails, because the sum of two `char` values is an `int`. The concept makes this visible at the call and not as a strange result.

### Key points

- A concept is a named requirement that is checked at the call, with a clear message.
- A `requires` expression asks whether code compiles and never runs it.
- The stricter of two constrained overloads wins.
- Types satisfy a concept by having the right operations, without inheritance.
- SFINAE with `enable_if` is the older way to the same goal.

### Questions

Question: What problem do concepts solve?
Answer: They put the requirements of a template into its signature. A wrong type is rejected at the call with a readable message, not deep inside the body. They also document the template and let the compiler choose between overloads by what a type can do.

Question: What is SFINAE?
Answer: "Substitution failure is not an error": when putting deduced types into a template's signature gives an invalid type, the template is removed from the candidates and no error is reported. Before C++20 it was used with enable_if to switch overloads on and off. Concepts express the same more clearly.

Question: How is a concept different from an abstract base class?
Answer: A concept is checked while compiling, and a type satisfies it just by having the right operations, without naming it. An abstract class requires inheritance and works at run time through virtual calls. Only the abstract class lets you keep different types behind one pointer type.

## Work at compile time
Some things are known before the program runs: the size of a table, a conversion factor, whether a type is a number. C++ can compute them while compiling. The program then starts with the finished result, and mistakes show up as compile errors.

### constexpr, consteval and constinit

```cpp
#include <array>
#include <iostream>

constexpr int digits(int n) {
    int count = 1;
    while (n >= 10) {
        n /= 10;
        ++count;
    }
    return count;
}

constexpr std::array<int, 8> make_squares() {
    std::array<int, 8> table{};
    for (int i = 0; i < 8; ++i) table[i] = i * i;
    return table;
}

consteval int percent(int value) {
    if (value < 0 || value > 100) throw "percent out of range";
    return value;
}

int main() {
    static_assert(digits(1234) == 4);
    constexpr auto squares = make_squares();
    static_assert(squares[7] == 49);

    int from_user = 98765;
    std::cout << digits(from_user) << " " << squares[5] << " "
              << percent(80) << "\n";
}
```

Output:
```text
5 25 80
```

| Word | Meaning |
|---|---|
| `const` | cannot be changed after it was set, perhaps at run time |
| `constexpr` variable | value known while compiling |
| `constexpr` function | can run while compiling, if the arguments are known, and otherwise runs normally |
| `consteval` function (C++20) | must run while compiling |
| `constinit` variable (C++20) | first value set while compiling, may change later |

`static_assert(condition)` stops the build when the condition is false. In `percent`, the `throw` is never reached at run time. A call such as `percent(120)` would hit it while compiling, and that is an error message. Undefined behavior in a compile-time evaluation is an error too, so `constexpr` tests can find overflow and reads outside an array.

A `constexpr` function may be used with values from the user, as `digits(from_user)` shows. So `constexpr` on a function does not guarantee that it runs early. Only a context that demands a constant does: a `constexpr` variable, a `static_assert`, an array size.

### Asking questions about types

A **type trait** from `<type_traits>` answers a question about a type or gives a changed type.

| Trait | Gives |
|---|---|
| `std::is_integral_v<T>` | true for whole number types |
| `std::is_pointer_v<T>` | true for pointers |
| `std::is_same_v<A, B>` | are they the same type? |
| `std::is_trivially_copyable_v<T>` | may it be copied byte by byte? |
| `std::remove_cvref_t<T>` | T without reference and const |
| `std::common_type_t<A, B>` | a type both convert to |

### if constexpr

In a normal `if`, both branches must compile for every type. **if constexpr** chooses while compiling. Inside a template, the other branch is not even created.

```cpp
#include <iostream>
#include <string>
#include <type_traits>
#include <vector>

template <typename T>
std::string to_text(const T& value) {
    if constexpr (std::is_same_v<T, bool>) {
        return value ? "true" : "false";
    } else if constexpr (std::is_arithmetic_v<T>) {
        return std::to_string(value);
    } else if constexpr (requires(T c) { c.push_back(*c.begin()); }) {
        std::string text = "[";
        for (const auto& item : value) {
            if (text.size() > 1) text += ", ";
            text += to_text(item);
        }
        return text + "]";
    } else {
        return std::string(value);
    }
}

int main() {
    std::cout << to_text(true) << " " << to_text(42) << " "
              << to_text(std::vector<int>{1, 2}) << " " << to_text("plain") << "\n";
}
```

Output:
```text
true 42 [1, 2] plain
```

With a plain `if`, the call for `int` would fail, since `value.begin()` does not exist for a number. Note that a `std::string` would match the third branch here. The order of the branches and the exact tests matter.

### Specialization

You can also write a separate version of a template for certain types. A **full specialization** fixes all parameters. A **partial specialization** fixes some of them and is allowed only for class templates.

```cpp
#include <iostream>

template <typename T>
struct Describe { static constexpr const char* text = "something"; };

template <>
struct Describe<int> { static constexpr const char* text = "int"; };

template <typename T>
struct Describe<T*> { static constexpr const char* text = "pointer"; };

int main() {
    std::cout << Describe<double>::text << " " << Describe<int>::text << " "
              << Describe<char*>::text << "\n";
}
```

Output:
```text
something int pointer
```

This is how many traits are built. For your own types you will most often specialize `std::hash`, so that they work in unordered containers. Do not specialize function templates. An overload is clearer and takes part in overload resolution as expected.

### Limits

Work at compile time makes every build slower, for every developer. It cannot read files or ask the user. Since C++20, `std::vector` and `std::string` can be used inside such a computation, but the memory must be freed before it ends, so the result has to be something like a `std::array`. Use it for tables, checks and constants. Leave large calculations to run time.

### Exercise

Write `constexpr bool is_prime(int n)` and use it to build, while compiling, a `std::array<int, 5>` with the first five prime numbers. Prove with `static_assert` that the last one is 11.

### Solution

```cpp
#include <array>
#include <iostream>

constexpr bool is_prime(int n) {
    if (n < 2) return false;
    for (int d = 2; d * d <= n; ++d) {
        if (n % d == 0) return false;
    }
    return true;
}

constexpr std::array<int, 5> first_primes() {
    std::array<int, 5> found{};
    std::size_t used = 0;
    for (int n = 2; used < found.size(); ++n) {
        if (is_prime(n)) found[used++] = n;
    }
    return found;
}

int main() {
    constexpr auto primes = first_primes();
    static_assert(primes[4] == 11);
    for (int p : primes) std::cout << p << " ";
    std::cout << "\n";
}
```

Output:
```text
2 3 5 7 11
```

The variable is `constexpr`, so the compiler must run the loops itself. The program contains only the finished numbers.

### Key points

- `const` means "does not change", and `constexpr` means "known while compiling".
- A `constexpr` function can also run at run time, and a `consteval` function cannot.
- `static_assert` turns a wrong assumption into a build error.
- `if constexpr` drops the branch that does not apply, so it need not compile for that type.
- Specialize class templates, and overload functions.

### Questions

Question: What is the difference between const and constexpr?
Answer: const says that a variable is not changed after initialization, but the value may come from run time. constexpr says that the value is computed while compiling, so it can be used for array sizes and template arguments. A constexpr function may be evaluated at compile time if its arguments allow it.

Question: What is the difference between constexpr and consteval functions?
Answer: A constexpr function can run while compiling or at run time, depending on the arguments and the context. A consteval function must be evaluated while compiling, and a call with a run-time value is an error.

Question: Why would a normal if not work where if constexpr does?
Answer: In a template, both branches of a normal if must compile for the given type, even if one can never run. if constexpr evaluates the condition while compiling and does not instantiate the other branch. So it may contain operations that the type does not have.

## Forwarding and variadic templates
Functions such as `std::make_unique` and `emplace_back` take any number of arguments of any types and pass them on to a constructor. Two language features make this possible: forwarding references and parameter packs.

### The problem of passing on

Suppose you write a wrapper that passes its argument to another function. A temporary should arrive there as a temporary, so that it can be moved. A named object should arrive as a named object, so that it is not emptied by surprise.

```cpp
#include <iostream>
#include <string>
#include <utility>

void store(const std::string&) { std::cout << "copied\n"; }
void store(std::string&&) { std::cout << "moved\n"; }

template <typename T>
void plain(T&& value) { store(value); }

template <typename T>
void forwarded(T&& value) { store(std::forward<T>(value)); }

int main() {
    std::string name = "Mina";
    plain(std::string("temporary"));
    forwarded(std::string("temporary"));
    forwarded(name);
    forwarded(std::move(name));
}
```

Output:
```text
copied
moved
copied
moved
```

`T&&` looks like an rvalue reference. But when `T` is deduced from this very argument, it is a **forwarding reference** and binds to everything.

- For a named `std::string`, `T` becomes `std::string&`. A reference to a reference collapses: `std::string& &&` is `std::string&`. If one of the two is `&`, the result is `&`.
- For a temporary, `T` becomes `std::string`, and the parameter is `std::string&&`.

Inside the function, `value` has a name. So as an expression it is an lvalue in both cases, and `plain` always copies. `std::forward<T>(value)` looks at `T` and gives back the original kind. This is **perfect forwarding**.

The rule for which one to write: `std::move` for an rvalue reference, `std::forward` for a forwarding reference. Forward each argument only once, in its last use, because it may be empty afterwards.

> `T&&` is a forwarding reference only if `T` is deduced in that call. In `template <typename T> class Box { void put(T&& v); };` the type `T` is already fixed by the class, so `T&&` is a plain rvalue reference. `const T&&` is one too.

### Any number of arguments

`typename... Args` declares a **parameter pack**: zero or more types. `Args&&... args` is the matching pack of parameters. The three dots after an expression expand it, once for each member of the pack.

```cpp
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct User {
    User(std::string n, int a) : name(std::move(n)), age(a) {}
    std::string name;
    int age;
};

template <typename T, typename... Args>
std::unique_ptr<T> create(Args&&... args) {
    std::cout << "with " << sizeof...(Args) << " arguments\n";
    return std::unique_ptr<T>(new T(std::forward<Args>(args)...));
}

template <typename... Numbers>
auto sum(Numbers... numbers) {
    return (numbers + ... + 0);
}

template <typename... Items>
void print_all(const Items&... items) {
    ((std::cout << items << " "), ...);
    std::cout << "\n";
}

int main() {
    const auto user = create<User>("Omar", 41);
    print_all(user->name, user->age, 2.5);
    std::cout << sum(1, 2, 3) << " " << sum() << "\n";
}
```

Output:
```text
with 2 arguments
Omar 41 2.5
6 0
```

`std::forward<Args>(args)...` becomes `std::forward<A>(a), std::forward<B>(b)`, and so on. This is nearly the whole of `std::make_unique`.

`(numbers + ... + 0)` is a **fold expression** from C++17. It puts the operator between all members. The `+ 0` gives a value for the empty pack. Folding over a comma, as in `print_all`, does something for each item from left to right.

### The older way: recursion

Before C++17 people took the first argument, handled it, and called the function again with the rest. One extra overload ended the recursion. You will see this in older code and in interview questions about implementing a tuple. With `if constexpr (sizeof...(rest) > 0)` it can also be written in one function.

### Deduction rules to remember

| Parameter | Argument `const int x` gives | Note |
|---|---|---|
| `T` | `T` is `int` | a copy, so const is dropped |
| `T&` | `T` is `const int` | const is kept |
| `const T&` | `T` is `int` | const is already in the parameter |
| `T&&` | `T` is `const int&` | forwarding reference |

`auto` follows the same rules: `auto y = x;` is an `int`, `auto& r = x;` is a `const int&`, and `auto&& f = x;` binds to anything. `decltype(x)` gives the declared type exactly, with const and reference. `decltype(auto)` as a return type keeps a returned reference as a reference, which plain `auto` would turn into a copy.

### Exercise

Write a function template `timed_call(F&& f, Args&&... args)` that prints `start`, calls `f` with the arguments and returns its result. Print `end` after the call, also when the result is `void`. Hint: a small local struct can print in its destructor.

### Solution

```cpp
#include <functional>
#include <iostream>
#include <utility>

template <typename F, typename... Args>
decltype(auto) timed_call(F&& f, Args&&... args) {
    struct Reporter {
        ~Reporter() { std::cout << "end\n"; }
    } reporter;
    std::cout << "start\n";
    return std::invoke(std::forward<F>(f), std::forward<Args>(args)...);
}

int main() {
    const int product = timed_call([](int a, int b) { return a * b; }, 6, 7);
    std::cout << product << "\n";
    timed_call([] { std::cout << "working\n"; });
}
```

Output:
```text
start
end
42
start
working
end
```

`return` of a `void` call is allowed in a function that returns `void`, so one body covers both cases. The destructor runs after the call and even if it throws. `std::invoke` can also call member functions.

### Key points

- `T&&` with a deduced `T` is a forwarding reference and accepts everything.
- A named parameter is an lvalue, so use `std::forward<T>` to restore the original kind.
- A parameter pack holds any number of arguments, and `...` expands it.
- Fold expressions combine a pack with one operator.
- Plain `T` and `auto` drop const and references, and `decltype` keeps them.

### Questions

Question: What is the difference between std::move and std::forward?
Answer: std::move always casts to an rvalue. std::forward<T> does so only if the original argument was an rvalue, and otherwise gives an lvalue. Use move when you are done with an object, and forward in templates that pass on a forwarding reference.

Question: What is reference collapsing?
Answer: When template deduction would create a reference to a reference, the two collapse into one. If either is an lvalue reference, the result is an lvalue reference, and only two rvalue references give an rvalue reference. This is what lets T&& accept both kinds of argument.

Question: How does emplace_back differ from push_back internally?
Answer: emplace_back is a variadic template that perfectly forwards its arguments to the constructor of the item, which is built directly in the vector's memory. push_back takes a finished object of the item type and copies or moves it in.

Question: What does `auto` deduce for a function that returns const std::string&?
Answer: auto drops the reference and the const, so the variable is a std::string and the text is copied. Write const auto& to refer to the original without a copy, if it lives long enough.

## Type erasure and static polymorphism
You know two ways to treat different types alike: virtual functions, which work at run time and need a common base, and templates, which work while compiling and need no base. Two well-known patterns combine them.

### CRTP: the base knows its child

In the **curiously recurring template pattern**, a class passes itself as a template argument to its base. The base can then call functions of the derived class without `virtual`.

```cpp
#include <iostream>
#include <string>

template <typename Derived>
class Printable {
public:
    void print() const {
        const auto& self = static_cast<const Derived&>(*this);
        std::cout << "<" << self.text() << ">\n";
    }
};

class Ticket : public Printable<Ticket> {
public:
    std::string text() const { return "ticket 12"; }
};

class Badge : public Printable<Badge> {
public:
    std::string text() const { return "badge for Lena"; }
};

int main() {
    Ticket().print();
    Badge().print();
}
```

Output:
```text
<ticket 12>
<badge for Lena>
```

`static_cast` is safe here, because every `Printable<Ticket>` is part of a `Ticket`. The call can be inlined, and the objects have no hidden pointer. Such a base adds features to a class, like printing or counting its instances. It is called **static polymorphism**.

The limit: `Printable<Ticket>` and `Printable<Badge>` are different types. You cannot put both into one vector. In C++20 a defaulted `<=>` and concepts replace some older uses of the pattern. In C++23 a member function can take the object as an explicit first parameter, `void print(this const auto& self)`, which does the same without the template base.

### Type erasure: any type behind one class

How can `std::function<int(int)>` hold any callable, although lambdas have no common base? The trick is **type erasure**. A normal class owns a pointer to a hidden interface, and a hidden template implements this interface for each type.

```cpp
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

class Drawable {
public:
    template <typename T>
    Drawable(T object)
        : content_(std::make_unique<Model<T>>(std::move(object))) {}
    std::string draw() const { return content_->draw(); }

private:
    struct Concept {
        virtual ~Concept() = default;
        virtual std::string draw() const = 0;
    };
    template <typename T>
    struct Model final : Concept {
        explicit Model(T o) : object(std::move(o)) {}
        std::string draw() const override { return object.draw(); }
        T object;
    };
    std::unique_ptr<Concept> content_;
};

struct Circle { std::string draw() const { return "circle"; } };
struct Label {
    std::string text;
    std::string draw() const { return "label " + text; }
};

int main() {
    std::vector<Drawable> scene;
    scene.push_back(Circle{});
    scene.push_back(Label{"exit"});
    for (const Drawable& item : scene) std::cout << item.draw() << "\n";
}
```

Output:
```text
circle
label exit
```

`Circle` and `Label` have no base class and know nothing about `Drawable`. Still both sit in one vector, and the users handle plain values, not pointers. The constructor template is the only place where the real type is known. After it, the type is "erased", and only the virtual functions of `Concept` remain. The name `Concept` here is just a name and has nothing to do with C++20 concepts.

This `Drawable` can be moved but not copied. A copy would need one more virtual function, usually called `clone`, that each `Model` implements with `make_unique<Model>(object)`. Real libraries also store small objects inside the wrapper to avoid the heap. That is the **small buffer optimization**, and `std::function` uses it for small callables.

### Which one to choose

| Way | Decided | Mixed types in one container | Cost |
|---|---|---|---|
| virtual functions | run time | yes, by pointer | indirect call, needs a base class |
| templates, concepts | compile time | no | build time, code size |
| CRTP | compile time | no | build time, harder to read |
| `std::variant` | run time, closed list | yes, by value | as large as the largest type |
| type erasure | run time, open list | yes, by value | indirect call, more code to write |

Start with the simplest that does the job: a template or a small interface. Use type erasure at the border of a library, where you want to accept foreign types without forcing a base class on them.

`std::shared_ptr` uses type erasure too. Its control block remembers how to delete the original object. That is why `std::shared_ptr<Base> p = std::make_shared<Derived>();` destroys the object correctly even if `Base` has no virtual destructor. Do not rely on it in your designs. A `unique_ptr` does not do this.

### Exercise

Use CRTP to write a base `Counted<Derived>` that counts how many objects of each class are alive. `Counted<Cat>::alive()` and `Counted<Dog>::alive()` must be separate counts.

### Solution

```cpp
#include <iostream>

template <typename Derived>
class Counted {
public:
    static int alive() { return alive_; }
protected:
    Counted() { ++alive_; }
    Counted(const Counted&) { ++alive_; }
    Counted& operator=(const Counted&) = default;
    ~Counted() { --alive_; }
private:
    inline static int alive_ = 0;
};

class Cat : public Counted<Cat> {};
class Dog : public Counted<Dog> {};

int main() {
    Cat first;
    {
        Cat second = first;
        Dog dog;
        std::cout << Counted<Cat>::alive() << Counted<Dog>::alive() << "\n";
    }
    std::cout << Counted<Cat>::alive() << Counted<Dog>::alive() << "\n";
}
```

Output:
```text
21
10
```

Each argument creates its own class with its own static member. A plain base class without a template would count cats and dogs together. The copy constructor must count too. The destructor is protected, so nobody can delete an object through this base.

### Key points

- CRTP lets a base class call its derived class without virtual functions.
- Type erasure hides many unrelated types behind one ordinary value type.
- It works with an outer class, a hidden interface and a hidden template that implements it.
- `std::function` and the deleter of `std::shared_ptr` are built this way.

### Questions

Question: What is CRTP and when is it useful?
Answer: A class derives from a template that takes the class itself as argument, as in `class A : public Base<A>`. The base can cast itself to A and call its functions without virtual dispatch. It is useful for adding features to many classes at no run-time cost, but different classes then have no common base type.

Question: How does std::function store any callable?
Answer: By type erasure. A constructor template wraps the callable in an object that implements a hidden, uniform interface, and std::function keeps only a pointer to that interface. Calls go through an indirect call. Small callables are stored inside the object, and larger ones on the heap.

Question: Compare type erasure with a classic inheritance hierarchy.
Answer: With inheritance, each type must derive from the common base, and users deal with pointers. With type erasure, unrelated types work as long as they have the needed functions, and users handle a normal value. The wrapper is more work to write, and both have the cost of an indirect call.
