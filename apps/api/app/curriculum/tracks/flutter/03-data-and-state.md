---
title: Data and state
level: intermediate
---

## Futures and streams on the screen
Data arrives late, but `build` must return a widget at once. So a screen always has at least three looks: waiting, failed and ready. Flutter has two widgets that turn async data into these looks.

### FutureBuilder

```dart
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key, required this.api, required this.userId});

  final UserApi api;
  final int userId;

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late Future<User> _user = widget.api.loadUser(widget.userId);

  @override
  void didUpdateWidget(ProfileScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userId != widget.userId) _retry();
  }

  void _retry() {
    setState(() {
      _user = widget.api.loadUser(widget.userId);
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<User>(
      future: _user,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) return ErrorNote(onRetry: _retry);
        return Text(snapshot.requireData.name);
      },
    );
  }
}
```

The **snapshot** holds the current state: whether the future is done, its data and its error.

The famous mistake is to create the future inside `build`: `FutureBuilder(future: api.loadUser(id), ...)`. Each rebuild then makes a new future and sends a new request, and the screen jumps back to the spinner. A rebuild happens when the keyboard opens, when the phone is turned, or when a parent changes. Create the future once and keep it in the state. When the input changes, make a new one in `didUpdateWidget`.

In `setState`, use curly brackets here. `setState(() => _user = load())` would return the future, and `setState` refuses a function that returns one.

### Always show the failure

If you check only `hasData` and show a spinner otherwise, a failed request looks like endless loading. Handle the error, say something a person understands, and offer "Try again". Log the technical details, but do not show them.

### StreamBuilder

For values that keep coming, such as messages, `StreamBuilder` works the same way and builds for each event:

```dart
StreamBuilder<int>(
  stream: _unread,
  initialData: 0,
  builder: (context, snapshot) {
    return Badge(
      isLabelVisible: (snapshot.data ?? 0) > 0,
      label: Text('${snapshot.data}'),
      child: const Icon(Icons.mail),
    );
  },
)
```

The stream must be created outside `build` too. The widget starts listening and stops by itself, so there is no subscription to cancel. If many events arrive between two frames, some of them are never shown. So do not count events in the builder, and do not start actions such as a dialog in it. For actions, listen in `initState` and cancel in `dispose`.

### Where these widgets end

They are good for a single value on a simple screen. They become awkward when the user can also change the data, load more pages, or refresh while the old list stays visible. Then keep the state in an object of your own. A sealed class describes it well:

```dart
sealed class LoadState<T> {
  const LoadState();
}

class Loading<T> extends LoadState<T> {
  const Loading();
}

class Ready<T> extends LoadState<T> {
  const Ready(this.value, {this.isRefreshing = false});
  final T value;
  final bool isRefreshing;
}

class Failed<T> extends LoadState<T> {
  const Failed(this.message);
  final String message;
}

String describe(LoadState<List<String>> state) => switch (state) {
      Loading() => 'spinner',
      Ready(:final value) when value.isEmpty => 'empty note',
      Ready(:final value, isRefreshing: true) => '${value.length} rows, bar on top',
      Ready(:final value) => '${value.length} rows',
      Failed(:final message) => 'message: $message',
    };

void main() {
  print(describe(const Loading()));
  print(describe(const Ready([])));
  print(describe(const Ready(['tea', 'rice'], isRefreshing: true)));
  print(describe(const Failed('no network')));
}
```

Output:
```text
spinner
empty note
2 rows, bar on top
message: no network
```

The compiler makes sure that every case has a look. In a `build` method, the same `switch` returns widgets instead of texts. The next lessons show where such a state object lives.

### Exercise

A screen shows the weather for a city. It uses `FutureBuilder(future: api.weather(city), ...)` in `build`. Testers report: the spinner flashes when the keyboard opens, and once the weather of the old city appeared after switching. Explain both.

### Solution

The flashing comes from the future in `build`. Opening the keyboard changes the free space, the widget is built again, and a new request starts. The future must be kept in the state.

The second problem: after a change of the city, `FutureBuilder` gets a new future. It keeps the old data in the snapshot while the new future is waiting. If the code checks only `snapshot.hasData`, it shows the old weather under the new name. Check `connectionState` first, as in the example above, or give the builder `key: ValueKey(city)`, so that it starts empty for each city.

### Key points

