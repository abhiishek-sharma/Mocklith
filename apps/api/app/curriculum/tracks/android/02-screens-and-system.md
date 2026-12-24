---
title: Complete screens and the system around them
level: basic
---

## Material components, themes and text input
You rarely draw buttons yourself. **Material 3** is a set of ready components that follow one design, support dark mode and work with accessibility tools. This lesson builds a complete form with them.

### The frame of a screen

`Scaffold` puts the usual parts in their places.

```kotlin
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddParcelScreen(onSave: (String) -> Unit, onBack: () -> Unit) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Add parcel") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(
                            painterResource(R.drawable.ic_back),
                            contentDescription = "Back",
                        )
                    }
                },
            )
        },
    ) { inner ->
        ParcelForm(onSave, Modifier.padding(inner).padding(16.dp))
    }
}
```

Some components are marked experimental, so the compiler asks for `@OptIn`. It is a sign that their parameters may still change.

| Need | Component |
|---|---|
| main action | `Button`, `FloatingActionButton` |
| less important action | `OutlinedButton`, `TextButton` |
| yes or no | `Checkbox`, `Switch` |
| one of a few | `RadioButton`, `FilterChip`, `SegmentedButton` |
| a short message | `Snackbar` with a `SnackbarHostState` |
| a decision | `AlertDialog` |
| more options | `DropdownMenu`, `ModalBottomSheet` |
| waiting | `CircularProgressIndicator`, `LinearProgressIndicator` |

### Theme

A theme holds colors, text styles and shapes in one place.

```kotlin
private val Light = lightColorScheme(primary = Color(0xFF1B5E20))
private val Dark = darkColorScheme(primary = Color(0xFFA5D6A7))

@Composable
fun AppTheme(
    dark: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (dark) Dark else Light,
        content = content,
    )
}
```

In your composables, use `MaterialTheme.colorScheme.primary` and `MaterialTheme.typography.bodyLarge`, never a fixed color. Then the dark theme works without extra code. Colors come in pairs: text on `primary` uses `onPrimary`, which has enough contrast.

`MaterialTheme` reaches deep composables without being passed as a parameter. It uses a **CompositionLocal**, a value that a parent provides to everything below it. `LocalContext.current` works in the same way. Use your own ones rarely, because a reader cannot see them in the parameters.

### Text fields

A text field in Compose shows exactly the value that you pass to it. It calls `onValueChange` when the user types, and your code decides what the new value is. If you do not store it, typing has no effect.

```kotlin
@Composable
fun ParcelForm(onSave: (String) -> Unit, modifier: Modifier = Modifier) {
    var code by rememberSaveable { mutableStateOf("") }
    var touched by rememberSaveable { mutableStateOf(false) }
    val valid = code.length == 10

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedTextField(
            value = code,
            onValueChange = { new ->
                code = new.uppercase().filter { it.isLetterOrDigit() }.take(10)
                touched = true
            },
            label = { Text("Tracking code") },
            isError = touched && !valid,
            supportingText = {
                if (touched && !valid) Text("10 letters or digits")
            },
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(
                onDone = { if (valid) onSave(code) },
            ),
            modifier = Modifier.fillMaxWidth(),
        )
        Button(onClick = { onSave(code) }, enabled = valid) { Text("Save") }
    }
}
```

- The filter in `onValueChange` makes wrong input impossible.
- `touched` avoids an error message before the user has typed anything.
- `keyboardOptions` chooses the kind of keyboard, such as `KeyboardType.Number` or `Email`, and its action key.
- For passwords, add `visualTransformation = PasswordVisualTransformation()` and `KeyboardType.Password`.

`valid` is calculated and not stored, as you learned in the last lesson. The newer text field with `rememberTextFieldState` keeps the text in a state object. You will see both forms in projects.

### Messages after an action

