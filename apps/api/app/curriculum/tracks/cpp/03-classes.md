---
title: Classes and objects
level: basic
---

## Structs, classes and access
Values that belong together should travel together. A **struct** groups them into a new type. A **class** goes further: it also controls who may touch the values, so that they always make sense together.

```cpp
#include <iostream>
#include <string>

struct Point {
    double x = 0;
    double y = 0;
};

struct Order {
    std::string item;
    int quantity = 1;
    Point destination;
};

int main() {
    const Order first{"lamp", 2, {3.5, 1}};
    const Order second{.item = "desk", .destination = {.y = 4}};
    auto [item, quantity, where] = first;
    std::cout << item << " x" << quantity << " to " << where.x << "\n";
    std::cout << second.item << " x" << second.quantity << " to "
              << second.destination.y << "\n";
}
```

Output:
```text
lamp x2 to 3.5
desk x1 to 4
```

The parts are called **members**. `= 1` after a member is its default value. A struct like this can be filled with a list in braces, in the order of the members. The form with names, `.item = "desk"`, is called designated initializers. It is new in C++20, and the names must stay in the order of the declaration. `auto [item, quantity, where]` is a **structured binding**. It takes an object apart into separate names.

### When rules are needed

A plain struct is right when any combination of values is allowed. An account is different. The balance must never go below zero. If everybody can write to `balance`, every line of the program must know this rule. A class keeps the data private and offers functions that keep the rule.

```cpp
#include <iostream>
#include <string>
#include <utility>

class Account {
public:
    explicit Account(std::string owner) : owner_(std::move(owner)) {}

    void deposit(int cents) {
        if (cents > 0) balance_ += cents;
    }

    bool withdraw(int cents) {
        if (cents <= 0 || cents > balance_) return false;
        balance_ -= cents;
        return true;
    }

    int balance() const { return balance_; }
    const std::string& owner() const { return owner_; }

private:
    std::string owner_;
    int balance_ = 0;
};

int main() {
    Account account("Mina");
    account.deposit(500);
    std::cout << account.withdraw(700) << account.withdraw(200) << "\n";
    std::cout << account.owner() << " " << account.balance() << "\n";
}
```

Output:
```text
01
Mina 300
```

- `public:` starts the part that everybody may use. `private:` starts the part that only the class's own functions may use.
- A function inside a class is a **member function**. It is called on an object: `account.deposit(500)`. Inside it, `balance_` means the member of that object.
- `Account(std::string owner)` is the **constructor**. It has the name of the class and sets up a new object. The next lesson covers it.
- `const` after `balance()` promises that the function does not change the object.
- The underscore at the end of a name is a common convention for private members, not a rule of the language.

A rule that is always true for an object, such as "the balance is never negative", is called an **invariant**. The constructor establishes it, and every public function keeps it. If you find a wrong balance, only a few functions can be responsible. This is what **encapsulation** gives you.

### struct or class

The two keywords differ in one thing only. In a `struct`, members and base classes are public unless you say otherwise. In a `class` they are private. The common habit is to use `struct` for simple data without rules and `class` when there is an invariant.

Do not write a getter and a setter for every member. A class where everything can be set from outside protects nothing. Offer actions, such as `withdraw`, that make sense in the problem.

### Splitting a class into files

In a real project the class goes into a header, and longer functions go into a source file. There, `Account::` says which class the function belongs to.

```cpp
// account.h
class Account {
public:
    bool withdraw(int cents);
private:
    int balance_ = 0;
};

// account.cpp
#include "account.h"

bool Account::withdraw(int cents) {
    if (cents <= 0 || cents > balance_) return false;
    balance_ -= cents;
    return true;
}
```

Access is checked per class, not per object. So a member function of `Account` may read the private members of another `Account`, for example to compare two of them. If a function outside needs that right, the class can declare it as a `friend`. Use this rarely, mostly for operators that belong to the class.

### Exercise

Write a class `Thermostat` with a target temperature that always stays between 5 and 30. It starts at 20. `raise(int)` and `lower(int)` change it, and a change beyond the limits stops at the limit. After `raise(50)` the target is 30.

### Solution

