---
title: Inside Flutter
level: advanced
---

## Widgets, elements, render objects and keys
Flutter builds thousands of widget objects per second and still runs smoothly. And sometimes a tick jumps to the wrong row after sorting. Both have the same explanation: behind your widgets, Flutter keeps two more trees.

### Three trees

| Tree | Objects | Life | Job |
|---|---|---|---|
| Widgets | your classes | very short | describe |
| Elements | made by Flutter | long | connect a widget to its place, hold the `State` |
| Render objects | made by Flutter | long | layout, painting, touches |

A widget is a small object with a few fields, so creating it costs almost nothing. The **element** is the lasting thing. It keeps the current widget, the state and the links to parent and children. The `BuildContext` that you get in `build` is the element. Not every widget has a **render object**. `Padding` and `Text` lead to one, while a `StatelessWidget` of yours only combines others.

### What happens on a rebuild

When `build` returns a new widget for a place, Flutter compares it with the old one at that place:

1. Is it the very same object, for example because it is `const`? Then stop here. Nothing below can have changed.
2. Are the **type and the key** equal? Then keep the element with its state and render object, and give it the new widget.
3. Otherwise, throw away the element with everything below, and create new ones.

This is why `const` helps, and why state survives a rebuild. It also explains a surprise:

```dart
Widget build(BuildContext context) {
  return isWide
      ? Row(children: const [Editor()])
      : const Column(children: [Editor()]);
}
```

When `isWide` changes, the type at this place changes from `Column` to `Row`. The whole branch is replaced, and the text in the editor is gone. Use a widget that stays the same type, such as `Flex(direction: ...)`, or keep the text outside.

### Why lists need keys

Children in a list are compared by position and type. Think of three rows, each with a tick in its own state. You remove the first item. Now row 1 shows the second item, but its element is the old element of row 1, with the old tick. The data moved, and the state stayed.

With a key, Flutter finds the element by the key and moves it:

```dart
ListView(
  children: [
    for (final task in tasks)
      TaskRow(key: ValueKey(task.id), task: task),
  ],
)
```

This plain program imitates the rule. `slots` are the elements, with the state they hold:

```dart
class Slot {
  Slot(this.key, this.name, {this.isTicked = false});
  final int? key;
  String name;
  bool isTicked;
}

List<Slot> update(List<Slot> old, List<(int?, String)> widgets) {
  final byKey = {for (final slot in old) if (slot.key != null) slot.key: slot};
  return [
    for (final (index, (key, name)) in widgets.indexed)
      if (key != null && byKey[key] != null)
        byKey[key]!..name = name
      else if (key == null && index < old.length)
        old[index]..name = name
      else
        Slot(key, name),
  ];
}

void show(List<Slot> slots) =>
    print([for (final s in slots) '${s.name}${s.isTicked ? ' x' : ''}']);

void main() {
  final plain = [Slot(null, 'tea', isTicked: true), Slot(null, 'rice')];
  show(update(plain, [(null, 'rice')]));
  final keyed = [Slot(1, 'tea', isTicked: true), Slot(2, 'rice')];
  show(update(keyed, [(2, 'rice')]));
}
```

Output:
```text
[rice x]
[rice]
```

Without keys, the tick of "tea" now belongs to "rice". With keys, the right state is found.

### Which key?

- `ValueKey(item.id)`: the normal choice for items with an id.
- `ObjectKey(item)`: when the object itself is the identity.
- `UniqueKey()`: never equal to another. Made in `build`, it throws the state away each time. Use it only to force a new start.
- `GlobalKey`: unique in the whole app. It gives access to the state from elsewhere, as with a `Form`, and can move a widget with its state to another parent. It costs more, so use it rarely.
- `PageStorageKey`: remembers a scroll position.

The index is a useless key, because it moves with the position. The key must be on the outermost widget of the row, the direct child of the list. Rows without any state need no keys.

### Do rebuilds cost much?

A rebuild creates widgets and compares them. Usually this is cheap. Layout and painting happen only where a render object really got new values. So "it rebuilds" is not a problem in itself. It is one when a large part is built for each frame, or when `build` does heavy work.

### Exercise

A `ReorderableListView` contains rows with a `TextField` each. After moving a row, the texts are in the wrong rows, although every row has `key: UniqueKey()` in `build`. Explain and fix it.

### Solution

`UniqueKey()` in `build` creates new keys on every build. No old element matches, so all rows start with fresh state, and typed texts are lost or appear to be mixed up when they are filled from outside again. Use `ValueKey(item.id)`, which is the same on each build. In addition, keep the text in the data or in controllers that are stored by id, because a row that scrolls away loses its state anyway.

