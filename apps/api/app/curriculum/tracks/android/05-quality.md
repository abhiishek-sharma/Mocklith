---
title: Testing, performance and security
level: advanced
---

## Test logic, screens and databases
Trying an app by hand after each change is slow, and people forget cases. Android has two kinds of tests. **Local tests** in `src/test` run on your computer in seconds. **Instrumented tests** in `src/androidTest` run on a device or an emulator and can use the real system. Put as much as possible into the first kind.

### What to test where

| Subject | Kind of test |
|---|---|
| rules, mappers, view models | local, with fakes |
| DAO queries and migrations | instrumented, or local with Robolectric |
| single composables and screens | Compose test, on a device or with Robolectric |
| the most important paths through the app | a few instrumented tests of the whole app |

**Robolectric** is a library that imitates Android on your computer. It is faster than an emulator and good enough for many tests.

### Test a view model

`viewModelScope` uses the main dispatcher, which does not exist on your computer. Replace it before each test with a rule.

```kotlin
class MainDispatcherRule(
    private val dispatcher: TestDispatcher = UnconfinedTestDispatcher(),
) : TestWatcher() {
    override fun starting(description: Description) =
        Dispatchers.setMain(dispatcher)

    override fun finished(description: Description) =
        Dispatchers.resetMain()
}

class FakeParcelRepository : ParcelRepository {
    val rows = MutableStateFlow<List<Parcel>>(emptyList())
    var failure: IOException? = null

    override fun parcels(): Flow<List<Parcel>> = rows
    override suspend fun refresh() { failure?.let { throw it } }
    override suspend fun add(code: String) {
        rows.update { it + Parcel(id = code, sender = "Shop", day = "Mon") }
    }
}
```

A **fake** is a small working version of the interface. The test controls it through `rows` and `failure`.

```kotlin
class AddParcelViewModelTest {
    @get:Rule val mainRule = MainDispatcherRule()
    private val repository = FakeParcelRepository()

    @Test
    fun `an added parcel appears in the list`() = runTest {
        val viewModel = ParcelsViewModel(repository)
        backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) {
            viewModel.state.collect()
        }

        viewModel.add("AB12345678")

        val state = viewModel.state.value as ParcelsState.Ready
        assertEquals(listOf("AB12345678"), state.parcels.map { it.id })
    }
}
```

This view model observes `repository.parcels()` with `stateIn`. With `WhileSubscribed`, the flow runs only while someone collects, so the test starts a collector in `backgroundScope`. If you forget it, the state stays at its first value, and the test fails for a reason that is hard to see.

### Test a screen

A Compose test does not look for pixels. It searches the **semantics tree**, the same description that a screen reader uses: texts, roles and states.

```kotlin
class ParcelsContentTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun retryIsOfferedAfterAnError() {
        var retries = 0
        compose.setContent {
            AppTheme {
                ParcelsContent(
                    state = ParcelsState.Failed("No connection"),
                    onRetry = { retries++ },
                    onOpen = {},
                )
            }
        }

        compose.onNodeWithText("No connection").assertIsDisplayed()
        compose.onNodeWithText("Try again").performClick()
        compose.runOnIdle { assertEquals(1, retries) }
    }
}
```

There are three steps: **find** a node (`onNodeWithText`, `onNodeWithContentDescription`, `onNodeWithTag`), **act** (`performClick`, `performTextInput`, `performScrollTo`) and **check** (`assertIsDisplayed`, `assertIsEnabled`). The rule waits by itself until composition and animations are finished. For other work, use `compose.waitUntil { ... }` and never a fixed `Thread.sleep`.

Search by text or description, as a user would. If there is nothing to search for, add `Modifier.testTag("total")`. When a node is not found, `compose.onRoot().printToLog("TREE")` shows what the tree holds. A row that merges its children appears as one node; `useUnmergedTree = true` shows the parts.

Because `ParcelsContent` takes only values, every state can be tested without a network. This is the reward for splitting the screen in two.

### Test the database

Use a real database in memory, not a fake. The point is to test the SQL.

```kotlin
@RunWith(AndroidJUnit4::class)
class ParcelDaoTest {
    private val db = Room.inMemoryDatabaseBuilder(
        ApplicationProvider.getApplicationContext(),
        AppDatabase::class.java,
    ).build()

    @After fun close() = db.close()

    @Test
    fun archivedParcelsAreHidden() = runTest {
        val dao = db.parcelDao()
        dao.upsertAll(listOf(ParcelEntity("1", "Shop", "Mon")))
        dao.archive("1")
        assertEquals(emptyList<ParcelEntity>(), dao.observeAll().first())
    }
}
```

