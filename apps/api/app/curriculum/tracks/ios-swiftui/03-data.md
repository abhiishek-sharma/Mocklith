---
title: Data in an app
level: intermediate
---

## Observable models
`@State` is fine for a switch or a text field. But a shopping cart is used by several screens, it has rules, and it talks to a server. Put such data and its logic into a class, and let the views watch it.

### A class that views can watch

```swift
import Observation

@Observable
final class Cart {
    private(set) var items: [String] = []
    var note = ""

    var isEmpty: Bool { items.isEmpty }

    func add(_ item: String) {
        guard !items.contains(item) else { return }
        items.append(item)
    }
}
```

`@Observable` is a macro, available from iOS 17. It adds code to each stored property, so that SwiftUI notices reads and writes. While `body` runs, SwiftUI records which properties it reads. When one of them changes, it updates only the views that read it. Computed properties work too, because they read stored ones.

It must be a class. All views should see the same cart and not a copy.

### Who owns it, who uses it

```swift
struct ShopView: View {
    @State private var cart = Cart()

    var body: some View {
        VStack {
            Text("\(cart.items.count) items")
            Button("Add lamp") { cart.add("Lamp") }
            NoteField(cart: cart)
        }
    }
}

struct NoteField: View {
    @Bindable var cart: Cart

    var body: some View {
        TextField("Note", text: $cart.note)
    }
}
```

- The view that **creates** the object keeps it in `@State`. Without it, every new version of the struct would create a new cart.
- A view that only **reads** or calls methods takes a plain property: `let cart: Cart`.
- A view that needs a **binding** to a property marks it `@Bindable` and can then write `$cart.note`.

In this example, typing a note does not update `ShopView`, because its body never reads `note`.

### The older way

Many projects still use the older system, and interviews ask about it.

| Observation (iOS 17 and later) | ObservableObject (older) |
|---|---|
| `@Observable class` | `class ...: ObservableObject` |
| plain `var` | `@Published var` |
| `@State` in the owner | `@StateObject` in the owner |
| plain property | `@ObservedObject` |
| `@Environment(Cart.self)` | `@EnvironmentObject` |
| updates views that read the changed property | updates all views that watch the object |

The well-known bug of the old system: `@ObservedObject var cart = Cart()` in the view that creates the object. The view does not own it, so when the parent updates, a new object is created and the data is gone. The owner needs `@StateObject`.

### Main actor

State of the screen must change on the main thread. Mark the model with `@MainActor`, unless your project already uses the main actor by default. The compiler then reports a change from another place.

```swift
@MainActor
@Observable
final class ProfileModel {
    private(set) var name = ""
    private(set) var isSaving = false
    private let service: any ProfileService

    init(service: any ProfileService) { self.service = service }

    func rename(to newName: String) async {
        let old = name
        name = newName
        isSaving = true
        defer { isSaving = false }
        do {
            try await service.save(name: newName)
        } catch {
            name = old
        }
    }
}
```

This method shows the new name at once and goes back if saving fails. That is called an **optimistic update**. It makes the app feel fast, but you must tell the user when it had to go back.

### When not to use a class

Do not make a model for every small view. A row that shows three values needs three `let` properties. Keep plain data, such as a task or an order, as structs. A class holds the current list of them and the rules that change it.

If a property is only for internal use and should not trigger updates, mark it `@ObservationIgnored`.

### A trap with collections

If the model has `var items: [Item]`, then a view that reads `model.items` updates on every change of the array, also when one field of one item changes. That is usually fine. For a long list where single rows change often, let each row take its own small observable object, or pass only the values that it shows.

### Exercise

Write an observable `Timetable` with lessons (title and a flag `isDone`). It has a method `finish(_ id:)` and a computed text "2 of 5 done". Which views update when one lesson is finished: one that shows the text, and one that shows only `lessons.count`?

### Solution

