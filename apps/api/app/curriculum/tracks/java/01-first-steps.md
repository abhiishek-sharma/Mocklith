---
title: First steps with the language
level: basic
---

## How a Java program is built and run
A processor understands only its own machine code, and a Windows laptop and a Linux server do not agree on what a program looks like. Java solves this with one extra layer. You write **source code** in `.java` files. The compiler, `javac`, turns it into **bytecode** in `.class` files. Bytecode is a compact set of instructions for a machine that does not exist in hardware: the **Java Virtual Machine**, or JVM. A JVM exists for every common system, and it runs the same bytecode on all of them.

So the same compiled program runs on every system that has a JVM. While it runs, the JVM also translates the parts that run often into real machine code. That is why Java is fast, although it does not compile to machine code in advance.

### The names you will meet

- **JVM**: the program that loads and runs bytecode.
- **JRE**: the JVM plus the standard library. It is enough to run programs.
- **JDK**: the JRE plus the tools to build programs, such as `javac`, `jar`, `jshell` and `jcmd`. This is what a developer installs.
- **LTS**: a long term support release. A new Java version comes out every six months, but most companies stay on the LTS versions, which get fixes for years. Java 17, 21 and 25 are LTS versions.

This course uses Java 21 and says so when something needs a newer version. Several vendors build the JDK from the same open source code, called OpenJDK, so a program behaves the same on all of them.

### Your first program

Install a JDK from your system's package manager or a vendor's page, then check it in a terminal with `java -version` and `javac -version`. Save this as `Main.java`:

```java
public class Main {
    public static void main(String[] args) {
        String course = "Java";
        System.out.println("Hello, " + course);
    }
}
```

Output:
```text
Hello, Java
```

Read it from the outside in.

- `public class Main` declares a **class**, the unit that holds all code in Java. A public class must be in a file with the same name, so this file must be called `Main.java`.
- `public static void main(String[] args)` is the **main method**, where the JVM starts. `public` lets the JVM call it, `static` means that no object is needed first, `void` means that it returns nothing, and `args` holds the words typed after the program name.
- `String course = "Java";` makes a variable. Each statement ends with a semicolon, and braces group statements.
- `System.out.println` prints one line of text.

### Compile, run and explore

```bash
javac Main.java        # writes Main.class
java Main              # runs the class, with no .class at the end
java Main.java         # compiles in memory and runs, good for small files
jshell                 # an interactive prompt to try single lines
```

`java Main` takes a class name, not a file name. The JVM searches for the class on the **classpath**, a list of folders and jar files that is the current folder by default. With `java -cp out Main` you point it to a folder named `out`.

In real projects a build tool runs these commands for you. Know them anyway, because the errors you see come from them.

### Reading the usual errors

| Message | What it means |
|---|---|
| `error: ';' expected` | A semicolon is missing on this line or the one before |
| `error: cannot find symbol` | A name is misspelled, not declared, or not imported |
| `error: incompatible types` | The value does not fit the type of the variable |
| `class X is public, should be declared in a file named X.java` | The file name and class name differ |
| `Could not find or load main class` | Wrong class name or wrong classpath |

The first four come from `javac`, before anything runs. This is an important idea: Java is **statically typed**, so each variable has a type that is known when you compile, and a whole group of mistakes never reaches your users. An error that happens while the program runs is called an exception, and it prints a stack trace with file names and line numbers.

> Always fix the first compiler error first. One missing brace can cause twenty messages below it.

Since Java 25 a small program may leave out the class and write only `void main() { IO.println("Hello"); }`. Company code and interviews still use the full form.

### Exercise

Write a program that prints your city and the current year on two separate lines, with a variable for each. The year is a whole number, so its type is `int`. For example, it prints `City: Pune` and then `Year: 2026`.

### Solution

```java
public class Main {
    public static void main(String[] args) {
        String city = "Pune";
        int year = 2026;
        System.out.println("City: " + city);
        System.out.println("Year: " + year);
    }
}
```

Output:
```text
City: Pune
Year: 2026
```

When one side of `+` is text, Java turns the other side into text and joins them.

