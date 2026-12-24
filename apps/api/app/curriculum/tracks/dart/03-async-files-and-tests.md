---
title: Async code, files and tests
level: intermediate
---

## Futures, async and await
A program asks a server for a user, and the answer needs a second. If Dart simply waited, nothing else could happen in that second: no tap, no animation. So a slow operation returns at once and hands you a **Future**, an object that stands for a result that will arrive later.

### Waiting for a result

```dart
Future<String> loadUser() async {
  print('loading');
  await Future.delayed(const Duration(milliseconds: 10));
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

An `async` function always returns a future. It runs normally up to its first `await`. Then the caller goes on, as the second line shows. `await` pauses only this function, and all other code keeps running. When the result is there, the function continues.

`Future.delayed` stands for a slow request here.

### One after the other, or together?

If you `await` two independent calls in a row, their waiting times add up. Start both first, then wait. `Future.wait` does it for a list of futures of the same type. For different types, use a record:

```dart
import 'dart:async';

Future<String> loadName() async => 'Asha';
Future<int> loadAge() async => 31;

Future<void> main() async {
  final (name, age) = await (loadName(), loadAge()).wait;
  print('$name is $age');
}
```

Output:
```text
Asha is 31
```

### Errors

A future can end with an error instead of a value. `await` throws it, so a normal `try` works.

```dart
Future<int> stockOf(String item) async {
  await Future.delayed(const Duration(milliseconds: 5));
  if (item != 'tea') throw StateError('unknown item $item');
  return 12;
}

Future<void> main() async {
  for (final item in ['tea', 'lamp']) {
    try {
      print(await stockOf(item));
    } on StateError catch (error) {
      print('failed: ${error.message}');
    } finally {
      print('done with $item');
    }
  }
}
```

Output:
```text
12
done with tea
failed: unknown item lamp
done with lamp
```

The most common mistake is a **missing `await`**. `try { save(); } catch (e) { }` starts `save` and leaves the `try` at once. The error arrives later, when nobody is listening, and is reported as unhandled. Turn on the lint `unawaited_futures`, which marks such lines. If you really do not want to wait, write `unawaited(save())` and handle errors inside `save`.

> `return save();` inside a `try` has the same problem. The future leaves the function before it fails. Write `return await save();` there.

`Future.wait` throws the first error, and the other results are lost to you. If you want to keep the good ones, catch errors for each future before you put it into the list.

### Timeouts and other helpers

| Call | Meaning |
|---|---|
| `future.timeout(const Duration(seconds: 5))` | throw a `TimeoutException` if it takes longer |
| `Future.value(3)` | a future that is ready |
| `Future.error(e)` | a future that has failed |
| `Future.any([...])` | the first one to finish |
| `future.then((v) => ...)` | the older way without `await` |

A timeout stops the waiting, not the work. A future cannot be cancelled. The request goes on, and its answer is ignored. If a real stop matters, the operation must offer one, such as closing the client.

`then` and `catchError` are what `await` replaces. You still see them in older code. Do not mix both styles in one function.

### Completer

A **Completer** makes a future that you finish by hand. Use it to turn an old callback into a future.

```dart
import 'dart:async';

void oldLoad(void Function(String?) done) => done('rice');

Future<String> load() {
  final completer = Completer<String>();
  oldLoad((value) {
    if (value == null) {
      completer.completeError(StateError('no value'));
    } else {
      completer.complete(value);
    }
  });
  return completer.future;
}

Future<void> main() async => print(await load());
```

Output:
```text
rice
```

Complete it exactly once. Never means that the caller waits forever, and twice throws an error.

### Exercise

Write `retry(Future<T> Function() work, {int times = 3})`. It calls `work` until it succeeds, at most `times` times, and throws the last error. Test it with a function that fails twice.

### Solution

```dart
Future<T> retry<T>(Future<T> Function() work, {int times = 3}) async {
  for (var attempt = 1; ; attempt++) {
    try {
      return await work();
    } on Exception catch (error) {
      print('attempt $attempt: $error');
      if (attempt >= times) rethrow;
      await Future.delayed(Duration(milliseconds: 5 * attempt));
    }
  }
}