- Create futures and streams outside `build`, and renew them in `didUpdateWidget`.
- Handle waiting, failure and data, and also an empty result.
- `StreamBuilder` listens and cancels by itself, but it is not a place for actions.
- A sealed class for the state makes sure that no case is forgotten.

### Questions

Question: A screen with a FutureBuilder shows the loading spinner again every time the keyboard opens. Why?
Answer: The keyboard changes the free space, which causes a rebuild, and the future is created in the build method. Each rebuild starts a new request. Create the future once in the State and pass the stored one.

Question: What does connectionState tell you in a FutureBuilder?
Answer: Whether there is no future, the future is still waiting, or it is done. Old data can still be in the snapshot while a new future waits, so check the connection state and not only `hasData`.

Question: Why should you not open a dialog in the builder of a StreamBuilder?
Answer: The builder runs during build and may run several times for one event or skip events. Actions belong in a listener that is created in `initState` and cancelled in `dispose`.

## Talking to a server
Most apps are a window to a server. The code that talks to it should live in one place, return typed objects, and turn every failure into something that the screen can handle.

### An API class

```dart
import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

class ApiException implements Exception {
  const ApiException(this.message, {this.status});
  final String message;
  final int? status;
}

class OrderApi {
  OrderApi({required this.client, required this.token});

  final http.Client client;
  final Future<String> Function() token;

  Future<List<Order>> orders({int page = 1}) async {
    final uri = Uri.https('api.example.com', '/orders', {'page': '$page'});
    final body = await _send(() async => client.get(uri, headers: await _head()));
    return [
      for (final item in body as List<dynamic>)
        Order.fromJson(item as Map<String, dynamic>),
    ];
  }

  Future<Map<String, String>> _head() async => {
        'Accept': 'application/json',
        'Authorization': 'Bearer ${await token()}',
      };

  Future<Object?> _send(Future<http.Response> Function() request) async {
    try {
      final response = await request().timeout(const Duration(seconds: 15));
      if (response.statusCode >= 200 && response.statusCode < 300) {
        return jsonDecode(utf8.decode(response.bodyBytes));
      }
      throw ApiException('The server refused', status: response.statusCode);
    } on TimeoutException {
      throw const ApiException('The server did not answer in time');
    } on http.ClientException {
      throw const ApiException('No connection');
    } on FormatException {
      throw const ApiException('The answer was not readable');
    }
  }
}
```

What each part does:

- The **client** comes from outside. A test passes a fake one, and the app reuses one client for all calls, which keeps connections open.
- `Uri.https` escapes the parameters. Joining strings breaks with a space or an `&`.
- A status such as 404 does not throw by itself, so `_send` checks it.
- Every technical error becomes one type, `ApiException`. Screens do not need to know the HTTP package.
- `utf8.decode(response.bodyBytes)` reads special letters correctly, even if the server forgot to name the encoding.

Many teams use the package `dio`. It adds **interceptors**, code that runs for each request, for example to add the token or to log, and also cancelling and upload progress. The structure stays the same.

### Typed objects

Turn JSON into your own classes right here. A screen should never write `json['ttile']`, where a typing mistake appears only at run time. For a few classes, write `fromJson` by hand. For many, let `json_serializable` generate it. The Dart course shows both.

Read numbers with `(json['price'] as num).toDouble()`, because the server sends `19` for a whole number.

A large answer, for example more than a megabyte, takes so long to decode that the animation stops. Decode it in an isolate:

```dart
Future<List<Order>> parseOrders(String text) {
  return Isolate.run(() {
    final list = jsonDecode(text) as List<dynamic>;
    return [
      for (final item in list) Order.fromJson(item as Map<String, dynamic>),
    ];
  });
}
```

On the web, use `compute` from Flutter instead, because `dart:isolate` does not exist there.

### Errors the user can act on

| Situation | What the screen offers |
|---|---|
| no connection, timeout | saved data if there is some, and "Try again" |
| 401 | refresh the token once, then sign-in |
| 403, 404 | a clear sentence, no retry |
| 422 or a refused value | the message at the field |
| 500 | "Something went wrong", try again later, report it |

Repeat a request by yourself only if repeating does no harm. Reading is safe. Sending an order is not, unless you send a unique id that the server recognizes.

### Refresh a token once

Ten requests may fail with 401 at the same moment. If each asks for a new token, nine may destroy the one before. Share the running request:

```dart
class TokenStore {
  TokenStore(this.refreshOnServer);

  final Future<String> Function() refreshOnServer;
  Future<String>? _running;

  Future<String> refresh() {
    return _running ??= refreshOnServer().whenComplete(() => _running = null);
  }
}

Future<void> main() async {
  var calls = 0;
  final store = TokenStore(() async {
    calls++;
    await Future.delayed(const Duration(milliseconds: 10));
    return 'token $calls';
  });
  print(await Future.wait([store.refresh(), store.refresh()]));
  print(await store.refresh());
}
```

Output:
```text
[token 1, token 1]
token 2
```

`??=` starts the request only if none is running. All others get the same future. Afterwards the field is empty again.

### Security

Use only HTTPS. Android and iOS block plain HTTP by default for good reason. Never put a secret key into the app, not even in a file that is loaded at the start. Anyone can unpack an app and read its texts. Keep tokens in secure storage, as the next lesson shows, and never write them to a log.

### Exercise

Write a function `userMessage(ApiException error)` that returns a text for the screen: for no status "Please check your connection.", for 404 "This was removed.", for 500 and above "We have a problem. Please try later.", and otherwise the message of the error.

### Solution

```dart
class ApiException implements Exception {
  const ApiException(this.message, {this.status});
  final String message;
  final int? status;
}

String userMessage(ApiException error) => switch (error.status) {
      null => 'Please check your connection.',
      404 => 'This was removed.',
      final code? when code >= 500 => 'We have a problem. Please try later.',
      _ => error.message,
    };

void main() {
  print(userMessage(const ApiException('No connection')));
  print(userMessage(const ApiException('x', status: 404)));
  print(userMessage(const ApiException('x', status: 503)));
  print(userMessage(const ApiException('Name is taken', status: 422)));
}
```

Output:
```text
Please check your connection.
This was removed.
We have a problem. Please try later.
Name is taken
```

The texts live in one function, so they are the same on every screen and easy to translate later.

### Key points

- One API class builds requests, checks the status and returns typed objects.
- Turn technical failures into one exception type of your own.
- Pass the client in, set a timeout, and build addresses with `Uri.https`.
- Decode large answers in an isolate, and keep secrets out of the app.

### Questions

Question: Why should widgets not call the HTTP package directly?
Answer: Addresses, headers, error handling and parsing would be repeated and could only be tested with a real server. An API class keeps them in one place, and a fake can replace it.

Question: Ten requests get a 401 at once. How do you avoid ten token refreshes?
Answer: Keep the running refresh as a future in one object. The first caller starts it, and the others await the same future. Then each request is repeated once.

Question: Where can you hide an API key in a Flutter app?
Answer: Nowhere. The app can be unpacked, and its texts can be read, also when the code is obfuscated. Keep the key on your server and let the app call that server.

## Saving data on the device
Without storage, every start of the app begins empty, and nothing works in a tunnel. Flutter has no storage of its own. You choose a package, and the choice depends on the kind of data.

### Which storage?

| Data | Package | Notes |
|---|---|---|
| small settings | `shared_preferences` | simple keys and values, not secret |
| tokens, passwords | `flutter_secure_storage` | Keychain on iOS, encrypted with the Keystore on Android |
| documents, pictures | `path_provider` and `dart:io` | files in the app's folder |
| many records with search | `sqflite` or `drift` | SQLite database |
| pictures from the web | `cached_network_image` | files with a size limit |

### Settings

```dart
class SettingsStore {
  final _prefs = SharedPreferencesAsync();

  Future<bool> isDark() async => await _prefs.getBool('isDark') ?? false;
  Future<void> setDark(bool value) => _prefs.setBool('isDark', value);
}
```

Read settings that decide the first picture, such as the theme, before `runApp`, or the app flashes in the wrong color. Then `main` becomes async and needs one more line:

```dart
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final isDark = await SettingsStore().isDark();
  runApp(ShopApp(isDark: isDark));
}
```

`ensureInitialized` prepares the connection to the native side, which plugins need before `runApp`. Keep this part short, because the user looks at the start picture meanwhile.

### Files

