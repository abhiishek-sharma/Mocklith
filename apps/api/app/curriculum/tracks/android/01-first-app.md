---
title: Your first app and first screens
level: basic
---

## How an Android app is built and started
An Android app is a package of code and files that the system installs and starts. You write it in Kotlin. The screens are written with **Jetpack Compose**, a library that builds the user interface from Kotlin functions. This course expects that you know basic Kotlin: functions, classes, null safety, lambdas and data classes.

### Create and run a project

Install Android Studio. It contains the editor, the Android SDK (the tools and libraries to build apps) and an emulator (a phone that runs on your computer).

1. Choose New Project and the template Empty Activity. It uses Compose.
2. Give the app a name and a package name such as `com.example.parcels`. The package name identifies the app everywhere and cannot change after you publish it.
3. Choose the **minimum SDK**, the oldest Android version that can install the app.
4. Press Run. Choose an emulator, or a real phone with the developer option "USB debugging" switched on.

### The parts of the project

```text
app/
  build.gradle.kts            settings of the app module
  src/main/
    AndroidManifest.xml       what the system must know about the app
    kotlin/com/example/parcels/
      MainActivity.kt         the entry point
    res/
      values/strings.xml      texts
      drawable/               pictures
  src/test/                   tests that run on your computer
  src/androidTest/            tests that run on a device
gradle/libs.versions.toml     the versions of all libraries
```

**Gradle** builds the app. Three numbers in `build.gradle.kts` cause confusion.

| Setting | Meaning |
|---|---|
| `minSdk` | the oldest version of Android on which the app installs |
| `targetSdk` | the version whose behavior you have tested; newer rules apply only up to it |
| `compileSdk` | the version whose functions the compiler knows |

Each Android version has a number, the **API level**. If you use a function that is newer than `minSdk`, check first: `if (Build.VERSION.SDK_INT >= 33) { ... }`. The editor warns when the check is missing. Many Jetpack libraries do this check for you.

### The manifest

The system reads `AndroidManifest.xml` before it runs any code. It lists the screens and services of the app, the permissions, the icon and the name.

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:label="@string/app_name"
        android:icon="@mipmap/ic_launcher">
        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
```

The intent filter with `MAIN` and `LAUNCHER` puts the app on the home screen. `exported="true"` means that other apps, here the home screen, may start this activity.

### The entry point

```kotlin
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            Text("Hello parcels")
        }
    }
}
```

An **activity** is a window of the app that the system can start. There is no `main` function for you to write. When the user taps the icon, Android starts a new process for the app, creates the activity and calls `onCreate`. `setContent` hands the window to Compose. `enableEdgeToEdge` lets the app draw behind the status bar and the navigation bar. On new Android versions this is always so, and you must keep important content away from the bars.

Most modern apps have one activity and show many screens inside it.

### Texts and other resources

Everything in `res` gets an identifier in the generated class `R`. Texts belong in `strings.xml`, not in the code, so that they can be translated.

```xml
<resources>
    <string name="app_name">Parcels</string>
    <string name="greeting">Hello %1$s</string>
