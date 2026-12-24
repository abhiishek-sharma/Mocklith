---
title: Interview preparation
level: advanced
---

## Flutter questions and code to repair
A Flutter interview mostly has three parts: questions about how it works, a small screen to build or repair, and a talk about your own app. Language questions about Dart come with it, and the Dart course covers them. Here you train the first two parts.

### Answers to have ready

| Question | Core of a good answer |
|---|---|
| Stateless or stateful? | does this widget itself remember something that changes? |
| What is a `BuildContext`? | the element, a place in the tree, used to look upwards |
| Three trees | widget describes, element lives, render object lays out and paints |
| Keys | keep state with the item when children move |
| Layout | constraints down, sizes up, parent positions |
| `const` | same object, subtree skipped |
| Hot reload | new code, state kept, `initState` not run again |
| `initState` or `build` | once, or many times |
| `async` or isolate | waiting, or calculating |
| Life cycle | `initState`, `didChangeDependencies`, `build`, `didUpdateWidget`, `dispose` |

For each one, add a bug that you have met: "We made the controller in `build`, and the text vanished when the keyboard opened."

### Repair 1

```dart
class SearchBox extends StatelessWidget {
  const SearchBox({super.key, required this.onSearch});
  final ValueChanged<String> onSearch;

  @override
  Widget build(BuildContext context) {
    final controller = TextEditingController();
    return TextField(
      controller: controller,
      onChanged: (text) => onSearch(controller.text),
    );
  }
}
```

A new controller is made on every build and never disposed. When the parent rebuilds after `onSearch`, the text is gone. Make the widget stateful, create the controller once and dispose it. Or drop the controller, since `onChanged` already delivers the text.

### Repair 2

```dart
Future<void> _pay() async {
  final ok = await api.pay(widget.orderId);
  if (ok) {
    Navigator.of(context).pushNamed('/thanks');
  }
}
```

Four points: `mounted` is not checked after the `await`. A failure tells the user nothing. An exception from `api.pay` is not handled. And two quick taps pay twice, so a flag must block the button, and the server needs an id for the payment.

### Repair 3

```dart
Column(
  children: [
    const Text('Messages'),
    ListView.builder(
      itemCount: messages.length,
      itemBuilder: (context, i) => MessageRow(message: messages[i]),
    ),
  ],
)
```

The list gets unlimited height and throws. Wrap it in `Expanded`. If rows can be removed or reordered and hold state, add `key: ValueKey(messages[i].id)`.

### Repair 4

```dart
class _HomeState extends State<Home> {
  @override
  void initState() {
    super.initState();
    final user = context.watch<UserModel>();
    load(user.id);
  }
}
```

`watch` subscribes, and that is not allowed in `initState`. Use `context.read<UserModel>()` if you need the value once. If the screen must load again when the user changes, use `didChangeDependencies` and compare with the last id, or let the view model listen.

### Reading a rebuild

A favorite question: "Which widgets are built again when the button is pressed?"

```dart
class _PageState extends State<Page> {
  int count = 0;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Header(),
        Footer(),
        Text('$count'),
        TextButton(
          onPressed: () => setState(() => count++),
          child: const Text('Add'),
        ),
      ],
    );
  }
}
```

`_PageState.build` runs. `Header` is `const`, so it is the same object and is skipped. `Footer()` without `const` is a new object each time, so it is built again, although nothing in it changed. The two texts are cheap. Only the number leads to new layout and painting.

### A live task

"Show a list of users from a server with search. You have 40 minutes." A good order:

1. Ask: paging, offline, tests, design?
2. Write the class `User` with `fromJson` and an interface `UserSource` with a fake one.
3. Show the list with fake data. Something is visible after ten minutes.
4. Add loading, failure with retry, and empty.
5. Add search as a filter on the list. Mention debouncing and searching on the server.
6. Connect the real source, with a status check and a timeout.
7. Write one widget test: failure, retry, list.
8. Name what is missing.

### Exercise

