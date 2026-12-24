---
title: Classes, patterns and generics
level: intermediate
---

## Classes and constructors
A price, a user and an order each have data and rules. A **class** puts both in one place. Dart gives you many ways to write a constructor, and choosing the right one is a common interview question.

### Fields and named parameters

```dart
class Order {
  Order({required this.id, this.isFast = false}) : fee = isFast ? 9 : 4;

  Order.express(this.id)
      : isFast = true,
        fee = 9;

  final int id;
  final bool isFast;
  final int fee;

  int get days => isFast ? 1 : 5;

  @override
  String toString() => 'Order $id, $days days, fee $fee';
}

void main() {
  print(Order(id: 1));
  print(Order(id: 2, isFast: true));
  print(Order.express(3));
}
```

Output:
```text
Order 1, 5 days, fee 4
Order 2, 1 days, fee 9
Order 3, 1 days, fee 9
```

`this.id` as a parameter fills the field directly. The part after the colon is the **initializer list**. It runs before the body and can set `final` fields. When the body of a constructor starts, all fields are already set, so a `final` field cannot be assigned there.

A class cannot have two constructors with the same name and different parameters. Instead, Dart has **named constructors**, such as `Order.express`. The name also explains what is special.

`days` is a **getter**. It looks like a field and is worked out on each read. A `set` method runs code when somebody assigns a value. Do not write getters and setters that only pass a field through. A plain field can become a getter later without a change for the callers.

`new` is not needed. `print` calls `toString`.

### Factory constructors

A normal constructor always creates a new object of exactly this class. A **factory** constructor may return an existing object or a subtype, or do some work first.

```dart
class Logger {
  factory Logger(String name) {
    return _cache.putIfAbsent(name, () => Logger._(name));
  }

  Logger._(this.name);

  static final Map<String, Logger> _cache = {};
  final String name;
}

class Color {
  const Color(this.value);

  factory Color.fromHex(String text) {
    final digits = text.startsWith('#') ? text.substring(1) : text;
    return Color(int.parse(digits, radix: 16));
  }

  final int value;
}

void main() {
  print(identical(Logger('net'), Logger('net')));
  print(Color.fromHex('#ff').value);
  print(identical(const Color(1), const Color(1)));
}
```

Output:
```text
true
255
true
```

`Logger._` is a private constructor, so other files must use the factory. `putIfAbsent` returns the stored logger or creates one. JSON code often uses a factory named `fromJson`.

A `const` constructor is allowed when all fields are `final`. With `const Color(1)`, equal values become one object.

### Privacy belongs to the file

There is no word `private`. A name with an underscore is visible only in its **library**, which is normally one file. Two classes in the same file can use each other's private members. That is on purpose.

### Equality and copies

Two objects are equal by default only if they are the same object. For classes that are plain values, write `==` and `hashCode` together:

```dart
class Point {
  const Point(this.x, this.y);

  final int x;
  final int y;

  Point copyWith({int? x, int? y}) => Point(x ?? this.x, y ?? this.y);

  @override
  bool operator ==(Object other) =>
      other is Point && other.x == x && other.y == y;

  @override
  int get hashCode => Object.hash(x, y);
}

void main() {
  final a = Point(1, 2);
  final b = a.copyWith(y: 5);
  print(a == Point(1, 2));
  print(b == a);
  print({a, Point(1, 2), b}.length);
}
```

Output:
```text
true
false
2
```

Equal objects must have equal hash codes, or sets and maps look in the wrong place. `copyWith` makes a changed copy, which is the usual way to "change" an object whose fields are all final. It has one limit: with this form you cannot set a nullable field back to null, because null means "keep the old value".

Writing this for thirty classes is dull. Packages such as `equatable` and `freezed` help, or use a record for small values, as you will see soon.

### Static members

`static` belongs to the class and not to an object: `Logger._cache`. A top-level function is often better than a class with only static methods. Dart does not force everything into classes.

### Exercise

Write a class `Percent` that holds 0 to 100. A value outside is an error in the calling code. Add a named constructor `Percent.zero` and a getter `fraction`, which gives 0.25 for 25.

### Solution

```dart
class Percent {
  Percent(this.value) {
    if (value < 0 || value > 100) {
      throw RangeError.range(value, 0, 100, 'value');
    }
  }

  const Percent.zero() : value = 0;

  final int value;

  double get fraction => value / 100;
}

void main() {
  print(Percent(25).fraction);
  print(const Percent.zero().value);
  try {
    Percent(140);
  } on RangeError catch (error) {
    print('refused ${error.invalidValue}');
  }
}
```