### Key points

- `javac` turns source into bytecode, and the JVM runs that bytecode on any system.
- The JDK contains the tools to build, and the JVM is the part that runs programs.
- The program starts in `public static void main(String[] args)`.
- `java Main` takes a class name and searches the classpath.
- The compiler finds type errors before the program runs.

### Questions

Question: What is the difference between the JDK, the JRE and the JVM?
Answer: The JVM runs bytecode. The JRE is the JVM plus the standard library, which is enough to run a program. The JDK adds development tools such as the compiler, so it is what you install to build Java programs.

Question: Java is called platform independent. Is the JVM platform independent too?
Answer: No. The bytecode is the same everywhere, but each operating system and processor needs its own JVM build. The JVM hides the differences, and that is why the bytecode does not have to change.

Question: Is Java compiled or interpreted?
Answer: Both. The compiler turns source into bytecode ahead of time. The JVM starts by interpreting the bytecode, and then its just in time compiler turns the parts that run often into machine code.

Question: Why must the main method be static?
Answer: The JVM calls it before any object of the class exists. A static method belongs to the class itself, so it can be called without creating an object. Java 25 also allows an instance main method in small programs, but the static form is still the common one.

## Variables and primitive types
A program works with values, and each value needs a place with a name. In Java you also give the **type**, which says what kind of value fits in that place. The compiler then stops you from putting text where a number belongs.

```java
public class Main {
    public static void main(String[] args) {
        int seats = 40;
        double price = 12.5;
        boolean open = true;
        char row = 'C';
        seats = seats - 1;
        System.out.println(seats + " " + price + " " + open + " " + row);
    }
}
```

Output:
```text
39 12.5 true C
```

`int seats = 40;` declares a variable and gives it a first value. `seats = seats - 1;` has no type in front, so it changes a variable that exists already.

### The eight primitive types

A **primitive** holds the value itself. There are exactly eight.

| Type | Size | Holds | Example |
|---|---|---|---|
| `byte` | 8 bits | -128 to 127 | `byte b = 10;` |
| `short` | 16 bits | -32,768 to 32,767 | `short s = 500;` |
| `int` | 32 bits | about -2.1 to 2.1 billion | `int n = 1_000;` |
| `long` | 64 bits | about 9.2 quintillion either way | `long big = 5L;` |
| `float` | 32 bits | about 7 decimal digits | `float f = 1.5f;` |
| `double` | 64 bits | about 15 decimal digits | `double d = 1.5;` |
| `char` | 16 bits | one UTF-16 unit | `char c = 'x';` |
| `boolean` | not fixed | `true` or `false` | `boolean ok = true;` |

In daily work you use `int` for whole numbers, `long` for ids, times and large counts, `double` for measurements, and `boolean` for yes or no. The sizes are the same on every computer, which is not true in some older languages.

A whole number in the code is an `int`, so a value above 2.1 billion needs an `L` at the end. A number with a point is a `double`, so a `float` needs an `f`. You may put `_` between digits to make them easier to read.

### Reference types

Everything that is not a primitive is a **reference type**: `String`, arrays, and every class. The variable holds a reference, which leads to an object somewhere else in memory. A reference can also be `null`, which means that it leads to no object. A primitive can never be `null`.

```java
import java.util.ArrayList;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        int first = 5;
        int second = first;
        second = 9;
        System.out.println(first + " " + second);

        List<String> cart = new ArrayList<>();
        List<String> sameCart = cart;
        sameCart.add("lamp");
        System.out.println(cart);
    }
}
```

Output:
```text
5 9
[lamp]
```

Copying a primitive copies the number, so the two variables are separate. Copying a reference copies only the way to the object, so both variables lead to one list. (A `List` is a row of items that can grow. A later chapter covers it, and here it only shows the sharing.)

### Rules for variables

- A variable inside a method, a **local variable**, has no first value. You must assign it before you read it, or the program does not compile.
- A variable lives from its declaration to the closing brace of its block. This area is its **scope**.
- `final` means that the variable can be assigned once. `final int LIMIT = 10;` cannot change later. With a reference, `final` fixes which object it leads to, but the object itself may still change.
- Names of variables and methods use `camelCase`, classes use `PascalCase`, and constants use `UPPER_CASE`.

