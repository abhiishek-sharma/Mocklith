---
title: Text, arrays and input
level: basic
---

## Strings are immutable objects
Almost every program handles text. In Java text is a `String`, and a `String` is an object that never changes after it was made. It is **immutable**. Methods that seem to change it return a new one.

```java
public class Main {
    public static void main(String[] args) {
        String city = " new delhi ";
        city.toUpperCase();
        System.out.println("[" + city + "]");
        city = city.strip().toUpperCase();
        System.out.println("[" + city + "]");
    }
}
```

Output:
```text
[ new delhi ]
[NEW DELHI]
```

The first call made a new text and nobody kept it. This is the most common beginner bug with strings. Assign the result, as the second call does. You can write several calls in a row, because each returns a new `String`.

### Everyday methods

| Method | Result |
|---|---|
| `s.length()` | number of `char` units |
| `s.charAt(i)` | the `char` at index i, starting at 0 |
| `s.substring(a, b)` | from a up to but not including b |
| `s.indexOf("x")` | first position, or -1 |
| `s.contains("x")`, `s.startsWith("x")` | true or false |
| `s.replace("a", "b")` | every a replaced, plain text |
| `s.replaceAll("\\d", "#")` | like replace, but with a regular expression |
| `s.split(",")` | an array of parts, the separator is a regular expression |
| `String.join("-", parts)` | the parts joined |
| `s.strip()` | no spaces at both ends |
| `s.isEmpty()`, `s.isBlank()` | no characters, or only spaces |
| `s.repeat(3)` | the text three times |
| `s.equalsIgnoreCase(t)` | equal without looking at case |

An index outside the text throws `StringIndexOutOfBoundsException`. `split` takes a regular expression, where some characters have a special meaning. To split at a point write `split("\\.")`. `split` also drops empty parts at the end, so `"a,b,,".split(",")` has two parts. Use `split(",", -1)` to keep them, for example when you read rows of a file.

### Comparing texts

```java
import java.util.Objects;

public class Main {
    public static void main(String[] args) {
        String a = "blue";
        String b = "blue";
        String c = new String("blue");
        System.out.println(a == b);
        System.out.println(a == c);
        System.out.println(a.equals(c));
        System.out.println(Objects.equals(null, a));
        System.out.println("apple".compareTo("banana") < 0);
    }
}
```

Output:
```text
true
false
true
false
true
```

For objects, `==` asks whether both references lead to the same object. `equals` compares the content. So always compare text with `equals`.

Why is the first result `true`? Java keeps one shared copy of each text that is written in the code. This store is the **string pool**, a part of the heap. `a` and `b` get the same object from it. `new String` always makes a separate object. Text that comes from a file or a user is also a separate object, so a comparison with `==` can pass in your test and fail in production.

`Objects.equals` works when either side is `null`. Another common trick is to call `equals` on the constant: `"admin".equals(role)` is safe when `role` is `null`.

### Why Java made strings immutable

- **Sharing is safe.** The pool can give the same object to everyone, because nobody can change it.
- **Threads need no locks** to read the same text.
- **Keys stay valid.** Strings are the most common map keys, and a key must not change. A `String` also remembers its hash code after the first use.
- **Checks stay true.** After you checked a file name, no other code can change it before you open the file.

The cost is that many small changes make many objects. The next lesson shows the tool for that.

> Do not call `strip()` or `toUpperCase()` on a `null` reference. A missing text and an empty text are different things, and `null` has no methods.

### Exercise

Write `isPalindrome(String text)`. It returns `true` if the text reads the same in both directions, ignoring case, spaces and punctuation. `"Never odd, or even"` is a palindrome.

### Solution

```java
public class Main {
    static boolean isPalindrome(String text) {
        int left = 0;
        int right = text.length() - 1;
        while (left < right) {
            char a = Character.toLowerCase(text.charAt(left));
            char b = Character.toLowerCase(text.charAt(right));
            if (!Character.isLetterOrDigit(a)) {
                left++;
            } else if (!Character.isLetterOrDigit(b)) {
                right--;
            } else if (a != b) {
                return false;
            } else {
                left++;
                right--;
            }
        }
        return true;
    }

    public static void main(String[] args) {
        System.out.println(isPalindrome("Never odd, or even"));
        System.out.println(isPalindrome("Java"));
    }
}
```

