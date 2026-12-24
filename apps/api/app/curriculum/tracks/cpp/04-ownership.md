---
title: Memory, ownership, copying and moving
level: intermediate
---

## Stack, heap and RAII
Local variables live on the **stack**, a block of memory that each thread has. Entering a function takes space from it and leaving gives the space back. This is very fast, but it has two limits. The stack is small, often 8 MB or less, and a local variable cannot outlive its block. For data that must live longer or whose size is known only at run time, there is the **heap**, also called the free store.

`new` takes memory from the heap, creates an object there and gives you a pointer. `delete` destroys the object and gives the memory back. For arrays the pair is `new int[n]` and `delete[]`.

```cpp
#include <iostream>

int main() {
    int* one = new int(5);
    int* many = new int[3]{7, 8, 9};
    std::cout << *one << " " << many[2] << "\n";
    delete one;
    delete[] many;
}
```

Output:
```text
5 9
```

This looks simple, and in a small program it is. In a large one it goes wrong in four ways.

- A **leak**: nobody calls `delete`, and the memory is lost until the program ends.
- A **double delete**: two places think that they are responsible.
- **Use after free**: somebody still uses the object after `delete`.
- The **wrong pair**: `delete` for memory from `new[]`, or `free` for memory from `new`.

All but the leak are undefined behavior. The leak hides well. An early `return` or an exception between `new` and `delete` is enough.

### Let an object do the cleanup

C++ has one strong tool against this. When a local object goes out of scope, its destructor runs, always and at a known moment. It does not matter whether the block ends normally, by `return`, by `break` or by an exception that is caught further out. So put the cleanup into a destructor. The constructor takes the resource and the destructor gives it back. This is called **RAII**, for "resource acquisition is initialization". A better name would be "the lifetime of the object is the lifetime of the resource".

```cpp
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>

class Connection {
public:
    explicit Connection(std::string host) : host_(std::move(host)) {
        std::cout << "open " << host_ << "\n";
    }
    ~Connection() { std::cout << "close " << host_ << "\n"; }
    Connection(const Connection&) = delete;
    Connection& operator=(const Connection&) = delete;

    void send(int bytes) {
        if (bytes < 0) throw std::invalid_argument("negative size");
        std::cout << "sent " << bytes << "\n";
    }

private:
    std::string host_;
};

int main() {
    try {
        Connection main_server("main");
        Connection backup("backup");
        main_server.send(10);
        backup.send(-1);
        std::cout << "never printed\n";
    } catch (const std::exception& error) {
        std::cout << error.what() << "\n";
    }
}
```

Output:
```text
open main
open backup
sent 10
close backup
close main
negative size
```

The exception left the block in the middle, and still both connections were closed. Objects are destroyed in the reverse order of their creation, since a later object may depend on an earlier one. Note that the cleanup happens before the `catch` block runs. This walk back through the open blocks is called **stack unwinding**.

### RAII is everywhere

The idea is not only for memory. It works for everything that must be given back.

| Resource | Standard type | Given back by the destructor |
|---|---|---|
| heap memory for many items | `std::vector`, `std::string` | frees the memory |
| one heap object | `std::unique_ptr` | deletes the object |
| file | `std::fstream` | closes the file |
| lock | `std::lock_guard` | unlocks the mutex |
| thread | `std::jthread` | stops and joins the thread |

This is why C++ has no `finally` block and needs no garbage collector. Other languages free memory by themselves, but files and locks need extra care there. In C++ one mechanism covers all of them.

### Practical rules

- Prefer a local variable. `Report r;` needs no pointer and no heap.
- For many items use a container.
- For one object on the heap use a smart pointer, the subject of the next two lessons.
- Modern application code contains almost no `new` and no `delete`. If you see one in a review, ask why.
- A destructor should never let an exception escape. If one escapes during unwinding, the program is ended at once.

When `new` finds no memory, it throws `std::bad_alloc`. Most programs do not handle this and simply end.

### Exercise

Write a struct `Indent` that changes an `int& level`. Its constructor adds 2 and its destructor subtracts 2 again. Use it in a function that prints a title and, one step deeper, two lines, and show that the level is back at 0 afterwards.

### Solution

