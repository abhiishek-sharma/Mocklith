---
title: First steps in C++
level: basic
---

## From source code to a running program
You write C++ as text in files that usually end in `.cpp`. A processor cannot run that text. A program called a **compiler** translates it to machine code, and the result is an **executable**, a file that the operating system can start. This happens before the program runs. That is why C++ is called a compiled language, and it is one reason why it is fast: at run time there is no translator between your code and the processor.

C++ gives you control over memory and speed, together with tools for building large programs. It is used for browsers, databases, game engines, trading systems, compilers and devices. The price is that the language checks less for you while the program runs. Many mistakes that stop a Python or Java program with a clear message can pass silently in C++. This course teaches the habits and the tools that keep you safe.

### The smallest useful program

```cpp
#include <iostream>

int main() {
    std::cout << "Hello from C++\n";
    return 0;
}
```

Output:
```text
Hello from C++
```

Read it line by line.

- `#include <iostream>` copies the declarations for input and output into your file. Such a file of declarations is called a **header**.
- `int main()` is the function where every program starts. `int` says that it gives a whole number back to the operating system.
- `std::cout` is the output stream that goes to the terminal. `std` is the **namespace** of the standard library, a named area that keeps its names apart from yours.
- `<<` sends the value on its right to the stream on its left. `\n` is one character that starts a new line.
- `return 0;` reports success. Any other number means failure. In `main` only, you may leave this line out, and 0 is returned.

Every statement ends with a semicolon. Braces group statements into a block. Text after `//` is a comment, and so is everything between `/*` and `*/`.

### Compile and run it

Save the program as `hello.cpp`. The two common compilers on Linux and macOS are GCC (`g++`) and Clang (`clang++`). They take almost the same options. On Windows, the Visual Studio compiler is called `cl`.

```bash
g++ -std=c++20 -Wall -Wextra -g hello.cpp -o hello
./hello
echo $?
```

The last line prints the number that `main` returned. These options are worth learning on the first day.

| Option | Meaning |
|---|---|
| `-std=c++20` | use the 2020 version of the language |
| `-Wall -Wextra` | turn on most useful warnings |
| `-g` | keep names and line numbers for a debugger |
| `-O2` | optimize for speed |
| `-o hello` | name of the result |
| `-c` | compile only, do not make an executable |
| `-fsanitize=address,undefined` | stop with a report on many memory errors |

> A warning in C++ is often a real bug. Fix every one. Teams usually add `-Werror`, which turns warnings into errors.

### The three stages

What looks like one step is three. First the **preprocessor** handles the lines that start with `#`, for example by copying in headers. Then the compiler proper turns each `.cpp` file into an **object file** with machine code. Last, the **linker** joins the object files and the libraries into one executable. The stages explain the errors you will meet.

- `error: expected ';'` comes from the compiler. The text breaks a rule of the language.
- `error: 'cout' was not declared` also comes from the compiler. A header or the `std::` is missing.
- `undefined reference to 'area(int)'` comes from the linker. The function was announced, but no object file contains its body.
- A crash while the program runs is a **run-time error**. The compiler accepted the text, but the program did something impossible.

When you get a long list of errors, fix the first one and compile again. The later ones are often only a result of it.

### Do not import the whole namespace

Many examples start with `using namespace std;`, so that they can write `cout` in place of `std::cout`. It makes every standard name visible, and one of them can clash with yours, for example `count` or `max`. In a header it does this to every file that includes the header. Write `std::` in full. It is also a small thing that interviewers notice.

### Exercise

Write a program that prints two lines, `Orders: 3` and `Total: 45`, where 45 is not typed but computed by the program as 3 times 15.

### Solution

```cpp
#include <iostream>

int main() {
    std::cout << "Orders: " << 3 << "\n";
    std::cout << "Total: " << 3 * 15 << "\n";
}
```

Output:
```text
Orders: 3
Total: 45
```

`<<` can be repeated, because each use gives the stream back. The product is computed before it is sent, since `*` binds more tightly than `<<`.

### Key points