### Letting the compiler write the type

With `var` the compiler takes the type from the value on the right.

```java
var total = 0L;                      // long
var names = new ArrayList<String>(); // ArrayList<String>
```

This is not dynamic typing. `total` is a `long` forever, and `total = "ten"` does not compile. `var` works only for local variables with a first value. It does not work for fields, for parameters of normal methods, or with `null` alone. Use it when the right side makes the type clear, and write the type when it does not.

### A char is a small number

A `char` stores a number that stands for a character, so `'A' + 1` is the `int` 66, and `(char) ('A' + 1)` is `'B'`. Because one `char` has only 16 bits, some characters, such as most emoji, need two of them. That is why `length()` of a text can be larger than the number of characters you see.

### Exercise

A file has 3 billion bytes. Store the size in a variable, compute how many whole megabytes that is (1 megabyte is 1,000,000 bytes here), and print it. Use the smallest whole number type that is right.

### Solution

```java
public class Main {
    public static void main(String[] args) {
        long bytes = 3_000_000_000L;
        long megabytes = bytes / 1_000_000;
        System.out.println(megabytes + " MB");
    }
}
```

Output:
```text
3000 MB
```

An `int` ends at about 2.1 billion, so the size needs a `long`. Without the `L`, the number itself is a compile error, because Java reads it as an `int`.

### Key points

- There are eight primitive types, and everything else is a reference type.
- Copying a primitive copies the value, and copying a reference shares the object.
- Local variables must be assigned before use.
- `final` stops the variable from changing, not the object it leads to.
- `var` is static typing with the type written by the compiler.

### Questions

Question: What is the difference between a primitive and a reference type?
Answer: A primitive variable holds the value itself, and there are eight such types. A reference variable holds a way to an object, can be null, and several variables can lead to the same object.

Question: Does `final List<String> names` give you a list that cannot change?
Answer: No. It only stops you from assigning another list to the variable. You can still add and remove items. For a list that rejects changes, use something like `List.of` or `List.copyOf`.

Question: Does var make Java dynamically typed?
Answer: No. The compiler works out one fixed type from the first value and checks every later use against it. Only the writing is shorter.

Question: Why does `long big = 3000000000;` not compile when a long can hold that value?
Answer: A whole number in source code is an int unless it ends with L. The literal does not fit in an int, so it is rejected before the assignment is even looked at. Write 3000000000L.

## Operators, casts and exact numbers
Arithmetic in Java looks like school arithmetic, but it follows the rules of fixed size numbers. Three results surprise almost everyone: division of whole numbers cuts off the rest, large numbers wrap around, and decimal fractions are not exact. Learn them now, because they cause real bugs with money and counters.

```java
public class Main {
    public static void main(String[] args) {
        System.out.println(7 / 2);
        System.out.println(7 / 2.0);
        System.out.println(7 % 3 + " " + -7 % 3);
        System.out.println(Integer.MAX_VALUE + 1);
        System.out.println(0.1 + 0.2);
    }
}
```

Output:
```text
3
3.5
1 -1
-2147483648
0.30000000000000004
```

- `7 / 2` has two `int` values, so the result is an `int`, cut toward zero. If one side is a `double`, the whole calculation is done in `double`.
- `%` gives the remainder, with the sign of the left side. To test for an odd number write `n % 2 != 0`, because `n % 2 == 1` is false for negative odd numbers.
- The largest `int` plus one becomes the smallest `int`. This is **overflow**, and Java does not report it.

### Protecting yourself from overflow

`Math.addExact`, `Math.multiplyExact` and `Math.toIntExact` throw an exception instead of returning a wrong number. For large results, make sure that the calculation itself is done in `long`. In `long ms = days * 86_400_000`, with `days` an `int`, the multiplication happens in `int` first and may overflow before the result reaches the `long`. Write `days * 86_400_000L`.