A snackbar needs a coroutine, because `showSnackbar` suspends until the message is gone. `rememberCoroutineScope` gives a scope that ends when the composable leaves the screen.

```kotlin
val host = remember { SnackbarHostState() }
val scope = rememberCoroutineScope()

Scaffold(snackbarHost = { SnackbarHost(host) }) { inner ->
    Button(
        onClick = { scope.launch { host.showSnackbar("Saved") } },
        modifier = Modifier.padding(inner),
    ) { Text("Save") }
}
```

### Accessibility from the start

A blind user hears the screen through **TalkBack**, which reads what each element is.

- Give each meaningful picture a `contentDescription`. Use `null` for decoration, so it is skipped.
- Touch targets should be at least 48 by 48 dp. Material buttons are.
- Do not show information only by color. Add a word or an icon.
- For your own controls, use `Modifier.toggleable` or `selectable` with a `role`, so that the state is read out.
- `Modifier.semantics(mergeDescendants = true) { }` makes a row be read as one item.

Try your app with TalkBack and with the largest font size before each release.

### Exercise

Add a switch with the label "Notify me" to the form. A tap on the label must also change it, and a screen reader should announce one element with its state.

### Solution

```kotlin
@Composable
fun NotifySwitch(checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(
                value = checked,
                role = Role.Switch,
                onValueChange = onChange,
            )
            .padding(vertical = 12.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text("Notify me")
        Switch(checked = checked, onCheckedChange = null)
    }
}
```

The whole row handles the touch. The `Switch` gets `null` as its callback, so it only shows the state and is not a second element for the screen reader.

### Key points

- `Scaffold` places bars, buttons and messages, and passes you a padding that you must use.
- Take colors and text styles from the theme, and dark mode works by itself.
- A text field shows the value you pass, and you decide in `onValueChange` what it becomes.
- Descriptions, large touch areas and roles make the app usable with a screen reader.

### Questions

Question: A user types into a text field, but no letters appear. What is wrong?
Answer: The field shows only the value that it is given. The code probably does not store the new text in onValueChange, or it stores it in a variable that is not state. Keep the text in state and assign it in the callback.

Question: Why should composables take colors from MaterialTheme?
Answer: The theme can switch between light and dark, and later changes happen in one place. The color pairs such as primary and onPrimary also keep enough contrast for reading.

Question: What is a CompositionLocal, and when is it right?
Answer: It is a value that a parent provides to all composables below it without passing it as a parameter. It suits things that almost everything needs, such as the theme or the context. For normal data, parameters are better, because a reader can see them.

Question: When is contentDescription null the right choice?
Answer: When the picture is only decoration or repeats a text beside it. TalkBack then skips it. A picture that carries meaning or can be tapped needs a description of its purpose.

## Lists, grids and images
Most apps show lists: messages, products, parcels. A `Column` with `verticalScroll` creates all of its children at once. For 20 rows this is fine. For 2,000 rows the screen opens slowly and uses a lot of memory. **Lazy** lists create only what is visible.

### LazyColumn

```kotlin
@Composable
fun ParcelList(
    parcels: List<Parcel>,
    onOpen: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        item { Text("${parcels.size} parcels", Modifier.padding(16.dp)) }
        items(
            items = parcels,
            key = { it.id },
            contentType = { "parcel" },
        ) { parcel ->
            ParcelRow(
                sender = parcel.sender,
                day = parcel.day,
                modifier = Modifier
                    .clickable { onOpen(parcel.id) }
                    .animateItem(),
            )
        }
    }
}
```

The block of `LazyColumn` is not a composable. It is a small language that describes the content: `item` for one element, `items` for many, `stickyHeader` for a title that stays at the top. `contentPadding` is space inside the scrolling area, so the last row can scroll above a floating button. `Modifier.padding` would cut the list off instead.

### Why keys matter

