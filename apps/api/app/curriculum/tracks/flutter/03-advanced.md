---
title: In depth
level: advanced
---

## Widgets, elements and render objects
Flutter keeps three trees. Widgets are cheap descriptions that are thrown away often. Elements are the long-lived objects that connect a widget to its place and hold the `State`. Render objects do the layout and painting. On a rebuild, Flutter compares the new widget with the old one at the same place. If the type and the key match, the element stays and is only updated. If not, the element and its state are destroyed.

So rebuilding widgets is usually cheap, and this also explains keys. When you reorder rows of the same type without keys, the state stays at the position while the data moves. A ticked box then shows on the wrong row. Give such rows a `ValueKey` with an id from the data. A `GlobalKey` can even move state between parents, but it costs more, so use it rarely.

```dart
ListView(
  children: [
    for (final task in tasks)
      TaskRow(
        key: ValueKey(task.id),
        task: task,
      ),
  ],
)
```

### Key points

- Without keys, Flutter matches rows by position and type, so each element keeps its state while the data moves.

### Questions

Question: After sorting a list, the checkboxes belong to the wrong rows. What happens inside Flutter?
Answer: Without keys, Flutter matches rows by position and type, so each element keeps its state while the data moves. A ValueKey with the id of the item lets Flutter move the state with the item.

## Finding and fixing slow frames
Flutter works on each frame in two main steps. The UI thread runs Dart: build, layout and the list of paint commands. The raster thread turns these commands into pixels. For 60 frames per second, each frame must be ready in about 16 milliseconds. Measure in profile mode on a real phone, since debug mode is much slower. DevTools shows which step is late.

If the Dart side is late, rebuild less: split widgets, use `const` and `ListView.builder`. Heavy calculation, such as parsing a large JSON file, blocks this thread even in an `async` function. Move it to an isolate, which has its own memory. The data sent to it is normally copied, so very small tasks are not worth it. If the raster side is late, look for big images, clipping, blur and layers with opacity. `RepaintBoundary` separates a part that repaints often, but each one uses memory.

```dart
import 'dart:convert';
import 'dart:isolate';

Future<List<String>> readNames(String jsonText) {
  return Isolate.run(() {
    final rows = jsonDecode(jsonText) as List;
    return [for (final row in rows) row['name'] as String];
  });
}
```

### Key points

- Async code runs on the same thread, and it only gives way while it waits.

### Questions

Question: You parse a huge JSON text in an async function and the animation still freezes. Why?
Answer: Async code runs on the same thread, and it only gives way while it waits. Parsing is pure calculation, so it blocks the thread that builds frames. Run it in an isolate.