Output:
```text
0.25
0
refused 140
```

The check stands in the constructor, so no wrong `Percent` can exist. For bad input from a user, a static method `tryParse` that returns `Percent?` would fit better than an error.

### Key points

- `this.name` parameters and the initializer list set final fields before the body runs.
- Named constructors replace overloads. A factory may return an existing object or a subtype.
- An underscore makes a name private to its library, not to its class.
- Write `==` and `hashCode` together, from the same fields.

### Questions

Question: Why does Dart have named constructors?
Answer: A class cannot define several constructors with the same name and different parameters. Named constructors give each way of creating the object a clear name, such as `Order.express`.

Question: What is a factory constructor, and when do you use it?
Answer: A constructor that need not create a new instance of its class. It can return a cached object or a subtype, or prepare values first. Typical uses are caches and `fromJson`.

Question: Can a class access private members of another class?
Answer: Yes, if both are in the same library, which usually means the same file. Privacy in Dart works per library and not per class.

Question: What goes wrong if you override == but not hashCode?
Answer: Two equal objects can have different hash codes. A set may then keep both, and a map may not find a key that is there.

## Inheritance, interfaces and mixins
Classes share code or promise an ability in different ways. Dart has three words for it: `extends`, `implements` and `with`. Newcomers often reach for `extends` first. In good Dart code it is the rarest of the three.

### extends: one parent

```dart
abstract class Shape {
  double get area;

  String describe() => '$runtimeType with area $area';
}

class Square extends Shape {
  Square(this.side);
  final double side;

  @override
  double get area => side * side;
}

class LabeledSquare extends Square {
  LabeledSquare(super.side, this.label);
  final String label;

  @override
  String describe() => '$label: ${super.describe()}';
}

void main() {
  print(Square(3).describe());
  print(LabeledSquare(2, 'tile').describe());
}
```

Output:
```text
Square with area 9.0
tile: LabeledSquare with area 4.0
```

An `abstract` class cannot be created. It may leave members without a body for its children. `super.side` passes a parameter straight to the parent's constructor. `@override` lets the analyzer check that you really replace something.

### implements: only the promise

In Dart, **every class is also an interface**. `implements` takes over the promise and no code. The class must write all members itself.

```dart
abstract interface class PriceSource {
  Future<int> priceOf(String item);
}

class FixedPrices implements PriceSource {
  FixedPrices(this.prices);
  final Map<String, int> prices;

  @override
  Future<int> priceOf(String item) async => prices[item] ?? 0;
}

Future<void> main() async {
  final PriceSource source = FixedPrices({'tea': 250});
  print(await source.priceOf('tea'));
}
```

Output:
```text
250
```

Code that needs prices asks for a `PriceSource`. The app passes one that calls a server, and a test passes this one. A class can implement many interfaces.

### with: shared behavior

A **mixin** is a set of members that several classes can take in without a common parent.

```dart
class Speaker {
  String speak() => 'hello';
}

mixin Polite on Speaker {
  @override
  String speak() => '${super.speak()}, please';
}

mixin Loud on Speaker {
  @override
  String speak() => super.speak().toUpperCase();
}

class First extends Speaker with Polite, Loud {}

class Second extends Speaker with Loud, Polite {}

void main() {
  print(First().speak());
  print(Second().speak());
}
```

Output:
```text
HELLO, PLEASE
HELLO, please
```

`on Speaker` says which parent the mixin needs, and that lets it call `super`. If several mixins define the same method, the **last one** in the list wins, and its `super` goes to the one before it. In `First`, `Loud` runs first, calls `Polite`, and that calls `Speaker`.

Flutter uses mixins to give a class a ticker for animations, for example. Keep them small. When a class only needs a helper with its own state, a field is easier to follow.

### Which one?

| You want | Use |
|---|---|
| a promise, so that parts can be swapped | `implements` |
| the same behavior in unrelated classes | `with` |
| a real "is a kind of" with shared code | `extends` |
| a helper that does part of the work | a field |

### Class modifiers

A library author can limit how others use a class.

| Modifier | Other libraries may |
|---|---|
| none | extend, implement and create it |
| `abstract` | extend and implement, not create |
| `interface` | implement and create, not extend |
| `base` | extend and create, not implement |
| `final` | only create |
| `sealed` | neither extend nor implement nor create; the subtypes are known |
| `mixin class` | use it as a class and as a mixin |

They can be combined, such as `abstract interface class`, a pure promise. Inside the same library, these limits do not apply. For an app, you mostly need `sealed`, `final` and `abstract interface`. For a package, start strict, because loosening later breaks nobody.