Output:
```text
true
false
```

Two positions move toward each other, skipping everything that is not a letter or a digit. This needs no second copy of the text. `char` is a primitive, so `!=` is right here.

### Key points

- A `String` never changes, so keep the result that a method returns.
- Compare text with `equals`, never with `==`.
- Equal literals in the code share one object in the string pool.
- `split` and `replaceAll` take regular expressions, and `replace` takes plain text.
- Immutability makes strings safe to share, to use as keys and to use in many threads.

### Questions

Question: How many objects can `String s = new String("tea");` create?
Answer: Up to two. The literal "tea" needs one object in the string pool, if it is not there yet, and `new` always makes another one on the heap. Plain `String s = "tea";` avoids the second.

Question: Why might comparing two strings with == pass your test and fail with real input?
Answer: Identical literals in the code share one object, so == is true for them. Text read at run time is normally a different object with the same content, so == is false. Use equals to compare content.

Question: Why are strings immutable in Java?
Answer: It makes sharing safe. The pool can reuse one object, threads can read it without locks, a string used as a map key keeps its hash code, and a value that passed a security check cannot change afterwards.

Question: What does `intern()` do?
Answer: It returns the pooled object with the same content, and adds the text to the pool if it is not there. Equal interned strings are the same object. It is rarely needed, and equals is still the right comparison.

## Building and formatting text
Since a `String` cannot change, joining text in a loop makes a new object in every round and copies all the text again. For 10 parts nobody notices. For 100,000 parts the program copies billions of characters. `StringBuilder` solves this. It holds a buffer of characters that can grow and change.

```java
public class Main {
    public static void main(String[] args) {
        String[] names = {"Asha", "Ben", "Chen"};
        StringBuilder line = new StringBuilder();
        for (String name : names) {
            if (!line.isEmpty()) {
                line.append(", ");
            }
            line.append(name);
        }
        line.insert(0, "Team: ").append('.');
        System.out.println(line);
        System.out.println(new StringBuilder("stream").reverse());
        System.out.println(String.join(" / ", names));
    }
}
```

Output:
```text
Team: Asha, Ben, Chen.
maerts
Asha / Ben / Chen
```

`append` changes the builder and returns the same builder, so you can chain calls. `toString()` gives the finished text, and `println` calls it for you. Other useful methods are `setLength(0)` to empty it, `deleteCharAt(i)` and `setCharAt(i, c)`.

You do not need a builder for one line such as `"Hi " + name + "!"`. The compiler turns that into one efficient step. The problem is `+=` inside a loop.

`StringBuffer` is the older version of the same class. Its methods are synchronized, which means that only one thread at a time can use them. That costs a little and rarely helps, so use `StringBuilder`.

### Text blocks

Long text with line breaks and quotes is hard to read in one pair of quotes. A **text block** starts with three quotes and a line break.

```java
public class Main {
    public static void main(String[] args) {
        String json = """
            {
              "name": "lamp",
              "stock": %d
            }
            """.formatted(7);
        System.out.print(json);
    }
}
```

Output:
```text
{
  "name": "lamp",
  "stock": 7
}
```

Quotes inside need no backslash. Java removes the spaces that all lines share on the left, measured from the line that is furthest to the left, including the line with the closing quotes. The text ends with a line break because the closing quotes are on their own line. A text block is an ordinary `String`.

### Formatting

`String.format` and `formatted` fill placeholders. `System.out.printf` prints the result directly.