```swift
struct Lesson: Identifiable {
    let id: Int
    let title: String
    var isDone = false
}

@MainActor
@Observable
final class Timetable {
    private(set) var lessons: [Lesson]

    init(lessons: [Lesson]) { self.lessons = lessons }

    var progress: String {
        "\(lessons.filter(\.isDone).count) of \(lessons.count) done"
    }

    func finish(_ id: Lesson.ID) {
        guard let index = lessons.firstIndex(where: { $0.id == id }) else { return }
        lessons[index].isDone = true
    }
}
```

Both views update. Both read the property `lessons`, and it is this property that changed. Observation works per property and not per value inside it. For the second view, the new body gives the same text, so nothing on the screen changes.

### Key points

- `@Observable` classes hold shared data and rules, and SwiftUI tracks which properties each view reads.
- The creator keeps the object in `@State`, readers take a plain property, and `@Bindable` gives bindings.
- In older code, the owner uses `@StateObject`, never `@ObservedObject`.
- Put screen models on the main actor.

### Questions

Question: How does an Observable class reduce updates compared with an ObservableObject?
Answer: SwiftUI tracks which properties each body reads and updates only the views that read the changed one. With ObservableObject, any published change updates every view that observes the object.

Question: Why does the creating view keep an observable object in State?
Answer: The view struct is created again and again. `@State` keeps the same object for the life of the view. A plain property with a default would create a new object each time and lose the data.

Question: What is the difference between StateObject and ObservedObject?
Answer: `@StateObject` owns the object and keeps it alive with the view. `@ObservedObject` only watches an object that somebody else owns. Creating an object in `@ObservedObject` can lose its data when the parent updates.

Question: When do you need Bindable?
Answer: When a view receives an observable object and needs a two-way link to one of its properties, for example for a text field. Reading and calling methods need no wrapper.

## The environment and passing services
A theme, a signed-in user or a service for loading data is needed in many screens. Passing it through ten initializers, only so that the tenth view gets it, is tiring. SwiftUI has a channel for this: the **environment**, a set of values that flows down from a view to everything inside it.

### Reading system values

```swift
struct Header: View {
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.horizontalSizeClass) private var width
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    var body: some View {
        Text(colorScheme == .dark ? "Good evening" : "Good day")
            .font(width == .regular ? .largeTitle : .title)
    }
}
```

| Value | Tells or does |
|---|---|
| `colorScheme` | light or dark |
| `dynamicTypeSize` | the text size of the user |
| `horizontalSizeClass` | `.compact` or `.regular` width |
| `locale`, `calendar`, `timeZone` | the region |
| `scenePhase` | active, inactive or in the background |
| `isEnabled` | whether a parent has disabled this part |
| `dismiss`, `openURL` | actions to close a screen or open a link |

A modifier such as `.font(.headline)` on a `VStack` works through the environment: it sets a value that all texts inside read, unless they set their own.

### Your own objects

```swift
@MainActor
@Observable
final class Session {
    private(set) var userName: String?
    var isSignedIn: Bool { userName != nil }

    func signIn(name: String) { userName = name }
    func signOut() { userName = nil }
}

@main
struct ShopApp: App {
    @State private var session = Session()

    var body: some Scene {
        WindowGroup {
            RootView().environment(session)
        }
    }
}

struct RootView: View {
    @Environment(Session.self) private var session

    var body: some View {
        if session.isSignedIn {
            MainView()
        } else {
            SignInScreen()
        }
    }
}
```

The app puts the object in once, and any view below can ask for it by type. If nobody put it in, the app stops with a message when the view reads it. This often happens in previews, so give each preview the object too: `RootView().environment(Session())`. You can also ask for an optional: `@Environment(Session.self) private var session: Session?`.

A sheet gets the environment of the view that presents it.

### Your own values

For a value that is not an observable object, such as a setting, add an entry:

```swift
extension EnvironmentValues {
    @Entry var cardSpacing: CGFloat = 12
}

struct CardList: View {
    @Environment(\.cardSpacing) private var spacing

    var body: some View {
        VStack(spacing: spacing) { Text("One"); Text("Two") }
    }
}
```

A parent sets it with `.environment(\.cardSpacing, 24)`. `@Entry` is a macro that writes the longer code with an `EnvironmentKey`, which you will see in older projects.