### Checking the type

`is` asks for a type and promotes a local variable: after `if (shape is Square)`, you can use `shape.side`. `as` converts and throws a `TypeError` when it is wrong. Many `is` checks in a row are a sign that a method in the class or a `switch` over a sealed class would be better.

### Exercise

Write a mixin `Counted` with a method `hit()` and a getter `hits`. Use it in a `Button` and in a `Page`, which have no common parent.

### Solution

```dart
mixin Counted {
  int _hits = 0;
  int get hits => _hits;
  void hit() => _hits++;
}

class Button with Counted {}

class Page with Counted {
  void open() => hit();
}

void main() {
  final button = Button()
    ..hit()
    ..hit();
  final page = Page()..open();
  print('${button.hits} ${page.hits}');
}
```

Output:
```text
2 1
```

Each object has its own `_hits`, because the field becomes part of the class that uses the mixin. No `on` is needed, since the mixin calls nothing from a parent.

### Key points

- `extends` takes code from one parent, `implements` takes only the promise, and `with` adds behavior.
- Every class defines an interface.
- With several mixins, the last one runs first, and `super` goes to the one before it.
- Modifiers such as `final`, `interface` and `sealed` limit what other libraries may do.

### Questions

Question: What is the difference between extends and implements?
Answer: `extends` inherits the code of one parent. `implements` takes over only the signatures, so the class must write every member itself, and it can implement many interfaces.

Question: Two mixins define the same method. Which one runs, and how does the other get its turn?
Answer: The last mixin in the `with` list runs first. If it calls `super`, the call goes to the mixin before it and finally to the parent class, so changing the order can change the result.

Question: How do you write an interface in Dart?
Answer: Any class can be implemented. To say it clearly, write `abstract interface class` with members that have no body. Other libraries can then implement it but not extend it.

Question: What does the on clause of a mixin do?
Answer: It limits the mixin to classes that extend or implement the named type. In return, the mixin may use members of that type and call `super`.

## Enums, records and pattern matching
Some values come from a fixed list, such as a status. Some functions need to return two things. Some data can have one of three shapes. Dart 3 has a good tool for each, and they work together through **patterns**.

### Enums with data

```dart
enum Plan {
  free(seats: 1, cents: 0),
  team(seats: 10, cents: 4900);

  const Plan({required this.seats, required this.cents});

  final int seats;
  final int cents;

  bool get isPaid => cents > 0;
}

void main() {
  print(Plan.team);
  print('${Plan.team.name} ${Plan.team.index} ${Plan.team.seats}');
  print(Plan.values.where((plan) => plan.isPaid).length);
  print(Plan.values.byName('free').isPaid);
}
```

Output:
```text
Plan.team
team 1 10
1
false
```

Each value of an enum exists once. It can have fields, getters and methods. From Dart 3.10 on, you may write `.team` instead of `Plan.team` where the type is already known. `byName` throws for an unknown name, so check text from outside first. Never save `index` to a file. If you add a value in the middle later, all saved numbers mean something else. Save `name`.

### Records

A **record** is a small group of values without a class.

```dart
({int low, int high}) span(List<int> values) {
  final sorted = [...values]..sort();
  return (low: sorted.first, high: sorted.last);
}

(String, int) best() => ('Mina', 82);

void main() {
  final (:low, :high) = span([4, 9, 2]);
  print('$low to $high');
  final (name, points) = best();
  print('$name has $points');
  print((1, 'a') == (1, 'a'));
}
```

Output:
```text
2 to 9
Mina has 82
true
```

Parts have a position (`$1`, `$2`) or a name. Records cannot change, and two records with equal parts are equal, so they work as keys in a map. Use them for results that are taken apart at once. When the values need a name, rules or methods, write a class.

### Patterns

A **pattern** checks the shape of a value and takes parts out of it. You have just seen one on the left side of `=`. They also work in `switch`, `if case` and `for`.

```dart
String check(Object? data) => switch (data) {
      null => 'nothing',
      int n when n < 0 => 'negative',
      int() || double() => 'a number',
      'on' || 'off' => 'a switch',
      [final first, ...] => 'a list that starts with $first',
      {'name': final String name} => 'a person called $name',
      _ => 'something else',
    };

void main() {
  for (final data in [null, -4, 2.5, 'on', [7, 8], {'name': 'Omar'}, true]) {
    print(check(data));
  }
}
```

Output:
```text
nothing
negative
a number
a switch
a list that starts with 7
a person called Omar
something else
```

