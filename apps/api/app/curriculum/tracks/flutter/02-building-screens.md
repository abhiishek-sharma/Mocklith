---
title: Building screens
level: basic
---

## Rows, columns and stacks in practice
You know how constraints work. Now you arrange real screens with them. Three widgets do most of the work: `Row` side by side, `Column` below each other, and `Stack` on top of each other.

### Two axes

A `Row` has a horizontal **main axis** and a vertical **cross axis**. For a `Column` it is the other way around.

```dart
Row(
  mainAxisAlignment: MainAxisAlignment.spaceBetween,
  crossAxisAlignment: CrossAxisAlignment.center,
  children: [
    const CircleAvatar(child: Text('M')),
    const SizedBox(width: 12),
    Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Mina', style: Theme.of(context).textTheme.titleMedium),
          const Text('Online'),
        ],
      ),
    ),
    IconButton(
      tooltip: 'Call',
      onPressed: call,
      icon: const Icon(Icons.phone),
    ),
  ],
)
```

| Main axis alignment | Effect |
|---|---|
| `start`, `center`, `end` | all together at one place |
| `spaceBetween` | free space only between the children |
| `spaceAround` | half a gap at the ends |
| `spaceEvenly` | equal gaps everywhere |

These have an effect only if there is free space. In the example above, `Expanded` takes all of it, so `mainAxisAlignment` changes nothing. That is a frequent reason for "my alignment does not work".

`CrossAxisAlignment.stretch` makes the children fill the cross axis. `mainAxisSize: MainAxisSize.min` makes the column only as high as its content, which you need in dialogs and cards. Newer versions also have `spacing: 8` for equal gaps, so you do not need a `SizedBox` between all children.

When a row has no space left, `Wrap` moves children to the next line. It fits tags and buttons:

```dart
Wrap(
  spacing: 8,
  runSpacing: 4,
  children: [for (final tag in tags) Chip(label: Text(tag))],
)
```

### Stack

A `Stack` puts children on top of each other. The last one is in front.

```dart
Stack(
  clipBehavior: Clip.none,
  children: [
    const Icon(Icons.shopping_cart, size: 40),
    Positioned(
      right: -4,
      top: -4,
      child: Badge(label: Text('$count')),
    ),
  ],
)
```

A stack takes its size from the children that are not `Positioned`. If all are positioned, the stack becomes as large as its constraints allow. `Positioned.fill` covers the whole stack, for example with a shade over a picture. For one widget at a corner, `Align(alignment: Alignment.bottomRight, child: ...)` is simpler. Parts that stick out with `Clip.none` are visible, but they do not react to taps outside the box of the stack.

### Safe areas and scrolling

`SafeArea` keeps content away from the notch and the home bar. A `Scaffold` with an `AppBar` handles the top for you, but not the bottom.

Any column that could be higher than the screen must scroll. That is nearly every form, because of small phones, large text and the keyboard:

```dart
Scaffold(
  body: SafeArea(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: fields,
      ),
    ),
  ),
)
```

`SingleChildScrollView` builds everything at once. That is fine for a form with twenty fields and wrong for a list of a thousand. Remember that the column inside it now has unlimited height, so `Expanded` cannot be used there.

### Split into widgets, not into methods

A `build` method of 200 lines is hard to read. Many people cut it into methods such as `_buildHeader()`. Better, make small widget classes:

- A widget with a `const` constructor can be skipped when its parent is built again. A method always runs.
- It has its own context, its own place in the inspector, and it can be tested alone.
- Its constructor shows what it needs.

A private class in the same file, `class _Header extends StatelessWidget`, costs five more lines and pays them back.

### Exercise

Build a product card: a picture fills the top with a ratio of 16 to 9, a label "Sale" sits in its top left corner if `isOnSale`, and below are the name, cut to one line, and the price at the right.

### Solution

