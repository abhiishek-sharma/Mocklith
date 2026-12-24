---
title: Interview preparation
level: advanced
---

## Dart questions and output puzzles
Dart interviews are usually part of a Flutter interview. Expect ten quick questions about the language, then one or two pieces of code whose output you must explain. The reason counts more than the answer.

### Answers to have ready

| Topic | The core |
|---|---|
| `final`, `const`, `var` | set once, compile-time constant, changeable |
| `dynamic`, `Object?` | no checks, or any value with checks |
| null safety | `String` is never null, promotion after a check |
| `late` | the check moves to run time, or lazy with a first value |
| factory constructor | may return an existing object or a subtype |
| mixin | behavior without a parent, the last one wins |
| `extends`, `implements` | take the code, or only the promise |
| future, stream | one result, or many |
| event loop | microtasks before events |
| isolate | own memory, messages, for heavy work |
| JIT, AOT | hot reload in development, machine code for release |

Give an example with each: "I use a factory for `fromJson`, because it can check the data before it creates the object."

### Puzzle 1: closures in a loop

```dart
void main() {
  final actions = <void Function()>[];
  var shared = 0;
  for (var i = 0; i < 3; i++) {
    shared += 10;
    actions.add(() => print('$i $shared'));
  }
  for (final action in actions) {
    action();
  }
}
```

Output:
```text
0 30
1 30
2 30
```

Dart gives each round its own `i`. `shared` exists once, and the closures run after the loop. In JavaScript with `var`, `i` would be 3 everywhere, which is why this question is popular.

### Puzzle 2: lists that share

```dart
void main() {
  final grid = List.filled(2, <int>[]);
  grid[0].add(1);
  print(grid);
  final better = List.generate(2, (_) => <int>[]);
  better[0].add(1);
  print(better);
}
```

Output:
```text
[[1], [1]]
[[1], []]
```

`List.filled` puts the **same** object into each place. `List.generate` calls the function for each place and gets a new list each time.

### Puzzle 3: async order

```dart
Future<int> load() async {
  print('load');
  return 1;
}

Future<void> main() async {
  print('a');
  load().then((_) => print('then'));
  await Future.delayed(Duration.zero);
  print('b');
}
```

Output:
```text
a
load
then
b
```

`load` runs at once, although nobody waits for it. Its `then` is a microtask, and `Future.delayed` is a timer event, so "then" comes before "b".

### Puzzle 4: cascade and equality

```dart
void main() {
  final a = [3, 1, 2]..sort();
  final b = [1, 2, 3];
  print(a == b);
  print(a.toString() == b.toString());
  print(const [1, 2] == const [1, 2]);
  print({'x': 1} == {'x': 1});
  print((1, 2) == (1, 2));
}
```

Output:
```text
false
true
true
false
true
```

Lists and maps compare by identity. Two equal `const` lists are one object. Records compare by their parts. To compare lists by content, use `listEquals` from Flutter or `ListEquality` from the package `collection`.

### Puzzle 5: the order of construction

```dart
class Base {
  Base() {
    print('base body');
    show();
  }
  void show() => print('base show');
}

class Child extends Base {
  Child(int x) : value = x * 2 {
    print('child body');
  }
  final int value;

  @override
  void show() => print('child show $value');
}

void main() => Child(4);
```

Output:
```text
base body
child show 8
child body
```

First the initializer list of the child runs, so `value` is set. Then the body of the parent, then the body of the child. The parent calls the child's version of `show`, because the object is already a `Child`. Calling methods that can be overridden from a constructor is risky for this reason.

### Exercise

Write `flatten(List<dynamic> input)`, which turns `[1, [2, [3, 4]], 5]` into `[1, 2, 3, 4, 5]`. Explain how the time grows.

### Solution

```dart
Iterable<int> flatten(List<dynamic> input) sync* {
  for (final item in input) {
    if (item is List) {
      yield* flatten(item);
    } else {
      yield item as int;
    }
  }
}

void main() {
  print(flatten([1, [2, [3, 4]], 5]).toList());
}
```

Output:
```text
[1, 2, 3, 4, 5]
```

`sync*` makes a lazy iterable, and `yield*` passes on all values of another one. Each number is handed up once per level, so the time is the count of numbers times the depth. For deep nesting, a version that adds to one shared list is faster.

### Key points

- Each round of a `for` loop has its own loop variable, and outside variables are shared.
- Lists and maps compare by identity, and records compare by value.
- An `async` function starts at once, even if nobody waits.
- The parent's constructor body runs before the child's body, after the child's initializer list.

### Questions

Question: What is wrong with `List.filled(3, [])` for a grid?
Answer: All three places hold the same inner list, so a change in one row appears in all. Use `List.generate(3, (_) => [])`, which creates a new list for each place.

Question: How do you compare two lists by content?
Answer: `==` on lists checks whether they are the same object. Use `ListEquality` from the `collection` package or `listEquals` in Flutter, or keep the data in a class or record with value equality.

Question: Does an async function run if you do not await it?
Answer: Yes. It starts at once and runs up to its first `await`, and the rest runs later. You only lose the result, the order and the errors.

Question: Why is it risky to call an overridable method in a constructor?
Answer: The child's version runs before the child's constructor body. Fields that are set in that body, or `late` fields, are not ready yet, so the method may fail or see wrong values.

## Dart scenarios with full answers
The second part of an interview describes a problem from daily work. Think aloud: say what you would check, what you expect to find, and how you would prove it.