### Operators at a glance

| Operators | Meaning |
|---|---|
| `+ - * / %` | arithmetic, and `+` also joins text |
| `== != < > <= >=` | comparison, the result is a boolean |
| `&& \|\| !` | and, or, not |
| `= += -= *= /=` | assignment, or change and assign |
| `++ --` | add or subtract one |
| `& \| ^ ~` | bit by bit and, or, exclusive or, invert |
| `<< >> >>>` | shift bits left, right, right with zeros |
| `a ? b : c` | b if a is true, otherwise c |

`&&` and `||` are **short circuit** operators. If the left side decides the result, the right side does not run. So `text != null && text.length() > 3` is safe when `text` is `null`.

`i++` gives the old value and then adds one. `++i` adds one first and gives the new value. On a line of its own there is no difference. Avoid either form inside a bigger expression.

### Casts

Java converts to a wider type by itself, such as `int` to `long` or `double`. The other way can lose data, so you must ask for it with a **cast**.

```java
public class Main {
    public static void main(String[] args) {
        double average = 9.99;
        System.out.println((int) average);
        System.out.println(Math.round(average));
        System.out.println((byte) 200);

        byte level = 10;
        level += 5;
        System.out.println(level);
    }
}
```

Output:
```text
9
10
-56
15
```

A cast to `int` cuts, and `Math.round` rounds. A `byte` ends at 127, so 200 wraps around to -56. The last case is a classic question. `level = level + 5` does not compile, because arithmetic on small types gives an `int`. `level += 5` compiles, because the short form contains a hidden cast.

### Exact decimal numbers

A `double` stores fractions in base two, and 0.1 has no exact form there. That is fine for distances and averages, but not for money. For money, store whole cents in a `long`, or use `BigDecimal`.

```java
import java.math.BigDecimal;
import java.math.RoundingMode;

public class Main {
    public static void main(String[] args) {
        BigDecimal price = new BigDecimal("19.99");
        BigDecimal total = price.multiply(BigDecimal.valueOf(3));
        BigDecimal days = new BigDecimal("7");
        BigDecimal share = total.divide(days, 2, RoundingMode.HALF_UP);
        System.out.println(total + " " + share);
        System.out.println(new BigDecimal("2.0").equals(new BigDecimal("2.00")));
        System.out.println(new BigDecimal("2.0").compareTo(new BigDecimal("2.00")));
    }
}
```

Output:
```text
59.97 8.57
false
0
```

Make a `BigDecimal` from text, because `new BigDecimal(0.1)` copies the error of the `double`. Its methods return new objects and never change the old one. Give `divide` a number of digits and a rounding mode, because a result without an end, such as 1 divided by 3, throws an exception otherwise. Compare with `compareTo`, since `equals` also compares the number of digits after the point. `BigInteger` does the same job for whole numbers of any size.

> Never compare two `double` results with `==`. Check that the difference is smaller than a limit you choose, such as `Math.abs(a - b) < 1e-9`.

### Exercise

A shop sells `items` at `cents` each, both of type `int`. Write a line that computes the total in cents without overflow, and print it as euros with two digits. For 90,000 items at 49,999 cents it prints `44999100.00`.

### Solution

```java
import java.math.BigDecimal;

public class Main {
    public static void main(String[] args) {
        int items = 90_000;
        int cents = 49_999;
        long total = (long) items * cents;
        System.out.println(BigDecimal.valueOf(total, 2));
    }
}
```

Output:
```text
44999100.00
```

The cast turns `items` into a `long` before the multiplication, so the calculation is done in `long`. `(long) (items * cents)` would be too late. `BigDecimal.valueOf(total, 2)` reads the number as having two digits after the point.

### Key points

- Division of two whole numbers cuts off the rest.
- `int` and `long` overflow silently, and `Math.addExact` reports it.
- `&&` and `||` stop as soon as the result is known.
- `x += y` contains a hidden cast, and `x = x + y` does not.
- Use whole cents or `BigDecimal` made from text for money.

### Questions

