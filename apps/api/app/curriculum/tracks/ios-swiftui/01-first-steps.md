---
title: First steps with SwiftUI
level: basic
---

## Create an app and read its first view
An iPhone app is a program that shows screens and reacts to touches. For many years, developers built these screens with a library named **UIKit**: they created objects such as labels and buttons, and then changed them step by step. **SwiftUI** works the other way around. You describe what the screen should look like for the current data, and the system keeps the screen up to date. This style is called **declarative**.

This course expects that you know basic Swift: optionals, structs, closures and protocols.

### What you need

You need a Mac with **Xcode**, the free program for building apps on Apple systems. It contains the editor, the compiler, the simulator for phones and tablets, and tools for measuring. To run an app on your own phone, sign in with a free Apple Account. To publish an app you need a paid membership in the developer program.

Create a project with File, New, Project, then iOS and App. Choose SwiftUI as the interface. The **bundle identifier**, such as `com.example.Tasks`, is the unique name of your app. It cannot change after you publish.

### The two files

```swift
import SwiftUI

@main
struct TasksApp: App {
    var body: some Scene {
        WindowGroup {
            WelcomeView()
        }
    }
}
```

`@main` marks the place where the program starts. An `App` contains one or more **scenes**. A `WindowGroup` is a scene that shows your views in a window. On a phone there is one window, and on a tablet the user may open several.

```swift
import SwiftUI

struct WelcomeView: View {
    let name = "Mina"

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "checklist")
                .font(.largeTitle)
            Text("Hello, \(name)")
                .font(.title)
            Text("You have 3 open tasks")
                .foregroundStyle(.secondary)
        }
        .padding()
    }
}

#Preview {
    WelcomeView()
}
```

A **view** is a struct that adopts the protocol `View`. Its only requirement is `body`, which returns other views. `some View` means "one specific type of view, and I do not write its long name". `VStack` puts views below each other. Calls with a dot, such as `.font`, are **modifiers** that change how a view looks or behaves.

`#Preview` shows the view next to your code in Xcode, without starting the app. You can write several, for example one with a long name and one in dark mode. Press Command and R to run the app in the simulator.

### A view is a description

This is the idea that makes the rest of SwiftUI easy. `WelcomeView` is not the thing on the screen. It is a small value that describes it. SwiftUI calls `body` when the data may have changed, compares the new description with the old one, and updates only the real parts that differ.

Three rules follow:

- Views are cheap. Create many small ones.
- `body` can run at any time and very often. It must be fast, and it must not change anything or start work such as a download.
- You never say "find the label and change its text". You change the data, and the text follows.

> If you catch yourself asking "how do I get the text field object?", stop. Ask "which value should this field show?" instead.

### When a build fails

A mistake in a large `body` often gives a message such as "unable to type-check this expression in reasonable time" or marks the wrong line. SwiftUI turns the whole body into one big type, and the compiler gets lost. Comment out half of the body until the error goes away, or move parts into views of their own. Smaller views give better messages.

If a preview does not appear, press the refresh button in the canvas and read the message there. The usual reason is a normal compile error somewhere in the project, or a crash because the preview lacks some data that the view needs.

### Exercise

Create a view `BookCard` that takes a `title` and an `author`. It shows a book symbol, the title in bold and the author below in a lighter color. Add two previews, one with a very long title.

### Solution

```swift
struct BookCard: View {
    let title: String
    let author: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Image(systemName: "book")
            Text(title).bold()
            Text(author).foregroundStyle(.secondary)
        }
        .padding()
    }
}

#Preview("Short") {
    BookCard(title: "Tea", author: "Lena Holm")
}

#Preview("Long title") {
    BookCard(
        title: "A very long title that needs more than one line on a phone",
        author: "Omar Said"
    )
}
```

The properties have no default, so Swift's automatic initializer asks for them. The second preview shows at once how the text wraps.

### Key points

- A SwiftUI view is a value that describes the screen, not an object on the screen.
- `body` runs often, so it must be fast and must not start work.
- `App` contains scenes, and a `WindowGroup` shows your first view.
- Small views give clearer compiler errors and are easy to preview.

### Questions

