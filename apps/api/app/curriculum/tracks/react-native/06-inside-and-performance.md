---
title: How it works inside, native code and speed
level: advanced
---

## How React Native works inside
Many interview questions and many performance problems lead to the same point: how does JavaScript, which runs in its own engine, control native views? The answer changed with the **New Architecture**, so you should know both the old and the new way.

### The threads

| Thread | Does |
|---|---|
| UI thread (main) | draws, handles touches, runs native views |
| JavaScript thread | runs React and your code |
| background threads | layout, network, decoding of pictures, native modules |

While the JavaScript thread is busy, native scrolling and native animations go on, but no tap is answered and no new row appears. While the UI thread is busy, everything stops.

### The old way: the bridge

Earlier versions had a **bridge** between the two worlds. Every call became a message in JSON, was put into a queue and was handled later on the other side.

- Nothing could be read at once. Even the size of a view came through a callback, later.
- Large data was turned into text and back.
- When many messages came together, such as during scrolling, the queue was full and the app felt slow.
- All native modules were loaded at the start, whether they were used or not.

### The New Architecture

It has been the default since version 0.76, and the newest versions no longer contain the old way. It has four parts.

**JSI**, the JavaScript Interface, is a thin layer in C++. JavaScript can hold a reference to a native object and call its methods directly, without JSON and without a queue.

**Turbo Modules** are native modules on top of JSI. They are loaded when they are first used, which makes the start faster. A call can also be synchronous.

**Fabric** is the renderer. It keeps the tree of views in C++, which both platforms share. It can measure and show in the same step, and it supports the features of modern React, such as transitions.

**Codegen** reads the types that you write in TypeScript and creates the native interface from them. A wrong type is then found while building and not on the phone of a user.

### From setState to the screen

1. `setState` schedules a render. React calls your components on the JavaScript thread.
2. For each native element, Fabric creates a node in the **shadow tree**. This tree is immutable; a change makes a new one that shares the unchanged parts.
3. **Yoga**, a layout engine in C++, calculates place and size with flexbox.
4. The new tree is compared with the one on the screen. The result is a list of changes: create this view, change that text.
5. The UI thread applies all changes together.

Steps 2 to 4 are the commit. Because the layout is known then, `useLayoutEffect` can measure and correct before the user sees anything:

```tsx
export function Tooltip({ target, text }: TooltipProps) {
  const ref = useRef<View>(null);
  const [top, setTop] = useState(0);

  useLayoutEffect(() => {
    ref.current?.measureInWindow((_x, _y, _width, height) => {
      setTop(target.y - height - 8);
    });
  }, [target.y, text]);

  return (
    <View ref={ref} style={{ position: 'absolute', top }}>
      <Text>{text}</Text>
    </View>
  );
}
```

With the old bridge, the answer came later, and the tooltip appeared first in the wrong place and then jumped.

Views that only group others and draw nothing are removed by Fabric. This is called **view flattening** and saves memory. If native code must find such a view, `collapsable={false}` keeps it.

### Hermes

Hermes is the JavaScript engine. While the release is built, it compiles your code to **bytecode**, so the phone does not have to read and translate text at the start. It is made for a fast start and low memory. It does not compile hot code to machine code while running, as the engines of browsers do. So long calculations are slower than in a browser. Move them to native code or do less.

### What this means for you

- Direct calls are cheap but not free. A slow synchronous native call blocks JavaScript.
- Libraries must support the New Architecture. Check this before an upgrade. The directory of React Native libraries and `expo-doctor` tell you.
- Not everything got faster by itself. Too many renders and heavy rows cost as much as before.

### Exercise

A screen loads 8 MB of JSON. While it is parsed, a spinner made with `ActivityIndicator` keeps turning, scrolling works, but a button does not react. Explain each of the three.

### Solution

`JSON.parse` runs on the JavaScript thread and blocks it until it is done. The spinner is a native view that is animated by the system on the UI thread, so it goes on. Scrolling is native as well, though a long list would show empty rows. The touch on the button is noticed by the UI thread, but `onPress` is a JavaScript function and has to wait. Repair: ask the server for less, load in pages, or parse in a native module or on another JavaScript runtime. `setTimeout` does not help, because the same thread would only be blocked later.

### Key points

- React runs on the JavaScript thread, and drawing and touch run on the UI thread.
- The old bridge sent JSON messages in a queue; JSI lets JavaScript call native objects directly.
- Turbo Modules load on first use, Fabric renders, Yoga does the layout, and Codegen creates types.
- Hermes runs bytecode made during the build, so apps start faster.
- A blocked JavaScript thread does not stop native scrolling, but it stops your handlers.

