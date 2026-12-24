---
title: Building complete apps
level: intermediate
---

## App architecture that lasts
A demo app with everything in `main.dart` works. The same app with thirty screens does not: network calls in buttons, copies of the same data, and no way to test a rule without opening a screen. This lesson shows a structure that fits most apps, and when to do less.

### Layers

| Layer | Job | Example |
|---|---|---|
| View | show state, pass on taps | `OrdersScreen` |
| View model | state of one screen, reactions | `OrdersModel` |
| Repository | the one source of truth for a kind of data | `OrderRepository` |
| Service | talk to one outside thing | `OrderApi`, `OrderTable` |

Each layer knows only the one below it. The repository decides whether data comes from memory, the database or the server. The view model does not know. If two screens show orders, both use the same repository, so they never disagree.

```dart
class Order {
  const Order(this.id, this.title);
  final int id;
  final String title;
}

abstract interface class OrderSource {
  Future<List<Order>> load();
}

class OrderRepository {
  OrderRepository(this.source);

  final OrderSource source;
  List<Order>? _saved;

  Future<List<Order>> all({bool refresh = false}) async {
    if (!refresh && _saved != null) return _saved!;
    return _saved = List.unmodifiable(await source.load());
  }
}

class CountingSource implements OrderSource {
  int calls = 0;

  @override
  Future<List<Order>> load() async => [Order(++calls, 'lamp')];
}

Future<void> main() async {
  final source = CountingSource();
  final repository = OrderRepository(source);
  await repository.all();
  await repository.all();
  print(source.calls);
  print((await repository.all(refresh: true)).first.id);
}
```

Output:
```text
1
2
```

The repository answers the second call from memory. This behavior is tested here without any widget or network.

### The view model

A view model holds what the screen shows and offers methods for what the user can do. It imports no widgets and never takes a `BuildContext`. Navigation and messages are the job of the view: the model says "saved", and the view decides to close.

```dart
class OrdersModel extends ChangeNotifier {
  OrdersModel(this._repository);

  final OrderRepository _repository;
  LoadState<List<Order>> _state = const Loading();
  LoadState<List<Order>> get state => _state;
  bool _isDisposed = false;

  Future<void> load({bool refresh = false}) async {
    try {
      _set(Ready(await _repository.all(refresh: refresh)));
    } on ApiException catch (error) {
      _set(Failed(error.message));
    }
  }

  void _set(LoadState<List<Order>> next) {
    if (_isDisposed) return;
    _state = next;
    notifyListeners();
  }

  @override
  void dispose() {
    _isDisposed = true;
    super.dispose();
  }
}
```

The flag matters: the user may close the screen while the request runs, and calling `notifyListeners` after `dispose` is an error.

### Passing dependencies

`OrderRepository` receives its source instead of creating it. This is **dependency injection**. All real objects are created in one place near `main`, and the rest receives them through constructors, provider or Riverpod. The package `get_it` offers a global place to look things up. It is handy, but a class then hides what it needs, so use it at the edges only.

### Folders

```text
lib/
  main.dart
  app/            router, theme, creation of services
  features/
    orders/       orders_screen.dart  orders_model.dart  widgets/
    cart/
  data/           repositories, api, database
  domain/         plain classes and rules
  shared/         widgets used by several features
```

Sort by feature first. A change usually concerns one feature, and then you work in one folder. In a big project, features become packages of their own, and the import rules are checked by the tools.

### How much is right?

A small app does not need a class for every step. "Use cases" with one method that only calls the repository are a layer without a job. Add a layer when it takes over a decision. Good signs are: a rule is used by two screens, a screen has more than two states, or you cannot test something important.

Three rules are worth keeping even in tiny apps: no network calls in widgets, no `dynamic` beyond the API class, and no logic that can be tested only by tapping.

### Settings for several environments

Development, test and production need different servers and app names. **Flavors** on Android and schemes on iOS allow separate installs next to each other. Values come in at build time:

