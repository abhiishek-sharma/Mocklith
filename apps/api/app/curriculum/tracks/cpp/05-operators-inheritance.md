---
title: Operators, conversions and inheritance
level: intermediate
---

## Operator overloading and comparisons
For numbers you write `a + b < c`. Your own types can offer the same. An overloaded operator is a function with a special name such as `operator+`. It is right when the meaning is obvious to every reader: money, vectors, dates, matrices. It is wrong when people must guess.

```cpp
#include <iostream>

class Money {
public:
    explicit Money(long long cents) : cents_(cents) {}

    Money& operator+=(const Money& other) {
        cents_ += other.cents_;
        return *this;
    }
    Money operator-() const { return Money(-cents_); }

    friend Money operator+(Money left, const Money& right) {
        left += right;
        return left;
    }
    friend bool operator==(const Money&, const Money&) = default;
    friend std::ostream& operator<<(std::ostream& out, const Money& m) {
        const long long rest = m.cents_ % 100;
        return out << m.cents_ / 100 << (rest < 10 ? ".0" : ".") << rest;
    }

private:
    long long cents_;
};

int main() {
    Money total(1250);
    total += Money(55);
    std::cout << total + Money(100) << " " << (total == Money(1305)) << "\n";
}
```

Output:
```text
14.05 1
```

The example prints amounts that are zero or larger. Look at the parts.

- `operator+=` changes the object, so it is a member and returns `*this`.
- `operator+` makes a new value. It takes `left` by value, which is the copy it needs, and reuses `+=`. This way the two can never disagree.
- `operator<<` must be a free function, because its left side is the stream and not your class. It returns the stream, so that calls can be chained.
- A `friend` function defined inside the class is a free function that may use the private members.

### Member or free function

An operator that changes its left side (`=`, `+=`, `[]`, `()`, `->`, `++`) should be a member. For `=`, `[]`, `()` and `->` this is a rule of the language. A symmetric operator (`+`, `==`, `<`) should be a free function, so that conversions work for both sides in the same way.

You cannot create new operators, change precedence, or change what operators do with built-in types only. The operators `::`, `.`, `.*` and `?:` cannot be overloaded. Do not overload `&&`, `||` or the comma: your version would lose the short-circuit rule and always evaluate both sides.

### Comparisons in one line

Before C++20 a type that could be sorted needed six operators. Now two lines are enough.

```cpp
#include <algorithm>
#include <compare>
#include <iostream>
#include <string>
#include <vector>

struct Version {
    int major = 0;
    int minor = 0;
    int patch = 0;
    auto operator<=>(const Version&) const = default;
};

struct Task {
    int priority;
    std::string name;
    std::strong_ordering operator<=>(const Task& other) const {
        if (auto c = other.priority <=> priority; c != 0) return c;
        return name <=> other.name;
    }
    bool operator==(const Task&) const = default;
};

int main() {
    std::cout << (Version{1, 10, 0} > Version{1, 9, 5}) << "\n";
    std::vector<Task> tasks{{1, "sweep"}, {5, "ship"}, {5, "pay"}};
    std::sort(tasks.begin(), tasks.end());
    for (const Task& t : tasks) std::cout << t.name << " ";
    std::cout << "\n";
}
```

Output:
```text
1
pay ship sweep
```

`<=>` is the **three-way comparison operator**. Its result is less, equal or greater, all in one step. From it the compiler builds `<`, `<=`, `>` and `>=`. With `= default` it compares the members in the order of their declaration, which is what you want for `Version`. A defaulted `<=>` also gives you `==`. If you write `<=>` by hand, as in `Task`, you must ask for `==` separately, because comparing for equality can often be done faster.

`Task` puts high priority first by exchanging the two sides of the first comparison. For a type with floating point members, the result type is `std::partial_ordering`, since a value that is "not a number" compares with nothing.

### Two operators with odd forms

`++x` is written `T& operator++()`. `x++` is `T operator++(int)`, where the unused `int` only tells the two apart. The second must return the old value, so it makes a copy. That is the reason for the habit of writing `++it`.

`operator()` makes an object callable like a function. Such an object is a **function object**. It can hold data between calls. Lambdas, in a later lesson, are built on this.

### Exercise

Write a struct `Fraction` with `int num` and `int den` (always positive). Define `*` so that the result is reduced, `==` so that 1/2 equals 2/4, and `<<`. Print 2/3 times 3/4.

### Solution