```cpp
#include <iostream>
#include <string>

struct Indent {
    explicit Indent(int& level) : level_(level) { level_ += 2; }
    ~Indent() { level_ -= 2; }
    int& level_;
};

void line(int level, const std::string& text) {
    std::cout << std::string(level, ' ') << text << "\n";
}

int main() {
    int level = 0;
    line(level, "fruit");
    {
        Indent deeper(level);
        line(level, "apple");
        line(level, "pear");
    }
    line(level, "bread");
}
```

Output:
```text
fruit
  apple
  pear
bread
```

Nobody can forget to reduce the level again, not even with an early return. The same pattern restores any state that is changed for a while.

### Key points

- The stack is fast and tied to blocks, and the heap is for data that must live longer or is large.
- RAII ties a resource to an object: the constructor acquires, the destructor releases.
- Destructors run in reverse order on every way out of a block, including exceptions.
- Match `new` with `delete` and `new[]` with `delete[]`, or better, write none of them.

### Questions

Question: What is RAII, and why is it safer than cleaning up at the end of a function?
Answer: A resource is owned by an object: the constructor takes it and the destructor releases it. The destructor runs on every exit from the scope, including early returns and exceptions. Code at the end of the function is skipped in those cases, and the resource leaks.

Question: What is the difference between the stack and the heap?
Answer: Stack memory is taken and given back automatically as functions are entered and left. It is very fast but limited in size and tied to the scope. Heap memory is requested at run time, lives until it is freed and can be large, but allocation is slower and somebody must own it.

Question: What happens if you use delete on memory from new[]?
Answer: It is undefined behavior. new[] may store the number of items next to the block and delete[] uses it to run every destructor. With plain delete, destructors may be skipped or the allocator may get a wrong address.

Question: Why must a destructor not throw?
Answer: Destructors also run while an exception is unwinding the stack. A second exception that leaves a destructor at that time makes the program call std::terminate. Since C++11 destructors are noexcept by default, so any escaping exception ends the program.

## One owner with unique_ptr
A plain pointer does not say who must delete the object. `std::unique_ptr<T>` from `<memory>` says it: "I own this object, and I am the only one". When the smart pointer is destroyed, it deletes the object. It is the RAII idea for one object on the heap.

```cpp
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Report {
    explicit Report(std::string t) : title(std::move(t)) {}
    ~Report() { std::cout << "free " << title << "\n"; }
    std::string title;
};

int main() {
    auto first = std::make_unique<Report>("sales");
    std::cout << first->title << "\n";

    std::unique_ptr<Report> second = std::move(first);
    std::cout << (first == nullptr) << " " << second->title << "\n";

    second = std::make_unique<Report>("stock");
    std::cout << "end of main\n";
}
```

Output:
```text
sales
1 sales
free sales
end of main
free stock
```

`std::make_unique<Report>("sales")` creates the object with those constructor arguments and wraps it. You use the result like a pointer, with `*` and `->`. When `second` received a new report, the old one was deleted at once.

### It can move but not copy

`auto copy = first;` does not compile. If two unique pointers held one object, both would delete it. You can only hand the ownership over with `std::move`. After that the old pointer is null. This makes the transfer visible in the code. The next lessons explain what `std::move` really does.

### What it costs

A `unique_ptr` with the normal deleter has the size of a plain pointer. Following it costs the same as following a plain pointer. So there is no speed argument for manual `delete`. The cost that remains is the heap allocation itself, so do not put things on the heap without a reason. Good reasons are:

- The object must outlive the block that creates it, and it is expensive or impossible to move.
- You need an object of a derived class behind a base class pointer.
- The type refers to itself, as in a tree node.
- The object is very large.

### Ownership in function signatures

The parameter type tells the reader what happens to the object.

| Signature | Message to the caller |
|---|---|
| `void show(const Report& r)` | I only read it |
| `void show(const Report* r)` | I only read it, and it may be missing |
| `void archive(std::unique_ptr<Report> r)` | I take it over, you lose it |
| `std::unique_ptr<Report> load()` | you get it and you own it |

Do not write `const std::unique_ptr<Report>&` for a function that only reads. It forces callers to have a unique pointer, though a reference would do. `get()` gives a plain pointer for looking, while the smart pointer stays the owner. `release()` gives up the ownership without deleting. It is easy to leak with it, so use it only to hand an object to an old interface. `reset()` deletes the object now.

### Trees and other structures

