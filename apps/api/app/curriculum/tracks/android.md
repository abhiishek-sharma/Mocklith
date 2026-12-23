---
title: Android with Jetpack Compose
group: frameworks
summary: Build Android apps in Kotlin with Compose, state hoisting, ViewModels and coroutines.
aliases: Jetpack Compose, Android development, Android SDK, Android Studio
---

# Basic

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

Question: Why is a text field that gets its value and a change function from outside easier to reuse?
Answer: It does not own any state, so any screen can decide what value to show and what to do with a change. It is also easy to test and preview with a fixed value.

# Intermediate

## ViewModel and screen state as a flow
A `ViewModel` holds the state of a screen and the logic to change it. It survives rotation, while the activity is destroyed and created again. Offer the state as one read-only `StateFlow` and let the screen call functions. Work started in `viewModelScope` is cancelled when the user leaves the screen for good.

In Compose, read the flow with `collectAsStateWithLifecycle`. It stops collecting while the app is in the background, which saves battery. Never keep an activity, a view or its context in a ViewModel. It lives longer than they do, so they could not be freed from memory. One class for the whole screen state also avoids impossible mixes, such as loading and error at once.

```kotlin
sealed interface NewsState {
    data object Loading : NewsState
    data class Ready(val titles: List<String>) : NewsState
    data object Failed : NewsState
}

class NewsViewModel(private val repo: NewsRepository) : ViewModel() {
    private val _state = MutableStateFlow<NewsState>(NewsState.Loading)
    val state = _state.asStateFlow()

    fun load() {
        viewModelScope.launch {
            _state.value = try {
                NewsState.Ready(repo.titles())
            } catch (e: IOException) {
                NewsState.Failed
            }
        }
    }
}

@Composable
fun NewsScreen(viewModel: NewsViewModel) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    NewsContent(state, onRetry = viewModel::load)
}
```

Question: Why must a ViewModel not hold a reference to an activity?
Answer: The ViewModel survives when the activity is destroyed, for example on rotation. The reference would keep the old activity and its views in memory, which is a leak.

## Side effects in composables
A composable can run often, in any order, and may be stopped halfway. So never start a request or show a message directly in its body. Use an effect. `LaunchedEffect(key)` starts a coroutine when the composable appears. It cancels and restarts it when the key changes, and cancels it when the composable leaves the screen. `DisposableEffect` is for things that need cleanup, such as a listener. `rememberCoroutineScope` gives you a scope for work that begins with a click.

Choose the keys carefully. If a value used inside is missing from the keys, the effect keeps the old value. If you add a value that changes often, the work restarts all the time. For a long effect that must use the newest function without restarting, wrap the function in `rememberUpdatedState`.

```kotlin
@Composable
fun SplashScreen(onDone: () -> Unit) {
    val currentOnDone by rememberUpdatedState(onDone)

    LaunchedEffect(Unit) {
        delay(2000)
        currentOnDone()
    }
}

@Composable
fun ProductScreen(id: String, viewModel: ProductViewModel) {
    LaunchedEffect(id) {
        viewModel.load(id)
    }
}
```

Question: What does the key of a LaunchedEffect control?
Answer: It decides when the coroutine restarts. If the key changes, the running coroutine is cancelled and a new one starts. If it stays the same, recomposition does not touch the running work.

# Advanced

## Recomposition, stability and skipping
Compose tries to skip a function when its parameters have not changed. It compares stable types, such as strings, numbers and immutable data classes, with `equals`. A type is unstable when Compose cannot know about changes inside it, for example a class with a `var` field or a plain `List`. With strong skipping, on by default in newer Compose compilers, unstable parameters are compared by reference instead. So a new list with the same content still causes work.

Reading state late helps too. Compose has three phases: composition, layout and drawing. If a scroll position is read in a lambda such as `Modifier.offset { }`, only layout runs again, not composition. `derivedStateOf` helps when the input changes often but the result rarely does. Give lazy list items a `key`. Always measure in a release build, because debug builds are much slower.

```kotlin
@Composable
fun MessageList(messages: List<Message>) {
    val listState = rememberLazyListState()
    val showTopButton by remember {
        derivedStateOf { listState.firstVisibleItemIndex > 5 }
    }

    Box {
        LazyColumn(state = listState) {
            items(messages, key = { it.id }) { message ->
                MessageRow(message)
            }
        }
        if (showTopButton) TopButton(listState)
    }
}
```

Question: Why does the example use derivedStateOf for the button and not read the index directly?
Answer: The index changes often while scrolling, but the answer to whether it is above five changes rarely. derivedStateOf triggers recomposition only when that result changes, so scrolling causes less work.

## Surviving process death and doing work later
A ViewModel survives rotation, but not the end of the process. Android can stop an app in the background to free memory. When the user comes back, the system restores the last screen in a new process, and the memory of the ViewModel is gone. Save small facts, such as an id or typed text, in `SavedStateHandle`. Store real data in a database such as Room and load it again. Do not put large objects in saved state, because the size is limited and the app can crash.

To test this, use the developer option "Don't keep activities", or stop the background process from Android Studio and return to the app. Work that must finish even if the user leaves, such as an upload, does not belong in `viewModelScope`. Give it to WorkManager, which keeps it across restarts. It may retry or run late, so the work must be safe to repeat.

```kotlin
class EditViewModel(
    private val saved: SavedStateHandle,
    private val repo: NoteRepository,
) : ViewModel() {
    val draft: StateFlow<String> = saved.getStateFlow("draft", "")

    fun onTextChange(text: String) {
        saved["draft"] = text
    }

    fun save() {
        viewModelScope.launch { repo.save(draft.value) }
    }
}
```

Question: Text in a form survives rotation, but it is sometimes lost when the user returns after an hour. Why?
Answer: Android stopped the process in the background, and the memory of the ViewModel was lost. Keep the text in SavedStateHandle or a database, so it can be restored in the new process.
