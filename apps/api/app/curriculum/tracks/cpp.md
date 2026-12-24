---
title: C++
group: languages
summary: Learn how C++ manages lifetimes, copies and moves, then templates, exception safety and atomics.
aliases: CPP, C++17, C++20, C++23, Modern C++
---

# Basic

## References and pointers
A reference is another name for an existing object. It must be set when you create it, it cannot later refer to something else, and it always stands for a real object in correct code. A pointer holds an address, can be changed, and can be `nullptr`. Use a reference when there is always an object, and a pointer when "no object" is a valid case. For function parameters, pass small values such as `int` by value, pass larger objects you only read as `const T&`, and use `T&` when the function should change the caller's object. A trap is returning a reference to a local variable. That object is destroyed when the function ends.

```cpp
#include <iostream>
#include <string>

void add_mark(std::string& text) { text += "!"; }
std::size_t length(const std::string& text) { return text.size(); }

int main() {
    std::string word = "hello";
    add_mark(word);
    std::cout << word << " " << length(word) << "\n";

    const std::string* found = nullptr;
    std::cout << (found ? *found : "nothing found") << "\n";
}
```

Output:
```text
hello! 6
nothing found
```

Question: When should a parameter be a pointer rather than a reference?
Answer: When having no object is a valid case, because a pointer can be nullptr and must be checked. A reference says that an object is always there, and it cannot be changed to refer to another one.

## RAII ties cleanup to lifetime
A local object is destroyed at the closing brace of its block, whether you leave by reaching the end, by `return`, or because an exception is thrown and caught further out. C++ uses this for every resource. The constructor takes the resource and the destructor gives it back. This idea is called RAII. `std::vector`, `std::fstream` and `std::lock_guard` all work this way, so you rarely need manual cleanup. Objects are destroyed in the reverse order of their creation. The trap is code that opens something with a plain function call and closes it at the end: an early return or an exception skips the closing line.

```cpp
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>

struct Guard {
    std::string name;
    explicit Guard(std::string n) : name(std::move(n)) {
        std::cout << "open " << name << "\n";
    }
    ~Guard() { std::cout << "close " << name << "\n"; }
};

int main() {
    try {
        Guard file("file");
        Guard lock("lock");
        throw std::runtime_error("failed");
    } catch (const std::exception& error) {
        std::cout << error.what() << "\n";
    }
}
```

Output:
```text
open file
open lock
close lock
close file
failed
```

Question: Why is RAII safer than calling a close function at the end of your code?
Answer: The destructor runs whenever the object's block ends, including after an early return or an exception. A close call at the end is skipped in those cases, and the resource leaks.

## Vector is the default container
`std::vector` stores its items next to each other in memory, grows when needed and frees its memory by itself. Processors read neighboring memory quickly, so a vector often beats other containers even where theory suggests otherwise. When the space is full, it moves its items to a larger block. Appending is still constant time on average. Call `reserve` when you know the size. Use `std::unordered_map` for fast lookup by key and `std::map` when you need sorted keys. In a loop, write `const auto&` so items are not copied. `v[i]` does not check the index, and a bad one is undefined behavior, while `v.at(i)` throws.

```cpp
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> names{"Mina", "Omar"};
    names.push_back("Lena");
    for (const auto& name : names) {
        std::cout << name << " ";
    }
    std::cout << names.size() << "\n";
    try {
        std::cout << names.at(9);
    } catch (const std::out_of_range&) {
        std::cout << "no such index\n";
    }
}
```

Output:
```text
Mina Omar Lena 3
no such index
```

Question: Why is a vector usually fast even though it sometimes has to move all its items to a new block?
Answer: The items sit next to each other, which the processor reads quickly. It grows by a large factor each time, so moves are rare and appending takes constant time on average. Calling reserve avoids the moves when you know the size.