Write the filter for step 5 as a plain function: `search(List<String> names, String text)`. It ignores upper and lower case and spaces around the text, an empty text returns all, and names that begin with the text come first.

### Solution

```dart
List<String> search(List<String> names, String text) {
  final wanted = text.trim().toLowerCase();
  if (wanted.isEmpty) return [...names];
  final first = <String>[];
  final later = <String>[];
  for (final name in names) {
    final low = name.toLowerCase();
    if (low.startsWith(wanted)) {
      first.add(name);
    } else if (low.contains(wanted)) {
      later.add(name);
    }
  }
  return [...first, ...later];
}

void main() {
  final names = ['Selma', 'Elif', 'Omar', 'Noel'];
  print(search(names, ' EL '));
  print(search(names, '').length);
}
```

Output:
```text
[Elif, Selma, Noel]
4
```

One pass with two lists keeps the original order inside each group. As a plain function, it can be tested without a widget, and you should say that aloud in the interview.

### Key points

- Give the core, a reason and a bug that you have really met.
- Look first for objects made in `build`, missing `dispose`, and missing `mounted` checks.
- Know which widgets are built again after `setState`, and why.
- In a live task, show fake data early, then add states, then the real source.

### Questions

Question: What is the difference between a stateless and a stateful widget?
Answer: A stateless widget depends only on its constructor values and inherited data. A stateful widget has a State object that lives on between builds and can change values with `setState`. Both widgets themselves are unchangeable.

Question: Why is setState in initState not useful?
Answer: `initState` runs before the first build, so you can set the fields directly, and the coming build uses them. `setState` is needed only for changes after that, for example when an async call that started in `initState` finishes.

Question: Is it bad when widgets are built again often?
Answer: Not by itself, since widgets are cheap and Flutter updates only real differences. It is bad when a build does heavy work or when a large part of the screen is built for every frame. Measure before you optimize.

Question: Flutter or two native apps: how do you decide?
Answer: Flutter saves much work for one design on several systems and gives the same behavior everywhere. Native is better for apps that use the newest system features deeply or must feel exactly like the system. Team skills, existing code and app size also count.

## Flutter design scenarios with full answers
In the last part, you get a problem without a clear answer. Say what you would ask, what you would build, and what can go wrong. Interviewers listen for failure cases, measurement and trade-offs more than for package names.

### Scenario 1: a feed with likes that works offline

**Ask:** How much data? May users write offline? How fresh must it be?

**Answer:** The screen reads from a local database through a repository and shows saved posts at once. The repository loads new pages by a cursor and writes them to the database. The screen follows the changes. A like changes the local row at once and is put into a table of waiting actions with its own id. A sync service sends these in order when there is a connection. The server ignores a repeated id. If it refuses a like, the row is set back and the user sees a short note. Pictures are decoded in the size of the tile and cached on the disk with a limit.

I would test the repository with a fake server and a database in memory: no network, a repeated page, a refused like.

### Scenario 2: scrolling stutters

**Answer:** I measure in profile mode on an old phone. If the UI part is late, I look for a list that builds all rows, heavy work in `build`, and rebuilds of the whole screen. If the raster part is late, I look for blur, opacity over large areas and full-size pictures. I change one thing, measure again, and keep the numbers. At the end, I add an integration test that records frame times, so that it stays fixed.

### Scenario 3: state management for a new team

"Five developers, a shop app, two of them new to Flutter. What do you choose?"

**Answer:** First the rules that hold with any package: logic outside of widgets, one owner per value, state that is replaced and not changed in place, repositories for data. For the package, I would propose Riverpod or Bloc and decide with the team. Bloc has more code but one clear form for each feature, which helps new people and reviews. Riverpod has less code and handles server data and caching well, but it leaves more freedom. I would build one feature with the favorite, write down the pattern in one page, and use only that. I would not mix two.

### Scenario 4: an existing native app wants Flutter