- C++ is compiled to machine code before it runs, and the steps are preprocess, compile, link.
- An undefined reference comes from the linker: a function was declared but its body was not found.
- Always compile with `-Wall -Wextra`, and treat warnings as bugs.
- Do not write `using namespace std;` in a header, and avoid it elsewhere.

### Questions

Question: What are the main stages between a .cpp file and an executable?
Answer: The preprocessor handles includes and macros, the compiler turns each source file into an object file with machine code, and the linker joins the object files and libraries into one executable. Knowing the stage tells you what kind of error you have.

Question: You get "undefined reference to area(int)", although the file that calls area compiles. What is wrong?
Answer: The compiler saw a declaration of the function, so the call was accepted. The linker then found no body for it. Usually the source file with the body is not part of the build, a library is missing, or the declared and defined parameter types differ.

Question: Why is `using namespace std;` in a header considered bad?
Answer: It makes all standard library names visible in every file that includes the header. Those names can clash with the file's own names or change which function is called, and the author of that file did not ask for it.

## Variables, types and numbers
A **variable** is a named piece of memory that holds a value of one fixed type. The type decides how many bytes it takes, which values fit and which operations are allowed. The compiler knows every type before the program runs, so it can reject `"text" * 2` at once. This is called **static typing**.

### Declaring and initializing

```cpp
#include <iostream>
#include <string>

int main() {
    int items = 3;
    double price{2.5};
    bool paid{false};
    char grade = 'B';
    std::string name{"notebook"};
    auto total = items * price;
    const int limit = 100;

    std::cout << name << " " << total << " " << paid << " "
              << grade << " " << limit << "\n";
}
```

Output:
```text
notebook 7.5 0 B 100
```

There are two styles of giving a first value: with `=` and with braces. Braces have an advantage. They refuse a conversion that could lose information, called a **narrowing conversion**. `int n = 2.9;` compiles and silently stores 2, while `int n{2.9};` is an error.

`auto` lets the compiler take the type from the value on the right. The type is still fixed. Here `total` is a `double`. Use `auto` when the type is clear from the line or very long to write. `const` says that the variable never changes after its first value. Make it a habit: it stops mistakes, and it tells the reader what to expect.

> A local variable of a basic type that you do not initialize, as in `int n;`, holds an unknown value. Reading it is an error that the compiler may not report. Always give a first value. `int n{};` gives 0.

### The basic types

The standard fixes the minimum size of each type and leaves the exact size to the platform. These are the usual sizes on 64-bit desktop and server systems.

| Type | Usual size | Holds |
|---|---|---|
| `bool` | 1 byte | true or false |
| `char` | 1 byte | one byte of text |
| `int` | 4 bytes | about -2.1 to 2.1 billion |
| `long` | 8 bytes on Linux and macOS, 4 on Windows | whole numbers |
| `long long` | 8 bytes | whole numbers to about 9 * 10^18 |
| `float` | 4 bytes | about 7 decimal digits |
| `double` | 8 bytes | about 15 decimal digits |
| `std::size_t` | 8 bytes | sizes and indexes, never negative |

When the exact size matters, for a file format or a network message, use the names from `<cstdint>`: `std::int32_t`, `std::uint8_t`, `std::int64_t` and so on. `sizeof(int)` gives the size in bytes. `std::numeric_limits<int>::max()` from `<limits>` gives the largest value.

### Arithmetic that surprises beginners

```cpp
#include <iostream>
#include <vector>

int main() {
    std::cout << 7 / 2 << " " << 7 % 2 << " " << 7 / 2.0 << "\n";
    std::cout << -7 / 2 << " " << -7 % 2 << "\n";

    std::vector<int> empty;
    std::cout << (empty.size() - 1 > 1000) << "\n";
    std::cout << (0.1 + 0.2 == 0.3) << "\n";
}
```

Output:
```text
3 1 3.5
-3 -1
1
0
```

