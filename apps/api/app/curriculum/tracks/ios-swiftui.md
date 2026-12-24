---
title: iOS with SwiftUI
group: frameworks
summary: Build iOS apps in Swift with views, state, observation and structured concurrency.
aliases: SwiftUI, iOS, iOS development, iPhone development
---

# Basic

## Views are values that describe the screen
In SwiftUI, a view is a struct with a `body` property that describes what to show. It is not the object on the screen. SwiftUI creates these structs often, compares the result with the last one and updates the real screen. So `body` must be fast and must not start work such as a download. You build screens by combining small views in stacks and lists. Modifiers such as `.padding()` do not change a view. Each one wraps it in a new view, so the order matters. A background placed before the padding colors only the content, and one placed after it colors the padded area as well.

```swift
import SwiftUI

struct PriceRow: View {
    let name: String
    let price: String

    var body: some View {
        HStack {
            Text(name)
            Spacer()
            Text(price).bold()
        }
        .padding()
        .background(.yellow)
    }
}
```

Question: Why does the order of padding and background matter in SwiftUI?
Answer: Each modifier wraps the view before it in a new view. A background added after the padding covers the padded area. Added before, it covers only the original content.

## State and Binding
A view struct cannot change its own properties, and SwiftUI creates it again often. `@State` keeps a value outside the struct for as long as the view is on the screen, and a change updates the view. Mark it `private`, because the view that declares it owns it. A child that must change the value gets a `@Binding`, a two-way link and not a copy. You create the link with a dollar sign, as in `$isOn`. If a child only reads the value, pass a plain constant. A common mistake is to set `@State` from a value of the parent in the initializer. Only the first value is used, and later changes from the parent are ignored.

```swift
struct SettingsView: View {
    @State private var soundOn = true

    var body: some View {
        VStack {
            SoundSwitch(isOn: $soundOn)
            Text(soundOn ? "Sound is on" : "Sound is off")
        }
    }
}

struct SoundSwitch: View {
    @Binding var isOn: Bool

    var body: some View {
        Toggle("Sound", isOn: $isOn)
    }
}
```

Question: When does a child view need a Binding, and when is a plain constant enough?
Answer: It needs a Binding when it must change a value that the parent owns, because a Binding is a link to that value. If the child only shows the value, a plain constant is simpler and safer.

# Intermediate

## Observable classes for shared data
When several views share data and logic, put it in a class marked `@Observable`, available from iOS 17. SwiftUI records which properties a view reads in its `body`, and updates only the views that read the changed one. The view that creates the object keeps it in `@State`. Other views take it as a normal property. If a view needs bindings to its fields, mark that property `@Bindable`. For data that many screens need, put the object into the environment.

Older code uses `ObservableObject` with `@Published`. There, any published change updates every view that observes the object. In that style, the owner uses `@StateObject`. Using `@ObservedObject` for an object that the view creates itself is a known bug, because the object can be created again and lose its data.

```swift
@Observable
final class Cart {
    var items: [String] = []
    var note = ""
}

struct ShopView: View {
    @State private var cart = Cart()

    var body: some View {
        Text("\(cart.items.count) items")
        Button("Add lamp") { cart.items.append("Lamp") }
        NoteField(cart: cart)
    }
}

struct NoteField: View {
    @Bindable var cart: Cart

    var body: some View {
        TextField("Note", text: $cart.note)
    }
}
```

Question: How does an Observable class reduce updates compared with an ObservableObject?
Answer: SwiftUI tracks which properties each view reads and updates only the views that read the changed one. With ObservableObject, any published change updates every view that observes it.

## Loading data with the task modifier
The `.task` modifier starts async work when a view appears and cancels it when the view goes away. With `.task(id:)`, it also cancels and restarts when the id changes. That fits a search text or a selected item. If you start a `Task` inside `onAppear` instead, nothing cancels it, and an old answer can overwrite a newer one.

Cancellation in Swift is a request, not a hard stop. Functions such as `Task.sleep` and URL loading react to it by throwing an error, and the type of that error can differ. Your own long loops must check `Task.isCancelled`. Do not show an error message when the reason was only cancellation. Keep one state for loading, ready and failed, so the screen cannot show two of them together.

```swift
struct SearchView: View {
    @State private var text = ""
    @State private var results: [String] = []
    let api: SearchAPI

    var body: some View {
        List(results, id: \.self) { Text($0) }
            .searchable(text: $text)
            .task(id: text) {
                do {
                    try await Task.sleep(for: .milliseconds(300))
                    results = try await api.search(text)
                } catch {
                    if !Task.isCancelled { results = [] }
                }
            }
    }
}
```

Question: How does task with an id make a search field correct and save requests?
Answer: Each change of the text cancels the previous task and starts a new one. With a short sleep first, fast typing cancels the task before a request is sent, and old results cannot replace newer ones.

# Advanced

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

Question: The actor stores the running task before it waits. What would go wrong if it stored only the finished data?
Answer: While the first call waits, a second call can enter the actor, find nothing stored and start the same download. Storing the task before the await lets the second call wait for the same result.
