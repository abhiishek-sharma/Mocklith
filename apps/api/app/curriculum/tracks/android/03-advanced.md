---
title: In depth
level: advanced
---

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

### Key points

- The index changes often while scrolling, but the answer to whether it is above five changes rarely.

### Questions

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

### Key points

- Android stopped the process in the background, and the memory of the ViewModel was lost.

### Questions

Question: Text in a form survives rotation, but it is sometimes lost when the user returns after an hour. Why?
Answer: Android stopped the process in the background, and the memory of the ViewModel was lost. Keep the text in SavedStateHandle or a database, so it can be restored in the new process.