- Dividing two whole numbers gives a whole number, cut toward zero. One operand must be a `double` to get a fraction. `%` gives the rest, and it has the sign of the left side.
- `empty.size()` is unsigned, which means it cannot be negative. `0 - 1` wraps around to the largest value of that type. That is why a loop written as `i < v.size() - 1` runs far too long on an empty vector.
- A `double` stores binary fractions, and 0.1 has no exact binary form. Compare with a small tolerance, and store money as whole cents.

When you mix `int` and `unsigned int` in one expression, the `int` is converted to unsigned first. So `-1 < 1u` is false. With `-Wall`, compilers such as GCC warn about such comparisons. Prefer signed types for arithmetic, and keep unsigned types for bits and for sizes that the library gives you. `std::ssize(v)` gives a signed size since C++20.

Going past the largest value is different for the two kinds. Unsigned arithmetic wraps around by definition. Signed overflow is **undefined behavior**: the language makes no promise at all about the program. A later lesson explains why that is worse than a wrong number.

### Exercise

You have `int seconds = 7384;`. Print it as hours, minutes and seconds in the form `2h 3m 4s`, using only `/` and `%`.

### Solution

```cpp
#include <iostream>

int main() {
    const int seconds = 7384;
    const int hours = seconds / 3600;
    const int minutes = seconds % 3600 / 60;
    std::cout << hours << "h " << minutes << "m " << seconds % 60 << "s\n";
}
```

Output:
```text
2h 3m 4s
```

`seconds % 3600` is what is left after the full hours. `%` and `/` have the same precedence and are read from left to right.

### Key points

- Always initialize variables, because an uninitialized basic local variable holds an unknown value.
- Braces reject narrowing conversions that `=` accepts silently.
- Dividing two integers cuts the fraction off.
- Mixing signed and unsigned converts the signed value, so negative numbers become huge.
- Unsigned overflow wraps, and signed overflow is undefined behavior.

### Questions

Question: What is the difference between `int x = 3.9;` and `int x{3.9};`?
Answer: The first compiles and stores 3, losing the fraction without a word. The second does not compile, because brace initialization forbids narrowing conversions.

Question: Why can `for (int i = 0; i < v.size() - 1; ++i)` go wrong when v is empty?
Answer: size() returns an unsigned type, so 0 minus 1 wraps around to a huge number. The loop then runs and reads outside the vector. Write `i + 1 < v.size()` with an unsigned index, or use std::ssize.

Question: What value does an uninitialized local int have?
Answer: An indeterminate one. Reading it is undefined behavior, so you cannot even rely on getting some random number. Initialize it, for example with `int n{};`.

Question: Does auto make C++ dynamically typed?
Answer: No. The compiler works out one fixed type from the initializer at compile time. The variable has that type for its whole life.

## Decisions, loops and input
Most programs read something, decide what to do and repeat work. The statements for this look like those of other languages with braces, but a few details are special to C++.

### if, else and conditions

A condition is any expression that can become `bool`. Zero is false and any other number is true. A null pointer is false too. The operators are `==`, `!=`, `<`, `<=`, `>`, `>=`, and `&&` (and), `||` (or), `!` (not). `&&` and `||` stop as soon as the answer is known. This is called **short-circuit evaluation**. So `i < size && v[i] == 0` is safe: `v[i]` is not read when `i` is too large.

The classic mistake is `if (x = 5)`. It stores 5 in `x` and is always true. With `-Wall` the compiler warns about it.

You can create a variable inside the `if`, before a semicolon. It exists only in the `if` and its `else`.

```cpp
#include <iostream>
#include <string>

std::string label(int code) {
    switch (code) {
        case 200:
        case 201:
            return "success";
        case 404:
            return "not found";
        default:
            return "other";
    }
}

int main() {
    if (const std::string text = label(404); text != "success") {
        std::cout << "problem: " << text << "\n";
    } else {
        std::cout << "fine: " << text << "\n";
    }
    const int stock = 0;
    std::cout << (stock > 0 ? "in stock" : "sold out") << "\n";
}
```

Output:
```text
problem: not found
sold out
```