### Key points

- Widgets are short-lived descriptions, elements hold place and state, and render objects do layout and painting.
- An element is kept if the type and the key at its place are the same.
- Without keys, state stays at the position while the data moves.
- Use `ValueKey` with an id, never the index and never `UniqueKey()` in `build`.

### Questions

Question: After sorting a list, the checkboxes belong to the wrong rows. What happens inside Flutter?
Answer: Without keys, Flutter matches rows by position and type, so each element keeps its state while the data moves. A `ValueKey` with the id of the item lets Flutter move the state with the item.

Question: What is the difference between a widget and an element?
Answer: A widget is an unchangeable description that is created anew on each build. The element is the long-lived object at one place in the tree. It holds the State, compares old and new widgets, and is the BuildContext.

Question: What exactly happens when Flutter meets a const widget on a rebuild?
Answer: It is the identical object as before, so the element stops there. The subtree below is not built or compared again, unless something in it has asked for an update itself.

Question: When do you use a GlobalKey?
Answer: To reach the state of a widget from elsewhere, for example `FormState.validate()`, or to move a widget with its state to another parent. It must be unique in the app and costs more, so a normal key or a callback is better in most cases.

## Painting, render objects and slivers
Sometimes the ready widgets are not enough: a chart, a signature field, a header that shrinks while scrolling. Then you go one level deeper. For that, you need to know how a frame is made.

### The steps of a frame

1. **Animation**: tickers give new values.
2. **Build**: outdated widgets are built again.
3. **Layout**: constraints go down, sizes come up, in one pass.
4. **Paint**: render objects record drawing commands into layers.
5. **Raster**: the engine turns these commands into pixels on the graphics chip.

Steps 1 to 4 run in Dart. The engine that does step 5 is called **Impeller** on current phones. It prepares its drawing programs in advance, which avoids stutter when something is drawn for the first time.

Each step works only on what is outdated. A changed color needs step 4 and not step 3. A changed width needs both. So animating a position with `Transform` is cheaper than animating a `width`, which moves all neighbors.

### Draw with CustomPaint

```dart
class ProgressRing extends CustomPainter {
  const ProgressRing({required this.value, required this.color});

  final double value;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final radius = (size.shortestSide - 8) / 2;
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8
      ..strokeCap = StrokeCap.round
      ..color = color.withValues(alpha: 0.2);
    canvas.drawCircle(center, radius, paint);
    paint.color = color;
    canvas.drawArc(
      Rect.fromCircle(center: center, radius: radius),
      -pi / 2,
      2 * pi * value,
      false,
      paint,
    );
  }

  @override
  bool shouldRepaint(ProgressRing old) =>
      old.value != value || old.color != color;
}
```

Use it with `CustomPaint(size: const Size.square(64), painter: ProgressRing(...))`. `size` is what the widget got from layout, so work out all positions from it. Angles are in radians, and 0 points to the right. `shouldRepaint` says whether the new painter would draw something else. If it always returns `false`, the ring never moves. If it always returns `true`, it is drawn too often.

For an animation, pass it to the painter: `super(repaint: animation)`. The painter is then drawn again on each tick without any build. Wrap a part that changes often in a `RepaintBoundary`, so that the rest around it is not drawn again.

A drawing says nothing to a screen reader. Add `Semantics` around it.

### Your own layout

For a layout that no widget offers, use `CustomMultiChildLayout`, or write a render object. A small render object for one child looks like this:

```dart
class Square extends SingleChildRenderObjectWidget {
  const Square({super.key, super.child});

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderSquare();
}

class _RenderSquare extends RenderProxyBox {
  @override
  void performLayout() {
    final side = constraints.biggest.shortestSide;
    size = constraints.constrain(Size.square(side));
    child?.layout(BoxConstraints.tight(size));
  }
}
```

`performLayout` receives the constraints, gives constraints to the child, and must set `size`. You see the rule from the first chapter in code. If the widget has values, also write `updateRenderObject`, which copies new values into the existing object. In its setters, call `markNeedsLayout()` or `markNeedsPaint()`, so that only the needed step runs. Few apps need this, but reading it once makes error messages clear.

### Slivers

A scroll view is made of **slivers**, pieces that know which part of them is visible. `ListView` and `GridView` contain one sliver each. With `CustomScrollView`, you combine several into one scrolling area:

```dart
CustomScrollView(
  slivers: [
    SliverAppBar(
      pinned: true,
      expandedHeight: 200,
      flexibleSpace: FlexibleSpaceBar(
        title: const Text('Recipes'),
        background: Image.asset('assets/kitchen.jpg', fit: BoxFit.cover),
      ),
    ),
    const SliverToBoxAdapter(child: FilterBar()),
    SliverPadding(
      padding: const EdgeInsets.all(16),
      sliver: SliverGrid.builder(
        gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
          maxCrossAxisExtent: 200,
        ),
        itemCount: popular.length,
        itemBuilder: (context, index) => RecipeTile(popular[index]),
      ),
    ),
    SliverList.builder(
      itemCount: recipes.length,
      itemBuilder: (context, index) => RecipeRow(recipes[index]),
    ),
  ],
)
```

| Sliver | Use |
|---|---|
| `SliverAppBar` | a bar that shrinks, floats or stays |
| `SliverToBoxAdapter` | one normal widget |
| `SliverList`, `SliverGrid` | rows and tiles on demand |
| `SliverPersistentHeader` | a header that sticks at the top |
| `SliverFillRemaining` | fills the rest of the screen |

This is the right answer to "a header, a grid and a long list that scroll together". All parts build only what is visible. A `ListView` with `shrinkWrap` inside another scroll view cannot do that.

A normal widget in the list of slivers gives the error "A RenderViewport expected a child of type RenderSliver". Wrap it in a `SliverToBoxAdapter`.

### Exercise

You animate a loading ring by calling `setState` 60 times per second in the parent screen, which also contains a long form. Improve it in two steps.

### Solution

First, move the ring into its own widget with its own controller, so that only this widget is built per frame and not the form. Second, skip the build altogether: give the controller to the painter with `super(repaint: controller)` and read `controller.value` in `paint`. Now each frame runs only the paint step. A `RepaintBoundary` around the ring keeps the drawing of the form untouched. Most of the gain comes from the first step.

### Key points

- A frame goes through animation, build, layout, paint and raster, and each step handles only what is outdated.
- A `CustomPainter` draws from its `size`, and `shouldRepaint` compares the inputs.
- Animate with transforms instead of sizes where you can.
- Combine several scrolling parts with slivers in one `CustomScrollView`.

### Questions

Question: What is the purpose of shouldRepaint?
Answer: It tells Flutter whether a new painter would draw something different from the old one. Compare the fields. Returning false wrongly leaves an old picture, and always returning true wastes work.

Question: What are slivers?
Answer: Parts of a scrollable area that know how much of them is visible and lay out only that. A CustomScrollView joins several of them, such as a shrinking bar, a grid and a list, in one scroll movement.

Question: Why is animating a Transform cheaper than animating width?
Answer: A new width needs a new layout of the widget and perhaps its neighbors, and then painting. A transform changes only how the finished part is drawn, so layout is skipped.

## Finding and fixing slow frames
A screen with 60 pictures per second gives you about 16 milliseconds for each, and one with 120 gives you about 8. If a frame is late, the old picture stays, and the user sees a stutter, often called **jank**. This lesson shows how to find the reason instead of guessing.

### Measure in profile mode

```bash
flutter run --profile
```

A debug build runs with checks and without full compilation, so its speed means nothing. **Profile mode** is compiled like a release and keeps the measuring tools. Use a real phone, best an older one, because a simulator uses the processor of your computer.

Open **DevTools** and its Performance page. You see a pair of bars per frame:

- The **UI** bar: your Dart code, that is build, layout and paint commands.
- The **raster** bar: the engine turning commands into pixels.

Which of the two is too long decides everything that follows.

### When the UI part is late

**Too much is built.** Turn on "Track widget builds". Move `setState` down into a small widget, use `const`, and listen to parts of a model (`select`) instead of the whole.

**Heavy work in build.** Sorting, filtering or parsing on each build. Do it once when the data changes, and store the result.

**All rows at once.** A `ListView(children: ...)`, a `Column` in a scroll view or `shrinkWrap` with many rows. Use the builder forms.

**A long calculation.** `async` does not help, since the work stays on the same thread. Move it to an isolate:

```dart
import 'dart:convert';
import 'dart:isolate';

Future<List<String>> readNames(String jsonText) {
  return Isolate.run(() {
    final rows = jsonDecode(jsonText) as List;
    return [for (final row in rows) row['name'] as String];
  });
}

Future<void> main() async {
  print(await readNames('[{"name": "Mina"}, {"name": "Omar"}]'));
}
```

Output:
```text
[Mina, Omar]
```