```bash
flutter run --flavor dev --dart-define-from-file=config/dev.json
```

```dart
const apiHost = String.fromEnvironment(
  'API_HOST',
  defaultValue: 'dev.example.com',
);
```

These values are part of the app and can be read by anyone. They are settings, not secrets.

### Exercise

A widget contains this code. Name what belongs where, and find the bug.

```dart
onPressed: () async {
  final response = await http.post(uri, body: {'total': '$total'});
  if (response.statusCode == 200) {
    Navigator.of(context).pushNamed('/thanks');
  }
}
```

### Solution

The request belongs into a service or repository, `checkout(total)`. The decision "after success, show thanks" belongs partly into a view model, which offers a method that returns success or a failure, and the navigation stays in the view. There are three bugs. Any status other than 200, also 201, does nothing, so the user gets no answer at all. The context is used after an `await` without a check of `mounted`. And nothing blocks a second tap, so a user can pay twice.

### Key points

- View, view model, repository and service each have one job and know only the layer below.
- A repository is the single source of truth for one kind of data.
- View models do not know widgets or a `BuildContext`.
- Create real objects in one place and pass them in.

### Questions

Question: What is the job of a repository?
Answer: It offers one kind of data to the app and hides where it comes from. It decides between memory, database and server, keeps the parts consistent and turns raw data into the app's own classes.

Question: Why should a view model not take a BuildContext?
Answer: It would depend on the widget tree. It could not be tested without widgets, and it could use a context that is no longer valid. The view handles navigation and messages based on the model's state or result.

Question: When is a layered structure too much?
Answer: When layers only pass calls on without deciding anything, as in a small app with two screens. Start with a view and a repository, and add a view model when a screen gets rules or several states.

## Adaptive screens, accessibility and languages
Your app runs on a small phone, on a tablet in split view, in a browser window and on a phone whose owner has set the text to double size. They should all work, without a separate app for each.

### Decide by width, not by device

Ask how much space there is, not what the device is called. A tablet can show your app in a third of its screen.

```dart
class HomeFrame extends StatelessWidget {
  const HomeFrame({
    super.key,
    required this.index,
    required this.onSelect,
    required this.child,
  });

  final int index;
  final ValueChanged<int> onSelect;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final isWide = MediaQuery.sizeOf(context).width >= 600;
    if (!isWide) {
      return Scaffold(
        body: child,
        bottomNavigationBar: NavigationBar(
          selectedIndex: index,
          onDestinationSelected: onSelect,
          destinations: const [
            NavigationDestination(icon: Icon(Icons.home), label: 'Home'),
            NavigationDestination(icon: Icon(Icons.person), label: 'Profile'),
          ],
        ),
      );
    }
    return Scaffold(
      body: Row(
        children: [
          NavigationRail(
            selectedIndex: index,
            onDestinationSelected: onSelect,
            labelType: NavigationRailLabelType.all,
            destinations: const [
              NavigationRailDestination(
                icon: Icon(Icons.home), label: Text('Home')),
              NavigationRailDestination(
                icon: Icon(Icons.person), label: Text('Profile')),
            ],
          ),
          Expanded(child: child),
        ],
      ),
    );
  }
}
```

Usual borders are 600 and 840 logical pixels. `MediaQuery.sizeOf(context)` builds the widget again only when the size changes. `MediaQuery.of(context).size` does it for every change, also when the keyboard opens. For a part of the screen, use `LayoutBuilder`, which tells the space at that place.

On wide windows, do not let text run over the whole width. `ConstrainedBox(constraints: BoxConstraints(maxWidth: 640))` inside a `Center` keeps lines readable.

### Feel at home on each system

Flutter imitates the scrolling and the page movement of each system. Some widgets have an `.adaptive` form, such as `Switch.adaptive`. The library `cupertino` has widgets in the style of iOS. Most apps use one design of their own and adapt only what users would notice: the back gesture, dialogs and scrolling. On desktop and web, also think of the mouse, the keyboard and text that can be selected (`SelectionArea`).

