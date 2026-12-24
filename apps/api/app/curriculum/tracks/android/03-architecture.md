---
title: App architecture
level: intermediate
---

## View models and one state for the screen
If a composable loads data, keeps it and decides what to do with errors, it soon becomes hard to read and impossible to test. And after a rotation, all of it is lost. A **ViewModel** is a class that holds the state and the logic of one screen. It survives configuration changes, while the activity is destroyed and created again.

### One type for the whole screen

First describe what the screen can look like. A sealed type or a data class works well.

```kotlin
sealed interface ParcelsState {
    data object Loading : ParcelsState
    data class Ready(
        val parcels: List<Parcel>,
        val refreshing: Boolean = false,
    ) : ParcelsState
    data class Failed(val message: String) : ParcelsState
}
```

Compare this with three separate values: `isLoading`, `parcels` and `error`. They allow mixtures that make no sense, such as loading and failed at once. With one type, each state is complete, and a `when` in the screen covers all of them.

Use a sealed type when the cases exclude each other. Use one data class when the parts change independently, as in a form with many fields.

### The view model

```kotlin
class ParcelsViewModel(
    private val repository: ParcelRepository,
) : ViewModel() {
    private val _state = MutableStateFlow<ParcelsState>(ParcelsState.Loading)
    val state: StateFlow<ParcelsState> = _state.asStateFlow()

    init { load() }

    fun load() {
        viewModelScope.launch {
            _state.value = ParcelsState.Loading
            _state.value = try {
                ParcelsState.Ready(repository.parcels())
            } catch (e: IOException) {
                ParcelsState.Failed("No connection")
            }
        }
    }
}
```

- `_state` can be changed only inside the class. The screen sees the read-only `StateFlow`.
- `viewModelScope` is a coroutine scope that is cancelled when the user leaves the screen for good. Its dispatcher is the main thread, so the repository must move blocking work away.
- `catch` names `IOException`. A wide `catch` would also swallow the cancellation of the coroutine.

### The screen

Split it into two composables. One knows the view model, and the other knows only values.

```kotlin
@Composable
fun ParcelsScreen(
    viewModel: ParcelsViewModel,
    onOpen: (String) -> Unit,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    ParcelsContent(state, onRetry = viewModel::load, onOpen = onOpen)
}

@Composable
fun ParcelsContent(
    state: ParcelsState,
    onRetry: () -> Unit,
    onOpen: (String) -> Unit,
) {
    when (state) {
        ParcelsState.Loading -> LoadingBox()
        is ParcelsState.Failed -> ErrorBox(state.message, onRetry)
        is ParcelsState.Ready ->
            if (state.parcels.isEmpty()) EmptyBox()
            else ParcelList(state.parcels, onOpen)
    }
}
```

`collectAsStateWithLifecycle` turns the flow into Compose state and stops collecting while the app is in the background. `collectAsState` would go on. `ParcelsContent` can be shown in a preview and tested with any state.

This pattern has a name: **unidirectional data flow**. State goes from the view model to the screen, and events go from the screen to the view model.

### Get a view model

Never call the constructor in a composable, because then the object is new after each rotation. `viewModel()` looks it up in a store that belongs to the activity or to a screen of the navigation. If the constructor has parameters, you give a factory, or a library such as Hilt creates it.

```kotlin
val viewModel: ParcelsViewModel = viewModel(
    factory = viewModelFactory {
        initializer { ParcelsViewModel(repository) }
    },
)
```

### What does not belong in a view model

- An activity, a view, or a context of an activity. The view model lives longer, so they could not be freed.
- Composables and navigation objects.
- Formatted texts with a fixed language. Pass a resource id or a type, and let the screen read the text.

### State that survives the end of the process

The memory of a view model is lost when the system ends the process. Small inputs, such as an id or a search text, go into `SavedStateHandle`.