An isolate has its own memory, and the data for it is mostly copied. For tiny jobs, the copy costs more than the work.

**Intrinsic sizes.** `IntrinsicHeight` and `IntrinsicWidth` measure children twice. Nested, this multiplies.

### When the raster part is late

- **Saving a layer.** Effects such as `Opacity` around a large area, `ShaderMask`, `ColorFiltered` or a clip with `Clip.antiAliasWithSaveLayer` draw into an extra picture first. For a fading image, `FadeInImage` or a color with alpha is cheaper. For animated opacity, use `FadeTransition`.
- **Blur.** `BackdropFilter` over a large area is one of the most expensive effects.
- **Big images.** A photo of 4000 by 3000 pixels needs about 48 MB when decoded. Give `cacheWidth` in the size that you show.
- **Something small that changes in a big still area.** Put a `RepaintBoundary` around it. "Highlight repaints" in DevTools shows which parts are drawn. Each boundary uses memory, so do not put one everywhere.

### Memory

DevTools also shows memory. Open and close a screen ten times and compare. If the number of its state objects grows, something holds them: a listener that was not removed, a controller without `dispose`, a stream or a timer. The image cache holds decoded pictures up to a limit, which is normal.

### Start time and size

The first frame should come quickly. Load only what it needs, and start the rest afterwards. `flutter build apk --analyze-size` shows what fills the app. Common findings are pictures that are much too large, fonts with unused styles, and packages for one small function. Give Android users an **app bundle**, so that each phone downloads only its part.

### A guard against slow code

`tester.binding` in an integration test can record frame times: `await binding.traceAction(() async { ... })`. The result can be compared from build to build. A simple number in your own reports helps too: the share of frames over the limit, measured with `SchedulerBinding.instance.addTimingsCallback`.

### Exercise

A chat screen stutters while typing. The profile shows a UI part of 30 milliseconds per letter. The screen's state holds the text, calls `setState` on each letter, and `build` creates 500 messages in a `Column`. Name the fixes in the order of their effect.

### Solution

1. Replace the `Column` in the scroll view with `ListView.builder(reverse: true)`. Then about 10 messages are built instead of 500. This alone probably solves it.
2. Move the text field with its controller into a widget of its own. Typing then builds only that widget and not the list.
3. Make message rows `const` or keep them unchanged where possible, and load pictures in small sizes.

Then measure again in profile mode. Without the second look, you do not know which step helped.

### Key points

- Measure in profile mode on a real device, and look at which part is late, UI or raster.
- UI: build less, build later, move calculations to an isolate.
- Raster: avoid large opacity, blur and clips, and decode small pictures.
- Memory that grows with each visit of a screen points to a missing `dispose`.

### Questions

Question: You parse a huge JSON text in an async function and the animation still freezes. Why?
Answer: Async code runs on the same thread, and it only gives way while it waits. Parsing is pure calculation, so it blocks the thread that builds frames. Run it in an isolate.

Question: DevTools shows short UI times but long raster times. Where do you look?
Answer: At what is drawn, not at the Dart code: large blurs, opacity or clips that need an extra layer, and huge images. Reduce the area, choose a cheaper effect, or add a RepaintBoundary where a small part changes often.

Question: Why must performance not be judged in debug mode?
Answer: Debug builds run with extra checks and without full compilation to machine code, so frames can be many times slower. Profile mode is close to a release and still offers measurements.

Question: What does cacheWidth on an image do?
Answer: It decodes the picture in that width instead of its full size. A small thumbnail of a large photo then needs a fraction of the memory and time.

## Native code, plugins and the system around the app
Flutter draws the screen, but the battery level, the camera and payment belong to the phone. For these, Dart must talk to Kotlin or Swift. Most of the time, a plugin has done it already. This lesson shows how it works, so that you can choose, repair or write one.

### Platform channels

A **MethodChannel** sends a message with a name and arguments to the native side and gets an answer as a future.

```dart
import 'package:flutter/services.dart';

class Battery {
  static const _channel = MethodChannel('com.example.app/battery');

  Future<int?> level() async {
    try {
      return await _channel.invokeMethod<int>('getLevel');
    } on PlatformException catch (error) {
      debugPrint('battery: ${error.code}');
      return null;
    } on MissingPluginException {
      return null;
    }
  }
}
```

```kotlin
class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            "com.example.app/battery"
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "getLevel" -> {
                    val manager =
                        getSystemService(BATTERY_SERVICE) as BatteryManager
                    val key = BatteryManager.BATTERY_PROPERTY_CAPACITY
                    result.success(manager.getIntProperty(key))
                }
                else -> result.notImplemented()
            }
        }
    }
}
```

