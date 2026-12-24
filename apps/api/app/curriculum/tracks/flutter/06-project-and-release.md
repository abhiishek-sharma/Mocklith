---
title: Project: a trip cost app, from rules to the stores
level: advanced
---

## Trip app step 1: rules, storage and model
Friends travel together. Mina pays for dinner, Omar for the taxi. At the end, who owes whom how much? You will build an app for that. It is small, but it has real rules, storage, several screens and tests.

### The rules first

- An expense has a payer, an amount and the people who share it.
- Money is counted in whole cents.
- Splitting must not lose a cent: 10.00 for three people is 3.34, 3.33 and 3.33.
- The sum of all balances is always 0.
- At the end, the app proposes as few payments as it can with a simple method.

These rules need no widget. They are plain Dart:

```dart
import 'dart:math';

class Expense {
  const Expense(this.payer, this.cents, this.sharedBy);

  final String payer;
  final int cents;
  final List<String> sharedBy;
}

Map<String, int> balances(List<Expense> expenses) {
  final result = <String, int>{};
  void change(String name, int cents) {
    result[name] = (result[name] ?? 0) + cents;
  }

  for (final expense in expenses) {
    change(expense.payer, expense.cents);
    final count = expense.sharedBy.length;
    final share = expense.cents ~/ count;
    final rest = expense.cents % count;
    for (final (index, name) in expense.sharedBy.indexed) {
      change(name, -(share + (index < rest ? 1 : 0)));
    }
  }
  return result;
}

List<(String, String, int)> settle(Map<String, int> balances) {
  final open = Map.of(balances);
  final payments = <(String, String, int)>[];
  while (open.isNotEmpty) {
    final names = open.keys.toList()
      ..sort((a, b) => open[a]!.compareTo(open[b]!));
    final from = names.first;
    final to = names.last;
    final cents = min(-open[from]!, open[to]!);
    if (cents <= 0) break;
    open[from] = open[from]! + cents;
    open[to] = open[to]! - cents;
    payments.add((from, to, cents));
  }
  return payments;
}

void main() {
  final state = balances(const [
    Expense('Mina', 1000, ['Mina', 'Omar', 'Lena']),
    Expense('Omar', 300, ['Omar', 'Lena']),
  ]);
  print(state);
  for (final (from, to, cents) in settle(state)) {
    print('$from pays $to $cents');
  }
}
```

Output:
```text
{Mina: 666, Omar: -183, Lena: -483}
Lena pays Mina 483
Omar pays Mina 183
```

Follow the first expense. Mina paid 1000, and her own share is 334, because she is first in the list and gets the extra cent. So she is owed 666. The others are at minus 333 each. Then Omar pays 300 for two.

`settle` always lets the person with the largest debt pay the one who is owed the most. After each payment, at least one of the two is at 0. So for `n` people, there are at most `n - 1` payments. This is not always the smallest possible number, but finding that is a much harder problem, and nobody would notice the difference.

Good tests here are properties: the balances of any list of expenses add up to 0, and after all payments every balance is 0.

### Storage

A trip is one small document, so a JSON file is enough. The repository hides that from the rest:

```dart
abstract interface class TripRepository {
  Future<Trip> load();
  Future<void> save(Trip trip);
}

class FileTripRepository implements TripRepository {
  FileTripRepository(this.file);
  final File file;

  @override
  Future<Trip> load() async {
    if (!await file.exists()) return const Trip.empty();
    final text = await file.readAsString();
    return Trip.fromJson(jsonDecode(text) as Map<String, dynamic>);
  }

  @override
  Future<void> save(Trip trip) async {
    final draft = File('${file.path}.tmp');
    await draft.writeAsString(jsonEncode(trip), flush: true);
    await draft.rename(file.path);
  }
}
```

`Trip` holds the names and the expenses. It cannot be changed, and it has `fromJson`, `toJson` and `copyWith`, as in the Dart course. A damaged file throws an error. The app then shows a message and does not overwrite it.