| Placeholder | Meaning | Example result |
|---|---|---|
| `%s` | any value as text | `lamp` |
| `%d` | whole number | `42` |
| `%.2f` | decimal number with 2 digits | `3.14` |
| `%,d` | with separators for thousands | `1,250,000` |
| `%5d` | right aligned in 5 places | `   42` |
| `%-8s` | left aligned in 8 places | `lamp    ` |
| `%05d` | filled with zeros | `00042` |
| `%n` | line break of the system | a new line |
| `%%` | a percent sign | `%` |

```java
import java.util.Locale;

public class Main {
    public static void main(String[] args) {
        System.out.printf("%-8s|%6.2f|%03d%n", "lamp", 9.5, 7);
        System.out.println(String.format(Locale.US, "%,.1f", 1234567.891));
        System.out.println(String.format(Locale.GERMANY, "%,.1f", 1234567.891));
    }
}
```

Output:
```text
lamp    |  9.50|007
1,234,567.9
1.234.567,9
```

The third line shows a real trap. Formatting uses the language settings of the computer when you do not name a **locale**, so the same code can print a comma on one server and a point on another. For text that another program will read, always pass `Locale.ROOT` or `Locale.US`. A placeholder that does not fit its value, such as `%d` with a `double`, compiles and then throws an exception at run time.

### Finding patterns in text

When plain `contains` and `split` are not enough, use a **regular expression**, a small language for text patterns. `Pattern.compile` prepares it and a `Matcher` walks through the text.

```java
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class Main {
    private static final Pattern ORDER = Pattern.compile("([A-Z]{2})-(\\d+)");

    public static void main(String[] args) {
        Matcher matcher = ORDER.matcher("Sent IN-104 and DE-7 today");
        while (matcher.find()) {
            System.out.println(matcher.group(1) + " number " + matcher.group(2));
        }
        System.out.println(ORDER.matcher("IN-104 ").matches());
    }
}
```

Output:
```text
IN number 104
DE number 7
false
```

`[A-Z]{2}` means two capital letters and `\d+` means one or more digits. The backslash is written twice, because `\` is also special in a Java string. Brackets make groups that you read with `group(1)`. `find` looks for the next match anywhere, and `matches` demands that the whole text fits. Compile a pattern once, as a constant, because compiling is slow compared with matching.

### Exercise

Write `compress(String text)`, which replaces each run of equal characters with the character and the length of the run. `"aaabcc"` becomes `"a3b1c2"`.

### Solution

```java
public class Main {
    static String compress(String text) {
        StringBuilder result = new StringBuilder();
        int start = 0;
        for (int i = 1; i <= text.length(); i++) {
            if (i == text.length() || text.charAt(i) != text.charAt(start)) {
                result.append(text.charAt(start)).append(i - start);
                start = i;
            }
        }
        return result.toString();
    }

    public static void main(String[] args) {
        System.out.println(compress("aaabcc"));
        System.out.println("[" + compress("") + "]");
    }
}
```

Output:
```text
a3b1c2
[]
```

The loop goes one step past the end, so that the last run is written too. The check `i == text.length()` comes first, so `charAt` is never called with an index that is too large.

### Key points

- Use `StringBuilder` when you join text in a loop.
- `StringBuilder` is not safe for several threads at once, and it almost never has to be.
- Text blocks keep line breaks and quotes readable.
- Pass a locale when another program reads the formatted text.
- Compile a regular expression once and reuse it.

### Questions

Question: What is the difference between String, StringBuilder and StringBuffer?
Answer: A String never changes. StringBuilder is a buffer that can change, made for building text step by step. StringBuffer is the same with synchronized methods, so it is slower and only matters if several threads share one buffer.

Question: Why is `result += part` in a loop slow?
Answer: Each round makes a new String and copies all the text so far. With n parts the copied amount grows with the square of n. A StringBuilder appends to one buffer, so the total work grows in line with the text.

Question: Your service writes prices to a CSV file, and one server writes commas instead of points in the numbers. What happened?
Answer: `String.format` without a locale uses the default locale of the machine, and that server has a different one. Pass a fixed locale such as Locale.ROOT for text that programs read.

Question: What is the difference between find and matches in a Matcher?
Answer: `find` searches for the next place in the text where the pattern fits. `matches` is true only if the whole text fits the pattern. For checking a complete input such as an order number you want `matches`.

## Arrays and the Arrays class
An **array** is a row of values of one type with a fixed length. It is the simplest way to keep many values together, and most collections are built on it. An array is an object, so a variable holds a reference to it.

```java
import java.util.Arrays;

