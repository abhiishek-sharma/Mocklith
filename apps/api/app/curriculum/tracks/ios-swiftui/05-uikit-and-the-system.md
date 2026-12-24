---
title: UIKit and the system
level: advanced
---

## App life cycle, background work and notifications
A phone is not a computer that runs your program until it is finished. The user presses the home bar, a call comes in, and the system may end your app a minute later without asking. An app that does not expect this loses data.

### The phases of a scene

```swift
@main
struct NotesApp: App {
    @Environment(\.scenePhase) private var phase
    @State private var store = NoteStore()

    var body: some Scene {
        WindowGroup { NoteList().environment(store) }
            .onChange(of: phase) { _, newPhase in
                if newPhase == .background { store.save() }
            }
    }
}
```

| Phase | Meaning | Do |
|---|---|---|
| `.active` | visible and usable | refresh what is old, start timers |
| `.inactive` | visible but not usable, for example during a call or in the app switcher | pause a game |
| `.background` | not visible | save, stop work, free large caches |

After a few seconds in the background, the app is **suspended**: it stays in memory, but no code runs. Later the system may end it to free memory. You get **no message** when that happens to a suspended app. So the move to the background is your last sure chance to save.

If you need a little more time, for example to finish an upload, ask for it with `UIApplication.shared.beginBackgroundTask` and end it as soon as you can. This gives seconds, not minutes.

### Work while the app is closed

iOS decides when background work runs. It looks at the battery, the network and how often the app is used.

- **Background refresh.** You ask for a time not before some date, and the system wakes the app for a short moment when it suits. Good for loading the news before breakfast. Never promise an exact time.
- **Processing tasks.** Longer work, for example cleaning a database at night while the phone is charging.
- **Background downloads.** A `URLSession` with a background configuration hands the transfer to the system. It goes on even if your app is ended, and the app is woken at the end.
- **Special modes.** Playing audio, following the location and calls may run on, but only for apps that really do this. The review checks it.

In SwiftUI, you register a refresh on the scene:

```swift
WindowGroup { RootView() }
    .backgroundTask(.appRefresh("com.example.refresh")) {
        await scheduleNextRefresh()
        await feed.reload()
    }
```

The identifier must also be listed in the `Info.plist`. Ask for the next run at the beginning, because each request is good for only one.

### Local and push notifications

A **local notification** is planned by the app itself. A **push notification** comes from your server through Apple's push service.

```swift
import UserNotifications

func remind(title: String, at parts: DateComponents) async throws {
    let center = UNUserNotificationCenter.current()
    guard try await center.requestAuthorization(options: [.alert, .sound])
    else { return }

    let content = UNMutableNotificationContent()
    content.title = title
    content.sound = .default
    let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
    let request = UNNotificationRequest(
        identifier: "reminder-\(title)", content: content, trigger: trigger
    )
    try await center.add(request)
}
```

The user is asked only **once**. After a no, only the system settings can change it. So do not ask at the first start. Ask when the user has just done something for which a reminder makes sense, and say why.

For push, the app registers and receives a **device token**. You send it to your server, and the server uses it as the address. The token can change, so send it at each start. Push messages are not guaranteed to arrive. Treat them as a hint: the app loads the real data itself. Do not put private content into the text, since it shows on the locked screen.

### Permissions

Camera, photos, location, contacts and microphone need a permission and a reason in the `Info.plist`, for example `NSCameraUsageDescription`. Without the reason, the app stops at the moment it asks. Always handle the no: show what still works, and offer a button that opens the settings. Often you need no permission at all. The system photo picker, `PhotosPicker`, gives you only the pictures that the user chooses.

### Widgets and other extensions

A widget is not a small running app. It is a separate program that gives the system a list of snapshots with times, a **timeline**. It cannot reach the data of the app unless both share an **app group**, a common folder. The same holds for share extensions and similar parts.

### Exercise

A timer app counts down 10 minutes. The user starts it, locks the phone and comes back after 12 minutes. The app shows 7 minutes left. Explain it, and describe a right design.

### Solution

The app counted seconds with a timer. While it was suspended, no code ran, so the count stood still. A right design stores the **end time** when the user presses start. The screen shows the difference between the end time and now, and it is right after any pause, even after a restart if the end time is saved. For the sound at the end, plan a local notification for that moment, because the app itself is asleep. Remove the notification if the user stops the timer.

### Key points

