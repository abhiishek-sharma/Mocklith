---
title: Going further
level: intermediate
---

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

### Key points

- The Column offers its children unlimited height, and the ListView wants to fill all the height it gets.

### Questions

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

### Key points

- The keyboard changes the free space, which can cause a rebuild, and the future is probably created in the build method.

### Questions

Question: A screen with a FutureBuilder shows the loading spinner again every time the keyboard opens. Why?
Answer: The keyboard changes the free space, which can cause a rebuild, and the future is probably created in the build method. Each rebuild starts a new request. Create the future once in initState and pass the stored one.
