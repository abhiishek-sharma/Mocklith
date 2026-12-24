---
title: Lists, forms and navigation
level: basic
---

## Lists with stable identity
Mail, messages, settings, orders: most screens of a phone are lists. SwiftUI makes a simple list in three lines. The part that goes wrong is always the same one: how SwiftUI knows which row is which.

### A list of values

```swift
struct TaskItem: Identifiable {
    let id = UUID()
    var title: String
    var isDone = false
}

struct TaskList: View {
    @State private var tasks = [
        TaskItem(title: "Buy tea"), TaskItem(title: "Call Omar"),
    ]

    var body: some View {
        List(tasks) { task in
            Label(task.title, systemImage: task.isDone ? "checkmark" : "circle")
        }
    }
}
```

`Identifiable` asks for a property `id`. SwiftUI uses it to follow each row through changes. When the array changes, it compares the ids: new ones slide in, missing ones slide out, and the others keep their place and their state.

A good id is unique in the list, stays the same for the life of the item, and does not depend on the position. A key from the database or server is best. Two mistakes are common:

- **The index as id.** Delete the first row, and every following item gets another id. Animations look wrong, and a half-typed text jumps to another row.
- **A new id at each reading.** `var id: UUID { UUID() }` makes every row new on each update. Rows lose their state, and scrolling gets slow.

`id: \.self` uses the value itself. It is fine for fixed, unique strings and wrong when two rows can be equal.

### Change, delete and move

```swift
List {
    ForEach($tasks) { $task in
        Toggle(task.title, isOn: $task.isDone)
    }
    .onDelete { offsets in tasks.remove(atOffsets: offsets) }
    .onMove { from, to in tasks.move(fromOffsets: from, toOffset: to) }
}
.toolbar { EditButton() }
```

`ForEach($tasks) { $task in ... }` gives a binding to each element, so a row can change its item directly. `.onDelete` adds the swipe from the right. `.onMove` lets the user reorder rows, for example after a tap on the edit button. Both belong to `ForEach`, not to `List`.

For your own swipe buttons use `.swipeActions`:

```swift
.swipeActions(edge: .leading) {
    Button("Done", systemImage: "checkmark") { finish(task) }
        .tint(.green)
}
```

### Sections, search and refresh

```swift
struct MailView: View {
    @State private var search = ""
    let store: MailStore

    var body: some View {
        List {
            Section("Unread") {
                ForEach(store.unread(matching: search)) { MailRow(mail: $0) }
            }
            Section("Read") {
                ForEach(store.read(matching: search)) { MailRow(mail: $0) }
            }
        }
        .searchable(text: $search)
        .refreshable { await store.reload() }
        .listStyle(.insetGrouped)
    }
}
```

`.searchable` adds a search field to the navigation bar. It only fills the variable, and you filter. `.refreshable` adds the pull gesture and shows the spinner until the async function returns.

An empty list should explain itself. Show `ContentUnavailableView("No tasks", systemImage: "checklist")` as an overlay when there is nothing, and a different text when a search found nothing.

### List or LazyVStack

A `List` brings lines, swipes, selection and edit mode. It creates rows only when they come near the screen. For a free design, such as cards, use a `ScrollView` with a `LazyVStack`. It also creates views only when needed. A plain `VStack` builds all of them at once, which is slow for a thousand rows.

For pictures in columns use `LazyVGrid`:

```swift
ScrollView {
    LazyVGrid(columns: [GridItem(.adaptive(minimum: 110))], spacing: 8) {
        ForEach(photos) { photo in PhotoCell(photo: photo) }
    }
}
```

`.adaptive` fits as many columns as the width allows, so a tablet shows more.

> Do not put a `List` into a `ScrollView`. Both want to scroll, and the list collapses to no height.

### Loading more

When the last row appears, ask for the next page: `.onAppear { if task.id == tasks.last?.id { loadMore() } }`. Guard against a second request while one is running, and stop when the server says that there is no more.

### Exercise