```dart
class ProductCard extends StatelessWidget {
  const ProductCard({super.key, required this.product});

  final Product product;

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Stack(
            children: [
              AspectRatio(
                aspectRatio: 16 / 9,
                child: Image.network(product.photo, fit: BoxFit.cover),
              ),
              if (product.isOnSale)
                const Positioned(
                  left: 8,
                  top: 8,
                  child: Chip(label: Text('Sale')),
                ),
            ],
          ),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    product.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                const SizedBox(width: 8),
                Text(product.price),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
```

`AspectRatio` gives the picture its height before it is loaded, so nothing jumps. The name is in `Expanded`, so the price always keeps its full width. `clipBehavior` cuts the picture at the round corners of the card.

### Key points

- Main axis alignment works only when free space is left.
- A stack takes its size from children without `Positioned`.
- Put forms into a scroll view, and lists into a list widget.
- Split a long build method into small widget classes instead of methods.

### Questions

Question: Why does mainAxisAlignment sometimes have no effect?
Answer: It distributes free space. If a child is in `Expanded` or the row is only as wide as its content, there is no free space to distribute.

Question: Why are small widget classes better than helper methods that return widgets?
Answer: A const widget can be skipped when the parent rebuilds, and a class has its own context and can be tested alone. A method runs on every build of its parent.

Question: How does a Stack decide on its size?
Answer: By its largest child that is not wrapped in `Positioned`. If there is none, it takes the largest size that its constraints allow. Positioned children never influence the size.

## Lists, grids and refreshing
Lists fill most apps: messages, orders, photos. A good list builds only the rows that can be seen, tells the user when it is empty, and stays quick with ten thousand entries.

### Build on demand

```dart
ListView.separated(
  itemCount: orders.length,
  separatorBuilder: (context, index) => const Divider(height: 1),
  itemBuilder: (context, index) {
    final order = orders[index];
    return ListTile(
      title: Text(order.title),
      subtitle: Text(order.status),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => open(order),
    );
  },
)
```

`ListView.builder` and `ListView.separated` call `itemBuilder` only for rows near the visible part. Rows that scroll away are removed. The simple form `ListView(children: [...])` creates all row widgets at once, so use it only for a short, fixed list such as a menu.

If all rows have the same height, say so with `itemExtent: 72`, or give an example row as `prototypeItem`. The list can then jump to row 5,000 without measuring those in between.

### State in rows

When a row scrolls away, its `State` is destroyed. A text typed into a row, or an open section, is lost when the row comes back. Keep such data outside, in the list of items. If a row really must stay alive, for example a playing video, its state can use `AutomaticKeepAliveClientMixin`, but each kept row costs memory.

If rows can be moved, sorted or deleted, give each one a key with the id of the item: `OrderRow(key: ValueKey(order.id), order: order)`. The chapter on the inside of Flutter shows what goes wrong otherwise.

### Swipe to delete

```dart
Dismissible(
  key: ValueKey(order.id),
  direction: DismissDirection.endToStart,
  background: Container(
    color: Theme.of(context).colorScheme.errorContainer,
    alignment: Alignment.centerRight,
    padding: const EdgeInsets.only(right: 16),
    child: const Icon(Icons.delete),
  ),
  onDismissed: (_) {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => orders.removeAt(index));
    messenger.showSnackBar(
      SnackBar(
        content: const Text('Order removed'),
        action: SnackBarAction(
          label: 'Undo',
          onPressed: () => setState(() => orders.insert(index, order)),
        ),
      ),
    );
  },
  child: OrderRow(order: order),
)
```

In `onDismissed`, you must remove the item from your data at once. If the list still contains it on the next build, Flutter reports "A dismissed Dismissible widget is still part of the tree".

### Grids

```dart
GridView.builder(
  gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
    maxCrossAxisExtent: 180,
    mainAxisSpacing: 8,
    crossAxisSpacing: 8,
    childAspectRatio: 3 / 4,
  ),
  itemCount: photos.length,
  itemBuilder: (context, index) => PhotoTile(photo: photos[index]),
)
```

