---
title: Going further
level: intermediate
---

## Futures and async functions
A `Future` stands for a result that will arrive later, such as a reply from a server. An `async` function returns a future and can use `await` to pause until another future is done. Other code keeps running during the pause. The function runs normally up to its first `await`, and only then does the caller continue. If you `await` two independent calls one after the other, their waiting times add up. Start both and use `Future.wait` instead. A common mistake is to forget `await`. The code then goes on too early, and a `try` block around the call does not catch the error.

```dart
Future<String> loadUser() async {
  print('loading');
  await Future.delayed(Duration(milliseconds: 10));
  return 'Asha';
}

Future<void> main() async {
  final pending = loadUser();
  print('main continues');
  print(await pending);

  final all = await Future.wait([loadUser(), loadUser()]);
  print(all);
}
```

Output:
```text
loading
main continues
Asha
loading
loading
[Asha, Asha]
```

### Key points

- The second call starts only after the first has finished, so the waiting times add up.

### Questions

Question: Two server calls do not depend on each other. Why is it slow to await them one after the other?
Answer: The second call starts only after the first has finished, so the waiting times add up. Start both calls first and wait for them together with Future.wait, so they overlap.

## Sealed classes and patterns
A sealed class can be extended directly only in its own library, so the compiler knows all its subtypes. That makes it a good fit for a result that is one of a few kinds. A `switch` expression on it returns a value and must cover every subtype. A pattern such as `Paid(:final amount)` checks the type and takes the field out in one step. Do not add a wildcard arm `_` just to make an error go away. If you leave it out, adding a new subtype shows a compile error at each switch that needs a change. Records help with smaller cases: `(int, String)` returns two values without a class.

```dart
sealed class Payment {}

class Paid extends Payment {
  final int amount;
  Paid(this.amount);
}

class Failed extends Payment {
  final String reason;
  Failed(this.reason);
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

### Key points

- The compiler checks that every subtype is handled.

### Questions

Question: What do you gain when a switch on a sealed class has no wildcard arm?
Answer: The compiler checks that every subtype is handled. When someone adds a subtype, each switch that does not cover it becomes a compile error, so no case is forgotten.

## Mixins share behavior
A class in Dart extends one parent, but it can also use mixins with the word `with`. A mixin is a set of members that several classes can share without a common parent. The `on` clause says which parent the mixin needs, and this lets it call `super`. When several mixins define the same method, the order matters: the last one in the list wins, and its `super` goes to the one before it. In the class `First` below, `Loud` runs first and calls `Polite`, which calls `Speaker`. Keep mixins small. When a class needs a helper with its own state, holding it in a field is often easier to follow.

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

### Key points

- The last mixin in the with list runs first.

### Questions

Question: Two mixins define the same method. Which one runs, and how does the other get its turn?
Answer: The last mixin in the with list runs first. If it calls super, the call goes to the mixin before it and finally to the parent class, so changing the order can change the result.