```kotlin
class SearchViewModel(
    private val saved: SavedStateHandle,
    repository: ParcelRepository,
) : ViewModel() {
    val query: StateFlow<String> = saved.getStateFlow("query", "")

    val results: StateFlow<List<Parcel>> = query
        .debounce(300)
        .flatMapLatest { repository.search(it) }
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            emptyList(),
        )

    fun onQueryChange(text: String) { saved["query"] = text }
}
```

Only the query is saved. The results are calculated from it, so they come back by themselves. `WhileSubscribed(5_000)` stops the work five seconds after the screen disappears. A rotation is shorter than that, so nothing starts again.

For the text of a field that the user is typing in, prefer Compose state (`mutableStateOf` in the view model) or a `TextFieldState`. A value that travels through a slow flow can come back late, and the cursor jumps.

### One-time events

"Show a message once" and "go to the next screen" are not states. A common answer is to put them into the state and let the screen report when it is done, for example `message: String?` with a function `onMessageShown()`. The message then survives a rotation, and it is not lost if nobody listens at that moment.

### Exercise

A sign-in screen has an email, a running request and an error. Write its state as a data class, with a calculated property that says if the button is active. Write the function `onEmailChange` of the view model.

### Solution

```kotlin
data class SignInState(
    val email: String = "",
    val sending: Boolean = false,
    val error: String? = null,
) {
    val canSend: Boolean get() = "@" in email && !sending
}

class SignInViewModel : ViewModel() {
    private val _state = MutableStateFlow(SignInState())
    val state = _state.asStateFlow()

    fun onEmailChange(text: String) {
        _state.update { it.copy(email = text, error = null) }
    }
}
```

The parts change independently here, so a data class fits better than a sealed type. `canSend` is calculated and can never disagree with the other values. The old error goes away when the user corrects the input.

### Key points

- A view model holds state and logic of a screen and survives rotation, but not the end of the process.
- Offer one read-only `StateFlow` with one type for the whole screen.
- Read it with `collectAsStateWithLifecycle`.
- Never keep an activity, a view or a composable in a view model.
- Small inputs go into `SavedStateHandle`, and results are calculated from them.

### Questions

Question: Why must a ViewModel not hold a reference to an activity?
Answer: The ViewModel survives when the activity is destroyed, for example on rotation. The reference would keep the old activity and its views in memory, which is a leak.

Question: What is unidirectional data flow?
Answer: State goes only from the view model to the screen, and events go only from the screen to the view model. There is one owner of the state, so each change can be followed and tested.

Question: Why collectAsStateWithLifecycle and not collectAsState?
Answer: It stops collecting when the screen is not visible and starts again when it is. Location updates or database queries then do not run for a screen that nobody sees, which saves battery.

Question: When do you model screen state as a sealed type and when as a data class?
Answer: A sealed type fits when the cases exclude each other, such as loading, ready and failed. A data class fits when parts change independently, such as the fields of a form.

## Side effects in composables
A composable may run many times or stop halfway. So a request, a timer or a listener must not stand in its body. Such work is called a **side effect**, because it changes something outside the function. Compose has special functions that run it at a controlled moment.

### Choose the right one

| Function | Runs | Use it for |
|---|---|---|
| `LaunchedEffect(key)` | a coroutine, when it appears or the key changes | animations, timers, collecting events |
| `rememberCoroutineScope()` | when you launch, for example in a click | work that starts with an action |
| `DisposableEffect(key)` | setup and cleanup | listeners, receivers |
| `SideEffect` | after each successful recomposition | pass a value to code outside Compose |
| `produceState` | a coroutine that writes a state | turn a callback or a suspend call into state |
| `rememberUpdatedState(x)` | no effect, keeps the newest value | long effects that must not restart |

### LaunchedEffect and its key

```kotlin
@Composable
fun CodeExpiry(code: String, onExpired: () -> Unit) {
    var seconds by remember(code) { mutableIntStateOf(30) }
    val currentOnExpired by rememberUpdatedState(onExpired)

    LaunchedEffect(code) {
        while (seconds > 0) {
            delay(1000)
            seconds--
        }
        currentOnExpired()
    }
    Text("Valid for $seconds s")
}
```

