---
title: Project: a habit tracker, from rules to the store
level: advanced
---

## Project step 1: rules, storage and the screen model
You will build a small but complete app. The user lists habits, such as "Read" or "Walk", and ticks each one off once per day. The app shows how many days in a row were done, the **streak**. It must work offline, survive restarts, and still be right when the user travels or the clock changes.

### Start with the rules

Before any screen, write down what must be true:

- A habit can be done at most once per day.
- The streak counts days in a row up to today.
- If today is not done yet, yesterday's streak still counts. Otherwise every user would see 0 each morning.
- A day belongs to the calendar of the user, not to 24 hours.

The last point decides the data. If you store a `Date`, a tick at 11 in the evening may move to another day after a flight. So store a **day number**: the count of calendar days since a fixed start.

```swift
import Foundation

struct Habit: Identifiable, Codable, Equatable {
    let id: UUID
    var name: String
    var doneDays: Set<Int> = []

    mutating func toggle(on day: Int) {
        if doneDays.remove(day) == nil { doneDays.insert(day) }
    }

    func streak(today: Int) -> Int {
        var day = doneDays.contains(today) ? today : today - 1
        var count = 0
        while doneDays.contains(day) {
            count += 1
            day -= 1
        }
        return count
    }
}

func dayNumber(of date: Date, in calendar: Calendar) -> Int {
    let origin = calendar.startOfDay(for: Date(timeIntervalSinceReferenceDate: 0))
    let start = calendar.startOfDay(for: date)
    return calendar.dateComponents([.day], from: origin, to: start).day ?? 0
}

var habit = Habit(id: UUID(), name: "Read")
for day in [10, 11, 12] { habit.toggle(on: day) }
print(habit.streak(today: 12), habit.streak(today: 13), habit.streak(today: 14))
habit.toggle(on: 11)
print(habit.streak(today: 12))

var calendar = Calendar(identifier: .gregorian)
calendar.timeZone = TimeZone(secondsFromGMT: 0)!
let date = Date(timeIntervalSinceReferenceDate: 86_400 * 3)
print(dayNumber(of: date, in: calendar))
```

Output:
```text
3 3 0
1
3
```

On day 13 the streak of three is still alive, because the user can tick it today. On day 14, day 13 is missing, so it is 0. Taking back day 11 breaks the chain, and only day 12 is left. `remove` returns the removed value or `nil`, so `toggle` needs one line.

The set makes "at most once per day" true by its nature. No code must check it.

### Storage

A few habits fit into one JSON file. Database tools would be too much here. An actor keeps file work away from the main thread and one after the other:

```swift
protocol HabitStore: Sendable {
    func load() async throws -> [Habit]
    func save(_ habits: [Habit]) async throws
}

actor FileHabitStore: HabitStore {
    private let url: URL

    init(url: URL) { self.url = url }

    func load() throws -> [Habit] {
        do {
            let data = try Data(contentsOf: url)
            return try JSONDecoder().decode([Habit].self, from: data)
        } catch let error as CocoaError where error.code == .fileReadNoSuchFile {
            return []
        }
    }

    func save(_ habits: [Habit]) throws {
        try JSONEncoder().encode(habits).write(to: url, options: .atomic)
    }
}
```

Only a missing file counts as "no habits yet". Any other error is passed on, so that a damaged file is not silently replaced by an empty one. `Habit` contains only simple values, so it is Sendable inside the module without further words.

### The screen model

```swift
@MainActor
@Observable
final class HabitListModel {
    private(set) var habits: [Habit] = []
    private(set) var today: Int
    var message: String?

    private let store: any HabitStore
    private let now: () -> Int
    private var isLoaded = false

    init(store: any HabitStore, now: @escaping () -> Int) {
        self.store = store
        self.now = now
        today = now()
    }

    func load() async {
        do {
            habits = try await store.load()
            isLoaded = true
        } catch {
            message = "Your habits could not be read."
        }
    }

    func refreshDay() { today = now() }

    func add(name: String) async {
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        habits.append(Habit(id: UUID(), name: clean))
        await save()
    }

    func toggle(_ id: Habit.ID) async {
        guard let index = habits.firstIndex(where: { $0.id == id }) else { return }
        habits[index].toggle(on: today)
        await save()
    }

    private func save() async {
        guard isLoaded else { return }
        do {
            try await store.save(habits)
        } catch {
            message = "Your change could not be saved."
        }
    }
}
```

Look at three decisions. The current day comes in as a closure, so that a test can choose it. `isLoaded` prevents a save after a failed load, which would overwrite the old file. And each action changes the memory first and then saves, so the screen reacts at once.

### Test it before you see it