### Accessibility

A screen reader reads the **semantics tree**, which Flutter builds next to the widgets. Normal widgets fill it by themselves. You help in these cases:

```dart
IconButton(
  tooltip: 'Delete order',
  onPressed: delete,
  icon: const Icon(Icons.delete),
);

Image.asset('assets/pattern.png', excludeFromSemantics: true);

MergeSemantics(
  child: Row(
    children: [const Icon(Icons.star, semanticLabel: 'Rating'), Text('4.5')],
  ),
);

Semantics(
  label: 'Volume',
  value: '$volume percent',
  increasedValue: '${volume + 10} percent',
  decreasedValue: '${volume - 10} percent',
  onIncrease: louder,
  onDecrease: quieter,
  child: CustomPaint(painter: VolumePainter(volume)),
);
```

- Icons without text need a `tooltip` or a `semanticLabel`.
- Decoration should be left out, and small parts that belong together should be merged.
- Something that you draw yourself has no meaning for a screen reader until you give it one.

Large text is the most common setting of all. Do not fix heights around text, let rows wrap, and test with a text scale of 2. Touch areas should be at least 48 by 48. Text needs a contrast of at least 4.5 to 1. Do not switch off the user's text size to save your layout.

If a user has turned off animations, `MediaQuery.disableAnimationsOf(context)` is true. Then use very short or no movements.

### Several languages

Turn on the generator in `pubspec.yaml` with `generate: true`, add the packages `flutter_localizations` and `intl`, and write the texts into ARB files:

```json
{
  "greeting": "Hello, {name}",
  "@greeting": {
    "placeholders": { "name": { "type": "String" } }
  },
  "messages": "{count, plural, =0{None} =1{One message} other{{count} messages}}",
  "@messages": {
    "placeholders": { "count": { "type": "int" } }
  }
}
```

`flutter gen-l10n` creates a Dart class. You use it as `AppLocalizations.of(context)!.messages(3)`, with completion and type checks. `MaterialApp` gets its delegates and the supported languages from the same class.

Write whole sentences and never join parts, because the order of words differs. Plural forms differ too: some languages have more than two. Format dates and numbers with `intl`: `NumberFormat.currency(locale: 'de', symbol: 'EUR')`.

For languages that are read from right to left, use directional values: `EdgeInsetsDirectional.only(start: 16)` and `AlignmentDirectional.centerStart` instead of left and right. Rows mirror by themselves.

### Exercise

A row shows an icon, a title and a price. With a text scale of 2, the price breaks into two lines and the title shows one letter. Improve it.

### Solution

```dart
class PriceLine extends StatelessWidget {
  const PriceLine({super.key, required this.title, required this.price});

  final String title;
  final String price;

  @override
  Widget build(BuildContext context) {
    final isLarge = MediaQuery.textScalerOf(context).scale(14) > 20;
    final priceText = Text(price, softWrap: false);
    if (isLarge) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [Text(title), priceText],
      );
    }
    return Row(
      children: [Expanded(child: Text(title)), priceText],
    );
  }
}
```

For large text, the parts stand below each other, so each has the full width. `textScalerOf` tells how a size of 14 is scaled at the moment. A `Wrap` would be a simpler choice when the exact look matters less.

### Key points

- Choose a layout by the width that you have, not by the type of device.
- Give icons and self-drawn widgets a meaning for screen readers.
- Test with double text size and with a screen reader.
- Keep texts in ARB files as whole sentences with plural forms.

### Questions

Question: Why is MediaQuery.sizeOf better than MediaQuery.of for the width?
Answer: `sizeOf` makes the widget depend only on the size. `MediaQuery.of` makes it depend on all values, so it also rebuilds when the keyboard opens or the text scale changes.

Question: How do you make a self-drawn control accessible?
Answer: Wrap it in `Semantics` with a label, a value and actions such as increase and decrease. Then a screen reader can announce it and the user can change it. Also check the size of the touch area.