### Questions

Question: What was the main weakness of the old bridge, and what replaced it?
Answer: Every call was turned into a message and sent asynchronously, so there were no direct answers and large traffic caused delays. JSI replaced it and lets JavaScript call native objects directly.

Question: What are Fabric and Turbo Modules?
Answer: Fabric is the new renderer. It keeps the view tree in C++, can lay out synchronously and works with modern React features. Turbo Modules are native modules that JavaScript calls directly through JSI and that are loaded only when they are first used.

Question: Why does scrolling go on while JavaScript is blocked?
Answer: A scroll view is a native view, and the UI thread moves it. But new rows of a list are created by JavaScript, so blank areas can appear, and taps are answered only when the JavaScript thread is free.

Question: What does Hermes do for the start of an app?
Answer: The JavaScript is compiled to bytecode while the app is built. The phone loads this directly and does not have to parse and translate source text first. This saves time and memory at the start.

## Write a native module
Now and then no package does what you need: a sensor of a partner, a company SDK, a function of a new system version. Then you write a small piece of Swift and Kotlin yourself. It is less difficult than it sounds, and it is a frequent topic for senior roles.

### Choose the way

| Way | Languages | Good for |
|---|---|---|
| Expo Modules API | Swift, Kotlin | most cases, short code |
| Turbo Module with Codegen | Objective-C++ and Swift, Kotlin | libraries without Expo |
| C++ module | C++ | shared, fast code for both platforms |

Both first ways use JSI below. Before you write anything, look for an existing package that is well cared for. Native code must be maintained with each system version.

### A module with the Expo Modules API

```bash
npx create-expo-module@latest --local battery-info
```

This creates `modules/battery-info` in your project, with one file for each platform. A module describes itself in a small language:

```kotlin
package expo.modules.batteryinfo

import android.content.Context
import android.os.BatteryManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BatteryInfoModule : Module() {
  private val manager: BatteryManager
    get() {
      val context = appContext.reactContext
        ?: throw Exceptions.ReactContextLost()
      return context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
    }

  override fun definition() = ModuleDefinition {
    Name("BatteryInfo")

    AsyncFunction("getLevel") {
      manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
    }
  }
}
```

```swift
import ExpoModulesCore
import UIKit

public class BatteryInfoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BatteryInfo")

    AsyncFunction("getLevel") { () -> Int in
      UIDevice.current.isBatteryMonitoringEnabled = true
      return Int(UIDevice.current.batteryLevel * 100)
    }.runOnQueue(.main)
  }
}
```

Both sides must offer exactly the same interface. Reading the level on Android would be fast enough for a synchronous `Function`. But on iOS, `UIDevice` should be used on the main thread, so the answer has to come later. If one side returned a number and the other a promise, the app would break on one platform. So `getLevel` is an `AsyncFunction` on both.

| Element | Meaning |
|---|---|
| `Name` | the name under which JavaScript finds the module |
| `Function` | synchronous; JavaScript waits, so it must be fast |
| `AsyncFunction` | returns a promise and runs on another thread |
| `Events` | names of events that are sent to JavaScript |
| `OnStartObserving`, `OnStopObserving` | start and stop work when listeners come and go |
| `View` | a native view with `Prop` entries |

### The TypeScript side

```typescript
import { NativeModule, requireNativeModule } from 'expo';

type BatteryEvents = {
  onLevelChange: (event: { level: number }) => void;
};

declare class BatteryInfoModule extends NativeModule<BatteryEvents> {
  getLevel(): Promise<number>;
}

const Native = requireNativeModule<BatteryInfoModule>('BatteryInfo');

export async function getBatteryLevel(): Promise<number | null> {
  const level = await Native.getLevel();
  return level >= 0 ? level : null;
}

export const onBatteryChange = (listener: (level: number) => void) =>
  Native.addListener('onLevelChange', (event) => listener(event.level));
```

This wrapper is the only file that the app imports. It hides differences: iOS gives a negative number in the simulator, where no battery exists, and the wrapper turns it into null. The rest of the app never sees the native names.

Send events from native code with `sendEvent("onLevelChange", mapOf("level" to level))`. Start the system listener in `OnStartObserving` and remove it in `OnStopObserving`, so that no work is done when nobody listens.

### The same idea as a Turbo Module

Without Expo, you write a **spec** in TypeScript, and Codegen creates the native interface.

```typescript
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  getLevel(): Promise<number>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('BatteryInfo');
```