```dart
Future<File> _notesFile() async {
  final folder = await getApplicationDocumentsDirectory();
  return File('${folder.path}/notes.json');
}

Future<List<Note>> loadNotes() async {
  final file = await _notesFile();
  if (!await file.exists()) return [];
  final list = jsonDecode(await file.readAsString()) as List<dynamic>;
  return [for (final item in list) Note.fromJson(item as Map<String, dynamic>)];
}

Future<void> saveNotes(List<Note> notes) async {
  final file = await _notesFile();
  final draft = File('${file.path}.tmp');
  await draft.writeAsString(jsonEncode(notes), flush: true);
  await draft.rename(file.path);
}
```

`saveNotes` writes a second file and then renames it. If the phone turns off in the middle, the old file is still whole. A damaged file throws in `jsonDecode`. Do not answer that with an empty list, or the next save destroys what could still be repaired.

The cache folder, `getApplicationCacheDirectory()`, is for things that you can load again. The system may empty it. Never store a full path in your data, because the folder can change with an update.

### A database

For thousands of records, use SQLite. The package `sqflite` takes SQL text. `drift` lets you describe tables in Dart and checks queries when the code is generated. The ideas are the same:

```dart
class OrderTable {
  OrderTable(this.db);
  final Database db;

  static Future<OrderTable> open(String path) async {
    final db = await openDatabase(
      path,
      version: 2,
      onCreate: (db, version) async {
        await db.execute(
          'CREATE TABLE orders('
          'id INTEGER PRIMARY KEY, title TEXT NOT NULL, cents INTEGER, note TEXT)',
        );
        await db.execute('CREATE INDEX orders_title ON orders(title)');
      },
      onUpgrade: (db, from, to) async {
        if (from < 2) {
          await db.execute('ALTER TABLE orders ADD COLUMN note TEXT');
        }
      },
    );
    return OrderTable(db);
  }

  Future<void> saveAll(List<Order> orders) async {
    final batch = db.batch();
    for (final order in orders) {
      batch.insert(
        'orders',
        order.toRow(),
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
    }
    await batch.commit(noResult: true);
  }

  Future<List<Order>> search(String text) async {
    final rows = await db.query(
      'orders',
      where: 'title LIKE ?',
      whereArgs: ['%$text%'],
      orderBy: 'title',
      limit: 50,
    );
    return rows.map(Order.fromRow).toList();
  }
}
```

- The `version` rises when the structure changes. `onUpgrade` must work from every old version, because users skip updates. Test it with an old file.
- A **batch** runs many commands in one go, and `commit` puts them in a transaction. It is far faster than single inserts.
- Values go into `whereArgs` and never into the SQL text. Otherwise a quote in a name breaks the query, and input could change its meaning.

### Offline first

A pleasant pattern: the screen always reads from the database, and a **repository** fills it from the server.

1. Show the saved orders at once.
2. Load new ones in the background.
3. Write them to the database.
4. The screen hears about the change and updates.

Without a network, steps 2 to 4 are missing, and the app still works. For changes that the user makes offline, keep a table of waiting actions, each with its own id. Send them later in order. The server ignores ids that it already knows, so sending twice does no harm.

### Exercise

You add a favorite flag to notes in the JSON file above. Old files do not contain it. What do you change so that old notes still load?

### Solution

```dart
class Note {
  const Note({required this.text, this.isFavorite = false});

  factory Note.fromJson(Map<String, dynamic> json) => Note(
        text: json['text'] as String,
        isFavorite: json['isFavorite'] as bool? ?? false,
      );

  final String text;
  final bool isFavorite;

  Map<String, dynamic> toJson() => {'text': text, 'isFavorite': isFavorite};
}

void main() {
  print(Note.fromJson({'text': 'tea'}).isFavorite);
  print(Note.fromJson({'text': 'tea', 'isFavorite': true}).toJson());
}
```

Output:
```text
false
{text: tea, isFavorite: true}
```

`as bool?` accepts a missing key, and `??` gives the default. Keep an example of an old file in your tests. For larger changes, store a version number in the file and convert step by step.

### Key points

- Settings go to shared preferences, secrets to secure storage, and records to SQLite.
- Call `WidgetsFlutterBinding.ensureInitialized()` before you use plugins in `main`.
- Write to a temporary file and rename it, so that a crash never leaves half a file.
- Raise the database version for each change, and pass values as arguments.

### Questions