</resources>
```

In Compose, `stringResource(R.string.greeting, "Asha")` reads it. A folder `values-hi` holds the Hindi texts, and `values-night` holds values for the dark theme. The system picks the folder that fits the device.

### Logs and crashes

`Log.d("Parcels", "loaded $count")` writes a line to **Logcat**, a window in Android Studio. When the app crashes, Logcat shows a stack trace. Look for the last `Caused by:` and then for the first line with your own package. That is where to start. You can also set a breakpoint and press Debug to stop there and look at all values.

### Exercise

Change the project so that the screen shows `Hello Asha` with the text from `strings.xml`. Which two files do you touch?

### Solution

Add the `greeting` text from above to `res/values/strings.xml`. In `MainActivity.kt`, write:

```kotlin
setContent {
    Text(stringResource(R.string.greeting, "Asha"))
}
```

`%1$s` is the place for the first argument. A translator can move it to another position in the sentence, which would not be possible if you joined texts in code.

### Key points

- The manifest tells the system about activities, permissions, the name and the icon.
- `minSdk` limits who can install, `targetSdk` chooses the behavior, and `compileSdk` is for the compiler.
- Android starts the process and calls `onCreate`; `setContent` starts Compose.
- Texts and pictures live in `res`, and the system picks the version for the language, theme or size.

### Questions

Question: What is the difference between minSdk, targetSdk and compileSdk?
Answer: minSdk is the oldest version that can install the app. targetSdk tells the system for which version the app was tested, so newer rules above it are not applied. compileSdk decides which functions the compiler knows, and raising it does not change how the app behaves.

Question: What does the manifest do?
Answer: It describes the app to the system before any code runs: its activities, services and receivers, the permissions it needs, its icon and name, and which parts other apps may start.

Question: Why should texts not be written directly in the code?
Answer: In strings.xml they can be translated, and the system picks the right language. They can also be reused, and tools can find missing translations.

## Composables: functions that describe the screen
In older user interfaces, you create objects and then change them: find the text field, set its text, hide the button. The code for each change must keep screen and data in step, and it is easy to forget one. Compose works the other way. You write a function that describes the screen for the present data. When the data changes, the function runs again. This style is called **declarative**.

### Write a composable

```kotlin
@Composable
fun ParcelHeader(sender: String, delivered: Boolean) {
    Column {
        Text(text = sender, style = MaterialTheme.typography.titleMedium)
        if (delivered) {
            Text("Delivered", color = MaterialTheme.colorScheme.primary)
        } else {
            Text("On the way")
        }
    }
}
```

A function with `@Composable` is a **composable**. By convention its name is a noun with a capital letter, and it returns nothing. It does not give back a text field. By being called, it adds something to the screen. It can call other composables, and only a composable, or the block of `setContent`, may call it.

Normal Kotlin controls what appears. An `if` shows or hides a part. A `for` loop or `forEach` repeats one.

### What the framework does with it

Running composables for the first time is the **composition**. The result is a tree of elements in memory. Three steps follow for each picture that the user sees:

1. **Composition**: run the functions and find out what to show.
2. **Layout**: measure each element and give it a place.
3. **Drawing**: paint the pixels.

When data that a composable read has changed, Compose runs that function again. This is **recomposition**. It skips functions whose inputs are the same as before. So follow these rules, because you do not control when and how often a composable runs:

- A composable must be fast. Do not read files or sort long lists in it.
- It must have no side effects. Do not save data or start a request in its body.
- It must not depend on the order in which other composables run.

### Previews

You do not have to start the app to look at a composable. Write a function with `@Preview` and no parameters, and Android Studio shows it beside the code.

```kotlin
@Preview(showBackground = true)
@Preview(name = "Dark", uiMode = Configuration.UI_MODE_NIGHT_YES)
@Preview(name = "Large text", fontScale = 2f)
@Composable
private fun ParcelHeaderPreview() {
    AppTheme {
        ParcelHeader(sender = "Book shop", delivered = false)
    }
}
```

`AppTheme` is the theme function that the project template creates. Each `@Preview` line gives one picture. Look at the dark theme and at large text, because users have both. A preview works only if the composable gets its data as parameters. If it loads data itself, the preview has nothing to show. This is a first reason to pass data in.

### Slots: composables that take content

Many composables have a parameter for other composables. With Kotlin's trailing lambda, nesting looks natural.

```kotlin
@Composable
fun Panel(
    title: String,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    Card(modifier = modifier) {
        Column(Modifier.padding(16.dp)) {
            Text(title, style = MaterialTheme.typography.titleLarge)
            content()
        }
    }
}

