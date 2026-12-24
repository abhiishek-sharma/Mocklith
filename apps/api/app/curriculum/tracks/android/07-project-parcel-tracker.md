---
title: Project: an offline parcel tracker
level: advanced
---

## Project step 1: plan, data and sync
You will build an app that tracks parcels. The user types a tracking code, sees all parcels with their state, and opens one for its history. The app must work without a network and tell the user when a parcel arrives. It is small enough for a few evenings and touches almost every lesson, so it is also a good project to show in an interview.

### Write down what it does

1. The list shows all parcels, sorted by day, also offline.
2. A new code is checked and saved at once. The server data comes when there is a network.
3. A pull refreshes. An error keeps the old list and shows a hint.
4. Every 12 hours, the app updates in the background and notifies the user about parcels that arrive today.
5. Rotation, a stopped process and an app update lose nothing.

### The structure

```text
app/src/main/kotlin/com/example/parcels/
  data/       ParcelEntity, ParcelDao, AppDatabase, ParcelApi,
              ParcelRepository, SyncWorker
  model/      Parcel, TrackingCode
  list/       ParcelsViewModel, ParcelsScreen
  detail/     DetailViewModel, DetailScreen
  di/         DataModule
  MainActivity.kt, ParcelsApp.kt, AppNavigation.kt
```

One Gradle module is enough here. The folders already have the borders where modules could be cut later.

### Rules in plain Kotlin

Start with what needs no Android. It can be tested in milliseconds.

```kotlin
enum class ParcelStatus { WAITING, ON_THE_WAY, DELIVERED }

data class Parcel(
    val id: String,
    val sender: String,
    val day: LocalDate?,
    val status: ParcelStatus,
)

@JvmInline
value class TrackingCode private constructor(val text: String) {
    companion object {
        private val pattern = Regex("[A-Z]{2}[0-9]{8}")

        fun parse(input: String): TrackingCode? {
            val clean = input.uppercase().filterNot { it.isWhitespace() }
            return if (pattern.matches(clean)) TrackingCode(clean) else null
        }
    }
}
```

Only `parse` can make a `TrackingCode`, so every function that takes one gets a valid code. `LocalDate` works from API level 26. For older versions, switch on "core library desugaring" in the build.

### The table

A parcel that the user added offline has no server data yet, so most columns have defaults. The column `notified` remembers that the user was told about the arrival.

```kotlin
@Entity(tableName = "parcels")
data class ParcelEntity(
    @PrimaryKey val id: String,
    val sender: String = "",
    val day: LocalDate? = null,
    val status: ParcelStatus = ParcelStatus.WAITING,
    val notified: Boolean = false,
)

data class ServerFields(
    val id: String,
    val sender: String,
    val day: LocalDate?,
    val status: ParcelStatus,
)

class Converters {
    @TypeConverter fun toText(day: LocalDate?): String? = day?.toString()
    @TypeConverter fun toDay(text: String?): LocalDate? =
        text?.let(LocalDate::parse)
}

@Dao
interface ParcelDao {
    @Query("SELECT * FROM parcels ORDER BY day IS NULL, day, id")
    fun observeAll(): Flow<List<ParcelEntity>>

    @Query("SELECT id FROM parcels WHERE status != 'DELIVERED'")
    suspend fun openIds(): List<String>

    @Query("SELECT * FROM parcels WHERE day = :day AND notified = 0")
    suspend fun arriving(day: LocalDate): List<ParcelEntity>

    @Query("UPDATE parcels SET notified = 1 WHERE id = :id")
    suspend fun markNotified(id: String)

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertNew(parcel: ParcelEntity): Long

    @Update(entity = ParcelEntity::class)
    suspend fun update(rows: List<ServerFields>)

    @Query("DELETE FROM parcels WHERE id = :id")
    suspend fun delete(id: String)
}
```

The tracking code is the key, so the same code cannot be saved twice. `insertNew` ignores a duplicate and then returns -1. `day IS NULL` is 0 or 1, so parcels without a day go to the end. A date as `2026-03-05` sorts correctly as text. Room stores the enum by its name.

`ServerFields` holds only the columns that the server knows. With `@Update(entity = ...)`, Room writes just these columns, so `notified` keeps its value. Updating whole rows would reset it at each refresh.

### The repository

```kotlin
class DefaultParcelRepository @Inject constructor(
    private val api: ParcelApi,
    private val dao: ParcelDao,
) : ParcelRepository {

    override val parcels: Flow<List<Parcel>> =
        dao.observeAll().map { rows -> rows.map { it.toParcel() } }

    override suspend fun add(code: TrackingCode): Boolean =
        dao.insertNew(ParcelEntity(id = code.text)) != -1L

    override suspend fun refresh(): Outcome<Unit> = safeCall {
        val fresh = coroutineScope {
            dao.openIds().map { id -> async { api.parcel(id) } }.awaitAll()
        }
        dao.update(fresh.map { it.toServerFields() })
    }

    override suspend fun takeArriving(day: LocalDate): List<Parcel> =
        dao.arriving(day)
            .onEach { dao.markNotified(it.id) }
            .map { it.toParcel() }
}
```