Show a list of expenses with a title and an amount. The user can delete rows. A section at the bottom shows the total. If there are no expenses, show a friendly message.

### Solution

```swift
struct Expense: Identifiable {
    let id: Int
    let title: String
    let amount: Decimal
}

struct ExpenseList: View {
    @State var expenses: [Expense]

    private var total: Decimal { expenses.reduce(0) { $0 + $1.amount } }

    var body: some View {
        List {
            ForEach(expenses) { expense in
                LabeledContent(expense.title) {
                    Text(expense.amount, format: .currency(code: "EUR"))
                }
            }
            .onDelete { expenses.remove(atOffsets: $0) }
            Section("Total") {
                Text(total, format: .currency(code: "EUR"))
            }
        }
        .overlay {
            if expenses.isEmpty {
                ContentUnavailableView("No expenses", systemImage: "tray")
            }
        }
    }
}
```

The total is calculated from the array, so it is right after each deletion without any extra code. The state takes its first value from outside, which is why it is not private here.

### Key points

- Rows need a unique id that stays the same for the life of the item.
- `ForEach($items) { $item in }` gives each row a binding to its item.
- `List` and `LazyVStack` create rows when needed, and `VStack` creates all at once.
- `.searchable` and `.refreshable` add search and pull to refresh.

### Questions

Question: Why is the array index a poor id for rows?
Answer: The index belongs to the position, not to the item. After a delete or a sort, items get other ids, so SwiftUI connects state and animations with the wrong rows.

Question: When do you use LazyVStack instead of List?
Answer: When you need a free design without the lines, swipes and edit mode of a List. Both create rows on demand. A List also reuses system behavior such as selection and separators.

Question: A row model creates a new UUID each time its computed id is read. What will the user notice?
Answer: SwiftUI sees every row as new on each update. Rows lose their state, animations look wrong and scrolling gets slower. The id must be stored once.

## Forms, text input and focus
A form looks harmless: a few fields and a button. In practice users type spaces, leave fields empty, hide the keyboard over the button and press Save twice. This lesson builds a form that handles all of that.

### A form with sections

```swift
struct EventForm: View {
    @State private var title = ""
    @State private var date = Date.now
    @State private var guests = 2
    @State private var kind = Kind.meeting
    @State private var notes = ""

    enum Kind: String, CaseIterable, Identifiable {
        case meeting, party, trip
        var id: Self { self }
    }

    var body: some View {
        Form {
            Section("Event") {
                TextField("Title", text: $title)
                DatePicker("Date", selection: $date, in: Date.now...)
                Stepper("Guests: \(guests)", value: $guests, in: 1...50)
                Picker("Kind", selection: $kind) {
                    ForEach(Kind.allCases) { Text($0.rawValue.capitalized) }
                }
            }
            Section("Notes") {
                TextField("Optional", text: $notes, axis: .vertical)
                    .lineLimit(3...6)
            }
        }
    }
}
```

A `Form` is a list with the look of settings. It gives each control the right place. For a `Picker`, the type of the selection must match the type of the ids or tags exactly. If the selection is optional and the tags are not, the picker shows nothing as selected. Write `.tag(Optional(value))` in that case.

`axis: .vertical` lets a text field grow over several lines.

### The right keyboard

```swift
TextField("Email", text: $email)
    .keyboardType(.emailAddress)
    .textContentType(.emailAddress)
    .textInputAutocapitalization(.never)
    .autocorrectionDisabled()
```

`textContentType` tells the system what the field means, so it can offer the user's address, a saved password or a code from a message. This one line saves users a lot of typing.

For numbers, give the field a format instead of converting strings: `TextField("Amount", value: $amount, format: .number)`. Note that the value changes only when the user ends the editing.

### Focus

**Focus** says which field the keyboard belongs to. You can read and set it.