```cpp
#include <iostream>
#include <numeric>

struct Fraction {
    int num;
    int den;
};

Fraction operator*(const Fraction& a, const Fraction& b) {
    const int n = a.num * b.num;
    const int d = a.den * b.den;
    const int g = std::gcd(n, d);
    return {n / g, d / g};
}

bool operator==(const Fraction& a, const Fraction& b) {
    return a.num * b.den == b.num * a.den;
}

std::ostream& operator<<(std::ostream& out, const Fraction& f) {
    return out << f.num << "/" << f.den;
}

int main() {
    std::cout << Fraction{2, 3} * Fraction{3, 4} << "\n";
    std::cout << (Fraction{1, 2} == Fraction{2, 4}) << "\n";
}
```

Output:
```text
1/2
1
```

A defaulted `==` would compare the members and say that 1/2 and 2/4 differ. Multiplying crosswise compares the values. A real type would also guard against overflow.

### Key points

- Overload an operator only when its meaning is obvious.
- Write `+=` as a member and build `+` on it.
- `operator<<` is a free function that returns the stream.
- A defaulted `<=>` gives all comparisons, member by member in order of declaration.
- Never overload `&&`, `||` or the comma.

### Questions

Question: Why is operator<< for output not a member of your class?
Answer: The left operand of a member operator is the object itself, and here the left operand is the stream. You cannot add members to std::ostream, so it is a free function, often a friend, that takes the stream and returns it for chaining.

Question: What does `auto operator<=>(const T&) const = default;` give you?
Answer: The compiler compares the members in the order of their declaration and builds <, <=, > and >= from the result. A defaulted == comes with it too. If you write <=> yourself, == is not generated and you must declare it.

Question: What is the difference between prefix and postfix ++ in an overloaded type?
Answer: Prefix changes the object and returns a reference to it. Postfix, marked by an unused int parameter, must return the old value, so it copies the object first. For iterators and larger types prefix can be cheaper.

Question: Why should you not overload && and ||?
Answer: The built-in versions evaluate the right side only when needed. An overloaded version is a normal function call, so both sides are always evaluated. Code that relies on the left side as a guard would break.

## Conversions, casts and explicit
C++ converts values between types in many places without asking. Some of these conversions help, and some hide bugs. You should know which ones happen, and how to ask for one openly.

### Conversions that happen by themselves

An **implicit conversion** needs no special syntax. The most common ones are:

- small number types to `int` in arithmetic, called **promotion**
- between number types, as in `double` to `int`, which cuts the fraction
- signed to unsigned when both are mixed in one expression
- an array to a pointer to its first item
- a pointer or a number to `bool`
- a derived class pointer or reference to its base class
- through a constructor that is not `explicit`, or through a conversion operator

At most one user-defined conversion is used in such a chain.

```cpp
#include <cstdint>
#include <iostream>

class Celsius {
public:
    explicit Celsius(double value) : value_(value) {}
    explicit operator double() const { return value_; }
    explicit operator bool() const { return value_ > 0; }
private:
    double value_;
};

int main() {
    const std::uint8_t a = 200;
    const std::uint8_t b = 100;
    const std::uint8_t sum = a + b;
    std::cout << a + b << " " << static_cast<int>(sum) << "\n";

    const Celsius water(12.5);
    std::cout << static_cast<double>(water) << "\n";
    if (water) std::cout << "above zero\n";
}
```

Output:
```text
300 44
12.5
above zero
```

`a + b` is computed as `int`, so it is 300. Storing it in one byte keeps only the lowest 8 bits, which gives 44. When the values are known only at run time, the compiler accepts this silently, unless you turn on `-Wconversion`. The initialization with braces, `std::uint8_t sum{a + b}`, would have been rejected here, unless the values are known constants whose result fits.

`operator double()` is a **conversion operator**. With `explicit`, it is used only when you ask for it. An explicit conversion to `bool` has one special right: it still works in the condition of an `if`, a `while`, `!`, `&&` and `||`. Smart pointers and streams use this.

### The four casts

A cast is an explicit request. C++ has four named casts, so that the reader and the compiler know what you intend.

| Cast | Use it for | Checked |
|---|---|---|
| `static_cast<T>(x)` | numbers, enums, `void*` back to its type, up and down a class tree that you are sure of | while compiling |
| `dynamic_cast<T*>(p)` | from a base to a derived class when you are not sure | at run time |
| `const_cast<T*>(p)` | removing `const` for an old interface that does not write | no |
| `reinterpret_cast<T*>(p)` | treating bits or addresses as another type, for low-level code | no |