What if the user deletes a parcel while the request for it runs? `@Upsert` would bring it back. `@Update` changes only rows that still exist, so the parcel stays deleted. Think about such races whenever your code reads, waits and then writes.

`takeArriving` marks the parcels as notified before it returns them. If the process ends in between, a notification is lost. If it marked them afterwards, one could appear twice. Decide which mistake is less bad.

A thousand parcels would mean a thousand requests at once. Ask for a call that takes many codes, or limit the number with a `Semaphore`.

### The background job

```kotlin
@HiltWorker
class SyncWorker @AssistedInject constructor(
    @Assisted context: Context,
    @Assisted params: WorkerParameters,
    private val repository: ParcelRepository,
    private val clock: Clock,
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        val outcome = repository.refresh()
        repository.takeArriving(LocalDate.now(clock))
            .forEach { notifyDelivery(applicationContext, it) }
        return when (outcome) {
            is Outcome.Success -> Result.success()
            is Outcome.Failure ->
                if (runAttemptCount < 3) Result.retry() else Result.failure()
        }
    }
}
```

The notifications use the stored days, so they also work when the refresh fails. The clock is passed in, so a test can choose the day. The schedule from the lesson on background work starts it every 12 hours with a network constraint. After `add`, a one-time job with the same worker loads the new parcel as soon as there is a network.

### Exercise

A parcel was planned for Monday, and the user was notified on Monday. Then the shop moves it to Tuesday. On Tuesday, no notification comes. Find the reason and change the design.

### Solution

`notified` says only that the user was told, not for which day. After Monday it stays 1. Store the day instead.

```kotlin
// in ParcelEntity, in place of notified
val notifiedFor: LocalDate? = null,

// in ParcelDao
@Query(
    "SELECT * FROM parcels WHERE day = :day " +
        "AND (notifiedFor IS NULL OR notifiedFor != :day)",
)
suspend fun arriving(day: LocalDate): List<ParcelEntity>

@Query("UPDATE parcels SET notifiedFor = :day WHERE id = :id")
suspend fun markNotified(id: String, day: LocalDate)
```

The check for `IS NULL` is needed, because in SQL a comparison with NULL is never true. A stored fact, such as a day, often lasts longer than a yes or no. If the app is already released, this change also needs a migration.

### Key points

- Start with the rules in plain Kotlin and with types that cannot hold wrong data.
- The database is the only source for the screen, and the refresh only writes to it.
- One worker with a network constraint handles new codes, errors and the regular update.
- Look for races when code reads, waits and then writes.

### Questions

Question: How does the app add a parcel without a connection?
Answer: The code is checked and stored in the database with empty details. The list shows it at once through the observed query. A WorkManager job with a network constraint loads the server data later, also after the app was closed.

Question: Why does the repository not send the notifications itself?
Answer: It should know only data. The worker decides when to refresh and what to show. So the screen can call the same refresh without causing notifications, and each part can be tested alone.

Question: Why is a clock passed into the worker?
Answer: The result depends on the present day. With a fixed clock, a test can check today, yesterday and a change of time zone without waiting or changing the device.

## Project step 2: screens, tests and release
The data part works without a screen. Now you add the list, the form and the tests, and you prepare the app for others.

### State of the list

The list comes from the database, and the refresh has its own small state. `combine` joins them.

```kotlin
data class ListState(
    val parcels: List<Parcel>? = null,
    val refreshing: Boolean = false,
    val error: DataError? = null,
)

@HiltViewModel
class ParcelsViewModel @Inject constructor(
    private val repository: ParcelRepository,
) : ViewModel() {
    private val refreshing = MutableStateFlow(false)
    private val error = MutableStateFlow<DataError?>(null)

    val state: StateFlow<ListState> =
        combine(repository.parcels, refreshing, error, ::ListState)
            .stateIn(
                viewModelScope,
                SharingStarted.WhileSubscribed(5_000),
                ListState(),
            )

    init { refresh() }

    fun refresh() {
        if (refreshing.value) return
        refreshing.value = true
        viewModelScope.launch {
            try {
                val outcome = repository.refresh()
                error.value = (outcome as? Outcome.Failure)?.error
            } finally {
                refreshing.value = false
            }
        }
    }

    fun onErrorShown() { error.value = null }
}
```

`::ListState` is the constructor as a function with three parameters. `parcels = null` means "not read yet", which is different from an empty list. The check at the start of `refresh` ignores a second pull. It is safe, because all of this runs on the main thread.

Here a data class is better than a sealed type: a list can be visible while it is refreshing and while an error is shown.

### The screen