### Scenario 1: the app freezes when a list arrives

"We load 20 megabytes of JSON. The request is async, but the animation stops for a second."

The waiting is async, but `jsonDecode` is a calculation on the main isolate. I would first confirm it with a processor profile. Then I would move both steps, decoding and building the typed objects, into `Isolate.run`. If only the decoding moves, creating thousands of objects still blocks. The result of `Isolate.run` is handed over without a copy, so the way back is cheap. Next I would ask why the app needs 20 megabytes, because loading pages is better for the network and the memory too.

### Scenario 2: errors that nobody sees

"Saving sometimes fails, but there is no message and no log."

I would look for a call without `await`. `onPressed: () { save(); }` starts the work, and nobody handles the failure. I would handle errors inside the method that knows the screen, show a message, and turn on the lint `unawaited_futures`, so that the analyzer finds the other places. In addition, a global handler, such as a guarded zone, reports what still slips through. I would also search for `catch (e) {}`, which hides errors on purpose.

### Scenario 3: two requests, the wrong result

"The user types quickly, and sometimes the list shows results for an older text."

Answers can arrive in another order than the requests. The simplest cure is a counter: each search takes a number, and an answer is used only if its number is still the latest.

```dart
class Search {
  Search(this.fetch);

  final Future<List<String>> Function(String text) fetch;
  List<String> results = [];
  int _latest = 0;

  Future<void> run(String text) async {
    final ticket = ++_latest;
    final found = await fetch(text);
    if (ticket != _latest) return;
    results = found;
  }
}

Future<void> main() async {
  final search = Search((text) async {
    final wait = text == 't' ? 40 : 10;
    await Future.delayed(Duration(milliseconds: wait));
    return ['result for $text'];
  });
  await Future.wait([search.run('t'), search.run('tea')]);
  print(search.results);
}
```

Output:
```text
[result for tea]
```

The slow answer for "t" comes last and is ignored. Debouncing also saves requests, but alone it does not solve the problem, because two slow requests can still overlap.

### Scenario 4: memory grows on a server

"Our Dart server uses more memory every day until it is restarted."

Something reachable keeps growing. I would take two memory snapshots an hour apart in DevTools and compare the counts per class. Usual suspects are a static map used as a cache without a limit, subscriptions that are never cancelled for clients that left, and timers per user. The fix is a limit or an age for the cache, and a `finally` or `onDone` that cleans up. Then I would add a metric for the size of the cache and the number of open connections.

### Scenario 5: review this function

```dart
Future getUser(id) async {
  try {
    var r = await http.get(Uri.parse('https://api.example.com/u/' + id));
    return jsonDecode(r.body);
  } catch (e) {
    return null;
  }
}
```

A good review names these points, the most important first:

- Every failure becomes `null`: no network, a server error, a bug. The caller cannot react properly, and nobody learns the reason.
- The status code is not checked, so an error page is parsed as a user.
- The result is `dynamic`, so typing mistakes appear only at run time. Return a `User`.
- `id` has no type and is put into the address without escaping. Use `Uri.https` with path parts.
- There is no timeout, and the client cannot be replaced in a test.

### How to talk about a project

Have one Dart or Flutter project ready and tell it in two minutes: the problem, your part, one hard decision with its alternatives, and what you would do differently. Then expect "why" three times in a row.

### Exercise

"Design a client for a public API that allows 5 requests per second. Many parts of the app call it." Describe your design and write the core.

### Solution

One object owns the limit, and all callers go through it. It gives each call a start time that is at least 200 milliseconds after the one before.

```dart
class RateLimiter {
  RateLimiter(this.gap);

  final Duration gap;
  Future<void> _turn = Future.value();
  int started = 0;

  Future<T> run<T>(Future<T> Function() work) async {
    final myTurn = _turn;
    _turn = myTurn.then((_) => Future.delayed(gap));
    await myTurn;
    started++;
    return work();
  }
}

Future<void> main() async {
  final limiter = RateLimiter(const Duration(milliseconds: 20));
  final watch = Stopwatch()..start();
  final results = await Future.wait([
    for (var i = 1; i <= 4; i++) limiter.run(() async => i * i),
  ]);
  print(results);
  print(watch.elapsedMilliseconds >= 55);
  print(limiter.started);
}
```

Output:
```text
[1, 4, 9, 16]
true
4
```

Each call takes the current turn and puts a longer one in its place, before the first `await`, so no two calls get the same turn. The calls start in the order in which they came. In a real client, I would add a retry with a growing pause for status 429, a limit for the length of the queue, and a cache for equal requests. The test uses a short gap or a fake clock.

### Key points

- Waiting is not calculating. Only calculating needs an isolate.
- Look for a missing `await` or an empty `catch` when errors disappear.
- Answers can arrive in any order, so check that an answer still belongs to the latest request.
- In a review, name lost errors and missing checks before style.

### Questions

Question: How do you make sure that an old search result never replaces a newer one?
Answer: Give each request a number, and after the `await` compare it with the latest number. If it is older, drop the answer. Debouncing reduces requests but does not guarantee the order.

Question: Why should a data function not return null for every failure?
Answer: The caller cannot tell "no such user" from "no network" or a bug, so it can neither show a useful message nor retry, and the reason is lost. Throw typed exceptions or return a sealed result.

Question: Which part of handling a large JSON answer belongs in an isolate?
Answer: Both decoding the text and building the typed objects, because both are calculations. The request itself only waits and can stay on the main isolate.
