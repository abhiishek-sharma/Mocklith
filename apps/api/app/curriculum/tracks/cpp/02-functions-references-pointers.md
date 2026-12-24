---
title: Functions, references, pointers and strings
level: basic
---

## Functions, parameters and overloads
A function gives a name to a piece of work, so that you can use it in many places and test it alone. In C++ you state the type of the result and of every parameter.

```cpp
#include <iostream>
#include <string>

double with_tax(double price, double rate = 0.2) {
    return price * (1 + rate);
}

void print_line(int number) { std::cout << "int " << number << "\n"; }
void print_line(double number) { std::cout << "double " << number << "\n"; }
void print_line(const std::string& text) {
    std::cout << "text " << text << "\n";
}

int main() {
    std::cout << with_tax(10) << " " << with_tax(10, 0.5) << "\n";
    print_line(3);
    print_line(2.5);
    print_line("three");
}
```

Output:
```text
12 15
int 3
double 2.5
text three
```

`rate` has a **default argument**. The caller may leave it out. Default arguments must be the last ones, and you write them once, normally in the header. `void` means that the function gives nothing back.

### Overloading

Several functions may share a name if their parameter types differ. This is **overloading**. The compiler looks at the arguments and chooses the best match. An exact match is better than one that needs a conversion, and a standard conversion such as `int` to `double` is better than one through a class. If two candidates are equally good, the call is **ambiguous** and does not compile. For example, `print_line(5L)` fails here, because converting a `long` to `int` or to `double` counts as equally good.

You cannot overload on the return type alone, since a call does not show which one you want. Overload only when the functions do the same job for different types. If the job differs, give them different names.

### Declaration and definition

The compiler reads a file from top to bottom. A function must be declared before it is called. A **declaration** is the first line with a semicolon: `double with_tax(double price, double rate);`. A **definition** has the body. You may repeat the declaration as often as you like, but there must be only one definition in the whole program. This is how large programs work: headers carry the declarations and one `.cpp` file carries each definition.

### Arguments are copied

A parameter is a new variable that starts as a copy of the argument. This is called **pass by value**. A change to it stays inside the function.

```cpp
#include <iostream>

int next_ticket() {
    static int last = 100;
    ++last;
    return last;
}

int factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}

void reset(int number) { number = 0; }

int main() {
    int counter = 7;
    reset(counter);
    std::cout << counter << " " << factorial(5) << "\n";
    next_ticket();
    std::cout << next_ticket() << "\n";
}
```

Output:
```text
7 120
102
```

`reset` changes only its own copy. The next lesson shows references, which let a function work on the caller's object.

`factorial` calls itself. This is **recursion**. Every call has its own variables, and there must be a case that ends the chain. Each open call uses some memory on the stack, so a recursion that goes very deep can crash. Use a loop for simple repetition.

### Where names live

A name is visible from its declaration to the end of the block that contains it. That region is its **scope**. How long the object itself lives is a separate matter.

| Kind | Where it is written | Lives |
|---|---|---|
| automatic | local variable in a block | until the block ends |
| static local | local variable with `static` | from the first use until the program ends |
| global | outside all functions | for the whole program |
| dynamic | created with `new` or by a library type | until it is deleted |

`last` in the example is a static local. It is set up once, the first time that control reaches it, and keeps its value between calls. Since C++11 this setup is safe even when several threads arrive together. Avoid global variables that change. Any function can touch them, so nobody can tell what a call does by reading it, and tests influence each other.

You can put your own names in a namespace: `namespace shop { ... }`, used as `shop::with_tax(10)`. Large programs do this for every library. A namespace without a name makes its content private to one source file.

### Exercise

Write two overloads of `area`. One takes the side of a square as `int`. The other takes width and height. `area(4)` gives 16 and `area(3, 5)` gives 15. Then say why you could also use a default argument here, and why it is worse.

### Solution

```cpp
#include <iostream>

int area(int side) { return side * side; }
int area(int width, int height) { return width * height; }

int main() {
    std::cout << area(4) << " " << area(3, 5) << "\n";
}
```

