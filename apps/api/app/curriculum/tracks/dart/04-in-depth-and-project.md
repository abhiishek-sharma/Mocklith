---
title: Inside Dart and a project
level: advanced
---

## The event loop and its two queues
Why does a screen freeze although the function is `async`? Why does this line print before that one? Both questions are about the **event loop**, and interviewers like them, because the answer shows whether you understand Dart or only use it.

### One thread, two queues

Your Dart code runs on a single thread. It is never interrupted in the middle of a function. Work that is due later waits in one of two queues:

- The **microtask queue** holds small follow-up work, above all the code after an `await` when its result is ready.
- The **event queue** holds events from outside: timers, taps, data from the network or a file.

The loop works like this:

1. Run the current code until it is finished.
2. Run microtasks until the microtask queue is empty.
3. Take one event from the event queue, run it, and go back to step 2.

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

The timer was set first and runs last. Microtasks always go before the next event.

### Where await fits in

```dart
Future<void> work(String name) async {
  print('$name starts');
  await null;
  print('$name goes on');
}

Future<void> main() async {
  Future(() => print('event queue'));
  final a = work('a');
  final b = work('b');
  print('both started');
  await a;
  await b;
  print('both finished');
}
```

Output:
```text
a starts
b starts
both started
a goes on
b goes on
both finished
event queue
```

An `async` function runs at once up to its first `await`. Everything after that `await` is put into a microtask, even if the value is already there. `Future(() => ...)` puts its function into the event queue, so it comes after all of this. `Future.microtask(...)` would use the microtask queue.

You do not need to know the exact order by heart for real code. If your program depends on the order of two independent futures, use `await` to say so.

### Two ways to block

**A long calculation.** While a function calculates, no event is handled. In Flutter no picture is drawn and no tap is seen. Writing `async` in front changes nothing, since the work still runs on the same thread. It must go to another isolate, which is the next lesson, or be cut into pieces.

**Endless microtasks.** If each microtask adds another one, step 2 never ends, and timers and taps never get a turn.

To cut work into pieces, give the event queue a chance now and then:

```dart
Future<int> countPrimes(int limit) async {
  var found = 0;
  for (var n = 2; n < limit; n++) {
    var isPrime = true;
    for (var d = 2; d * d <= n; d++) {
      if (n % d == 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) found++;
    if (n % 1000 == 0) await Future.delayed(Duration.zero);
  }
  return found;
}

Future<void> main() async => print(await countPrimes(5000));
```

Output:
```text
669
```

`Future.delayed(Duration.zero)` uses a timer, so it goes through the event queue, and other events run in between. `await null` would not help, because it only makes a microtask.

### No data races, but still races

Because your code is never interrupted between two awaits, you need no locks for normal variables. But at each `await`, other code may run and change them:

```dart
var balance = 100;

Future<bool> withdraw(int amount) async {
  if (balance < amount) return false;
  await Future.delayed(const Duration(milliseconds: 5));
  balance -= amount;
  return true;
}

Future<void> main() async {
  final results = await Future.wait([withdraw(80), withdraw(80)]);
  print('$results $balance');
}
```

Output:
```text
[true, true] -60
```

Both calls check before either one subtracts. Change the value before the `await`, or check again after it.

### Zones

A **zone** is a context that follows async work. Code inside it can have its own handling of errors that nobody caught. `runZonedGuarded(() => runApp(), (error, stack) => report(error, stack))` catches errors from forgotten futures in the whole program. It is a last safety net for reports, not a replacement for `try`. The test package uses zones to replace timers with fake ones.

### Exercise

Say what this prints, and why.

```dart
void main() {
  print('1');
  Future.delayed(Duration.zero, () => print('2'));
  Future.microtask(() => print('3'));
  Future.value(4).then(print);
  print('5');
}
```

### Solution

```dart
void main() {
  print('1');
  Future.delayed(Duration.zero, () => print('2'));
  Future.microtask(() => print('3'));
  Future.value(4).then(print);
  print('5');
}
```

Output:
```text
1
5
3
4
2
```

First comes the normal code: 1 and 5. Then the microtasks in their order: 3, and the `then` of a future that already has its value. The timer is an event, so 2 is last.

### Key points

- One isolate runs one piece of code at a time and never interrupts it.
- All microtasks run before the next event.
- `async` does not move work to another thread, so a long calculation still blocks.
- State can change at every `await`.

### Questions

Question: Someone marks a heavy calculation as async, but the Flutter screen still freezes. Why?
Answer: `async` does not move work to another thread. The calculation runs on the same event loop, so no drawing or input can happen until it ends. Move the work to another isolate.

