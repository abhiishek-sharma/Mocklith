---
title: SwiftUI in depth
level: advanced
---

## View identity decides what is kept
State that resets for no reason, animations that fade instead of move, tasks that start twice: most strange SwiftUI bugs have one root. SwiftUI must decide whether a view is **the same one as before**. This is called identity.

### Two kinds of identity

**Structural identity** comes from the type and the place in `body`. The first text in this stack is always "the first text in this stack".

**Explicit identity** comes from you: `.id(person.id)`, or the ids in a `ForEach`.

While the identity stays the same, SwiftUI keeps the `@State`, keeps the running `.task`, and animates changes. When it changes, the old view goes away with its state, and a new one starts from the beginning.

```swift
struct Badge: View {
    let isActive: Bool

    var body: some View {
        if isActive {
            CounterView().background(.green)
        } else {
            CounterView().background(.gray)
        }
    }
}
```

These are two different views, one per branch. When `isActive` changes, the counter starts again at 0. Write the condition into the value instead:

```swift
CounterView().background(isActive ? Color.green : Color.gray)
```

Now it is one view with a changing color. State is kept, and the color is animated.

> Beware of a helper such as `.if(condition) { $0.background(...) }`, which many projects define. It hides an `if` with two branches, so the view loses its state each time the condition changes.

### The attribute graph

Behind your structs, SwiftUI keeps a long-lived structure, often called the **attribute graph**. It stores each state value, each `body` result, and which one depends on which. When a state changes, SwiftUI marks what depends on it as outdated. Before the next frame, it calls the outdated bodies again and compares.

Three steps happen for each update:

1. A state, a binding or an observed property changes.
2. The bodies that read it run again.
3. SwiftUI compares the new values with the old ones. A child whose inputs are equal is not asked again.

So a `body` that runs is not yet a problem. It becomes one when it is slow or when far too many run.

### What makes a child update?

A child is updated when one of its stored properties differs, when a state it reads has changed, or when an environment value that it reads has changed. For simple values, the comparison works well. For closures it does not: two closures cannot be compared reliably. A child that receives a new closure on each pass may therefore be updated every time. If this shows up in a profile, make the child `Equatable` and compare only the data, with `.equatable()` where you use it.

To find out why a body ran, put this line in it while debugging:

```swift
let _ = Self._printChanges()
```

It prints which property changed. `@self` means the struct itself had a different value, and `@identity` means that the view is new.

### Use identity on purpose

Giving a new id is the clean way to reset a part of the screen:

```swift
FormEditor(person: person)
    .id(person.id)
```

When another person is selected, the editor starts with fresh state. The same trick restarts a `.task`, although `.task(id:)` is better when only the work should restart. Do not use a changing id to force an update. If a view does not update, it does not read the data that changed, and that is what must be fixed.

### The type of body

The result of `body` is a long type such as `VStack<TupleView<(Text, Button<Text>)>>`. SwiftUI uses it to know the structure without looking. `AnyView` erases the type. SwiftUI then sees only a box and must compare more at run time. When the type inside changes, the state is lost. Use `@ViewBuilder` functions or `Group` with an `if` instead of `AnyView`, above all in long lists.

### Lifetime of state

`onAppear` and `onDisappear` do not say when state begins and ends. In a `TabView` or a stack, a view can disappear and keep its state. In a `LazyVStack`, a row that scrolls away may lose its `@State` when it is created again later. So keep anything important, such as a draft or a selection, in a model outside the row.

### Exercise

A chat shows either a compact or a wide message field, depending on the width: `if isWide { MessageField().frame(maxWidth: 600) } else { MessageField() }`. Users complain that their text disappears when they turn a tablet. Explain it and give two fixes.

### Solution

Turning changes `isWide`, so the other branch becomes active. It is a new `MessageField` with empty state. First fix: keep one view, `MessageField().frame(maxWidth: isWide ? 600 : .infinity)`. Second fix: move the draft out of the field into the parent, and pass a binding, `MessageField(text: $draft)`. The second is stronger, because the draft then also survives other changes and can be saved. In practice, do both.

### Key points

- Same identity means that state, tasks and animations go on. New identity means a new start.
- An `if` with two branches gives two identities. Prefer one view with changing values.
- `_printChanges` shows why a body ran.
- Reset a view on purpose with a new `.id`, and avoid `AnyView`.