Output:
```text
16 15
```

A default argument cannot refer to another parameter, so you would need a special value such as `int height = -1` and a test for it. The overloads say the same thing without a magic number.

### Key points

- Arguments are passed by value unless the parameter is a reference or pointer.
- Overloads differ in parameter types, never only in the return type.
- A declaration may be repeated, and a definition exists once.
- A static local is set up once and keeps its value between calls.

### Questions

Question: How does the compiler choose between overloaded functions?
Answer: It collects the functions that can accept the arguments and ranks the conversions needed. An exact match beats a promotion, which beats a standard conversion, which beats a user-defined one. If no candidate is better than all others, the call is ambiguous and does not compile.

Question: Can two functions differ only in their return type?
Answer: No. The return type takes no part in overload resolution, because a call such as `read();` would not show which one is meant. The compiler reports an error.

Question: What is the difference between a declaration and a definition?
Answer: A declaration introduces a name and its type, so that others can use it. A definition also provides the body or the storage. Many declarations are fine, but a normal function or variable must have exactly one definition in the program.

Question: What does static do to a local variable?
Answer: The variable is created once, when control first reaches it, and lives until the program ends. It keeps its value between calls, but its name is still visible only in that function.

## References and const references
A copy is fine for an `int`. For a text of a million characters, a copy costs time and memory. And sometimes a function should change the caller's object. A **reference** solves both. It is another name for an object that already exists.

```cpp
#include <iostream>
#include <string>

void add_mark(std::string& text) {
    text += "!";
}

std::size_t count_spaces(const std::string& text) {
    std::size_t spaces = 0;
    for (char c : text) {
        if (c == ' ') ++spaces;
    }
    return spaces;
}

int main() {
    std::string message = "see you at noon";
    std::string& alias = message;
    alias = "see you at one";
    add_mark(message);
    std::cout << message << "\n" << count_spaces(message) << "\n";
}
```

Output:
```text
see you at one!
3
```

`std::string&` is read as "reference to string". `alias` is not a second string. Every use of `alias` is a use of `message`. The line `alias = "see you at one";` does not make the reference point elsewhere. It changes `message`.

### The rules of references

- A reference must be given an object when it is created. `int& r;` does not compile.
- It can never be moved to another object later.
- There is no null reference in a correct program. That is why a function that takes a reference does not need to check for one.
- A plain reference `T&` cannot be tied to a temporary value. `add_mark("hi")` fails to compile, since the change would go to an object that disappears at once.
- A `const T&` accepts temporaries too, and promises not to change the object.

### How to choose a parameter type

This table covers nearly all everyday functions.

| The function wants to | Write | Example |
|---|---|---|
| read a small value | `T` | `int`, `double`, `char` |
| read a larger object | `const T&` | `const std::string&` |
| change the caller's object | `T&` | `std::vector<int>&` |
| keep its own copy | `T`, and move it | constructor parameters |
| accept "no object" | `const T*` or `T*` | next lesson |

"Small" means up to about the size of two pointers and cheap to copy. A reference to an `int` gains nothing, because it is implemented as an address, and the function must follow it.

If a function produces a result, return it. Do not hand it out through a `T&` parameter. `std::string make_label(int id)` is easier to read than `void make_label(int id, std::string& result)`, and modern C++ returns large objects without copying them. If there are several results, return a small struct.

### References in loops

The range-based for makes a copy of each item unless you ask for a reference.

```cpp
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> names{"ana", "li"};
    for (auto name : names) name += "?";
    for (auto& name : names) name += "!";
    for (const auto& name : names) std::cout << name << " ";
    std::cout << "\n";
}
```

Output:
```text
ana! li!
```

The first loop changes copies, which are thrown away. The second changes the real items. The third reads without copying. Make `const auto&` your default in loops.

### A reference must not outlive its object

The compiler does not track how long a reference is valid. If the object ends first, you have a **dangling reference**, and using it is undefined behavior.

```cpp
const std::string& worst() {
    std::string text = "gone";
    return text;          // text ends here
}
```