```swift
struct SignInView: View {
    enum Field { case email, password }

    @State private var email = ""
    @State private var password = ""
    @FocusState private var focus: Field?

    var body: some View {
        Form {
            TextField("Email", text: $email)
                .focused($focus, equals: .email)
                .submitLabel(.next)
                .onSubmit { focus = .password }
            SecureField("Password", text: $password)
                .focused($focus, equals: .password)
                .submitLabel(.go)
                .onSubmit(signIn)
        }
        .onAppear { focus = .email }
        .scrollDismissesKeyboard(.interactively)
    }

    private func signIn() { focus = nil }
}
```

Setting the focus to `nil` hides the keyboard. SwiftUI moves the form up by itself, so that the active field stays visible.

### Validation

Keep the rules out of the view. A small struct can be tested without a screen.

```swift
import Foundation

struct SignUp {
    var name = ""
    var email = ""

    var cleanName: String {
        name.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var problems: [String] {
        var list: [String] = []
        if cleanName.isEmpty { list.append("Please enter a name.") }
        let parts = email.split(separator: "@", omittingEmptySubsequences: false)
        if parts.count != 2 || parts.contains(where: \.isEmpty) {
            list.append("This does not look like an email address.")
        }
        return list
    }
}

print(SignUp(name: "  ", email: "mina@").problems.count)
print(SignUp(name: " Mina ", email: "mina@example.com").problems.isEmpty)
```

Output:
```text
2
true
```

Then the view holds one state, `@State private var form = SignUp()`, and binds to `$form.name`. When should you show the messages? Not while the user types the first letter. Show them after the user leaves the field or presses the button. Say what to do, and place the text next to the field.

### Sending once

```swift
struct SendButton: View {
    let isValid: Bool
    let send: () async -> Void
    @State private var isSending = false

    var body: some View {
        Button {
            guard !isSending else { return }
            isSending = true
            Task {
                await send()
                isSending = false
            }
        } label: {
            if isSending { ProgressView() } else { Text("Send") }
        }
        .disabled(isSending || !isValid)
    }
}
```

The flag is set before the task starts, so a second tap finds it already on. If sending fails, keep everything that the user typed, and show the error.

> Checks in the app help the user. They do not protect your server, because anyone can call it without the app. The server must check everything again.

### Exercise

Build a form for a bank transfer with a name, an amount and a button. The button works only if the name is not empty and the amount is between 1 and 500. After sending, the fields are empty and the keyboard is gone.

### Solution

```swift
struct TransferForm: View {
    @State private var name = ""
    @State private var amount: Decimal?
    @FocusState private var isTyping: Bool
    let send: (String, Decimal) -> Void

    private var validAmount: Decimal? {
        guard let amount, amount >= 1, amount <= 500 else { return nil }
        return amount
    }

    var body: some View {
        Form {
            TextField("Name", text: $name).focused($isTyping)
            TextField("Amount", value: $amount, format: .number)
                .keyboardType(.decimalPad)
                .focused($isTyping)
            Button("Send") {
                guard let validAmount else { return }
                send(name, validAmount)
                name = ""
                amount = nil
                isTyping = false
            }
            .disabled(name.isEmpty || validAmount == nil)
        }
    }
}
```

The amount is optional, so an empty field is not the same as 0. The decimal keyboard has no return key. In a real form, add a "Done" button above it with `.toolbar { ToolbarItemGroup(placement: .keyboard) { } }`.

### Key points

- Give each field the right keyboard and content type.
- `@FocusState` reads and moves the keyboard focus, and `nil` hides the keyboard.
- Keep validation in a plain struct that you can test.
- Block a second send while the first one runs, and never lose what the user typed.

### Questions

Question: What does textContentType do?
Answer: It tells the system the meaning of a field, such as an email address, a password or a one-time code. The system can then offer saved values above the keyboard.

Question: How do you move to the next field when the user presses return?
Answer: Bind each field to a `@FocusState` with an enum value, and set the next value in `onSubmit`. `submitLabel(.next)` gives the key the right word.