`when` adds a condition. `||` joins patterns. `...` in a list pattern stands for the rest. For JSON, this is a safe way to check the shape: `if (json case {'id': int id, 'tags': List tags}) { ... }`. If anything does not fit, the block is skipped, and nothing throws.

### Sealed classes

When data has one of several shapes, use a **sealed** class. All its direct subtypes stand in the same library, so the compiler knows them all.

```dart
sealed class Payment {}

class Paid extends Payment {
  Paid(this.amount);
  final int amount;
}

class Failed extends Payment {
  Failed(this.reason);
  final String reason;
}

String describe(Payment payment) => switch (payment) {
      Paid(:final amount) when amount > 100 => 'large payment',
      Paid(:final amount) => 'paid $amount',
      Failed(:final reason) => 'failed: $reason',
    };

void main() {
  print(describe(Paid(500)));
  print(describe(Paid(40)));
  print(describe(Failed('card expired')));
}
```

Output:
```text
large payment
paid 40
failed: card expired
```

`Paid(:final amount)` checks the type and takes the field out in one step. The switch is **exhaustive**: it must cover every subtype. Do not add `_` just to silence an error. Without it, a new subtype such as `Refunded` gives a compile error at each switch that must handle it, which is exactly the help you want.

Sealed classes are the usual way to describe the state of a screen in Flutter: loading, ready with data, failed with a message.

### Exercise

Write a sealed class `Shape` with `Circle` (radius) and `Box` (width, height). Write `area` as a switch, and use 3 for pi to keep whole numbers. A `Box` with equal sides should be described as "square" by a second function.

### Solution

```dart
sealed class Shape {}

class Circle extends Shape {
  Circle(this.radius);
  final int radius;
}

class Box extends Shape {
  Box(this.width, this.height);
  final int width;
  final int height;
}

int area(Shape shape) => switch (shape) {
      Circle(:final radius) => 3 * radius * radius,
      Box(:final width, :final height) => width * height,
    };

String name(Shape shape) => switch (shape) {
      Box(:final width, :final height) when width == height => 'square',
      Box() => 'box',
      Circle() => 'circle',
    };

void main() {
  for (final shape in [Circle(2), Box(3, 3), Box(2, 5)]) {
    print('${name(shape)} ${area(shape)}');
  }
}
```

Output:
```text
circle 12
square 9
box 10
```

`Box()` matches any box. The more special case stands first, since the first match wins. A case with `when` does not count for completeness, so the plain `Box()` is needed.

### Key points

- Enum values can have fields and methods. Save their `name`, not their `index`.
- Records group a few values, cannot change and compare by value.
- Patterns check a shape and take values out, in `switch`, `if case` and assignments.
- A switch over a sealed class must cover all subtypes, so leave out `_`.

### Questions

Question: What do you gain when a switch on a sealed class has no wildcard arm?
Answer: The compiler checks that every subtype is handled. When someone adds a subtype, each switch that does not cover it becomes a compile error, so no case is forgotten.

Question: When do you use a record instead of a class?
Answer: For a small group of values that is used right away, such as two results of a function. A class is better when the values need a clear name across the program, rules or methods.

Question: Why is it risky to store the index of an enum value?
Answer: The index is the position in the source code. If someone adds or reorders values, old stored numbers point to other values. The name stays the same unless it is renamed on purpose.

Question: How can patterns make reading JSON safer?
Answer: `if (json case {'id': int id})` checks that the key exists and the type fits, and only then gives you the typed variable. Wrong data skips the block instead of throwing at a cast.

## Generics, extensions and exceptions
Three features make code reusable and robust. **Generics** let one class work for many types. **Extensions** add methods to types that you do not own. **Exceptions** report failures to the code that can react.

### Generics

```dart
class Cache<K, V> {
  Cache(this.limit);

  final int limit;
  final Map<K, V> _items = {};

  V get(K key, V Function() create) {
    final found = _items.remove(key);
    final value = found ?? create();
    _items[key] = value;
    if (_items.length > limit) _items.remove(_items.keys.first);
    return value;
  }

  Iterable<K> get keys => _items.keys;
}

T largest<T extends Comparable<T>>(List<T> items) {
  return items.reduce((a, b) => a.compareTo(b) >= 0 ? a : b);
}

void main() {
  final cache = Cache<String, int>(2);
  cache.get('a', () => 1);
  cache.get('b', () => 2);
  cache.get('a', () => 99);
  cache.get('c', () => 3);
  print(cache.keys.toList());
  print(largest<num>([4, 9, 2]));
  print(largest(['fig', 'pear']));
}
```

Output:
```text
[a, c]
9
pear
```

