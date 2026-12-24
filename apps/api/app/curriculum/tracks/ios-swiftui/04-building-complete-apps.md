---
title: Building complete apps
level: intermediate
---

## Structuring an app that can grow
A first app fits into a few files. After a year there are two hundred, and a change in one place breaks another. Structure is what keeps an app easy to change. Interviews ask about it under the word **architecture**, and they want reasons more than names.

### Three layers

| Layer | Contains | Knows about |
|---|---|---|
| Views | layout, input, animation | the screen model |
| Screen models | state of one screen, reactions to actions | services, domain types |
| Domain and services | rules, network, storage | nothing about screens |

The arrows go one way. A price rule does not import SwiftUI. A service does not know which screen uses it. So you can test the rules without a phone, and replace the storage without touching a view.

The pattern of a view with a model of its own is called **MVVM**: model, view, view model. In SwiftUI, a view model is simply an observable class with the state of one screen:

```swift
@MainActor
@Observable
final class BasketModel {
    private(set) var lines: [BasketLine] = []
    private(set) var error: String?
    var coupon = ""

    private let service: any BasketService

    init(service: any BasketService) { self.service = service }

    var total: Int { lines.reduce(0) { $0 + $1.cents * $1.count } }
    var canPay: Bool { !lines.isEmpty }

    func remove(_ id: BasketLine.ID) async {
        let before = lines
        lines.removeAll { $0.id == id }
        do {
            try await service.remove(id)
        } catch {
            lines = before
            self.error = "Could not remove the item."
        }
    }
}
```

The view reads `lines` and `total` and calls `remove`. It makes no decisions. Every rule of the screen can be tested by calling methods.

### Do you always need a view model?

No. Small views need none. A settings screen with three `@AppStorage` values is complete as it is. With SwiftData, `@Query` in the view already does the work of a model. Add a screen model when a screen has rules, talks to services, or has several states that depend on each other. The strongest sign is that you want to test something and cannot reach it.

Other names come up in interviews. **MVC** is the classic way with UIKit, where a view controller often ends up with everything. **Unidirectional** designs send every change as an action through one function that returns the new state. This makes each change visible and easy to replay, at the price of more code. No design is right for all. Say which problem it solves in your case.

### Folders and modules

```text
App/              start, services, root navigation
Features/
  Basket/         BasketScreen, BasketModel, BasketLineRow
  Search/
Core/
  Networking/     APIClient
  Storage/
  DesignSystem/   colors, buttons, card style
Tests/
```

Group by feature and not by kind. A folder "Models" with sixty files helps nobody. A feature does not reach into the inside of another one. When two need the same thing, it moves to `Core`.

Larger teams turn these folders into local Swift packages. Then the compiler enforces the rule about who may import whom, unchanged modules are not built again, and previews start faster. Do not begin with twenty packages. Split when the build time or the number of people asks for it.

### Previews as a workshop

A preview is the fastest way to see all states of a screen, also the rare ones:

```swift
#Preview("Empty") {
    BasketScreen(service: StubBasket(lines: []))
}

#Preview("Long names, dark, large text") {
    BasketScreen(service: StubBasket(lines: .examples))
        .preferredColorScheme(.dark)
        .environment(\.dynamicTypeSize, .accessibility3)
}
```

Previews are possible only if a view gets its data from outside. If a view cannot be previewed without a network, its structure is telling you something.

### Settings per environment

You need different server addresses for development and for production. Put them into build configuration files with the ending `.xcconfig`, pass them into the `Info.plist`, and read them once at the start. Then a test build cannot reach the real server by accident. Feature flags from your server let you switch a new screen off without a new release. This matters on phones, because an update needs a review and users install it late.

### Exercise

A screen has this code in the button of a view. What is wrong, and where should each part go?