### Services and tests

A screen that loads data should not create its network client itself. It should receive one, so that a preview and a test can give it a simple replacement.

```swift
protocol RecipeService: Sendable {
    func all() async throws -> [Recipe]
}

struct LiveRecipeService: RecipeService {
    let client: APIClient
    func all() async throws -> [Recipe] { try await client.get("recipes") }
}

struct StubRecipeService: RecipeService {
    var recipes: [Recipe] = []
    func all() async throws -> [Recipe] { recipes }
}
```

There are two ways to hand it over.

**Through the initializer.** The parent creates the screen's model with the service: `RecipeListModel(service: service)`. This is explicit. The compiler makes sure that nothing is missing.

**Through the environment.** Good for things that nearly every screen needs. The price is that a missing value shows up only while the app runs.

A common mix works well: the app creates all services in one place, called the **composition root**, puts one container into the environment, and each screen passes the right service to its model.

### Environment, parameter or singleton?

Pass a parameter when the view directly needs the value. It keeps the view honest: its initializer says what it depends on. Use the environment for things that belong to the whole app or to a subtree. Avoid a singleton such as `Session.shared` inside views. Previews and tests cannot replace it, and nobody sees from outside that the view uses it.

Do not put everything into the environment. A view that takes six objects from it can hardly be reused.

### Exercise

You have a settings screen three levels below the app. It must show the current user and offer "Sign out". Which way do you use, and what does the preview look like?

### Solution

```swift
struct AccountSection: View {
    @Environment(Session.self) private var session

    var body: some View {
        Section("Account") {
            Text(session.userName ?? "Guest")
            Button("Sign out", role: .destructive) { session.signOut() }
        }
    }
}

#Preview {
    let session = Session()
    session.signIn(name: "Mina")
    return Form { AccountSection() }.environment(session)
}
```

The session belongs to the whole app and is used far below, so the environment fits. The preview builds its own session with a user. After "Sign out", `RootView` shows the sign-in screen by itself, because it reads `isSignedIn`.

### Key points

- Environment values flow down from a view to all views inside it.
- `.environment(object)` puts an observable object in, and `@Environment(Type.self)` reads it.
- A missing object stops the app when it is read, so previews need it too.
- Pass direct needs as parameters and app-wide things through the environment.

### Questions

Question: When do you use the environment, and when a parameter?
Answer: A parameter for data that the view directly needs, because the initializer then shows the dependency and the compiler checks it. The environment for things that many views in a subtree share, such as a session or a theme.

Question: A preview crashes with a message about a missing object in the environment. What do you do?
Answer: The view reads an observable object that nobody has provided in the preview. Create one with example data in the preview and add it with `.environment(...)`.

Question: Why avoid a singleton for the network client?
Answer: Views and models would depend on it without showing it, and tests and previews could not replace it. Pass a protocol type in, and create the live version in one place at the start of the app.

## Loading data from a server
Nearly every app shows data from a server. The request may be slow, may fail, and may come back after the user has already left. A good screen has an answer for each of these cases.

### A small client

```swift
struct APIClient: Sendable {
    let base: URL
    var session = URLSession.shared

    func get<T: Decodable>(_ path: String) async throws -> T {
        let url = base.appending(path: path)
        let (data, response) = try await session.data(from: url)
        guard let http = response as? HTTPURLResponse else {
            throw APIError.noAnswer
        }
        guard (200..<300).contains(http.statusCode) else {
            throw APIError.status(http.statusCode)
        }
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        decoder.dateDecodingStrategy = .iso8601
        return try decoder.decode(T.self, from: data)
    }
}

enum APIError: Error {
    case noAnswer
    case status(Int)
}
```

`URLSession` throws when no answer arrives, for example without a network. It does **not** throw for a 404 or a 500, so check the status yourself. The caller decides the type: `let recipes: [Recipe] = try await client.get("recipes")`.

To send data, build a `URLRequest`:

```swift
var request = URLRequest(url: url)
request.httpMethod = "POST"
request.setValue("application/json", forHTTPHeaderField: "Content-Type")
request.httpBody = try JSONEncoder().encode(newRecipe)
request.timeoutInterval = 15
let (data, response) = try await session.data(for: request)
```

### One state for the screen

Three separate properties for loading, data and error allow impossible mixes. An enum does not.

```swift
enum LoadState<Value> {
    case loading
    case ready(Value)
    case failed(String)
}

@MainActor
@Observable
final class RecipeListModel {
    private(set) var state: LoadState<[Recipe]> = .loading
    private let service: any RecipeService

    init(service: any RecipeService) { self.service = service }

    func load() async {
        do {
            state = .ready(try await service.all())
        } catch {
            guard !Task.isCancelled else { return }
            state = .failed("Could not load the recipes.")
        }
    }
}
```

The `guard` in the `catch` matters. If the user left the screen, the request was cancelled. That is not a failure, and no message should appear.

### The task modifier

```swift
struct RecipeListScreen: View {
    @State private var model: RecipeListModel

    init(service: any RecipeService) {
        _model = State(initialValue: RecipeListModel(service: service))
    }

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                ProgressView()
            case .ready(let recipes):
                List(recipes) { Text($0.name) }
                    .refreshable { await model.load() }
            case .failed(let message):
                ContentUnavailableView {
                    Label(message, systemImage: "wifi.slash")
                } actions: {
                    Button("Try again") { Task { await model.load() } }
                }
            }
        }
        .task { await model.load() }
    }
}
```

The parent may create this struct often, and each time a spare model is made and thrown away, because the state already has one. So the initializer of a model must be cheap and must not start work.

`.task` starts the work when the view appears and **cancels** it when the view goes away. If you start a `Task` in `onAppear` instead, nobody cancels it. The view also appears again when the user comes back from a detail screen, so `.task` runs again. If you do not want a new request then, return early when the data is already there.

### Search as you type

`.task(id:)` cancels and restarts the work when the id changes:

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

This solves two problems. The short sleep means that fast typing sends no request until the user pauses, which is called **debouncing**. And the answer to an old text can no longer replace a newer one, because the old task is cancelled.

### Retrying and saving traffic

Repeat a failed request only if repeating is safe. Reading is safe. Ordering is not, unless the server recognizes the repeated request by a key that you send along. Wait longer after each failure, and stop after a few.

Many servers send headers that allow caching. `URLSession` respects them without extra code. To show something at once, save the last answer on the device, show it first, and replace it when the new one arrives.

### Signing in and secrets

The app sends a token in a header: `Authorization: Bearer ...`. Store it in the Keychain, as the next lesson shows. If the server answers 401, get a new token once and repeat the request. If ten requests fail at the same time, only one refresh must run. An actor that keeps the running refresh task does that.

An app cannot keep a secret of yours. Anybody can unpack it and read the texts inside. Keys for paid services belong on your server, and the app asks the server.

### Exercise

With `load()` as shown above, a failed refresh replaces the list with an error screen. Change the model: if a refresh fails while a list is visible, keep the list and show a short message.

### Solution

```swift
@MainActor
@Observable
final class RefreshingModel {
    private(set) var state: LoadState<[Recipe]> = .loading
    var message: String?
    private let service: any RecipeService

    init(service: any RecipeService) { self.service = service }

    func load() async {
        do {
            state = .ready(try await service.all())
            message = nil
        } catch {
            guard !Task.isCancelled else { return }
            if case .ready = state {
                message = "Could not refresh. Showing older data."
            } else {
                state = .failed("Could not load the recipes.")
            }
        }
    }
}
```

The list is replaced only on success. `if case .ready = state` asks whether data is already there. Old data with an honest note is more useful than an empty error screen.

### Key points

- Check the status code yourself, because `URLSession` does not throw for 404 or 500.
- One enum for loading, ready and failed keeps the screen consistent.
- `.task` cancels its work when the view goes away, and `.task(id:)` restarts it for a new input.
- Never show an error for a cancelled request, and never ship a secret in the app.

### Questions

