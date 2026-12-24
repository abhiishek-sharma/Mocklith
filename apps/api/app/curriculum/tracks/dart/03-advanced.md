---
title: In depth
level: advanced
---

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

### Key points

- async does not move work to another thread.

### Questions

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

### Key points

- A network request spends its time waiting, and the event loop stays free meanwhile.

### Questions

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

### Key points

- Broadcast streams do not store events for late listeners, so it never sees the earlier value.

### Questions

Question: A widget listens to a broadcast stream after the first event was sent. What does it miss, and how can you handle that?
Answer: Broadcast streams do not store events for late listeners, so it never sees the earlier value. Keep the latest value somewhere and give it to each new listener before the stream continues.