- Save when the scene goes to the background, because a suspended app can be ended without a message.
- The system decides when background work runs, so never rely on an exact time.
- Ask for permissions at a moment that explains them, and handle the no.
- Store points in time instead of counting seconds.

### Questions

Question: Your app loses data now and then when users switch to another app. What is wrong?
Answer: It probably saves only at the end or on a button. A suspended app can be ended without any call to your code. Save when the scene phase becomes background, and after important changes.

Question: Can an iOS app run code every five minutes in the background?
Answer: Not in general. Background refresh is a request, and the system chooses the time by battery, network and use. For content that must be current, use a push from the server or load when the app opens.

Question: What is a device token?
Answer: The address of one app on one device for push notifications. The app gets it from the system and sends it to your server. It can change, so the app should send it again at each start.

## UIKit basics: view controllers and Auto Layout
Most apps that are older than a few years are built with UIKit, and many new ones still use parts of it. SwiftUI itself uses it for some controls. So a job as an iOS developer nearly always needs both. This lesson gives you enough to read and change UIKit code.

### Objects instead of descriptions

In UIKit, a view is an object that lives as long as the screen. You create it once and change its properties. Nothing updates by itself.

```swift
import UIKit

final class ProfileViewController: UIViewController {
    private let nameLabel = UILabel()
    private let button = UIButton(configuration: .filled())
    private let service: any ProfileService

    init(service: any ProfileService) {
        self.service = service
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        nameLabel.font = .preferredFont(forTextStyle: .title1)
        nameLabel.adjustsFontForContentSizeCategory = true
        button.setTitle("Reload", for: .normal)
        button.addAction(UIAction { [weak self] _ in self?.reload() },
                         for: .touchUpInside)
        layoutViews()
    }

    private func reload() {
        Task { [weak self, service] in
            let name = (try? await service.name()) ?? "Unknown"
            self?.nameLabel.text = name
        }
    }
}
```

A **view controller** manages one screen. The initializer with `coder` belongs to screens that are drawn in a **storyboard**, a visual file. Teams that write their screens in code mark it as not used.

If you forget `nameLabel.text = name`, the screen shows old data. This kind of bug is what SwiftUI removes.

### The life of a view controller

| Method | Called | Use it for |
|---|---|---|
| `viewDidLoad` | once, when the view was created | build the screen |
| `viewWillAppear` | each time before it shows | refresh, hide or show bars |
| `viewIsAppearing` | each time, when sizes are known | work that needs the real size |
| `viewDidAppear` | each time, after the movement | start animations, count a visit |
| `viewDidLayoutSubviews` | after each layout, often | small changes that depend on sizes |
| `viewWillDisappear` | before it leaves | stop editing |
| `viewDidDisappear` | after it left | stop timers and video |

In `viewDidLoad`, the size of the view is not final yet. Always call `super` in these methods.

### Auto Layout

**Auto Layout** places views with rules, called **constraints**, between their edges:

```swift
extension ProfileViewController {
    func layoutViews() {
        let stack = UIStackView(arrangedSubviews: [nameLabel, button])
        stack.axis = .vertical
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        let guide = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: guide.topAnchor, constant: 24),
            stack.leadingAnchor.constraint(
                equalTo: guide.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(
                equalTo: guide.trailingAnchor, constant: -20),
        ])
    }
}
```

Three steps are always the same: turn off `translatesAutoresizingMaskIntoConstraints`, add the view to its parent, then activate the constraints. In the wrong order, the app stops, because the two views have no common parent.

For each view, the system must find a position and a size in both directions. A label knows its own size from its text, its **intrinsic content size**, so here no height is needed. Too few rules give a view at a random place. Rules that contradict each other print "Unable to simultaneously satisfy constraints", and one rule is dropped. The message lists all rules involved. Give important views an `accessibilityIdentifier`, so that you can recognize them there.

When space is short, two priorities decide. **Content hugging** says how strongly a view refuses to grow. **Compression resistance** says how strongly it refuses to shrink. If a long name pushes the price out of a row, give the price a higher compression resistance.

`UIStackView` works like a stack in SwiftUI and saves most constraints.

### Moving between screens

```swift
navigationController?.pushViewController(DetailViewController(), animated: true)

let editor = UINavigationController(rootViewController: EditorViewController())
present(editor, animated: true)
```

The first pushes onto a stack, the second opens a sheet. Data goes forward through the initializer. Back it goes through a closure or a **delegate**: a protocol that the first screen adopts. The reference to a delegate must be `weak`, or the two objects keep each other alive.