Question: How does task with an id make a search field correct and save requests?
Answer: Each change of the text cancels the previous task and starts a new one. With a short sleep first, fast typing cancels the task before a request is sent, and old results cannot replace newer ones.

Question: What is the difference between task and onAppear with a Task inside?
Answer: `.task` ties the work to the view and cancels it when the view disappears. A `Task` started in `onAppear` goes on without anyone who can stop it, unless you store and cancel it yourself.

Question: Where do you put an API key for a paid service?
Answer: On your own server. Everything in the app can be read by anyone who unpacks it. The app calls your server, which checks the user and calls the paid service.

Question: Ten requests get a 401 at the same moment. How do you refresh the token?
Answer: Let one actor own the token. It starts one refresh task and stores it, and all callers wait for that task. Then each request is repeated once with the new token.

## Settings, files and the Keychain
Close an app, open it again, and everything in memory is gone. What should survive must be saved. iOS offers several places, and each fits a different kind of data. Using the wrong one is a favorite interview topic, above all for passwords.

### Which place?

| Data | Place |
|---|---|
| small settings: a switch, a chosen tab | `UserDefaults`, `@AppStorage` |
| the open tab or a draft, for the next start | `@SceneStorage` |
| documents, a list as JSON, pictures | files |
| many connected records with search | SwiftData, Core Data or SQLite |
| passwords and tokens | Keychain |

### Small settings

```swift
struct ReaderSettings: View {
    @AppStorage("fontSize") private var fontSize = 17.0
    @AppStorage("showsPictures") private var showsPictures = true

    var body: some View {
        Form {
            Slider(value: $fontSize, in: 12...30) { Text("Text size") }
            Toggle("Show pictures", isOn: $showsPictures)
        }
    }
}
```

`@AppStorage` reads and writes `UserDefaults`, a small store of keys and values, and updates the view. It is loaded into memory as a whole, so keep it small: no lists of a thousand entries and no pictures. It is a plain file and **not encrypted by you**, so never put a password there.

Put the key names into one place. A typing mistake in a key gives no error, only the default value.

### Files

Each app has its own closed area, called the **sandbox**. Other apps cannot read it.

| Folder | For | Backed up |
|---|---|---|
| Documents | what the user made | yes |
| Application Support | data that the app needs, not visible to the user | yes |
| Caches | things you can load again; the system may delete them | no |
| tmp | short-lived files | no |

```swift
struct NoteFile {
    let url: URL

    init() throws {
        let folder = try FileManager.default.url(
            for: .applicationSupportDirectory, in: .userDomainMask,
            appropriateFor: nil, create: true
        )
        url = folder.appending(path: "notes.json")
    }

    func load() throws -> [Note] {
        do {
            let data = try Data(contentsOf: url)
            return try JSONDecoder().decode([Note].self, from: data)
        } catch let error as CocoaError where error.code == .fileReadNoSuchFile {
            return []
        }
    }

    func save(_ notes: [Note]) throws {
        let data = try JSONEncoder().encode(notes)
        try data.write(to: url, options: [.atomic, .completeFileProtection])
    }
}
```

Only a missing file counts as "no notes yet". A damaged file throws, so that the next save does not replace it with nothing. `.atomic` writes a new file and then swaps, so a crash never leaves half a file. `.completeFileProtection` encrypts it while the phone is locked. Then your app cannot read it in the background with a locked screen, so choose a weaker level if it must.

Never save a full path. The folder of the app can get another name after an update. Save the file name and build the path again.

Reading and writing on the main actor blocks the screen. That does not matter for a few kilobytes. For more, do it in an actor or in another function outside the main actor. Do not save on every typed letter: wait a moment after the last change, and save when the app goes into the background.

### The Keychain

The **Keychain** is an encrypted store of the system for small secrets. Its interface is old and written in C style, so wrap it once.

```swift
import Security

enum Keychain {
    static func save(_ value: String, for key: String) throws {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: key,
        ]
        SecItemDelete(query as CFDictionary)
        var item = query
        item[kSecValueData as String] = Data(value.utf8)
        item[kSecAttrAccessible as String] =
            kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let status = SecItemAdd(item as CFDictionary, nil)
        guard status == errSecSuccess else { throw KeychainError(status: status) }
    }

    static func read(_ key: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: key,
            kSecReturnData as String: true,
        ]
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }
}

struct KeychainError: Error { let status: OSStatus }
```