Question: What runs first, a microtask or a timer with zero delay?
Answer: The microtask. The loop empties the whole microtask queue before it takes the next event, and a timer is an event.

Question: Does Dart need locks for shared variables?
Answer: Not against simultaneous access, because code in an isolate is never interrupted. But values can change during an `await`, so a check before it may be out of date, and the logic must allow for that.

Question: What does await do when the future is already complete?
Answer: The function still pauses, and the rest runs in a microtask. So code after an `await` never runs in the same step as the code before it.

## Isolates, memory and how Dart is compiled
A phone has several processor cores, but one isolate uses only one at a time. To use more, you start another **isolate**. This lesson explains how isolates work, what they cost, and what happens to your code before it runs.

### An isolate has its own memory

Threads in many languages share all objects, so they need locks. Isolates share no changeable objects. Each has its own variables and its own event loop. They only send messages. That is where the name comes from.

```dart
import 'dart:isolate';

int sumTo(int n) {
  var total = 0;
  for (var i = 1; i <= n; i++) {
    total += i;
  }
  return total;
}

var visits = 0;

Future<void> main() async {
  visits = 5;
  print(await Isolate.run(() => sumTo(1000)));
  print(await Isolate.run(() => visits));
}
```

Output:
```text
500500
0
```

`Isolate.run` starts an isolate, runs the function, sends the result back and ends it. While it calculates, the main isolate stays free. The second line shows the separation: the new isolate has its own `visits`, set to its first value.

### What can be sent

Numbers, strings, lists, maps and most objects of your classes are **copied** when you send them. Copying a large structure takes time, on the main isolate too. Objects that cannot change, such as strings, are shared without a copy. The result of `Isolate.run` is handed over without a copy, because the sender ends anyway.

Things that are tied to one isolate cannot be sent: an open socket, a file handle, a user interface object.

> A closure sends everything it captures. Inside a class, `() => parse(text)` may use `this` when `text` is a field, and then the whole object is sent, or the send fails. Copy the value into a local variable first.

### When is it worth it?

Starting an isolate is quick, but not free. Use one when a calculation takes longer than a frame, about 16 milliseconds: parsing a large JSON text, changing a picture, encrypting a file. For waiting, you need none. A network request costs no processor time while it waits.

For many small jobs, keep one isolate alive and send it messages:

```dart
import 'dart:isolate';

void worker(SendPort toMain) {
  final inbox = ReceivePort();
  toMain.send(inbox.sendPort);
  inbox.listen((message) {
    final (int number, SendPort reply) = message as (int, SendPort);
    reply.send(number * number);
  });
}

Future<int> ask(SendPort worker, int number) async {
  final answer = ReceivePort();
  worker.send((number, answer.sendPort));
  final result = await answer.first as int;
  return result;
}

Future<void> main() async {
  final fromWorker = ReceivePort();
  final isolate = await Isolate.spawn(worker, fromWorker.sendPort);
  final toWorker = await fromWorker.first as SendPort;
  print(await ask(toWorker, 7));
  print(await ask(toWorker, 12));
  isolate.kill();
}
```

Output:
```text
49
144
```

A **ReceivePort** is a mailbox, and its **SendPort** is the address that you give away. The worker first sends its own address back. An open `ReceivePort` keeps the program alive, and `first` closes it after one message. On the web, `dart:isolate` is not available. Flutter's `compute` function works on all platforms, but on the web it runs on the same thread.

### Two ways to compile

| Point | Just in time (JIT) | Ahead of time (AOT) |
|---|---|---|
| Used for | development | release |
| Start | slower | fast |
| Hot reload | yes | no |
| Output | runs in the Dart VM | machine code |

`dart compile exe bin/report.dart` makes a single file that runs without the SDK. For the web, Dart is compiled to JavaScript or to WebAssembly. The AOT compiler looks at the whole program and leaves out code that is never used, which is called **tree shaking**. That is one reason why Dart apps cannot look up a class by its name at run time, as some other languages do. Code generators fill that gap.

### Garbage collection

You never free memory by hand. The **garbage collector** has two parts. New objects go into a small area that is cleaned very often and very fast, since most objects die young. What survives moves to a larger area that is cleaned rarely, mostly while your program keeps running. This is why creating thousands of small objects per frame, as Flutter does with widgets, is fine.

Memory can still leak, if something reachable keeps an object that you no longer need: a list that only grows, a stream subscription without `cancel`, a timer, a static map used as a cache. DevTools shows which objects exist and what holds them.