Larger apps move this code into **coordinators**, objects that know the order of the screens, so that a screen does not create its successor.

### Exercise

A view controller starts a video in `viewDidLoad` and never stops it. Describe the bugs that the user notices, and give the right places for start and stop.

### Solution

`viewDidLoad` runs once and before the screen is visible, so the sound may begin during the opening movement. When another screen is pushed on top, this one still exists, and the video goes on playing unseen. When the user comes back, `viewDidLoad` does not run again, so nothing restarts. Start in `viewDidAppear` and pause in `viewDidDisappear`. The app moving to the background is a separate event, so also react to `UIApplication.didEnterBackgroundNotification` or the matching scene method.

### Key points

- In UIKit, you create view objects once and change them by hand.
- `viewDidLoad` runs once, and the appear methods run each time the screen shows.
- Auto Layout needs a clear position and size for each view, and conflicts are printed in the console.
- Hugging and compression priorities decide who grows and who shrinks.

### Questions

Question: What is the difference between viewDidLoad and viewWillAppear?
Answer: `viewDidLoad` is called once after the view is created, so it is the place to build the screen. `viewWillAppear` is called every time the screen is about to show, also when the user comes back, so it is the place to refresh.

Question: What does the message about constraints that cannot be satisfied at the same time mean?
Answer: Two or more rules contradict each other, such as a fixed width and equal margins on a small screen. The system drops one rule. Read the list, find the wrong one, and remove it or lower its priority.

Question: What are content hugging and compression resistance?
Answer: Hugging is the resistance of a view against becoming larger than its content. Compression resistance is the resistance against becoming smaller. They decide which of two neighbors gives way.

Question: Why must a delegate be a weak reference?
Answer: The owner of an object is often its delegate. A strong reference back would form a cycle, and neither object would be freed.

## Fast UIKit lists and joining both worlds
Two things come up in nearly every interview for an app with older code: how a long list stays fast, and how SwiftUI and UIKit live in one project. Both have a clear answer.

### Cells are reused

A table with 10,000 rows does not create 10,000 row views. It creates as many as fit on the screen, plus a few. When a row leaves at the top, its **cell** is filled with new content and used again at the bottom.

```swift
final class NamesViewController: UIViewController {
    enum Section { case main }

    private var people: [Person.ID: Person] = [:]
    private var source: UICollectionViewDiffableDataSource<Section, Person.ID>!

    override func viewDidLoad() {
        super.viewDidLoad()
        let layout = UICollectionViewCompositionalLayout.list(
            using: .init(appearance: .insetGrouped)
        )
        let list = UICollectionView(
            frame: view.bounds, collectionViewLayout: layout
        )
        list.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(list)

        let cell = UICollectionView.CellRegistration<
            UICollectionViewListCell, Person.ID
        > { [weak self] cell, _, id in
            var content = cell.defaultContentConfiguration()
            content.text = self?.people[id]?.name
            cell.contentConfiguration = content
        }
        source = .init(collectionView: list) { list, path, id in
            list.dequeueConfiguredReusableCell(using: cell, for: path, item: id)
        }
    }

    func show(_ newPeople: [Person]) {
        people = Dictionary(uniqueKeysWithValues: newPeople.map { ($0.id, $0) })
        var snapshot = NSDiffableDataSourceSnapshot<Section, Person.ID>()
        snapshot.appendSections([.main])
        snapshot.appendItems(newPeople.map(\.id))
        source.apply(snapshot, animatingDifferences: true)
    }
}
```

This is the modern form. A **diffable data source** gets a full list of ids, compares it with the last one and animates the difference. If only the content of a row has changed, call `snapshot.reconfigureItems([id])`.

In older code you find `UITableView` with two methods, `numberOfRowsInSection` and `cellForRowAt`, and calls such as `insertRows(at:)`. If the calls and the real number of rows do not match, the app stops with "invalid number of rows". The diffable source removed this class of crash.

### The reuse bug

You scroll fast, and rows show the wrong picture for a moment. The cell started a download for row 3, was reused for row 20, and then the picture of row 3 arrived. The fix has two parts:

```swift
final class PhotoCell: UICollectionViewCell {
    private let imageView = UIImageView()
    private var task: Task<Void, Never>?

    override func prepareForReuse() {
        super.prepareForReuse()
        task?.cancel()
        imageView.image = nil
    }

    func show(_ url: URL, loader: ImageLoader) {
        task = Task { [weak self] in
            let image = await loader.image(for: url)
            guard !Task.isCancelled else { return }
            self?.imageView.image = image
        }
    }
}
```

