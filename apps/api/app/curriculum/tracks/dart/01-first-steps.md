---
title: First steps
level: basic
---

## Set up Dart, variables and types
Dart is a language for apps. It is best known as the language of Flutter, which builds apps for phones, desktops and the web from one code base. You can also write command line tools and servers with it. If you know Java, JavaScript or C#, much will look familiar. The parts that differ, above all missing values and async code, are the ones this course spends time on.

### Install and run

The Flutter SDK contains Dart. If you want only the language, install the Dart SDK. Then check it and create a project:

```bash
dart --version
dart create price_tool
cd price_tool
dart run
```

A single file runs with `dart run file.dart`. Every program starts in the function `main`:

```dart
void main() {
  final city = 'Pune';
  var temperature = 31;
  temperature += 2;
  double price = 4;
  print('$city: $temperature degrees');
  print('one more: ${temperature + 1}, price $price');
}
```

Output:
```text
Pune: 33 degrees
one more: 34, price 4.0
```

Statements end with a semicolon. Strings stand in single or double quotes, and most Dart code uses single ones. `$name` puts a value into a string. For an expression you need curly brackets: `${temperature + 1}`.

Two commands belong to daily work. `dart format .` gives all files the usual layout. `dart analyze` finds mistakes and doubtful code without running it.

### Types are fixed

`var` lets Dart find the type from the first value. The type then stays. `temperature = 'hot'` does not compile. You can also write the type, as with `double price`.

| Type | Holds |
|---|---|
| `int` | whole numbers, 64 bits; on the web, exact only up to 2 to the power of 53 |
| `double` | decimal numbers |
| `num` | the common parent of `int` and `double` |
| `String` | text |
| `bool` | `true` or `false` |
| `Object` | any value that is not null |
| `dynamic` | anything, with checks only at run time |

`dynamic` switches the compiler's help off: a wrong method name fails only when the program runs. You meet it when reading JSON. Turn such values into real types as early as possible. If you want to say "any value", prefer `Object?`, because Dart then makes you check the type before you use it.

### Numbers

```dart
void main() {
  print(7 / 2);
  print(7 ~/ 2);
  print(-7 % 3);
  print(3.7.round());
  print(0.1 + 0.2);
  print((19.5).toStringAsFixed(2));
  print(int.tryParse('42'));
  print(int.tryParse('4x'));
}
```

Output:
```text
3.5
3
2
4
0.30000000000000004
19.50
42
null
```

`/` always gives a `double`. `~/` divides and drops the rest. The result of `%` is never negative here, which differs from many languages. `int.parse` throws an error for bad text, and `int.tryParse` gives `null`. Decimal numbers are not exact, so count money in whole cents.

### final and const

Use `final` for a variable that is set once. Its value may be worked out while the program runs. `const` is stricter: the value must be known when the program is compiled, and everything inside is fixed too.

```dart
void main() {
  final cart = ['tea'];
  cart.add('rice');
  print(cart);

  const sizes = [1, 2];
  print(identical(sizes, const [1, 2]));
  print(identical([1, 2], [1, 2]));

  try {
    sizes.add(3);
  } on UnsupportedError {
    print('a const list cannot change');
  }
}
```

Output:
```text
[tea, rice]
true
false
a const list cannot change
```

`final` fixes the name and not the object behind it, so the list can grow. Equal `const` values share one object in memory, which `identical` shows. In Flutter this matters, because a `const` widget can be reused without work.

Use `final` by default, `var` when the value must change, and `const` for real constants.

### Exercise

A box holds 12 cups. You have 50 cups. Print the number of full boxes, the cups left over, and the price of all cups at 1.25 each with two decimals.

### Solution

```dart
void main() {
  const cupsInBox = 12;
  final cups = 50;
  print(cups ~/ cupsInBox);
  print(cups % cupsInBox);
  print((cups * 1.25).toStringAsFixed(2));
}
```

Output:
```text
4
2
62.50
```

`~/` and `%` belong together: whole parts and the rest. `toStringAsFixed` returns a string, so use it only for showing a number.

### Key points

- `var` finds the type once, and it never changes afterwards.
- `final` is set once at run time, and `const` is known at compile time and fixed all the way through.
- `/` gives a double, and `~/` gives a whole number.
- `dynamic` turns off checks, and `Object?` keeps them.