Question: Why use plural rules instead of an if for one and many?
Answer: Languages have different numbers of plural forms, some four or more. ICU plural messages let each translation define its own forms, while an `if` in code fits only languages like English.

## Animation
A page that slides, a box that grows, a heart that jumps: movement shows the user what has changed. Flutter has three levels for it. Begin with the easiest one that does the job.

### Level 1: implicit animations

Widgets with names such as `AnimatedContainer`, `AnimatedOpacity` or `AnimatedAlign` move by themselves when you give them new values.

```dart
AnimatedContainer(
  duration: const Duration(milliseconds: 250),
  curve: Curves.easeOut,
  width: isOpen ? 240 : 120,
  height: 120,
  decoration: BoxDecoration(
    color: isOpen ? Colors.teal : Colors.grey,
    borderRadius: BorderRadius.circular(isOpen ? 24 : 8),
  ),
)
```

Change `isOpen` with `setState`, and the container moves from the old values to the new ones. If the value changes again in the middle, it goes on from where it is. For a value without a ready widget, use `TweenAnimationBuilder`. To exchange one widget for another with a fade, use `AnimatedSwitcher`. It needs a different `key` for each child of the same type, or it sees no change:

```dart
AnimatedSwitcher(
  duration: const Duration(milliseconds: 200),
  child: Text('$count', key: ValueKey(count)),
)
```

### Level 2: explicit animations

If a movement repeats, runs backwards, follows a finger or has several parts, you control it yourself.

```dart
class PulsingDot extends StatefulWidget {
  const PulsingDot({super.key});

  @override
  State<PulsingDot> createState() => _PulsingDotState();
}

class _PulsingDotState extends State<PulsingDot>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 800),
  )..repeat(reverse: true);

  late final Animation<double> _scale = Tween<double>(begin: 0.8, end: 1.2)
      .animate(CurvedAnimation(parent: _controller, curve: Curves.easeInOut));

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ScaleTransition(
      scale: _scale,
      child: const Icon(Icons.circle, color: Colors.red),
    );
  }
}
```

- An **AnimationController** produces a number from 0 to 1 for each frame. `forward`, `reverse`, `repeat` and `stop` control it.
- `vsync: this` connects it to the frames of the screen. The mixin offers the needed **ticker** and also pauses it when the screen is not visible. For several controllers, use `TickerProviderStateMixin`.
- A **Tween** maps 0 to 1 onto your values, such as 0.8 to 1.2 or one color to another.
- A **curve** changes the speed over time.

This plain calculation shows how the parts work together:

```dart
double easeOut(double t) => 1 - (1 - t) * (1 - t);

double tween(double begin, double end, double t) => begin + (end - begin) * t;

void main() {
  for (final time in [0.0, 0.25, 0.5, 1.0]) {
    final width = tween(100, 300, easeOut(time));
    print('$time -> $width');
  }
}
```

Output:
```text
0.0 -> 100.0
0.25 -> 187.5
0.5 -> 250.0
1.0 -> 300.0
```

After half of the time, three quarters of the way are done. That is what "ease out" means: fast at first, slow at the end.

### Build only what moves

Do not call `setState` for each frame. Use a ready transition, such as `ScaleTransition` or `FadeTransition`, or an `AnimatedBuilder`:

```dart
AnimatedBuilder(
  animation: _controller,
  child: const ExpensiveCard(),
  builder: (context, child) => Transform.rotate(
    angle: _controller.value * 6.28,
    child: child,
  ),
)
```

The `child` is built once and handed to the builder each time, so only the rotation is new per frame.

Several movements in a row use one controller with an `Interval` for each part: `CurvedAnimation(parent: _controller, curve: const Interval(0.5, 1))` runs only in the second half.

### Level 3: between screens

`Hero(tag: photo.id, child: ...)` on two screens lets a picture fly from one to the other. The tags must be equal on both screens and unique on each one. For your own page movement, use `PageRouteBuilder` or the page transitions of your theme.