```cpp
#include <iostream>
#include <memory>

struct Node {
    int value;
    std::unique_ptr<Node> left;
    std::unique_ptr<Node> right;
};

void insert(std::unique_ptr<Node>& root, int value) {
    if (!root) {
        root = std::make_unique<Node>(Node{value, nullptr, nullptr});
    } else if (value < root->value) {
        insert(root->left, value);
    } else {
        insert(root->right, value);
    }
}

void print(const Node* node) {
    if (!node) return;
    print(node->left.get());
    std::cout << node->value << " ";
    print(node->right.get());
}

int main() {
    std::unique_ptr<Node> root;
    for (int n : {5, 2, 8, 1}) insert(root, n);
    print(root.get());
    std::cout << "\n";
}
```

Output:
```text
1 2 5 8
```

Each node owns its children, so destroying the root frees the whole tree. Here a reference to the unique pointer is right, because `insert` changes the pointer itself. One warning: a list or tree with a very long chain is destroyed by recursive calls, one per node. With hundreds of thousands of nodes in a row this can overflow the stack. Such a structure needs a destructor that frees the nodes in a loop.

### Custom deleters

A `unique_ptr` can also own things that are not freed by `delete`, such as a file from the C library. Give it a second type whose call operator does the cleanup.

```cpp
#include <cstdio>
#include <memory>

struct CloseFile {
    void operator()(std::FILE* file) const { std::fclose(file); }
};
using File = std::unique_ptr<std::FILE, CloseFile>;

File open_log() { return File(std::fopen("app.log", "a")); }
```

The deleter is not called when the pointer is null, so a failed `fopen` is safe.

### Exercise

Write `std::unique_ptr<int[]> squares(int n)` that returns an array with the squares 0, 1, 4 and so on, and print the last of five. Then say what you would use in a real program.

### Solution

```cpp
#include <iostream>
#include <memory>

std::unique_ptr<int[]> squares(int n) {
    auto result = std::make_unique<int[]>(n);
    for (int i = 0; i < n; ++i) result[i] = i * i;
    return result;
}

int main() {
    const auto values = squares(5);
    std::cout << values[4] << "\n";
}
```

Output:
```text
16
```

The array form uses `delete[]` and offers brackets. `std::vector<int>` is the better choice in most programs, because it also knows its size. A local unique pointer can be returned without `std::move`.

### Key points

- `std::unique_ptr` is the only owner of its object and deletes it in its destructor.
- It can be moved but not copied, and a moved-from unique pointer is null.
- It costs no more than a plain pointer in size and speed.
- Take a unique pointer by value to take ownership, and a reference or plain pointer to only look.

### Questions

Question: Why can a unique_ptr not be copied?
Answer: A copy would mean two owners, and both would delete the same object. The copy operations are deleted, so the mistake is found while compiling. Ownership is handed over with std::move, which leaves the source null.

Question: Why is make_unique preferred over writing new inside a unique_ptr constructor?
Answer: The type is written once and there is no visible new, so the rule "no new in our code" is easy to check. Before C++17 it also prevented a leak when two arguments of one call were evaluated in a mixed order and one of them threw.

Question: How should a function receive an object that the caller owns through a unique_ptr, if it only reads it?
Answer: Take a const reference, or a const pointer if it may be null. The function should not care how the object is owned. Taking the unique_ptr by value would transfer ownership and destroy the object at the end of the call.

## Shared ownership with shared_ptr and weak_ptr
Sometimes there is no single owner. A picture is shown in three windows and must live as long as any of them needs it, and you cannot tell which one closes last. `std::shared_ptr` handles this. All copies share a counter. A new copy adds one, and a destroyed copy subtracts one. When the count reaches zero, the object is deleted.

```cpp
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Image {
    explicit Image(std::string n) : name(std::move(n)) {}
    ~Image() { std::cout << "unload " << name << "\n"; }
    std::string name;
};

int main() {
    auto first = std::make_shared<Image>("map.png");
    {
        std::shared_ptr<Image> second = first;
        std::cout << first.use_count() << "\n";
    }
    std::cout << first.use_count() << "\n";
    std::weak_ptr<Image> watcher = first;
    std::cout << first.use_count() << " " << watcher.expired() << "\n";
    first.reset();
    std::cout << watcher.expired() << "\n";
}
```

Output:
```text
2
1
1 0
unload map.png
1
```

### The control block

The counter does not live in the smart pointer. It lives in a small heap object, the **control block**, which all copies point at. So a `shared_ptr` holds two pointers and is twice as large as a plain one. The control block has a count of the shared owners, a count of the weak watchers, and the deleter.