### Questions

Question: What is the difference between final and const?
Answer: Both can be set only once. The value of `final` may be calculated at run time, and its object may still change inside. `const` must be known at compile time, is fixed all the way through, and equal const values share one object.

Question: What is the difference between var and dynamic?
Answer: With `var`, the compiler finds a fixed type and checks every use. With `dynamic`, the variable may hold anything, and mistakes appear only when the program runs.

Question: Why can you add an item to a final list but not to a const list?
Answer: `final` only stops you from assigning another list to the variable. `const` makes the list itself fixed, so any change throws an UnsupportedError.

## Conditions, loops and functions
With values in place, a program must decide, repeat and be split into named pieces. Dart's conditions and loops are like those of other languages. Its functions have two features that you will use every day: named parameters and functions as values.

### Decide and repeat

```dart
void main() {
  final scores = {'Mina': 82, 'Omar': 47, 'Lena': 65};
  for (final entry in scores.entries) {
    if (entry.value < 50) continue;
    final grade = entry.value >= 80 ? 'great' : 'passed';
    print('${entry.key}: $grade');
  }

  var tries = 0;
  while (tries < 3) {
    tries++;
  }
  print(tries);
}
```

Output:
```text
Mina: great
Lena: passed
3
```

The condition must be a `bool`. An empty string or 0 does not count as false, as it does in JavaScript. `for (var i = 0; i < 5; i++)` also exists, for when you need the index. `continue` goes to the next round, and `break` ends the loop.

A `switch` can produce a value:

```dart
String shipping(int kilos) => switch (kilos) {
      <= 0 => 'invalid',
      <= 2 => 'letter',
      <= 20 => 'parcel',
      _ => 'truck',
    };

void main() {
  print([0, 2, 7, 90].map(shipping).toList());
}
```

Output:
```text
[invalid, letter, parcel, truck]
```

The cases are tried from top to bottom, and `_` takes the rest. Leave a possible value out, and the program does not compile. The older `switch` statement with `case` still exists for running statements. Its cases do not run into each other, as long as they are not empty.

### Parameters

```dart
String label(String name, {required int cents, String currency = 'EUR'}) {
  final amount = (cents / 100).toStringAsFixed(2);
  return '$name: $amount $currency';
}

String greet(String name, [String? title]) =>
    title == null ? 'Hello, $name' : 'Hello, $title $name';

void main() {
  print(label('Tea', cents: 250));
  print(label('Lamp', currency: 'USD', cents: 1999));
  print(greet('Mina'));
  print(greet('Mina', 'Dr.'));
}
```

Output:
```text
Tea: 2.50 EUR
Lamp: 19.99 USD
Hello, Mina
Hello, Dr. Mina
```

- **Named parameters** stand in curly brackets. The caller writes the name, in any order. They are optional unless you write `required`. An optional one needs a default or a type that allows null.
- **Optional positional parameters** stand in square brackets. Use them rarely, because a call such as `f(1, null, true)` is hard to read.

`=>` is short for a body with one `return`. A `bool` argument should nearly always be named: `save(overwrite: true)` tells more than `save(true)`.

### Functions are values

You can store a function, pass it and return it. A function without a name is written in place.

```dart
int Function(int) multiplyBy(int factor) {
  return (value) => value * factor;
}

void repeat(int times, void Function(int round) action) {
  for (var i = 1; i <= times; i++) {
    action(i);
  }
}

void main() {
  final triple = multiplyBy(3);
  print(triple(5));
  repeat(2, (round) => print('round $round'));
  ['b', 'a'].forEach(print);
}
```

Output:
```text
15
round 1
round 2
b
a
```

`int Function(int)` is the type "takes an int, gives an int". The function that `multiplyBy` returns remembers `factor`, though `multiplyBy` has ended. This is a **closure**. Passing `print` without brackets hands over the function itself, which is called a **tear-off**. It is shorter than `(x) => print(x)`.

Give long function types a name: `typedef Rule = bool Function(String);`.

> A closure captures the variable, not its value. In a Dart `for` loop, each round has its own `i`, so closures made in the loop keep different values. A variable declared outside the loop is shared by all of them.

### Everything has a scope

A variable is known from its line to the end of its block. Functions can be nested inside other functions. Names that begin with an underscore are private, but private to the file and not to the class. You will use that with classes.