A query is a dictionary that names the class of the item and its key. `kSecAttrAccessible` says when it can be read. "This device only" means that it does not move to another phone with a backup. Keychain items can still be there after the app was deleted and installed again. If that is a problem, clear them at the first start, which you recognize by a missing mark in `UserDefaults`.

> To protect one secret with Face ID, attach an access control to the Keychain item. A check that only gives your code `true` or `false` is weaker, because the secret itself stays readable.

### Changing the format later

Your next version may store other fields. Old files are still on the phones. Give the file a version number, or add only optional fields. Keep an example file of each old version in your tests and check that it can still be read.

### Exercise

Where do you store: a dark mode switch, a refresh token, 200 downloaded cover pictures, a half-written comment?

### Solution

The switch goes into `UserDefaults` with `@AppStorage`. The refresh token goes into the Keychain. The pictures go into Caches as files, because they can be loaded again and need no backup. The comment is something the user made, so it is saved as a small file or a record in the database, soon after each pause in typing. `@SceneStorage` would also keep it for the next start, but the system gives no promise that it is kept, for example when the user closes the app by force.

### Key points

- `UserDefaults` is for small settings, never for secrets or large data.
- Put things that can be loaded again into Caches, and user data into Documents or Application Support.
- Passwords and tokens belong in the Keychain.
- Write atomically, save file names instead of full paths, and plan for old formats.

### Questions

Question: Why should a token not be stored in UserDefaults?
Answer: It is a plain file without protection of its own, it can end up in backups, and it is easy to read on a device that is not secure. The Keychain is encrypted and lets you say when and on which device the item may be read.

Question: An app cannot find its files after an update. What did it probably save?
Answer: The full path. The container folder of the app can change. Save only the file name and combine it with the current folder at run time.

Question: What is the difference between the Documents and Caches folders?
Answer: Documents is backed up and kept, so it is for data that the user made. The system may delete Caches when space is short, and it is not backed up, so it is for data that can be loaded again.

## A database with SwiftData
A JSON file is fine for a hundred notes. With ten thousand records, connections between them, search and sorting, you want a database. **SwiftData**, available from iOS 17, is Apple's way to store Swift classes in one. Below it works the older and well-tested **Core Data**, and below that usually SQLite.

### Models

```swift
import SwiftData

@Model
final class Trip {
    var name: String
    var start: Date
    @Relationship(deleteRule: .cascade, inverse: \Expense.trip)
    var expenses: [Expense] = []

    init(name: String, start: Date) {
        self.name = name
        self.start = start
    }
}

@Model
final class Expense {
    var title: String
    var cents: Int
    var trip: Trip?

    init(title: String, cents: Int) {
        self.title = title
        self.cents = cents
    }
}
```

`@Model` turns a class into a stored type. Its properties become columns. A property with another model is a **relationship**. The delete rule says what happens to the expenses when a trip is deleted: `.cascade` deletes them too, and the default `.nullify` only removes the link. `@Attribute(.unique)` allows a value only once. A second object with the same value then replaces the data of the first.

### Container and context

```swift
@main
struct TravelApp: App {
    var body: some Scene {
        WindowGroup { TripList() }
            .modelContainer(for: Trip.self)
    }
}

struct TripList: View {
    @Environment(\.modelContext) private var context
    @Query(sort: \Trip.start, order: .reverse) private var trips: [Trip]

    var body: some View {
        List {
            ForEach(trips) { trip in Text(trip.name) }
                .onDelete { offsets in
                    for index in offsets { context.delete(trips[index]) }
                }
        }
        .toolbar {
            Button("Add", systemImage: "plus") {
                context.insert(Trip(name: "New trip", start: .now))
            }
        }
    }
}
```