`std::make_shared<Image>(...)` makes one allocation for the object and the control block together. That is faster than `std::shared_ptr<Image>(new Image(...))`, which needs two. There is a small price: the memory of a large object made with `make_shared` is given back only when the last weak pointer is gone too, although its destructor has run long before.

> Never make two shared pointers from one plain pointer. Each would create its own control block with its own counter, and the object would be deleted twice. If an object must hand out a shared pointer to itself, let its class inherit from `std::enable_shared_from_this` and call `shared_from_this()`.

### Threads

The counter is changed with atomic operations, so different threads may copy and destroy their own shared pointers to one object. Two things are not protected. The object itself needs a lock if threads change it. And one single `shared_ptr` variable must not be written by one thread while another one uses it. Atomic counting also makes copies slower than you may expect, so pass a `const Image&` to functions that do not keep the object.

### Cycles and weak_ptr

If two objects hold a `shared_ptr` to each other, each keeps the other's count at one or more. Nobody outside uses them, but they are never deleted. This is a leak that looks fine in the code. A `std::weak_ptr` breaks the cycle. It watches an object without counting as an owner.

To use the object, call `lock()`. It gives a `shared_ptr` that keeps the object alive while you work, or an empty one if the object is gone.

```cpp
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Team;

struct Member {
    std::string name;
    std::weak_ptr<Team> team;
    ~Member() { std::cout << "bye " << name << "\n"; }
};

struct Team {
    std::vector<std::shared_ptr<Member>> members;
    ~Team() { std::cout << "team closed\n"; }
};

int main() {
    auto lena = std::make_shared<Member>();
    lena->name = "Lena";
    {
        auto team = std::make_shared<Team>();
        team->members.push_back(lena);
        lena->team = team;
        if (auto held = lena->team.lock()) {
            std::cout << "in a team of " << held->members.size() << "\n";
        }
    }
    std::cout << (lena->team.lock() ? "has team" : "no team") << "\n";
}
```

Output:
```text
in a team of 1
team closed
no team
bye Lena
```

The team owns its members, and a member only knows its team. Had `Member::team` been a `shared_ptr`, neither message about destruction would ever have appeared. Decide which direction is the owning one, and make the other weak. Do not write `if (!w.expired()) use(w.lock());`. Between the two calls another thread could destroy the object. Call `lock()` once and test the result.

### Which smart pointer

Start with a plain local object. If you need the heap, take `unique_ptr`. Take `shared_ptr` only when several parts really own the object together and no order of their ends is known. A `unique_ptr` converts to a `shared_ptr` when needed, but not the other way. Programs that use `shared_ptr` everywhere are hard to reason about, since nobody can say when an object dies. It becomes a global variable with a counter.

### Exercise

Write a cache that remembers loaded texts by key with `std::map<int, std::weak_ptr<std::string>>`. `load(int id)` returns the existing text if somebody still holds it, and otherwise creates `"text <id>"` and prints `loading`. Load id 1 twice while holding the first result, then drop both and load it again.

### Solution

```cpp
#include <iostream>
#include <map>
#include <memory>
#include <string>

class Cache {
public:
    std::shared_ptr<std::string> load(int id) {
        if (auto found = entries_[id].lock()) return found;
        std::cout << "loading\n";
        auto text = std::make_shared<std::string>("text " + std::to_string(id));
        entries_[id] = text;
        return text;
    }
private:
    std::map<int, std::weak_ptr<std::string>> entries_;
};

int main() {
    Cache cache;
    auto a = cache.load(1);
    auto b = cache.load(1);
    std::cout << (a == b) << "\n";
    a.reset();
    b.reset();
    std::cout << *cache.load(1) << "\n";
}
```

Output:
```text
loading
1
loading
text 1
```

The cache does not keep the texts alive. As long as a user holds one, others get the same object. A real cache would also remove entries that have expired.

### Key points

- `std::shared_ptr` counts its owners in a control block and deletes the object when the last owner goes.
- The counter is safe across threads, and the object is not.
- Two shared pointers that hold each other leak, so make one direction a `std::weak_ptr`.
- Prefer `std::make_shared`, and never build two shared pointers from one plain pointer.
- Use `lock()` on a weak pointer and check the result.

### Questions