public class Main {
    public static void main(String[] args) {
        int[] scores = {70, 85, 60};
        String[] names = new String[3];
        names[0] = "Asha";
        scores[2] += 5;
        System.out.println(scores.length + " " + scores[scores.length - 1]);
        System.out.println(Arrays.toString(scores));
        System.out.println(Arrays.toString(names));
    }
}
```

Output:
```text
3 65
[70, 85, 65]
[Asha, null, null]
```

`{70, 85, 60}` makes an array from values. `new String[3]` makes an array of three places filled with the default value: `0` for numbers, `false` for `boolean` and `null` for objects. `length` is a field, so it has no brackets, unlike `length()` of a `String`.

The valid indexes run from `0` to `length - 1`. Any other index throws `ArrayIndexOutOfBoundsException`. Java checks this on every access, so a wrong index never reads foreign memory.

Printing an array directly shows a type code and a hash, not the content. Use `Arrays.toString`, or `Arrays.deepToString` for nested arrays.

### The Arrays class

| Call | What it does |
|---|---|
| `Arrays.sort(a)` | sorts in place |
| `Arrays.binarySearch(a, x)` | index of x in a sorted array, negative if missing |
| `Arrays.fill(a, x)` | sets every place to x |
| `Arrays.equals(a, b)` | compares the content |
| `Arrays.copyOf(a, n)` | a copy with length n, cut or filled |
| `Arrays.copyOfRange(a, from, to)` | a copy of a part |
| `Arrays.asList(x, y)` | a list view of an array |
| `Arrays.stream(a)` | a stream over the array |

`a == b` and `a.equals(b)` both compare references for arrays. Only `Arrays.equals` compares the values.

### Copies

```java
import java.util.Arrays;

public class Main {
    public static void main(String[] args) {
        int[] original = {3, 1, 2};
        int[] alias = original;
        int[] copy = original.clone();
        Arrays.sort(original);
        System.out.println(Arrays.toString(alias));
        System.out.println(Arrays.toString(copy));

        int[][] board = {{1, 2}, {3, 4}};
        int[][] shallow = board.clone();
        board[0][0] = 9;
        System.out.println(Arrays.deepToString(shallow));
    }
}
```

Output:
```text
[1, 2, 3]
[3, 1, 2]
[[9, 2], [3, 4]]
```

`alias` is the same array, so it is sorted too. `clone()` makes a new one. An `int[][]` is an array whose items are arrays. `clone()` copies only the outer array, so the inner rows are shared. This is a **shallow copy**. To copy a table fully, clone each row in a loop. The rows of such a table can also have different lengths.

### Traps with asList

`Arrays.asList(array)` does not copy. It gives a list that writes through to the array. You can replace items with `set`, but `add` and `remove` throw `UnsupportedOperationException`, because an array has a fixed length. With an `int[]` you get a list with one item, the whole array, since `int` is not an object type. For a list you can change, write `new ArrayList<>(Arrays.asList(names))`.

### Array or list?

An array is compact and fast and can hold primitives directly. But it cannot grow, and it has few methods. For most business code use an `ArrayList`. Use arrays for number work, fixed tables and when an interface asks for one.

> Sorting an array of primitives uses a different algorithm than sorting objects. Only the sort for objects is **stable**, which means that equal items keep their order. For primitives nobody could see the difference.

### Exercise

Write `rotate(int[] values, int steps)`, which moves every value to the right by that many places in the same array. Values that leave the end come back at the start. `[1, 2, 3, 4, 5]` with 2 steps becomes `[4, 5, 1, 2, 3]`. Use no second array.

### Solution

```java
import java.util.Arrays;