The old form `(int)x` still exists. It tries several of these casts in a row until one fits, so it can turn into a `reinterpret_cast` by accident. It is also hard to search for. Do not use it.

Two warnings. If you remove `const` with `const_cast` and then write to an object that was created as `const`, the behavior is undefined. And reading an object through a `reinterpret_cast` pointer of another type usually breaks the **strict aliasing** rule, which is undefined behavior too. To look at the bits of a value, use `std::bit_cast` from C++20.

```cpp
#include <bit>
#include <cstdint>
#include <iostream>
#include <limits>
#include <optional>

std::optional<std::int16_t> to_int16(long long value) {
    using Limits = std::numeric_limits<std::int16_t>;
    if (value < Limits::min() || value > Limits::max()) return std::nullopt;
    return static_cast<std::int16_t>(value);
}

int main() {
    std::cout << std::hex << std::bit_cast<std::uint32_t>(1.0f) << std::dec << "\n";
    std::cout << to_int16(1200).value() << " "
              << to_int16(70000).has_value() << "\n";
    const double average = static_cast<double>(7) / 2;
    std::cout << average << "\n";
}
```

Output:
```text
3f800000
1200 0
3.5
```

A `static_cast` to a smaller number type never fails. It simply cuts. So check the range first when the value comes from outside. `std::optional` holds a value or nothing. A later lesson covers it. For comparing signed with unsigned numbers without a cast, `<utility>` has functions such as `std::cmp_less(-1, 1u)`, which gives the mathematical answer.

### How to avoid casts

Most casts are a sign that a type was chosen badly. Ask three questions before you write one. Can the variable have the right type from the start? Can the interface take a `const` reference? Can a virtual function or an overload do the job of a `dynamic_cast`? A few casts remain, mostly between number types. Write them next to the check that makes them safe.

### Exercise

`int percent(int part, int whole)` should return the rounded percentage, but `return part / whole * 100;` gives 0 for 1 of 3. Fix it without any floating point number, and then with `static_cast` and `std::lround`. Both give 33 for 1 of 3 and 67 for 2 of 3.

### Solution

```cpp
#include <cmath>
#include <iostream>

int percent_int(int part, int whole) {
    return (part * 100 + whole / 2) / whole;
}

int percent_real(int part, int whole) {
    return static_cast<int>(std::lround(100.0 * part / whole));
}

int main() {
    std::cout << percent_int(1, 3) << percent_int(2, 3) << "\n";
    std::cout << percent_real(1, 3) << percent_real(2, 3) << "\n";
}
```

Output:
```text
3367
3367
```

`1 / 3` is 0 in whole numbers, so the multiplication must come first. Adding half of the divisor rounds positive numbers to the nearest. In the second version `100.0` makes the whole expression a `double`, and `std::lround` returns a `long`.

### Key points

- Arithmetic on types smaller than `int` happens in `int`, and the result is cut when it is stored back.
- `static_cast` for ordinary conversions, `dynamic_cast` for checked downcasts, the other two only in low-level code.
- Avoid casts in the style of C, because they can silently do something dangerous.
- `explicit` on constructors and conversion operators prevents surprises.
- Use `std::bit_cast` to read the bits of a value as another type.

### Questions

Question: What is the difference between static_cast and reinterpret_cast?
Answer: static_cast performs a defined conversion between related types, such as double to int or base to derived pointer. reinterpret_cast only treats the same bits or address as another type. It converts nothing, and using the result is often undefined behavior.

Question: Why are C style casts discouraged?
Answer: `(T)x` may act as a const_cast, a static_cast or a reinterpret_cast, whichever compiles first. A change of types elsewhere can turn a harmless conversion into a dangerous one without a message. The named casts state the intent and are easy to find.

Question: What is an explicit operator bool good for?
Answer: It allows an object to be tested in conditions, as with smart pointers and streams, but prevents it from turning into a number elsewhere. Without explicit, an expression such as `pointer + 1` or a comparison of two unrelated objects could compile by accident.

Question: How do you read the bit pattern of a float safely?
Answer: With `std::bit_cast<std::uint32_t>(f)` in C++20, or by copying the bytes with std::memcpy before that. A reinterpret_cast of the pointer breaks the strict aliasing rule, so the optimizer may produce wrong results.