Question: Why does `byte b = 1; b = b + 1;` fail while `b += 1` compiles?
Answer: Arithmetic on byte, short and char is done in int, so `b + 1` is an int and needs a cast to fit in a byte. The compound operator `+=` includes that cast. It can also hide an overflow.

Question: You see 0.1 + 0.2 print 0.30000000000000004. Is this a Java bug?
Answer: No. A double stores binary fractions, and 0.1 and 0.2 have no exact binary form. Every language with this number format does the same. Use BigDecimal or whole cents when the decimal result must be exact.

Question: Why is `new BigDecimal(0.1)` a mistake?
Answer: The double 0.1 is already inexact, and the constructor copies its exact binary value with many digits. Use `new BigDecimal("0.1")` or `BigDecimal.valueOf(0.1)`, which go through the text form.

Question: What is the difference between `&` and `&&` with boolean values?
Answer: `&&` skips the right side when the left side is false. `&` always evaluates both sides. With `x != null & x.isReady()` you would get a NullPointerException for null, so `&&` is the normal choice.

## Conditions, switch and loops
A program that runs the same lines every time is rarely useful. It has to decide and to repeat. Java has `if` and `switch` for decisions, and four loops for repetition.

### if and the conditional operator

The condition of an `if` must be a `boolean`. A number or a text does not count as true, so the classic mistake `if (x = 5)` does not compile.

```java
if (score >= 90) {
    grade = "A";
} else if (score >= 75) {
    grade = "B";
} else {
    grade = "C";
}
String label = score >= 50 ? "pass" : "fail";
```

The checks run from top to bottom, and only the first match runs. So put the strictest condition first. The last line uses the conditional operator, which gives one of two values. Use it for short choices only. Always write the braces, even for one line, because a second line added later would otherwise be outside the `if`.

### switch

When you compare one value with several constants, `switch` is clearer.

```java
public class Main {
    static int days(String month, boolean leap) {
        return switch (month) {
            case "feb" -> leap ? 29 : 28;
            case "apr", "jun", "sep", "nov" -> 30;
            default -> {
                System.out.println("a long month: " + month);
                yield 31;
            }
        };
    }

    public static void main(String[] args) {
        System.out.println(days("feb", false));
        System.out.println(days("jun", false));
        System.out.println(days("may", false));
    }
}
```

Output:
```text
28
30
a long month: may
31
```

This is a **switch expression**: it produces a value. The arrow runs only its own case. `yield` gives the value from a block with several lines. The compiler insists that every possible value is covered, so here you need `default`.

Older code uses the form with a colon. There, execution continues into the next case until it meets `break`.

```java
public class Main {
    public static void main(String[] args) {
        int code = 1;
        switch (code) {
            case 1:
                System.out.println("one");
            case 2:
                System.out.println("two");
                break;
            default:
                System.out.println("other");
        }
    }
}
```

Output:
```text
one
two
```

The first case has no `break`, so the program **falls through** into the second. Forgetting `break` is a well known bug. Prefer the arrow form, which cannot fall through. A `switch` works with whole numbers up to `int`, `char`, `String`, enums and, since Java 21, with patterns, which come later. A `null` value throws a `NullPointerException` unless you write `case null`.

### The four loops

| Loop | Use it when |
|---|---|
| `for (int i = 0; i < n; i++)` | you need the index or a fixed count |
| `for (String name : names)` | you want every item and no index |
| `while (condition)` | you do not know the number of rounds |
| `do { } while (condition);` | the body must run at least once |

The first line of a `for` has three parts: the start, the condition checked before each round, and the step done after each round. `break` leaves the loop. `continue` goes to the next round.

```java
public class Main {
    public static void main(String[] args) {
        int[][] grid = {{4, 8, 5}, {6, 7, 2}, {9, 1, 3}};
        search:
        for (int row = 0; row < grid.length; row++) {
            for (int col = 0; col < grid[row].length; col++) {
                if (grid[row][col] == 7) {
                    System.out.println("found at " + row + "," + col);
                    break search;
                }
            }
        }

        int number = 90;
        int steps = 0;
        while (number > 1) {
            number /= 2;
            steps++;
        }
        System.out.println("halved " + steps + " times");
    }
}
```