Question: What is the difference between declarative and imperative user interface code?
Answer: In imperative code, such as classic UIKit, you change objects step by step. In declarative code you describe the screen for the current state, and the framework works out what must change. This avoids screens that no longer match the data.

Question: What does some View mean as the type of body?
Answer: The body returns one specific type that conforms to `View`, and its exact name is hidden. The compiler knows the real type, which can be very long, so SwiftUI can compare views efficiently.

Question: Why must body not start a network request?
Answer: SwiftUI may call `body` at any time and many times. Each call would start another request. Work belongs in a modifier such as `task`, or in an action such as a button tap.

## Stacks, frames and the order of modifiers
Two questions fill the first weeks with SwiftUI: how do I put this view there, and why is my background too small? Both answers come from one idea. Each view is a rectangle, and modifiers wrap one rectangle in another.

### Stacks and spacers

| Container | Places its views |
|---|---|
| `HStack` | side by side |
| `VStack` | below each other |
| `ZStack` | on top of each other, the last one in front |
| `Grid` | in rows and columns that line up |
| `ScrollView` | in an area that scrolls |

Stacks take a `spacing` and an `alignment`. The alignment is for the other direction: a `VStack` aligns `.leading`, `.center` or `.trailing`. Without a value, the system chooses the space between views.

```swift
struct PriceRow: View {
    let name: String
    let price: String

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(name)
            Spacer()
            Text(price).bold()
        }
        .padding()
        .background(.yellow)
    }
}
```

A `Spacer` takes all free space and pushes its neighbors apart. `.firstTextBaseline` puts the texts on one line, even if their sizes differ.

### Every modifier wraps

A modifier does not change a view. It returns a new view with the old one inside. So the order matters:

```swift
VStack(spacing: 20) {
    Text("A")
        .padding()
        .background(.yellow)

    Text("B")
        .background(.yellow)
        .padding()
}
```

For A, the padding comes first and makes the rectangle larger. The background then fills the larger one. For B, the background fills only the text, and the padding adds empty space outside. Read modifiers from top to bottom as "take this, then wrap it".

The same holds for touches. `.padding()` before `.onTapGesture` makes the padded area react. After it, only the text does.

### Frames

```swift
Text("Save")
    .frame(maxWidth: .infinity, minHeight: 44)
    .background(.blue)
    .clipShape(.rect(cornerRadius: 10))
```

`.frame` puts the view into an invisible box. It does not stretch the text itself. `maxWidth: .infinity` means "as wide as you are allowed to be", which is the normal way to make something fill the width. Fixed values such as `width: 340` look fine on your phone and wrong on the next one. Use them for icons and pictures, and let texts find their own size.

The smallest comfortable area for a finger is 44 by 44 points. A **point** is a unit that is independent of the screen. On most phones, one point is two or three pixels wide.

### Overlay, background or ZStack

To put a small badge on a picture, use `.overlay`. The overlay gets the size of the picture and does not change the layout.

```swift
Image("lamp")
    .resizable()
    .scaledToFit()
    .overlay(alignment: .topTrailing) {
        Text("New")
            .padding(6)
            .background(.red)
            .foregroundStyle(.white)
            .padding(8)
    }
```

A `ZStack` is as large as its largest child, so a big decoration can push other views away. Prefer `.overlay` and `.background` when one view is the main one and the other follows it.

### Safe areas and small screens

The **safe area** is the part that is not covered by the notch, the home bar or a navigation bar. Your content stays inside by itself. A background color may run to the edges: `.background(.blue.gradient, ignoresSafeAreaEdges: .all)`. Do not ignore the safe area for text and buttons.

Use a `ScrollView` for everything that could be higher than the screen. This is more than you think: with large text settings, even a short form no longer fits.

`ViewThatFits` tries several versions and shows the first one that fits. That helps with a row that should become a column when space is short.

### Reusing a look

If several views share the same modifiers, write a `ViewModifier` or, more simply, an extension:

```swift
extension View {
    func card() -> some View {
        self
            .padding()
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.background.secondary, in: .rect(cornerRadius: 12))
    }
}
```

Now `Text("Hello").card()` works everywhere. For buttons, use a `ButtonStyle`, so that the pressed look is part of it.