Question: Why is shared_preferences wrong for a login token?
Answer: It stores plain text in a normal file of the app. On a rooted phone or in a backup, it can be read. Secure storage uses the Keychain or the Android Keystore to protect the value.

Question: What does ensureInitialized do in main?
Answer: It sets up the binding between the framework and the engine before `runApp` does it. Plugins need this connection, so it must be called first if `main` awaits a plugin.

Question: How do you change a table in an app that is already installed?
Answer: Raise the database version and write the change in `onUpgrade`, with a step for each old version. `onCreate` must create the newest structure for new users. Test the upgrade with a real old database.

Question: What is an offline first design?
Answer: The screen reads only from local storage, and a repository keeps it in step with the server. The app shows data at once and works without a network. Changes wait in a queue until they can be sent.

## Sharing state with ChangeNotifier and Provider
The cart is changed on the product screen, counted in the top bar and shown at the checkout. With `setState`, you would have to hold it at the top and pass it through every widget in between. This lesson moves the state out of the tree and lets each widget ask for it.

### A model that tells others

```dart
import 'package:flutter/foundation.dart';

class CartModel extends ChangeNotifier {
  final Map<String, int> _counts = {};

  Map<String, int> get counts => Map.unmodifiable(_counts);
  int get total => _counts.values.fold(0, (sum, count) => sum + count);

  void add(String item) {
    _counts.update(item, (count) => count + 1, ifAbsent: () => 1);
    notifyListeners();
  }

  void remove(String item) {
    if (_counts.remove(item) != null) notifyListeners();
  }
}
```

A **ChangeNotifier** keeps a list of listeners and calls them on `notifyListeners`. The model knows nothing about widgets, so you can test it without a screen. The map is private, and the getter gives a version that cannot be changed. If a widget could change the map directly, nobody would be told.

Flutter can listen without any package. `ListenableBuilder` builds again at each notification:

```dart
ListenableBuilder(
  listenable: cart,
  builder: (context, child) => Text('${cart.total} items'),
)
```

For a single value there is `ValueNotifier<int>(0)` with `ValueListenableBuilder`. For one screen this may be all you need.

### InheritedWidget: the way through the tree

How does a widget deep inside find the cart? `Theme.of(context)` already does such a thing. Behind it is an **InheritedWidget**: a widget that offers data to everything below. When a widget reads it with `dependOnInheritedWidgetOfExactType`, Flutter remembers the reader. When the data changes, exactly these readers are built again. The search is quick, since each place in the tree has a table of the inherited widgets above it.

You rarely write one yourself, but you should know that `Theme`, `MediaQuery`, `Navigator` and the package `provider` are built on this idea.

### Provider

`provider` joins both parts:

```dart
void main() {
  runApp(
    MultiProvider(
      providers: [
        Provider(create: (_) => OrderApi.live()),
        ChangeNotifierProvider(create: (_) => CartModel()),
      ],
      child: const ShopApp(),
    ),
  );
}

class CartIcon extends StatelessWidget {
  const CartIcon({super.key});

  @override
  Widget build(BuildContext context) {
    final total = context.select((CartModel cart) => cart.total);
    return Badge(
      label: Text('$total'),
      child: const Icon(Icons.shopping_cart),
    );
  }
}

class AddButton extends StatelessWidget {
  const AddButton({super.key, required this.item});
  final String item;

  @override
  Widget build(BuildContext context) {
    return FilledButton(
      onPressed: () => context.read<CartModel>().add(item),
      child: const Text('Add'),
    );
  }
}
```

| Call | Builds again | Use in |
|---|---|---|
| `context.watch<T>()` | on every change of T | `build` |
| `context.select((T t) => t.x)` | only when this part changes | `build` |
| `context.read<T>()` | never | callbacks such as `onPressed` |

Mixing them up gives two typical bugs. `read` in `build`: the screen shows an old value. `watch` in a callback: an error, because a callback is not part of a build.

`create` means that the provider also disposes the model when it leaves the tree. If the object belongs to somebody else, use `ChangeNotifierProvider.value`. Never write `create: (_) => existingModel`, or it is disposed too early.

### Scope

Put a provider only as high as needed. The cart belongs to the whole app. The state of an edit form belongs above that one screen, so that it starts fresh each time and is disposed at the end.

A new screen that you `push` is a sibling of the current one, not a child. It lies under the `Navigator`. So a provider placed inside the first screen is not visible in the second. This gives the error "Could not find the correct Provider". Move the provider above `MaterialApp`, or pass the model on with `.value`.

