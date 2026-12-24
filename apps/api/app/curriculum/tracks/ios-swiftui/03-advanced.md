---
title: In depth
level: advanced
---

## View identity decides what is kept
SwiftUI must know if a view is the same one as before. Structural identity comes from the type and position in `body`. Explicit identity comes from an `id`, for example in a `ForEach`. While the identity stays the same, `@State` is kept and changes are animated. When it changes, the old view and its state are removed and a new one appears.

Many bugs come from this. An `if` and `else` with the same view inside are two different views, so switching loses the state. A modifier with a changing value is better there. In `ForEach`, using the index as the id mixes up rows after a delete, and a `UUID()` created on each render makes every row new. On the other hand, you can change `.id()` on purpose to reset a form. Avoid `AnyView` in long lists, because it hides the type and makes comparison harder.

```swift
struct TaskList: View {
    let tasks: [TaskItem] // TaskItem is Identifiable with a stable id
    let selectedID: TaskItem.ID?

    var body: some View {
        List {
            ForEach(tasks) { task in
                TaskRow(task: task)
                    .opacity(task.id == selectedID ? 1 : 0.6)
            }
        }
    }
}
```

### Key points

- SwiftUI sees every row as a new view on each update.

### Questions

Question: A row model creates a new UUID each time its computed id is read. What will the user notice?
Answer: SwiftUI sees every row as a new view on each update. Rows lose their state, animations look wrong and scrolling gets slower. The id must be stored and stay the same for the same item.

## The main actor and data races
All changes to the interface must happen on the main thread. In Swift this is expressed with `@MainActor`. Code marked with it runs on the main actor, and the compiler asks for `await` when other code calls it. Mark the classes that hold screen state this way. While the code waits at an `await`, the main thread is free. Heavy calculation without a wait still blocks it, so move that work off the main actor.

An actor protects its data by letting one task in at a time. But at each `await` inside it, another task may enter. So check again after the `await`, or two calls can both load the same thing. Types that cross between actors must be `Sendable`, which means safe to share. The Swift 6 language mode turns such data race problems into compile errors. `@unchecked Sendable` only silences the compiler. It does not make the type safe.

```swift
actor ImageStore {
    private var running: [URL: Task<Data, Error>] = [:]

    func data(for url: URL) async throws -> Data {
        if let task = running[url] {
            return try await task.value
        }
        let task = Task {
            try await URLSession.shared.data(from: url).0
        }
        running[url] = task
        do {
            return try await task.value
        } catch {
            running[url] = nil
            throw error
        }
    }
}
```

### Key points

- While the first call waits, a second call can enter the actor, find nothing stored and start the same download.

### Questions

Question: The actor stores the running task before it waits. What would go wrong if it stored only the finished data?
Answer: While the first call waits, a second call can enter the actor, find nothing stored and start the same download. Storing the task before the await lets the second call wait for the same result.