### Exercise

Write `applyAll(int value, List<int Function(int)> steps)`, which sends the value through all functions in order. Use it with "add 2" and "times 10" on the value 5.

### Solution

```dart
int applyAll(int value, List<int Function(int)> steps) {
  var result = value;
  for (final step in steps) {
    result = step(result);
  }
  return result;
}

void main() {
  print(applyAll(5, [(x) => x + 2, (x) => x * 10]));
  print(applyAll(5, []));
}
```

Output:
```text
70
5
```

Dart knows the types of the small functions from the parameter, so you need not write `(int x)`. With an empty list, the value comes back unchanged.

### Key points

- Conditions must be `bool`. There are no "truthy" values.
- Named parameters are optional unless marked `required`.
- Functions are values, and a closure remembers variables from where it was made.
- A name with an underscore is private to its file.

### Questions

Question: What is the difference between named and positional parameters?
Answer: Positional ones are matched by order. Named ones are written with their name in the call, in any order, and are optional unless marked `required`. Named parameters make calls with several values readable.

Question: What is a closure?
Answer: A function that uses variables from the place where it was created and keeps them alive, even after that place has ended. It sees the current value of the variable, not a copy.

Question: What is a tear-off?
Answer: Using a function or method as a value by writing its name without brackets, such as `names.forEach(print)`. It avoids a small wrapper function that only passes its argument on.

## Strings, lists, maps and sets
Most code moves groups of values around: rows from a server, words of a text, counters per name. Dart has three collections with a rich set of methods, and a special way to build them in place.

### Lists

```dart
void main() {
  final queue = <String>['Mina', 'Ravi'];
  queue.add('Lena');
  queue.insert(0, 'Omar');
  queue.remove('Mina');
  print(queue);
  print('${queue.length} ${queue.first} ${queue.contains('Ravi')}');
  final sorted = [...queue]..sort();
  print(sorted);
  print(queue.sublist(1));
}
```

Output:
```text
[Omar, Ravi, Lena]
3 Omar true
[Lena, Omar, Ravi]
[Ravi, Lena]
```

Two forms are new. `...queue` is a **spread**: it puts all items of one list into another, here to make a copy. Two dots are a **cascade**: `list..sort()` calls the method and then gives the list itself, not the result of `sort`, which is nothing.

A list is shared, not copied, when you assign it. `final other = queue;` gives a second name for the same list. Copy with `[...queue]` or `List.of(queue)`. A wrong index throws a `RangeError`, and `first` on an empty list throws a `StateError`. Ask for `firstOrNull` when the list may be empty.

### Maps and sets

```dart
void main() {
  final counts = <String, int>{};
  for (final word in 'red blue red green red blue'.split(' ')) {
    counts[word] = (counts[word] ?? 0) + 1;
  }
  print(counts);
  print(counts['pink']);
  counts.remove('green');
  final names = counts.keys.toList()
    ..sort((a, b) => counts[b]!.compareTo(counts[a]!));
  print(names);

  final server = {'go', 'sql', 'dart'};
  final mobile = {'dart', 'kotlin'};
  print(server.intersection(mobile));
  print(server.difference(mobile));
  print({3, 1, 3}.length);
}
```

Output:
```text
{red: 3, blue: 2, green: 1}
null
[red, blue]
{dart}
{go, sql}
2
```

A lookup of a missing key gives `null`, so the type of `counts['red']` is `int?`. `counts.update(word, (n) => n + 1, ifAbsent: () => 1)` does the counting in one call. The normal map and set in Dart keep the order in which items were added.

> `{}` is an empty **map**. For an empty set, write `<String>{}`.

### Building collections in place

You can use `if`, `for` and spreads inside a literal. Flutter code uses this all the time.

```dart
void main() {
  const isPaid = true;
  final extras = ['salt', 'oil'];
  final lines = [
    'tea',
    if (isPaid) 'receipt',
    for (final item in extras) item.toUpperCase(),
    ...extras,
  ];
  print(lines);
}
```

Output:
```text
[tea, receipt, SALT, OIL, salt, oil]
```

### Methods that replace loops

