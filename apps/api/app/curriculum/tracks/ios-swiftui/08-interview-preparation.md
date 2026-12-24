---
title: Interview preparation
level: advanced
---

## iOS questions and code that looks right
An iOS interview usually has a part with short questions, a part where you build or repair a small screen, and a talk about an app that you made. This lesson trains the first two. The Swift questions, such as optionals, ARC and actors, are in the Swift course. Expect them here too.

### Short answers to have ready

| Question | Core of a good answer |
|---|---|
| SwiftUI or UIKit? | SwiftUI for new screens, UIKit where control or old code demands it, both can be mixed |
| `@State`, `@Binding`, `@Bindable` | owns a value, links to one, makes links to an observable object |
| `@StateObject` or `@ObservedObject` | owner or guest, older system |
| `.task` or `onAppear` | async and cancelled, or a simple call each time it appears |
| `List` or `VStack` | rows on demand, or all at once |
| bounds or frame (UIKit) | own coordinates, or the place in the parent |
| `UserDefaults` or Keychain | small settings, or secrets |
| Main thread | all screen changes there, no heavy work there |

Add one experience of your own to each answer. "I had this bug once" is worth more than a definition.

### Find the bug 1

```swift
struct ProfileView: View {
    @ObservedObject var model = ProfileModel()
    var body: some View { Text(model.name) }
}
```

The view creates the object but does not own it. When the parent updates, a new model is made, and loaded data is lost. The owner needs `@StateObject`, or `@State` with an `@Observable` class.

### Find the bug 2

```swift
struct NewsView: View {
    @State private var items: [String] = []

    var body: some View {
        List(items, id: \.self) { Text($0) }
            .onAppear {
                Task { items = await loadNews() }
            }
    }
}
```

It works in a demo. But the task is not cancelled when the user leaves, it runs again each time the view appears, and a slow old answer can replace a new one. There is also no sign of loading or failure. Use `.task` and an enum for the state. A second point: with `id: \.self`, two equal headlines would share one id.

### Find the bug 3

```swift
struct TimerView: View {
    @State private var seconds = 0
    let timer = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    var body: some View {
        Text("\(seconds)")
            .onReceive(timer) { _ in seconds += 1 }
    }
}
```

The timer is a normal property, so a new one is made whenever the parent creates the struct again. The count may then pause or jump. And counting ticks is wrong after a pause in the background. Better: keep a start time in state and show the difference, for example with `TimelineView(.periodic(from: start, by: 1)) { context in ... }`.

### Find the bug 4

```swift
.sheet(isPresented: $isShowing) {
    DetailView(item: selected!)
}
```

`isShowing` and `selected` are two states for one fact. If the sheet opens before `selected` is set, or stays open while it is cleared, the app crashes. Use `.sheet(item: $selected) { DetailView(item: $0) }`.

### A typical live task

"Build a screen that loads users from a server, shows them in a list, and lets me search." You have 45 minutes. A good order:

1. Ask what matters: paging, offline, design, tests?
2. Write the model struct and a service protocol with a stub. Say why.
3. Build the list with stub data. After ten minutes something is visible.
4. Add the states loading, failed and empty.
5. Add search as a calculated value. Mention when you would search on the server.
6. Add the real request with a status check.
7. Write one test for the screen model.
8. Say what is missing: pictures with a cache, accessibility labels, pull to refresh.

Say your thoughts aloud. A finished simple version with named gaps is better than half of a clever one.

### Exercise

Here is a row from a live task. Find four things to improve.

```swift
struct UserRow: View {
    var user: User
    var body: some View {
        HStack {
            AsyncImage(url: URL(string: user.photo)!)
                .frame(width: 40, height: 40)
            Text(user.name).font(.system(size: 17))
            Image(systemName: "star").onTapGesture { favorite(user) }
        }
    }
}
```

### Solution

1. `URL(string:)!` crashes when the server sends a bad address. `AsyncImage` accepts an optional.
2. The picture is not resizable, so a large photo covers its neighbors. Use the form with a content closure, `.resizable().scaledToFill()`, and clip it to a circle.
3. The fixed text size ignores the user's setting. Use `.font(.body)`.
4. The star is not a button: it is small, and VoiceOver does not announce it. Use a `Button` with a label and a larger area.

A fifth point: `user` can be a `let`, and `favorite` should come in as a closure, so that the row can be previewed.

### Key points

- Answer with the core, a reason and an experience of your own.
- Two states for one fact are the source of many bugs. Look for them first.
- In a live task, show something simple early, then add states, and name what is missing.
- Check code for ownership of objects, cancellation, stable ids and accessibility.

### Questions

Question: When would you still choose UIKit for a new screen?
Answer: When it needs control that SwiftUI does not give, such as a very complex text editor or a collection with special scrolling, when the lowest supported system version lacks the needed SwiftUI features, or when the surrounding code is UIKit and the change is small.

Question: What is the difference between frame and bounds in UIKit?
Answer: `frame` is the rectangle of a view in the coordinates of its parent. `bounds` is the rectangle in its own coordinates, and its origin moves when a scroll view scrolls. If a view is rotated, the frame is no longer reliable.

Question: How does a tap find the right view in UIKit?
Answer: Hit testing starts at the window and asks each view, from front to back, whether the point is inside, until it finds the deepest one. If that view does not handle the touch, it travels up the responder chain to parents and the view controller.