```swift
Button("Pay") {
    if items.reduce(0, { $0 + $1.cents }) > 5000 {
        discount = 500
    }
    Task {
        let url = URL(string: "https://api.example.com/pay")!
        _ = try? await URLSession.shared.data(from: url)
        showsReceipt = true
    }
}
```

### Solution

The rule "500 off above 5000" is business logic. It belongs in a domain type such as `PriceRules.discount(for:)`, with tests for 5000 and 5001. The request belongs in a payment service behind a protocol. The order of steps, "calculate, pay, then show the receipt", belongs in the screen model. The view keeps `Button("Pay") { Task { await model.pay() } }`.

There is also a real bug: `try?` hides a failed payment, and the receipt appears anyway. In a model, a test would have found it: "the service fails, so `showsReceipt` stays false".

### Key points

- Views show, screen models decide for one screen, and the domain holds rules without SwiftUI.
- Add a view model when there is something to decide or to test, not by habit.
- Group files by feature, and split into packages when size demands it.
- Views that receive their data can be previewed in every state.

### Questions

Question: Do you use MVVM with SwiftUI?
Answer: For screens with rules, services or several states, yes: an observable class holds the state and the actions, and the view only shows it. For small views, `@State` is enough. The goal is testable logic, not a class for each view.

Question: Why should business rules not live in a view?
Answer: They could only be tested through the screen, and they would be repeated in other screens. As plain Swift types they are simple to test, to reuse and to change.

Question: What do you gain by splitting an app into Swift packages?
Answer: The compiler enforces which part may use which, builds are faster because unchanged modules are reused, and teams can work apart. The cost is more setup and the need to design public interfaces.

## Animation, transitions and gestures
Movement explains a change: a row slides away because it was deleted, a card grows because it was opened. Without movement, the user sees two unrelated pictures. In SwiftUI, you do not program the movement. You change the state and say that the change should be animated.

### Two ways to animate

```swift
struct LikeButton: View {
    @State private var isLiked = false

    var body: some View {
        Button {
            withAnimation(.snappy) { isLiked.toggle() }
        } label: {
            Image(systemName: isLiked ? "heart.fill" : "heart")
                .foregroundStyle(isLiked ? Color.pink : Color.secondary)
                .scaleEffect(isLiked ? 1.3 : 1)
        }
        .accessibilityLabel(isLiked ? "Remove like" : "Like")
    }
}
```

`withAnimation` animates everything that changes because of this state change. The other form sits on a view: `.animation(.easeOut, value: isLiked)`. It animates that view whenever the value changes, whoever changed it. Always give the `value`. The old form without it animates every change, also ones you did not think of.

SwiftUI can animate anything that is made of numbers: position, size, opacity, color, rotation. It calculates the steps between the two states. Text and pictures cannot be split into steps, so they need a transition.

**Springs** such as `.smooth`, `.snappy` and `.bouncy` are the default choice. If the user interrupts one, it goes on from the current position and speed, and that feels natural. Curves such as `.easeInOut(duration: 0.3)` have a fixed length.

### Transitions

A **transition** says how a view appears and disappears.

```swift
if showsBanner {
    Text("Saved")
        .padding()
        .background(.green, in: .capsule)
        .transition(.move(edge: .top).combined(with: .opacity))
}
```

It works only if the change of `showsBanner` is animated, and only for a view that is really added or removed. If the parent that contains the `if` disappears as a whole, the transition of the child does not run. `.asymmetric(insertion:removal:)` uses different movements in and out. For a number that counts up, there is `.contentTransition(.numericText())`.

### One element in two places

When a small picture becomes a large one, connect them:

```swift
struct PhotoZoom: View {
    @Namespace private var space
    @State private var isOpen = false

    var body: some View {
        VStack {
            if isOpen {
                Image("lamp").resizable().scaledToFit()
                    .matchedGeometryEffect(id: "lamp", in: space)
            } else {
                Image("lamp").resizable().frame(width: 60, height: 60)
                    .matchedGeometryEffect(id: "lamp", in: space)
            }
        }
        .onTapGesture { withAnimation(.smooth) { isOpen.toggle() } }
    }
}
```