Without a key, Compose knows each row by its **position**. If a parcel is added at the top, every row gets a new position. State inside rows, such as an open menu, then moves to the wrong parcel, and all rows are composed again. With `key = { it.id }`, the row belongs to its parcel. A key must be unique in the list, or the app crashes, and it must be a type that can be saved in a bundle, such as a text or a number. `animateItem()` needs keys to know which row moved.

`contentType` helps when a list mixes different kinds of rows, because Compose can reuse a row of the same kind.

> Do not put a `LazyColumn` in a `Column` with `verticalScroll`. The inner list gets no limit for its height, and the app crashes with a message about infinite constraints. Put the other content into the same list with `item { }`.

### Scroll position and grids

`rememberLazyListState()` gives you the position and lets you scroll.

```kotlin
val listState = rememberLazyListState()
val scope = rememberCoroutineScope()

LazyColumn(state = listState) { /* items */ }
TextButton(onClick = { scope.launch { listState.animateScrollToItem(0) } }) {
    Text("To the top")
}
```

`LazyRow` scrolls sideways. `LazyVerticalGrid(columns = GridCells.Adaptive(160.dp))` fits as many columns as there is room for, which suits phones and tablets. `HorizontalPager` shows whole pages.

### States of a list

A real list is not always full. Plan four cases: loading, error with a button to try again, empty with a hint what to do, and content. Beginners often forget the empty case, and the user sees a white screen. The chapter on architecture gives this a type. For pulling down to refresh, Material has `PullToRefreshBox`.

### Pictures

Pictures in the app live in `res/drawable`. Prefer **vector drawables** for icons, because they are small and sharp at every size.

```kotlin
Image(
    painter = painterResource(R.drawable.box_photo),
    contentDescription = "Open box on a table",
    contentScale = ContentScale.Crop,
    modifier = Modifier
        .size(96.dp)
        .clip(RoundedCornerShape(12.dp)),
)
```

`ContentScale.Crop` fills the area and cuts off what is too much. `Fit` shows the whole picture and may leave empty space.

For pictures from the network, use a library such as **Coil**. It loads in the background, shrinks the picture to the needed size, and keeps copies in memory and on disk.

```kotlin
AsyncImage(
    model = parcel.photoUrl,
    contentDescription = null,
    placeholder = painterResource(R.drawable.placeholder),
    error = painterResource(R.drawable.broken),
    contentScale = ContentScale.Crop,
    modifier = Modifier.size(56.dp),
)
```

Give the picture a fixed size. If its size depends on the loaded picture, rows change height while the user scrolls and the list jumps. The size matters for memory as well. A photo of 4000 by 3000 pixels needs about 48 MB in memory, because each pixel takes 4 bytes, however small the file is.

### Exercise

Show parcels grouped by day. Each day has a header that stays at the top while its parcels scroll. The input is a `Map<String, List<Parcel>>`.

### Solution

```kotlin
@Composable
fun GroupedParcels(byDay: Map<String, List<Parcel>>) {
    LazyColumn {
        byDay.forEach { (day, parcels) ->
            stickyHeader(key = "header-$day") {
                Surface(Modifier.fillMaxWidth()) {
                    Text(day, Modifier.padding(12.dp))
                }
            }
            items(parcels, key = { it.id }) { parcel ->
                ParcelRow(parcel.sender, parcel.day)
            }
        }
    }
}
```

The header needs a background, here from `Surface`, or the rows would shine through the text. The prefix in its key avoids a clash with the id of a parcel. Group the data before it reaches the composable, not inside it.

### Key points

- `LazyColumn` composes only the visible rows, and a scrolling `Column` composes all.
- Give each item a unique, stable key, so that state and animations follow the item.
- Never nest a lazy list in a parent that scrolls in the same direction.
- Plan loading, error, empty and content.
- Load network pictures with a library, at a fixed size.

### Questions

Question: When is a Column with verticalScroll fine, and when do you need a LazyColumn?
Answer: The Column is fine for a small, known number of children, such as a form. It creates everything at once. For long or unknown lists use a LazyColumn, which creates only what is visible.