With a largest width per tile, a phone shows two columns and a tablet six, without any extra code. The other delegate takes a fixed number of columns.

### Refresh, empty and more

```dart
RefreshIndicator(
  onRefresh: reload,
  child: orders.isEmpty
      ? ListView(
          children: const [
            Padding(
              padding: EdgeInsets.all(48),
              child: Center(child: Text('No orders yet')),
            ),
          ],
        )
      : OrderList(orders: orders),
)
```

`onRefresh` returns a future, and the spinner turns until it ends. The pull gesture needs something that scrolls, so the empty state is a `ListView` too.

To load the next page when the user nears the end, listen to a controller:

```dart
void _onScroll() {
  final position = _controller.position;
  if (position.pixels > position.maxScrollExtent - 400) {
    widget.model.loadMore();
  }
}
```

Add it in `initState` with `_controller.addListener(_onScroll)`, and dispose the controller at the end. This runs for every movement, so `loadMore` must return at once if a request is running or if there are no more pages. This small class shows the guard:

```dart
class Pager {
  Pager(this.fetch);

  final Future<List<int>> Function(int page) fetch;
  final List<int> items = [];
  bool _isLoading = false;
  bool _isDone = false;
  int _page = 0;

  Future<void> loadMore() async {
    if (_isLoading || _isDone) return;
    _isLoading = true;
    try {
      final found = await fetch(_page);
      _page++;
      items.addAll(found);
      _isDone = found.isEmpty;
    } finally {
      _isLoading = false;
    }
  }
}

Future<void> main() async {
  var calls = 0;
  final pager = Pager((page) async {
    calls++;
    return page < 2 ? [page * 10, page * 10 + 1] : [];
  });
  await Future.wait([pager.loadMore(), pager.loadMore()]);
  for (var i = 0; i < 5; i++) {
    await pager.loadMore();
  }
  print('${pager.items} in $calls calls');
}
```

Output:
```text
[0, 1, 10, 11] in 3 calls
```

Seven attempts lead to only three requests: two pages with data and one empty page, which marks the end. `finally` resets the flag also after an error, so that the user can try again.

### Exercise

A `ListView` of settings stands inside a `Column` inside a `SingleChildScrollView`, with `shrinkWrap: true` and disabled scrolling. The list has 12 rows. Is this acceptable? What if it had 2,000?

### Solution

For 12 fixed rows it is acceptable, though a plain `Column` with the rows says the same more simply. For 2,000 rows, all would be built and laid out when the screen opens. Then make the whole screen one scrolling list: put the other parts of the column into the first rows of a `ListView.builder`, or use a `CustomScrollView` with a `SliverToBoxAdapter` for the header and a `SliverList.builder` for the rows.

### Key points

- Use the builder forms for lists that can be long, and give a fixed height if you can.
- State inside a row is lost when the row scrolls away.
- Give rows that move or disappear a `ValueKey` with the item's id.
- Guard loading of more pages against double requests.

### Questions

Question: What is the difference between ListView and ListView.builder?
Answer: The first takes a finished list of children, so all their widgets are created at once. The builder creates rows only when they come near the visible area, which keeps long lists fast.

Question: A checkbox in a long list loses its tick after scrolling away and back. Why?
Answer: The tick is kept in the State of the row, and that is destroyed when the row leaves the screen. Store the value in the data of the list or in a model above it.

Question: How do you avoid loading the same page twice in an endless list?
Answer: The scroll listener fires many times, so the loading method needs a flag. It returns at once if a request is running or the last page was reached, and it resets the flag in a `finally`.

## Text fields and forms
A form is where users lose patience: the keyboard covers the button, an error message comes too late, a second tap sends everything twice. This lesson builds one that avoids these problems.

### A form with checks