### Questions

Question: What is the difference between structural and explicit identity?
Answer: Structural identity comes from the type and position of a view in the body. Explicit identity is given with `.id` or through the ids in a ForEach. When either changes, SwiftUI drops the old view with its state and creates a new one.

Question: Why is a conditional modifier helper dangerous?
Answer: It returns two different view types from an `if`. When the condition changes, the identity changes, so state is lost and the change is not animated smoothly. Put the condition into the value of the modifier.

Question: Does it matter how often body runs?
Answer: Less than how long it takes. SwiftUI expects many calls and updates only real differences on the screen. It matters when a body does heavy work or when a state high in the tree makes hundreds of bodies run.

Question: Why is AnyView discouraged in long lists?
Answer: It hides the type, so SwiftUI cannot use the static structure and must do more work to compare. If the wrapped type changes, state is lost. A ViewBuilder with an `if` keeps the types visible.

## How layout works and how to write your own
Sooner or later a view is not where you want it, and adding frames makes it worse. The layout system has only a few rules. Once you know them, you can work out any case with a pencil.

### Three steps

1. The parent **proposes** a size to the child.
2. The child **chooses** its own size.
3. The parent **places** the child.

The parent cannot force a size. `.frame(width: 100)` around a picture without `.resizable()` gives a box of 100 points with a larger picture that sticks out.

How views answer a proposal:

| View | Chooses |
|---|---|
| `Text` | what the text needs, up to the offered width, then wraps or cuts |
| `Color`, shapes, `Spacer` in its direction | everything that is offered |
| `Image` | its own size, unless it is resizable |
| `ScrollView` | everything that is offered; its content may be any length |
| `.fixedSize()` | its ideal size, whatever is offered |

`.frame(maxWidth: .infinity)` offers the box up to all the width, and `alignment:` places the child inside it. `.fixedSize(horizontal: false, vertical: true)` is the usual cure for a text that is cut with "..." although there is room below.

### How a stack divides space

An `HStack` first asks each child how flexible it is. The least flexible gets its size first, and the rest share what remains. With `.layoutPriority(1)`, a child is served before the others:

```swift
HStack {
    Text(fileName).lineLimit(1).truncationMode(.middle)
    Text("12 MB").layoutPriority(1)
}
```

The size stays complete, and the long name is shortened in the middle. This solves the most common row problem.

### Reading sizes

`GeometryReader` gives you the offered size, but it also takes all of it and puts its content at the top left. Inside a stack, this breaks the layout. Often there is something better:

- `.containerRelativeFrame(.horizontal) { width, _ in width * 0.8 }` for a part of the container.
- `.onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }` to read a size without changing the layout.
- `.visualEffect { content, geometry in ... }` for effects that depend on the position while scrolling.
- `ViewThatFits` to choose between versions.

If you do need a `GeometryReader`, put it into `.background` or `.overlay`, where it takes the size of the view. Do not store a size in a state that changes the same size again. That gives an endless loop.

### Your own layout

A row of tags that wraps to the next line does not exist as a ready container. The protocol `Layout` lets you write one. It has the same two questions: how large are you, and where does each child go?

```swift
struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(
        proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
    ) -> CGSize {
        let width = proposal.width ?? .infinity
        return arrange(subviews, width: width).size
    }

    func placeSubviews(
        in bounds: CGRect, proposal: ProposedViewSize,
        subviews: Subviews, cache: inout ()
    ) {
        let points = arrange(subviews, width: bounds.width).points
        for (view, point) in zip(subviews, points) {
            view.place(
                at: CGPoint(x: bounds.minX + point.x, y: bounds.minY + point.y),
                proposal: .unspecified
            )
        }
    }

    private func arrange(
        _ subviews: Subviews, width: CGFloat
    ) -> (size: CGSize, points: [CGPoint]) {
        var points: [CGPoint] = []
        var x: CGFloat = 0, y: CGFloat = 0
        var lineHeight: CGFloat = 0, widest: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > 0, x + size.width > width {
                x = 0
                y += lineHeight + spacing
                lineHeight = 0
            }
            points.append(CGPoint(x: x, y: y))
            x += size.width + spacing
            lineHeight = max(lineHeight, size.height)
            widest = max(widest, x - spacing)
        }
        return (CGSize(width: widest, height: y + lineHeight), points)
    }
}
```