```swift
@MainActor
struct HabitListModelTests {
    @Test func keepsTheStreakOverMidnight() async throws {
        var day = 20
        let model = HabitListModel(store: MemoryStore(), now: { day })
        await model.load()
        await model.add(name: " Read ")
        let id = try #require(model.habits.first?.id)
        await model.toggle(id)
        day = 21
        model.refreshDay()
        await model.toggle(id)
        #expect(model.habits.first?.name == "Read")
        #expect(model.habits.first?.streak(today: 21) == 2)
    }
}
```

`MemoryStore` is an actor that keeps the array in memory. You now have a working app without a single screen.

### Exercise

Add `bestStreak` to `Habit`: the longest chain ever. It must be fast for ten years of data.

### Solution

```swift
struct Habit {
    var doneDays: Set<Int>

    var bestStreak: Int {
        var best = 0
        for day in doneDays where !doneDays.contains(day - 1) {
            var length = 1
            while doneDays.contains(day + length) { length += 1 }
            best = max(best, length)
        }
        return best
    }
}

print(Habit(doneDays: [1, 2, 3, 7, 8]).bestStreak, Habit(doneDays: []).bestStreak)
```

Output:
```text
3 0
```

The count begins only at days that start a chain, because the day before is missing. So each day is visited about twice, and the time grows in a straight line. Sorting the days first would also be fine.

### Key points

- Write the rules first, as plain Swift types with tests.
- Store what you mean: a calendar day is not a point in time.
- Treat a missing file and a damaged file differently, and never save after a failed load.
- Pass in the clock and the store, so that tests control both.

### Questions

Question: Why store a day number instead of a Date for a daily habit?
Answer: A Date is a point in time, and its calendar day depends on the time zone. After a flight, an evening tick could count for another day. A day number, taken from the user's calendar at that moment, stays the same.

Question: Why does the model take a closure that gives today's number?
Answer: A test can then set the day and move it forward, for example to check midnight. With a direct call to the system clock, such a test would be impossible or would depend on when it runs.

Question: What can go wrong if the app saves after loading has failed?
Answer: The list in memory is empty, so the save replaces the user's real data with an empty file. Allow saving only after a successful load.

## Project step 2: screens, accessibility and an end to end test
The rules and the model work. The views now only have to show them. Keep that order in real projects too: the screen is the last layer and the easiest to change.

### Put the app together

```swift
@main
struct HabitsApp: App {
    @State private var model: HabitListModel
    @Environment(\.scenePhase) private var phase

    init() {
        let isTesting = CommandLine.arguments.contains("-uiTesting")
        let url = URL.applicationSupportDirectory.appending(path: "habits.json")
        let store: any HabitStore = isTesting
            ? MemoryStore() : FileHabitStore(url: url)
        _model = State(initialValue: HabitListModel(
            store: store,
            now: { dayNumber(of: .now, in: .current) }
        ))
    }

    var body: some Scene {
        WindowGroup {
            HabitListScreen(model: model)
                .task { await model.load() }
                .onChange(of: phase) { _, new in
                    if new == .active { model.refreshDay() }
                }
        }
    }
}
```

This is the only place that knows the real store and the real clock. When the app becomes active, the day is read again. Without that, an app that stayed open over night would tick yesterday.

> The Application Support folder may not exist on a fresh install. Create it before the first save with `FileManager.default.createDirectory(at:withIntermediateDirectories:)`.

### The list

```swift
struct HabitListScreen: View {
    let model: HabitListModel
    @State private var isAdding = false

    var body: some View {
        NavigationStack {
            List(model.habits) { habit in
                HabitRow(habit: habit, today: model.today) {
                    Task { await model.toggle(habit.id) }
                }
            }
            .overlay {
                if model.habits.isEmpty {
                    ContentUnavailableView(
                        "No habits yet", systemImage: "leaf",
                        description: Text("Add one with the plus button.")
                    )
                }
            }
            .navigationTitle("Habits")
            .toolbar {
                Button("Add habit", systemImage: "plus") { isAdding = true }
            }
            .sheet(isPresented: $isAdding) {
                AddHabitSheet { name in Task { await model.add(name: name) } }
            }
            .alert("Something went wrong", isPresented: Binding(
                get: { model.message != nil },
                set: { if !$0 { model.message = nil } }
            )) {
                Button("OK") {}
            } message: {
                Text(model.message ?? "")
            }
        }
    }
}
```

The alert needs a `Bool`, but the model has an optional text. The hand-made binding translates: it is true while there is a message, and closing the alert removes the message.

### The row