```kotlin
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ParcelsContent(
    state: ListState,
    onRefresh: () -> Unit,
    onOpen: (String) -> Unit,
    onAdd: () -> Unit,
    onErrorShown: () -> Unit,
) {
    val host = remember { SnackbarHostState() }
    val errorText = state.error?.let { stringResource(it.textRes()) }
    LaunchedEffect(state.error) {
        if (errorText != null) {
            host.showSnackbar(errorText)
            onErrorShown()
        }
    }
    Scaffold(
        snackbarHost = { SnackbarHost(host) },
        floatingActionButton = {
            ExtendedFloatingActionButton(onClick = onAdd) {
                Text(stringResource(R.string.add_parcel))
            }
        },
    ) { inner ->
        PullToRefreshBox(
            isRefreshing = state.refreshing,
            onRefresh = onRefresh,
            modifier = Modifier.padding(inner).fillMaxSize(),
        ) {
            when {
                state.parcels == null -> LoadingBox()
                state.parcels.isEmpty() -> EmptyBox(onAdd)
                else -> ParcelList(state.parcels, onOpen)
            }
        }
    }
}
```

`textRes()` is a small `when` from `DataError` to a text resource. It belongs to the UI layer, so the data layer knows nothing about texts. `EmptyBox` must be able to scroll, or the pull gesture does nothing on an empty list. Put its content in a `LazyColumn` with one item.

### The form

The text of the field lives in the view model as Compose state. The check happens on Save, not on each letter, so the user is not told off while still typing.

```kotlin
class AddViewModel(
    private val repository: ParcelRepository,
    private val saved: SavedStateHandle,
    private val startSync: () -> Unit,
) : ViewModel() {
    var text by mutableStateOf(saved["text"] ?: "")
        private set
    var problem by mutableStateOf<AddProblem?>(null)
        private set

    fun onTextChange(new: String) {
        text = new
        saved["text"] = new
        problem = null
    }

    fun save(onDone: () -> Unit) {
        val code = TrackingCode.parse(text)
        if (code == null) { problem = AddProblem.WRONG_FORMAT; return }
        viewModelScope.launch {
            if (repository.add(code)) { startSync(); onDone() }
            else problem = AddProblem.ALREADY_SAVED
        }
    }
}
```

`SavedStateHandle` keeps the text if the process ends. `startSync` hides WorkManager behind a function, so the test needs no Android.

### Tests that pay off

```kotlin
class AddViewModelTest {
    @get:Rule val mainRule = MainDispatcherRule()
    private val repository = FakeParcelRepository()
    private var syncs = 0
    private val viewModel =
        AddViewModel(repository, SavedStateHandle()) { syncs++ }

    @Test
    fun `a code with spaces and small letters is accepted`() = runTest {
        viewModel.onTextChange("ab 1234 5678")
        var done = false
        viewModel.save { done = true }
        assertTrue(done)
        assertEquals(1, syncs)
    }

    @Test
    fun `a second save of the same code reports a problem`() = runTest {
        repeat(2) {
            viewModel.onTextChange("AB12345678")
            viewModel.save { }
        }
        assertEquals(AddProblem.ALREADY_SAVED, viewModel.problem)
        assertEquals(1, syncs)
    }
}
```

The fake from the testing lesson grows with the interface: its `add` takes a `TrackingCode` and returns false for a code that it already holds.

Then add: a DAO test for the order and for duplicates, a repository test with MockWebServer for a 500 answer, and Compose tests for the empty, loading and filled list. One test of the whole app adds a code and finds it in the list.

### Ready for others

1. Try TalkBack: a row should read "Book shop, arrives Monday", as one item.
2. Test on a small phone and on a tablet. With an expanded window, show list and detail side by side.
3. Turn on R8, write a Baseline Profile and measure the cold start.
4. Write a README with the structure, two pictures and the decisions: why offline first, why one module, what you would do next.

The decisions in the README are what an interviewer will ask about.

### Exercise

A tester reports: "I pull to refresh, rotate the phone during the refresh, and the circle disappears." Check the code and say if this can happen.

### Solution

Not with this code. `refreshing` lives in the view model, which survives the rotation, and the request runs in `viewModelScope`. The new activity collects `state` and gets the present value at once. It would happen if `refreshing` were kept with `remember` in the composable. Before answering, I would test it with a slow server. If the circle does disappear, I would look for a view model that is created again, for example by a constructor call in the composable.

### Key points

- Join the database flow and small UI flags with `combine` into one state.
- Tell "not loaded" and "empty" apart.
- Hide system services behind small functions or interfaces, so that view models are easy to test.
- Finish with accessibility, large screens, a release build and a README that explains decisions.

### Questions

Question: How do you show old data and an error at the same time?
Answer: The list and the error are separate parts of one state. The list always comes from the database, and a failed refresh only sets the error, which appears as a short message. A sealed type with either list or error could not express this.

Question: Why is null used for parcels that are not loaded yet?
Answer: An empty list means that the user has no parcels, and the screen then shows a hint. Before the first read we do not know that. If both looked the same, the hint would appear for a moment at each start.

Question: Which tests would you write first for this app, and why?
Answer: Fast local tests for the tracking code, the view models and the mapping, because the rules live there. Then a few tests of the DAO and the repository with a fake server. At the end, one test of the most important path through the whole app.