`switch` compares one whole number or enumeration value with fixed cases. It does not work with strings. A case runs on into the next one unless it ends with `break` or `return`. When you want that, write `[[fallthrough]];` so that readers and compilers know it is on purpose. The `? :` operator chooses between two values and is useful for short cases.

### Loops

There are four loops.

- `while (condition)` tests first, so the body may never run.
- `do { ... } while (condition);` runs the body at least once.
- `for (start; condition; step)` is for counting.
- `for (type item : container)` visits every item. This is the **range-based for**, and you should prefer it when you do not need the index.

`break` leaves the nearest loop or `switch`. `continue` jumps to the next round. There is no built-in way to leave two loops at once. Move the inner work to a function and `return` from it.

`++i` adds one and gives the new value. `i++` adds one and gives the old value. For numbers alone on a line there is no difference. For iterators, which you will meet later, `++i` can be cheaper, so most people always write `++i`.

### Reading input

`std::cin >> x` skips spaces and reads one value. When the text does not fit the type, or the input ends, the stream goes into a failed state and turns into false in a condition. That gives a short loop for "read until the end".

```cpp
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::istringstream input("12 30 oops 5\nMina Rao\n");
    int value = 0;
    int sum = 0;
    while (input >> value) {
        sum += value;
    }
    std::cout << "sum " << sum << "\n";

    input.clear();
    std::string line;
    std::getline(input, line);
    std::cout << "rest: " << line << "\n";
    std::getline(input, line);
    std::cout << "name: " << line << "\n";
}
```

Output:
```text
sum 42
rest: oops 5
name: Mina Rao
```

`std::istringstream` is a stream that reads from a string. It behaves like `std::cin`, so the example can run without a keyboard. Three facts matter.

- After a failed read, nothing more can be read until you call `clear()`. The bad text is still there. You must skip it yourself, for example with `ignore` or `getline`.
- `>>` leaves the line break in the stream. A `std::getline` right after it reads only the rest of that line, which is often empty. Use `std::getline(input >> std::ws, line)` to skip spaces and line breaks first.
- `while (!input.eof())` is wrong. The end is noticed only when a read fails, so the last round works with old data. Put the read itself in the condition.

### Exercise

Read whole numbers from a stream until it ends and print the largest one, or `no numbers` when there are none. Test it with the texts `"4 17 9"` and `""`.

### Solution

```cpp
#include <iostream>
#include <sstream>

void print_largest(std::istream& input) {
    int value = 0;
    if (!(input >> value)) {
        std::cout << "no numbers\n";
        return;
    }
    int largest = value;
    while (input >> value) {
        if (value > largest) largest = value;
    }
    std::cout << largest << "\n";
}

int main() {
    std::istringstream first("4 17 9");
    std::istringstream second("");
    print_largest(first);
    print_largest(second);
}
```

Output:
```text
17
no numbers
```

Starting with the first value, not with 0, keeps the program right when all numbers are negative. The function takes any input stream, so it also works with `std::cin`.

### Key points

- `&&` and `||` stop early, so put the safety check on the left.
- A case in a switch falls through to the next one unless you end it.
- Put the read in the loop condition, never `eof()`.
- After a failed read, call `clear()` and skip the bad text.
- A `getline` right after `>>` first gets the rest of the old line.

### Questions

Question: Why is `while (!file.eof())` a wrong way to read a file?
Answer: The end-of-file flag is set only after a read has tried to go past the end. So the loop body runs once more after the last good value, and that read fails. Use the read as the condition, as in `while (file >> value)`.

Question: What does short-circuit evaluation mean, and why is it useful?
Answer: The right side of `&&` is evaluated only when the left side is true, and the right side of `||` only when the left side is false. So you can test that a pointer is not null or an index is valid on the left, and use it safely on the right.

Question: A program reads a number with cin and then a full name with getline, but the name is empty. Why?
Answer: `>>` stops before the line break and leaves it in the stream. getline then reads up to that line break and returns an empty line. Skip whitespace first with `std::getline(std::cin >> std::ws, name)`.
