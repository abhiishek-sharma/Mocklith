---
title: The basics
level: basic
---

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

### Key points

- Each modifier wraps the view before it in a new view.

### Questions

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

### Key points

- It needs a Binding when it must change a value that the parent owns, because a Binding is a link to that value.

### Questions

Question: When does a child view need a Binding, and when is a plain constant enough?
Answer: It needs a Binding when it must change a value that the parent owns, because a Binding is a link to that value. If the child only shows the value, a plain constant is simpler and safer.