### Other useful tests

**MockWebServer** from OkHttp answers requests with prepared texts, so you can test your API interface with real HTTP, with a 500 answer or with broken JSON. **Screenshot tests** compare a picture of a composable with a saved one and find changes in the look. Run local tests on each change, and the slow device tests before a merge or at night.

### Exercise

Name the test kind and the main check for each: (a) the rule that a tracking code has 10 characters, (b) the empty state of the list, (c) the migration from version 1 to 2.

### Solution

(a) A local test of a plain function with a list of good and bad codes, including 9 and 11 characters. (b) A Compose test that passes `ParcelsState.Ready(emptyList())` and checks that the hint is shown. (c) An instrumented test with `MigrationTestHelper`: create version 1 with a row, run the migration and check that the row is still there with the default for the new column.

### Key points

- Put rules into plain classes, so that fast local tests can check them.
- Replace the main dispatcher in view model tests, and collect the state while testing.
- Compose tests find nodes in the semantics tree, act and check.
- Test queries against a real in-memory database.
- Prefer fakes to mocks for your own interfaces.

### Questions

Question: Why does a view model test fail with a message about the main dispatcher?
Answer: viewModelScope uses Dispatchers.Main, which exists only on Android. Replace it with a test dispatcher through Dispatchers.setMain before the test and reset it afterwards, usually in a JUnit rule.

Question: How does a Compose test find an element?
Answer: It searches the semantics tree, which describes the elements for accessibility and tests. You search by text, content description, role or a test tag. Elements that a screen reader cannot understand are also hard to test.

Question: A StateFlow made with stateIn and WhileSubscribed never changes in a test. Why?
Answer: Nobody collects it, so the source flow never starts. Start a collector in backgroundScope before the action.

Question: When do you use a fake and when a mock?
Answer: A fake suits your own interfaces, because it behaves like the real thing and tests check results. A mock helps when you must verify that a certain call was made, or for types that are hard to imitate. Too many mocks tie tests to the inner details of the code.

## Recomposition, stability and skipping
Most Compose screens are fast enough without extra work. When one is not, the reason is nearly always too much work per frame. At 60 frames per second you have about 16 ms for each, and at 120 only about 8. This lesson explains what costs time and how to do less.

### What can be skipped

When a composable runs again, Compose looks at each composable that it calls. If all parameters are the same as before, it **skips** the call. How it compares depends on the type.

- A **stable** type promises that its `equals` is reliable and that Compose is told about changes. Numbers, texts, function types and data classes with only `val` of stable types are stable. They are compared with `equals`.
- An **unstable** type makes no such promise, for example a class with a plain `var`, and also `List`, because behind it there may be a mutable list. These are compared by identity (`===`).

This is the behavior with **strong skipping**, which is on by default since the Compose compiler that comes with Kotlin 2.0.20. Before, a composable with an unstable parameter was never skipped.

What this means in practice: a new `List` with the same content still runs the row container again. Usually this is harmless, because its items are data classes and can be skipped. If it matters, use `ImmutableList` from `kotlinx.collections.immutable`, or mark your own class `@Immutable`. This annotation is a promise that the compiler does not check. If you break it, the screen shows old data.

### Read state late

Compose runs again what **reads** a state. A scroll position changes on every frame. If a large composable reads it, all of it runs on every frame.

```kotlin
@Composable
fun Header(scroll: ScrollState) {
    // reads in composition: runs again on every frame
    Text("Parcels", Modifier.offset(y = (-scroll.value / 2).dp))
}

@Composable
fun FastHeader(scroll: ScrollState) {
    // reads in the layout phase: no recomposition
    Text("Parcels", Modifier.offset { IntOffset(0, -scroll.value / 2) })
}
```

The version with a lambda reads the value later, in the layout phase. Composition does not run at all. The same is true for `Modifier.graphicsLayer { alpha = ... }` and `drawBehind { }`, which run in the drawing phase. For everything that changes on each frame, prefer the version with a lambda.

You can also pass a function: `progress: () -> Float`. Then only the composable that calls it reads the state, not the parents in between.

### derivedStateOf

Use it when an input changes often but the result rarely does.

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

