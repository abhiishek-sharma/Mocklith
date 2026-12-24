---
title: Interview preparation
level: advanced
---

## Core Android questions and small coding tasks
An Android interview usually has three parts: Kotlin and coroutines, the Android system with Compose, and a task in which you design or build a screen. This lesson collects what is asked most and shows how to answer.

### The questions that almost always come

| Question | The point that a good answer must hold |
|---|---|
| What happens on rotation? | the activity is created again, and the view model and saved state survive |
| What happens when the process ends? | only saved state and stored data survive |
| `remember` or `rememberSaveable`? | recomposition only, or also rotation and process end |
| What triggers recomposition? | a change of a state that the composable has read |
| `LaunchedEffect` or `rememberCoroutineScope`? | starts by being on screen, or by an action |
| `StateFlow` or `SharedFlow`? | a present value, or events |
| How do you do background work? | depends: scope, WorkManager, foreground service |
| How do you pass data between screens? | a small id, and the data comes from the repository |
| How do you avoid leaks? | no activity in long-lived objects, remove listeners, use the right scope |

Give the short answer first. Then add one sentence about a case from your work. "On rotation the activity is created again. In our order form we kept the text in the saved state, because users also lost it when the process ended."

### Read this composable

Interviewers like to show code with several mistakes.

```kotlin
@Composable
fun UserScreen(viewModel: UserViewModel = UserViewModel()) {
    var users = mutableStateOf(listOf<User>())
    viewModel.scope.launch { users.value = viewModel.load() }
    Column(Modifier.verticalScroll(rememberScrollState())) {
        users.value.sortedBy { it.name }.forEach { user ->
            Text(
                user.name,
                Modifier.padding(8.dp).clickable { viewModel.open(user) },
            )
        }
    }
}
```

What to say, in this order:

1. The view model is made with its constructor, so there is a new one after each rotation and maybe at each recomposition. Use `viewModel()` or Hilt.
2. The request starts in the body. It runs at each recomposition, and its result causes the next one. This is an endless loop of requests. Load in the view model.
3. The state has no `remember`, so it is always empty after a recomposition.
4. Sorting runs each time. Do it in the view model.
5. A scrolling `Column` creates all rows. Use a `LazyColumn` with keys.
6. The padding is outside `clickable`, so the touch area is small.
7. Loading, error and empty are missing.

### Task: a search field

"Write a search that asks the server while the user types." The interviewer waits for four things: a pause after typing, dropping old answers, a state for each case, and no request for an empty text.

```kotlin
class SearchViewModel(private val repository: SearchRepository) : ViewModel() {
    private val query = MutableStateFlow("")

    val state: StateFlow<SearchState> = query
        .debounce(300)
        .flatMapLatest { text ->
            if (text.isBlank()) flowOf(SearchState.Idle)
            else flow {
                emit(SearchState.Loading)
                emit(SearchState.Ready(repository.search(text)))
            }.catch { e ->
                if (e is IOException) emit(SearchState.Failed) else throw e
            }
        }
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            SearchState.Idle,
        )

    fun onQueryChange(text: String) { query.value = text }
}
```

Explain each line while you write. `flatMapLatest` cancels the old search. `catch` stands inside, on the inner flow. If it stood outside, the first error would end the whole flow and the search would never work again. This detail is a favorite follow-up question.

### Task: a countdown button

"A button sends a code. After a tap it is blocked for 30 seconds and shows the rest."

```kotlin
@Composable
fun ResendButton(onSend: () -> Unit) {
    var rest by rememberSaveable { mutableIntStateOf(0) }

    LaunchedEffect(rest > 0) {
        while (rest > 0) {
            delay(1000)
            rest--
        }
    }
    Button(
        onClick = { onSend(); rest = 30 },
        enabled = rest == 0,
    ) {
        Text(if (rest == 0) "Send code" else "Again in $rest s")
    }
}
```