```swift
struct HabitRow: View {
    let habit: Habit
    let today: Int
    let onToggle: () -> Void

    private var isDone: Bool { habit.doneDays.contains(today) }

    var body: some View {
        Button(action: onToggle) {
            HStack {
                Image(systemName: isDone ? "checkmark.circle.fill" : "circle")
                    .foregroundStyle(isDone ? Color.green : Color.secondary)
                    .contentTransition(.symbolEffect(.replace))
                Text(habit.name)
                Spacer()
                Text("\(habit.streak(today: today)) days")
                    .foregroundStyle(.secondary)
            }
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.success, trigger: isDone) { _, new in new }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(habit.name)
        .accessibilityValue(isDone ? "Done today" : "Not done today")
        .accessibilityHint("Streak of \(habit.streak(today: today)) days")
        .accessibilityAddTraits(.isButton)
    }
}
```

The whole row is one button, so the touch area is large. VoiceOver reads one element: "Walk, not done today, button". The state is visible as a shape and not only as a color. In the string catalog, mark the text with days "Vary by plural", so that one day reads right.

### Adding

```swift
struct AddHabitSheet: View {
    let onAdd: (String) -> Void
    @State private var name = ""
    @FocusState private var isFocused: Bool
    @Environment(\.dismiss) private var dismiss

    private var isEmpty: Bool {
        name.allSatisfy(\.isWhitespace)
    }

    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $name)
                    .focused($isFocused)
                    .accessibilityIdentifier("habitName")
            }
            .navigationTitle("New habit")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { onAdd(name); dismiss() }.disabled(isEmpty)
                }
            }
            .onAppear { isFocused = true }
        }
        .presentationDetents([.medium])
    }
}
```

### One test through the whole app

```swift
final class HabitsUITests: XCTestCase {
    @MainActor
    func testAddAndTick() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-uiTesting"]
        app.launch()
        app.buttons["Add habit"].tap()
        let field = app.textFields["habitName"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.typeText("Walk")
        app.buttons["Save"].tap()

        let row = app.buttons["Walk"]
        XCTAssertTrue(row.waitForExistence(timeout: 5))
        row.tap()
        XCTAssertEqual(row.value as? String, "Done today")
        try app.performAccessibilityAudit()
    }
}
```

The launch argument selects the store in memory, so each run starts empty. The test finds elements by the same labels that VoiceOver reads. The last line checks contrast, labels and touch areas.

### What you would add next

Reminders with a local notification per habit. A widget with today's open habits, which needs an app group and a shared file. A delete with undo. Sync over several devices, which is the largest step: two phones can change the same habit offline. Since the data is a set of days, a simple rule for ticks is the union of both sets, but a tick taken back on one phone then needs its own record.

### Exercise

Let the user delete habits with a swipe, and let a short message offer "Undo". Write the part in the model.

### Solution

```swift
extension HabitListModel {
    func remove(at offsets: IndexSet) async {
        lastRemoved = offsets.map { (index: $0, habit: habits[$0]) }
        habits.remove(atOffsets: offsets)
        await save()
    }

    func undoRemove() async {
        for entry in lastRemoved.sorted(by: { $0.index < $1.index }) {
            habits.insert(entry.habit, at: min(entry.index, habits.count))
        }
        lastRemoved = []
        await save()
    }
}
```

The class gets a property `private var lastRemoved: [(index: Int, habit: Habit)] = []`, in the same file, so that the extension can use it. Items go back from the smallest index up, so that each lands where it was. `min` protects against a list that became shorter in the meantime. An undo is kinder than a question before each delete.

### Key points

- One place creates the real store and clock, and everything else receives them.
- Read the current day again when the app becomes active.
- Make a row one button with a label and a value for VoiceOver.
- A launch argument gives user interface tests a clean start.

### Questions

Question: Where should an app create its services?
Answer: In one place at the start, often called the composition root. Models and views receive them through initializers or the environment, so tests and previews can pass others.

Question: The app stays open over midnight and ticks the wrong day. How do you prevent that?
Answer: Do not keep the day from the start of the app. Read it again when the scene becomes active, and also when the system announces a change of the day if the app stays in front.

Question: How do you make sure that a UI test always starts with the same data?
Answer: Pass a launch argument or environment value. The app checks it and uses a store in memory with known content instead of the real file.

## Signing, TestFlight and the App Store
The app works on your phone. Between that and a stranger's phone stand signing, a review, and a release that you cannot take back. This lesson explains the way and the things that usually go wrong.

### Signing

iOS starts only signed apps. Three pieces belong together:

- A **certificate** proves who you are. Its private key lies in the keychain of your Mac.
- The **App ID** is the bundle identifier with its abilities, such as push or iCloud.
- A **provisioning profile** connects the App ID with certificates and, for development, with a list of devices.