The index changes all the time while scrolling, but the answer changes only at row 5. Only then does the composable run again. `derivedStateOf` has its own cost. For a value that changes as often as its input, such as a joined name, use a plain calculation or `remember(first, last) { ... }`.

### Work that does not belong in composition

- Sort and filter in the view model, not in the composable. If it must be there, use `remember` with keys.
- Do not create formatters or regular expressions in each row.
- Do not write to a state in the body after you have read it. This makes the function run again without end.
- Give lazy items a key and a content type.

### Measure

Do not guess. Always measure a **release build** on a real, not too fast device. A debug build is several times slower, because extra checks are on and the code is not optimized.

1. The **Layout Inspector** shows how often each composable ran and how often it was skipped.
2. A **system trace** in the profiler shows each frame and what took long. With composition tracing, it names the composables.
3. The compiler can write **reports** that list which classes are unstable and which functions cannot be skipped.
4. **Macrobenchmark** measures start time and scrolling on a device and gives numbers that you can compare before and after a change.

### Exercise

A clock row in a list shows "in 5 min" and gets `now: Long` as a parameter, which changes every second. The whole list runs again each second. Give two ways to improve it.

### Solution

First, change what is passed. Calculate the text in the view model and send a new list only when a text changes, which is once a minute. `StateFlow` drops equal states, so nothing happens in the other seconds.

Second, read later: pass `now: () -> Long`, and let only the small text composable call it. The list and the rows then do not read the state. The first way is better here, because it removes the work completely.

### Key points

- Compose skips a call when its parameters are the same: stable types by `equals`, unstable ones by identity.
- Reading a state decides what runs again, so read values that change fast in a lambda.
- `derivedStateOf` helps when the result changes less often than the input.
- Move sorting and filtering out of composition.
- Measure a release build on a real device before and after.

### Questions

Question: Why does the example use derivedStateOf for the button and not read the index directly?
Answer: The index changes often while scrolling, but the answer to whether it is above five changes rarely. derivedStateOf triggers recomposition only when that result changes, so scrolling causes less work.

Question: What makes a type unstable for Compose?
Answer: Compose cannot be sure that it learns about changes, for example a class with a normal var, a type from a module without the Compose compiler, or an interface such as List. Such parameters are compared by identity, so an equal copy still causes work.

Question: What is the benefit of Modifier.offset with a lambda?
Answer: The state is read in the layout phase and not in composition. When it changes, only layout and drawing run, and no composable function has to run again.

Question: Your screen stutters in the debug build. What is your first step?
Answer: I test a release build on a real device, because debug builds are much slower. Only if it still stutters do I record a trace, find the frame that takes too long and look at what runs in it.

## Startup, memory and a responsive app
Users notice three things: how long the app takes to open, whether it reacts, and whether it crashes. The store measures the same things and shows bad apps less often. This lesson covers the causes behind them.

### Kinds of start

| Start | What must happen |
|---|---|
| cold | new process, `Application`, activity, first frame |
| warm | the process exists, and the activity is created |
| hot | the activity comes back to the front |

In a cold start, everything counts: loading code, `Application.onCreate`, content providers of libraries, the first composition. To make it shorter:

- Do little in `Application.onCreate`. Many libraries start themselves there. Start what is not needed for the first screen later.
- Do not wait for the network before the first frame. Show saved data or the outline of the screen.
- Use the SplashScreen library for the first moment. Do not build a splash activity with a fixed waiting time.
- Ship a **Baseline Profile**.

### Baseline Profiles

Android does not turn all of your code into machine code at install. It interprets it first and compiles what runs often, so the first starts are the slowest. A **Baseline Profile** is a file in the app that lists the code of the important paths. Android compiles that code at install time. You create it with a test that opens the app and scrolls the main list:

```kotlin
class ProfileGenerator {
    @get:Rule val rule = BaselineProfileRule()

    @Test
    fun generate() = rule.collect(packageName = "com.example.parcels") {
        pressHome()
        startActivityAndWait()
        device.findObject(By.res("parcel_list")).fling(Direction.DOWN)
    }
}
```

The Gradle plugin for baseline profiles puts the result into the release build. Compose is itself a library that is delivered with your app, so it gains a lot from this.

### ANR: application not responding

The main thread handles touches, runs composition and calls the lifecycle methods. If it is blocked and does not react to an input for about 5 seconds, the system shows a dialog that the app is not responding. This is an **ANR**. Causes are reading files or databases on the main thread, `runBlocking`, waiting for a lock that a background thread holds, and slow broadcast receivers.