`text` is destroyed when the function returns, so the caller gets a name for nothing. Compilers warn about this simple form, but not about longer ones. Return by value instead. Returning a reference is right only when the object lives longer than the call: a member of the class, an item of a container that was passed in, or a static object.

There is one helpful exception. When you tie a local `const T&` directly to a temporary, as in `const std::string& s = make_label(3);`, the temporary lives as long as the reference. This does not work through a function that returns its own parameter by reference.

### Exercise

Write `swap_values(int& a, int& b)` that exchanges two numbers. Then explain in one sentence why it could not work with parameters of type `int`.

### Solution

```cpp
#include <iostream>

void swap_values(int& a, int& b) {
    const int old = a;
    a = b;
    b = old;
}

int main() {
    int left = 1;
    int right = 2;
    swap_values(left, right);
    std::cout << left << " " << right << "\n";
}
```

Output:
```text
2 1
```

With plain `int` parameters the function would exchange its own two copies, and the caller's variables would stay as they were. The library has `std::swap` for this.

### Key points

- A reference is another name for an existing object and can never be moved to a different one.
- Read large objects through `const T&`, and change them through `T&`.
- Use `const auto&` in a range-based for, unless you need to change the item or it is small.
- Never return a reference to a local variable.

### Questions

Question: What is the difference between a reference and a pointer?
Answer: A reference must be bound to an object when it is created, cannot be bound to another one later and is never null in correct code. A pointer is an object of its own that holds an address. It can be changed, can be null, and needs `*` or `->` to reach the target.

Question: Why can `const std::string&` accept the literal "hello" while `std::string&` cannot?
Answer: The literal is not a std::string, so the compiler creates a temporary string. A const reference may be bound to a temporary. A non-const reference may not, because a change to an object that is about to disappear is almost always a mistake.

Question: When is passing by value better than passing by const reference?
Answer: For small, cheap types such as int or a string view, because a copy is as cheap as an address and avoids following it. Also when the function needs its own copy anyway: then take it by value and move it into place.

Question: A function returns `const std::string&` to a local string. What happens?
Answer: The local string is destroyed when the function returns, so the reference dangles. Reading through it is undefined behavior. Return the string by value, which is cheap thanks to moves and copy elision.

## Pointers and addresses
Every object in memory has an address, a number that says where it starts. A **pointer** is a variable that holds such an address. References cover most needs, but pointers are still the base of the language: they can mean "nothing", they can be changed to point elsewhere, and older libraries and the operating system use them everywhere.

```cpp
#include <iostream>

int main() {
    int stock = 5;
    int other = 9;
    int* p = &stock;
    *p = 6;
    std::cout << stock << " " << *p << "\n";
    p = &other;
    std::cout << *p << " " << (p == &stock) << "\n";
    p = nullptr;
    std::cout << (p ? "points somewhere" : "points nowhere") << "\n";
}
```

Output:
```text
6 6
9 0
points nowhere
```

- `int* p` declares a pointer to an `int`.
- `&stock` gives the address of `stock`.
- `*p` is the object at that address. Going there is called **dereferencing**.
- `nullptr` is a pointer that points at nothing. In a condition it counts as false.

The signs `*` and `&` have two meanings each. In a declaration, `int* p` and `int& r` form a type. In an expression, `*p` follows a pointer and `&x` takes an address. For a pointer to a struct or class, `p->name` is short for `(*p).name`.

### Null and other bad pointers

Dereferencing a pointer that does not lead to a living object is undefined behavior. There are three common ways to get there: the pointer is null, it was never given a value, or its object has ended. The null case usually crashes at once, which is lucky. The others may seem to work.

Use a pointer parameter to say "this may be missing", and check it.

```cpp
#include <iostream>
#include <string>
#include <vector>

struct User {
    int id;
    std::string name;
};

const User* find_user(const std::vector<User>& users, int id) {
    for (const User& user : users) {
        if (user.id == id) return &user;
    }
    return nullptr;
}

int main() {
    const std::vector<User> users{{1, "Mina"}, {2, "Omar"}};
    if (const User* found = find_user(users, 2)) {
        std::cout << found->name << "\n";
    }
    std::cout << (find_user(users, 9) == nullptr) << "\n";
}
```