### Exercise

Build a row for a contact: a round picture of 48 points on the left, the name in bold and the phone number below each other next to it, and a phone symbol at the right edge. The whole row has a light gray background with round corners.

### Solution

```swift
struct ContactRow: View {
    let name: String
    let phone: String

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "person.fill")
                .frame(width: 48, height: 48)
                .background(.teal, in: .circle)
            VStack(alignment: .leading) {
                Text(name).bold()
                Text(phone).foregroundStyle(.secondary)
            }
            Spacer()
            Image(systemName: "phone")
        }
        .padding()
        .background(.gray.opacity(0.15), in: .rect(cornerRadius: 12))
    }
}
```

The `Spacer` pushes the phone symbol to the right. The padding stands before the background, so the gray area is larger than the content.

### Key points

- Each modifier wraps the view before it, so the order changes the result.
- `.frame` adds a box around a view. `maxWidth: .infinity` fills the width.
- Use `.overlay` and `.background` for decoration, because they do not change the layout.
- Avoid fixed sizes for text, and scroll whatever may not fit.

### Questions

Question: Why does the order of padding and background matter in SwiftUI?
Answer: Each modifier wraps the view before it in a new view. A background added after the padding covers the padded area. Added before, it covers only the original content.

Question: When do you use an overlay instead of a ZStack?
Answer: When one view decides the size and the other only decorates it, such as a badge on a picture. An overlay takes the size of its view and does not affect the layout. A ZStack grows to its largest child.

Question: How do you make a button as wide as the screen without a fixed number?
Answer: Give its label `.frame(maxWidth: .infinity)` and add some padding outside. It then uses the offered width on every device.

Question: What is the safe area?
Answer: The part of the screen that is not covered by system elements such as the notch, the home bar or navigation bars. Content stays inside it, and only backgrounds should run beyond it.

## Text, images, colors and controls
Most screens are made of the same small set of parts. This lesson goes through them and shows the options that you need often. It also shows how to follow the settings of the user, because a good app looks right in dark mode and with large text without extra work.

### Text

```swift
VStack(alignment: .leading, spacing: 8) {
    Text("Invoice").font(.headline)
    Text(129.5, format: .currency(code: "EUR"))
    Text(Date.now, format: .dateTime.day().month().year())
    Text("Pay **today** and save")
        .lineLimit(2)
        .multilineTextAlignment(.leading)
}
```

Use the text styles `.largeTitle`, `.title`, `.headline`, `.body`, `.caption` instead of fixed sizes. They grow when the user chooses larger text in the settings, which is called **Dynamic Type**. `Text(value, format:)` follows the region of the user, so a German phone shows a comma in the price. Never build prices or dates by joining strings.

A literal in `Text("...")` can contain simple Markdown and is looked up in your translations. A `String` variable is shown as it is.

### Images

```swift
Image("lamp")
    .resizable()
    .scaledToFill()
    .frame(width: 120, height: 80)
    .clipped()

Image(systemName: "heart.fill")
    .foregroundStyle(.pink)
    .imageScale(.large)
```

The first picture comes from the **asset catalog**, a folder in the project for pictures, colors and the app icon. Without `.resizable()`, a picture keeps its own size and ignores the frame. `.scaledToFit()` shows all of it, and `.scaledToFill()` fills the frame and cuts off the rest, so add `.clipped()`.

`systemName` uses **SF Symbols**, a large set of icons from Apple that match the text around them. `Label("Delete", systemImage: "trash")` joins an icon and a text, and each place shows it in a fitting way.

A picture from the internet loads with `AsyncImage`:

```swift
AsyncImage(url: photo.url) { phase in
    switch phase {
    case .success(let image): image.resizable().scaledToFit()
    case .failure: Image(systemName: "photo")
    default: ProgressView()
    }
}
```

It is good for simple cases. It does not keep pictures between scrolls in a controlled way, so apps with long lists of photos use a loader with a cache of their own.

### Colors and dark mode