These are two views. `matchedGeometryEffect` makes the new one start from the frame of the old one, so it looks like a single view. Only one of them with the same id should be the source at a time.

### Gestures

```swift
struct SwipeCard: View {
    @GestureState private var drag = CGSize.zero
    @State private var isGone = false
    let onRemove: () -> Void

    var body: some View {
        RoundedRectangle(cornerRadius: 16)
            .fill(.teal)
            .frame(height: 180)
            .offset(x: isGone ? 600 : drag.width)
            .rotationEffect(.degrees(drag.width / 20))
            .gesture(
                DragGesture()
                    .updating($drag) { value, state, _ in
                        state = value.translation
                    }
                    .onEnded { value in
                        let end = value.predictedEndTranslation.width
                        guard end > 250 else { return }
                        withAnimation { isGone = true } completion: { onRemove() }
                    }
            )
            .animation(.snappy, value: drag)
    }
}
```

`@GestureState` goes back to its first value by itself when the finger is lifted, and also when the system interrupts the gesture. So a card can never hang halfway. `predictedEndTranslation` includes the speed of the finger: a short, fast flick counts too.

Other gestures are `TapGesture`, `LongPressGesture`, `MagnifyGesture` and `RotateGesture`. When a child and a parent both listen, the child wins. `.simultaneousGesture` lets both react, and `.highPriorityGesture` prefers the parent's. Think twice before you put a drag into a `ScrollView`, because both wait for the same movement.

### Steps and loops

`PhaseAnimator` goes through a list of states, for example small, large, normal. `KeyframeAnimator` moves several values on their own time lines. For a small reaction on an icon, `.symbolEffect(.bounce, value: count)` is enough.

### Respect the user

Some people get dizzy from movement, and they turn on "Reduce Motion". Read the setting and offer a simple fade:

```swift
@Environment(\.accessibilityReduceMotion) private var reduceMotion

withAnimation(reduceMotion ? nil : .bouncy) { isOpen.toggle() }
```

Keep movements short, about a third of a second, and never make the user wait for one. A gesture must not be the only way to do something. Offer a button as well.

### When an animation does not run

- The state was changed without `withAnimation`, and no `.animation(_:value:)` is there.
- The view got a new identity, for example through an `if` and `else` or a changed `.id`. SwiftUI then sees two views and fades between them.
- The row ids in a `ForEach` are not stable.
- The value has no steps in between, such as a change of font family.

### Exercise

Build a row that opens on tap and shows more text below. The arrow at the right turns by 90 degrees. Respect "Reduce Motion".

### Solution

```swift
struct ExpandingRow: View {
    let title: String
    let details: String
    @State private var isOpen = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(alignment: .leading) {
            Button {
                withAnimation(reduceMotion ? nil : .snappy) { isOpen.toggle() }
            } label: {
                HStack {
                    Text(title).bold()
                    Spacer()
                    Image(systemName: "chevron.right")
                        .rotationEffect(.degrees(isOpen ? 90 : 0))
                }
            }
            if isOpen {
                Text(details).transition(.opacity)
            }
        }
        .clipped()
    }
}
```

The arrow is one view with a changing angle, so it turns. Two different symbols in an `if` would only fade. For a standard look, the ready control `DisclosureGroup` does the same.

### Key points

- Change the state inside `withAnimation`, or use `.animation(_:value:)` on a view.
- Transitions are for views that are added or removed.
- `@GestureState` resets itself when a gesture ends or is interrupted.
- An animation needs a stable identity. Respect the setting to reduce motion.

### Questions

Question: What is the difference between withAnimation and the animation modifier?
Answer: `withAnimation` wraps a state change and animates everything that depends on it. The modifier with a value sits on one view and animates it whenever this value changes, no matter where the change comes from.

