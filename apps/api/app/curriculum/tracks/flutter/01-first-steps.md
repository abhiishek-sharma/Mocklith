---
title: First steps with Flutter
level: basic
---

## Create an app and read the first widget
You want an app for iPhone and Android. The usual way is to write it twice, in two languages, with two teams. **Flutter** lets you write it once, in Dart. It draws every pixel itself instead of using the buttons of each system, so the app looks and behaves nearly the same everywhere. The same code can also run on the web and on desktops.

This course expects that you know basic Dart: classes, named parameters, null safety and `async`.

### Set up

Install the Flutter SDK, which contains Dart, and an editor with the Flutter extension. Then:

```bash
flutter doctor
flutter create shop
cd shop
flutter run
```

`flutter doctor` lists what is missing, for example the Android tools. Android apps can be built on any system. For iPhone apps, you need a Mac with Xcode. `flutter run` starts the app on a connected phone, a simulator or in a browser.

The important parts of a project are `lib/main.dart`, where the program starts, `pubspec.yaml` with packages, pictures and fonts, `test/`, and the folders `android/` and `ios/`, which hold small native projects around your Dart code.

### The first app

```dart
import 'package:flutter/material.dart';

void main() => runApp(const ShopApp());

class ShopApp extends StatelessWidget {
  const ShopApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Shop',
      theme: ThemeData(colorSchemeSeed: Colors.teal),
      home: Scaffold(
        appBar: AppBar(title: const Text('Shop')),
        body: const Center(
          child: PriceCard(name: 'Lamp', price: '19.50 EUR'),
        ),
      ),
    );
  }
}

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

`runApp` takes the first widget and fills the screen with it. `MaterialApp` provides the theme, navigation and text direction for everything inside. `Scaffold` is the frame of one screen, with places for a top bar, a body and a floating button. `Center` puts its child in the middle.

### Everything is a widget

A **widget** is a small, unchangeable description of a part of the screen. A text is a widget, but so are a padding, a column and a theme. You build a screen by putting widgets into widgets. This gives a **widget tree**.

A `StatelessWidget` has a `build` method that turns its values into other widgets. Two rules apply to it:

- Flutter may call `build` very often, even 60 times per second during an animation. So it must be fast.
- It must have no effects. Do not start a request in it and do not change a variable.

You do not change what is on the screen. You describe the new state, and Flutter finds the difference. If the price changes, `PriceCard` is built again with another value.

`super.key` passes on an optional **key**, a name for a widget. You will need it later for lists.

### Why so many const?

`const` creates a widget at compile time, once. When Flutter meets the very same object again on the next build, it knows that nothing changed and skips this part. The analyzer tells you where `const` is possible.

### Hot reload

Change a text and save. The running app shows it within about a second and keeps its state. This is **hot reload**. New code is loaded, and all `build` methods run again. `main` and code that has already run do not run again. If you change a global variable or the start of the app, use **hot restart**, which begins from the start. After a change in native code or in `pubspec.yaml` with a new plugin, stop the app and start it again.

> A debug build is slow on purpose, with many checks. Never judge the speed of your app in debug mode.

### Exercise

Write a stateless widget `Greeting` with a name and an optional number of messages. It shows "Hello, Mina" and below it "3 new messages", or nothing below if the number is null or 0.

### Solution

```dart
class Greeting extends StatelessWidget {
  const Greeting({super.key, required this.name, this.messages});

  final String name;
  final int? messages;