### Exercise

The top bar shows the number of items. With `context.watch<CartModel>()`, it is built again when only the note of the cart changes. Fix this, and write a small test for the model, without widgets.

### Solution

Use `context.select((CartModel cart) => cart.total)`. The result is compared with the last one, and the widget is built only if it differs.

The model test needs no phone. Here is the idea with a small notifier of our own:

```dart
class Notifier {
  final List<void Function()> _listeners = [];
  void addListener(void Function() listener) => _listeners.add(listener);
  void notify() {
    for (final listener in [..._listeners]) {
      listener();
    }
  }
}

class Cart extends Notifier {
  final Map<String, int> _counts = {};
  int get total => _counts.values.fold(0, (sum, count) => sum + count);

  void add(String item) {
    _counts[item] = (_counts[item] ?? 0) + 1;
    notify();
  }

  void remove(String item) {
    if (_counts.remove(item) != null) notify();
  }
}

void main() {
  final cart = Cart();
  var calls = 0;
  cart.addListener(() => calls++);
  cart
    ..add('tea')
    ..add('tea')
    ..remove('lamp');
  print('${cart.total} items, $calls notifications');
}
```

Output:
```text
2 items, 2 notifications
```

Removing something that is not there must not notify. In a real project, the same checks stand in a test with `expect`.

### Key points

- A ChangeNotifier holds state outside the tree and tells its listeners about changes.
- An InheritedWidget offers data to everything below and rebuilds only its readers.
- Use `watch` or `select` in `build`, and `read` in callbacks.
- A pushed screen does not see providers that were placed inside the previous screen.

### Questions

Question: What is the difference between watch, read and select in provider?
Answer: `watch` subscribes the widget to every change. `select` subscribes it to one part and rebuilds only when that part differs. `read` gets the object once without subscribing and is meant for callbacks.

Question: How does an InheritedWidget work?
Answer: It offers data to all widgets below. A widget that reads it through its context is registered as dependent. When the inherited widget is replaced and reports a change, only the dependent widgets are built again.

Question: You get "Could not find the correct Provider above this widget" on a new screen. Why?
Answer: The provider was placed inside the first screen. A pushed screen lies beside it, under the Navigator, and does not have it above. Place the provider higher or hand the model over with `.value`.

Question: Why should a model not hand out its internal list?
Answer: Other code could change it without calling `notifyListeners`, and the screen would stay old. Return a read-only view or a copy, and offer methods for changes.

## Riverpod, Bloc and choosing a way
"Which state management do you use?" is the most common Flutter interview question. There is no single right answer. You should know the two big packages besides provider, what each solves, and be able to give reasons.

### What a solution must do

1. Keep state outside the widgets.
2. Tell the right widgets when it changes.
3. Create and dispose objects at the right time.
4. Let tests replace parts.
5. Handle loading and failure without much code.

### Riverpod

**Riverpod** was made to remove the weak points of provider. Providers are global constants, but their state lives in a `ProviderScope`. A missing provider cannot happen at run time, since the compiler sees it.

```dart
final orderApiProvider = Provider<OrderApi>((ref) => OrderApi.live());

final ordersProvider = FutureProvider.autoDispose<List<Order>>((ref) {
  return ref.watch(orderApiProvider).orders();
});

class CartNotifier extends Notifier<List<String>> {
  @override
  List<String> build() => const [];

  void add(String item) => state = [...state, item];
}

final cartProvider =
    NotifierProvider<CartNotifier, List<String>>(CartNotifier.new);

class OrdersView extends ConsumerWidget {
  const OrdersView({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return switch (ref.watch(ordersProvider)) {
      AsyncValue(:final value?) => OrderList(orders: value),
      AsyncValue(error: != null) => ErrorNote(
          onRetry: () => ref.invalidate(ordersProvider),
        ),
      _ => const Center(child: CircularProgressIndicator()),
    };
  }
}
```

- `ref.watch` subscribes, in widgets and also between providers. If the API provider changes, the orders load again.
- `ref.read` is for callbacks: `ref.read(cartProvider.notifier).add('tea')`.
- `AsyncValue` holds data, failure or loading, so you do not write that class.
- `autoDispose` removes the state when no widget uses it any more.
- State is replaced and not changed: `[...state, item]`. If you call `state.add(item)`, the list object is the same, and nobody is told.