Question: A view should slide out but just disappears. What do you check?
Answer: Whether the state change is animated, whether the view itself is added and removed by the `if`, and whether the transition is on that view. If its parent is removed instead, the child's transition does not run.

Question: Why use GestureState instead of State for a drag?
Answer: It returns to its initial value automatically when the gesture ends or is cancelled by the system. With State, you must reset it yourself, and an interrupted gesture could leave the view in the wrong place.

## Accessibility and several languages
Many people use their phone with a screen reader, very large text, voice commands or a language that you do not speak. Supporting them is part of the job, and in many countries a legal duty for some services. SwiftUI does a large part for you, if you use its real controls.

### What VoiceOver reads

**VoiceOver** is the screen reader of iOS. The user moves from element to element, hears a description and taps twice to act. For each element it needs a **label** (what is it), often a **value** (its current state) and **traits** (button, heading, selected).

`Button`, `Toggle` and `Text` provide these. You must help in four cases:

```swift
Button { delete() } label: { Image(systemName: "trash") }
    .accessibilityLabel("Delete note")

Image("pattern").accessibilityHidden(true)

HStack {
    Image(systemName: "star.fill")
    Text("4.5")
    Text("(120)")
}
.accessibilityElement(children: .ignore)
.accessibilityLabel("Rating 4.5 out of 5, 120 reviews")

Text("Orders").font(.title2).accessibilityAddTraits(.isHeader)
```

- An icon without text needs a label. Say what it does, without the word "button".
- Pure decoration should be hidden.
- Small parts that belong together should be one element. `.combine` joins their texts, and `.ignore` lets you write your own.
- Headings let users jump through a long screen.

A control that you draw yourself, such as a row of stars to rate something, is invisible to VoiceOver. Give it a value and an action that raises or lowers it:

```swift
StarRow(rating: rating)
    .accessibilityElement()
    .accessibilityLabel("Rating")
    .accessibilityValue("\(rating) of 5")
    .accessibilityAdjustableAction { direction in
        switch direction {
        case .increment: rating = min(5, rating + 1)
        case .decrement: rating = max(1, rating - 1)
        @unknown default: break
        }
    }
```

### Large text

With the largest sizes, a line of text can be three times as high. Use text styles, do not limit lines without a reason, and let the layout change:

```swift
@Environment(\.dynamicTypeSize) private var typeSize

var body: some View {
    let layout = typeSize.isAccessibilitySize
        ? AnyLayout(VStackLayout(alignment: .leading))
        : AnyLayout(HStackLayout())
    layout {
        Text("Delivery")
        Text("Tomorrow, 9 to 12")
    }
}
```

For sizes that should grow with the text, such as an icon, use `@ScaledMetric var iconSize = 24.0`.

### Color and touch

Text needs enough contrast to its background: at least 4.5 to 1 for normal text and 3 to 1 for large text is the usual rule. Never show a meaning only by color. A red field also needs an icon or a message. Areas to tap should be at least 44 by 44 points.

### Test it

Turn on VoiceOver on a real phone and use your app with closed eyes. Ten minutes teach you more than any list. In Xcode, the Accessibility Inspector shows labels and finds missing ones and weak contrast. A test can run the same check: `try app.performAccessibilityAudit()` in a user interface test.

### Texts in several languages

Every literal in `Text("Settings")` or `Button("Save")` is a key for translation. Add a **string catalog** to the project, a file with the ending `.xcstrings`. On each build, Xcode collects all texts, and you or a translator fill in the other languages.

```swift
Text("You have \(count) messages")
let title = String(localized: "Settings", comment: "Title of the settings screen")
```

- Whole sentences only. Never build one from pieces, because the word order differs between languages.
- Plurals are more than one and many. Some languages have four or more forms. Mark the text in the catalog with "Vary by plural", and fill in the forms.
- A comment tells the translator where the text stands. "Open" can be a verb or a state.
- A `String` variable is not translated. For a parameter that should be, use the type `LocalizedStringResource` or `LocalizedStringKey`.

