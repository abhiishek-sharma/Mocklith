---
title: The basics
level: basic
---

## Composables and remembered state
In Jetpack Compose you describe the screen with functions marked `@Composable`. When the data changes, Compose calls the functions that read it again and updates the screen. This is called recomposition. A normal local variable is lost each time the function runs. `mutableStateOf` creates a value that Compose watches, and `remember` keeps it between calls. You need both. Without `remember`, the value goes back to the start at every recomposition. `remember` does not survive a screen rotation, because the activity is created again by default. Use `rememberSaveable` for small values that the user would not want to lose.

```kotlin
@Composable
fun Counter() {
    var count by rememberSaveable { mutableStateOf(0) }

    Button(onClick = { count++ }) {
        Text("Pressed $count times")
    }
}
```

### Key points

- mutableStateOf creates a value that Compose watches, so a change updates the screen.

### Questions

Question: What do mutableStateOf and remember each do?
Answer: mutableStateOf creates a value that Compose watches, so a change updates the screen. remember keeps that value when the function runs again. Without it the value would start over at each recomposition.

## State goes down, events go up
A composable that keeps its own state is easy to use but hard to control and test. State hoisting moves the state to the caller. The composable then receives the current value and a function to call when something should change. Data flows down and events flow up, so there is one owner of the state. Put the state at the lowest place that covers everything that reads or changes it. Most composables should be stateless in this way. You can then show them in a preview with any value. The order of a `Modifier` chain matters as well: padding before a background is empty space outside it, and padding after it is inside.

```kotlin
@Composable
fun SearchScreen() {
    var text by rememberSaveable { mutableStateOf("") }
    SearchField(text = text, onTextChange = { text = it })
}

@Composable
fun SearchField(text: String, onTextChange: (String) -> Unit) {
    TextField(
        value = text,
        onValueChange = onTextChange,
        label = { Text("Search") },
        modifier = Modifier.fillMaxWidth().padding(16.dp),
    )
}
```

### Key points

- It does not own any state, so any screen can decide what value to show and what to do with a change.

### Questions

Question: Why is a text field that gets its value and a change function from outside easier to reuse?
Answer: It does not own any state, so any screen can decide what value to show and what to do with a change. It is also easy to test and preview with a fixed value.