Future<void> main() async {
  var calls = 0;
  final result = await retry(() async {
    calls++;
    if (calls < 3) throw const FormatException('bad answer');
    return 'ok';
  });
  print('$result after $calls calls');
}
```

Output:
```text
attempt 1: FormatException: bad answer
attempt 2: FormatException: bad answer
ok after 3 calls
```

The function takes a function and not a future, because a future runs only once. `return await` keeps the failure inside the `try`. Only an `Exception` is retried, since a bug would fail every time.

### Key points

- An `async` function runs up to its first `await` and then lets the caller go on.
- Start independent work first and wait for it together.
- Without `await`, a `try` does not catch the error of a future.
- A timeout ends the waiting, but the work itself goes on.

### Questions

Question: Two server calls do not depend on each other. Why is it slow to await them one after the other?
Answer: The second call starts only after the first has finished, so the waiting times add up. Start both calls first and wait for them together with `Future.wait` or a record with `.wait`.

Question: Why does a try block not catch the error of an async call?
Answer: The call is probably not awaited. The function leaves the `try` before the future fails, so the error has no handler. Add `await`, also in `return await`.

Question: What does a timeout on a future do to the running request?
Answer: Nothing. It only stops waiting and throws a TimeoutException. The request continues, and its result is dropped. To stop it, the client must support cancelling or closing.

Question: When do you need a Completer?
Answer: When a result comes from a callback or event and you want to offer it as a future. You complete it once with a value or an error. If the work is already async, a normal async function is simpler.

## Streams
A future gives one result. A **stream** gives many over time: lines of a file, messages of a chat, the position of a phone. You can think of it as a list whose items arrive later.

### Making and reading a stream

```dart
Stream<int> countdown(int from) async* {
  for (var i = from; i > 0; i--) {
    await Future.delayed(const Duration(milliseconds: 5));
    yield i;
  }
}

Future<void> main() async {
  await for (final value in countdown(3)) {
    print(value);
  }
  print('start');
  final even = countdown(6).where((n) => n.isEven).map((n) => n * 10);
  print(await even.toList());
}
```

Output:
```text
3
2
1
start
[60, 40, 20]
```

`async*` marks a function that produces a stream, and `yield` sends one value. The function does not start until somebody listens. `await for` waits for each value and ends when the stream ends. Streams have the methods you know from lists: `map`, `where`, `take`, `fold`, `first`.

### Listening with a callback

`await for` blocks the rest of the function. To react to events while other things go on, call `listen`:

```dart
import 'dart:async';

Future<void> main() async {
  final controller = StreamController<String>();
  final done = Completer<void>();
  final subscription = controller.stream.listen(
    (text) => print('got $text'),
    onError: (Object error) => print('error $error'),
    onDone: done.complete,
  );
  controller.add('one');
  controller.addError('lost');
  controller.add('two');
  await controller.close();
  await done.future;
  await subscription.cancel();
  print('end');
}
```

Output:
```text
got one
error lost
got two
end
```

A **StreamController** is the sending side. An error does not end a stream, as you see here. `listen` returns a **subscription** with `pause`, `resume` and `cancel`.

Always cancel a subscription when you no longer need it, and close controllers that you made. In Flutter, that place is the `dispose` method. A forgotten subscription keeps running, keeps objects in memory, and may update a screen that is gone.

### Two kinds of streams

| Point | Single subscription | Broadcast |
|---|---|---|
| Listeners | one, once | many, any time |
| Before someone listens | events wait | events are lost |
| Fits | a file, a response | clicks, status changes |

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

The value 1 was sent before anyone listened to the broadcast stream, so it is lost. If a late listener needs the last value, keep it in a field and send it first. Many state libraries do that for you.

### Pressure

What if events come faster than you can handle them? With `await for`, a single subscription stream is paused while the body waits. A file reader then stops reading. A broadcast source, such as mouse moves, does not wait. There you must drop or combine events. For a search field, wait until the user pauses, which is called **debouncing**:

```dart
import 'dart:async';