Dates, numbers and prices follow the region through `format:`, as you saw in the lesson on text.

### Right to left

Arabic and Hebrew are read from right to left, and the whole layout is mirrored. SwiftUI does this alone if you write `.leading` and `.trailing` and never "left" and "right". Arrows that mean "next" should turn around too. Many system symbols do. Test without knowing the language: the scheme settings in Xcode offer pseudo-languages that double the length of texts or mirror the layout. German texts are often a third longer than English ones, so a button with a fixed width will cut them off.

### Exercise

This row is a favorite in a list. Name three problems for VoiceOver or translation, and fix them.

```swift
HStack {
    Image(systemName: "heart").onTapGesture { isFavorite.toggle() }
    Text(name + " costs " + String(price) + " EUR")
}
```

### Solution

```swift
HStack {
    Button {
        isFavorite.toggle()
    } label: {
        Image(systemName: isFavorite ? "heart.fill" : "heart")
            .frame(minWidth: 44, minHeight: 44)
    }
    .accessibilityLabel(isFavorite ? "Remove from favorites" : "Add to favorites")
    Text("\(name) costs \(price, format: .currency(code: "EUR"))")
}
```

The heart was not a button for VoiceOver and had no label. The state could not be seen or heard. The sentence was built from pieces, so it could not be translated, and the price ignored the region. The touch area was too small as well.

### Key points

- Real controls bring labels and traits. Give icons without text a label, and hide decoration.
- Let the layout change for large text, and never use color as the only sign.
- Write whole sentences with values inside, and let the string catalog handle plurals.
- Use leading and trailing, so that the layout can be mirrored.

### Questions

Question: How do you make a custom rating control accessible?
Answer: Make it one element with a label such as "Rating" and a value such as "3 of 5", and add an adjustable action, so that a VoiceOver user can raise and lower it with a swipe.

Question: Why is it wrong to join translated pieces into a sentence?
Answer: Word order, gender and plural forms differ between languages, so the pieces do not fit together. Use one sentence with placeholders, and let the catalog vary it by plural.

Question: How do you test for accessibility?
Answer: Use the app with VoiceOver and with the largest text size on a real device. Then check labels and contrast with the Accessibility Inspector, and run an accessibility audit in a user interface test, so that it stays correct.

## Testing iOS apps
You cannot check forty screens by hand before every release. Automatic tests do it for you, but only if you put them in the right place. On iOS, that means many fast tests for the logic, a few for whole flows, and previews for the look.

### What to test where

| Kind | Checks | Speed |
|---|---|---|
| Unit test | rules, models, parsing | thousands per minute |
| Snapshot test | a view against a saved picture | medium |
| UI test | taps through the running app | several seconds each |

Rules and screen models are plain Swift, so they are easy to test. The Swift course explains `@Test`, `#expect` and test doubles. Here is a test for a screen model that loads recipes:

```swift
import Testing
@testable import Cooking

@MainActor
struct RecipeListModelTests {
    @Test func showsRecipesAfterLoading() async {
        let model = RecipeListModel(service: StubService(result: .success([.tea])))
        await model.load()
        guard case .ready(let recipes) = model.state else {
            Issue.record("expected recipes, got \(model.state)")
            return
        }
        #expect(recipes.map(\.name) == ["Tea"])
    }

    @Test func showsAnErrorWhenLoadingFails() async {
        let service = StubService(result: .failure(.offline))
        let model = RecipeListModel(service: service)
        await model.load()
        guard case .failed = model.state else {
            Issue.record("expected a failure")
            return
        }
    }
}
```

The test calls the same method as the view and looks at the state. There is no screen, no waiting and no network. The suite is on the main actor, because the model is.

If a method starts a `Task` inside and returns at once, a test cannot know when it is done. Make the method `async`, and let the view create the task.