### The model

```dart
class TripModel extends ChangeNotifier {
  TripModel(this._repository);

  final TripRepository _repository;
  Trip? _trip;
  String? _message;

  Trip? get trip => _trip;
  String? get message => _message;
  List<(String, String, int)> get payments =>
      settle(balances(_trip?.expenses ?? const []));

  Future<void> load() async {
    try {
      _trip = await _repository.load();
      _message = null;
    } on Exception {
      _message = 'Your trip could not be read.';
    }
    notifyListeners();
  }

  Future<void> add(Expense expense) async {
    final before = _trip;
    if (before == null || expense.cents <= 0 || expense.sharedBy.isEmpty) return;
    await _change(before, before.withExpense(expense));
  }

  Future<void> _change(Trip before, Trip next) async {
    _trip = next;
    _message = null;
    notifyListeners();
    try {
      await _repository.save(next);
    } on Exception {
      _trip = before;
      _message = 'The change could not be saved.';
      notifyListeners();
    }
  }
}
```

The screen shows the change at once, and it goes back if saving fails. `payments` is calculated from the expenses each time and never stored, so it cannot be out of date. An expense shared by nobody would divide by zero, therefore `add` refuses it. While `_trip` is `null`, nothing can be saved, which protects a file that could not be read.

### Exercise

Two quick changes could be saved at the same time, and the older one might finish last. How do you make sure that the newest state wins?

### Solution

```dart
class SaveQueue {
  SaveQueue(this.write);

  final Future<void> Function(String text) write;
  Future<void> _last = Future.value();

  Future<void> save(String text) {
    return _last = _last.catchError((_) {}).then((_) => write(text));
  }
}

Future<void> main() async {
  final written = <String>[];
  final queue = SaveQueue((text) async {
    final wait = text == 'first' ? 20 : 1;
    await Future.delayed(Duration(milliseconds: wait));
    written.add(text);
  });
  await Future.wait([queue.save('first'), queue.save('second')]);
  print(written);
}
```

Output:
```text
[first, second]
```

Each save waits for the one before, so the last request is also written last. `catchError` makes sure that one failure does not stop all later saves. The caller still gets the error of its own save.

### Key points

- Put the rules into plain functions, and test properties such as "the sum is 0".
- Split money in whole cents and hand out the rest.
- Calculate what follows from other data instead of storing it.
- Save one after the other, and never overwrite a file that could not be read.

### Questions

Question: How do you split 10 euros among three people without losing a cent?
Answer: Work in cents. The share is 1000 divided by 3 without the rest, 333, and the remainder of 1 is given to the first person. The parts then add up to exactly 1000.

Question: Why are the payments not stored in the model?
Answer: They follow from the expenses. If they were stored, every change would have to update both, and one day they would differ. The calculation is fast enough to run when it is needed.

Question: How do you prevent that two saves overwrite each other in the wrong order?
Answer: Put them in a queue: each save starts only after the previous one has ended, for example by chaining futures. Then the newest state is written last.

## Trip app step 2: screens and widget tests
The model is ready and tested. Now the screens: a list of expenses, a form to add one, and the proposed payments. Each stays small, because it only shows what the model knows.

### Starting the app

```dart
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final folder = await getApplicationDocumentsDirectory();
  final model = TripModel(FileTripRepository(File('${folder.path}/trip.json')));
  unawaited(model.load());
  runApp(TripApp(model: model));
}

class TripApp extends StatelessWidget {
  const TripApp({super.key, required this.model});
  final TripModel model;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Trip costs',
      theme: ThemeData(colorSchemeSeed: Colors.indigo),
      darkTheme: ThemeData(
        colorSchemeSeed: Colors.indigo,
        brightness: Brightness.dark,
      ),
      home: TripScreen(model: model),
    );
  }
}
```

The real file is created only here. `model.load()` runs without waiting, so the first frame comes at once with a spinner. `load` handles its own errors, therefore `unawaited` is fine. With three screens and one model, passing it through constructors is enough. No package is needed.