A flick with the finger feels right when the movement continues with the speed of the finger. `controller.animateWith(SpringSimulation(...))` or `fling` does that. For complex pictures made by designers, packages play files from tools such as Rive or Lottie.

### Exercise

Show a green check that grows from 0 to its size with a small bounce when `isDone` becomes true. Use the simplest level.

### Solution

```dart
class DoneCheck extends StatelessWidget {
  const DoneCheck({super.key, required this.isDone});

  final bool isDone;

  @override
  Widget build(BuildContext context) {
    return AnimatedScale(
      scale: isDone ? 1 : 0,
      duration: const Duration(milliseconds: 350),
      curve: Curves.elasticOut,
      child: const Icon(Icons.check_circle, color: Colors.green),
    );
  }
}
```

No controller and no state are needed, because the movement follows a value that the parent passes. The `elasticOut` curve goes beyond 1 for a moment, which gives the bounce.

### Key points

- Start with implicit widgets, and use a controller only for repeated, reversed or combined movements.
- A controller needs a `vsync`, and it must be disposed.
- A tween maps 0 to 1 onto your values, and a curve changes the speed.
- Use transitions or `AnimatedBuilder` with a `child`, not `setState` per frame.

### Questions

Question: What is vsync in an AnimationController?
Answer: A provider of tickers, usually the State with a mixin. The ticker calls the controller once per frame of the screen and can be muted when the widget is not visible, so no work is wasted.

Question: When do you need an explicit animation?
Answer: When the movement repeats, runs in both directions on demand, follows a gesture, or combines several parts in time. For a simple change between two states, an implicit widget is enough.

Question: AnimatedSwitcher shows the new text without a fade. Why?
Answer: The old and new child have the same type and no key, so it treats them as the same widget with new data. Give each child a key that depends on the value.

Question: Why does AnimatedBuilder have a child parameter?
Answer: The child does not depend on the animation. It is built once and passed to the builder for every frame, so a large subtree is not built again 60 times per second.

## Testing Flutter apps
You can test a Flutter app on three levels, and Flutter makes the middle one unusually cheap: widgets can be built, tapped and checked without a phone, in a few milliseconds.

### The levels

| Kind | Runs | Good for |
|---|---|---|
| Unit test | plain Dart | rules, view models, parsing |
| Widget test | a simulated screen, no device | one screen or widget with its behavior |
| Integration test | the real app on a device | a few complete flows |

Unit tests use the package `test` in the way that the Dart course explains. This lesson is about the other two.

### A widget test

```dart
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('counts up and reports the new value', (tester) async {
    final values = <int>[];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: QuantityPicker(max: 2, onChanged: values.add)),
      ),
    );

    expect(find.text('Quantity: 1'), findsOneWidget);

    await tester.tap(find.byType(TextButton));
    await tester.pump();
    expect(find.text('Quantity: 2'), findsOneWidget);

    await tester.tap(find.byType(TextButton));
    await tester.pump();
    expect(find.text('Quantity: 2'), findsOneWidget);
    expect(values, [2]);
  });
}
```

`pumpWidget` builds the widget. Wrap it in `MaterialApp`, since text and buttons need a theme and a text direction. `tap` sends a touch. Then nothing changes until you call `pump`, which builds one frame. This control is on purpose: the clock in a widget test does not run by itself.

- `pump()` builds one frame.
- `pump(const Duration(seconds: 1))` moves the time forward and builds.
- `pumpAndSettle()` repeats until no more frames are planned. With an endless animation, such as a spinner, it runs into a timeout. Then use `pump` with a duration.

### Finding widgets

| Finder | Finds by |
|---|---|
| `find.text('Save')` | exact text |
| `find.byType(FilledButton)` | widget class |
| `find.byIcon(Icons.delete)` | icon |
| `find.byTooltip('Delete')` | tooltip |
| `find.byKey(const Key('email'))` | key |
| `find.descendant(of: a, matching: b)` | inside another one |