The name of the channel must be equal on both sides. Values such as numbers, texts, lists, maps and bytes are converted automatically. Each call must be answered exactly once, with `success`, `error` or `notImplemented`. Native handlers run on the main thread of the phone, so slow work must move away from it, and the answer must come back there.

An **EventChannel** is for values that keep coming, such as a sensor. On the Dart side, it looks like a stream.

`MissingPluginException` appears when the native part is not there: you added a plugin and only did a hot reload, the platform is not supported, or the code runs in a test.

### Safer: generated code

Names and types in a channel are plain texts, so a typing mistake shows up only at run time. The package **Pigeon** generates both sides from a small Dart description:

```dart
@HostApi()
abstract class BatteryApi {
  @async
  int getLevel();
}
```

You then implement an interface in Kotlin and Swift, and the compilers check it.

To call a C library, use `dart:ffi`. It calls the function directly, without a message, and is right for things such as image work or a database engine.

### Choosing a plugin

Look at a package before you add it: the last release, open issues, support for your platforms, the license and who maintains it. A plugin is code with the same rights as your app. Hide it behind a class of your own, such as `Battery` above. Then you can replace it in one place and use a fake in tests.

A plugin may consist of several packages: one for the app, one with the common interface, and one per platform. This is called a **federated** plugin, and it lets others add platforms.

### Native views

A map or a web page is a native view. Flutter can place it into its own picture with `AndroidView` and `UiKitView`, mostly hidden inside a plugin. It costs more than a normal widget, so do not put twenty of them into a list.

The other direction exists too: **add-to-app** puts a Flutter screen into an existing native app. Companies use it to move an old app step by step.

### Permissions

Each permission must be named in `AndroidManifest.xml` and in `Info.plist`, on iOS with a sentence that says why. The package `permission_handler` asks for it. Ask at the moment of use, and plan for a no, also for "do not ask again", where only the settings of the phone help.

### The life of the app

```dart
class _EditorScreenState extends State<EditorScreen> {
  late final AppLifecycleListener _listener = AppLifecycleListener(
    onHide: () => widget.draft.save(),
    onResume: () => widget.draft.refresh(),
  );

  @override
  void initState() {
    super.initState();
    _listener;
  }

  @override
  void dispose() {
    _listener.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => DraftEditor(draft: widget.draft);
}
```

The states are `resumed`, `inactive`, `hidden`, `paused` and `detached`. Save when the app is hidden. The system may end a paused app without a further message. The line `_listener;` in `initState` is needed, because a `late` field is created only when it is first read.

Work in the background is limited by the system. `workmanager` plans tasks, but the phone chooses the time. Push messages arrive through services of Google and Apple. The handler for messages in the background must be a top-level function, since it runs in its own isolate without your widgets.

### Exercise

After adding a camera plugin, the app reports `MissingPluginException` on your phone, and a colleague gets the same in a widget test. Give a reason and a cure for each.

### Solution

On the phone: the native part was not built in. Hot reload and hot restart only change Dart code. Stop the app and start it again. If it remains, run `flutter clean`, and check that the plugin supports the platform and that the minimum system version fits.

In the test: widget tests run without a phone, so no native side exists. Hide the camera behind a class of your own and pass a fake. If that is not possible, answer the channel in the test with `setMockMethodCallHandler`.

### Key points

- A method channel sends a named message to native code and returns a future.
- Pigeon generates typed code for both sides, and `dart:ffi` calls C directly.
- Wrap plugins in your own class, so that you can replace and fake them.
- Save when the app is hidden, because the system may end it without a message.

### Questions

Question: How does Flutter call native code?
Answer: Through platform channels: Dart sends a message with a method name and arguments, native code handles it and returns a result asynchronously. For typed code use Pigeon, and for C libraries `dart:ffi`, which calls functions directly.

Question: What causes a MissingPluginException?
Answer: No native code answers on that channel. Typical reasons are a hot reload after adding a plugin instead of a full restart, a platform that the plugin does not support, or running in a test without a fake.

Question: When do you use an EventChannel instead of a MethodChannel?
Answer: When the native side sends many values over time, such as sensor data or connection changes. Dart receives them as a stream. A MethodChannel is for one call with one answer.

Question: Why should a plugin be wrapped in your own class?
Answer: The rest of the app then depends on your small interface. You can change the plugin in one place, handle its errors in one place, and use a fake in tests where no native code exists.