```dart
class SignUpForm extends StatefulWidget {
  const SignUpForm({super.key, required this.onSubmit});

  final Future<void> Function(String email, String name) onSubmit;

  @override
  State<SignUpForm> createState() => _SignUpFormState();
}

class _SignUpFormState extends State<SignUpForm> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _name = TextEditingController();
  bool _isSending = false;

  @override
  void dispose() {
    _email.dispose();
    _name.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_isSending || !_formKey.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() => _isSending = true);
    try {
      await widget.onSubmit(_email.text.trim(), _name.text.trim());
    } on Exception {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not send. Please try again.')),
      );
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Form(
      key: _formKey,
      autovalidateMode: AutovalidateMode.onUnfocus,
      child: Column(
        children: [
          TextFormField(
            controller: _email,
            decoration: const InputDecoration(labelText: 'Email'),
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            textInputAction: TextInputAction.next,
            validator: checkEmail,
          ),
          TextFormField(
            controller: _name,
            decoration: const InputDecoration(labelText: 'Name'),
            textInputAction: TextInputAction.done,
            onFieldSubmitted: (_) => _submit(),
            validator: (text) =>
                (text ?? '').trim().isEmpty ? 'Please enter a name' : null,
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _isSending ? null : _submit,
            child: Text(_isSending ? 'Sending...' : 'Sign up'),
          ),
        ],
      ),
    );
  }
}
```

This is long, but each part has a purpose.

- A **TextEditingController** holds the text of a field. You read `controller.text`, set it or listen to it. Create it once, as a field of the state, and dispose it. A controller made in `build` forgets the text on every rebuild.
- A `Form` joins the fields. The `GlobalKey<FormState>` gives access to its state. `validate()` runs every `validator`, shows the messages, and returns whether all are fine.
- A validator returns a message, or `null` when the value is good.
- `AutovalidateMode.onUnfocus` checks a field when the user leaves it. Checking from the first letter on annoys people.
- `_isSending` disables the button, so nobody sends twice. Typed text stays after a failure.

### Rules as plain functions

Keep the checks outside the widget. Then you can test them in a millisecond.

```dart
String? checkEmail(String? text) {
  final value = (text ?? '').trim();
  if (value.isEmpty) return 'Please enter your email';
  final parts = value.split('@');
  if (parts.length != 2 || parts.any((part) => part.isEmpty)) {
    return 'This does not look like an email address';
  }
  return null;
}

void main() {
  print(checkEmail('mina@example.com'));
  print(checkEmail(' '));
  print(checkEmail('mina@'));
}
```

Output:
```text
null
Please enter your email
This does not look like an email address
```

Do not try to write the perfect rule for email addresses. Many valid ones look strange. A mail with a link is the only real proof.

> Checks in the app are for comfort. The server must check everything again, because anyone can send requests without your app.

### Keyboard and focus

`keyboardType` chooses the keyboard, and `textInputAction` the key at the bottom right. With `TextInputAction.next`, the focus moves to the next field by itself. `autofillHints` lets the system offer saved data and codes from messages.

A `FocusNode` lets you move the focus by code: `_nameFocus.requestFocus()`. It must be disposed too. `inputFormatters: [FilteringTextInputFormatter.digitsOnly]` blocks other characters while typing.

When the keyboard opens, the `Scaffold` becomes smaller. If the body cannot scroll, you see the overflow stripes. Put the form into a `SingleChildScrollView` or a `ListView`.

### Other fields

| Need | Widget |
|---|---|
| one of a few choices | `SegmentedButton`, `DropdownMenu` |
| yes or no | `Switch`, `Checkbox`, with `...ListTile` versions |
| number in a range | `Slider` |
| date | `showDatePicker(...)`, which returns a future |
| a list with search | `Autocomplete` |

They are controlled widgets: they show the `value` that you pass and call `onChanged`. If a switch does not move, you forgot to store the new value with `setState`.