`Finalizer` can run code after an object was collected, but there is no promise when. Close files and sockets yourself in a `finally`.

### Calling C code

With `dart:ffi`, Dart can call functions of a C library directly. The package `ffigen` writes the declarations from a header file. That is how databases such as SQLite are used. A long call blocks the isolate, so run it in another one.

### Exercise

A class holds a large text in the field `text` and has a method that counts words in another isolate. The code `Isolate.run(() => countWords(text))` fails with a message about an object that cannot be sent. Explain and fix it.

### Solution

```dart
import 'dart:isolate';

int countWords(String text) =>
    text.split(' ').where((word) => word.isNotEmpty).length;

class Document {
  Document(this.text);
  final String text;
  final ReceivePort port = ReceivePort();

  Future<int> words() {
    final copy = text;
    return Isolate.run(() => countWords(copy));
  }
}

Future<void> main() async {
  final document = Document('tea  and cake');
  print(await document.words());
  document.port.close();
}
```

Output:
```text
3
```

In the closure, `text` means `this.text`, so the whole document would be sent, including the port, which cannot be sent. With the local variable, the closure holds only the string.

### Key points

- Isolates have separate memory and exchange messages, so no locks are needed.
- Use `Isolate.run` for one long calculation, and never for simple waiting.
- A closure sends everything that it captures.
- Development uses JIT with hot reload, and releases use AOT machine code.

### Questions

Question: Why does a slow network request not need its own isolate, while parsing a very large file might?
Answer: A request spends its time waiting, and the event loop stays free meanwhile. Parsing keeps the processor busy and blocks the loop, so a separate isolate lets it run in parallel.

Question: How do isolates differ from threads?
Answer: Threads share memory and need locks. Isolates have their own memory and event loop and communicate by messages, which are mostly copied. There are no data races on objects, but large messages cost time.

Question: What is the difference between JIT and AOT in Dart?
Answer: JIT compiles while the program runs and allows hot reload, so it is used in development. AOT compiles to machine code before, which starts faster, runs evenly and is used for releases.

Question: How can memory leak in a language with garbage collection?
Answer: The collector frees only what cannot be reached. A forgotten subscription, a timer or a growing static list still points to objects, so they stay in memory.

## Project: a log analyzer for the command line
You will build `logstat`, a tool that reads the log file of a server and prints a summary: the number of requests, the share of errors and the slowest paths. It uses most of what you have learned: records, classes, streams, errors, tests and compiling.

```text
$ logstat access.log
requests 3, broken lines 1
errors 33.3%
/pay 900 ms
/home 55 ms
```

### Step 1: one line becomes one value

A line looks like `GET /home 200 45`. Start with the smallest piece, a function without files and without printing.

```dart
class Entry {
  const Entry(this.path, this.status, this.millis);

  final String path;
  final int status;
  final int millis;

  static Entry? tryParse(String line) {
    final parts = line.trim().split(RegExp(r'\s+'));
    if (parts.length != 4) return null;
    final status = int.tryParse(parts[2]);
    final millis = int.tryParse(parts[3]);
    if (status == null || millis == null || millis < 0) return null;
    if (status < 100 || status > 599) return null;
    return Entry(parts[1], status, millis);
  }

  bool get isError => status >= 500;
}

void main() {
  for (final line in ['GET /home 200 45', 'GET /home', 'GET / 200 fast']) {
    final entry = Entry.tryParse(line);
    print(entry == null ? 'broken' : '${entry.path} ${entry.millis}');
  }
}
```

Output:
```text
/home 45
broken
broken
```

Log files always contain broken lines. So a bad line is a normal case here, and `null` fits better than an exception. The tool counts them and shows the number. A tool that silently drops lines gives wrong results that nobody questions.

### Step 2: collect without keeping everything

A log can have millions of lines. Keep sums and not the entries.

```dart
class Stats {
  int requests = 0;
  int errors = 0;
  int broken = 0;
  final Map<String, ({int count, int total})> _byPath = {};

  void add(String path, int status, int millis) {
    requests++;
    if (status >= 500) errors++;
    final old = _byPath[path] ?? (count: 0, total: 0);
    _byPath[path] = (count: old.count + 1, total: old.total + millis);
  }

  double get errorShare => requests == 0 ? 0 : errors / requests;

  List<(String, int)> slowest(int limit) {
    final list = [
      for (final MapEntry(key: path, value: sum) in _byPath.entries)
        (path, sum.total ~/ sum.count),
    ];
    list.sort((a, b) {
      final byTime = b.$2.compareTo(a.$2);
      return byTime != 0 ? byTime : a.$1.compareTo(b.$1);
    });
    return list.take(limit).toList();
  }
}

void main() {
  final stats = Stats()
    ..add('/home', 200, 45)
    ..add('/pay', 500, 900)
    ..add('/home', 200, 65);
  print('errors ${(stats.errorShare * 100).toStringAsFixed(1)}%');
  for (final (path, millis) in stats.slowest(5)) {
    print('$path $millis ms');
  }
}
```