| Method | Gives |
|---|---|
| `map` | each item changed |
| `where` | items that pass a test |
| `fold(start, f)` | one value from all items |
| `expand` | several items for each one, joined |
| `any`, `every` | whether some or all pass |
| `firstWhere(test, orElse: ...)` | the first match |
| `take`, `skip` | a part from the start, or the rest |

`map` and `where` are **lazy**. They do nothing until somebody reads the result, and they do the work again each time it is read.

```dart
void main() {
  final doubled = [1, 2, 3].map((n) {
    print('work on $n');
    return n * 2;
  });
  print('nothing yet');
  print(doubled.first);
  print(doubled.toList());
}
```

Output:
```text
nothing yet
work on 1
2
work on 1
work on 2
work on 3
[2, 4, 6]
```

End a chain with `toList()` when you use the result more than once. A `map` whose result nobody reads never runs, so do not use it for its effects. Use a `for` loop.

### Strings

Strings cannot change. Each method returns a new one: `trim`, `toUpperCase`, `split`, `replaceAll`, `contains`, `substring`, `padLeft`. Three quotes make a text over several lines. `r'\d+'` is a **raw** string, in which the backslash is a normal character. This is useful for patterns.

`length` counts units of UTF-16 and not the characters that a person sees:

```dart
void main() {
  final thumb = '\u{1F44D}';
  print('${thumb.length} ${thumb.runes.length}');
  print('caf\u00e9'.length);
  print('cafe\u0301'.length);
  final text = StringBuffer();
  for (var i = 1; i <= 3; i++) {
    text.write('$i,');
  }
  print(text);
}
```

Output:
```text
2 1
4
5
1,2,3,
```

The first symbol needs two units, so cutting it with `substring(0, 1)` gives half a symbol. For text from users, use the official package `characters`, which counts what people see. To build a long text in a loop, use a `StringBuffer`. Adding with `+` copies the whole text each time.

### Exercise

You have `[('Oslo', 80), ('Pune', 20), ('Oslo', 15)]`, pairs of a city and an amount. Print the sum per city, sorted by the name of the city. The parts of a pair are `$1` and `$2`.

### Solution

```dart
void main() {
  final sales = [('Pune', 20), ('Oslo', 80), ('Oslo', 15)];
  final totals = <String, int>{};
  for (final (city, amount) in sales) {
    totals[city] = (totals[city] ?? 0) + amount;
  }
  for (final city in totals.keys.toList()..sort()) {
    print('$city ${totals[city]}');
  }
}
```

Output:
```text
Oslo 95
Pune 20
```

`final (city, amount)` takes the pair apart. The chapter on classes explains such records. The cascade sorts the new list of keys and hands it to the loop.

### Key points

- Assigning a list shares it. Copy it with `[...list]`.
- A missing key in a map gives `null`.
- `map` and `where` are lazy and run again on every read. End with `toList()`.
- `length` of a string counts UTF-16 units, not visible characters.

### Questions

Question: Why does a print inside map never appear?
Answer: `map` returns a lazy iterable. The function runs only when the items are read, for example by `toList()` or a loop. Use a `for` loop when you want an effect for each item.

Question: What is the cascade operator for?
Answer: Two dots call a method on an object and then give back the object itself. So you can do several things with one object in a row, such as `list..add(1)..sort()`.

Question: What is the type of an empty pair of curly brackets?
Answer: A map, `Map<dynamic, dynamic>`. For a set you must give the type, as in `<int>{}`.

Question: A name with a special symbol is cut in half on the screen. What happened?
Answer: The code used `substring` or `length`, which count UTF-16 units. Some symbols need two or more units. Use the `characters` package to cut by visible characters.

## Null safety
In many languages, any variable may secretly hold null, and the program stops when you use it. Dart solves this with types. A normal type never holds `null`. If a value may be missing, its type says so with a question mark. This is **sound null safety**: if the type says "not null", it is never null while the program runs.

### Nullable types

```dart
int lengthOf(String? text) {
  if (text == null) return 0;
  return text.length;
}

void main() {
  final nicknames = {'Asha': 'Ash'};
  print(lengthOf(null));
  print(lengthOf('tea'));
  print(nicknames['Ben'] ?? 'no nickname');
  print(nicknames['Ben']?.length);
}
```

Output:
```text
0
3
no nickname
null
```

After `if (text == null) return 0;` Dart knows that `text` is a real string for the rest of the function. It **promotes** the type from `String?` to `String`. No cast is needed.

