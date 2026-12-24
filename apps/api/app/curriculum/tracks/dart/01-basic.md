---
title: The basics
level: basic
---

## Sound null safety
In Dart a normal type such as `String` can never hold `null`. Add a question mark, as in `String?`, when a value may be missing. The compiler then makes you deal with the missing case before you use the value. After a check such as `if (text == null) return 0;`, Dart knows that a local variable is not null for the rest of the function. `?.` calls a method only when there is a value, and `??` gives a fallback. An exclamation mark says you are sure and throws an error if you are wrong. `late` promises to set the value before the first read, and it also fails at run time if you break that promise.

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

### Key points

- Both tell the compiler to trust you instead of checking.

### Questions

Question: What do late and the exclamation mark have in common, and why use both with care?
Answer: Both tell the compiler to trust you instead of checking. If the value turns out to be missing, the program fails while it runs, which is the kind of error null safety is meant to prevent.

## Final and const values
`final` means a variable is set once, and its value can be worked out while the program runs. `const` is stricter: the value must be known when the program is compiled, and everything inside it is fixed too. A `final` list can still get new items, but a `const` list cannot, and trying to add one throws an error. Equal `const` values also share one object. This matters in Flutter, where a `const` widget can be reused without building it again. Use `final` for most variables and `const` for values that never change.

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

### Key points

- final only stops you from assigning another list to the variable, so the list itself can change.

### Questions

Question: Why can you add an item to a final list but not to a const list?
Answer: final only stops you from assigning another list to the variable, so the list itself can change. const makes the value fixed all the way through at compile time, so any change throws an error.

## Constructors with named parameters
Dart constructors can fill fields directly with `this.name`. Put parameters in braces to make them named, so a call reads clearly and the order does not matter. Named parameters are optional unless you mark them `required`, and an optional one needs a default value or a type that allows `null`. A class cannot have two constructors with the same name, so Dart has named constructors such as `Order.express`. The part after the colon, called the initializer list, runs before the body and can set `final` fields. When a constructor must return an existing object or a subtype, use a `factory` constructor.

```dart
class Order {
  final int id;
  final bool fast;
  final int fee;

  Order({required this.id, this.fast = false}) : fee = fast ? 9 : 4;

  Order.express(this.id)
      : fast = true,
        fee = 9;

  @override
  String toString() => 'Order $id, fast: $fast, fee: $fee';
}

void main() {
  print(Order(id: 1));
  print(Order(id: 2, fast: true));
  print(Order.express(3));
}
```

Output:
```text
Order 1, fast: false, fee: 4
Order 2, fast: true, fee: 9
Order 3, fast: true, fee: 9
```

### Key points

- A class cannot define several constructors with the same name and different parameters.

### Questions

Question: Why does Dart have named constructors?
Answer: A class cannot define several constructors with the same name and different parameters. Named constructors give each way of creating the object a clear name, such as Order.express.