`prepareForReuse` cancels the old work and removes the old picture. The check after the `await` stops an answer that comes too late. The same thought applies to every cell property: if you set a color in one case, set it back in the others.

### SwiftUI inside UIKit

Wrap a SwiftUI view in a `UIHostingController`, which is a normal view controller:

```swift
let screen = UIHostingController(rootView: SettingsView(model: model))
navigationController?.pushViewController(screen, animated: true)
```

For one part of a screen, add the hosting controller as a child: `addChild`, `addSubview` with constraints, and `didMove(toParent:)`. For cells there is a short way: `cell.contentConfiguration = UIHostingConfiguration { PersonRow(person: person) }`.

This is how most teams move an old app: new screens in SwiftUI, old ones stay until there is a reason to touch them.

### UIKit inside SwiftUI

Use this for a view that SwiftUI lacks or that you already own.

```swift
struct SearchBar: UIViewRepresentable {
    @Binding var text: String

    func makeUIView(context: Context) -> UISearchBar {
        let bar = UISearchBar()
        bar.delegate = context.coordinator
        return bar
    }

    func updateUIView(_ bar: UISearchBar, context: Context) {
        context.coordinator.parent = self
        if bar.text != text { bar.text = text }
    }

    func makeCoordinator() -> Coordinator { Coordinator(parent: self) }

    final class Coordinator: NSObject, UISearchBarDelegate {
        var parent: SearchBar
        init(parent: SearchBar) { self.parent = parent }

        func searchBar(_ searchBar: UISearchBar, textDidChange text: String) {
            parent.text = text
        }
    }
}
```

- `makeUIView` runs once and creates the object.
- `updateUIView` runs whenever the SwiftUI state changes. It writes the state into the object. It can run often, so change only what is different.
- The **coordinator** is an object that receives delegate calls and passes them back through the binding. A struct cannot be a delegate, because it does not stay alive.

Data flows down through `updateUIView` and up through the coordinator. For a whole screen, such as the mail window, use `UIViewControllerRepresentable`, which works the same way.

> If `updateUIView` always writes the text back, the cursor jumps while the user types. The comparison before the assignment prevents that.

### Old patterns you should recognize

**Combine** is a library for streams of values. `model.$text.debounce(...).sink { ... }.store(in: &cancellables)` waits for a pause in typing and then runs the closure. A subscription ends when its token is freed, so the tokens are kept in a set. New code often uses async sequences instead. **Objective-C** files are connected through a bridging header. **Notifications** through `NotificationCenter` tell many listeners about an event without knowing them.

### Exercise

You wrap a map from UIKit. Each time the user types into an unrelated text field, the map jumps back to its start position. Why?

### Solution

The text field changes a state of the parent, so the parent's body runs, and `updateUIView` of the map runs as well. It probably sets the region on each call: `map.setRegion(startRegion, animated: false)`. Set the first region in `makeUIView`, which runs only once. In `updateUIView`, change the region only if the bound value differs from what the map shows. `updateUIView` must always be safe to run again without a visible effect when nothing changed.

### Key points

- Lists reuse cells, so reset the content and cancel old work in `prepareForReuse`.
- Diffable data sources take a list of ids and work out inserts and deletes.
- `UIHostingController` puts SwiftUI into UIKit, and `UIViewRepresentable` puts UIKit into SwiftUI.
- The coordinator receives delegate calls, and `updateUIView` must be safe to run many times.

### Questions

Question: Why do images flicker or appear in the wrong cell while scrolling fast?
Answer: Cells are reused. An old download finishes after the cell already shows another row. Cancel the task and clear the picture in `prepareForReuse`, and check for cancellation before you set the picture.

Question: What is the coordinator in UIViewRepresentable for?
Answer: It is an object that lives as long as the wrapped view and can be its delegate or target. It passes events back to SwiftUI through bindings, which a struct cannot do because it is created again and again.

Question: How would you bring SwiftUI into a large UIKit app?
Answer: Screen by screen. New screens are written in SwiftUI and shown with a hosting controller, while models and services are shared by both. Old screens are changed only when they need work anyway.

Question: What advantage does a diffable data source have over insertRows and deleteRows?
Answer: You give it the complete new state, and it calculates the changes. The number of rows can no longer disagree with your updates, which used to be a common crash.