Question: Is shared_ptr thread safe?
Answer: Only its counter is. Different threads may copy and destroy their own shared_ptr objects that share one target. The target needs its own protection when it is changed. One shared_ptr variable that several threads read and write also needs a lock or std::atomic<std::shared_ptr>.

Question: What problem does weak_ptr solve?
Answer: It refers to an object without keeping it alive. That breaks cycles of shared pointers, which would otherwise leak, and it suits caches and observers. Before use, lock() returns a shared_ptr, which is empty if the object has already been destroyed.

Question: Why is make_shared usually better than shared_ptr with new?
Answer: It allocates the object and the control block in one step, which is faster and keeps them close together in memory. The drawback is that the memory is released only when the last weak_ptr is gone too, and a custom deleter cannot be given.

Question: What is wrong with creating two shared_ptr objects from the same raw pointer?
Answer: Each creates its own control block with a count of one. When either count reaches zero, the object is deleted, so it is deleted twice, which is undefined behavior. Copy the first shared_ptr, or use enable_shared_from_this.

## Copying objects and the rule of three
When you write `Order b = a;`, C++ makes `b` a separate object with the same value. It copies each member in turn. For numbers, strings and vectors this is exactly right, since each of them knows how to copy itself. It goes wrong when a member is a plain pointer that the class owns.

Two special functions are involved.

- The **copy constructor** `T(const T& other)` makes a new object. It is used by `T b = a;`, by `T b(a);` and when you pass by value.
- The **copy assignment operator** `T& operator=(const T& other)` gives an existing object a new value, as in `b = a;`.

The difference matters: an assignment must first deal with what the object already holds.

If you write neither, the compiler creates both, and each copies member by member. For a pointer that means copying the address. This is a **shallow copy**: two objects now point at one block. When both destructors run, the block is freed twice. A **deep copy** makes a new block with the same content.

### A class that owns memory by hand

```cpp
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <utility>

class Samples {
public:
    explicit Samples(std::size_t n) : size_(n), data_(new int[n]{}) {}
    ~Samples() { delete[] data_; }

    Samples(const Samples& other)
        : size_(other.size_), data_(new int[other.size_]) {
        std::copy(other.data_, other.data_ + size_, data_);
    }

    Samples& operator=(const Samples& other) {
        Samples copy(other);
        std::swap(size_, copy.size_);
        std::swap(data_, copy.data_);
        return *this;
    }

    int& operator[](std::size_t i) { return data_[i]; }

private:
    std::size_t size_;
    int* data_;
};

int main() {
    Samples a(3);
    a[0] = 5;
    Samples b = a;
    b[0] = 9;
    std::cout << a[0] << b[0] << "\n";
    a = b;
    a = a;
    std::cout << a[0] << "\n";
}
```

Output:
```text
59
9
```

This is the **rule of three**: if a class needs its own destructor, copy constructor or copy assignment, it almost certainly needs all three. They all exist for the same reason, which is a resource that the class handles by itself.

### Why the assignment looks like that

The direct way would be to delete the old block, allocate a new one and copy. That has two traps. With `a = a`, the block would be deleted before it is copied. And if the allocation throws, the old data are already gone and the object is broken.

The version above avoids both. It makes a full copy first. If that throws, nothing has happened to `*this`. Then it exchanges the members, which cannot fail. At the end, `copy` is destroyed and takes the old block with it. This is the **copy and swap** idiom. It costs an allocation even when the old block would have been large enough, and that is why `std::vector` does it in a different way.

The operator returns `*this` by reference, so `a = b = c` works like it does for numbers.

### When copying makes no sense

What would a copy of an open network connection be? If there is no good answer, forbid it.

```cpp
class Connection {
public:
    Connection() = default;
    Connection(const Connection&) = delete;
    Connection& operator=(const Connection&) = delete;
};
```

Now a copy by accident is an error while compiling. A class with a `std::unique_ptr` or a `std::mutex` member cannot be copied anyway, because its member cannot.

### Where copies hide

Copies are easy to write by accident. Look for these places.

- A parameter `std::vector<Order> orders` where `const std::vector<Order>&` is enough.
- `for (auto order : orders)` where `const auto&` is enough.
- `auto name = user.name();` when the function returns a reference: `auto` drops the reference and copies. Write `const auto& name` if you only read it.
- A lambda that captures a large object by value, as you will see later.

The compiler may leave out some copies even if the copy constructor prints something. That is called **copy elision**. Since C++17, `Order o = make_order();` creates the object directly in `o` when `make_order` returns a temporary.