Question: A Picker shows no selected value. What do you check?
Answer: The type of the selection and the type of the tags must match exactly. An optional selection needs optional tags. Also check that the current value exists among the choices.

## Navigation stacks and links
An app is more than one screen. The most common way to move is a **stack**: tap a row, a new screen slides in from the right, and a back button returns. SwiftUI makes one point clear that older code hid: the stack of screens is data, just like everything else.

### Links

```swift
struct RecipeList: View {
    let recipes: [Recipe]

    var body: some View {
        NavigationStack {
            List(recipes) { recipe in
                NavigationLink(recipe.name, value: recipe)
            }
            .navigationTitle("Recipes")
            .navigationDestination(for: Recipe.self) { recipe in
                RecipeDetail(recipe: recipe)
            }
        }
    }
}
```

The link does not contain the next screen. It holds a **value**. `navigationDestination(for:)` says once which view belongs to values of this type. So a thousand rows do not build a thousand detail screens. `Recipe` must be `Hashable`.

The title belongs to the content inside the stack, not to the `NavigationStack` itself. Put the modifier on the list. A common mistake is a second `NavigationStack` in the detail view, which gives two navigation bars. One stack for the whole flow is enough.

### The path is data

To move by code, hold the path yourself:

```swift
enum Route: Hashable {
    case recipe(id: Int)
    case cook(id: Int, step: Int)
    case settings
}

struct RootView: View {
    @State private var path: [Route] = []

    var body: some View {
        NavigationStack(path: $path) {
            HomeView(open: { path.append($0) })
                .navigationDestination(for: Route.self) { route in
                    switch route {
                    case .recipe(let id): RecipeScreen(id: id)
                    case .cook(let id, let step): CookScreen(id: id, step: step)
                    case .settings: SettingsScreen()
                    }
                }
        }
    }
}
```

- `path.append(.settings)` opens a screen.
- `path.removeLast()` goes back one step.
- `path.removeAll()` returns to the first screen.
- `path = [.recipe(id: 7), .cook(id: 7, step: 1)]` builds two levels at once.

Put ids into routes and not whole objects. The screen then loads the current data, and the path can be saved as text. If one stack must hold values of different types, use `NavigationPath`, which can mix them.

### Links from outside

A **deep link** opens a certain place in your app from a message or a web page. With a path, this is a small function from a web address to routes.

```swift
import Foundation

enum Place: Equatable {
    case recipe(id: Int)
    case settings
}

func places(for url: URL) -> [Place] {
    let parts = url.pathComponents.filter { $0 != "/" }
    if parts == ["settings"] { return [.settings] }
    if parts.count == 2, parts[0] == "recipes", let id = Int(parts[1]) {
        return [.recipe(id: id)]
    }
    return []
}

let good = places(for: URL(string: "https://example.com/recipes/7")!)
let bad = places(for: URL(string: "https://example.com/recipes/x")!)
print(good == [.recipe(id: 7)], bad.isEmpty)
```

Output:
```text
true true
```

In the app, `.onOpenURL { path = routes(for: $0) }` receives the address. A link comes from outside, so treat it like any other input: check it, and never let it do something dangerous, such as paying, without asking the user. **Universal links** use your real web domain. The domain must publish a small file that names your app, so that no other app can take over your links.

### The bar

```swift
.navigationTitle(recipe.name)
.navigationBarTitleDisplayMode(.inline)
.toolbar {
    ToolbarItem(placement: .primaryAction) {
        Button("Edit", systemImage: "pencil") { isEditing = true }
    }
}
```

Use placements by meaning, such as `.primaryAction`, `.cancellationAction` and `.confirmationAction`, and the system finds the right side. Do not replace the back button with your own. You would lose the swipe from the edge, which many people use all the time.

A screen that wants to close itself uses the environment: `@Environment(\.dismiss) private var dismiss`, and then `dismiss()`. It works for pushed screens and for sheets.

### Larger screens

On a tablet, a wide list with one column looks empty. `NavigationSplitView` shows a list next to the details, and on a phone it turns into a stack:

```swift
NavigationSplitView {
    List(recipes, selection: $selectedID) { Text($0.name) }
} detail: {
    if let selectedID {
        RecipeScreen(id: selectedID)
    } else {
        Text("Choose a recipe")
    }
}
```

### Exercise

A shop has the screens product list, product, checkout and receipt. After the receipt, the button "Done" must return to the list, not to the checkout. Describe the routes and write the code for the button.

### Solution

```swift
enum ShopRoute: Hashable {
    case product(id: Int)
    case checkout(productID: Int)
    case receipt(orderID: Int)
}

struct ReceiptScreen: View {
    let orderID: Int
    @Binding var path: [ShopRoute]

    var body: some View {
        VStack {
            Text("Order \(orderID) is on its way")
            Button("Done") { path.removeAll() }
        }
        .navigationBarBackButtonHidden()
    }
}
```

After payment, the checkout sets `path = [.receipt(orderID: id)]`. That replaces the whole stack, so there is no way back to a paid checkout. Here, hiding the back button is right, because going back makes no sense.

### Key points

- `NavigationLink(value:)` and `navigationDestination(for:)` separate the link from the screen.
- The path is an array of values. Change it to push, pop or jump.
- Use one `NavigationStack` per flow, and put titles on the content inside it.
- Check deep links like any other outside input.

### Questions

Question: Why does NavigationLink take a value instead of a destination view?
Answer: The destination is built only when it is opened, and it is described once per type. The path becomes plain data, so code can open screens, go back to the start, restore a path or handle a deep link.

Question: How do you return to the first screen from deep inside a flow?
Answer: Bind the stack to a path array and call `removeAll()` on it. The screens above the root disappear together.

Question: You see two navigation bars on top of each other. Why?
Answer: A pushed screen contains its own `NavigationStack`. Remove it. One stack at the root of the flow is enough.

Question: Why put ids into routes instead of whole model objects?
Answer: An object in the path is a copy that gets old. With an id, the screen loads the current data. Ids are also small, easy to compare and can be saved or built from a link.

## Sheets, alerts, tabs and menus
Not every screen belongs on the stack. Sometimes you need a short side task, a question, or a few main areas next to each other. This lesson shows each form and when it is the right one.

### Sheets

A **sheet** slides up over the current screen for a task that the user finishes or leaves, such as adding an entry.

```swift
struct NotesView: View {
    @State private var notes: [Note] = []
    @State private var isAdding = false
    @State private var editing: Note?

    var body: some View {
        List(notes) { note in
            Button(note.title) { editing = note }
        }
        .toolbar { Button("Add", systemImage: "plus") { isAdding = true } }
        .sheet(isPresented: $isAdding) {
            NoteEditor(title: "") { notes.append(Note(title: $0)) }
        }
        .sheet(item: $editing) { note in
            NoteEditor(title: note.title) { newTitle in
                guard let index = notes.firstIndex(where: { $0.id == note.id })
                else { return }
                notes[index].title = newTitle
            }
        }
    }
}
```

There are two forms. `isPresented` uses a `Bool`. `item` uses an optional value: the sheet is open while the value is there, and the value is handed to the sheet. When the sheet needs data, use `item`. With a `Bool` and a separate optional, the sheet can open with old or missing data.

A sheet starts a fresh context. If it needs a title and buttons, give it its own `NavigationStack`:

```swift
struct NoteEditor: View {
    @State var title: String
    let onSave: (String) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form { TextField("Title", text: $title) }
                .navigationTitle("Note")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { dismiss() }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Save") {
                            onSave(title)
                            dismiss()
                        }
                        .disabled(title.isEmpty)
                    }
                }
        }
        .interactiveDismissDisabled(!title.isEmpty)
    }
}
```

The editor works on its own copy, so "Cancel" needs no undo. Its state is not private here, because the parent gives the first value on purpose. `.interactiveDismissDisabled` stops a swipe down from throwing away typed text. `.presentationDetents([.medium, .large])` lets a sheet cover only half of the screen.