Output:
```text
found at 1,1
halved 6 times
```

`int[][]` is a table of numbers, covered in the next chapter. A plain `break` leaves only the inner loop. The label `search:` names the outer loop, so `break search` leaves both. Labels are legal but rare. Moving the search into its own method and using `return` is usually easier to read.

### Mistakes to avoid

- **Off by one.** Indexes start at 0, so a list of 5 items ends at 4. Write `i < n`, not `i <= n`.
- **A semicolon after the loop line.** In `while (x > 0);` the body is empty, so the loop never ends if `x` does not change.
- **A `double` as a counter.** `for (double d = 0; d != 1; d += 0.1)` never stops, because the sum is never exactly 1.
- **Changing a collection inside a for each loop.** This throws an exception, which the chapter on collections explains.

### Exercise

Print the numbers from 1 to 15 on one line. Replace multiples of 3 with `Fizz`, multiples of 5 with `Buzz`, and multiples of both with `FizzBuzz`.

### Solution

```java
public class Main {
    public static void main(String[] args) {
        for (int i = 1; i <= 15; i++) {
            String word = "";
            if (i % 3 == 0) {
                word += "Fizz";
            }
            if (i % 5 == 0) {
                word += "Buzz";
            }
            System.out.print(word.isEmpty() ? i + " " : word + " ");
        }
        System.out.println();
    }
}
```

Output:
```text
1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz 
```

Two separate checks build the word, so the case for both numbers needs no test of its own. If you write a chain of `else if` instead, the check for 15 must come first.

### Key points

- A condition must be a boolean, so numbers and texts are never true or false.
- The arrow form of `switch` does not fall through and can return a value.
- The colon form falls through until `break`.
- `break` leaves the nearest loop, and `continue` starts its next round.
- Write `i < n` for indexes from 0 to n - 1.

### Questions

Question: What is fall through in a switch, and how do you avoid it?
Answer: In the colon form, execution continues into the next case until a break or the end. A missing break then runs code of another case. Use the arrow form, which runs only the matching case.

Question: What is the difference between while and do while?
Answer: A while loop checks its condition before the first round, so its body may never run. A do while loop checks after the body, so the body runs at least once. Asking a user for input until it is valid is a typical use.

Question: What happens when the value given to a switch is null?
Answer: It throws a NullPointerException, even if there is a default case. Since Java 21 you can add `case null` to handle it inside the switch.

Question: What does a switch expression guarantee that a switch statement with colons does not?
Answer: It must produce a value for every possible input, so the compiler reports a missing case. The older statement form simply does nothing when no case matches.

## Methods and how arguments are passed
A **method** is a named piece of code that you can call many times. It takes **parameters**, does its work, and may return a value. Good methods are short, do one thing and have a name that says what.

```java
public class Main {
    static double average(int... values) {
        if (values.length == 0) {
            return 0;
        }
        int sum = 0;
        for (int value : values) {
            sum += value;
        }
        return (double) sum / values.length;
    }

    public static void main(String[] args) {
        System.out.println(average(4, 5, 9));
        System.out.println(average());
    }
}
```

Output:
```text
6.0
0.0
```

`static double average(int... values)` is the **declaration**. `double` is the return type, and `void` in that place means that nothing comes back. `int...` is **varargs**: the caller passes any number of values, and the method sees them as an array. Only the last parameter can be varargs. `return` ends the method at once, so an early `return` for special cases keeps the rest simple. Every path through a method that is not `void` must return a value, or the code does not compile.

Until the chapter on classes, all methods here are `static`, so that `main` can call them without an object.

### Overloading

Two methods may share a name if their parameter lists differ. This is **overloading**. The compiler chooses one by looking at the types of the arguments.

```java
public class Main {
    static String show(int value) {
        return "int";
    }

    static String show(long value) {
        return "long";
    }

    static String show(Object value) {
        return "object";
    }

    public static void main(String[] args) {
        byte small = 1;
        Object text = "hello";
        System.out.println(show(small));
        System.out.println(show(5L));
        System.out.println(show(text));
        System.out.println(show(2.5));
    }
}
```