```cpp
#include <algorithm>
#include <iostream>

class Thermostat {
public:
    void raise(int degrees) { set(target_ + degrees); }
    void lower(int degrees) { set(target_ - degrees); }
    int target() const { return target_; }

private:
    void set(int value) { target_ = std::clamp(value, 5, 30); }
    int target_ = 20;
};

int main() {
    Thermostat t;
    t.raise(50);
    std::cout << t.target() << " ";
    t.lower(3);
    std::cout << t.target() << " ";
    t.lower(100);
    std::cout << t.target() << "\n";
}
```

Output:
```text
30 27 5
```

The rule lives in one private function. `std::clamp(value, low, high)` returns the value moved into the range.

### Key points

- A class keeps its data private and offers functions that protect an invariant.
- `struct` and `class` differ only in the default access, public against private.
- Put `const` after every member function that does not change the object.
- Access is per class, so two objects of one class can see each other's private members.

### Questions

Question: What is the difference between struct and class in C++?
Answer: Only the default access: members and base classes are public in a struct and private in a class. By convention, struct is used for plain data and class for types that protect an invariant.

Question: What is an invariant of a class, and how is it protected?
Answer: It is a condition that is true for every object between public calls, such as a balance that is never negative. Constructors establish it, private data prevents changes from outside, and each public function leaves it true.

Question: Can a member function read the private members of another object of the same class?
Answer: Yes. Access control works per class, not per object. This is what makes copy constructors and comparison operators possible.

## Constructors and member initialization
A **constructor** runs when an object is created. Its job is to put the object into a valid state, so that no other code ever meets a half-ready object. It has the name of the class and no return type. There may be several, chosen like overloaded functions.

```cpp
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>

class Product {
public:
    Product(std::string name, int price) : name_(std::move(name)), price_(price) {
        if (price_ < 0) throw std::invalid_argument("negative price");
    }
    explicit Product(std::string name) : Product(std::move(name), 0) {}

    void print() const { std::cout << name_ << " " << price_ << "\n"; }

private:
    std::string name_;
    int price_;
};

int main() {
    Product("cup", 4).print();
    Product("sample").print();
    try {
        Product broken("cup", -1);
    } catch (const std::invalid_argument& error) {
        std::cout << error.what() << "\n";
    }
}
```

Output:
```text
cup 4
sample 0
negative price
```

### The member initializer list

The part between `:` and `{` is the **member initializer list**. It gives each member its first value. You could also write `name_ = name;` inside the braces, but that is something else. By the time the body starts, every member already exists. So the string would first be created empty and then assigned. For three kinds of member the list is the only way: members that are `const`, references, and types without a default constructor.

Members are always initialized in the order in which they are **declared in the class**, not in the order of the list. This is a real trap.

```cpp
class Table {
public:
    explicit Table(int rows) : rows_(rows), cells_(rows_ * 10) {}
private:
    int cells_;   // declared first, so initialized first
    int rows_;
};
```

`cells_` is computed from `rows_`, which has no value yet. The compiler warns with `-Wall`, because the order of the list does not match. Keep both in the same order, and avoid using one member to compute another.

The second constructor of `Product` calls the first one. This is a **delegating constructor**. It keeps the check in one place. Another way to reduce constructors is a default value next to the member, such as `int price_ = 0;`, which applies whenever a constructor does not mention the member.

### The default constructor

A constructor that can be called without arguments is the **default constructor**. If you write no constructor at all, the compiler makes one. As soon as you write any constructor, it does not. You can ask for it again with `Product() = default;`. Ask whether an "empty" object makes sense at all. If not, leave it out.

The default constructor is needed for `std::vector<Product> v(10);` and for `map[key]` with a new key, because both create objects without arguments.

### explicit

A constructor that can be called with one argument also works as a silent conversion.

```cpp
#include <iostream>

class Buffer {
public:
    Buffer(int size) : size_(size) {}
    int size() const { return size_; }
private:
    int size_;
};

void send(const Buffer& buffer) {
    std::cout << "sending " << buffer.size() << " bytes\n";
}

int main() {
    send(42);
}
```

Output:
```text
sending 42 bytes
```