The coroutine starts when the composable appears. When `code` changes, it is cancelled and a new one starts. When the composable leaves the screen, it is cancelled. A normal recomposition does not touch it, though `seconds` changes each second.

Choose keys with care:

- If a value used inside should restart the work, make it a key.
- If a key changes too often, the work starts again all the time and never finishes.
- If the work must go on but use the newest value, wrap the value in `rememberUpdatedState`. Here, a parent that passes a new lambda each time does not restart the countdown, and at the end the newest lambda is called.
- `LaunchedEffect(Unit)` runs once for each time the composable appears.

It also runs again after a rotation, because the activity is new. So do not use it to load the data of a screen. Loading belongs in the view model, which survives.

### Work after a click

Effects are for things that happen because something is **on the screen**. If the user does something, start the work in the click handler.

```kotlin
val scope = rememberCoroutineScope()
IconButton(
    onClick = { scope.launch { listState.animateScrollToItem(0) } },
) { Icon(painterResource(R.drawable.ic_up), "To the top") }
```

This scope ends when the composable leaves the screen. Do not save data in it. If the user taps Save and goes back at once, the save would be cancelled. Call a function of the view model for that.

Never launch a coroutine directly in the body of a composable. It would start again at each recomposition.

### Cleaning up

Everything that is registered must be removed. `DisposableEffect` forces you to write the cleanup.

```kotlin
@Composable
fun KeepScreenOn() {
    val view = LocalView.current
    DisposableEffect(view) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }
}
```

`onDispose` runs when a key changes and when the composable leaves the screen. If you use `KeepScreenOn()` on the map screen only, the setting ends with that screen. A composable without any visible output is fine for this purpose.

### Reacting to state from a coroutine

`snapshotFlow` turns Compose state into a flow. You can then use flow operators.

```kotlin
LaunchedEffect(listState) {
    snapshotFlow { listState.firstVisibleItemIndex }
        .map { index -> index > 20 }
        .distinctUntilChanged()
        .filter { it }
        .collect { onDeepScroll() }
}
```

Without it, reading the scroll position in the composable would run it again for each small movement.

### A typical bug

```kotlin
@Composable
fun MessageBar(message: String?, host: SnackbarHostState, onShown: () -> Unit) {
    LaunchedEffect(message) {
        if (message != null) {
            host.showSnackbar(message)
            onShown()
        }
    }
}
```

This version is right. If `onShown` were called before `showSnackbar`, the state would set the message to null, the key would change, and the effect would be cancelled before the bar appears. If the same text comes twice in a row without a null in between, the key does not change and nothing is shown. An id for each message solves that.

### Exercise

A composable gets a `Player` with `start()` and `stop()`. Playing should run while the composable is on the screen and the parameter `playing` is true. Write it.

### Solution

```kotlin
@Composable
fun PlayerEffect(player: Player, playing: Boolean) {
    DisposableEffect(player, playing) {
        if (playing) player.start()
        onDispose { if (playing) player.stop() }
    }
}
```

Both values are keys. When `playing` becomes false, the cleanup of the earlier run stops the player. The `playing` in `onDispose` is the value of that run, so the pair of start and stop always matches.

### Key points

- Side effects never stand directly in the body of a composable.
- `LaunchedEffect` restarts when a key changes and is cancelled when the composable leaves.
- Work after a click uses `rememberCoroutineScope` or a view model.
- `DisposableEffect` pairs a setup with its cleanup.
- `rememberUpdatedState` gives a long effect the newest value without a restart.

### Questions

Question: What does the key of a LaunchedEffect control?
Answer: It decides when the coroutine restarts. If the key changes, the running coroutine is cancelled and a new one starts. If it stays the same, recomposition does not touch the running work.

Question: What is the difference between LaunchedEffect and rememberCoroutineScope?
Answer: LaunchedEffect starts by itself when the composable appears or a key changes. rememberCoroutineScope gives you a scope for a coroutine that you start in an event handler. Both end when the composable leaves the screen.