Output:
```text
Omar
1
```

The pointer goes to an object inside the caller's vector, so it stays valid as long as that vector is not changed or destroyed. In this course a plain pointer always means "I only look at this object, I do not own it". Owning pointers have their own types, which come in a later chapter.

### Pointers and arrays

An old style array such as `int values[4]` is a row of objects side by side. In most expressions its name turns into a pointer to the first item. Adding 1 to a pointer moves it by one item, not by one byte. `p[i]` means exactly `*(p + i)`. Two pointers into the same array can be subtracted, which gives the number of items between them.

```cpp
#include <iostream>

int total(const int* first, const int* last) {
    int sum = 0;
    for (; first != last; ++first) sum += *first;
    return sum;
}

int main() {
    const int values[4] = {3, 1, 4, 1};
    std::cout << total(values, values + 4) << "\n";
    std::cout << *(values + 2) << " " << values[2] << "\n";
    std::cout << &values[3] - &values[0] << "\n";
}
```

Output:
```text
9
4 4
3
```

`values + 4` points one past the last item. You may form this address and compare with it, but you must not read it. This half-open range, from `first` up to but not including `last`, is the pattern of the whole standard library.

An array that is passed to a function loses its length, because only the pointer arrives. That is a main source of reads past the end. Prefer `std::vector` and `std::span`, which know their size.

### const with pointers

Read the type from right to left.

| Declaration | Meaning |
|---|---|
| `const int* p` | the int cannot be changed through p, p can move |
| `int* const p` | p cannot move, the int can be changed |
| `const int* const p` | neither |

### Exercise

Write `const int* find_first_negative(const std::vector<int>& v)`. It returns a pointer to the first negative number, or `nullptr`. Use it on `{4, -2, -7}` and print the number and its index.

### Solution

```cpp
#include <iostream>
#include <vector>

const int* find_first_negative(const std::vector<int>& v) {
    for (const int& n : v) {
        if (n < 0) return &n;
    }
    return nullptr;
}

int main() {
    const std::vector<int> v{4, -2, -7};
    if (const int* p = find_first_negative(v)) {
        std::cout << *p << " at " << p - v.data() << "\n";
    }
}
```

Output:
```text
-2 at 1
```

The loop variable must be a reference. With `int n`, the function would return the address of a local copy. `v.data()` is a pointer to the first item, so the difference is the index.

### Key points

- A pointer holds an address, can be changed and can be `nullptr`.
- Dereferencing a null, uninitialized or outdated pointer is undefined behavior.
- `p[i]` is `*(p + i)`, and pointer arithmetic counts items, not bytes.
- One past the end may be compared but not read.
- `const int*` protects the target, and `int* const` protects the pointer.

### Questions

Question: When do you choose a pointer parameter over a reference parameter?
Answer: When "no object" is a valid input, since a pointer can be nullptr. Also when the function must be able to move on to other objects or works with an interface from C. When an object is always required, a reference states it in the type.

Question: What is the difference between `const char* p` and `char* const p`?
Answer: In the first, the characters cannot be changed through p, but p can be set to another address. In the second, p always holds the same address, but the character there can be changed.

Question: What is a dangling pointer?
Answer: A pointer whose object no longer exists, for example because a local variable went out of scope, memory was freed or a vector moved its items. The address still looks normal, so a null check does not find it. Using it is undefined behavior.

Question: Why use nullptr and not 0 or NULL?
Answer: nullptr has its own type that converts only to pointers. 0 is an int, and NULL may be one too, so an overloaded call such as f(NULL) can pick the int version or be ambiguous. nullptr always picks the pointer version.

## Strings and string views
`std::string` from `<string>` holds text. It owns its characters, grows when needed and frees its memory by itself. You use it like a basic value: you can copy, compare and join strings.