`K` and `V` stand for types that the user of the class chooses. `T extends Comparable<T>` is a **bound**: only types that can be compared are allowed. The cache relies on the order of a Dart map: a used key is removed and added again, so the first key is always the one that was not used for the longest time.

Dart keeps type arguments while the program runs. `<int>[] is List<int>` is true, and `<int>[] is List<String>` is false. In Java this information is lost.

There is a trap. A `List<int>` may be used where a `List<num>` is expected, which is convenient for reading and dangerous for writing:

```dart
void main() {
  final List<num> values = <int>[1, 2];
  print(values is List<int>);
  try {
    values.add(2.5);
  } on TypeError {
    print('an int list refuses 2.5');
  }
}
```

Output:
```text
true
an int list refuses 2.5
```

The mistake appears only at run time. If a function only reads, ask for `Iterable<num>`, and the problem cannot occur.

### Extensions

```dart
extension Prices on int {
  String get asPrice => '${this ~/ 100}.${(this % 100).toString().padLeft(2, '0')}';
}

extension type UserId(int value) {
  bool get isValid => value > 0;
}

void show(UserId id) => print('user ${id.value} ${id.isValid}');

void main() {
  print(1205.asPrice);
  show(UserId(7));
}
```

Output:
```text
12.05
user 7 true
```

An **extension** adds methods, not fields. The method is chosen by the declared type of the variable, so it does not work on `dynamic`. An **extension type** wraps a value under a new name without any cost at run time. `show(7)` does not compile, so you cannot mix a user id with an order id.

### Exceptions

```dart
class PriceException implements Exception {
  PriceException(this.text);
  final String text;

  @override
  String toString() => 'not a price: "$text"';
}

int parseCents(String text) {
  final match = RegExp(r'^(\d{1,7})\.(\d{2})$').firstMatch(text);
  if (match == null) throw PriceException(text);
  return int.parse(match[1]!) * 100 + int.parse(match[2]!);
}

void main() {
  for (final text in ['4.50', 'tea']) {
    try {
      print(parseCents(text));
    } on PriceException catch (error) {
      print(error);
    } finally {
      print('checked $text');
    }
  }
}
```

Output:
```text
450
checked 4.50
not a price: "tea"
checked tea
```

`on Type` selects what you handle, and `catch (error, stackTrace)` gives the object and the place where it happened. `finally` always runs. `rethrow` passes the same error on after you have logged it.

Dart separates two families. An **Exception** is a problem that can happen in a correct program, such as no network or bad input. Catch it. An **Error**, such as `RangeError`, `TypeError` or `StateError`, is a mistake in the code. Fix it, and do not catch it. A bare `catch (e)` catches both and hides mistakes, so name the type.

Dart does not list exceptions in the signature of a function. Write them into the comment, or return a sealed result when the caller must not forget the failure.

### Exercise

Write an extension on `Iterable<T>` with a method `groupBy`, which takes a function for the key and returns a map from key to list. Group `['tea', 'fig', 'rice']` by length.

### Solution

```dart
extension Grouping<T> on Iterable<T> {
  Map<K, List<T>> groupBy<K>(K Function(T item) keyOf) {
    final groups = <K, List<T>>{};
    for (final item in this) {
      groups.putIfAbsent(keyOf(item), () => []).add(item);
    }
    return groups;
  }
}

void main() {
  print(['tea', 'fig', 'rice'].groupBy((word) => word.length));
}
```

Output:
```text
{3: [tea, fig], 4: [rice]}
```

The type of the items comes from the list, and the type of the key from the function. `putIfAbsent` returns the list that is in the map now, old or new.

### Key points

- Type arguments exist at run time, and bounds limit which types are allowed.
- A `List<int>` can stand in for a `List<num>`, and adding a double then fails at run time.
- Extensions add methods by the declared type. Extension types give a value a new type at no cost.
- Catch exceptions by type, and fix errors instead of catching them.

### Questions

Question: What is the difference between Exception and Error in Dart?
Answer: An Exception is a failure that a correct program must expect, such as a missing network, and should be handled. An Error shows a bug in the code, such as an index out of range, and should be fixed.

Question: What does it mean that Dart generics are reified?
Answer: The type arguments are kept while the program runs. So `list is List<int>` works, and a list of int refuses a double even through a variable of type `List<num>`.

Question: When would you use rethrow?
Answer: When you want to do something with an error, such as logging it, but leave the decision to the caller. `rethrow` keeps the original stack trace.

Question: Why does an extension method not work on a dynamic value?
Answer: Extension methods are chosen by the compiler from the declared type. With `dynamic`, the compiler does not know the type, so it looks for a real member at run time and fails.