With "Automatically manage signing", Xcode creates and renews all of this. That is right for one person. A team needs a shared way, because the build server must sign too: cloud signing by Apple, or a tool that keeps certificates in an encrypted store.

**Entitlements** list the special abilities. An error such as "provisioning profile doesn't include the entitlement" means that the ability is switched on in the project but not in the App ID or profile.

### Versions

An app has a **version** that users see, such as 2.4.0, and a **build number** that must rise with every upload of the same version. Let the build server set the build number.

### Archive and upload

1. Choose Product, Archive. This makes a release build.
2. Check it on a device before you upload. Release builds behave differently: optimization is on, and `assert` is off.
3. Upload it to **App Store Connect**, the website where you manage the app.
4. Keep the **dSYM** files. They translate the addresses in a crash report back into names and lines. Xcode uploads them for you if you allow it.

On a build server, the same runs without clicks:

```bash
xcodebuild archive -scheme Habits -archivePath build/Habits.xcarchive
xcodebuild -exportArchive -archivePath build/Habits.xcarchive \
  -exportOptionsPlist ExportOptions.plist -exportPath build
```

Many teams use the open source tool fastlane to script these steps, together with screenshots and the upload.

### TestFlight

**TestFlight** gives builds to testers before the release. Members of your team can test at once. People outside need a short review of the first build. Builds expire after 90 days. Use it for each release: a few days with twenty real users find what no test found.

### The review

A person at Apple looks at the app and checks it against the published guidelines. Frequent reasons for a no:

- The app crashes or is unfinished, or the reviewer cannot sign in. Give a test account.
- A permission text does not say why the data is needed.
- Digital goods are sold in the app without Apple's in-app purchase, where the rules demand it. The rules differ between countries and change, so read the current text.
- An app with accounts offers no way to delete the account inside the app.
- The privacy answers do not match what the app does.

You must state which data you collect and why. A **privacy manifest**, a file in the app and in many libraries, lists this together with certain system functions that need a reason. If you want to follow users across other companies' apps, you must ask first with the App Tracking Transparency question.

### After the release

You cannot call back a version that is installed. So:

- Use the **phased release**. It gives the update to a growing share of users over seven days, and you can pause it.
- Put risky features behind a flag from your server, so that you can turn them off without an update.
- Watch crashes and hangs in Xcode's Organizer or with a crash service. The share of sessions without a crash is the number that most teams follow.
- Fix forward: a new version is the only way to repair. For an urgent bug you can ask for a faster review.
- The server must keep working with old app versions, because many users update late. Send the version with each request, and have a friendly screen for "please update" ready before you need it.

### Security before the release

- No secrets in the app. Anyone can unpack it.
- Tokens in the Keychain, connections only over HTTPS. The system blocks plain HTTP unless you add an exception.
- No private data in logs or in links.
- Remove test menus and test servers from the release build with build settings, not by hand.

### Exercise

One hour after a release, crashes rise from 0.1 to 4 percent of sessions. Only phones with one language setting are affected. Write down your next steps in order.

### Solution

1. Pause the phased release, so that no more users get this version.
2. If the feature has a flag, turn it off on the server. This may end the crisis at once.
3. Read the crash report with line numbers. A language that uses other digits or a comma in numbers suggests a forced unwrap after parsing, such as `Double(text)!`.
4. Reproduce it: set the simulator to that language and region, and write a test that fails.
5. Fix it, test the fix in that language, raise the build number, and ask for a faster review.
6. Afterwards, add this language to the test plan, and look for the same pattern in other places.

The order matters. First limit the damage, then search for the cause.

### Key points

- Signing connects a certificate, an App ID with its abilities, and a profile.
- Keep dSYM files, or crash reports are unreadable.
- Use TestFlight and a phased release, and hide risky features behind flags.
- An installed version cannot be taken back, and the server must support old versions.

### Questions

Question: What is a provisioning profile?
Answer: A signed file that allows an app with a certain App ID to run. It names the certificates, the abilities and, for development, the devices. iOS checks it when the app is installed or started.

Question: What are dSYM files for?
Answer: They map the addresses in a release build to function names and line numbers. Without them, a crash report from a user shows only numbers.

Question: You found a serious bug after the release. What options do you have?
Answer: Pause the phased release, switch the feature off with a server flag if there is one, and ship a fixed version with an expedited review. Installed copies cannot be called back.

Question: Why must a mobile server API stay compatible for a long time?
Answer: Users update at different times or never, so many versions are in use at once. Removing or changing a field breaks the older ones. Add new fields, and retire old ones only after measuring their use.