  @override
  Widget build(BuildContext context) {
    final count = messages ?? 0;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text('Hello, $name'),
        if (count > 0) Text('$count new messages'),
      ],
    );
  }
}
```

The `if` inside the list adds the second text only when it is needed. There is no `else` branch with an empty widget.

### Key points

- Flutter draws its own pixels, so one code base looks the same on each system.
- A widget is an unchangeable description, and `build` turns values into widgets.
- `build` must be fast and without effects.
- Hot reload keeps the state, and hot restart begins again.

### Questions

Question: Why should a build method never start a network request?
Answer: Flutter can call build many times, for example after each state change or during an animation. The request would then be sent again and again. Start it once, for example in `initState`.

Question: What is the difference between hot reload and hot restart?
Answer: Hot reload loads the new code, keeps the state and runs the build methods again. Hot restart throws the state away and runs `main` from the start, which is needed after changes to global values or start code.

Question: What does const in front of a widget bring?
Answer: The widget is created once at compile time. When its parent is built again, Flutter sees the same object and skips it with everything below, which saves work.

Question: How does Flutter differ from tools that use the native buttons?
Answer: Flutter draws all parts itself with its own engine. The look is the same on all systems and fully under your control, but system-specific behavior must be imitated by the framework.

## Text, pictures, buttons and the theme
Most screens use the same ten widgets. This lesson goes through them. It also shows how to keep colors and text sizes in one place, so that a change of the design does not touch a hundred files.

### Text

```dart
Text(
  'Your order is on its way',
  style: Theme.of(context).textTheme.titleLarge,
  maxLines: 2,
  overflow: TextOverflow.ellipsis,
)
```

`textTheme` offers a set of styles with names such as `headlineMedium`, `titleLarge`, `bodyMedium` and `labelSmall`. Use them instead of sizes by hand. To change one detail, write `style?.copyWith(fontWeight: FontWeight.bold)`. `overflow` says what happens to text that does not fit. For several styles in one line, use `Text.rich` with `TextSpan` parts.

### Pictures and icons

```yaml
flutter:
  assets:
    - assets/images/
```

```dart
Column(
  children: [
    Image.asset('assets/images/lamp.png', height: 120, fit: BoxFit.contain),
    Image.network(
      photoUrl,
      width: 80,
      height: 80,
      cacheWidth: 240,
      fit: BoxFit.cover,
      errorBuilder: (context, error, stack) => const Icon(Icons.image),
    ),
    const Icon(Icons.favorite, color: Colors.pink),
  ],
)
```

`BoxFit.contain` shows the whole picture, and `BoxFit.cover` fills the box and cuts the rest. `cacheWidth` decodes a smaller version, which saves much memory for large photos. Always give a network picture a size, or the screen jumps when it arrives. Put versions for sharp screens into folders `2.0x/` and `3.0x/` next to the picture, and Flutter chooses.

### Buttons

| Widget | Use |
|---|---|
| `FilledButton` | the main action of a screen |
| `OutlinedButton`, `TextButton` | other actions |
| `IconButton` | an icon only, with a `tooltip` |
| `FloatingActionButton` | the one typical action, such as "new" |
| `InkWell` | makes any widget react to taps with the usual effect |
| `GestureDetector` | taps and drags without a visible effect |

```dart
FilledButton.icon(
  onPressed: isSaving ? null : save,
  icon: const Icon(Icons.check),
  label: const Text('Save'),
)
```

If `onPressed` is `null`, the button is disabled and gray. Pass the function itself, `save`, and not `save()`, which would call it during the build. The `tooltip` of an icon button is also what a screen reader says.

### Space and decoration

`Padding` adds space inside, and `SizedBox(height: 12)` makes a fixed gap. A `Container` joins several things: padding, color, border, size.

```dart
Container(
  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
  decoration: BoxDecoration(
    color: Theme.of(context).colorScheme.secondaryContainer,
    borderRadius: BorderRadius.circular(12),
  ),
  child: const Text('New'),
)
```

A `Container` may have a `color` or a `decoration`, not both, because the color belongs into the decoration then. If you need only space, use `Padding`. It says what you mean and can be `const`.

### The theme

```dart
final theme = ThemeData(
  colorScheme: ColorScheme.fromSeed(seedColor: Colors.teal),
  filledButtonTheme: FilledButtonThemeData(
    style: FilledButton.styleFrom(minimumSize: const Size(64, 48)),
  ),
);