Output:
```text
errors 33.3%
/pay 900 ms
/home 55 ms
```

`errorShare` handles an empty log, where a division by zero would give `NaN` on the screen. The sort has a second rule, the path, so that equal times always come in the same order.

### Step 3: read the file as a stream

```dart
import 'dart:convert';
import 'dart:io';

import 'package:logstat/entry.dart';
import 'package:logstat/stats.dart';

Future<Stats> analyze(Stream<List<int>> bytes) async {
  final stats = Stats();
  final lines = bytes
      .transform(const Utf8Decoder(allowMalformed: true))
      .transform(const LineSplitter());
  await for (final line in lines) {
    if (line.trim().isEmpty) continue;
    final entry = Entry.tryParse(line);
    if (entry == null) {
      stats.broken++;
    } else {
      stats.add(entry.path, entry.status, entry.millis);
    }
  }
  return stats;
}

Future<void> main(List<String> args) async {
  if (args.length != 1) {
    stderr.writeln('usage: logstat <file>');
    exitCode = 64;
    return;
  }
  try {
    final stats = await analyze(File(args.single).openRead());
    stdout.writeln('requests ${stats.requests}, broken lines ${stats.broken}');
  } on FileSystemException catch (error) {
    stderr.writeln('cannot read ${args.single}: ${error.osError?.message}');
    exitCode = 66;
  }
}
```

`analyze` takes a stream of bytes and not a file name. So the tool can also read from standard input, `analyze(stdin)`, and a test can pass a few bytes from memory. `allowMalformed` replaces damaged characters instead of stopping at the first one.

Messages about problems go to `stderr`, so that they do not mix with the result when a user writes it into a file. Setting `exitCode` lets the program end normally and tells a script that something failed. `exit(1)` would stop at once, perhaps before all text is written.

### Step 4: test and ship

```dart
test('counts broken lines and skips empty ones', () async {
  final text = 'GET /home 200 45\n\nnonsense\n';
  final stats = await analyze(Stream.value(utf8.encode(text)));
  expect(stats.requests, 1);
  expect(stats.broken, 1);
});
```

```bash
dart analyze
dart test
dart compile exe bin/logstat.dart -o logstat
./logstat access.log
```

The compiled file starts within a few milliseconds and needs no SDK on the server. It works only on the system and processor type for which it was built.

### What to add next

Options such as `--top 10` with the package `args`. Reading compressed files with `gzip.decoder` as one more transform. A 95th percentile instead of the average, because one very slow request hides in an average.

### Exercise

Write `percentile(List<int> values, int percent)`. Sort the values and return the smallest one that is greater than or equal to the given percent of all values. For 1 to 10 and 95 the result is 10, and for 50 it is 5.

### Solution

```dart
int? percentile(List<int> values, int percent) {
  if (values.isEmpty) return null;
  final sorted = [...values]..sort();
  final rank = (percent * sorted.length / 100).ceil();
  return sorted[rank.clamp(1, sorted.length) - 1];
}

void main() {
  final times = [for (var i = 10; i >= 1; i--) i];
  print('${percentile(times, 95)} ${percentile(times, 50)}');
  print(percentile([], 95));
}
```

Output:
```text
10 5
null
```

The copy with `[...values]` protects the caller's list from being sorted. `clamp` keeps the position inside the list for 0 percent. The full list of times must be kept for this, so for huge logs, count values in groups instead.

### Key points

- Begin with small functions that neither read files nor print.
- Count broken input and show it, instead of dropping it silently.
- Work with streams and sums, so that memory stays small for large files.
- Write errors to `stderr` and set an exit code.

### Questions

Question: Why does analyze take a stream of bytes instead of a file name?
Answer: It does not need to know where the data comes from. It can read a file, standard input or a compressed source, and a test can pass bytes from memory.

Question: How would you process a log file of 50 gigabytes?
Answer: Read it as a stream, split it into lines, and update counters for each line. Only the counters stay in memory, so the memory use does not depend on the size of the file.

Question: Why is an average response time often misleading?
Answer: A few very slow requests disappear among many fast ones. Percentiles such as the 95th show what the slower users experience, so they are the usual measure.