## Virtual functions choose at run time
When a function is `virtual`, a call through a base reference or pointer runs the version of the real object. Without `virtual`, the type of the reference decides. Most compilers do this with a hidden pointer in each object to a table of functions. Mark each new version with `override`, so the compiler reports a spelling or type mistake. If you delete objects through a base pointer, the base needs a virtual destructor. Without one, the behavior is undefined, and usually the derived part is not cleaned up. Pass such objects by reference. Passing by value copies only the base part, which is called slicing.

```cpp
#include <iostream>
#include <memory>
#include <vector>

struct Shape {
    virtual ~Shape() = default;
    virtual double area() const = 0;
};
struct Square : Shape {
    double side;
    explicit Square(double s) : side(s) {}
    double area() const override { return side * side; }
};
struct Strip : Shape {
    double area() const override { return 2.5; }
};

int main() {
    std::vector<std::unique_ptr<Shape>> shapes;
    shapes.push_back(std::make_unique<Square>(3));
    shapes.push_back(std::make_unique<Strip>());
    for (const auto& shape : shapes) std::cout << shape->area() << "\n";
}
```

Output:
```text
9
2.5
```

Question: Why does a base class used through pointers need a virtual destructor?
Answer: Deleting a derived object through a base pointer must run the derived destructor first. If the base destructor is not virtual, the behavior is undefined, and resources held by the derived part are typically not released.

# Intermediate

## Smart pointers show who owns what
A smart pointer frees its object by itself, so modern code rarely writes `delete`. `std::unique_ptr` has one owner, costs about the same as a plain pointer, and can be moved but not copied. Make it your default. `std::shared_ptr` counts its owners and frees the object when the last one goes away. The count needs atomic updates and extra memory. Two objects that hold each other with `shared_ptr` never reach zero and leak. Break that loop with `std::weak_ptr`, which watches without owning. A plain pointer or reference is still fine for a function that only uses the object and does not keep it.

```cpp
#include <iostream>
#include <memory>

struct Report {
    ~Report() { std::cout << "report freed\n"; }
};

int main() {
    auto first = std::make_unique<Report>();
    auto second = std::move(first);
    std::cout << (first == nullptr) << "\n";
    second.reset();

    auto shared = std::make_shared<int>(5);
    std::weak_ptr<int> watcher = shared;
    auto other = shared;
    std::cout << shared.use_count() << "\n";
    shared.reset();
    other.reset();
    std::cout << watcher.expired() << "\n";
}
```

Output:
```text
1
report freed
2
1
```

Question: Two objects hold a shared_ptr to each other. What goes wrong, and how do you fix it?
Answer: Each keeps the other's count above zero, so neither is freed even when nothing else uses them. Make one of the two links a weak_ptr, which does not count as an owner.

## Move semantics avoid copies
Copying a large vector copies every item. Moving it only hands over the pointer to its memory, so it is cheap at any size. A move happens when the source is a temporary, or when you say you no longer need it with `std::move`. That function moves nothing by itself. It only marks the object as one that may be taken from, and the move constructor or assignment does the work. Afterwards a moved-from standard library object is valid, but in general its content is not specified, so only assign to it or destroy it. Do not write `return std::move(local);`. The compiler already moves the local object or skips the step completely, and `std::move` can prevent the second, better case.

```cpp
#include <iostream>
#include <string>
#include <vector>

struct Document {
    std::vector<std::string> pages;
    explicit Document(std::vector<std::string> p) : pages(std::move(p)) {}
};

int main() {
    std::vector<std::string> pages(1000, "text");
    const std::string* before = pages.data();
    Document document(std::move(pages));
    std::cout << document.pages.size() << "\n";
    std::cout << (document.pages.data() == before ? "same memory" : "copied") << "\n";
}
```

Output:
```text
1000
same memory
```

Question: What does std::move really do, and what may you do with the object afterwards?
Answer: It only casts the object so that a move constructor or move assignment can be chosen, and that function takes over the contents. Afterwards the object is still valid but its value is unknown, so assign a new value or let it be destroyed.