## Inheritance and virtual functions
**Inheritance** lets a class build on another one. A `Truck` that inherits from `Vehicle` has all members of `Vehicle` and adds its own. More important is what comes with it: a function that works with a `Vehicle&` also accepts a `Truck`. This is called **polymorphism**, one interface with many forms.

```cpp
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

class Employee {
public:
    explicit Employee(std::string name) : name_(std::move(name)) {}
    virtual ~Employee() = default;
    virtual int monthly_pay() const { return 3000; }
    const std::string& name() const { return name_; }
private:
    std::string name_;
};

class Seller : public Employee {
public:
    Seller(std::string name, int sales)
        : Employee(std::move(name)), sales_(sales) {}
    int monthly_pay() const override {
        return Employee::monthly_pay() + sales_ / 10;
    }
private:
    int sales_;
};

int main() {
    std::vector<std::unique_ptr<Employee>> staff;
    staff.push_back(std::make_unique<Employee>("Mina"));
    staff.push_back(std::make_unique<Seller>("Omar", 9000));
    for (const auto& person : staff) {
        std::cout << person->name() << " " << person->monthly_pay() << "\n";
    }
}
```

Output:
```text
Mina 3000
Omar 3900
```

`: public Employee` means "a Seller is an Employee". The constructor of the derived class must pass on what the base needs, in its initializer list. The base part is built first and destroyed last.

### What virtual does

A call to a normal member function is fixed while compiling. The compiler looks at the type of the expression, here `Employee`, and would always choose `Employee::monthly_pay`. **virtual** delays the choice to run time: the function that belongs to the real object is called. This is **dynamic dispatch**.

`override` in the derived class says that this function replaces a virtual one. Always write it. If you misspell the name or forget the `const`, you would create a new unrelated function, and the old one would still be called. With `override` this is an error while compiling. `final` after a function or class name forbids any further override or inheritance.

`Employee::monthly_pay()` with the class name in front calls the version of the base directly.

### How it works inside

The language does not say how to do it, but all common compilers use the same method. For each class with virtual functions they create one table of function addresses, the **vtable**. Each object of such a class gets a hidden pointer to the table of its real class, the **vptr**. A virtual call reads the vptr, reads the address from the table and jumps there.

So the costs are one pointer per object, usually 8 bytes, and one indirect call. The larger effect is that the compiler often cannot insert the body of the function in place, which is called inlining. In a loop over millions of small objects that matters. Elsewhere it does not.

### Three classic traps

**No virtual destructor.** If you delete a derived object through a base pointer, and the base destructor is not virtual, the behavior is undefined. Typically the derived part is not cleaned up. So a class meant as a base needs `virtual ~Base() = default;`.

**Slicing.** An object variable has a fixed size. If you copy a derived object into a base object, only the base part fits.

```cpp
#include <iostream>

struct Alarm {
    virtual ~Alarm() = default;
    virtual const char* sound() const { return "beep"; }
};
struct FireAlarm : Alarm {
    const char* sound() const override { return "SIREN"; }
};

void by_value(Alarm a) { std::cout << a.sound() << "\n"; }
void by_reference(const Alarm& a) { std::cout << a.sound() << "\n"; }

int main() {
    const FireAlarm alarm;
    by_value(alarm);
    by_reference(alarm);
}
```

Output:
```text
beep
SIREN
```

Polymorphism works only through references and pointers. For the same reason a `std::vector<Alarm>` cannot hold a real `FireAlarm`. Use a vector of smart pointers.

**Virtual calls in constructors.** While the base constructor runs, the derived part does not exist yet. So a virtual call there runs the version of the base, not of the derived class. The same is true in destructors. Do the work in a separate step after construction, or pass the needed value to the base constructor.

### Access and kinds of inheritance

`protected` members can be used by derived classes but not from outside. Keep data private even so, and offer protected functions if needed. With `private` inheritance the relation is hidden from the outside. It means "built with the help of" and not "is a". A plain member does the same job more clearly.

### Exercise

Write a base class `Discount` with a virtual function `int apply(int price) const` that returns the price unchanged. Derive `Percent` (constructor takes the percent) and `Voucher` (a fixed amount, never below 0). Apply each of them to 50 through a function that takes `const Discount&`.

### Solution