The file name must begin with `Native`, for example `NativeBatteryInfo.ts`, so that Codegen finds it. The native classes then implement the generated interface. If a method is missing on one platform, the build fails there, which is the great advantage.

### Rules for good native code

- **Threads.** Change views only on the main thread. Do slow work in an `AsyncFunction`, never in a synchronous one.
- **Errors.** Throw an exception with a clear code. JavaScript gets a rejected promise. A native crash instead closes the app.
- **Little data.** Pass a file address and not the bytes of a photo.
- **Lifetime.** Release listeners and players when the module or view is destroyed.
- **Build.** After each change of native code, compile the app again. Fast Refresh does not know Swift or Kotlin.

Tests in Jest need a mock for the module, because there is no native code. Keep the logic in TypeScript, and keep the native part thin.

### Exercise

You need a function that calculates a checksum of a file of 500 MB. Decide: synchronous or not, what is passed, what is returned, and how the user can see progress.

### Solution

An `AsyncFunction`, because the work takes seconds and must not block JavaScript. Pass the address of the file as text; reading 500 MB into JavaScript would use up the memory. The native code reads the file in small parts and adds each to the checksum. Return the result as a hexadecimal text. For the progress, send an event with a number between 0 and 1, but not for each part: about ten times per second is enough. Add a function `cancel(id)`, because the user may leave the screen.

### Key points

- Look for a good package first, because native code must be maintained.
- The Expo Modules API describes functions, events and views in Swift and Kotlin.
- Synchronous functions block JavaScript, so slow work must be asynchronous.
- Hide the module behind one TypeScript file that treats both platforms alike.
- Every change of native code needs a new build.

### Questions

Question: When would you write a native module?
Answer: When the app needs a function of the system or an SDK for which no good package exists, or when heavy work is too slow in JavaScript. I first compare the cost of maintaining two native versions with changing the requirement.

Question: What is the danger of a synchronous native function?
Answer: The JavaScript thread waits until it returns. If it reads a file or waits for the network, the app does not react. Only very fast reads of values should be synchronous.

Question: What does Codegen do for a Turbo Module?
Answer: It reads the TypeScript spec and creates native interfaces for both platforms. If a method or a type does not fit, the build fails, so errors are found before the app runs.

Question: How do events get from native code to JavaScript?
Answer: The module declares the names of its events and sends them with data. JavaScript adds a listener and removes it later. The module should start its work when the first listener comes and stop it with the last.

## Fast screens and long lists
"The app feels slow" is not yet a problem that you can repair. You must know where the time goes. This lesson gives a method first and then the typical causes in screens and lists.

### Measure first, in a release build

A development build is much slower than a release: more checks, no bytecode, extra messages. Always confirm a problem in a release build on a real, cheap phone.

| Question | Tool |
|---|---|
| Which thread is late? | the performance monitor in the developer menu |
| What rendered, and why? | the Profiler in React Native DevTools |
| Which function takes long? | the performance or CPU profile in DevTools |
| What does the UI thread do? | Xcode Instruments, the profiler of Android Studio, Perfetto |

The monitor shows two frame rates. If the **JS** rate falls, look at renders and heavy functions. If the **UI** rate falls, look at large pictures, shadows, blur and too many views.

### Too many renders

A component renders when its state changes, when a context that it reads changes, or when its parent renders. Most of these renders are cheap. They become a problem when a large part of the tree renders for each letter that is typed.

1. **Move state down.** If only the search field needs the text of each letter, keep it there and pass on the finished query.
2. **Read less.** Use a store with selectors rather than a large context.
3. **Skip with `memo`.** A component in `memo` renders only when a prop has changed. This works only if the props are stable. A new object, array or function in the parent breaks it.

```tsx
const ItemRow = memo(function ItemRow({ item, onToggle }: ItemRowProps) {
  return (
    <Pressable onPress={() => onToggle(item.id)}>
      <Text>{item.name}</Text>
    </Pressable>
  );
});

export function ItemList({ items }: { items: Item[] }) {
  const toggle = useCallback((id: string) => toggleItem(id), []);
  const renderItem = useCallback(
    ({ item }: { item: Item }) => <ItemRow item={item} onToggle={toggle} />,
    [toggle],
  );
  return <FlatList data={items} renderItem={renderItem} keyExtractor={getId} />;
}
```

The row gets one stable function and calls it with its id. With `onToggle={() => toggleItem(item.id)}`, each row would get a new function every time.

The **React Compiler** adds this kind of memory automatically while building. New Expo projects can use it. Then you write less `memo` and `useCallback` by hand. It does not repair state that lives too high or data that changes in place.