Question: Why should data loading not start in LaunchedEffect(Unit)?
Answer: The effect runs again each time the composable appears, also after a rotation, so the data is loaded again and the old request is cancelled. A view model survives the rotation and keeps the data.

Question: When do you need rememberUpdatedState?
Answer: When a long effect should not restart but must use the newest version of a value or callback, for example a lambda that is called after a delay. Without it, the effect keeps the value from its start.

## Navigation between screens
An app has many screens, and the user expects the back gesture to lead to the one before. The library **Navigation Compose** keeps a stack of screens, passes arguments and connects links from outside.

### Routes and the graph

Each screen has a **route**. In current versions of the library, a route is a serializable type. Its properties are the arguments.

```kotlin
@Serializable data object ParcelsRoute
@Serializable data class DetailRoute(val id: String)
@Serializable data object SettingsRoute

@Composable
fun AppNavigation() {
    val nav = rememberNavController()
    NavHost(navController = nav, startDestination = ParcelsRoute) {
        composable<ParcelsRoute> {
            ParcelsScreen(
                viewModel = hiltViewModel(),
                onOpen = { id -> nav.navigate(DetailRoute(id)) },
            )
        }
        composable<DetailRoute> {
            DetailScreen(
                viewModel = hiltViewModel(),
                onBack = { nav.popBackStack() },
            )
        }
        composable<SettingsRoute> { SettingsScreen() }
    }
}
```

`navigate` puts a screen on top of the **back stack**, and `popBackStack` removes it. The compiler checks that `DetailRoute` gets its `id`. Older code uses text routes such as `"detail/{id}"`, where a spelling mistake is found only at run time.

Screens do not know the `NavController`. They get functions such as `onOpen`. So they can be tested and reused, and all navigation stands in one place.

Newer projects may use Navigation 3, a separate library in which the back stack is a list that you own. The ideas of this lesson, small arguments, callbacks and saved stacks, stay the same.

### Pass small arguments

Pass an id, not a whole object. The arguments are written into the saved state, which is limited, and a copy of the object could be out of date. The next screen loads its data by the id. Its view model reads the route from the saved state.

```kotlin
class DetailViewModel(
    saved: SavedStateHandle,
    repository: ParcelRepository,
) : ViewModel() {
    private val route = saved.toRoute<DetailRoute>()

    val parcel: StateFlow<Parcel?> = repository.parcel(route.id)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)
}
```

Each entry of the back stack has its own store of view models. The view model of the detail screen is cleared when the user leaves it, and the one of the list stays, because the list is still in the stack.

### Control the back stack

| Goal | How |
|---|---|
| no second copy of the screen on top | `launchSingleTop = true` |
| remove screens up to a target | `popUpTo(route)` |
| remove the target as well | `popUpTo(route) { inclusive = true }` |
| keep the state of a tab and restore it | `saveState = true` and `restoreState = true` |

After a sign-in, the back gesture must not lead to the sign-in screen:

```kotlin
nav.navigate(ParcelsRoute) {
    popUpTo(SignInRoute) { inclusive = true }
}
```

For tabs at the bottom, combine all of them:

```kotlin
fun NavController.openTab(route: Any) = navigate(route) {
    popUpTo(graph.findStartDestination().id) { saveState = true }
    launchSingleTop = true
    restoreState = true
}
```

Without `popUpTo`, each change of tab adds a screen, and the user must go back through all of them. With `saveState`, the scroll position of each tab returns.

### Deep links

A **deep link** opens a certain screen from outside, for example from a mail or a notification. You declare the address at the destination and in the manifest.

```kotlin
composable<DetailRoute>(
    deepLinks = listOf(
        navDeepLink<DetailRoute>(basePath = "https://example.com/parcels"),
    ),
) { DetailScreen(viewModel = hiltViewModel(), onBack = {}) }
```