Use names for a role and not for a shade: `.primary` and `.secondary` for text, `.background` for surfaces, `.tint` for the color of your app. They switch in dark mode. For your own colors, add a color set to the asset catalog with a light and a dark version. `Color(red: 1, green: 1, blue: 1)` is white in both modes, and white text on it disappears.

Check both modes in the preview: `.preferredColorScheme(.dark)`.

### Buttons

```swift
Button("Save", systemImage: "checkmark") {
    save()
}
.buttonStyle(.borderedProminent)
.disabled(title.isEmpty)

Button("Delete", role: .destructive) {
    isAsking = true
}
```

A button has an action and a label. The label may be any view. The styles `.bordered` and `.borderedProminent` give the usual look. One screen should have one prominent button. The role `.destructive` turns it red and helps assistive technology. `.disabled` makes it gray and ignores taps.

Do not use `Text("Save").onTapGesture { }` as a button. It has no pressed look, and a screen reader does not know that it can be pressed.

### Controls that hold a value

| Control | For |
|---|---|
| `Toggle` | on or off |
| `TextField`, `SecureField` | one line of text, hidden text |
| `TextEditor` | longer text |
| `Slider`, `Stepper` | a number in a range |
| `Picker` | one of several choices |
| `DatePicker` | a day or a time |
| `ProgressView` | work that is going on |
| `Gauge` | a level in a range |

They all take a **binding**, written with a dollar sign: `Toggle("Sound", isOn: $soundOn)`. A binding is a two-way link to a value. The next lesson explains it.

The same `Picker` can be a menu, a wheel or a row of segments: `.pickerStyle(.segmented)`. SwiftUI often separates what a control means from how it looks. Styles are set from outside and apply to all controls inside a container.

### Exercise

Build a view for a product: a picture 100 points high that shows completely, the name as a headline, the price in the user's format, and a button "Add to cart" that is gray when the product is sold out.

### Solution

```swift
struct ProductView: View {
    let name: String
    let price: Decimal
    let isSoldOut: Bool
    let onAdd: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Image("product")
                .resizable()
                .scaledToFit()
                .frame(height: 100)
            Text(name).font(.headline)
            Text(price, format: .currency(code: "EUR"))
            Button(isSoldOut ? "Sold out" : "Add to cart", action: onAdd)
                .buttonStyle(.borderedProminent)
                .disabled(isSoldOut)
        }
    }
}
```

The view does not know what adding means. It calls `onAdd`, and the parent decides. This keeps the view easy to preview and to reuse.

### Key points

- Use text styles and `format:`, so that text follows the user's size and region.
- Pictures need `.resizable()` before a frame has an effect.
- Name colors by role, and give your own colors a dark version.
- Use a real `Button` for anything that can be pressed.

### Questions

Question: What is Dynamic Type, and how do you support it?
Answer: It is the system setting for the text size. Use text styles such as `.body` instead of fixed sizes, let views grow, and test with the largest sizes. Then the text scales by itself.

Question: Why is onTapGesture on a text a bad replacement for a Button?
Answer: It has no pressed state, no disabled state and no button trait for screen readers. Keyboard and switch users may not reach it. A Button brings all of that.

Question: A picture ignores the frame that you set. What is missing?
Answer: `.resizable()`. Without it, an Image is drawn in its own size, and the frame is only an empty box around it. Add `.scaledToFit()` or `.scaledToFill()` to keep the proportions.

## State and bindings
A counter shows 0. The user taps, and it should show 1. But a view is a struct, and SwiftUI makes a new one all the time. Where does the number live? This lesson answers that, and it is the most important one of the chapter.

### State belongs to one view

A view cannot change its own normal properties. `@State` asks SwiftUI to keep a value for you, outside the struct, for as long as the view is on the screen.

```swift
struct CounterView: View {
    @State private var count = 0

    var body: some View {
        VStack {
            Text("Count: \(count)")
            Button("Add one") { count += 1 }
        }
    }
}
```

When `count` changes, SwiftUI calls `body` again, sees a new text and updates the screen. You never tell the text to change. The screen is a function of the state.

Mark `@State` as `private`. The view that declares it owns it, and no other view should set it from outside. The first value is used only once, when the view appears for the first time.

### Values that follow from others

Do not store what you can calculate. Two stored values can disagree.