class Debouncer {
  Debouncer(this.delay);
  final Duration delay;
  Timer? _timer;

  void run(void Function() action) {
    _timer?.cancel();
    _timer = Timer(delay, action);
  }

  void dispose() => _timer?.cancel();
}

Future<void> main() async {
  final debouncer = Debouncer(const Duration(milliseconds: 30));
  for (final text in ['t', 'te', 'tea']) {
    debouncer.run(() => print('search $text'));
  }
  await Future.delayed(const Duration(milliseconds: 80));
}
```

Output:
```text
search tea
```

Each call cancels the timer of the one before, so only the last one runs.

### Changing a stream

To write a step that can be reused, take a stream and return one with `async*`. `stream.transform` does the same with ready objects, such as `utf8.decoder` and `const LineSplitter()` for a file. `yield*` passes on all values of another stream.

### Exercise

Write `changes(Stream<T> source)`, which leaves out values that equal the one before. `1 1 2 2 1` becomes `1 2 1`.

### Solution

```dart
Stream<T> changes<T>(Stream<T> source) async* {
  var isFirst = true;
  late T last;
  await for (final value in source) {
    if (isFirst || value != last) {
      yield value;
      last = value;
      isFirst = false;
    }
  }
}

Future<void> main() async {
  final source = Stream.fromIterable([1, 1, 2, 2, 1]);
  print(await changes(source).toList());
}
```

Output:
```text
[1, 2, 1]
```

The flag `isFirst` is needed because `T` may itself be nullable, so null cannot mean "nothing yet". The standard library has the same method as `distinct()`.

### Key points

- `async*` with `yield` makes a stream, and `await for` reads it.
- A single subscription stream has one listener and keeps events until then. A broadcast stream has many and keeps nothing.
- Cancel subscriptions and close controllers.
- `await for` pauses the source. For fast events, drop or debounce.

### Questions

Question: What is the difference between a Future and a Stream?
Answer: A future ends once with one value or one error. A stream can send any number of values and errors over time and then ends.

Question: A listener joins a broadcast stream after the first event. What does it miss, and how can you handle that?
Answer: Broadcast streams do not store events, so it never sees the earlier value. Keep the latest value somewhere and give it to each new listener first.

Question: What happens if you forget to cancel a stream subscription?
Answer: The callback keeps running and keeps everything it uses in memory. In an app this leads to leaks and to updates of screens that no longer exist.

Question: How do you avoid a request for each letter in a search field?
Answer: Debounce: restart a short timer on each change and send the request only when the timer ends. Also ignore or cancel the answer to an older text.

## Packages, files and JSON
Real programs use code from others, read files and talk JSON. This lesson shows the tools for that, from the project file to typed data.

### A project

`dart create report` makes this structure:

```text
report/
  pubspec.yaml            name, versions, dependencies
  pubspec.lock            exact versions that were chosen
  analysis_options.yaml   rules for the analyzer
  bin/report.dart         the program
  lib/report.dart         code that others may import
  lib/src/                private parts
  test/report_test.dart
```

```yaml
name: report
environment:
  sdk: ^3.6.0
dependencies:
  args: ^2.5.0
dev_dependencies:
  test: ^1.25.0
  lints: ^5.0.0
```

`^2.5.0` means "2.5.0 or newer, but below 3.0.0". For versions below 1.0.0, it stops at the next minor version: `^0.4.2` allows up to, but not including, 0.5.0. `dart pub add http` adds a package, `dart pub get` loads all, `dart pub upgrade` takes newer ones within the limits, and `dart pub outdated` shows what is old. Commit `pubspec.lock` for an app, so that everybody gets the same versions.

Before you add a package, look at its last release, its open issues and its size. Each one is code that you have to trust and update.

### Imports

```dart
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:report/report.dart' show buildReport;
import 'src/helpers.dart' hide debugOnly;
```

`dart:` is the standard library, and `package:` is a package or your own `lib` folder. `as` gives a prefix against name clashes. `show` and `hide` choose names. A file in `lib` can pass on others with `export`, so users import one file and never touch `lib/src`.

### JSON to types

`jsonDecode` gives maps, lists, strings, numbers, booleans and null, all with the type `dynamic`. Turn them into your own type at once.

```dart
import 'dart:convert';