## Rule of zero and rule of five
If a class manages a resource by hand and needs its own destructor, it almost always also needs a copy constructor, copy assignment, move constructor and move assignment. That is the rule of five. The reason is that the default copy only copies the pointer. Two objects then own the same memory, and both delete it. The better plan is the rule of zero: build your class from members that already manage themselves, such as `std::vector`, `std::string` or `std::unique_ptr`, and write none of the five. Then the compiler's versions are right. If a class must not be copied, say so with `= delete`.

```cpp
#include <iostream>
#include <type_traits>
#include <vector>

struct Buffer {               // Rule of zero.
    std::vector<int> data;
};

struct Connection {           // Not copyable on purpose.
    Connection() = default;
    Connection(const Connection&) = delete;
    Connection& operator=(const Connection&) = delete;
};

int main() {
    Buffer a{{1, 2, 3}};
    Buffer b = a;
    b.data[0] = 99;
    std::cout << a.data[0] << " " << b.data[0] << "\n";
    std::cout << std::is_copy_constructible_v<Connection> << "\n";
}
```

Output:
```text
1 99
0
```

Question: A class holds a raw pointer and has only a custom destructor that deletes it. What happens when you copy an object of this class?
Answer: The default copy copies just the pointer, so both objects own the same memory. When both are destroyed, it is deleted twice, which is undefined behavior. Use a member that manages itself, or define or delete the copy operations.

## Iterators and references can become invalid
A container change can make your iterators, pointers and references useless. When a vector grows beyond its capacity, it moves to new memory and every reference into it is dead. Erasing makes the removed position and everything after it invalid. Using them is undefined behavior, and it often seems to work in small tests. `std::list` and `std::map` keep references to other items valid, and `std::unordered_map` keeps references but may invalidate iterators when it grows. To remove items while looping, use the iterator that `erase` returns. Since C++20 you can call `std::erase_if`, which does it in one line and in one pass for a vector.

```cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3, 4, 5, 6};
    for (auto it = values.begin(); it != values.end();) {
        if (*it == 3) {
            it = values.erase(it);
        } else {
            ++it;
        }
    }
    std::erase_if(values, [](int n) { return n % 2 == 0; });
    for (int n : values) std::cout << n << " ";
    std::cout << "\n";
}
```

Output:
```text
1 5
```

Question: You keep a reference to the first item of a vector and then call push_back. Why may this crash later?
Answer: If the vector had no free capacity, push_back moved all items to new memory and freed the old block. The reference still points at the old block, so using it is undefined behavior. Keep an index instead, or reserve enough space first.

# Advanced

## Templates and concepts
A template is a pattern. The compiler makes a separate real function or class for each set of types you use, so there is no run-time cost for being general. The price is longer builds, larger programs and code that must usually be in headers, because the compiler needs the body when it creates each version. Without limits, a wrong type fails deep inside the body with a long message. A C++20 concept states what the type must support in the signature. The error then appears at the call, and overloads can be chosen by ability. Prefer a virtual function when the type is known only at run time.

```cpp
#include <concepts>
#include <iostream>
#include <string>

template <typename T>
concept Named = requires(const T& item) {
    { item.name() } -> std::convertible_to<std::string>;
};

void print(const Named auto& item) { std::cout << "name: " << item.name() << "\n"; }
void print(const std::integral auto& value) { std::cout << "number: " << value << "\n"; }

struct User {
    std::string name() const { return "Mina"; }
};

int main() {
    print(User{});
    print(7);
}
```

Output:
```text
name: Mina
number: 7
```

Question: What do concepts improve compared with a template that has no limits on its type?
Answer: They state the requirements in the signature, so a wrong type is reported at the call with a clear reason instead of deep inside the body. They also let the compiler choose between overloads based on what a type supports.