You use it like a stack: `FlowLayout { ForEach(tags, id: \.self) { TagView($0) } }`. Both methods call the same `arrange`, so size and places can never disagree. `bounds` does not start at zero, so add `minX` and `minY`. A layout may be asked for its size several times per pass, therefore keep it quick, or store results in the `cache`.

### Passing values up

The environment sends values down. A **preference** sends them up: a child sets a value with `.preference(key:value:)`, and a parent reads it with `.onPreferenceChange`. The navigation title works in this way. It is useful to give several views the width of the widest one.

### Finding layout mistakes

Put `.border(.red)` after each suspicious modifier. You see at once which box is too large. Then ask for that box: what was offered, and what did it choose?

### Exercise

You want two buttons below each other, both as wide as the wider one, and not as wide as the screen. Find a solution without measuring.

### Solution

```swift
VStack {
    Button { save() } label: {
        Text("Save and close").frame(maxWidth: .infinity)
    }
    Button { cancel() } label: {
        Text("Cancel").frame(maxWidth: .infinity)
    }
}
.buttonStyle(.bordered)
.fixedSize(horizontal: true, vertical: false)
```

Both labels want all the width. `.fixedSize` makes the stack take its ideal width, which is that of the widest child. The stack then offers this width to both, and they fill it.

### Key points

- The parent proposes, the child chooses its size, and the parent places it.
- `.layoutPriority` protects a view in a narrow row, and `.fixedSize` stops cutting.
- `GeometryReader` takes all offered space. Prefer the newer, more precise modifiers.
- A custom `Layout` answers two questions: its size and the place of each child.

### Questions

Question: How does the SwiftUI layout process work?
Answer: The parent offers a size, the child decides on its own size, and the parent places the child in its own space. A parent cannot force a size. A frame is only another view that makes its own proposal.

Question: What problem can GeometryReader cause?
Answer: It takes all space that is offered and aligns its content at the top left, so it can blow up a stack. Use it in a background or overlay, or use `containerRelativeFrame` or `onGeometryChange` instead.

Question: A price in a row is cut off because the name is long. How do you fix it?
Answer: Give the price `.layoutPriority(1)` or `.fixedSize()`, and let the name have a line limit. The price then gets its space first, and the name is shortened.

## Finding and fixing slow screens
A phone draws 60 or 120 pictures per second. For 120, all work for one picture must be done in about 8 milliseconds. If your code takes longer, a picture is dropped, and scrolling stutters. This is called a **hitch**. If the main thread is busy for a longer time, the app does not react at all, which is a **hang**.

### Measure first

Use a real device and a release build. The simulator runs on a fast computer, and a debug build is much slower than the real app. Choose Product, Profile in Xcode. **Instruments** starts with these tools:

| Tool | Answers |
|---|---|
| SwiftUI | which bodies run, how often and how long |
| Time Profiler | which functions use the processor |
| Hangs, Animation Hitches | when the main thread was too late |
| Allocations, Leaks | what fills the memory |

Do one thing in the app that feels slow, stop the recording and look at that moment. After release, the Organizer in Xcode shows hangs, launch time and crashes from real users.

### Slow body

`body` must only describe. These things do not belong there:

```swift
var body: some View {
    let formatter = DateFormatter()
    let sorted = orders.sorted { $0.date > $1.date }
    List(sorted) { order in
        Text(formatter.string(from: order.date))
    }
}
```

The sorting runs for every update, also when only a search text changes. Sort when the data changes, and keep the result in the model. A formatter is expensive to create, and `Text(order.date, format: ...)` keeps one for you.

### Too many bodies

If one state high in the tree changes 60 times per second, such as a scroll position, everything that reads it updates 60 times per second. Three cures:

- **Read late.** Pass the model down, and let only the small view read the changing property.
- **Split views.** A part in its own struct is skipped when its inputs are equal. A part in a computed property of the same struct is not.
- **Round.** Store "is the header visible" as a `Bool` instead of the exact position.