```cpp
#include <algorithm>
#include <iostream>

class Discount {
public:
    virtual ~Discount() = default;
    virtual int apply(int price) const { return price; }
};

class Percent : public Discount {
public:
    explicit Percent(int percent) : percent_(percent) {}
    int apply(int price) const override { return price * (100 - percent_) / 100; }
private:
    int percent_;
};

class Voucher : public Discount {
public:
    explicit Voucher(int amount) : amount_(amount) {}
    int apply(int price) const override { return std::max(0, price - amount_); }
private:
    int amount_;
};

void show(const Discount& d) { std::cout << d.apply(50) << " "; }

int main() {
    show(Discount{});
    show(Percent{10});
    show(Voucher{80});
    std::cout << "\n";
}
```

Output:
```text
50 45 0
```

`show` knows nothing about the kinds of discount. A new kind needs a new class, and `show` stays as it is.

### Key points

- `virtual` picks the function by the real type of the object at run time.
- Write `override` on every replacement, so that mistakes become compile errors.
- A base class that is deleted through a pointer needs a virtual destructor.
- Copying a derived object into a base object slices it.
- Virtual calls in constructors and destructors do not reach the derived class.

### Questions

Question: How do virtual functions work inside?
Answer: Compilers create a table of function addresses for each class with virtual functions, and each object holds a hidden pointer to the table of its real class. A virtual call loads that pointer, reads the address and calls it. The cost is one pointer per object and an indirect call that often cannot be inlined.

Question: Why does a base class need a virtual destructor?
Answer: When an object is deleted through a base pointer, the right destructor must be found at run time. Without virtual, the behavior is undefined, and typically only the base destructor runs, so resources of the derived part leak. Alternatively, make the destructor protected so that nobody can delete through the base.

Question: What is object slicing, and how do you avoid it?
Answer: Copying a derived object into a variable of the base type copies only the base part, so the derived data and behavior are lost. It happens with parameters by value and with containers of base objects. Pass by reference, and store smart pointers to the base.

Question: What happens when a constructor calls a virtual function?
Answer: The version of the class whose constructor is running is called, not that of the derived class, because the derived part is not built yet. If that version is pure virtual, the behavior is undefined. Avoid it, and call such functions after construction.

## Interfaces, composition and casting down
Inheritance is most useful when the base class holds no code and no data, only promises. Other languages call this an interface. In C++ it is a class whose functions are **pure virtual**, marked with `= 0`.

```cpp
#include <iostream>
#include <string>
#include <vector>

class Notifier {
public:
    virtual ~Notifier() = default;
    virtual void send(const std::string& text) = 0;
};

class ConsoleNotifier : public Notifier {
public:
    void send(const std::string& text) override {
        std::cout << "console: " << text << "\n";
    }
};

class RecordingNotifier : public Notifier {
public:
    void send(const std::string& text) override { sent.push_back(text); }
    std::vector<std::string> sent;
};

class OrderService {
public:
    explicit OrderService(Notifier& notifier) : notifier_(notifier) {}
    void place(int id) { notifier_.send("order " + std::to_string(id)); }
private:
    Notifier& notifier_;
};

int main() {
    ConsoleNotifier console;
    OrderService(console).place(7);

    RecordingNotifier fake;
    OrderService(fake).place(8);
    std::cout << fake.sent.size() << " " << fake.sent[0] << "\n";
}
```

Output:
```text
console: order 7
1 order 8
```

A class with at least one pure virtual function is **abstract**. You cannot create objects of it. A derived class stays abstract until it has overridden all of them.

`OrderService` gets its notifier from outside, by reference. This is **dependency injection**. The service does not know which kind it uses, so the test at the end can pass one that only records. Without the interface you could not test the service without printing. The reference also means that the notifier must live longer than the service.

### Composition first

Inheritance is the strongest tie between two classes. The derived class depends on the inner details of the base, and the relation cannot change at run time. **Composition** means that one class has another one as a member. It is looser, and it is usually the better first choice.

Ask two questions. Is the new thing really a kind of the old one, in every place where the old one is used? A square that inherits from a rectangle with `set_width` fails this test, because code that sets the width does not expect the height to change. Do you need to treat different kinds through one interface? If one answer is no, use a member.

This first question has a name, the **Liskov substitution principle**: a derived object must work wherever the base is expected, without surprises.

### More than one base

A class may have several bases. With pure interfaces this is safe and common: `class File : public Reader, public Writer`. With bases that have data it can become the **diamond problem**. `Device` holds a name, `Printer` and `Scanner` both inherit from `Device`, and `Copier` inherits from both. A `Copier` now has two `Device` parts with two names, and the use of `name` is ambiguous.

