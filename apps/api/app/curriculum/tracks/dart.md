---
title: Dart
group: languages
summary: Learn the language behind Flutter, from null safety and classes to futures, streams and isolates.
aliases: Dart lang, Dart SDK, Dart 3
---

# Basic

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

Question: Why does Dart have named constructors?
Answer: A class cannot define several constructors with the same name and different parameters. Named constructors give each way of creating the object a clear name, such as Order.express.

# Intermediate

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

Question: Two mixins define the same method. Which one runs, and how does the other get its turn?
Answer: The last mixin in the with list runs first. If it calls super, the call goes to the mixin before it and finally to the parent class, so changing the order can change the result.

# Advanced

## The event loop and its two queues
Dart code in one isolate runs on a single thread with an event loop. The loop finishes the current code, then empties the microtask queue, and only then takes the next event, such as a timer, a tap or a network reply. Code after an `await` on a finished future usually continues as a microtask. Two problems follow. A long calculation blocks everything, so in Flutter the screen freezes, and adding `async` does not help because it still runs on the same thread. And microtasks that keep adding more microtasks starve the event queue, so timers and input never get a turn.

```dart
import 'dart:async';

void main() {
  Timer.run(() => print('event'));
  scheduleMicrotask(() => print('microtask one'));
  scheduleMicrotask(() => print('microtask two'));
  print('main is done');
}
```

Output:
```text
main is done
microtask one
microtask two
event
```

Question: Someone marks a heavy calculation as async, but the Flutter screen still freezes. Why?
Answer: async does not move work to another thread. The calculation still runs on the same event loop, so no drawing or input can happen until it ends. Move the work to another isolate.

## Isolates for heavy work
An isolate has its own memory and its own event loop, and isolates can run in parallel on different cores. They do not share mutable data. They send messages, and most objects are copied on the way. There are no locks and no data races on normal objects, but there is a cost to starting an isolate and copying large data. `Isolate.run` starts one, runs a function, returns the result and closes it. Use it for work that takes longer than a frame, such as parsing a big file, not for waiting on the network. Take care with closures: everything they capture is sent too, and some objects, such as an open socket, cannot be sent. Web builds do not support `dart:isolate`.

```dart
import 'dart:isolate';

int sumTo(int n) {
  var total = 0;
  for (var i = 1; i <= n; i++) {
    total += i;
  }
  return total;
}

Future<void> main() async {
  final total = await Isolate.run(() => sumTo(1000));
  print(total);
}
```

Output:
```text
500500
```

Question: Why does a slow network request not need its own isolate, while parsing a very large file might?
Answer: A network request spends its time waiting, and the event loop stays free meanwhile. Parsing keeps the processor busy and blocks the loop, so a separate isolate lets it run in parallel.

## Streams and their listeners
A `Stream` delivers many values over time. There are two kinds. A single subscription stream has one listener, holds events until someone listens, and suits data such as a file. A broadcast stream allows many listeners and suits events such as status changes, but a late listener misses what came before. Listening twice to a single subscription stream throws an error. Always cancel a subscription and close a controller when you are done, for example in the `dispose` method of a Flutter widget, or callbacks keep running and memory leaks. `await for` reads a stream in a simple loop and pauses the source while the body waits.

```dart
import 'dart:async';

Future<void> main() async {
  final updates = StreamController<int>.broadcast();
  updates.add(1);

  updates.stream.listen((value) => print('got $value'));
  updates.add(2);
  updates.add(3);
  await updates.close();

  final single = StreamController<int>();
  single.stream.listen((_) {});
  try {
    single.stream.listen((_) {});
  } on StateError {
    print('only one listener allowed');
  }
  await single.close();
}
```

Output:
```text
got 2
got 3
only one listener allowed
```

Question: A widget listens to a broadcast stream after the first event was sent. What does it miss, and how can you handle that?
Answer: Broadcast streams do not store events for late listeners, so it never sees the earlier value. Keep the latest value somewhere and give it to each new listener before the stream continues.