```cpp
#include <iostream>
#include <string>

int main() {
    std::string path = "logs/2026/app.log";
    std::cout << path.size() << " " << path[0] << path.back() << "\n";

    const auto dot = path.rfind('.');
    if (dot != std::string::npos) {
        std::cout << path.substr(0, dot) << " + " << path.substr(dot) << "\n";
    }
    path.replace(0, 4, "backup");
    path += ".old";
    std::cout << path << "\n";
    std::cout << path.starts_with("backup/") << path.ends_with(".log") << "\n";
    std::cout << std::stoi("42") + 1 << " " << "id-" + std::to_string(7) << "\n";
}
```

Output:
```text
17 lg
logs/2026/app + .log
backup/2026/app.log.old
10
43 id-7
```

`find` and `rfind` return a position, or `std::string::npos` when nothing was found. `npos` is a very large unsigned number, so a test like `if (path.find('x'))` is wrong: position 0 counts as false and "not found" counts as true. `substr(start, length)` makes a new string.

### The most used operations

| Task | Code |
|---|---|
| length, is it empty | `s.size()`, `s.empty()` |
| add at the end | `s += "x"`, `s.push_back('x')` |
| part of a string | `s.substr(pos, len)` |
| find text | `s.find("ab")`, `s.rfind('a')`, `s.find_first_of(" \t")` |
| insert, remove | `s.insert(pos, "x")`, `s.erase(pos, len)` |
| compare | `==`, `<`, `s.compare(t)` |
| text to number | `std::stoi`, `std::stod`, `std::from_chars` |
| number to text | `std::to_string`, `std::format` |

`std::stoi` throws an exception when there is no number at the start, and it silently ignores text after the number. `std::from_chars` from `<charconv>` throws nothing and tells you where it stopped, so it is better for checking input.

`std::format` from `<format>`, new in C++20, builds text from a pattern: `std::format("{:>6.2f} {}", 3.14159, "pi")` gives `  3.14 pi`. The pattern is checked while compiling, so a wrong one is an error there and not at run time. Older compilers may not have it yet.

### Literals and old style strings

A literal such as `"hello"` is not a `std::string`. It is a constant array of characters with a zero character at the end, as in C. That is why `"a" + "b"` does not compile: it would add two pointers. Make one side a string: `std::string("a") + "b"`. To hand a string to an old function that wants a `const char*`, use `s.c_str()`. The pointer is valid only until the string is changed or destroyed.

A `std::string` counts bytes, not letters. In UTF-8, the usual encoding, a letter like the German u with two dots takes two bytes and many symbols take three or four. `size()` gives bytes, and `s[i]` may be the middle of a letter. Changing case or counting letters in such text needs a library.

### std::string_view

A `const std::string&` parameter has one weakness. When you pass a literal, a temporary string must be built. `std::string_view` avoids this. It is a small object with a pointer and a length that looks at characters owned by somebody else. It is cheap to copy, so pass it by value.

```cpp
#include <iostream>
#include <string>
#include <string_view>

std::string_view trim(std::string_view text) {
    const auto first = text.find_first_not_of(" \t");
    if (first == std::string_view::npos) return {};
    const auto last = text.find_last_not_of(" \t");
    return text.substr(first, last - first + 1);
}

int main() {
    const std::string line = "  max size = 10  ";
    const auto equals = line.find('=');
    const std::string_view all = line;
    std::cout << "[" << trim(all.substr(0, equals)) << "]"
              << "[" << trim(all.substr(equals + 1)) << "]\n";
    std::cout << "[" << trim("   ") << "]\n";
}
```

Output:
```text
[max size][10]
[]
```

`substr` on a view makes no copy. It only moves the pointer and the length. That makes views very good for parsing.

> A view owns nothing. `std::string_view v = make_name();` dangles at once if `make_name` returns a `std::string`, because that temporary string is destroyed at the end of the line. Use views for parameters. Be careful with views as class members or return values.

A view need not end with a zero character, so do not pass `v.data()` to a function that expects a C string.

### Exercise

Write `int count_word(std::string_view text, std::string_view word)` that counts how often `word` occurs in `text`, without overlaps. `count_word("to be or not to be", "to")` is 2. An empty word gives 0.

### Solution