A test replaces a part with an override: `ProviderScope(overrides: [orderApiProvider.overrideWithValue(FakeApi())], child: ...)`.

### Bloc

The package `flutter_bloc` sees a screen as a machine: state goes out, events come in. A **Cubit** has methods, a **Bloc** has event objects.

```dart
class OrdersCubit extends Cubit<OrdersState> {
  OrdersCubit(this._api) : super(const OrdersLoading());

  final OrderApi _api;

  Future<void> load() async {
    emit(const OrdersLoading());
    try {
      emit(OrdersReady(await _api.orders()));
    } on ApiException catch (error) {
      emit(OrdersFailed(error.message));
    }
  }
}
```

```dart
BlocBuilder<OrdersCubit, OrdersState>(
  builder: (context, state) => switch (state) {
    OrdersLoading() => const Center(child: CircularProgressIndicator()),
    OrdersReady(:final orders) => OrderList(orders: orders),
    OrdersFailed(:final message) => ErrorNote(text: message),
  },
)
```

`BlocListener` is for actions that should happen once, such as a message or navigation. `BlocBuilder` is only for building. With a full Bloc, each action is a class: `add(OrderCancelled(7))`. This is more code, but every change has a name and can be logged and replayed. **Event transformers** can delay or restart events, which suits a search field.

States should compare by value, otherwise equal states cause needless builds. If you emit a state that equals the current one, nothing happens. This surprises people who change a list inside a state and emit the same object: the screen does not move.

### Comparison

| Point | Provider | Riverpod | Bloc |
|---|---|---|---|
| Amount of code | little | little to medium | most |
| Missing dependency | error at run time | seen by the compiler | error at run time |
| Async states | by hand | built in | by hand, clear |
| Works without context | no | yes | partly |
| Strength | simple, close to Flutter | flexible, caches, combines | strict, traceable, large teams |

GetX is another package that you may meet. It mixes state, navigation and more behind global access. That is quick at the beginning and hard to test and to replace later.

### How to choose

- One widget: `setState`.
- One screen with some rules: a `ChangeNotifier` or a `ValueNotifier`.
- An app with server data on many screens: Riverpod, or Bloc if the team wants strict rules.
- An existing app: whatever it uses. Two systems in one app are worse than the second-best one.

The rules behind it matter more than the package: data flows down, events go up, state is not changed in place, logic is free of widgets, and each value has one owner.

### Exercise

Here is a cubit whose screen does not update when a tag is added. Find the mistake and fix it.

```dart
class TagsCubit extends Cubit<List<String>> {
  TagsCubit() : super([]);

  void add(String tag) {
    state.add(tag);
    emit(state);
  }
}
```

### Solution

```dart
class TagsCubit extends Cubit<List<String>> {
  TagsCubit() : super(const []);

  void add(String tag) => emit([...state, tag]);
}
```

The first version changes the list and emits the same object. Bloc compares the new state with the old one, sees no difference and tells nobody. The second creates a new list. With `const []` as the first state, a forgotten change in place even throws an error, so the mistake is found at once.

### Key points

- Riverpod keeps state in a scope, finds missing parts at compile time, and has `AsyncValue` for loading and failure.
- Bloc turns events into states and suits teams that want strict, traceable changes.
- Replace state instead of changing it, or listeners are not told.
- Choose the smallest tool that fits, and use only one in an app.

### Questions

Question: Which state management do you choose, and why?
Answer: `setState` for a single widget. For app state, I look at the size, the team and what is already used. Riverpod is good for server data with caching and testing, and Bloc for strict event flows in large teams. More important is that the logic is outside the widgets and has tests.

Question: Why does a Bloc or Riverpod screen not update after you add an item to the list in the state?
Answer: The list was changed in place, so the old and the new state are the same object. Create a new list, such as `[...state, item]`, and set or emit that.

Question: What is the difference between BlocBuilder and BlocListener?
Answer: The builder returns widgets for a state and may run often. The listener runs once per state change and is for actions, such as a snack bar or navigation.

Question: What advantage does Riverpod have over provider?
Answer: Providers do not depend on the widget tree, so a missing one is a compile error instead of a crash. Providers can watch each other, state is disposed automatically if you want, and async states are built in.
