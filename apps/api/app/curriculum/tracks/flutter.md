---
title: Flutter
group: frameworks
summary: Build apps for many platforms in Dart with widgets, layout rules and smooth rendering.
aliases: Flutter SDK, Flutter Dart
---

# Basic

## Everything on screen is a widget
A Flutter screen is a tree of widgets written in Dart. A widget is a small, unchangeable description of a part of the screen: a text, a padding, a column. You build a screen by putting widgets inside each other. Flutter draws the pixels itself and does not use the normal buttons of the system, so the app looks nearly the same everywhere. A `StatelessWidget` has a `build` method that returns other widgets based on its inputs. Flutter may call `build` very often, so it must be fast and must not start work such as a network request. Mark widgets `const` where you can, so Flutter can reuse them.

```dart
import 'package:flutter/material.dart';

class PriceCard extends StatelessWidget {
  const PriceCard({super.key, required this.name, required this.price});

  final String name;
  final String price;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        title: Text(name),
        subtitle: const Text('In stock'),
        trailing: Text(price),
      ),
    );
  }
}
```

Question: Why should a build method never start a network request?
Answer: Flutter can call build many times, for example after each state change or during an animation. The request would then be sent again and again. Start it once, for example in initState.

## State and setState
A widget itself cannot change. If a part of the screen must remember something, use a `StatefulWidget`. It has a separate `State` object that stays alive while the widget is rebuilt. Change the fields inside `setState`, which tells Flutter to call `build` again. If you change a field without it, the value is new but the screen stays old. Create things such as a text controller once and release them in `dispose`. Without that, listeners and memory stay behind. Keep state as low in the tree as possible, so that only a small part is built again. When several screens need the same data, move it out of the widget into a shared object.

```dart
class QuantityPicker extends StatefulWidget {
  const QuantityPicker({super.key});

  @override
  State<QuantityPicker> createState() => _QuantityPickerState();
}

class _QuantityPickerState extends State<QuantityPicker> {
  int quantity = 1;

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: () => setState(() => quantity++),
      child: Text('Quantity: $quantity'),
    );
  }
}
```

Question: You change a field in a State object, but the number on the screen stays the same. What is missing?
Answer: The change was not made inside setState, so Flutter does not know it must build the widget again. The field has the new value, but the screen shows the old description.

# Intermediate

## How layout constraints work
Layout follows one rule. A parent gives its child limits for width and height, the child picks a size within them, and then the parent sets the position. A widget cannot choose any size it wants. This explains the common errors. A `Row` gives its normal children unlimited width, so a long text runs over the edge, and you see the overflow warning. Wrap the text in `Expanded`, and it gets only the space that is left.

A `ListView` wants to be as tall as possible. Inside a `Column`, which offers unlimited height, this fails with an unbounded height error. `Expanded` solves it again. Avoid `shrinkWrap: true` on long lists as a fix, because the list then has to lay out all of its rows.

```dart
Widget build(BuildContext context) {
  return Column(
    children: [
      Row(
        children: [
          const Icon(Icons.info),
          Expanded(child: Text(message)),
        ],
      ),
      Expanded(
        child: ListView.builder(
          itemCount: items.length,
          itemBuilder: (context, index) => Text(items[index]),
        ),
      ),
    ],
  );
}
```

Question: A ListView inside a Column throws an unbounded height error. Why, and how do you fix it?
Answer: The Column offers its children unlimited height, and the ListView wants to fill all the height it gets. Wrap the list in Expanded, so it receives exactly the space that is left.

## Futures, streams and the build method
`FutureBuilder` builds the screen from the state of a future: waiting, error or data. The common mistake is to create the future inside `build`. Each rebuild then starts a new request, and the screen flickers back to the loading state. Create the future once in `initState` and keep it in a field. If the input of the widget can change, create a new one in `didUpdateWidget`. For many values over time, `StreamBuilder` works the same way.

Another trap follows an `await`. The user may have left the screen while you waited. Calling `setState` or using `context` then causes an error, so check `mounted` first. Always handle the error state, or a failed request looks like endless loading.

```dart
class _ProfileState extends State<Profile> {
  late Future<User> user;

  @override
  void initState() {
    super.initState();
    user = widget.api.loadUser(widget.userId);
  }

  Future<void> save() async {
    await widget.api.save();
    if (!mounted) return;
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<User>(
      future: user,
      builder: (context, snapshot) {
        if (snapshot.hasError) return const Text('Could not load');
        if (!snapshot.hasData) return const CircularProgressIndicator();
        return Text(snapshot.data!.name);
      },
    );
  }
}
```

Question: A screen with a FutureBuilder shows the loading spinner again every time the keyboard opens. Why?
Answer: The keyboard changes the free space, which can cause a rebuild, and the future is probably created in the build method. Each rebuild starts a new request. Create the future once in initState and pass the stored one.

# Advanced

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

Question: You parse a huge JSON text in an async function and the animation still freezes. Why?
Answer: Async code runs on the same thread, and it only gives way while it waits. Parsing is pure calculation, so it blocks the thread that builds frames. Run it in an isolate.