```cpp
#include <iostream>
#include <string_view>

int count_word(std::string_view text, std::string_view word) {
    if (word.empty()) return 0;
    int count = 0;
    auto pos = text.find(word);
    while (pos != std::string_view::npos) {
        ++count;
        pos = text.find(word, pos + word.size());
    }
    return count;
}

int main() {
    std::cout << count_word("to be or not to be", "to") << "\n";
    std::cout << count_word("aaaa", "aa") << "\n";
}
```

Output:
```text
2
2
```

The second argument of `find` is where the search begins. Moving on by the length of the word avoids overlaps. Without the check for an empty word the loop would never end.

### Key points

- `std::string` owns its text and works like a value.
- `find` returns `npos` when nothing is found, so compare with it and never use the result as a bool.
- `std::string_view` looks at text without copying, and must not outlive the text.
- `size()` counts bytes, not letters.

### Questions

Question: What is std::string_view, and when would you use it?
Answer: It is a pointer and a length that refer to characters owned by something else. It is ideal for function parameters that only read text, since it accepts strings and literals without a copy. It must not be used after the original text is changed or destroyed.

Question: Why does `if (s.find("x"))` not do what it seems to do?
Answer: find returns a position. If the text is found at position 0, the condition is false, and if it is not found, npos is a large number, so the condition is true. Compare with std::string::npos, or use contains in C++23.

Question: Why does `std::string s = "a" + "b";` fail to compile?
Answer: Both operands are character arrays that turn into pointers, and pointers cannot be added. At least one side must be a std::string, for example `std::string("a") + "b"` or the literal `"a"s`.

## Arrays, vectors and spans
A program soon needs many values of one type. C++ has three main ways to store them in a row, and a fourth way to look at such a row.

- `int a[5]` is the built-in array. Its size is fixed when you compile. It loses its length when passed to a function.
- `std::array<int, 5>` is the same thing in a class. It knows its size, can be copied and compared, and costs nothing extra.
- `std::vector<int>` can grow and shrink while the program runs. This is the one you use by default.
- `std::span<int>` owns nothing. It is a pointer and a length, for parameters that accept any of the three above.

### Working with a vector

```cpp
#include <iostream>
#include <stdexcept>
#include <vector>

int main() {
    std::vector<int> temps{21, 19, 24};
    temps.push_back(18);
    temps.push_back(30);
    temps[1] = 20;
    temps.pop_back();

    std::cout << temps.size() << " " << temps.front() << " "
              << temps.back() << "\n";
    temps.erase(temps.begin());
    temps.insert(temps.begin() + 1, 99);
    for (int t : temps) std::cout << t << " ";
    std::cout << "\n";

    try {
        std::cout << temps.at(10) << "\n";
    } catch (const std::out_of_range&) {
        std::cout << "index 10 does not exist\n";
    }
}
```

Output:
```text
4 21 18
20 99 24 18
index 10 does not exist
```

`push_back` adds at the end and `pop_back` removes there. Both are fast. `insert` and `erase` in the middle must shift all later items, which takes longer the more there are. They take an **iterator**, a kind of position. `temps.begin()` is the first position and `temps.begin() + 1` the second.

`temps[10]` does not check the index. Reading outside the vector is undefined behavior. `temps.at(10)` checks and throws an exception. Use `[]` where a loop already guarantees the index, and `at` where the index comes from outside.

### Creating vectors

Brackets and braces mean different things here, which is a well-known trap.

| Code | Result |
|---|---|
| `std::vector<int> v;` | empty |
| `std::vector<int> v(5);` | five zeros |
| `std::vector<int> v(5, 1);` | five ones |
| `std::vector<int> v{5, 1};` | two items: 5 and 1 |
| `std::vector<int> v(w.begin(), w.end());` | the items of w |

Braces prefer a list of items when that is possible.

Vectors behave like values. `b = a` copies all items, so a later change to `b` does not touch `a`. `a == b` compares the sizes and then item by item. `v.resize(10)` changes the number of items and fills new places with zero or an empty object. `v.clear()` removes all items but keeps the memory for later use. Do not confuse `resize` with `reserve`: `v.reserve(10)` only prepares memory, the size stays the same, and `v[0]` is still not allowed on an empty vector.