Question: What goes wrong in a lazy list without keys?
Answer: Rows are known by position. After an insert or a delete, remembered state belongs to the wrong item, more rows are composed again, and item animations do not work.

Question: The app crashes with a message that a scrollable component was measured with infinite height. What happened?
Answer: A lazy list stands inside a parent that scrolls in the same direction, so it gets no limit for its height. Move the other content into the list as items, or give the list a fixed height.

Question: Why can a small image file cause an out of memory error?
Answer: In memory, the picture is not compressed. Each pixel usually takes four bytes, so the size depends on width times height and not on the file. Load it at the size in which it is shown, as image libraries do.

## Activities, lifecycle and configuration changes
Your app does not decide when it runs. A call comes in, the user switches apps, the phone is rotated, memory gets low. The system tells the activity about each change, and it may destroy it. Many bugs that "happen only sometimes" come from here.

### The lifecycle

| Callback | The activity is | Typical use |
|---|---|---|
| `onCreate` | being created | set the content once |
| `onStart` | about to be visible | start work that only makes sense while visible |
| `onResume` | in front and ready for input | camera preview, play |
| `onPause` | partly covered or leaving | stop what needs focus; be quick |
| `onStop` | no longer visible | stop updates, save |
| `onDestroy` | going away | free what is left |

When the user opens another app, the calls are `onPause` and `onStop`. When the user comes back, they are `onStart` and `onResume`, without `onCreate`. A dialog of another app over yours causes only `onPause`. When two apps share the screen, yours may be visible without being in front, so it is between `onStart` and `onResume`.

`onDestroy` is not guaranteed. The system can simply end a process in the background. So save important data when it changes or in `onStop`, never in `onDestroy`.

You rarely override these methods today. Compose and the lifecycle libraries react to them for you. `collectAsStateWithLifecycle` stops reading data when the app is not visible, and `LifecycleStartEffect` runs a block on start and cleans up on stop.

### Configuration changes

Rotation, a new language, dark mode, a new window size: these are **configuration changes**. By default, Android destroys the activity and creates a new one, because the resources may be different. Everything in the activity and every `remember` is lost.

```kotlin
@Composable
fun NoteField() {
    var lost by remember { mutableStateOf("") }
    var kept by rememberSaveable { mutableStateOf("") }
    Column {
        TextField(lost, onValueChange = { lost = it })
        TextField(kept, onValueChange = { kept = it })
    }
}
```

After a rotation, the first field is empty and the second one still has its text.

You can declare `android:configChanges` in the manifest, and then the activity is not created again. Do not use it to hide lost state. The process can still be ended, and the state would be lost in that case anyway.

### Process death

When memory is needed, Android ends processes of apps in the background. The user does not see it. The app is still in the list of recent apps, and when it is opened again, the system starts a **new process** and restores the last screen. Your objects in memory are gone: singletons, view models, everything.

What is restored is the **saved instance state**, a small bundle that the system keeps. `rememberSaveable` and `SavedStateHandle` write into it. The navigation library saves the open screens there. The bundle is limited; passing too much data between processes fails with a `TransactionTooLargeException` at about 1 MB for everything together. So save an id or a typed text, and load the rest again.

| Event | `remember` | View model | Saved state | Database |
|---|---|---|---|---|
| recomposition | kept | kept | kept | kept |
| rotation | lost | kept | kept | kept |
| system ends the process | lost | lost | kept | kept |
| user swipes the app away, or presses back until it closes | lost | lost | lost | kept |

This table answers most interview questions about state.

### Test it

1. Rotate the phone on every screen, also while loading.
2. Switch on "Don't keep activities" in the developer options.
3. Put the app in the background, end its process with the command below, and open it from the list of recent apps.

```bash
adb shell am kill com.example.parcels
```