### The main screen

```dart
class TripScreen extends StatelessWidget {
  const TripScreen({super.key, required this.model});
  final TripModel model;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: model,
      builder: (context, child) {
        final trip = model.trip;
        final message = model.message;
        return Scaffold(
          appBar: AppBar(title: const Text('Trip costs')),
          floatingActionButton: trip == null
              ? null
              : FloatingActionButton(
                  tooltip: 'Add expense',
                  onPressed: () => _add(context, trip),
                  child: const Icon(Icons.add),
                ),
          body: Column(
            children: [
              if (message != null) MaterialBanner(
                content: Text(message),
                actions: [
                  TextButton(onPressed: model.load, child: const Text('Reload')),
                ],
              ),
              Expanded(child: _body(trip, message)),
            ],
          ),
        );
      },
    );
  }

  Widget _body(Trip? trip, String? message) {
    if (trip == null) {
      return message == null
          ? const Center(child: CircularProgressIndicator())
          : const SizedBox.shrink();
    }
    if (trip.expenses.isEmpty) {
      return const Center(child: Text('Add the first expense'));
    }
    return TripOverview(trip: trip, payments: model.payments);
  }

  Future<void> _add(BuildContext context, Trip trip) async {
    final expense = await Navigator.of(context).push<Expense>(
      MaterialPageRoute(builder: (_) => ExpenseForm(names: trip.names)),
    );
    if (expense != null) await model.add(expense);
  }
}
```

Four states are handled: loading, failed, empty and full. The form knows nothing about the model. It returns an `Expense`, or `null` when the user goes back. This makes it easy to test and to reuse for editing.

### Two lists in one scroll view

```dart
class TripOverview extends StatelessWidget {
  const TripOverview({super.key, required this.trip, required this.payments});

  final Trip trip;
  final List<(String, String, int)> payments;

  @override
  Widget build(BuildContext context) {
    return CustomScrollView(
      slivers: [
        const SliverToBoxAdapter(child: ListHeader('To settle')),
        SliverList.list(
          children: [
            for (final (from, to, cents) in payments)
              ListTile(
                leading: const Icon(Icons.arrow_forward),
                title: Text('$from pays $to'),
                trailing: Text(formatCents(cents)),
              ),
          ],
        ),
        const SliverToBoxAdapter(child: ListHeader('Expenses')),
        SliverList.builder(
          itemCount: trip.expenses.length,
          itemBuilder: (context, index) {
            final expense = trip.expenses[index];
            return ListTile(
              title: Text(expense.payer),
              subtitle: Text('for ${expense.sharedBy.join(', ')}'),
              trailing: Text(formatCents(expense.cents)),
            );
          },
        ),
      ],
    );
  }
}
```

The payments are few, so they are built at once. The expenses may be many, so they use the builder. `formatCents` uses `intl` with the locale of the user.

### The form

The form uses `Form`, a money field with the validator from the forms lesson, a `DropdownMenu` for the payer, and a chip per person:

```dart
Wrap(
  spacing: 8,
  children: [
    for (final name in widget.names)
      FilterChip(
        label: Text(name),
        selected: _sharedBy.contains(name),
        onSelected: (isOn) => setState(() {
          isOn ? _sharedBy.add(name) : _sharedBy.remove(name);
        }),
      ),
  ],
)
```

On "Save", it checks the fields and that at least one person is chosen. Then it calls `Navigator.of(context).pop(Expense(...))`. At the start, the first person is the payer and everybody shares, because that is the most common case. Good defaults save more time than any design.

### A test of the whole flow