### Two dimensions

A `std::vector<std::vector<int>>` is a vector of rows. It is easy to write, but each row is a separate block of memory. For a fixed rectangle it is often faster to use one vector of `rows * columns` items and compute the position as `row * columns + column`.

```cpp
#include <array>
#include <iostream>
#include <span>
#include <vector>

double average(std::span<const double> values) {
    if (values.empty()) return 0.0;
    double sum = 0;
    for (double v : values) sum += v;
    return sum / static_cast<double>(values.size());
}

int main() {
    const std::vector<double> week{4, 8, 6};
    const std::array<double, 2> pair{1, 2};
    const double old_style[] = {10, 20, 30, 40};
    std::cout << average(week) << " " << average(pair) << " "
              << average(old_style) << "\n";
    std::cout << average(std::span(old_style).first(2)) << "\n";

    const int columns = 3;
    std::vector<int> grid(2 * columns, 0);
    grid[1 * columns + 2] = 7;
    std::cout << grid.size() << " " << grid[5] << "\n";
}
```

Output:
```text
6 1.5 25
15
6 7
```

`std::span<const double>` came with C++20. It lets one function accept every container that stores its items in a row. `first(2)`, `last(2)` and `subspan(1, 2)` give smaller spans without copying. The `const` inside means that the function cannot change the items. Like a string view, a span must not outlive the data it looks at.

`static_cast<double>(...)` converts a value to another type and says so openly. The lesson on conversions covers it.

### What to choose

Take `std::vector` when the number of items is not known while compiling. Take `std::array` for a small fixed number, such as three coordinates or twelve months. Use built-in arrays only when you must match an interface from C. For parameters, take `std::span` if you only visit the items, and `std::vector<T>&` if the function adds or removes some.

### Exercise

Write `void remove_zeros(std::vector<int>& v)` that removes every zero and keeps the order of the others. Do it with one read position and one write position, so that each item moves at most once. `{0, 3, 0, 5}` becomes `{3, 5}`.

### Solution

```cpp
#include <iostream>
#include <vector>

void remove_zeros(std::vector<int>& v) {
    std::size_t write = 0;
    for (std::size_t read = 0; read < v.size(); ++read) {
        if (v[read] != 0) {
            v[write] = v[read];
            ++write;
        }
    }
    v.resize(write);
}

int main() {
    std::vector<int> v{0, 3, 0, 5};
    remove_zeros(v);
    for (int n : v) std::cout << n << " ";
    std::cout << v.size() << "\n";
}
```

Output:
```text
3 5 2
```

Calling `erase` for each zero would shift the rest every time and take quadratic time. The library function `std::erase(v, 0)` does this same job in one line since C++20.

### Key points

- `std::vector` is the default container, and `std::array` is for a small fixed size.
- `v[i]` does not check, and `v.at(i)` throws `std::out_of_range`.
- `v(5, 1)` makes five items, and `v{5, 1}` makes two.
- A `std::span` parameter accepts any items stored in a row, without copying.

### Questions

Question: What is the difference between v[i] and v.at(i)?
Answer: at checks the index and throws std::out_of_range when it is too large. The brackets do not check, so a bad index is undefined behavior. Use at for indexes from outside, and brackets where the loop already guarantees them.

Question: How does std::array differ from a built-in array?
Answer: It has the same memory layout and speed, but it is a class. It knows its size, can be copied, assigned, compared and returned from functions, and does not turn into a pointer by itself.

Question: What do `std::vector<int> a(3, 7)` and `std::vector<int> b{3, 7}` contain?
Answer: a contains three items, each 7. b contains two items, 3 and 7, because braces prefer the constructor that takes a list of items.

Question: Why might a function take std::span<const int> and not const std::vector<int>&?
Answer: The span accepts vectors, std::array, built-in arrays and parts of them without a copy. The vector reference forces every caller to have or build a vector. A span is a good fit when the function only visits the items.