```swift
struct PlayerScreen: View {
    let player: PlayerModel

    var body: some View {
        VStack {
            CoverView(cover: player.cover)
            TimeLabel(player: player)
        }
    }
}

struct TimeLabel: View {
    let player: PlayerModel
    var body: some View {
        Text(player.seconds, format: .number.precision(.fractionLength(0)))
    }
}
```

The time changes many times per second, but only `TimeLabel` reads it. With `player` as an observable class, the cover is not touched.

### Lists

- Use `List` or `LazyVStack`, never a plain `VStack` for many rows.
- Ids must be stable. New ids mean that all rows are built again.
- A `ForEach` body should give one view per element. An `if` that sometimes gives none forces SwiftUI to build all rows to count them. Filter the data before.
- Blur, large shadows and masks are costly when hundreds move. `.drawingGroup()` draws a complex graphic as one picture, but it uses more memory.

### Pictures

A photo of 12 megapixels needs about 48 MB in memory, because each pixel takes 4 bytes. The file size does not matter. A row of 60 points needs a tiny part of it. Make it small while decoding:

```swift
import ImageIO
import UIKit

func thumbnail(at url: URL, maxPixels: Int) -> UIImage? {
    let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceShouldCacheImmediately: true,
        kCGImageSourceThumbnailMaxPixelSize: maxPixels,
    ]
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateThumbnailAtIndex(
              source, 0, options as CFDictionary
          )
    else { return nil }
    return UIImage(cgImage: image)
}
```

This never loads the full picture into memory. Call it away from the main actor. Too much memory does not only make an app slow: the system ends it without a crash message.

### The main actor

All screen changes happen on the main actor. A model marked `@MainActor` does all its work there too, unless you move it. Reading a large file, decoding a long JSON text or sorting 50,000 items belongs into a function outside the main actor:

```swift
@concurrent
func parse(_ data: Data) async throws -> [Order] {
    try JSONDecoder().decode([Order].self, from: data)
}
```

`@concurrent`, from Swift 6.2 on, says that the function always runs away from the caller's actor. In older projects, use a `nonisolated` async function or an actor for the same purpose. Then `orders = try await parse(data)` in the model keeps the screen free. The result must be Sendable.

### Start of the app

The system expects the first picture quickly and ends an app that takes far too long to start. Do nothing at the start that can wait: open the database lazily, set up tracking later, show cached data before you ask the server.

### Exercise

A list of 5,000 orders stutters. The profile shows that `OrderListModel.visible` is called very often and takes 6 milliseconds. It is a computed property that filters and sorts. What do you do?

### Solution

A computed property runs on each read, and several views read it in each update. Store the result, and calculate it only when an input changes:

```swift
@MainActor
@Observable
final class OrderListModel {
    private(set) var visible: [Order] = []
    private var orders: [Order] = []
    var search = "" { didSet { update() } }

    func set(_ newOrders: [Order]) {
        orders = newOrders.sorted { $0.date > $1.date }
        update()
    }

    private func update() {
        visible = search.isEmpty
            ? orders
            : orders.filter { $0.title.localizedStandardContains(search) }
    }
}
```

The sorting now runs once per new list, and the filter once per change of the text. If 6 milliseconds per letter are still too much, wait for a pause in typing and filter outside the main actor.

### Key points

- Measure a release build on a real device before you change anything.
- Keep `body` free of sorting, formatting and loading.
- Let the smallest possible view read a value that changes often.
- Make pictures small while decoding, and move heavy work off the main actor.

### Questions

Question: Scrolling stutters in a list with photos. How do you proceed?
Answer: Profile on a device. Usual causes are full-size pictures, decoding on the main thread, unstable ids and heavy bodies. Load small versions away from the main actor, cache them, and check again with the hitches tool.

Question: Why does moving a part of body into its own View struct help?
Answer: SwiftUI compares the inputs of the child struct and skips its body when they are equal. A computed property or a function in the same struct is part of the parent's body and always runs with it.

Question: How much memory does a photo with 4000 by 3000 pixels need on screen?
Answer: About 48 MB, because 12 million pixels take 4 bytes each when decoded, no matter how small the file is. Decode a smaller version that fits the view.

Question: The app freezes for half a second when a large answer arrives, although the request is async. Why?
Answer: Waiting for the network was async, but decoding or sorting runs on the main actor. Move it to a function that runs outside it, and assign only the finished result on the main actor.
