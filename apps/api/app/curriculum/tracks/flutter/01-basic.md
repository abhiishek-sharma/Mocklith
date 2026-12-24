---
title: The basics
level: basic
---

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

### Key points

- Flutter can call build many times, for example after each state change or during an animation.

### Questions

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

### Key points

- The change was not made inside setState, so Flutter does not know it must build the widget again.

### Questions

Question: You change a field in a State object, but the number on the screen stays the same. What is missing?
Answer: The change was not made inside setState, so Flutter does not know it must build the widget again. The field has the new value, but the screen shows the old description.