```xml
<intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="https"
        android:host="example.com"
        android:pathPrefix="/parcels" />
</intent-filter>
```

With `autoVerify`, Android checks a file called `assetlinks.json` on your site. If it names your app, the link opens the app directly. Such verified links are called **App Links**. Everything in a link comes from outside, so treat it as untrusted: check the id, and check that the user is signed in and may see the item.

### Signed in or not

Do not send the user from screen to screen to check the sign-in. Keep the session in one state flow and choose the content from it. The start destination of the graph should stay fixed. A common way is one `when` above the `NavHost`: a splash while the session loads, a small graph for signed-out users and the main graph for the others.

### Exercise

A shop app has the screens Cart, Address, Payment and Done. After Done, the back gesture should lead to Home, and none of the order screens may appear again. Write the call that opens Done.

### Solution

```kotlin
nav.navigate(DoneRoute(orderId)) {
    popUpTo<HomeRoute> { inclusive = false }
}
```

`popUpTo` removes Cart, Address and Payment, and Home stays because `inclusive` is false. Then Done is added on top. If the user could go back to Payment, they might pay twice. The server should still refuse a second payment for the same order.

### Key points

- `NavHost` maps routes to composables, and `navigate` and `popBackStack` change the stack.
- Pass ids as arguments and load the data by the id.
- Give screens callbacks, not the controller.
- `popUpTo` cleans the stack, and `saveState` with `restoreState` keeps tabs.
- Check everything that arrives through a deep link.

### Questions

Question: Why pass an id and not a whole object to the next screen?
Answer: Arguments are stored in the saved state, which has a small size limit, and a passed object is a copy that can be out of date. With an id, the next screen reads the present data from the repository, also after the process was restored.

Question: How do you stop the user from going back to the sign-in screen?
Answer: Navigate with popUpTo the sign-in route and inclusive true. This removes the sign-in screen from the back stack before the new screen is added.

Question: Why should screens not receive the NavController?
Answer: With callbacks such as onOpen, a screen does not depend on the navigation library. It can be shown in a preview, tested and used in another graph, and all routes stay in one place.

Question: What is the difference between a deep link and an App Link?
Answer: A deep link is any address that opens a screen of the app. An App Link is an https link whose domain has confirmed the app with a file on the site, so Android opens the app directly and no other app can claim it.

## Layers, repositories and dependency injection
In a small app, a view model can call the network directly. When the app grows, the same data is needed on three screens, an offline copy is added, and tests need fake data. A clear structure keeps this under control.

### Three layers

| Layer | Contains | Knows about |
|---|---|---|
| UI | composables, view models, UI state | the layers below |
| Domain (optional) | use cases, business rules in plain Kotlin | interfaces of the data layer |
| Data | repositories, network, database | nothing above it |

Dependencies point in one direction, downwards. The data layer never knows which screen uses it. A **repository** is the door to one kind of data. It hides where the data comes from.

```kotlin
interface ParcelRepository {
    fun parcels(): Flow<List<Parcel>>
    suspend fun refresh()
    suspend fun add(code: String)
}

class DefaultParcelRepository(
    private val api: ParcelApi,
    private val dao: ParcelDao,
) : ParcelRepository {
    override fun parcels(): Flow<List<Parcel>> =
        dao.observeAll().map { rows -> rows.map { it.toParcel() } }

    override suspend fun refresh() {
        dao.replaceAll(api.parcels().map { it.toEntity() })
    }

    override suspend fun add(code: String) {
        dao.insert(api.track(code).toEntity())
    }
}
```

Three types for one parcel look like too much: the JSON from the server, the row in the database and `Parcel` for the app. They change for different reasons. If the server renames a field, only the first type and its mapping change. In a very small app, one type can be enough.

Everything that a repository offers should be safe to call from the main thread.

### Use cases

A **use case** is a class with one job from the business, such as `CalculateDeliveryFee`. It helps when several view models need the same rule, or when a rule combines two repositories. If it would only pass a call on, leave it out.

### Dependency injection