class Product {
  Product({required this.id, required this.title, this.oldPrice});

  factory Product.fromJson(Map<String, dynamic> json) {
    if (json case {'id': final int id, 'title': final String title}) {
      return Product(
        id: id,
        title: title,
        oldPrice: (json['old_price'] as num?)?.toDouble(),
      );
    }
    throw FormatException('not a product: ${jsonEncode(json)}');
  }

  final int id;
  final String title;
  final double? oldPrice;

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        if (oldPrice != null) 'old_price': oldPrice,
      };
}

void main() {
  const text = '[{"id": 1, "title": "Lamp", "old_price": 19}, {"id": 2}]';
  for (final item in jsonDecode(text) as List) {
    try {
      final product = Product.fromJson(item as Map<String, dynamic>);
      print('${product.title} ${product.oldPrice}');
      print(jsonEncode(product));
    } on FormatException catch (error) {
      print(error.message);
    }
  }
}
```

Output:
```text
Lamp 19.0
{"id":1,"title":"Lamp","old_price":19.0}
not a product: {"id":2}
```

A price of `19` arrives as an `int` and `19.5` as a `double`. `json['old_price'] as double` works in the test and fails with the first whole price. Read it as `num` and convert. `jsonEncode` calls `toJson` by itself.

For many classes, let a generator write this code: `json_serializable` with `dart run build_runner build`. It creates files with the ending `.g.dart` from your classes.

A list from JSON has the type `List<dynamic>`. A cast such as `as List<String>` fails, even if all items are strings. Use `(json['tags'] as List).cast<String>()`, or build a new list.

### Files

```dart
import 'dart:convert';
import 'dart:io';

Future<void> main() async {
  final folder = await Directory.systemTemp.createTemp('demo');
  final file = File('${folder.path}/notes.txt');
  await file.writeAsString('first\nsecond\n');
  await file.writeAsString('third\n', mode: FileMode.append);

  final lines = file
      .openRead()
      .transform(utf8.decoder)
      .transform(const LineSplitter());
  var count = 0;
  await for (final line in lines) {
    count += line.length;
  }
  print(count);

  try {
    await File('${folder.path}/missing.txt').readAsString();
  } on FileSystemException {
    print('no such file');
  }
  await folder.delete(recursive: true);
}
```

Output:
```text
16
no such file
```

`readAsString` loads the whole file. `openRead` gives a stream, so a file of several gigabytes needs little memory. `dart:io` exists on phones, desktops and servers, but not on the web. To join paths, use the package `path`, since the separator differs between systems.

Methods such as `readAsStringSync` block the whole program while they run. They are fine in a small command line tool and wrong in an app or a server.

### Web requests

```dart
import 'dart:convert';
import 'package:http/http.dart' as http;

Future<List<dynamic>> loadProducts(http.Client client) async {
  final uri = Uri.https('api.example.com', '/products', {'page': '1'});
  final response = await client
      .get(uri, headers: {'Accept': 'application/json'})
      .timeout(const Duration(seconds: 10));
  if (response.statusCode != 200) {
    throw http.ClientException('status ${response.statusCode}', uri);
  }
  return jsonDecode(response.body) as List<dynamic>;
}
```

A status such as 404 does not throw, so check it. `Uri.https` escapes special characters in the values. Pass the client in: a test can then use `MockClient` from the same package. Close a client that you created when you are done.

### Exercise

You get `{"tags": ["a", "b"], "size": 3}`, where both keys may be missing. Write a function that returns the tags as a `List<String>`, empty when missing, and throws a `FormatException` when a tag is not a string.

### Solution

```dart
import 'dart:convert';