@Composable
fun Summary(count: Int) {
    Panel(title = "Today") {
        Text("$count parcels arrive")
    }
}
```

`content` is a function that `Panel` calls at the right place. This is called a **slot**. It keeps `Panel` general: it knows nothing about parcels. Prefer a slot to a long list of parameters such as `showIcon`, `iconColor` and `subtitle`.

`modifier` is a parameter that almost every composable of yours should have. It lets the caller set size, padding and position. Give it the default `Modifier`, make it the first optional parameter, and pass it to the outermost element. The next lesson explains modifiers.

### Split a screen into parts

Give a composable its own function when it has a clear purpose, appears more than once, or makes the parent hard to read. Do not split so far that a reader has to jump through ten files to see one row.

### Exercise

Write a composable `StatusLabel(status: String, late: Boolean)`. It shows the status, and if the parcel is late, a second text `Late` in the error color beside it. Add a preview that shows both cases.

### Solution

```kotlin
@Composable
fun StatusLabel(
    status: String,
    late: Boolean,
    modifier: Modifier = Modifier,
) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(status)
        if (late) {
            Text("Late", color = MaterialTheme.colorScheme.error)
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun StatusLabelPreview() {
    Column {
        StatusLabel("In Pune", late = false)
        StatusLabel("In Delhi", late = true)
    }
}
```

The composable only gets values and shows them, so the preview can cover each case.

### Key points

- A composable describes the screen for its inputs, and it can run again at any time.
- Composables must be fast and free of side effects.
- A frame has three phases: composition, layout and drawing.
- Slots, which are parameters of type `@Composable () -> Unit`, keep components general.
- Pass data in as parameters, so that previews and tests can show every case.

### Questions

Question: What does declarative mean in Compose?
Answer: You describe how the screen looks for the present data, and Compose works out what has to change. In the older way, you keep references to views and change each one yourself, and it is easy to forget one.

Question: Why must a composable have no side effects?
Answer: Compose decides when a function runs, and it may run often, be skipped or be stopped. A request or a save in the body would then happen many times or at the wrong moment. Such work belongs in event handlers, effects or a view model.

Question: What is a slot?
Answer: A parameter whose type is a composable lambda. The component decides where the content goes, and the caller decides what it is. This makes components flexible without many parameters.

Question: What are the three phases of a frame?
Answer: Composition runs the functions and decides what is shown. Layout measures and places the elements. Drawing paints them. A change can sometimes run only the later phases, which is faster.

## Layout with rows, columns and modifiers
A screen is made of boxes inside boxes. Compose has three basic containers, and a chain of modifiers for size, space and look. With these you can build almost every screen.

### Column, Row and Box

| Container | Places its children | Main direction |
|---|---|---|
| `Column` | below each other | vertical |
| `Row` | beside each other | horizontal |
| `Box` | on top of each other | none |

```kotlin
@Composable
fun ParcelRow(sender: String, day: String, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painter = painterResource(R.drawable.ic_box),
            contentDescription = null,
            modifier = Modifier.size(24.dp),
        )
        Text(sender, modifier = Modifier.weight(1f))
        Text(day)
    }
}
```

Two words are easy to mix up. **Arrangement** sets the space along the main direction, and **alignment** sets the position across it. A `Row` has a horizontal arrangement and a vertical alignment, and a `Column` has the reverse. Useful arrangements are `Start`, `Center`, `SpaceBetween` and `spacedBy(12.dp)`.

`weight(1f)` gives a child the space that is left after the others were measured. Here the sender takes it, so the day moves to the right edge. If two children have weights 1 and 2, they share the space one to two.

A `Box` is good for a badge on a picture or a loading circle in the center: `Modifier.align(Alignment.Center)`.

### Units

`dp` is a density-independent pixel. 48 dp have about the same physical size on every screen, however many real pixels it has. `sp` is for text and also follows the font size that the user has set. Always use `sp` for text, so that people who need large text get it. Do not give a fixed height to something that holds text, or large text will be cut off.

### Modifiers, and why their order matters

A `Modifier` is a chain. Each step wraps the ones after it, from left to right.

```kotlin
@Composable
fun OrderDemo() {
    // the padding is outside the blue area
    Text("A", Modifier.padding(16.dp).background(Color.Blue))
    // the padding is inside the blue area
    Text("B", Modifier.background(Color.Blue).padding(16.dp))
}
```

For A, first the space is put around everything that follows, and then the background is painted on what is left. For B, the background comes first and covers the padding. The same is true for `clickable`: `Modifier.clickable { }.padding(16.dp)` makes the padding part of the touch area, and the reverse order does not.

| Modifier | What it does |
|---|---|
| `padding(16.dp)` | space around what follows |
| `size`, `width`, `height` | wished size |
| `fillMaxWidth()`, `fillMaxSize()` | take all the space offered |
| `weight(1f)` | share of the free space, in a Row or Column |
| `background`, `border`, `clip` | color, line, shape |
| `clickable`, `toggleable` | react to touch |
| `verticalScroll(rememberScrollState())` | make the content scroll |

`weight` and `align` exist only inside their container, because they need to know the parent.

### How measuring works

The parent passes **constraints** down: a smallest and largest width and height. A child measures its own children, picks a size within its constraints and tells the parent. The parent then places it. Each child is normally measured once, so nested containers stay fast. When a size seems to be ignored, ask which constraints arrive. `Modifier.size(200.dp)` in a parent of 100 dp gives 100 dp. `requiredSize` can go beyond the limits, but it is seldom right.

If a composable needs to choose a layout by the space it gets, wrap it in `BoxWithConstraints` and read `maxWidth`. For whole screens, use **window size classes**, which sort the window into compact, medium and expanded widths. A tablet or an unfolded phone can show a list and its detail side by side. Always decide by the size of the window, not by the kind of device, because a user can split the screen.

### Content and the system bars

The app draws behind the status bar, the navigation bar and the keyboard. These covered areas are **insets**. `Scaffold` from Material gives you a padding for them, and you must use it.

```kotlin
Scaffold(topBar = { TopAppBar(title = { Text("Parcels") }) }) { inner ->
    ParcelContent(Modifier.padding(inner))
}
```

Without `Scaffold`, use `Modifier.safeDrawingPadding()`. For a screen with text fields, `Modifier.imePadding()` keeps the content above the keyboard.

### Exercise

Build a price row: a name on the left that may be long and is cut off with dots after one line, and a price on the right that is always fully visible. The whole row reacts to a tap, also in its padding.

### Solution

```kotlin
@Composable
fun PriceRow(name: String, price: String, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            text = name,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        Text(price)
    }
}
```

Children without a weight are measured first, so the price gets its full width. The name shares only what is left. `clickable` stands before `padding`, so the touch area includes the padding.

### Key points

- Arrangement works along the main direction, and alignment works across it.
- Modifiers apply from left to right, so padding before a background is outside of it.
- `weight` gives a child the space that the other children leave.
- Use `dp` for sizes and `sp` for text.
- Keep content away from the system bars with the padding of `Scaffold` or with inset modifiers.

### Questions

Question: What is the difference between padding before and after background in a modifier chain?
Answer: Each modifier wraps those after it. With padding first, the space is outside the colored area. With background first, the color covers the padding too, so the space is inside.

Question: Why does a long text push the price out of a row, and how do you fix it?
Answer: Without a weight, the text is measured first and may take all the width. Give the text weight(1f), so the price is measured first and the text gets the rest, with one line and an ellipsis.

Question: What is the difference between dp and sp?
Answer: Both are independent of the pixel density. sp also grows with the font size that the user has chosen, so it is used for text. dp is used for spaces and sizes.

Question: How do sizes travel through the tree in Compose?
Answer: Constraints go down from parent to child, sizes come back up, and then the parent places the child. A child cannot normally be larger than its constraints, which explains why a set size is sometimes not used.

## State, recomposition and hoisting
A screen has to change: a box is ticked, a number goes up, a panel opens. A value that can change over time and that the screen shows is called **state**. Compose needs to know about it, so that it can run the right functions again.

### Why a normal variable is not enough

```kotlin
@Composable
fun BrokenCounter() {
    var count = 0
    Button(onClick = { count++ }) { Text("Pressed $count times") }
}
```

This always shows 0, for two reasons. Compose does not notice that `count` changed. And if the function ran again, `count` would start at 0 again. You need two tools.

```kotlin
@Composable
fun Counter() {
    var count by remember { mutableStateOf(0) }
    Button(onClick = { count++ }) { Text("Pressed $count times") }
}
```

- `mutableStateOf` creates a value that Compose **watches**. When it changes, every composable that read it runs again.
- `remember` **keeps** the value between runs of the function.
- `by` is Kotlin's property delegation. Without it, you would write `count.value`. It needs imports of `androidx.compose.runtime.getValue` and `setValue`.

`remember` can also keep the result of slow work: `remember(items) { items.sortedBy { it.day } }`. The value in brackets is a **key**. The block runs again only when a key changes. If you forget the key, the screen shows old data.

### How long state lives

| Tool | Survives recomposition | Survives rotation | Survives the end of the process |
|---|---|---|---|
| plain `var` | no | no | no |
| `remember` | yes | no | no |
| `rememberSaveable` | yes | yes | yes, if the user comes back to the app |
| view model | yes | yes | no, unless it uses saved state |

`remember` also forgets when the composable leaves the screen, for example when an `if` hides it. `rememberSaveable` works for simple types. For your own type, mark it `@Parcelize` or give a `Saver`. Use it for what a user would be angry to lose, such as typed text.

### State must be changed in the right way

Compose sees an assignment, not a change inside an object. If state holds a normal mutable list and you call `add` on it, nothing happens on the screen. Assign a new list, `items = items + "tea"`, or use `mutableStateListOf`, a list that Compose watches. Immutable data with `copy` is the simplest habit.

### Hoisting: state down, events up

A composable that keeps its own state is called **stateful**. It is easy to use, but nobody else can read or set the state. If you move the state to the caller, the composable becomes **stateless**. It receives the value and a function to call when something should change.

```kotlin
@Composable
fun QuantityScreen() {
    var amount by rememberSaveable { mutableStateOf(1) }
    Column {
        QuantityPicker(amount = amount, onAmountChange = { amount = it })
        Text("Total: ${amount * 40}")
    }
}