The **container** is the database file with its description. The **context** is a working area: it tracks objects that you load, insert, change or delete, and writes the changes later. `@Query` loads objects and updates the view when they change. Models are also observable, so a view that shows `trip.name` follows a change by itself.

The context saves on its own at suitable moments. After something important, call `try context.save()` yourself, so that you see an error.

### Filter in the database

```swift
struct ExpenseSearch: View {
    @Query private var expenses: [Expense]

    init(text: String, minimum: Int) {
        let filter = #Predicate<Expense> { expense in
            expense.cents >= minimum
                && (text.isEmpty || expense.title.localizedStandardContains(text))
        }
        _expenses = Query(filter: filter, sort: \.title)
    }

    var body: some View {
        List(expenses) { Text($0.title) }
    }
}
```

`#Predicate` is turned into a database query. It supports only simple operations. A call to your own function inside compiles poorly or fails when it runs. The parent passes the search text to the initializer, and the view builds a new query from it. Never load everything and then use `filter` in Swift when the table can grow.

In normal code, use a `FetchDescriptor`. It has the same filter and sort and also a limit for the number of results.

### Work in the background

A context and its models belong to one actor. Do not pass a model object to another one. For a large import, use a model actor, and pass ids or plain structs:

```swift
@ModelActor
actor Importer {
    func add(_ rows: [ExpenseRow]) throws {
        for row in rows {
            modelContext.insert(Expense(title: row.title, cents: row.cents))
        }
        try modelContext.save()
    }
}
```

Create it with `Importer(modelContainer: container)`. `ExpenseRow` is a simple Sendable struct.

### Changing the model

When you add an optional property or one with a default value, SwiftData adapts the old file by itself. For larger changes, such as splitting a name into two fields, you describe versions with `VersionedSchema` and the steps in a `SchemaMigrationPlan`. Test the step with a file from the old version. A failed migration means that the app cannot open its data.

### Tests, previews and other choices

For previews and tests, keep the database in memory:

```swift
let settings = ModelConfiguration(isStoredInMemoryOnly: true)
let container = try ModelContainer(for: Trip.self, configurations: settings)
```

Choose Core Data when you must support older systems or need its deeper features. Many teams use SQLite through a small library, because they want full control over the queries. If the server owns the data and the app only shows it, a few cached files may be enough.

### Exercise

A trip should show the sum of its expenses, and the list should show only trips with a name that contains a search text. Where does each of the two calculations belong?

### Solution

```swift
extension Trip {
    var totalCents: Int { expenses.reduce(0) { $0 + $1.cents } }
}

func search(_ text: String, in context: ModelContext) throws -> [Trip] {
    var request = FetchDescriptor<Trip>(
        predicate: #Predicate { $0.name.localizedStandardContains(text) },
        sortBy: [SortDescriptor(\.start, order: .reverse)]
    )
    request.fetchLimit = 50
    return try context.fetch(request)
}
```

The search belongs in the query, because it runs over all trips. The sum of one open trip can be calculated in Swift, since its expenses are loaded anyway. If the list showed the sum for hundreds of trips, each row would load its expenses. Then store the total on the trip and update it with each expense.

### Key points

- `@Model` classes are stored, `@Query` loads them for a view, and the context tracks changes.
- Choose a delete rule for each relationship.
- Filter and sort in the query, not in Swift.
- Models belong to one context and actor. Pass ids or structs between actors.

### Questions

Question: What is the role of the model context?
Answer: It is a working area between your code and the database. It loads objects, tracks inserts, changes and deletes, and writes them when it saves. It must be used from the actor it belongs to.

Question: What does the cascade delete rule do?
Answer: Deleting the parent also deletes the connected objects, for example all expenses of a trip. With the default rule, they stay and only lose their link.

Question: Your list filters 20,000 records and gets slow. What do you change?
Answer: Move the filter into the query with a predicate and set a fetch limit, instead of loading all objects and filtering an array. Then only the needed records are read.

Question: How do you write a test for code that uses SwiftData?
Answer: Create a ModelContainer with a configuration that is stored in memory only. Each test then starts with an empty database and leaves nothing on the disk.