To warn about unsaved changes, wrap the screen in `PopScope(canPop: !_isDirty, onPopInvokedWithResult: ...)` and ask in a dialog.

### Exercise

Write a validator `checkAmount` for a money field. It accepts "12" and "12.50" and also a comma as the decimal sign. It refuses an empty text, more than two decimals, and amounts of 0 or above 1000.

### Solution

```dart
String? checkAmount(String? text) {
  final value = (text ?? '').trim().replaceAll(',', '.');
  if (value.isEmpty) return 'Please enter an amount';
  if (!RegExp(r'^\d{1,6}(\.\d{1,2})?$').hasMatch(value)) {
    return 'Use a number such as 12.50';
  }
  final cents = (double.parse(value) * 100).round();
  if (cents == 0) return 'The amount must be more than 0';
  if (cents > 100000) return 'The limit is 1000';
  return null;
}

void main() {
  for (final text in ['12,50', '1000', '1000.01', '0', '3.999', '-5']) {
    print('$text: ${checkAmount(text) ?? 'fine'}');
  }
}
```

Output:
```text
12,50: fine
1000: fine
1000.01: The limit is 1000
0: The amount must be more than 0
3.999: Use a number such as 12.50
-5: Use a number such as 12.50
```

The pattern allows only digits and up to two decimals, so signs and letters fail at once. Comparing whole cents avoids surprises with decimal numbers.

### Key points

- Create controllers and focus nodes once, and dispose them.
- `Form` with a `GlobalKey` checks all fields with one call.
- Write validators as plain functions, and test them alone.
- Block a second send, keep the input after a failure, and let forms scroll.

### Questions

Question: Why does a text field lose its content when the screen rebuilds?
Answer: Probably the controller is created in the build method, so each build makes a new, empty one. Create it once as a field of the State and dispose it at the end.

Question: What does validate on a FormState do?
Answer: It calls the validator of every field in the form, shows the returned messages under the fields, and returns true only if all validators returned null.

Question: How do you prevent that a form is sent twice?
Answer: Set a flag before the request starts, disable the button while it is set, and reset it when the request ends. For orders, also send a unique id, so that the server recognizes a repeat.

Question: The keyboard opens and yellow stripes appear. What is the cause?
Answer: The Scaffold shrinks to make room, and a Column that cannot scroll no longer fits. Put the content into a scroll view.

## Navigation, routes and dialogs
Every app moves between screens. Flutter offers a simple way for small apps and a router for larger ones, where links from outside, tabs and sign-in matter. You need to know both.

### The simple way

```dart
Future<void> _edit(Order order) async {
  final changed = await Navigator.of(context).push<Order>(
    MaterialPageRoute(builder: (context) => EditOrderScreen(order: order)),
  );
  if (changed == null || !mounted) return;
  setState(() => _order = changed);
}
```

The **Navigator** keeps a stack of screens. `push` puts a new one on top and returns a future. When the other screen calls `Navigator.of(context).pop(newOrder)`, the future ends with that value. If the user goes back without a result, it is `null`.

- `pushReplacement` puts a new screen in place of the current one, for example after sign-in.
- `pushAndRemoveUntil(route, (_) => false)` clears the whole stack, for example after sign-out.

Screens below stay in memory with their state. So a value that you pass to a new screen is a copy of that moment. If both screens must see changes, share a model.

### Why larger apps use a router

With `push`, the places in your app have no address. A link in an email, the address bar on the web, or a notification needs one. The package `go_router`, which is maintained by the Flutter team, describes the app as a tree of paths:

```dart
final router = GoRouter(
  initialLocation: '/orders',
  redirect: (context, state) {
    final isSignedIn = session.isSignedIn;
    final isAtSignIn = state.matchedLocation == '/sign-in';
    if (!isSignedIn && !isAtSignIn) return '/sign-in';
    if (isSignedIn && isAtSignIn) return '/orders';
    return null;
  },
  refreshListenable: session,
  routes: [
    GoRoute(
      path: '/sign-in',
      builder: (context, state) => const SignInScreen(),
    ),
    GoRoute(
      path: '/orders',
      builder: (context, state) => const OrdersScreen(),
      routes: [
        GoRoute(
          path: ':id',
          builder: (context, state) {
            final id = int.tryParse(state.pathParameters['id'] ?? '');
            return id == null ? const NotFoundScreen() : OrderScreen(id: id);
          },
        ),
      ],
    ),
  ],
);
```

Use it with `MaterialApp.router(routerConfig: router)`. The path `/orders/7` opens the order screen on top of the list, so the back button goes to the list, also when the user came from a link.

`redirect` is the one place that protects screens. `refreshListenable` makes the router check again when the session changes, so signing out moves the user to the sign-in screen by itself.

`context.go('/orders/7')` sets the whole stack to match the path. `context.push('/orders/7')` puts the screen on top of whatever is there. For tabs with separate histories, `StatefulShellRoute` keeps one stack per tab.

> A link comes from outside. Check its parameters, and check on the server whether this user may see order 7. Hiding a screen in the app protects nothing.

### Dialogs and sheets

A dialog is also a screen on the stack, so it returns a result:

```dart
Future<void> _delete() async {
  final isSure = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: const Text('Delete this order?'),
      content: const Text('You cannot undo this.'),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(false),
          child: const Text('Keep'),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(true),
          child: const Text('Delete'),
        ),
      ],
    ),
  );
  if (isSure != true || !mounted) return;
  await widget.model.delete(widget.id);
}
```

A tap beside the dialog closes it with `null`, therefore compare with `true`. Use the context of the `builder` inside the dialog. `showModalBottomSheet` works in the same way for choices from below. For a sheet with a text field, set `isScrollControlled: true` and add space for the keyboard with `MediaQuery.viewInsetsOf(context).bottom`.

### Main areas

`NavigationBar` at the bottom fits three to five main areas on a phone. On a wide screen, a `NavigationRail` at the side is better. An `IndexedStack` keeps all areas alive and shows one, so the scroll position is kept when the user changes the tab.

### Exercise

After a successful payment, the user sees a receipt. The back button must lead to the order list, and never to the payment form. Write it once with the Navigator and once with go_router.

### Solution

```dart
void showReceipt(BuildContext context, int orderId) {
  Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute(builder: (context) => ReceiptScreen(orderId: orderId)),
    (route) => route.isFirst,
  );
}

void showReceiptWithRouter(BuildContext context, int orderId) {
  context.go('/orders/$orderId/receipt');
}
```

The first removes all screens down to the very first, here the order list, and then shows the receipt. In the second, `go` builds the stack from the path: list, order, receipt. The payment screen is not part of that path, so it is gone. With `push`, it would still lie below.

### Key points

- `push` returns a future with the result of `pop`, which may be `null`.
- A router gives each place an address, which links, the web and notifications need.
- `go` replaces the stack to match the path, and `push` adds one screen.
- Protect screens in one `redirect`, and protect data on the server.

### Questions

Question: What is the difference between go and push in go_router?
Answer: `go` changes the stack to what the path describes, so other screens disappear. `push` puts one screen on top of the current stack. Use `go` for changing the area and `push` for a screen that returns to where the user was.

Question: How does a screen return a value to the one before?
Answer: The first screen awaits `Navigator.push`. The second calls `Navigator.pop` with a value, and the future completes with it. If the user goes back in another way, the value is null.

Question: How do you protect routes that need a signed-in user?
Answer: With one redirect in the router that sends guests to the sign-in path and listens to the session. The real protection is on the server, which checks the token for each request.

Question: What must you check after awaiting a dialog?
Answer: That the result is not null, because the user can close it by tapping outside, and that the widget is still mounted before you use its context or state.