`DefaultParcelRepository` does not create its `api`. It receives it. This is **dependency injection**: an object gets what it needs from outside. The gain is that a test can pass a fake, and that one shared object, such as the database, is made in one place.

You can do this by hand. A class that creates and holds the shared objects lives in the `Application`. For a large app, a library does the work. On Android, this is mostly **Hilt**, which creates code during the build and reports a missing object as a build error.

```kotlin
@HiltAndroidApp
class ParcelsApp : Application()

@AndroidEntryPoint
class MainActivity : ComponentActivity()

@HiltViewModel
class ParcelsViewModel @Inject constructor(
    private val repository: ParcelRepository,
) : ViewModel()

@Module
@InstallIn(SingletonComponent::class)
abstract class DataModule {
    @Binds
    abstract fun repository(impl: DefaultParcelRepository): ParcelRepository

    companion object {
        @Provides
        @Singleton
        fun database(@ApplicationContext context: Context): AppDatabase =
            Room.databaseBuilder(context, AppDatabase::class.java, "app.db")
                .build()

        @Provides
        fun parcelDao(database: AppDatabase): ParcelDao = database.parcelDao()
    }
}
```

| Annotation | Meaning |
|---|---|
| `@Inject constructor` | Hilt may create this class with this constructor |
| `@Binds` | use this implementation for this interface |
| `@Provides` | call this function to create the object, for classes that you do not own |
| `@Singleton` | one object for the whole app |
| `@InstallIn` | in which container, and so for how long, the rules hold |

`DefaultParcelRepository` needs `@Inject constructor` too. In a composable, `hiltViewModel()` gets the view model with everything it needs. Use a scope such as `@Singleton` only for objects that are expensive or hold shared state. Others can be made new each time.

**Koin** is a common alternative that wires objects with a Kotlin DSL while the app runs. It is simpler to set up, but by default mistakes appear later, at run time. It also works in multiplatform projects.

### One source of truth

Each piece of data should have one owner. If a list and a detail screen each keep their own copy, one of them is soon wrong. Let the database or one repository own the data, and let every screen observe it. A change then reaches all of them. The lesson on offline data uses this idea.

### Folders and modules

In a small app, group files by feature: `parcels/`, `detail/`, `settings/`, with `data/` for the shared part. This is easier to work with than folders called `viewmodels` and `screens`, because one change touches one folder. Large apps split into Gradle modules such as `:feature:parcels` and `:core:data`. Modules build in parallel, and they stop one feature from reaching into another.

### Exercise

A view model calls `Retrofit.Builder()` itself, and another one does the same. Name three problems and describe the repair.

### Solution

1. A test cannot replace the network. 2. Two HTTP clients mean two connection pools and two places for settings such as the sign-in header. 3. The view model knows details of the server, so a change there reaches the UI layer.

Repair: write a repository interface and an implementation that receives the API in its constructor. Create the API once in a module with `@Singleton`. The view models receive the repository, and tests pass a fake.

### Key points

- Dependencies point from the UI to the data, never back.
- A repository hides where data comes from and is safe to call from the main thread.
- Add use cases only for shared or combined rules.
- Dependency injection passes objects in, which makes fakes and shared objects easy.
- Every piece of data has one owner that all screens observe.

### Questions

Question: What is the job of a repository?
Answer: It is the only door to one kind of data. It decides whether the data comes from the network, the database or memory, and it turns their types into types of the app. View models need not know any of this.

Question: What does dependency injection give you, even without a library?
Answer: Classes receive the objects they need and do not create them. Tests can pass fakes, shared objects are made once in one place, and the constructor shows what a class depends on.

Question: What is the difference between Binds and Provides in Hilt?
Answer: Binds connects an interface with an implementation that Hilt can already create. Provides is a function that you write to create an object, which you need for classes you do not own, such as a database or an HTTP client.

Question: When would you leave out the domain layer?
Answer: When the use cases would only pass calls to a repository. The layer pays off when rules are shared by several view models or combine several repositories.