### Make a list fast

A list has a simple goal: create a row faster than the user scrolls to it. Work through these points in order.

- **Simple rows.** Fewer nested views, no heavy calculation, no date formatting for each render. Prepare the texts once when the data arrives.
- **Small pictures.** Ask the server for the size that you show. A photo of 3000 pixels in a box of 56 costs memory and time.
- **Stable data.** Rows skip only if `item` is the same object as before. Do not build all items new when one has changed.
- **`getItemLayout`** if all rows have the same height. The list does not have to measure, and jumping to a row works at once.

```tsx
const ROW_HEIGHT = 64;

<FlatList
  data={items}
  renderItem={renderItem}
  keyExtractor={getId}
  getItemLayout={(_data, index) => ({
    length: ROW_HEIGHT,
    offset: ROW_HEIGHT * index,
    index,
  })}
  initialNumToRender={12}
  windowSize={7}
  maxToRenderPerBatch={8}
/>
```

`windowSize` is the area that is kept, measured in screens: 7 means three above and three below. A larger value shows fewer blank areas and uses more memory. A row height that is wrong in `getItemLayout` makes the list jump, and large system fonts change heights, so be careful.

If this is not enough, use **FlashList**. It takes a row that left the screen and fills it with new data, which is cheaper than creating views. Give it `getItemType` when rows look different, and do not put a `key` inside the rows, because that would prevent the reuse.

### Slow taps and transitions

If a screen opens late, the first render is too heavy. Show the frame at once and the heavy part a moment later. `startTransition` marks an update as less urgent, so typing stays fluid while a large list is filtered:

```tsx
const [text, setText] = useState('');
const deferred = useDeferredValue(text);
const visible = useMemo(() => filterItems(items, deferred), [items, deferred]);
```

The field shows each letter at once. The list follows when there is time, and React can stop a filter render for an old letter.

### Exercise

A list of 2,000 items has a search field above it. Each letter takes 300 ms to appear. The parent holds `text`, calculates `items.filter(...)` with a date formatter for each item, and renders rows with `onPress={() => open(item)}`. Give a plan in the right order.

### Solution

1. Measure in a release build and look at the Profiler, to know the start value.
2. Format the dates once when the data arrives, and store the text in the item. Creating a formatter 2,000 times per letter is probably the largest part.
3. Use `useDeferredValue` for the filter and `useMemo` for its result, so that the field is not blocked.
4. Wrap the row in `memo` and pass a stable `onOpen(id)`.
5. Measure again. Only if it is still slow, move the search into SQLite or change to FlashList.

### Key points

- Measure in a release build on a real phone, and find the thread that is late.
- Move state down and keep props stable before you reach for `memo` everywhere.
- Rows must be simple, with small pictures and prepared texts.
- `getItemLayout` saves measuring when all rows have the same height.
- `useDeferredValue` keeps typing fluid while heavy content follows.

### Questions

Question: How do you find out why an app feels slow?
Answer: I test a release build and look at the frame rates of the two threads. A low JavaScript rate points to renders or heavy code, and I use the Profiler. A low UI rate points to pictures, shadows or too many views, and I use native tools.

Question: You wrapped a row in memo, but it still renders every time. Why?
Answer: At least one prop is new on each render, usually an inline function, an object or a style array. Pass stable functions and primitive values, and make sure that unchanged items keep the same object.

Question: What does windowSize of a FlatList do?
Answer: It sets how much content is kept around the visible part, measured in screens. A higher value gives fewer blank areas while scrolling fast, but it needs more memory and more work at the start.

Question: What is the difference between FlatList and FlashList?
Answer: FlatList creates rows near the screen and removes those far away. FlashList reuses the views of rows that left the screen for new items, which is cheaper. Local state in a row must then be reset for a new item.

## App start, memory and size
Users decide in seconds. An app that starts slowly, is ended by the system or takes too much space is removed. These three belong together, because they share many causes.

### What happens at the start

1. The system creates the process and loads the native code.
2. React Native starts Hermes and loads the bundle.
3. The code at the top level of all imported files runs.
4. The first screen renders and is laid out.
5. Data arrives, and the screen becomes useful.

Measure the time until the first screen is **useful**, not until the logo appears. Test a **cold start**: end the app completely first. Performance marks or a package such as `react-native-performance` show the parts. Watch real users with a monitoring service, because their phones are slower than yours.

### Make it shorter