@Composable
fun QuantityPicker(
    amount: Int,
    onAmountChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        TextButton(
            onClick = { onAmountChange(amount - 1) },
            enabled = amount > 1,
        ) { Text("Less") }
        Text("$amount")
        TextButton(onClick = { onAmountChange(amount + 1) }) { Text("More") }
    }
}
```

This move is called **state hoisting**. Data flows down and events flow up, so there is one owner. The total and the picker can never disagree, because both use the same value. The picker can be used on any screen, shown in a preview with any amount and tested without tricks.

Where should the state live? At the lowest common parent of everything that reads or changes it. Scroll position or an open menu can stay near its composable. Data that comes from a server or decides something important belongs in a view model, which is a later topic.

Do not store what you can calculate. A `total` in its own state can get out of step with `amount`.

### What gets recomposed

When state changes, Compose restarts the smallest composable function that **read** it. In the example, `QuantityScreen` reads `amount`, so it runs again, and its children run again if their inputs changed. Compose skips the rest. You normally do not have to think about this. The performance lesson shows when you should.

### Exercise

Write a stateless `ExpandablePanel` with the parameters `title`, `text`, `expanded` and `onToggle`. A tap on the title shows or hides the text. Then use it in a screen with two panels where at most one is open.

### Solution

```kotlin
@Composable
fun ExpandablePanel(
    title: String,
    text: String,
    expanded: Boolean,
    onToggle: () -> Unit,
) {
    Column(Modifier.fillMaxWidth().clickable(onClick = onToggle)) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        if (expanded) Text(text)
    }
}