| Form | Meaning |
|---|---|
| `a?.b` | `b` of `a`, or null if `a` is null |
| `a ?? b` | `a`, or `b` if `a` is null |
| `a ??= b` | set `a` to `b` only if `a` is null |
| `list?[0]` | index, or null if the list is null |
| `a!` | I am sure that `a` is not null, or throw |
| `...?list` | spread the list if there is one |

`?.` stops the whole chain: in `user?.address.city.length`, nothing after `user` runs if `user` is null.

### The exclamation mark

`a!` tells the compiler to trust you. If you are wrong, the program throws "Null check operator used on a null value". Each `!` is a place that can crash. Before you write one, look for a check, a `??`, or a better type. A good use is a map lookup right after you filled that key.

### Fields are not always promoted

Promotion works for local variables. For a field, Dart must be sure that the value cannot change between the check and the use. That holds only for private `final` fields.

```dart
class Account {
  Account(this._note, this.nickname);

  final String? _note;
  String? nickname;

  int noteLength() {
    if (_note == null) return 0;
    return _note.length;
  }

  int nicknameLength() {
    final name = nickname;
    if (name == null) return 0;
    return name.length;
  }
}

void main() {
  final account = Account('vip', null);
  print(account.noteLength());
  print(account.nicknameLength());
}
```

Output:
```text
3
0
```

`nickname` can change, and a subclass could even replace it with a getter. So copy it to a local variable first. A pattern does the same in one line: `if (nickname case final name?) return name.length;`. It means "if the value is not null, call it `name`".

### late

`late` promises that a variable gets its value before the first read.

```dart
class Report {
  late final String title;
  late final int size = _measure();

  int _measure() {
    print('measuring');
    return 7;
  }
}

void main() {
  final report = Report();
  print('created');
  print('${report.size} ${report.size}');
  try {
    print(report.title);
  } catch (error) {
    print('title was never set');
  }
}
```

Output:
```text
created
measuring
7 7
title was never set
```

There are two uses. Without a first value, `late` moves the check from the compiler to run time, with an error if you break the promise. With a first value, the variable is **lazy**: the expression runs at the first read and only once. In Flutter, `late` is common for objects that are made in `initState`. If "not there yet" is a normal state, use a nullable type instead, because you can test for null but not for "late and not set".

### Good habits

- Make a type nullable only if a missing value has a meaning.
- Return an empty list and not `null` for "no results".
- Check at the border, for example when reading JSON, and use normal types inside.
- Do not turn every error into `null`. The reader would not know what went wrong.

### Exercise

Write `initials(String? first, String? last)`. It returns "ML" for "mina" and "Larsen", "M" if the last name is missing, and "?" if both are missing or empty.

### Solution

```dart
String initials(String? first, String? last) {
  final letters = [first, last]
      .whereType<String>()
      .where((name) => name.isNotEmpty)
      .map((name) => name[0].toUpperCase())
      .join();
  return letters.isEmpty ? '?' : letters;
}

void main() {
  print(initials('mina', 'Larsen'));
  print(initials('mina', null));
  print(initials(null, ''));
}
```

Output:
```text
ML
M
?
```

`whereType<String>()` keeps the real strings and changes the type from `String?` to `String`, so no `!` is needed.

### Key points

- `String` never holds null, and `String?` may.
- After a null check, a local variable is promoted to the type without the question mark.
- Copy a changeable field into a local variable before you check it.
- `!` and `late` move a check to run time, so each one can fail there.

### Questions

Question: What does sound null safety mean?
Answer: The type system guarantees that a variable of a non-nullable type is never null while the program runs. The compiler can rely on it, which prevents errors and also allows faster code.

Question: Why does the compiler not accept a null check on a public field?
Answer: The field could change between the check and the use, or a subclass could override it with a getter. Copy it to a local variable, or make it a private final field, which can be promoted.

Question: What do late and the exclamation mark have in common, and why use both with care?
Answer: Both tell the compiler to trust you instead of checking. If the value turns out to be missing, the program fails while it runs, which is the kind of error null safety is meant to prevent.

Question: When is a late variable with an initializer useful?
Answer: When the value is expensive or needs `this`, and may never be used. The expression runs at the first read, once, and the result is kept.