Find them early with **StrictMode** in debug builds:

```kotlin
if (BuildConfig.DEBUG) {
    StrictMode.setThreadPolicy(
        StrictMode.ThreadPolicy.Builder()
            .detectDiskReads()
            .detectDiskWrites()
            .detectNetwork()
            .penaltyLog()
            .build(),
    )
}
```

When you get an ANR report, read the stack of the thread `main` first. If it waits for a lock, search the report for the thread that holds it.

### Memory leaks

A **leak** is an object that is no longer needed but still reachable, so the garbage collector cannot free it. Typical chains on Android:

- a singleton that keeps an activity or a view
- a listener that was registered and never removed
- a coroutine in a scope that never ends and uses the screen in its lambda
- a view model that keeps a composable callback

The library **LeakCanary** in debug builds watches destroyed activities and shows the chain of references. Read it from top to bottom and find the first reference that should not be there. The memory profiler in Android Studio can write a **heap dump** that lists all objects. If two instances of `MainActivity` are left after a rotation, one of them leaks.

Large pictures are the second cause of memory problems, as you saw in the lesson on lists. The system calls `onTrimMemory` when memory is low; image libraries use it to empty their caches.

### Battery and data

- Join requests, and do sync work with WorkManager when the phone is charging or on Wi-Fi.
- Ask for the location only as exactly and as often as needed.
- Stop sensors and collectors when the screen is not visible.
- Ask the server for smaller pictures and for changes since the last time.

### Know what happens at your users

A fast phone on your desk proves little. The store console shows **Android vitals**: crash rate, ANR rate, slow starts. A crash reporting service groups crashes by their stack trace. Look at the numbers for the newest version after each release, sorted by device and Android version.

### Exercise

A cold start takes 4 seconds. The trace shows: 1.2 s in `Application.onCreate` with five libraries, 0.8 s reading a JSON file from the assets on the main thread, 1.5 s waiting for the first server answer behind a splash screen. Make a plan.

### Solution

1. Remove the wait for the server. Show the list from the database and refresh behind it. This saves 1.5 s and costs nothing.
2. Read the JSON file on `Dispatchers.IO`, or put its data into Room once. The first frame does not need it.
3. Ask of each library if the first screen needs it. Usually only crash reporting does. Start the others later.
4. Then add a Baseline Profile and measure with Macrobenchmark before and after, in a release build.

Start with the largest parts that are easiest to change, and measure after each step.

### Key points

- A cold start includes the process, the application object and the first frame, so keep each of them small.
- A Baseline Profile lets Android compile the important code at install time.
- An ANR means that the main thread was blocked for about five seconds.
- A leak is a chain of references to something finished, and LeakCanary shows the chain.
- Watch the numbers of real users, not only your own phone.

### Questions

Question: What is an ANR, and how do you find its cause?
Answer: The system reports that the app does not respond because the main thread did not handle input for about five seconds. I read the stack of the main thread in the report. It shows blocking work or a lock, and then I look for the thread that holds the lock.

Question: What does a Baseline Profile do?
Answer: It lists classes and methods of important paths, such as the start and the first scroll. Android compiles them when the app is installed, so the first runs do not have to be interpreted.

Question: How do you find a memory leak?
Answer: I use LeakCanary or a heap dump after opening and closing the screen a few times. An activity that still exists after it was destroyed is a leak. The chain of references shows who holds it, and that reference must be removed or made shorter lived.

Question: Why should you not start all libraries in Application.onCreate?
Answer: This code runs before the first frame on every cold start, also when the process starts only for a background job. Start what the first screen needs, and the rest later or on first use.

## Security in Android apps
A phone can be lost, shared or infected, and your APK can be downloaded and opened by anyone. Security on Android means three things: protect the data on the device, protect the way to the server, and do not trust what comes from outside.

### What the system gives you

Each app runs as its own user of the operating system in a **sandbox**. Other apps cannot read its files. Apps are signed, and an update must have the same signature. So data in `filesDir` is safe from normal apps. It is less safe on a rooted phone, in backups and in logs.

### Secrets do not belong in the app

Everything in the APK can be read: texts, resources and code. Shrinking the code makes this harder but not impossible. An API key for a paid service or a password for a database in the app is public. Keep such keys on your server, and let the app call the server. Some keys, for example for maps, are meant for apps. Limit them to your package name and signature in the console of the service.