```dart
class MemoryTrips implements TripRepository {
  Trip trip = const Trip(names: ['Mina', 'Omar'], expenses: []);

  @override
  Future<Trip> load() async => trip;

  @override
  Future<void> save(Trip next) async => trip = next;
}

testWidgets('adds an expense and shows who pays', (tester) async {
  final trips = MemoryTrips();
  final model = TripModel(trips);
  await model.load();
  await tester.pumpWidget(TripApp(model: model));

  await tester.tap(find.byTooltip('Add expense'));
  await tester.pumpAndSettle();
  await tester.enterText(find.byType(TextFormField), '20.00');
  await tester.tap(find.text('Save'));
  await tester.pumpAndSettle();

  expect(find.text('Omar pays Mina'), findsOneWidget);
  expect(trips.trip.expenses.single.cents, 2000);
});
```

This one test covers navigation, the form, the model, the rules and the storage interface, in well under a second. Add a second one in which `save` throws, and expect the banner.

### What comes next

A trip with several currencies needs an exchange rate stored with each expense, since rates change. Sharing between phones needs a server, a user account and rules for changes that happen at the same time. Give each expense an id made on the phone now, and that step becomes much easier later.

### Exercise

Let the user delete an expense by swiping, with "Undo". Which parts do you change?

### Solution

`Expense` gets an `id`. The model gets `remove(int id)` and `restore(Expense expense, int index)`, both through `_change`, so saving and going back on failure work as before. In the list, wrap the tile in a `Dismissible` with `key: ValueKey(expense.id)`. In `onDismissed`, call `remove` and show a snack bar with the action "Undo", which calls `restore`. The id is needed, because two expenses can have the same values, and the index changes after each removal. For the test, use `await tester.drag(find.text('Mina'), const Offset(-500, 0))` and then `pumpAndSettle`.

### Key points

- Create real storage in `main`, and pass the model down.
- Handle loading, failure, empty and full on every screen.
- A form that returns a value through `pop` is independent and easy to test.
- One widget test through the whole flow protects many parts at once.

### Questions

Question: Why does the form return an Expense instead of saving it itself?
Answer: It then depends on no model and can be used for adding and editing and be tested alone. The screen that opened it decides what to do with the result, and cancelling is simply null.

Question: When is passing a model through constructors enough?
Answer: When only a few screens need it and the tree is shallow. It is explicit and checked by the compiler. With many levels or many models, provider or Riverpod saves the passing through widgets that do not use it.

Question: Which states should every data screen handle?
Answer: Loading, failed with a way to try again, empty with a hint what to do, and ready. If old data is visible while new data loads or fails, that is a fifth one.

## Release a Flutter app to the stores
`flutter run` puts a slow debug build on your phone. For the stores you need signed, optimized builds, a version plan and a way to notice problems afterwards. Most of this is the same for every app. A few points are special to Flutter.

### Versions

In `pubspec.yaml`, `version: 1.4.2+57` holds two things. `1.4.2` is what users see. `57` is the build number, which must rise with every upload to a store. A build server can set both:

```bash
flutter build appbundle --build-name=1.4.2 --build-number=57
```

### Android

Android apps are signed with a key that you create once with `keytool`. Its place and passwords stand in `android/key.properties`, and Gradle reads them. Never commit this file or the key. If you use Play App Signing, Google keeps the final key, and you hold an **upload key**, which can be replaced if it is lost.

`flutter build appbundle` makes an **app bundle** (`.aab`) for the Play Store, which sends each phone only the parts that it needs. `flutter build apk --split-per-abi` makes files that you can install directly.

The **application id**, such as `com.example.trips`, can never change after the release. Set the lowest and target system versions in the Gradle file. The store demands a recent target each year.

### iOS

`flutter build ipa` on a Mac creates the archive for App Store Connect. You need a paid developer membership, a certificate and a profile, which Xcode can manage. Open `ios/Runner.xcworkspace`, not the `.xcodeproj`, or the plugins are missing. TestFlight brings the build to testers.

In `Info.plist`, each used permission needs a sentence with the reason. A missing one makes the app stop at the moment of asking, and it is a common reason for a refused review.

### Protect and shrink

```bash
flutter build appbundle --obfuscate --split-debug-info=build/symbols
```