### Exercise

A class holds `std::unique_ptr<std::string> note_`, so it cannot be copied. Give a class `Card` a copy constructor that makes a deep copy, also when the note is missing. Show that changing the copy leaves the original alone.

### Solution

```cpp
#include <iostream>
#include <memory>
#include <string>

class Card {
public:
    explicit Card(const std::string& text)
        : note_(std::make_unique<std::string>(text)) {}
    Card(const Card& other)
        : note_(other.note_ ? std::make_unique<std::string>(*other.note_)
                            : nullptr) {}
    void add(const std::string& more) { if (note_) *note_ += more; }
    void print() const { std::cout << (note_ ? *note_ : "none") << "\n"; }
private:
    std::unique_ptr<std::string> note_;
};

int main() {
    Card first("call Omar");
    Card second = first;
    second.add(" at 5");
    first.print();
    second.print();
}
```

Output:
```text
call Omar
call Omar at 5
```

The copy constructor creates a new string from the old one. No destructor is needed, because the unique pointer cleans up. In practice a plain `std::string` member would need none of this.

### Key points

- The copy constructor makes a new object, and copy assignment replaces the value of an existing one.
- The versions made by the compiler copy member by member, which shares memory behind a plain pointer.
- Rule of three: destructor, copy constructor and copy assignment belong together.
- Copy and swap handles self-assignment and exceptions.
- Forbid copies with `= delete` when they make no sense.

### Questions

Question: When is the copy constructor called and when the copy assignment operator?
Answer: The copy constructor runs when a new object is created from another one, as in `T b = a;` or passing by value. The assignment operator runs when an existing object receives a new value, as in `b = a;` after b was created. The equals sign alone does not tell you which it is.

Question: A class deletes a raw pointer in its destructor and defines nothing else. What happens when an object is copied?
Answer: The generated copy constructor copies only the address, so both objects own the same memory. When both are destroyed, the memory is deleted twice, which is undefined behavior. A change through one object is also visible in the other.

Question: How does copy and swap make assignment safe?
Answer: It first makes a complete copy of the source, which is the only step that can throw, and the target is still untouched then. Then it swaps the members, which cannot fail. The old data are freed by the destructor of the temporary copy. Self-assignment works without a special test.

## Move semantics and the rule of zero
Copying a vector with a million items allocates memory and copies every item. If the source is not needed any more, that is a waste. It would be enough to take over its memory. That is what a **move** does: it transfers the inner resources to another object and leaves the source empty but valid.

```cpp
#include <iostream>
#include <string>
#include <utility>
#include <vector>

int main() {
    std::vector<std::string> rows(1000, "data");
    const auto* address = rows.data();

    std::vector<std::string> copy = rows;
    std::cout << (copy.data() == address) << "\n";

    std::vector<std::string> moved = std::move(rows);
    std::cout << (moved.data() == address) << " " << moved.size() << "\n";
}
```

Output:
```text
0
1 1000
```

The copy got its own memory. The moved vector holds the same block as before, so moving takes the same short time for ten items or ten million.

### Lvalues and rvalues

How does the compiler know when it may take the content away? It looks at the expression. Roughly:

- An **lvalue** has a name or a place that you can use again: `rows`, `v[0]`, `*p`.
- An **rvalue** is a value that nobody can use again, usually a temporary: `make_rows()`, `a + b`, `42`.

A type written `T&&` is an **rvalue reference**. It accepts only rvalues. So a class can have two constructors: `T(const T&)` copies, and `T(T&&)` moves. A temporary picks the second one automatically.

`std::move(rows)` moves nothing. It is only a cast that says "treat this named object as an rvalue, I am done with it". The move itself is done by the constructor or assignment that is chosen then. If the type has no move constructor, or the object is `const`, a copy is made without any message.

> After a move, a standard library object is valid but its content is not specified in general. You may destroy it, assign to it, or call functions that need no special state, such as `clear()` or `size()`. Do not read its old value.

### Writing move operations

You need this only for a class that manages a resource by itself.