### Store tokens

Do not write tokens as plain text into a preferences file. The **Android Keystore** holds keys that never leave it, on most phones inside special hardware. Create a key there and encrypt the token with it.

```kotlin
private const val ALIAS = "session"

private fun sessionKey(): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val generator = KeyGenerator.getInstance(
        KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore",
    )
    generator.init(
        KeyGenParameterSpec.Builder(
            ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build(),
    )
    return generator.generateKey()
}

fun encrypt(plain: ByteArray): ByteArray {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, sessionKey())
    return cipher.iv + cipher.doFinal(plain)
}
```

GCM also detects if the data was changed. The first 12 bytes are the random start value that decryption needs. Store the result in a file or in DataStore. Exclude this file from backups: the key does not move to a new phone, so the copy would be useless there. If decryption fails, delete the data and ask the user to sign in again.

Save only what you need. Never save the password of the user. Short-lived access tokens limit the damage.

### The way to the server

Android blocks plain HTTP by default for current target versions. Do not switch this off for the whole app. If you need it for a test server, allow that one host in a **network security config** that applies to debug builds. Never write a trust manager that accepts every certificate. It removes the protection completely, and such code often survives from a test into the release.

**Certificate pinning** makes the app accept only certain keys of your server. It protects against a false certificate authority. But when the server changes its key and the app does not know the new one, all users are locked out until they update. Use it only with a backup pin and a plan.

### Do not trust input

- **Exported components.** Every activity, service or receiver with `exported="true"` can be started by any app with any extras. Export only what must be open, and check the input.
- **Deep links.** Check ids and make sure that the signed-in user may see the item. The server must check too.
- **WebView.** Load only your own pages, leave JavaScript off if you do not need it, and be careful with `addJavascriptInterface`, which lets the page call your code.
- **SQL.** Use bound parameters, as Room does.
- **PendingIntent.** Make it immutable and explicit.
- **FileProvider.** Share a file through a content address with a permission for one app, never through a file path.

### Small leaks

Remove logs with personal data from the release. Set `FLAG_SECURE` on the window for screens with secrets, so that they do not appear in screenshots and in the list of recent apps. Mark copied secrets as sensitive in the clipboard. Decide with `android:dataExtractionRules` what may go into a backup.

To confirm important actions, the **BiometricPrompt** asks for a fingerprint or face. For sign-in, **Credential Manager** offers passkeys and saved passwords through one interface.

The app can be changed by an attacker on their own phone. So the server must check every right and every price. What the app checks is only for comfort. The **Play Integrity API** can tell your server if a request seems to come from your real app on a real device. It is one more signal, not a proof.

### Exercise

In a review you find: the token in `SharedPreferences` as plain text, an API key for payments in `strings.xml`, `DetailActivity` exported with an extra `userId`, and `Log.d("api", responseBody)`. Order them by danger and give the repairs.

### Solution

1. The payment key is readable by everyone who downloads the app. Replace it at once, because it must count as stolen, and move the payment call to the server.
2. The exported activity lets any app open a screen for any user id. Remove the export, take the id from the session, and let the server check it.
3. The token: encrypt it with a Keystore key and exclude it from backups.
4. The log: remove it from the release build, because it may contain personal data that crash tools or connected computers read.

### Key points

- Nothing in the APK is secret, so real secrets stay on the server.
- Encrypt tokens with a key from the Keystore, and keep them out of backups and logs.
- Keep HTTPS checks as they are, and use pinning only with a backup plan.
- Treat extras, links and web pages as untrusted input.
- The server makes the final decision about every right.

### Questions

Question: Where do you store an API key that must stay secret?
Answer: Not in the app. Resources, code and native libraries can all be read from the package. The key stays on a server of ours, and the app calls that server with the session of the user.

Question: What is the Android Keystore?
Answer: It is a system service that creates and holds keys which cannot be exported, often inside special hardware. The app asks it to encrypt or decrypt and never sees the key itself.

Question: What is the risk of an exported activity?
Answer: Any other app can start it with extras of its choice. If the activity trusts them, a foreign app can open private screens or start actions. Set exported to false unless the outside needs it, and check all input.

Question: What are the pros and cons of certificate pinning?
Answer: It stops an attacker who has a false but trusted certificate. But if the server key changes without a matching pin in the app, all requests fail until users update. So include a backup pin and plan the change of keys.