public class Main {
    static void rotate(int[] values, int steps) {
        if (values.length == 0) {
            return;
        }
        int shift = steps % values.length;
        reverse(values, 0, values.length - 1);
        reverse(values, 0, shift - 1);
        reverse(values, shift, values.length - 1);
    }

    static void reverse(int[] values, int left, int right) {
        while (left < right) {
            int saved = values[left];
            values[left++] = values[right];
            values[right--] = saved;
        }
    }

    public static void main(String[] args) {
        int[] values = {1, 2, 3, 4, 5};
        rotate(values, 2);
        System.out.println(Arrays.toString(values));
    }
}
```

Output:
```text
[4, 5, 1, 2, 3]
```

Reversing everything gives `5 4 3 2 1`. Reversing the first two and then the rest gives the answer. The remainder handles steps larger than the length, and the check for an empty array avoids a division by zero.

### Key points

- An array has a fixed length, and its places start with `0`, `false` or `null`.
- `length` is a field of an array and a method of a `String`.
- Compare content with `Arrays.equals` and print with `Arrays.toString`.
- `clone()` copies one level only.
- `Arrays.asList` is a view with a fixed size, not a new list.

### Questions

Question: What is the difference between an array and an ArrayList?
Answer: An array has a fixed length and can hold primitives or objects. An ArrayList grows by itself, holds only objects, and has methods to add, remove and search. Inside, an ArrayList uses an array.

Question: Why does `Arrays.asList(1, 2, 3).add(4)` fail?
Answer: The list is a thin view on an array, and an array cannot grow, so add throws UnsupportedOperationException. Wrap it in `new ArrayList<>(...)` if you need to add or remove.

Question: You call clone on a two dimensional array and change one cell in the original. Does the clone change?
Answer: Yes. The clone has its own outer array, but the inner arrays are shared. Clone every row as well to get a separate table.

Question: What does printing an int array with println show, and what should you do?
Answer: It shows a type code and a hash such as `[I@1b6d3586`, because arrays do not override toString. Use Arrays.toString, or Arrays.deepToString for nested arrays.

## Wrapper types, null and reading input
Collections such as `List` hold only objects, but `int` is not an object. So each primitive has a **wrapper class**: `Integer`, `Long`, `Double`, `Boolean`, `Character` and so on. An `Integer` is an object with one `int` inside.

Java converts by itself. Putting an `int` where an `Integer` is needed is **autoboxing**, and the other way is **unboxing**.

```java
import java.util.ArrayList;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>();
        numbers.add(5);
        int first = numbers.get(0);
        System.out.println(first + 1);

        Integer a = 127, b = 127;
        Integer c = 1000, d = 1000;
        System.out.println((a == b) + " " + (c == d) + " " + c.equals(d));

        List<Integer> ids = new ArrayList<>(List.of(10, 20, 30));
        ids.remove(1);
        ids.remove(Integer.valueOf(10));
        System.out.println(ids);
    }
}
```

Output:
```text
6
true false true
[30]
```

The second line is a famous question. Boxing uses a cache for the values from -128 to 127, so `a` and `b` are the same object. For 1000 two objects are made. As with strings, compare wrappers with `equals`, or unbox them first.

The last part shows another trap. `remove(1)` removes the item at index 1. `remove(Integer.valueOf(10))` removes the value 10.

### Unboxing null

A wrapper can be `null`. Unboxing `null` throws a `NullPointerException`, and the line looks innocent: `int age = person.getAge();`, where the method returns an `Integer` that is missing. The same happens in `count == 0` when `count` is a `null` `Integer`. Use `int` when a value is always there, and a wrapper only when "no value" is a real case, such as an empty column in a database.

Boxing also costs time and memory. In a loop over millions of numbers write `long sum = 0`, not `Long sum = 0L`, because the wrapper would make a new object in nearly every round.

### Where null comes from

`null` is the default of every object field and of every place in a new object array. Calling a method on it throws `NullPointerException`, the most common exception in Java. The message names the expression that was `null`, for example `because "user.address" is null`. To keep it out of your code:

- return an empty list instead of `null`
- check arguments early with `Objects.requireNonNull(name, "name")`
- use `Optional`, covered later, for a result that may be missing

### Turning text into numbers

```java
public class Main {
    static int parseOr(String text, int fallback) {
        try {
            return Integer.parseInt(text.strip());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    public static void main(String[] args) {
        System.out.println(parseOr(" 42 ", 0));
        System.out.println(parseOr("4x", -1));
        System.out.println(Integer.parseInt("ff", 16));
        System.out.println(Integer.toBinaryString(10));
        System.out.println(Boolean.parseBoolean("yes"));
    }
}
```

Output:
```text
42
-1
255
1010
false
```

`parseInt` accepts no spaces and throws `NumberFormatException` for anything that is not a number. `try` and `catch` handle that error, and a later chapter explains them in full. `parseInt` returns a primitive and `Integer.valueOf` returns a wrapper. `Boolean.parseBoolean` is true only for the word `true` in any case, so `yes` gives `false` with no error.

### Reading what the user types

`Scanner` reads values from the keyboard, a file or a text. This program reads from a text, so that you can see its input. With `new Scanner(System.in)` it would read the keyboard.

```java
import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner input = new Scanner("3\nred lamp\n12.50\n");
        int count = input.nextInt();
        input.nextLine();
        String item = input.nextLine();
        double price = Double.parseDouble(input.nextLine());
        System.out.println(count + " x " + item + " = " + count * price);
    }
}
```

Output:
```text
3 x red lamp = 37.5
```

`nextInt` reads the number and leaves the line break behind. A `nextLine` right after it would return an empty text, so one extra `nextLine` is needed. The simpler habit is to read whole lines and parse them yourself. For very large input, `BufferedReader` with `readLine()` is much faster than `Scanner`.

A program can also get values when it starts. After `java Main notes.txt 5`, `args[0]` is `"notes.txt"` and `args[1]` is `"5"`, always as text. Check `args.length` before you read them.

### Exercise

Write `sumOf(String line)` for input such as `"4, 7, x, 9"`. It returns the sum of all parts that are whole numbers and ignores the others. The example gives 20.

### Solution

```java
public class Main {
    static int sumOf(String line) {
        int sum = 0;
        for (String part : line.split(",")) {
            try {
                sum += Integer.parseInt(part.strip());
            } catch (NumberFormatException e) {
                System.out.println("ignored: " + part.strip());
            }
        }
        return sum;
    }