Somebody probably meant something else by `send(42)`, but the compiler turned the number into a buffer of 42 bytes. With `explicit Buffer(int size)` this call is an error, and one has to write `send(Buffer(42))`. Mark constructors with one argument `explicit`, unless the conversion is natural, as from a literal to a string.

### If a constructor fails

A constructor has no return value, so it reports failure by throwing an exception. The object then never existed, and its destructor does not run. Members that were already set up are destroyed properly. So an object that you hold is always valid, and there is no need for an `init()` function and a flag that says whether it was called.

> `Product p();` does not create an object. The compiler reads it as the declaration of a function `p` that returns a Product. Write `Product p;` or `Product p{};`. This is known as the most vexing parse.

### Exercise

Write a class `Interval` with a start and an end. The start must not be larger than the end. If the arguments come in the wrong order, the constructor exchanges them. `length()` gives the difference. A second constructor with one argument makes an interval from 0 to that number, and must not work as a silent conversion.

### Solution

```cpp
#include <algorithm>
#include <iostream>

class Interval {
public:
    Interval(int a, int b) : start_(std::min(a, b)), end_(std::max(a, b)) {}
    explicit Interval(int end) : Interval(0, end) {}
    int length() const { return end_ - start_; }
private:
    int start_;
    int end_;
};

int main() {
    std::cout << Interval(9, 4).length() << " " << Interval(-3).length() << "\n";
}
```

Output:
```text
5 3
```

Both members get their right value in the initializer list, so the body stays empty. The second constructor delegates, so the rule about the order holds there too.

### Key points

- Set members in the initializer list, not by assignment in the body.
- Members are initialized in the order of their declaration, whatever the list says.
- Writing any constructor removes the automatic default constructor.
- Mark constructors that take one argument `explicit`.
- A constructor reports failure by throwing, and then the object never existed.

### Questions

Question: Why prefer the member initializer list over assignments in the constructor body?
Answer: The list creates each member directly with its value. In the body the members already exist, so a string or vector would be created empty first and then assigned. Const members, references and members without a default constructor can only be set in the list.

Question: In what order are the members of a class initialized?
Answer: In the order in which they are declared in the class. The order of the initializer list does not matter. They are destroyed in the reverse order. If one member is computed from another that is declared later, it reads an uninitialized value.

Question: What does explicit do?
Answer: It stops a constructor from being used for implicit conversions, and does the same for conversion operators. Without it, a function that takes a Buffer could be called with a plain int, which often hides a mistake.

Question: What happens when a constructor throws an exception?
Answer: The object is considered never created, so its destructor does not run. The members and base classes that were already complete are destroyed in reverse order. If each of them cleans up after itself, nothing leaks.

## Const members, static members and enumerations
Three small features make classes safer to use: functions that promise not to change the object, members that belong to the class and not to one object, and types with a fixed set of named values.

### const member functions and this

Inside a member function, `this` is a pointer to the object that the function was called on. `balance_` is short for `this->balance_`. When you put `const` after the parameter list, `this` points to a constant object. The function can then read members but not change them.

It matters because of `const` references. If a function receives `const Playlist& list`, it can call only `const` member functions on it. A getter without `const` is therefore useless for such callers. So decide for each function, from the first day, whether it changes the object. Adding `const` later spreads through many files.

```cpp
#include <iostream>
#include <string>
#include <utility>
#include <vector>

class Playlist {
public:
    Playlist& add(std::string title) {
        titles_.push_back(std::move(title));
        return *this;
    }

    std::string& operator[](std::size_t i) { return titles_[i]; }
    const std::string& operator[](std::size_t i) const { return titles_[i]; }
    std::size_t size() const { return titles_.size(); }

private:
    std::vector<std::string> titles_;
};

void show(const Playlist& list) {
    for (std::size_t i = 0; i < list.size(); ++i) std::cout << list[i] << ";";
    std::cout << "\n";
}

int main() {
    Playlist list;
    list.add("Rain").add("Harbor");
    list[0] = "Snow";
    show(list);
}
```

Output:
```text
Snow;Harbor;
```

The class has two versions of `operator[]`, the function behind the brackets. For a normal object the first one is chosen, and its result can be assigned to. For a constant object the second one is chosen, and its result is read-only. Returning `*this` as a reference lets calls be chained.