final darkTheme = ThemeData(
  colorScheme: ColorScheme.fromSeed(
    seedColor: Colors.teal,
    brightness: Brightness.dark,
  ),
);
```

`ColorScheme.fromSeed` makes a full set of matching colors from one. The names describe a role: `primary` for main actions, `surface` for backgrounds, `error` for problems. Each has a partner that is readable on it, such as `onPrimary`. Give both themes to `MaterialApp(theme: theme, darkTheme: darkTheme)`, and the app follows the setting of the phone.

If you write `Colors.white` into a widget, it stays white in dark mode. Ask the theme instead.

### BuildContext

`Theme.of(context)` searches from the current place in the tree upwards for the nearest theme. A **BuildContext** is exactly that: the place of a widget in the tree. This explains a common error. `Scaffold.of(context)` fails with "no Scaffold found" if you use the context of the same `build` method that creates the `Scaffold`, because that context lies above it. Put the part into its own widget, or wrap it in a `Builder`.

For short messages at the bottom, use `ScaffoldMessenger.of(context).showSnackBar(...)`, which belongs to the app and works from every screen.

### Exercise

Build a `StatusChip` with a text and a `bool isError`. The colors come from the theme: the error colors for an error, otherwise the secondary ones. The corners are round.

### Solution

```dart
class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.text, this.isError = false});

  final String text;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: isError ? colors.errorContainer : colors.secondaryContainer,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
        child: Text(
          text,
          style: TextStyle(
            color: isError
                ? colors.onErrorContainer
                : colors.onSecondaryContainer,
          ),
        ),
      ),
    );
  }
}
```

Each background has its matching text color, so the chip is readable in light and dark mode. The error should also be clear from the text itself, because some people cannot tell the colors apart.

### Key points

- Take text styles and colors from the theme, by their role.
- A button with `onPressed: null` is disabled. Pass the function without brackets.
- Give network pictures a size, an error widget and a small decode size.
- A `BuildContext` is a place in the tree, and `of(context)` searches upwards from there.

### Questions

Question: What is BuildContext?
Answer: It represents the place of a widget in the tree. Methods such as `Theme.of(context)` use it to search upwards for the nearest matching ancestor.

Question: Why does Scaffold.of(context) fail in the build method that creates the Scaffold?
Answer: The context belongs to the widget above the Scaffold, and the search goes upwards, so it cannot find it. Use a child widget or a Builder, which gives a context below the Scaffold.

Question: What is the difference between Container, Padding and SizedBox?
Answer: `Padding` adds only space inside, and `SizedBox` sets only a size. A `Container` combines size, padding, decoration and more. The simple ones are clearer, and they can be const.

## State, setState and the life of a widget
A counter shows 0, and a tap should make it 1. But a widget cannot change, and Flutter throws widgets away all the time. So the number must live somewhere else: in a **State** object, which stays while the widgets come and go.

### A stateful widget

```dart
class QuantityPicker extends StatefulWidget {
  const QuantityPicker({super.key, this.max = 10, required this.onChanged});

  final int max;
  final ValueChanged<int> onChanged;

  @override
  State<QuantityPicker> createState() => _QuantityPickerState();
}

class _QuantityPickerState extends State<QuantityPicker> {
  int _quantity = 1;

  void _add() {
    if (_quantity == widget.max) return;
    setState(() => _quantity++);
    widget.onChanged(_quantity);
  }

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: _add,
      child: Text('Quantity: $_quantity'),
    );
  }
}
```

There are two classes. The widget holds the values from outside. The state holds what changes, and it reads the outside values through `widget`, such as `widget.max`.

`setState` runs your function and then marks this widget as outdated. Flutter calls `build` before the next frame. If you change the field without `setState`, the value is new, but the screen stays old. If you call `setState` during `build`, you get an error, because the picture is being made at that moment.

The parent hears about the change through a callback, `onChanged`. In Flutter, **data goes down** through constructors and **events go up** through functions.

### The life of a State

| Method | When | Use it for |
|---|---|---|
| `initState` | once, before the first build | create controllers, start loading |
| `didChangeDependencies` | after `initState`, and when an inherited value changes | work that needs `context` lookups |
| `build` | often | describe the screen |
| `didUpdateWidget` | when the parent passes a new widget | react to a changed input |
| `dispose` | once, at the end | release controllers, timers, subscriptions |

In `initState`, call `super.initState()` first. In `dispose`, call `super.dispose()` last. `initState` cannot be `async`, so call an async method from it without waiting.

```dart
class _ClockState extends State<Clock> {
  Timer? _timer;
  DateTime _now = DateTime.now();

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      setState(() => _now = DateTime.now());
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Text(TimeOfDay.fromDateTime(_now).format(context));
  }
}
```

Without `dispose`, the timer goes on after the user has left the screen. It then calls `setState` on a state that is gone, which throws an error, and the memory is never freed. The same holds for a `TextEditingController`, an `AnimationController` and a stream subscription. What you create in the state, you release in `dispose`.

### After an await

While you wait, the user may leave the screen. Check `mounted` before you use the state or its context:

```dart
Future<void> _save() async {
  setState(() => _isSaving = true);
  await widget.store.save(_text);
  if (!mounted) return;
  setState(() => _isSaving = false);
  Navigator.of(context).pop();
}
```

The analyzer warns about a `BuildContext` that is used after an `await` without this check.

### Where should the state live?

Keep state as low in the tree as possible, because `setState` builds everything below again. If two widgets need the same value, move it to their nearest common parent and pass it down. This is called **lifting state up**. A widget that does not own its value but receives it, like `Checkbox(value: ..., onChanged: ...)`, is a **controlled** widget and is easy to reuse and test.

Two kinds of state are useful to separate. State of one widget, such as "is this box open", belongs into `setState`. State of the app, such as the cart, belongs into an object outside the tree. A later chapter shows how to share it.

### A common mistake

```dart
class _EditorState extends State<Editor> {
  late String _name = widget.name;
}
```

This copies the name once. If the parent later shows another person at the same place, the state stays, and the old name too. Either read `widget.name` directly in `build`, or update the copy in `didUpdateWidget`, or give the widget a key that depends on the person: `Editor(key: ValueKey(person.id), name: person.name)`. With another key, Flutter makes a new state.

### Exercise

Write a `LikeButton` that shows a heart, filled when liked. The parent gives the first value and gets a call when it changes.

### Solution

```dart
class LikeButton extends StatefulWidget {
  const LikeButton({super.key, required this.isLiked, required this.onChanged});