Output:
```text
int
long
object
object
```

`show(small)` has no version for `byte`, so the value is widened to `int`, the nearest fit. `2.5` fits neither `int` nor `long`, so it is wrapped in an object. The rule is: exact or wider primitive first, then wrapping in an object, then varargs. The return type is not part of the choice, so two methods that differ only there do not compile together. The choice is made at compile time, from the declared type of the variable, not from the object that it holds.

### Java passes everything by value

When you call a method, each parameter gets a copy of what the variable holds. For a primitive that is the number. For an object it is the reference. The method then has its own reference to the same object.

```java
import java.util.ArrayList;
import java.util.List;

public class Main {
    static void addOne(int count) {
        count++;
    }

    static void change(List<String> names) {
        names.add("Mina");
        names = new ArrayList<>();
        names.add("Omar");
    }

    public static void main(String[] args) {
        int count = 1;
        addOne(count);
        List<String> names = new ArrayList<>();
        change(names);
        System.out.println(count + " " + names);
    }
}
```

Output:
```text
1 [Mina]
```

`addOne` changed only its copy. In `change`, the first line follows the reference and edits the caller's list, so Mina is there. The second line moves the local variable to a new list, which the caller never sees. People often say that objects are passed by reference. If that were true, the caller's variable would now lead to the list with Omar.

As a result, a method cannot swap two variables of its caller. If a method has to give back something new, return it. If it changes an object that it was given, make that clear in its name.

### Recursion

A method can call itself. This is **recursion**. It needs a case that stops, and each call must come closer to it.

```java
static long factorial(int n) {
    return n <= 1 ? 1 : n * factorial(n - 1);
}
```

Every call takes some space on the **stack**, the memory where the JVM keeps the local variables of running methods. A recursion that never stops, or goes many thousands of levels deep, ends with a `StackOverflowError`. For long inputs use a loop.

### Exercise

Write `gcd(int a, int b)`, which returns the greatest common divisor of two positive numbers with this rule: if `b` is 0 the answer is `a`, otherwise it is `gcd(b, a % b)`. Then write an overload that takes a `String` such as `"48,36"` and uses the first one. `gcd(48, 36)` is 12.

### Solution

```java
public class Main {
    static int gcd(int a, int b) {
        return b == 0 ? a : gcd(b, a % b);
    }

    static int gcd(String pair) {
        String[] parts = pair.split(",");
        return gcd(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]));
    }

    public static void main(String[] args) {
        System.out.println(gcd(48, 36));
        System.out.println(gcd("17,5"));
    }
}
```

Output:
```text
12
1
```

`split` cuts the text at the comma, and `Integer.parseInt` turns each part into a number. The recursion is safe here, because the numbers shrink very fast.

### Key points

- Java copies the value of every argument, and for an object the copied value is the reference.
- A method can change the object it was given, but it cannot make the caller's variable lead to another object.
- Overloads differ in their parameters and are chosen at compile time.
- A varargs parameter is an array inside the method and must come last.
- Recursion that is too deep throws `StackOverflowError`.

### Questions

Question: Is Java pass by value or pass by reference?
Answer: Always pass by value. For an object variable the value that is copied is the reference. So a method can change the shared object, and the caller sees it, but assigning a new object to the parameter has no effect on the caller.

Question: Can two methods differ only in their return type?
Answer: No. The compiler chooses an overload from the name and the arguments. A call that ignores the result would then be ambiguous, so the code does not compile.

Question: A method has overloads for String and for Object. You pass a variable declared as Object that holds a String. Which one runs?
Answer: The Object version. Overloads are chosen at compile time from the declared type of the argument. Only overriding, where a subclass replaces a method, is decided by the real object at run time.

Question: What causes a StackOverflowError and how do you fix it?
Answer: Each method call uses space on the thread's stack until it returns. Recursion without a stopping case, or with too many levels, fills it. Fix the stopping case, or replace the recursion with a loop.