Question: Why should you not count seconds with a timer?
Answer: Ticks can be late, and no ticks arrive while the app is suspended. Store the start or end time, and calculate the difference with the current time whenever you draw.

## iOS design scenarios with full answers
In the design part you are asked how you would build a feature or solve a problem in a real app. Show that you think about the network, the device, the user and the team. Ask first, then draw the parts, then go deep into one or two of them.

### Scenario 1: a news feed that works offline

**Ask:** How many posts? Must the user be able to write offline? How old may the content be?

**Answer:** The screen never reads from the network directly. It reads from a local database, and a sync service fills the database. This rule, one source of truth on the device, makes offline work by itself. At start, the feed shows the saved posts at once and then loads newer ones. Paging uses a **cursor**, meaning "the posts older than this one", and not a page number, because new posts would shift the pages and cause duplicates. Posts have an id from the server, so saving one twice replaces it.

For writing offline, each action, such as a like, goes into a local queue with its own id. The service sends the queue when the network is back. The server ignores an id it has already seen, so a retry does no harm. The like shows at once and is taken back if the server refuses it.

Pictures live in a cache on the disk with a size limit. For the memory, only small versions are decoded.

**Test:** the sync service with a stub network and a database in memory: first load, a repeated page, no network, a refused like.

### Scenario 2: the app starts slowly

**Ask:** How slow, on which devices, since which version? A cold start, when the app is not in memory, or a warm one?

**Answer:** I look at the launch times of real users in the Organizer and record a start with Instruments on the oldest supported phone. Typical causes are many libraries that are loaded at the start, work in the `App` initializer such as opening a database or setting up five services, and a first screen that waits for the server. I move everything that the first picture does not need to later, load services when they are first used, and show saved data first. Then I add a performance test for the launch and a limit in the build process, so that it does not grow back.

### Scenario 3: secure sign-in

**Ask:** Own accounts or a provider? Which sessions, how long? Any legal rules?

**Answer:** Sign in through the system's web session or with passkeys, so that the app never sees the password of another service. The server gives a short-lived access token and a longer refresh token. Both go into the Keychain, for this device only. An actor owns them. If a request gets a 401, the actor refreshes once, however many requests wait. When refreshing fails, the user is signed out, and local data is deleted. For a banking app I would lock the app with Face ID after some minutes and hide the content in the app switcher.

### Scenario 4: a team moves from UIKit to SwiftUI

**Answer:** No rewrite. First, separate logic from view controllers, because models without UIKit help both worlds. Then build new screens in SwiftUI and show them with hosting controllers. Navigation stays in UIKit coordinators at the beginning, so that there is one owner of the flow. A shared design package holds colors, text styles and buttons for both. Old screens are changed when they need work. Measure whether it helps: time per feature and the number of bugs. Risks are the lowest supported iOS version, special screens such as a large editor, and a team that must learn new habits. Plan time for that.

### Scenario 5: battery complaints

**Answer:** Look at the energy reports and record with Instruments. Usual causes are location at the highest accuracy all the time, a timer that asks the server every few seconds, an animation that goes on while the screen is hidden, and Bluetooth scanning without an end. Use the lowest accuracy that works, push instead of asking, one combined request instead of ten small ones, since each wakes up the radio, and stop work in the background. Leave large uploads to a background session, which waits for a good moment.

### How answers are judged

| Weak | Strong |
|---|---|
| names a library at once | asks for numbers and limits |
| describes the good case | names failure, offline, old versions |
| "I would use MVVM" | says what is tested and how |
| one solution | two options with a reason for the choice |
| stops at the code | release, measurement, repair |

### Exercise

"Design photo upload for an app where people report broken street lights. The network is often poor." Write the main points of your answer.

### Solution

Ask for the number and size of photos and whether a report without a photo is useful. Then: the report is saved on the device first, with an id made by the app, and appears in a list as "waiting". The photo is made smaller, to about 2,000 pixels on the long side, and location data in the file is removed if it is not needed. A background `URLSession` uploads it from a file, so the transfer goes on when the app is closed. The text goes first, because it is small and useful alone. The server knows the id, so a repeated upload creates no second report. Failed uploads are tried again with growing pauses, and the user can see the state and retry by hand. Ask for the camera permission when the user presses the camera button. Test with the Network Link Conditioner, which imitates a bad connection, and by ending the app in the middle of an upload.

### Key points

- Ask for numbers and limits before you draw anything.
- Let the screen read from local data, and let a service sync it with the server.
- Give each action an id, so that a retry does no harm.
- Always cover failure, old app versions, measurement and release.

### Questions

Question: Why should an offline-capable screen read from the local database and not from the network answer?
Answer: The screen then works the same with and without a connection, and there is one place with the truth. The network only updates the database, and the screen follows its changes.

Question: Why is a cursor better than a page number for a feed?
Answer: New entries shift the pages, so page two repeats or skips items. A cursor says "older than this item", which stays right when new items arrive at the top.

Question: How do you make a retried upload safe?
Answer: The app creates a unique id for the action and sends it with every attempt. The server stores it and answers a repeated id with the first result instead of doing the work again.

Question: How would you convince a team that asks for a full rewrite in SwiftUI?
Answer: I would name the risk: months without new features, and old bugs fixed again. Then propose steps: new screens in SwiftUI, shared logic taken out of controllers, and a check after a few months whether features got faster to build.