A member marked `mutable` may be changed even in a `const` function. It is for things that callers cannot notice, such as a cached result or a mutex. A `const` function should also be safe to call from several threads at once, so protect such a member.

`const` applies to the members themselves and not to what they point at. If a class holds an `int*`, a `const` function can still change the `int` behind it.

### static members

A **static member** exists once for the whole class. All objects share it, and it can be used without any object, as `Session::count()`. A static member function has no `this`, so it can use only static members and its parameters.

```cpp
#include <iostream>

class Session {
public:
    static constexpr int max_minutes = 30;

    Session() { ++open_; }
    ~Session() { --open_; }
    Session(const Session&) = delete;
    Session& operator=(const Session&) = delete;

    static int count() { return open_; }

private:
    inline static int open_ = 0;
};

int main() {
    Session first;
    {
        Session second;
        std::cout << Session::count() << "\n";
    }
    std::cout << Session::count() << " " << Session::max_minutes << "\n";
}
```

Output:
```text
2
1 30
```

`~Session()` is the **destructor**. It runs when the object ends, here at the closing brace of the inner block. `= delete` forbids copying, because a copy would not be counted. `inline static` lets you give the value inside the class (since C++17). Before that, the definition had to stand in one source file. `static constexpr` is the usual way to write a constant that belongs to a class.

Remember that static data is a kind of global variable. It is shared by all threads and all tests. Use it for constants freely and for changing state rarely.

### enum class

A status that is stored as 0, 1 or 2 says nothing to the reader and accepts 7 without complaint. An **enumeration** is a type with named values.

```cpp
#include <iostream>
#include <string_view>

enum class Status { queued, running, done };

std::string_view name(Status status) {
    switch (status) {
        case Status::queued: return "queued";
        case Status::running: return "running";
        case Status::done: return "done";
    }
    return "unknown";
}

int main() {
    const Status status = Status::running;
    std::cout << name(status) << " " << static_cast<int>(status) << "\n";
}
```

Output:
```text
running 1
```

`enum class` keeps its names inside the type, so two enumerations can both have a value `done`, and it does not turn into a number by itself. The older `enum` without `class` does neither. Leave `default` out of a `switch` like this one. Then `-Wall` warns you when somebody adds a value and forgets this place. You can choose the storage type, as in `enum class Flag : std::uint8_t`.

`using Id = std::int64_t;` gives a type a second name, an **alias**. It makes code easier to read, but it is not a new type: an `Id` and any other 64-bit number can still be mixed up. For real protection, wrap the number in a small struct.

### Exercise

Write a class `Ticket` that gives each object the next number, starting with 1. `number()` returns it, and the static function `issued()` tells how many tickets were made.

### Solution

```cpp
#include <iostream>

class Ticket {
public:
    Ticket() : number_(++issued_) {}
    int number() const { return number_; }
    static int issued() { return issued_; }
private:
    inline static int issued_ = 0;
    int number_;
};

int main() {
    const Ticket first;
    const Ticket second;
    std::cout << first.number() << second.number() << Ticket::issued() << "\n";
}
```

Output:
```text
122
```

The counter belongs to the class and the number to each object. `number()` must be `const`, because the tickets are constant.

### Key points

- Only `const` member functions can be called on a constant object or reference.
- Overload on `const` to give read-only access to constant objects.
- A static member exists once per class, and a static function has no `this`.
- `enum class` keeps its names to itself and does not convert to a number silently.

### Questions

Question: What does const after a member function's parameter list mean?
Answer: The function promises not to change the object. Inside it, `this` points to a const object, so members cannot be modified, except those marked mutable. Only such functions can be called on const objects and through const references.

Question: Why can a static member function not use normal members directly?
Answer: It is not called on an object, so it has no `this` pointer, and there is no object whose members it could mean. It can use static members, or members of an object that it receives as a parameter.

Question: What are the advantages of enum class over a plain enum?
Answer: Its names are inside the scope of the type, so they do not clash with others, and there is no silent conversion to int, so unrelated values cannot be mixed. The storage type is also defined, which allows a forward declaration.

Question: When is mutable justified?
Answer: When a const function must change something that does not affect the visible state, such as a cache or a mutex. The object still looks the same to callers. If threads share the object, the mutable part must be protected.