```cpp
#include <iostream>
#include <string>
#include <utility>

struct Device {
    explicit Device(std::string n) : name(std::move(n)) {}
    std::string name;
};
struct Printer : virtual Device {
    Printer() : Device("printer") {}
};
struct Scanner : virtual Device {
    Scanner() : Device("scanner") {}
};
struct Copier : Printer, Scanner {
    Copier() : Device("copier") {}
};

int main() {
    Copier copier;
    std::cout << copier.name << "\n";
}
```

Output:
```text
copier
```

**Virtual inheritance** makes the shared base exist only once. The most derived class, `Copier`, then builds it directly, and the calls to `Device` in the middle classes are ignored. This adds cost and rules that few people remember. It is good to know for interviews and better to avoid in designs. Keep data out of shared bases.

### From base to derived

Sometimes you hold a base pointer and need to know whether the object is of one particular kind. `dynamic_cast` asks at run time. It needs at least one virtual function in the base. With a pointer it gives `nullptr` when the object is of another kind. With a reference it throws `std::bad_cast`.

```cpp
#include <iostream>
#include <memory>
#include <vector>

struct Shape {
    virtual ~Shape() = default;
};
struct Circle : Shape {
    int radius = 4;
};
struct Square : Shape {};

int main() {
    std::vector<std::unique_ptr<Shape>> shapes;
    shapes.push_back(std::make_unique<Square>());
    shapes.push_back(std::make_unique<Circle>());
    for (const auto& shape : shapes) {
        if (const auto* circle = dynamic_cast<const Circle*>(shape.get())) {
            std::cout << "circle " << circle->radius << "\n";
        } else {
            std::cout << "something else\n";
        }
    }
}
```

Output:
```text
something else
circle 4
```

A chain of such tests is a warning sign. Each new class needs a change in every chain. Usually a virtual function in the base expresses the same thing better. If the set of kinds is fixed and small, `std::variant` from a later lesson is a good alternative without inheritance. `static_cast` can also go down the tree and is faster, but it checks nothing. If you are wrong, the behavior is undefined.

The information that `dynamic_cast` uses is called run-time type information. Some projects, for example on small devices, switch it off.

### Exercise

Define an interface `Clock` with `int hour() const`. Write a class `Greeter` that uses a `const Clock&` and returns `"good morning"` before 12 and `"hello"` otherwise. Test it with a fixed clock for 9 and 15.

### Solution

```cpp
#include <iostream>
#include <string>

class Clock {
public:
    virtual ~Clock() = default;
    virtual int hour() const = 0;
};

class FixedClock : public Clock {
public:
    explicit FixedClock(int hour) : hour_(hour) {}
    int hour() const override { return hour_; }
private:
    int hour_;
};

class Greeter {
public:
    explicit Greeter(const Clock& clock) : clock_(clock) {}
    std::string greet() const {
        return clock_.hour() < 12 ? "good morning" : "hello";
    }
private:
    const Clock& clock_;
};

int main() {
    const FixedClock early(9);
    const FixedClock late(15);
    std::cout << Greeter(early).greet() << ", " << Greeter(late).greet() << "\n";
}
```

Output:
```text
good morning, hello
```

In the real program another class returns the real hour. The greeter can be tested at any time of day, because it does not ask the system by itself.

### Key points

- A function marked `= 0` is pure virtual, and its class is abstract.
- Pass an interface by reference into a class that needs it, so that tests can use a fake.
- Prefer composition, and inherit only when the derived type can always stand in for the base.
- Virtual inheritance keeps one shared base in a diamond.
- `dynamic_cast` on a pointer gives `nullptr` when the type does not match.

### Questions

Question: What is a pure virtual function, and what is an abstract class?
Answer: A pure virtual function is declared with `= 0` and must be overridden by a concrete derived class. A class with at least one of them is abstract and cannot be instantiated. C++ uses such classes as interfaces.

Question: When do you prefer composition over inheritance?
Answer: Whenever the new class only uses the other one and is not a true kind of it. Composition keeps the classes loosely tied, hides the part and lets you replace it. Inheritance fits when callers must treat several types through one interface.

Question: Explain the diamond problem and its solution in C++.
Answer: A class inherits from two classes that share a base, so it contains two copies of that base and access to its members is ambiguous. If both middle classes inherit virtually, there is only one shared base, which the most derived class constructs. Avoiding data in shared bases is better still.

Question: What does dynamic_cast do when the cast is not possible?
Answer: With a pointer it returns nullptr. With a reference it throws std::bad_cast, because there is no null reference. It works only when the source type has a virtual function, since it needs the run-time type information.