`adb` is the tool that talks to a connected device. `am kill` ends the process only if it is in the background, exactly as the system does. "Force stop" in the settings is different, because the saved state is thrown away.

### Back

The system handles the back gesture. The navigation library goes to the screen before, and at the first screen the app closes. To react yourself, for example to ask about unsaved changes, use `BackHandler(enabled = changed) { showDialog = true }`. New Android versions show a preview of the target while the user swipes, so always say through `enabled` whether you want the event, and do not decide it inside the handler.

### Exercise

A user fills in a long form, switches to the mail app for ten minutes, comes back, and the form is empty. Rotation works well. The state is in a view model. Explain the cause and give two repairs.

### Solution

The system ended the process in the background. A view model survives rotation, but not that. When the user came back, a new process started with an empty view model.

First repair: keep the text in `SavedStateHandle`, which writes it into the saved instance state. This is right for short text. Second repair: save a draft in a database while the user types, for example half a second after the last letter. This also survives when the user closes the app, and it has no size limit that matters. For a long form, the draft is better.

### Key points

- `onStop` means that the app is no longer visible, and `onDestroy` may never be called.
- A configuration change creates the activity again; a view model and saved state survive it.
- When the process ends in the background, only saved state and stored data survive.
- Saved state is for small values, and real data belongs in a database.

### Questions

Question: Which callbacks run when the user opens another app and then returns?
Answer: First onPause and onStop. On return, onStart and onResume, if the activity still exists. If the system ended the process in between, a new activity is created with onCreate, and it receives the saved instance state.

Question: Text in a form survives rotation, but it is sometimes lost when the user returns after an hour. Why?
Answer: Android stopped the process in the background, and the memory of the view model was lost. Keep the text in SavedStateHandle or a database, so it can be restored in the new process.

Question: Why does Android create the activity again after a rotation?
Answer: Many resources depend on the configuration, such as layouts, texts and sizes. Creating the activity again makes sure that everything is loaded for the new one. The state must be kept in a view model or in saved state.

Question: Why is it wrong to save data in onDestroy?
Answer: It is not guaranteed to run. The system can end the process without calling it. Save when the data changes, or in onStop at the latest.

## Intents, context and the app components
An Android app is not one closed program. The system can start parts of it, and apps can ask other apps for help: open a page, share a text, pick a photo. The message for such a request is an **intent**.

### The four components

| Component | What it is | Example |
|---|---|---|
| Activity | a window with a user interface | the main screen |
| Service | work without a user interface | playing music |
| Broadcast receiver | reacts to a system message | "the device has started" |
| Content provider | offers data to other apps | contacts |

All of them are declared in the manifest. The system creates them; you never call their constructor. Behind them stands one `Application` object, which is created first and lives as long as the process. It is the place for a short setup, and long work there slows down every start.

### Context

Many functions ask for a `Context`. It is the link to the system: resources, files, databases, starting activities. There are two main kinds.

- The **activity** is a context that knows the theme and the window. Use it for things on the screen.
- The **application context** lives as long as the process. Use it for databases, singletons and everything that lives longer than a screen.

If a long-lived object keeps an activity, the activity cannot be freed after a rotation. This is the classic Android **memory leak**. In a singleton, store `context.applicationContext`. In a composable, `LocalContext.current` gives the present context.

### Explicit and implicit intents

An **explicit** intent names the class to start: `Intent(this, DetailActivity::class.java)`. An **implicit** intent says what should be done, and the system finds an app for it.

```kotlin
fun openPage(context: Context, address: String) {
    val intent = Intent(Intent.ACTION_VIEW, address.toUri())
    try {
        context.startActivity(intent)
    } catch (e: ActivityNotFoundException) {
        Toast.makeText(context, "No browser found", Toast.LENGTH_SHORT).show()
    }
}

fun shareCode(context: Context, code: String) {
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, "Tracking code: $code")
    }
    context.startActivity(Intent.createChooser(send, "Share code"))
}
```