`--obfuscate` replaces names in the compiled code, and `--split-debug-info` moves the debug information out, which makes the app smaller. Keep the folder with the symbols for every release. Without it, crash reports show only addresses. `flutter symbolize` turns them back into names. Obfuscation makes reading harder and does not hide texts or keys.

### Release differs from debug

Test the release build itself on a real device: `flutter run --release`. Typical surprises:

- The app has no network on Android: the internet permission stood only in the debug manifest.
- A native library stops working, because the Android tool that shrinks code removed classes. It needs keep rules.
- An `assert` with an effect inside does not run any more.
- An error shows a gray area instead of the red screen. In release builds, a failed `build` is drawn in gray.

### Catch errors from users

```dart
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  FlutterError.onError = (details) {
    FlutterError.presentError(details);
    report(details.exception, details.stack);
  };
  PlatformDispatcher.instance.onError = (error, stack) {
    report(error, stack);
    return true;
  };
  runApp(const TripsApp());
}
```

The first handler gets errors from the framework, such as in `build`. The second gets those from async code that nobody caught. Services such as Crashlytics or Sentry offer a `report` function with version and device. Remove private data before you send anything.

### Automate

```yaml
name: check
on: [pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: subosito/flutter-action@v2
        with:
          channel: stable
          cache: true
      - run: flutter pub get
      - run: dart format --set-exit-if-changed .
      - run: flutter analyze
      - run: flutter test
      - run: flutter build appbundle --debug
```

A second workflow for tags builds signed releases and uploads them. The iOS part needs a Mac runner. Keys come from the secret store of the build service. Write down the Flutter version that you use, so that everyone builds with the same one.

### Roll out

Release to a small share of users first: a staged rollout on Android, a phased release on iOS. Watch crashes and reviews, then increase. An installed app cannot be taken back, so put risky features behind a flag from the server. The server must support old versions for a long time. Have a check for the lowest allowed version ready before you need it.

Compiled Dart code cannot be replaced over the air by Flutter itself. Changes to Dart code go through the stores, so plan with their review time.

### Web and desktop

`flutter build web` gives static files. The first load is larger than that of a normal web page, and search engines see little of the content. It suits tools behind a sign-in more than public pages with text. Desktop builds exist for Windows, macOS and Linux, each built on its own system.

### Exercise

After a release, users with Android phones report that all pictures and data are missing, while iPhones are fine. In debug mode, everything worked. What do you check first, and what would have found it earlier?

### Solution

The first suspect is the internet permission. Flutter's template puts it into the debug and profile manifests, because hot reload needs it. In a release, only `android/app/src/main/AndroidManifest.xml` counts, so `<uses-permission android:name="android.permission.INTERNET"/>` must stand there. If it does, look at the code shrinker and at blocked plain HTTP. It would have been found by running the release build on one phone before the upload, or by an internal test track with a few people. Add both to the list of steps for each release.

### Key points

- The build number must rise with every upload, and the application id never changes.
- Keep signing keys and debug symbols safe, and never in the repository.
- Always test the release build on a real device.
- Report framework errors and uncaught async errors, and release in steps.

### Questions

Question: What does 1.4.2+57 in the pubspec mean?
Answer: `1.4.2` is the version that users see, and `57` is the build number. Stores demand a higher build number for each upload, even when the visible version stays the same.

Question: What do obfuscate and split-debug-info do?
Answer: The first replaces names in the compiled code, so that it is harder to read. The second stores debug information in separate files and makes the app smaller. You need those files to read crash reports.

Question: An app works in debug mode but has no network in the Android release. Why?
Answer: The internet permission is probably only in the debug manifest. It must be in the main `AndroidManifest.xml`. Testing the release build on a device before the upload shows this at once.

Question: How do you learn about errors that happen on users' phones?
Answer: Set `FlutterError.onError` for framework errors and `PlatformDispatcher.instance.onError` for uncaught async errors, and send both to a crash service with version and device, without private data.