### Test the network layer without a network

A test must not depend on a server. Put your own class between `URLSession` and the network:

```swift
final class StubProtocol: URLProtocol {
    nonisolated(unsafe) static var answer: (status: Int, body: String) = (200, "")

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest {
        request
    }

    override func startLoading() {
        let response = HTTPURLResponse(
            url: request.url!, statusCode: Self.answer.status,
            httpVersion: nil, headerFields: nil
        )!
        client?.urlProtocol(
            self, didReceive: response, cacheStoragePolicy: .notAllowed
        )
        client?.urlProtocol(self, didLoad: Data(Self.answer.body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}
```

A session with `configuration.protocolClasses = [StubProtocol.self]` sends every request to this class. Now you can check that a 500 gives the right error and that a strange date does not crash the parser. The shared static answer means that these tests must run one after the other, so mark the suite `.serialized`.

### User interface tests

A **UI test** starts the app as a separate program and presses its buttons like a user. It uses XCTest.

```swift
final class AddTaskUITests: XCTestCase {
    @MainActor
    func testAddsATask() {
        let app = XCUIApplication()
        app.launchArguments = ["-uiTesting"]
        app.launch()

        app.buttons["Add"].tap()
        let field = app.textFields["Title"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.tap()
        field.typeText("Buy tea")
        app.buttons["Save"].tap()

        XCTAssertTrue(app.staticTexts["Buy tea"].waitForExistence(timeout: 5))
    }
}
```

Elements are found by their accessibility label or by `.accessibilityIdentifier("titleField")`. The identifier is never read aloud, and it does not change with the language. So good accessibility also makes tests simpler.

The app looks for the launch argument and then uses an empty database in memory and a stub for the server. The start is the same each time.

UI tests are slow and break easily. Keep them for the three to five flows that earn the money: sign in, buy, create. Never wait with `sleep`. Use `waitForExistence`.

### Snapshot tests

A **snapshot test** draws a view into a picture and compares it with one that was saved before. Popular open source packages do this. It catches unwanted changes of the design, for example in dark mode with large text. The pictures depend on the device and the system version, so all developers and the build server must use the same simulator.

### On the build server

Run unit tests on every pull request:

```bash
xcodebuild test \
  -scheme Cooking \
  -destination 'platform=iOS Simulator,name=iPhone 16'
```

A **test plan** in Xcode groups tests and can run them in several languages or with sanitizers. A test that fails now and then is worse than none, because people learn to ignore red. Take it out, find the cause, and put it back.

### Exercise

Your screen model has `func save()` which starts a `Task` inside, calls the service and sets `isSaved = true`. The test sometimes fails. Why, and how do you fix it?

### Solution

The test calls `save()` and checks `isSaved` at once. The task may not have run yet. A longer sleep only hides it.

```swift
func save() async {
    do {
        try await service.save(text)
        isSaved = true
    } catch {
        message = "Could not save."
    }
}
```

Now the test writes `await model.save()` and then checks. The view uses `Button("Save") { Task { await model.save() } }`. The work and its end belong together, and only the outermost place creates a task.

### Key points

- Test rules and screen models with many fast unit tests, and only the main flows with UI tests.
- Let model methods be `async`, so that a test can wait for them.
- Replace the network with a stub, at the service or with a `URLProtocol`.
- Find elements by accessibility label or identifier, and wait for them instead of sleeping.

### Questions

Question: How do you test a view model that loads data?
Answer: Give it a stub service through its initializer, call `await model.load()`, and check its state for success, failure and an empty list. No view and no network are needed.

Question: Why are there usually few UI tests?
Answer: They start the whole app, so they are slow, and they fail for reasons such as timing or changed layouts. They are worth it for a few important flows, while rules are cheaper to test directly.

Question: How do UI tests find a button in an app with several languages?
Answer: By an accessibility identifier, which is fixed in the code and never shown or read to users. Labels change with the language.