```cpp
#include <cstddef>
#include <iostream>
#include <type_traits>
#include <utility>

class Samples {
public:
    explicit Samples(std::size_t n) : size_(n), data_(new int[n]{}) {}
    ~Samples() { delete[] data_; }
    Samples(const Samples&) = delete;
    Samples& operator=(const Samples&) = delete;

    Samples(Samples&& other) noexcept
        : size_(std::exchange(other.size_, 0)),
          data_(std::exchange(other.data_, nullptr)) {}

    Samples& operator=(Samples&& other) noexcept {
        if (this != &other) {
            delete[] data_;
            size_ = std::exchange(other.size_, 0);
            data_ = std::exchange(other.data_, nullptr);
        }
        return *this;
    }

    std::size_t size() const { return size_; }

private:
    std::size_t size_;
    int* data_;
};

int main() {
    Samples a(100);
    Samples b = std::move(a);
    std::cout << a.size() << " " << b.size() << "\n";
    a = std::move(b);
    std::cout << a.size() << " " << b.size() << "\n";
    std::cout << std::is_nothrow_move_constructible_v<Samples> << "\n";
}
```

Output:
```text
0 100
100 0
1
```

`std::exchange(x, y)` sets `x` to `y` and gives back the old value of `x`. Setting the source to null is essential. Its destructor still runs, and `delete[]` on a null pointer does nothing. `noexcept` promises that the function never throws. `std::vector` needs this promise. When it grows, it moves its items only if their move cannot fail. Otherwise it copies them, so that it can go back if something throws.

### Rule of five and rule of zero

If you write one of the destructor, copy constructor, copy assignment, move constructor and move assignment, think about all five. That is the **rule of five**. There is a practical reason. When you declare a destructor or a copy operation, the compiler no longer creates the move operations. Your class then still compiles, but every "move" is a copy. Even an empty `~T() {}` has this effect.

The better rule is the **rule of zero**. Build your class from members that manage themselves, such as strings, vectors and smart pointers, and write none of the five. The versions made by the compiler are then correct and fast. Classes that need the rule of five should be small and do nothing but manage one resource.

### Everyday uses

- Take a parameter by value and move it into a member: `explicit User(std::string n) : name_(std::move(n)) {}`. A temporary text is then moved into place and never copied.
- Put a finished object into a container: `rows.push_back(std::move(row));`.
- Return local objects plainly: `return result;`. The compiler builds the result in place or moves it. Writing `return std::move(result);` prevents the first, better case.

### Exercise

Write a struct `Message` with a `std::string text` and no special functions. Create one, move it into a vector, then give the old variable a new text and add it too. Print both texts. Why is it safe to use the old variable again?

### Solution

```cpp
#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Message {
    std::string text;
};

int main() {
    std::vector<Message> outbox;
    Message next{"first"};
    outbox.push_back(std::move(next));
    next.text = "second";
    outbox.push_back(std::move(next));
    for (const auto& m : outbox) std::cout << m.text << "\n";
}
```

Output:
```text
first
second
```

A moved-from string is still a valid string, only with unknown content. Assigning a new value makes the content known again. `Message` follows the rule of zero, so it moves by moving its member.

### Key points

- A move takes over the resources of an object that is no longer needed, and is cheap at any size.
- `std::move` is only a cast, and the move constructor or assignment does the work.
- After a move, only assign to the source, destroy it, or call functions that need no special state.
- Mark move operations `noexcept`, or `std::vector` will copy when it grows.
- Prefer the rule of zero, and follow the rule of five in the few classes that manage a resource.

### Questions

Question: What does std::move do?
Answer: It casts its argument to an rvalue reference, which allows a move constructor or move assignment to be chosen. It moves nothing itself. If the type has no move operations or the object is const, the result is a copy.

Question: What is the difference between an lvalue and an rvalue?
Answer: An lvalue refers to an object that has an identity and can be used again, such as a named variable. An rvalue is a temporary or an object marked as no longer needed. Rvalue references bind to rvalues, so a function can know that it may take the content.

Question: Why should a move constructor be noexcept?
Answer: When a vector grows, it must move its items to new memory. If a move could throw halfway, the old state could not be restored. So the vector moves only when the move is noexcept or copying is impossible, and copies otherwise, which can be much slower.

Question: What is the rule of zero?
Answer: Design classes so that they need no destructor, copy or move functions of their own, by using members that manage their own resources. The generated versions are then correct. Only small classes that wrap one resource should define the five functions.

Question: Why should you not write `return std::move(local);`?
Answer: A plain `return local;` lets the compiler construct the result directly in the caller, and if it does not, the local is treated as an rvalue and moved. With std::move the expression is no longer just the name of a local, so the first optimization is not allowed.
