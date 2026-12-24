---
title: Going further
level: intermediate
---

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

### Key points

- The ViewModel survives when the activity is destroyed, for example on rotation.

### Questions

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

### Key points

- It decides when the coroutine restarts.

### Questions

Question: What does the key of a LaunchedEffect control?
Answer: It decides when the coroutine restarts. If the key changes, the running coroutine is cancelled and a new one starts. If it stays the same, recomposition does not touch the running work.