## Exception safety and noexcept
Ask what state your object is in if an operation throws halfway. The basic guarantee says nothing leaks and the object stays valid. The strong guarantee says that a failed operation changes nothing. The nothrow guarantee says it cannot fail. To get the strong one, do the risky work on a copy, then swap. `noexcept` is more than a comment. When a vector grows, it moves items only if their move constructor is `noexcept`, or if they cannot be copied. Otherwise it copies, so that a failure can be undone. So a missing `noexcept` can cost real speed. If a `noexcept` function does throw, the program ends through `std::terminate`.

```cpp
#include <iostream>
#include <vector>

template <bool NoThrow>
struct Item {
    Item() = default;
    Item(const Item&) { std::cout << "copied\n"; }
    Item(Item&&) noexcept(NoThrow) { std::cout << "moved\n"; }
};

template <typename T>
void grow() {
    std::vector<T> items(1);
    items.reserve(items.capacity() + 1);
}

int main() {
    grow<Item<false>>();
    grow<Item<true>>();
}
```

Output:
```text
copied
moved
```

Question: Why does a vector copy its items when it grows if their move constructor is not noexcept?
Answer: If a move threw halfway, some items would already have left the old block and the vector could not go back. Copying leaves the old block untouched until the end, which keeps the strong guarantee.

## Perfect forwarding
Sometimes a function passes its arguments to another one, as `make_unique` and `emplace_back` do. It should keep temporaries as temporaries, so they can be moved, and named objects as named objects, so they are not. Write the parameter as `T&&`, where `T` is deduced from the call. It is then a forwarding reference, which accepts both kinds. Inside the function the parameter has a name, so it counts as a named object again. `std::forward<T>` gives back the original kind. The trap is that a `const T&&`, or a class's own `T`, is a plain rvalue reference and does not accept named objects. Forward each argument only once.

```cpp
#include <iostream>
#include <string>
#include <utility>

void store(const std::string&) { std::cout << "copy\n"; }
void store(std::string&&) { std::cout << "move\n"; }

template <typename T>
void relay(T&& value) {
    store(std::forward<T>(value));
}

template <typename T>
void relay_badly(T&& value) {
    store(value);
}

int main() {
    std::string name = "Mina";
    relay(name);
    relay(std::string("Omar"));
    relay_badly(std::string("Omar"));
}
```

Output:
```text
copy
move
copy
```

Question: Inside a function template that takes T&& value, why do you need std::forward to pass a temporary on?
Answer: The parameter has a name, so the compiler treats it as an ordinary named object and would copy it. std::forward turns it back into a temporary when the caller passed one, so it can be moved, and leaves named objects alone.

## Atomics and memory order
If two threads touch the same normal variable and one writes, without any ordering, the behavior is undefined. A mutex solves it. `std::atomic` also solves it for single values. The default order, sequentially consistent, is the easiest to reason about. Release and acquire are weaker and can be cheaper on some processors: when an acquire load reads the value written by a release store, everything written before the store is visible after the load. Relaxed order promises only that the one value is atomic, which suits a simple statistics counter. Start with a mutex, move to the default atomics when you have measured a need, and use weaker orders only with a written reason.

```cpp
#include <atomic>
#include <iostream>
#include <string>
#include <thread>

int main() {
    std::string message;
    std::atomic<bool> ready{false};

    std::thread writer([&] {
        message = "data is ready";
        ready.store(true, std::memory_order_release);
    });
    while (!ready.load(std::memory_order_acquire)) {
        std::this_thread::yield();
    }
    std::cout << message << "\n";
    writer.join();
}
```

Output:
```text
data is ready
```

Question: A writer fills a string and then sets an atomic flag. What do release and acquire guarantee to the reader that sees the flag?
Answer: Everything the writer did before the release store is visible to the reader after its acquire load sees that value. So the string is complete and safe to read. Relaxed order would not give this promise.