`putExtra` adds small data to an intent. Always expect that no app can handle the request. Since Android 11, an app sees only some of the other installed apps. If you must ask whether a certain app exists, list it under `<queries>` in the manifest.

Use an explicit intent for your own parts. An implicit intent for a private action could be answered by a foreign app.

### Results from another activity

To get something back, such as a photo, register a **contract**. In Compose, `rememberLauncherForActivityResult` does this.

```kotlin
@Composable
fun PhotoButton(onPhoto: (Uri) -> Unit) {
    val picker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri -> if (uri != null) onPhoto(uri) }

    Button(onClick = {
        picker.launch(
            PickVisualMediaRequest(
                ActivityResultContracts.PickVisualMedia.ImageOnly,
            ),
        )
    }) { Text("Choose photo") }
}
```

The result is null when the user leaves without a choice. This photo picker needs no permission, because the user picks the file. Other contracts take a photo, open a document or ask for a permission. The older `startActivityForResult` with request numbers is outdated.

### Broadcasts

A receiver can listen to a system message while the app runs. Register it when you need it, and remove it afterwards.

```kotlin
@Composable
fun rememberPowerSaveMode(): Boolean {
    val context = LocalContext.current
    val power = remember { context.getSystemService(PowerManager::class.java) }
    var saving by remember { mutableStateOf(power.isPowerSaveMode) }

    DisposableEffect(context) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) {
                saving = power.isPowerSaveMode
            }
        }
        context.registerReceiver(
            receiver, IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED),
        )
        onDispose { context.unregisterReceiver(receiver) }
    }
    return saving
}
```

`DisposableEffect` runs when the composable appears, and `onDispose` cleans up. A later lesson covers it. A receiver in the manifest can start the app, but only a few system messages are allowed for this, such as `BOOT_COMPLETED`. `onReceive` runs on the main thread and must finish within seconds.

### PendingIntent

Sometimes another part of the system must run your intent later, for example when the user taps a notification. A **PendingIntent** wraps an intent and lets the other side run it with the rights of your app. Make it with `FLAG_IMMUTABLE`, so that nobody can change the inner intent.

### Exercise

Which kind of context do you use in each case? (a) a singleton that opens a database, (b) a dialog, (c) reading a text resource inside a composable, (d) a worker that writes a file.

### Solution

(a) The application context, because the singleton outlives every activity. (b) The activity, because a dialog needs a window and a theme. (c) `stringResource`, which uses the local context and updates after a change of language. (d) The application context, which a worker receives. The rule behind it: the context must live at least as long as the object that holds it, and no longer than needed.

### Key points

- Activities, services, receivers and providers are declared in the manifest and created by the system.
- Keep the application context in long-lived objects, and never an activity.
- Explicit intents name a class, and implicit intents describe an action that another app can do.
- Results come through activity result contracts, and the photo picker needs no permission.
- A `PendingIntent` should be immutable.

### Questions

Question: What is the difference between an explicit and an implicit intent?
Answer: An explicit intent names the component to start, so it is used inside your own app. An implicit intent describes an action and data, and the system finds an app that can handle it. For the implicit one, you must handle the case that no app fits.

Question: How can a wrong context cause a memory leak?
Answer: If a singleton or another long-lived object keeps an activity as its context, the activity and all of its views stay in memory after it was destroyed. Store the application context there.

Question: What is a PendingIntent, and why make it immutable?
Answer: It lets another process, such as the system showing a notification, run your intent later with the rights of your app. If it could be changed, a foreign app could redirect it, so FLAG_IMMUTABLE is the safe choice.

Question: Why can most broadcast receivers not be declared in the manifest any more?
Answer: Each of them could start many apps at once for a common event, which used battery and memory. Since Android 8, only a short list of system messages may start an app in this way. Others must be registered while the app runs.