The key `rest > 0` changes only at the start and at the end, so the effect is not started again each second. Mention the weakness yourself: while the app is in the background, the loop may not be exact. A version for production stores the time when the button becomes free and calculates the rest from the clock. And the server must have its own limit.

### Before the interview

- Build a list screen with loading, error and refresh from an empty project in one hour. This is the most common practical task.
- Open one app of your own and be ready to explain its structure, one decision you would change, and one difficult bug.
- Know the difference between what you use and what you have only read about, and say it openly.

### Exercise

Explain in at most four sentences what happens from the tap on an app icon to the first frame.

### Solution

The home screen sends an intent to the system. The system starts a new process, usually by copying a prepared process called Zygote, and creates the `Application` object. Then it creates the activity and calls `onCreate`, `onStart` and `onResume`; `setContent` starts the first composition. Compose measures, places and draws the elements, and this first frame replaces the splash screen.

### Key points

- Answer first, then the reason, then a short case from practice.
- Know what survives rotation and what survives the end of the process.
- When you review code, look for work in the body, missing `remember`, wrong scopes and missing states.
- In a search, use `debounce`, `flatMapLatest` and an inner `catch`.
- Name the weak points of your own solution.

### Questions

Question: What triggers recomposition?
Answer: A write of a new value to a state that a composable has read. Compose runs the smallest function that contains the read again, and it skips children whose parameters are the same.

Question: Where do you put catch in a search flow with flatMapLatest, and why?
Answer: On the inner flow of one search. An error then becomes a state, and the outer flow goes on with the next text. If catch stands after flatMapLatest, the whole flow is finished after the first error.

Question: What is the difference between a view model scope and a scope from rememberCoroutineScope?
Answer: The scope of the view model survives rotation and ends when the screen leaves the back stack. The other ends when the composable leaves the composition, also on rotation. Animations use the second, and loading and saving use the first.

Question: How does Android decide which process to end when memory is low?
Answer: By importance. The app in front is last, then visible ones and foreground services, and cached apps in the background go first. An app must expect to be ended at any time once it is not visible.

## Scenario questions and Android system design
In the last round you often get an open task: "Design an app for photos" or "Users complain about the battery". There is no single right answer. The interviewer watches if you ask, structure and weigh. This lesson gives a frame and five worked cases.

### A frame for design tasks

1. **Ask.** Who uses it, how much data, offline or not, which devices, how fresh must the data be?
2. **Name the screens and the data** with their fields.
3. **Draw the flow**: server, sync, database, repository, view model, screen.
4. **Go deep** where it is hard: conflicts, large files, long lists.
5. **Name failures**: no network, stopped process, old app version.
6. **Say how you test, release and measure it.**

Speak about costs. "Paging adds complexity. With 200 rows I would leave it out."

### Case 1: design a chat screen

Ask first: single chats or groups, how many messages, are pictures needed, must it work offline?

The database is the source for the screen. Messages have an id made on the phone, the text, a time from the server and a state: sending, sent, failed. When the user sends, the row is saved as "sending" and appears at once. A worker or an open connection delivers it. The server ignores an id that it knows, so a second try does no harm.

While the app is open, a WebSocket brings new messages. In the background it is closed, and a push message wakes the app for a short sync. After each new connection, the app asks for everything after the last number that it has. A push may be lost, so it is never the only way.

The list loads pages from Room, newest at the bottom, with `reverseLayout = true`. Order comes from a number given by the server, not from the clock of the phone, which can be wrong.

### Case 2: battery complaints

**Situation.** After the last release, users write that the app empties the battery.

I look at the vitals: wake locks, wakeups, location in the background, by version. I compare what changed in the release. Typical causes are a location request without an end, a sync every 15 minutes without conditions, a WebSocket in the background, and a flow that is collected with `collectAsState` while nobody looks. I repeat it with a system trace and the Background Task Inspector. The repair could be: collect with the lifecycle, sync every 12 hours with constraints and also when the app opens, and lower the accuracy of the location. After the release I check that the number goes down.