```swift
struct GuestList: View {
    @State private var guests = ["Mina", "Omar"]
    @State private var search = ""

    private var visible: [String] {
        search.isEmpty
            ? guests
            : guests.filter { $0.localizedStandardContains(search) }
    }

    var body: some View {
        VStack {
            TextField("Search", text: $search)
            Text("\(visible.count) of \(guests.count)")
            ForEach(visible, id: \.self) { Text($0) }
        }
    }
}
```

`visible` is a computed property. If it were a second `@State`, you would have to update it on every change of the list and of the search text, and one day you would forget.

### A binding is a link

A child view often needs to change a value that its parent owns. Pass a **binding**. It is not a copy but a pair of functions, one to read and one to write.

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

The dollar sign makes a binding from a state. The value still exists once, in the parent. This is the principle of a **single source of truth**: one owner for each value, and everybody else reads it or has a link to it.

If the child only shows the value, pass a plain `let`. Give a view as little power as it needs.

You can also make a binding by hand, for example to convert a value:

```swift
Toggle("All done", isOn: Binding(
    get: { tasks.allSatisfy(\.isDone) },
    set: { value in for index in tasks.indices { tasks[index].isDone = value } }
))
```

For previews, `.constant(true)` is a binding that never changes.

### Where should a value live?

1. Only one view needs it: `@State` in that view.
2. Two views need it: `@State` in their closest common parent, a `let` or a `@Binding` in the children.
3. Many screens need it, or it has rules of its own: a model class, which comes in the chapter on data.

Moving a value up to the parent is called **lifting state**.

### The classic trap

```swift
struct NameEditor: View {
    @State private var draft: String

    init(name: String) {
        _draft = State(initialValue: name)
    }

    var body: some View { TextField("Name", text: $draft) }
}
```

This view takes the name once. If the parent later passes another name, the draft stays the same, because the state already exists. Sometimes this is what you want: an editor with a draft that the user can throw away. If you want the live value, use a binding. If the editor should start again for another person, give it a new identity in the parent: `NameEditor(name: person.name).id(person.id)`.

### Reacting to a change

`.onChange(of: search) { oldValue, newValue in ... }` runs code after a value has changed, for example to save it. Do not use it to keep two states equal. That is a sign that one of them should be calculated.

### Exercise

Build a view for ordering coffee: a stepper for the number of cups from 1 to 9, a toggle "Large", and a text with the total price. A cup is 3 euros and a large one 4. Put the controls into a child view.

### Solution

```swift
struct OrderView: View {
    @State private var cups = 1
    @State private var isLarge = false

    private var total: Int { cups * (isLarge ? 4 : 3) }

    var body: some View {
        VStack {
            OrderControls(cups: $cups, isLarge: $isLarge)
            Text(total, format: .currency(code: "EUR"))
        }
        .padding()
    }
}

struct OrderControls: View {
    @Binding var cups: Int
    @Binding var isLarge: Bool

    var body: some View {
        Stepper("Cups: \(cups)", value: $cups, in: 1...9)
        Toggle("Large", isOn: $isLarge)
    }
}
```

The parent owns the two inputs, because it needs them for the total. The total itself is calculated and not stored.

### Key points

- `@State` keeps a value for a view, and a change updates the screen.
- A `@Binding` is a link to a value that another view owns.
- Each value has one owner. Calculate everything that follows from it.
- The first value of `@State` is used only once per life of the view.

### Questions

Question: When does a child view need a Binding, and when is a plain constant enough?
Answer: It needs a Binding when it must change a value that the parent owns. If it only shows the value, a plain constant is simpler and safer.

Question: Why is State private?
Answer: The view that declares it owns it. A value passed in from outside would be used only as the first value, and later changes would be ignored. `private` makes this mistake impossible.

Question: The parent passes a new value, but the child still shows the old one. What is the likely reason?
Answer: The child copied the value into its own `@State` in the initializer. State keeps its first value. Use a plain property or a Binding, or give the child a new `id` when it should start again.

Question: What does single source of truth mean?
Answer: Each piece of data is stored in one place. Other views read it, calculate from it or hold a binding to it. Then two parts of the screen can never show different values.