  final bool isLiked;
  final ValueChanged<bool> onChanged;

  @override
  State<LikeButton> createState() => _LikeButtonState();
}

class _LikeButtonState extends State<LikeButton> {
  late bool _isLiked = widget.isLiked;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: _isLiked ? 'Remove like' : 'Like',
      icon: Icon(_isLiked ? Icons.favorite : Icons.favorite_border),
      onPressed: () {
        setState(() => _isLiked = !_isLiked);
        widget.onChanged(_isLiked);
      },
    );
  }
}
```

It works for "first value from outside". If the parent stores the likes anyway, a stateless version that only shows `isLiked` and reports the tap is better, because then the value exists only once.

### Key points

- The State object lives on while widgets are replaced.
- Change fields inside `setState`, or the screen stays old.
- What you create in `initState`, release in `dispose`.
- After an `await`, check `mounted` before you use the context or `setState`.

### Questions

Question: You change a field in a State object, but the number on the screen stays the same. What is missing?
Answer: The change was not made inside `setState`, so Flutter does not know that it must build the widget again. The field has the new value, but the screen shows the old description.

Question: What is the difference between initState and didChangeDependencies?
Answer: `initState` runs once before the first build. `didChangeDependencies` runs after it and again whenever an inherited value that the state uses changes, such as the theme or the locale. Lookups through `of(context)` belong there or in build.

Question: What does an error about setState called after dispose mean?
Answer: Code that finished later, such as a request or a timer, tried to update a state that had been removed. Cancel timers and subscriptions in `dispose`, and check `mounted` after each `await`.

Question: When is didUpdateWidget called?
Answer: When the parent is built again and passes a new widget of the same type to the same place. Compare the old and the new values there, for example to load data for a changed id.

## How layout constraints work
Every Flutter beginner meets yellow and black stripes and the message "unbounded height". Trying random widgets costs hours. One rule explains nearly all of these errors:

**Constraints go down. Sizes go up. The parent sets the position.**

### The rule step by step

1. A parent gives its child **constraints**: a smallest and a largest width, and a smallest and a largest height.
2. The child picks a size within them and tells the parent.
3. The parent decides where the child goes.

So a widget cannot have any size it wants, and it does not know where it is on the screen.

Constraints are **tight** when the smallest equals the largest: the child has no choice. They are **loose** when the smallest is 0. This little program shows how a size is worked out:

```dart
class Limits {
  const Limits(this.min, this.max);
  const Limits.tight(double size) : min = size, max = size;

  final double min;
  final double max;

  double pick(double wanted) => wanted.clamp(min, max).toDouble();
}