List<String> readTags(String text) {
  final json = jsonDecode(text) as Map<String, dynamic>;
  final tags = json['tags'] ?? const <dynamic>[];
  if (tags is! List || tags.any((tag) => tag is! String)) {
    throw const FormatException('tags must be a list of text');
  }
  return List<String>.from(tags);
}

void main() {
  print(readTags('{"tags": ["a", "b"], "size": 3}'));
  print(readTags('{}'));
  try {
    readTags('{"tags": ["a", 5]}');
  } on FormatException catch (error) {
    print(error.message);
  }
}
```

Output:
```text
[a, b]
[]
tags must be a list of text
```

`List<String>.from` builds a real list of strings and would fail with a `TypeError` for a number. The check before it gives a clear message instead.

### Key points

- `pubspec.yaml` lists allowed versions, and `pubspec.lock` records the chosen ones.
- Turn JSON into typed objects at the border, and read numbers as `num`.
- Read large files as a stream, and avoid the `Sync` methods outside small tools.
- Check the status code of a response yourself, and pass the HTTP client in.

### Questions

Question: What does ^1.4.0 in a pubspec mean?
Answer: Any version from 1.4.0 up to, but not including, 2.0.0. These should have no breaking changes. The exact version in use is recorded in `pubspec.lock`.

Question: An app crashes with "int is not a subtype of double" for some prices. Why?
Answer: The JSON contains a whole number for these prices, and the code casts with `as double`. Read the value as `num` and call `toDouble()`.

Question: Why does casting jsonDecode's list to List of String fail?
Answer: The decoder creates a `List<dynamic>`, and Dart checks type arguments at run time. Use `cast<String>()` or `List<String>.from(...)`.

Question: What is the difference between readAsString and openRead?
Answer: `readAsString` loads the whole file into memory. `openRead` gives a stream of pieces, so large files can be handled with little memory.

## Testing and debugging Dart
A test calls your code with a known input and compares the result. The package `test` runs such checks in seconds. Together with the analyzer, it finds most mistakes before a user does.

### A first test

```dart
import 'package:report/price.dart';
import 'package:test/test.dart';

void main() {
  group('parseCents', () {
    test('reads euros and cents', () {
      expect(parseCents('4.50'), 450);
    });

    for (final text in ['', 'tea', '4.5', '-1.00']) {
      test('refuses "$text"', () {
        expect(() => parseCents(text), throwsA(isA<PriceException>()));
      });
    }
  });
}
```

Files end in `_test.dart` and lie in the folder `test`. `dart test` runs them all, and `dart test -n refuses` only those whose name matches. A failed `expect` shows the expected and the real value. For an error, pass a function, `() => parseCents(text)`. If you call it directly, the error is thrown before `expect` starts.

| Matcher | True when |
|---|---|
| `450`, `equals([1, 2])` | equal, lists and maps are compared by content |
| `isNull`, `isEmpty`, `isTrue` | as the name says |
| `contains('a')`, `hasLength(3)` | for texts and collections |
| `closeTo(0.3, 0.001)` | decimal numbers that are near |
| `isA<Paid>()` | the type fits |
| `throwsA(...)` | the function throws this |
| `completion(5)`, `emitsInOrder([1, 2])` | futures and streams |

`setUp` runs before each test and `tearDown` after it. Create fresh objects in `setUp`, so that no test depends on another.

### Async tests

Mark the function `async` and wait:

```dart
test('loads the user', () async {
  final service = UserService(FakeApi({'7': 'Asha'}));
  expect(await service.name('7'), 'Asha');
  await expectLater(service.name('8'), throwsA(isA<NotFound>()));
});
```

If you forget the `await`, the test ends early and passes although the check fails later. For code with timers, do not really wait. The package `fake_async` lets a test move the clock forward by an hour in no time.

### Replace what is slow

Give a class what it needs, and a test can give it something simple. This program shows the idea without a test library:

```dart
abstract interface class Mailer {
  Future<void> send(String to, String text);
}