@Composable
fun HelpScreen() {
    var open by rememberSaveable { mutableStateOf<Int?>(null) }
    val entries = listOf("Delivery" to "Two days", "Returns" to "Free")
    Column {
        entries.forEachIndexed { index, (title, text) ->
            ExpandablePanel(title, text, expanded = open == index) {
                open = if (open == index) null else index
            }
        }
    }
}
```

"At most one is open" is a rule about both panels, so the state must live above them. One number or null can express exactly the allowed cases. Two booleans could both be true.

### Key points

- `mutableStateOf` makes a value that Compose watches, and `remember` keeps it between runs.
- `rememberSaveable` also survives rotation and a stopped process.
- Change state by assigning a new value, not by changing an object inside it.
- Hoist state to the lowest common owner: values go down, and events go up.
- Calculate values from state, and do not store them twice.

### Questions

Question: What do mutableStateOf and remember each do?
Answer: mutableStateOf creates a value that Compose watches, so a change updates the screen. remember keeps that value when the function runs again. Without it the value would start over at each recomposition.

Question: Why is a text field that gets its value and a change function from outside easier to reuse?
Answer: It does not own any state, so any screen can decide what value to show and what to do with a change. It is also easy to test and preview with a fixed value.

Question: You add an item to a mutable list in a state, and the screen does not change. Why?
Answer: Compose reacts when the state gets a new value. The list object is still the same, so nothing was assigned. Set a new list, or use mutableStateListOf.

Question: When do you use rememberSaveable and not remember?
Answer: When the value should survive rotation or the system stopping the process in the background, such as typed text or the chosen tab. It stores the value in a bundle, so it is for small data only.