    public static void main(String[] args) {
        System.out.println(sumOf("4, 7, x, 9"));
    }
}
```

Output:
```text
ignored: x
20
```

The `try` is inside the loop. Around the loop, the first bad part would end the whole sum.

### Key points

- Wrappers are objects, so compare them with `equals`.
- Boxed values from -128 to 127 come from a cache, which makes `==` look right in small tests.
- Unboxing `null` throws `NullPointerException`.
- `parseInt` is strict, so strip the text and handle `NumberFormatException`.
- After `nextInt`, a line break is still waiting for `nextLine`.

### Questions

Question: Why does == between two Integer objects give true for 100 and false for 1000?
Answer: Autoboxing uses `Integer.valueOf`, which caches the values from -128 to 127. Both variables get the same cached object for 100. For 1000 two objects are made, and == compares references. Use equals.

Question: Where can a NullPointerException come from in `int total = map.get(key);`?
Answer: If the key is missing, `get` returns null. Java then tries to unbox null to an int, which throws. Use `getOrDefault(key, 0)` or keep the result in an Integer and check it.

Question: When would you use Integer instead of int?
Answer: When an object is required, as in a List or a Map, or when a missing value must be represented by null. In all other cases int is faster, smaller and can never be null.

Question: What is the difference between Integer.parseInt and Integer.valueOf?
Answer: Both read a number from text and throw NumberFormatException for bad input. parseInt returns an int, and valueOf returns an Integer, which may come from the cache.