void main() {
  const screen = Limits.tight(400);
  const center = Limits(0, 400);
  print(screen.pick(100));
  print(center.pick(100));
  print(center.pick(900));
}
```

Output:
```text
400.0
100.0
400.0
```

This is why `runApp(Container(width: 100, height: 100, color: Colors.red))` fills the whole screen. The screen gives tight constraints, so the wish for 100 is ignored. Put the container into a `Center`. A `Center` fills the screen itself and gives loose constraints to its child, and then 100 is respected.

### Unbounded constraints

A `Column` lets its children be as high as they like: the largest height is infinite. A `Row` does the same for the width, and a scroll view for its scroll direction. This is fine for a text, which knows its height. It is a problem for a widget that wants "as much as possible".

**Case 1: a list in a column.** "Vertical viewport was given unbounded height." The `ListView` wants all the height, and the column says "infinite". Wrap it in `Expanded`, so it gets exactly what is left:

```dart
Column(
  children: [
    const Text('Orders'),
    Expanded(
      child: ListView.builder(
        itemCount: orders.length,
        itemBuilder: (context, index) => Text(orders[index]),
      ),
    ),
  ],
)
```

**Case 2: a long text in a row.** "A RenderFlex overflowed by 42 pixels on the right." The row gives the text unlimited width, so the text does not wrap and runs over the edge. `Expanded` gives it the space that is left:

```dart
Row(
  children: [
    const Icon(Icons.info),
    const SizedBox(width: 8),
    Expanded(child: Text(message)),
  ],
)
```

**Case 3: a text field in a row.** "An InputDecorator cannot have an unbounded width." The cure is the same.

### Expanded and Flexible

Both work only directly inside a `Row`, `Column` or `Flex`. The fixed children get their size first. The rest is shared by the `flex` numbers. `Expanded` must fill its part. `Flexible` may be smaller than its part.

### Widgets that change constraints

| Widget | Effect |
|---|---|
| `SizedBox(width: 80)` | asks for exactly 80, within the parent's limits |
| `ConstrainedBox` | adds limits, for example at least 48 high |
| `Center`, `Align` | makes tight constraints loose |
| `UnconstrainedBox` | removes the parent's limits, may overflow |
| `FractionallySizedBox` | a part of the space, such as half |
| `AspectRatio` | a fixed relation of width to height |
| `IntrinsicHeight` | asks the children for their natural size first, which is slow |

### The tempting wrong fix

For case 1, many answers suggest `shrinkWrap: true`. The list then measures all its rows to find its height. With 5,000 rows, all of them are built and laid out, and the advantage of the list is gone. Use it only for a few rows. If a header should scroll together with a list, use a `CustomScrollView` with slivers, which a later chapter explains.

### Asking for the space

`LayoutBuilder` tells you the constraints at a place, so you can choose a layout:

```dart
LayoutBuilder(
  builder: (context, constraints) {
    if (constraints.maxWidth < 600) return const OrderList();
    return const Row(
      children: [
        SizedBox(width: 320, child: OrderList()),
        Expanded(child: OrderDetails()),
      ],
    );
  },
)
```

### Finding mistakes

Read the error to its end. It names the widget, its constraints and its place in your code. The **Widget Inspector** in Flutter DevTools shows the constraints and the size of each widget and lets you try flex values. `debugPaintSizeEnabled = true;` draws a frame around every box.

### Exercise

A `Column` contains a title, a `Row` with two buttons that should share the width equally, and a map that should take the rest of the height. Write it.

### Solution

```dart
Column(
  crossAxisAlignment: CrossAxisAlignment.stretch,
  children: [
    const Text('Nearby shops'),
    Row(
      children: [
        Expanded(
          child: FilledButton(onPressed: search, child: const Text('Search')),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: OutlinedButton(onPressed: reset, child: const Text('Reset')),
        ),
      ],
    ),
    const Expanded(child: ShopMap()),
  ],
)
```

Both buttons have `flex` 1, so each gets half of the width without the gap. The map is the only flexible child of the column and gets all the height that is left. This works only if the column itself has a limited height, as in the body of a `Scaffold`.

### Key points

- Constraints go down, sizes go up, and the parent sets the position.
- Rows, columns and scroll views give unlimited space in one direction.
- `Expanded` turns "unlimited" into "what is left".
- Avoid `shrinkWrap` for long lists, because it lays out all rows.

### Questions

Question: A ListView inside a Column throws an unbounded height error. Why, and how do you fix it?
Answer: The Column offers its children unlimited height, and the ListView wants to fill all the height it gets. Wrap the list in `Expanded`, so it receives exactly the space that is left.

Question: Why does a Container with a width of 100 fill the whole screen?
Answer: Its parent gives tight constraints, so the only allowed size is the size of the screen. Put a `Center` or `Align` between them, which passes loose constraints on.

Question: What is the difference between Expanded and Flexible?
Answer: Both take a share of the free space in a Row or Column. A child in `Expanded` must fill its share. In `Flexible`, it may be smaller.

Question: Why is shrinkWrap a poor fix for a long list?
Answer: The list must lay out all its children to find its total height. All rows are then built at once, so it loses the benefit of building only what is visible.