`.fullScreenCover` covers everything. Use it for a camera or a first start, and always give a way out.

### Alerts and confirmations

```swift
.confirmationDialog("Delete this note?", isPresented: $isAsking) {
    Button("Delete", role: .destructive) { delete() }
} message: {
    Text("You cannot undo this.")
}
.alert("Could not save", isPresented: $hasFailed) {
    Button("Try again") { save() }
    Button("Cancel", role: .cancel) {}
}
```

An **alert** interrupts, so use it for something that the user must know now. A confirmation is for a choice, most often before a delete. Often an undo is better than a question, because people stop reading questions that they see all the time.

Put the words of the action on the button: "Delete" and not "OK".

### Tabs

Tabs are for three to five main areas of the same rank.

```swift
enum AppTab: Hashable { case home, search, profile }

struct MainView: View {
    @State private var tab = AppTab.home

    var body: some View {
        TabView(selection: $tab) {
            Tab("Home", systemImage: "house", value: .home) { HomeStack() }
            Tab("Search", systemImage: "magnifyingglass", value: .search) {
                SearchStack()
            }
            Tab("Profile", systemImage: "person", value: .profile) {
                ProfileStack()
            }
        }
    }
}
```

`Tab` exists since iOS 18. Older code writes the view with `.tabItem { Label(...) }` and `.tag(...)`. Each tab has its own `NavigationStack` inside, so that a user who changes tabs and comes back finds the same place. Never put the `TabView` into a `NavigationStack`.

### Menus

A `Menu` opens a list of actions from a button. `.contextMenu { }` opens one after a long press. Nothing important should be available only there, because many people never find it.

### Which form fits?

| Situation | Use |
|---|---|
| Go deeper into content | push on the stack |
| A short task with an end | sheet |
| Main areas of the app | tabs |
| A dangerous step | confirmation dialog |
| Something failed and needs an answer | alert |
| Something failed in one part | a message in that part |
| Extra actions | menu |

> Only one sheet can be open from a view at a time. To show a second one after the first, close the first and open the next in its `onDismiss`, or open the second from inside the first.

### Exercise

A screen can show three different sheets: filter, help and details of an order with an id. Write it with one state instead of three.

### Solution

```swift
enum ActiveSheet: Identifiable {
    case filter, help
    case order(id: Int)

    var id: String {
        switch self {
        case .filter: "filter"
        case .help: "help"
        case .order(let id): "order-\(id)"
        }
    }
}

struct OrdersView: View {
    @State private var sheet: ActiveSheet?

    var body: some View {
        VStack {
            Button("Filter") { sheet = .filter }
            Button("Order 7") { sheet = .order(id: 7) }
        }
        .sheet(item: $sheet) { sheet in
            switch sheet {
            case .filter: FilterView()
            case .help: HelpView()
            case .order(let id): OrderDetail(id: id)
            }
        }
    }
}
```

With three `Bool` values, two could be true at once. With one optional enum, exactly one sheet or none is open.

### Key points

- Use `.sheet(item:)` when the sheet needs data, and `isPresented` when it does not.
- An editor works on its own copy, so that cancelling is simple.
- Each tab has its own navigation stack.
- One optional enum is better than several flags for sheets.

### Questions

Question: What is the difference between sheet with isPresented and sheet with item?
Answer: `isPresented` opens a sheet for a Bool. `item` opens it when an optional value is set and passes the value in, so the sheet always has the right data. Setting it to nil closes the sheet.

Question: When do you push a screen, and when do you open a sheet?
Answer: Push when the user goes deeper into the same content and will come back. Use a sheet for a separate, short task with a clear end, such as adding or editing something.

Question: A user changes the tab and comes back, and the navigation starts from the beginning. What would you check?
Answer: Whether each tab has its own NavigationStack and whether its path is kept in state that survives. A stack around the TabView, or a path that is reset in `onAppear`, causes this.
