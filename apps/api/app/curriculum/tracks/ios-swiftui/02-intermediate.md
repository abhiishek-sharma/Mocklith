---
title: Going further
level: intermediate
---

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

### Key points

- SwiftUI tracks which properties each view reads and updates only the views that read the changed one.

### Questions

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

### Key points

- Each change of the text cancels the previous task and starts a new one.

### Questions

Question: How does task with an id make a search field correct and save requests?
Answer: Each change of the text cancels the previous task and starts a new one. With a short sleep first, fast typing cancels the task before a request is sent, and old results cannot replace newer ones.