### Case 3: a crash that nobody can repeat

**Situation.** A crash affects one percent of users, only on some phones.

I read the stack trace with the right mapping file and sort by version, device, Android version and language. A cluster gives the hint: one phone maker, one API level, or languages with other digits. I check what the app did before, with log lines that contain no personal data. Then I try the usual conditions: a stopped process, a slow network, a denied permission, a full disk. If I still cannot repeat it, I add a narrow protection with a log entry, release to a small group and learn from the next report. I would not hide it with a wide `catch`.

### Case 4: upload large videos

Ask: how large, only on Wi-Fi, may the user continue to use the app?

The file is split into parts of a few megabytes. The server gives an upload id, and the app stores which parts have arrived. After a break, it continues with the next part. The work runs in WorkManager with a network constraint. For a long upload that the user started, it shows a notification with progress and a cancel button; newer Android versions also offer a job type for transfers that the user started. A checksum proves that each part is complete. The app must copy the video first or keep the permission for its address, because the right to read a picked file can end with the process.

### Case 5: an old, slow code base

**Situation.** "Our app has an activity with 4,000 lines. What do you do?"

I would not write it new. First I would make tests for its most important paths, through the user interface if nothing else is possible. Then I take out one piece at a time: network calls into a repository, state into a view model, then one part of the screen into a composable. Each step is small, can be released and lowers the risk. I agree with the team on a rule that new code follows the new structure. I would explain the cost to the product manager with a number, for example how many bugs of the last months came from this file.

### Questions that you can ask

- How do you test, and what runs before a merge?
- How much of the app is in Compose?
- How often do you release, and how do you stop a bad release?

They show that you think about daily work.

### Exercise

Design in ten lines: an app for technicians who fill in reports in cellars without a network, with photos and a signature of the customer.

### Solution

1. Questions: how many reports per day, does one report belong to one person, must the office see it at once?
2. Tables: report, answer, photo (path, state) and signature, with ids made on the phone.
3. The form saves each answer at once in Room, so a stopped process loses nothing.
4. Photos are made smaller and stored in `filesDir`, with only the path in the table.
5. "Finish" sets the report to "ready" and locks it.
6. A worker with a network constraint sends photos first, then the report with the photo ids.
7. The server accepts each id once.
8. The list shows the state of each report: draft, waiting, sent, failed with the reason.
9. Data on the phone is deleted some days after the server has confirmed it, because it is personal.
10. Conflicts are rare, because one report has one owner. If the office changes it, the server version wins, and the app shows a note.

### Key points

- Ask before you design, and name what you leave out.
- The local database as the source, ids made on the phone and a worker solve most offline tasks.
- For problems in production: numbers, a guess, a way to repeat it, a repair, and a check afterwards.
- Change old code in small steps that are protected by tests.

### Questions

Question: How would you design an app that works offline and syncs later?
Answer: The screen reads only the database. Changes are saved locally with an id made on the phone and a mark for sending. A WorkManager job sends them when there is a network, and the server ignores ids it already knows. For changes to the same item, a version number shows a conflict, and a rule decides.

Question: Messages appear twice in a chat after a bad connection. What is missing?
Answer: A unique id made by the phone. The first try reached the server but the answer was lost, so the app sent it again. With the id, the server recognizes the second try, and the app updates the existing row.

Question: Why should a chat not order messages by the time of the phone?
Answer: The clock of a phone can be wrong or in another state than that of others. The server gives each message a growing number, and all devices sort by it. Until then, own messages that are still being sent stay at the end.

Question: How do you react to a crash that you cannot repeat?
Answer: I group the reports by version, device and system to find a pattern, read the trace with the mapping file, and test conditions such as a stopped process and a slow network. If that fails, I add targeted logs without personal data, release to a small group and look again.