class SignUp {
  SignUp(this.mailer);
  final Mailer mailer;

  Future<bool> register(String email) async {
    if (!email.contains('@')) return false;
    await mailer.send(email, 'Welcome');
    return true;
  }
}

class FakeMailer implements Mailer {
  final List<String> sent = [];

  @override
  Future<void> send(String to, String text) async => sent.add('$to: $text');
}

Future<void> main() async {
  final mailer = FakeMailer();
  final signUp = SignUp(mailer);
  print(await signUp.register('no address'));
  print(await signUp.register('mina@example.com'));
  print(mailer.sent);
}
```

Output:
```text
false
true
[mina@example.com: Welcome]
```

A **fake** is a small working replacement, like this one. A **mock** is made by a library, `mockito` or `mocktail`, and is told what to answer and which calls to expect. Fakes are easier to read and survive changes better. Use a mock when you must check exactly how something was called.

### The analyzer as a first test

`analysis_options.yaml` turns rules on:

```yaml
include: package:lints/recommended.yaml
analyzer:
  language:
    strict-casts: true
linter:
  rules:
    - unawaited_futures
    - cancel_subscriptions
```

`strict-casts` reports places where a `dynamic` value silently becomes a typed one, which is common in JSON code. Run `dart analyze` and `dart format --set-exit-if-changed .` on the build server together with the tests.

### Debugging

Set a breakpoint in your editor and start in debug mode. The program stops there, and you can look at variables and go on step by step. `assert(count >= 0, 'count is $count');` checks a belief while you develop. Asserts run in Flutter's debug mode and with `dart run --enable-asserts`, and they are left out of release builds.

Read a stack trace from the top: the first line with a file of yours is usually the place. Lines with `<asynchronous suspension>` mark an `await`. **Dart DevTools**, which opens in the browser, shows processor time, memory and network calls.

### Coverage

`dart test --coverage=coverage` records which lines ran. A low number shows untested parts. A high number does not prove that the checks are good. Look at the lines that are missing: often they are the error cases.

### Exercise

This class cannot be tested well. Say why, and change it.

```dart
class Shop {
  bool isOpen() => DateTime.now().hour >= 9;
}
```

### Solution

```dart
class Shop {
  Shop({DateTime Function()? now}) : _now = now ?? DateTime.now;

  final DateTime Function() _now;

  bool isOpen() => _now().hour >= 9;
}

void main() {
  bool openAt(int hour) => Shop(now: () => DateTime(2026, 5, 4, hour)).isOpen();
  print([8, 9, 23].map(openAt).toList());
}
```

Output:
```text
[false, true, true]
```

The old version read the real clock, so a test would pass in the afternoon and fail in the morning. Now the clock is a function that comes in from outside, with the real one as the default. Users of the class still write `Shop()`.

### Key points

- `dart test` runs files that end in `_test.dart`, and `expect` compares.
- Pass a function to test for an error, and always wait in async tests.
- Give classes their clock, mailer or client, so that a fake can replace them.
- The analyzer with strict rules finds mistakes before any test runs.

### Questions

Question: How do you test that a function throws?
Answer: Pass a closure: `expect(() => parse('x'), throwsA(isA<FormatException>()))`. If you call the function directly, it throws before `expect` can check anything.

Question: What is the difference between a fake and a mock?
Answer: A fake is a simple working version, such as a store in memory. A mock is generated and records calls, and the test says what it returns and which calls it expects. Fakes check results, and mocks check interactions.

Question: An async test always passes, even with a wrong expectation. What is the likely reason?
Answer: The future is not awaited, so the test ends before the check runs. Mark the test function `async` and use `await` or `expectLater` with `await`.

Question: How do you test code that depends on the current time?
Answer: Pass the clock in as a function or object. The test gives a fixed time. For timers, use a fake clock that can be moved forward without waiting.