- **Do less at the top level.** Reading storage, creating large objects and starting services at import time all delay the first picture. Move them into functions that run later.
- **Load screens on demand.** With the option `inlineRequires` in the Metro config, a module is loaded when it is first used. For a single heavy screen, `React.lazy` does the same. Files that only import and pass on everything, so-called barrel files, reduce this effect.
- **Show saved data.** Read the last list from SQLite or MMKV, and refresh it behind the scenes. Never wait for the network before the first screen.
- **Start services late.** Analytics can wait until the first screen is there. Crash reporting should start early.
- **Hide the splash screen at the right moment**, when the first screen has content, not after a fixed time.

```tsx
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Body: require('../assets/body.ttf') });
  const session = useStoredSession();
  const ready = fontsLoaded && session.status !== 'loading';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  return ready ? <Stack /> : null;
}
```

If `ready` could stay false after an error, the app would hang on the splash screen forever. Make sure that each part also becomes ready when it fails.

### Memory

The system ends apps that use too much memory, without an error in JavaScript. Two groups of causes exist.

**Pictures.** In memory, a picture needs width times height times 4 bytes. One photo of 4000 by 3000 pixels takes 48 MB. Load small versions, and set a fixed size.

```typescript
const megabytes = (width: number, height: number) =>
  Math.round((width * height * 4) / 1_000_000);

console.log(megabytes(4000, 3000), megabytes(400, 300));
```

Output:
```text
48 0
```

The small version needs about half a megabyte, one hundredth of the large one.

**Leaks in JavaScript.** An object stays in memory while something can reach it. Typical holders are timers and listeners without cleanup, a global array or map that only grows, and screens that were pushed on the stack again and again. To find a leak, open and close the screen ten times and compare two heap snapshots in DevTools. Objects that grew by ten are suspicious.

### Size

The user downloads the app, often over a mobile network.

| Part | What helps |
|---|---|
| native libraries | remove packages that you do not use; app bundles deliver only the code for the phone |
| JavaScript | look for large packages, import only parts, replace heavy date libraries |
| pictures | WebP or vector icons, no unused files |
| fonts | only the weights that you use |

To see what fills the JavaScript bundle, run Expo Atlas:

```bash
EXPO_ATLAS=true npx expo export --platform android
npx expo-atlas .expo/atlas.jsonl
```

On Android, R8 removes unused Java and Kotlin code in release builds; with Expo you switch it on through the plugin `expo-build-properties`. Look at the size report of the store, because it shows what users really download. A size check in the CI system stops slow growth: it fails when the bundle grows by more than a set limit.

### Budgets

Agree on numbers with the team, for example: cold start below 2 seconds on a cheap phone, no list with blank areas at normal speed, app below 40 MB of download. Without numbers, each release gets a little slower, and nobody notices.

### Exercise

A cold start takes 5 seconds. You find: at import time the app reads 3 MB of translations and sets up analytics; the first screen waits for `/me` and `/items`; all 60 screens are imported in one file. Order your steps.

### Solution

1. Show the first screen from saved data and send both requests behind it. This removes the wait for the network, probably the largest part.
2. Load only the translations of the chosen language, and read them when they are needed.
3. Start analytics after the first screen has appeared.
4. Remove the file that imports all screens, so that each one is loaded at its first use.

Measure after each step in a release build. Then set a budget, so that the start does not get slow again.

### Key points

- Measure a cold start until the first useful screen, on a slow phone.
- Avoid work at import time, and never wait for the network before the first screen.
- Pictures need width times height times 4 bytes, whatever the file size is.
- Leaks come from timers, listeners and growing global objects.
- Check the size of the bundle, and set budgets.

### Questions

Question: How do you shorten the start of a React Native app?
Answer: I measure the parts first. Then I remove work at import time, load modules and screens when they are used, show saved data and refresh later, and start services such as analytics after the first screen. Hermes bytecode in the release already saves the parsing.

Question: The app is ended by the system on a screen with many photos, and there is no JavaScript error. Why?
Answer: Decoded pictures fill the memory, because each pixel takes four bytes. The system ends the process when the limit is reached. Load smaller versions, set fixed sizes and use a list that removes rows outside the screen.

Question: How do you find a memory leak in JavaScript?
Answer: I repeat the suspicious action several times and compare heap snapshots before and after. Objects that grow with each repeat are the leak, and the path to them shows who holds them, often a listener or a timer without cleanup.

Question: What is a performance budget?
Answer: A number that the team agrees on, such as two seconds for a cold start or a largest bundle size. The build or the monitoring checks it, so small steps in the wrong direction are noticed early.