**Answer:** I would not start with a full rewrite. With add-to-app, one new, separate area, such as the help section or a new product, becomes a Flutter module. Sign-in, navigation and tracking stay native at first and are offered through a small typed interface with Pigeon. Risks are a larger app, one more engine in memory, and two build systems. So I would agree on numbers before: app size, start time, crash rate and time per feature. After the first area, the numbers decide whether to go on.

### Scenario 5: secure storage and sign-in

**Answer:** Sign in through the system browser with the authorization code flow and PKCE, a safeguard against stolen codes, or with passkeys, so that the app never sees a password for another service. Store the refresh token in secure storage and keep the access token in memory. Refresh once for many waiting requests. On sign-out, delete the tokens and the local database. No keys in the app, only HTTPS, no private data in logs. For high demands, add certificate pinning, but plan the change of certificates, or a new certificate locks out every user.

### Scenario 6: a crash only in production

**Answer:** I look at the report with symbols and group it by version, system and device. If it began with one version, I compare the changes. Typical causes are a missing keep rule for a native library, a value that is null only in old data, an answer with a new field type, and `setState` after `dispose` on slow connections. I write a test that shows the failure, fix it, release in steps, and watch the number fall. If the feature has a flag, I turn it off in the meantime.

### What makes an answer strong

- Questions about size, users and limits before the design.
- A simple version first, then what you would add at ten times the size.
- For each part, what happens when it fails.
- How you test it and how you notice problems after the release.
- An honest "I have not done this, but I would try it like this".

### Exercise

"Design a stopwatch app that must be right to a tenth of a second, also when the phone is locked." Give the main points and the core of the code.

### Solution

Do not count ticks. Store when the watch was started and how much time had passed before. The shown value is always a difference between two times. A ticker only redraws the text while the screen is visible.

```dart
class StopWatchState {
  const StopWatchState({this.startedAt, this.saved = Duration.zero});

  final DateTime? startedAt;
  final Duration saved;

  Duration elapsed(DateTime now) =>
      startedAt == null ? saved : saved + now.difference(startedAt!);

  StopWatchState start(DateTime now) =>
      startedAt == null ? StopWatchState(startedAt: now, saved: saved) : this;

  StopWatchState pause(DateTime now) => StopWatchState(saved: elapsed(now));
}

void main() {
  final zero = DateTime.utc(2026, 1, 1, 12);
  DateTime at(int seconds) => zero.add(Duration(seconds: seconds));

  var watch = const StopWatchState().start(at(0));
  print(watch.elapsed(at(90)));
  watch = watch.pause(at(100)).start(at(500));
  print(watch.elapsed(at(505)).inSeconds);
}
```

Output:
```text
0:01:30.000000
105
```

Because only two values are stored, they can be saved, and the watch is right even after the system has ended the app. One weakness should be named: if the user changes the clock of the phone, the difference is wrong. A native clock that counts since the start of the phone avoids that, as long as the phone is not restarted. The class takes `now` as a parameter, so the test needs no waiting.

### Key points

- Read from local storage and sync in the background for offline use.
- Measure, change one thing, measure again.
- Agree on rules and one package before a team starts.
- Move an existing app step by step, with numbers that decide.

### Questions

Question: How would you bring Flutter into a large native app?
Answer: With add-to-app, beginning with one separate area. Shared services stay native behind a typed interface. Before starting, agree on limits for app size, start time and crashes, and decide after the first area whether to continue.

Question: Why must a stopwatch not count timer ticks?
Answer: Ticks come late when the app is busy and not at all when it is suspended. Store the start time and calculate the difference with the current time whenever the screen is drawn.

Question: How do you choose state management for a team?
Answer: By team size, experience, the kind of data and what already exists. Agree first on rules such as logic outside widgets and unchangeable state. Then pick one package, build a sample feature, write the pattern down, and do not mix it with others.

Question: A crash appears only in production. What are your first steps?
Answer: Read the report with debug symbols, group it by version, system and device, and compare it with the last changes. Reproduce it in a release build, write a failing test, fix it and release in steps. Turn the feature off by a flag if possible.