Prefer what the user sees: text and tooltips. A test that knows the internal structure breaks with every change of the design. Matchers are `findsOneWidget`, `findsNothing` and `findsNWidgets(3)`.

### A screen with data

Give the screen a fake repository and check all its states:

```dart
class FakeOrders implements OrderSource {
  FakeOrders(this.answer);
  Future<List<Order>> Function() answer;

  @override
  Future<List<Order>> load() => answer();
}

testWidgets('offers a retry after a failure', (tester) async {
  final source = FakeOrders(() async => throw const ApiException('offline'));
  await tester.pumpWidget(testApp(OrdersScreen(source: source)));
  await tester.pumpAndSettle();
  expect(find.text('offline'), findsOneWidget);

  source.answer = () async => [const Order(1, 'Lamp')];
  await tester.tap(find.text('Try again'));
  await tester.pumpAndSettle();
  expect(find.text('Lamp'), findsOneWidget);
});
```

Real network calls do not work in widget tests: every request gets status 400. That forces you to a good structure. If `testApp` also passes a language and a text scale, one test can run in several settings.

To check the moment before the data arrives, let the fake return the future of a `Completer`, look for the spinner after `pump`, then complete it.

### Golden tests

A **golden test** compares the picture of a widget with a saved file:

```dart
await expectLater(
  find.byType(ProductCard),
  matchesGoldenFile('goldens/product_card.png'),
);
```

`flutter test --update-goldens` saves new pictures. They differ slightly between operating systems, so create and check them on one system, usually the build server. Goldens are good for a library of design parts and tiresome for whole screens that change often.

### Integration tests

The package `integration_test` runs the same kind of code in the real app on a device: `flutter test integration_test/checkout_test.dart`. Everything is real there: plugins, the speed, the database. These tests are slow, so write only a few: sign in, the main task, payment with a test server. System dialogs, such as a permission question, are outside Flutter. Tools such as Patrol can press them.

### On the build server

```bash
dart format --set-exit-if-changed .
flutter analyze
flutter test --coverage
```

These three take a few minutes and should run on every pull request.

### Exercise

Write a widget test for a sign-up form: after pressing "Sign up" with empty fields, both messages appear and `onSubmit` is not called.

### Solution

```dart
testWidgets('refuses an empty form', (tester) async {
  var calls = 0;
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: SignUpForm(onSubmit: (email, name) async => calls++),
      ),
    ),
  );

  await tester.tap(find.text('Sign up'));
  await tester.pump();

  expect(find.text('Please enter your email'), findsOneWidget);
  expect(find.text('Please enter a name'), findsOneWidget);
  expect(calls, 0);
});
```

One `pump` is enough to show the messages. A second test would fill the fields with `tester.enterText(find.byType(TextFormField).first, 'mina@example.com')` and check that `calls` is 1, even after two quick taps.

### Key points

- Widget tests run without a device and let you control the time with `pump`.
- `pumpAndSettle` waits for all animations and fails with an endless one.
- Find widgets by what the user sees, and replace data sources with fakes.
- Keep integration tests for a few complete flows on a real device.

### Questions

Question: What is the difference between pump and pumpAndSettle?
Answer: `pump` builds a single frame, with an optional step in time. `pumpAndSettle` keeps building frames until none are planned. It fails with a timeout when an animation never ends, such as a loading spinner.

Question: Why must a widget under test often be wrapped in MaterialApp?
Answer: Many widgets look upwards for a theme, a text direction, a Navigator or a media query. MaterialApp provides them. Without it, the test fails with a message about a missing ancestor.

Question: How do you test the loading state of a screen?
Answer: Give the screen a fake source that returns the future of a Completer. After one `pump`, expect the spinner. Then complete it, pump again and expect the data.

Question: What are golden tests good for, and what is their weak point?
Answer: They find unwanted changes in the look of a widget by comparing pictures. Fonts and drawing differ slightly between systems, so they must run on one platform, and every wanted change needs new pictures.
