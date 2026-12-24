---
title: Device features and motion
level: intermediate
---

## Permissions, camera and location
A phone knows where it is, sees through its camera and holds private photos. The system protects these with **permissions**. An app that asks badly is refused, and an app that does not explain itself is not accepted by the stores.

### How permissions work

1. You declare in the app config what the app may ask for, with a reason.
2. When the user needs the function, your code asks.
3. The system shows its dialog and remembers the answer.

| Answer | What you can do |
|---|---|
| granted | use the function |
| denied, can ask again | explain and ask once more |
| denied, cannot ask again | send the user to the settings |
| limited (iOS photos) or approximate (location) | work with less |

On iOS, the dialog appears only **once**. After a refusal, only the settings help. On Android, it appears at most twice. So never ask at the first start of the app. Ask when the user taps the function.

### Declare the reason

Most Expo modules have a config plugin that writes the native files for you.

```json
{
  "expo": {
    "plugins": [
      ["expo-camera", {
        "cameraPermission": "Pantry scans the barcode of your products."
      }],
      ["expo-location", {
        "locationWhenInUsePermission": "Pantry shows shops near you."
      }]
    ]
  }
}
```

The text appears in the dialog on iOS. "This app needs the camera" is not enough for the review. Say what the user gets. A change of plugins needs a new build, not only a reload.

### Scan a barcode

```tsx
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Linking } from 'react-native';

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const [permission, ask] = useCameraPermissions();
  const done = useRef(false);

  if (!permission) return <ActivityIndicator />;

  if (!permission.granted) {
    return (
      <Explain
        text="Allow the camera to scan barcodes. You can also type the number."
        label={permission.canAskAgain ? 'Allow camera' : 'Open settings'}
        onPress={permission.canAskAgain ? ask : () => Linking.openSettings()}
      />
    );
  }

  return (
    <CameraView
      style={{ flex: 1 }}
      barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8'] }}
      onBarcodeScanned={({ data }) => {
        if (done.current) return;
        done.current = true;
        onCode(data);
      }}
    />
  );
}
```

- `permission` is null until the state is known. That is a third case, not a refusal.
- The scanner reports the same code many times per second. A ref stops this at once. A state would change only at the next render, and by then more reports have arrived.
- There is always another way: typing the number. The app must stay useful after a refusal.

The camera does not work in the iOS Simulator. Test on a real phone.

### Photos without a permission

If you only need one picture, let the system picker do the work. The user chooses, and the app gets only this picture. No permission is needed for that.

```typescript
import * as ImagePicker from 'expo-image-picker';

export async function pickPhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.7,
  });
  return result.canceled ? null : result.assets[0].uri;
}
```

The address points to a temporary file. Copy it if you want to keep it, as in the lesson on storage. A photo of a modern phone can have 12 million pixels or more. Make it smaller before you upload it, for example with `expo-image-manipulator`.

### Location

```typescript
import * as Location from 'expo-location';

export async function currentCity(): Promise<string | null> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return null;
  const last = await Location.getLastKnownPositionAsync({ maxAge: 600_000 });
  const place = last ?? await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  const [address] = await Location.reverseGeocodeAsync(place.coords);
  return address?.city ?? null;
}
```

The last known position is there at once and costs no battery. For a city, one of the last ten minutes is good enough. The highest accuracy switches on satellite reception, takes longer and uses more battery, so ask for no more than you need. `watchPositionAsync` sends updates, and you must call `remove()` on its result when the screen is left.

Location in the **background** needs a second permission, a strong reason in the review and a visible benefit. Most apps do not need it.

### Test the refusals

Test each function four times: allow, refuse, refuse for good, and take the permission back in the settings while the app is in the background. On Android, and for some permissions on iOS, a change in the settings ends the app, so it starts new when the user returns. Check the permission each time you use it, not once at the start.

### Exercise

An app asks for camera, location and notifications in three dialogs at the first start. Write a better plan for each of the three, with the moment and one sentence for the user.

### Solution

Camera: when the user taps "Scan". "Allow the camera to scan barcodes." Location: when the user taps "Shops near me", with a field for a city as another way. "Your location is used once to find shops." Notifications: after the user has set the first best-before date. "Get a message before something goes bad." In each case, the request follows from something the user has just done, so the reason is clear and a refusal affects only this function.

### Key points

- Declare each permission with a reason and ask when the function is used.
- iOS asks only once, so afterwards only the settings help.
- Always offer a way that works without the permission.
- The system photo picker needs no permission.
- Ask for the lowest accuracy that does the job.

### Questions

Question: The permission dialog for the camera does not appear on iOS. What is the likely reason?
Answer: The user has refused before, and iOS shows the dialog only once. canAskAgain is then false. Show an explanation and a button that opens the settings. If the reason text is missing from the app config, the app can also crash when it asks.

Question: Why is a ref used in the scanner and not a state?
Answer: The callback runs many times per second. A ref changes at once, so the next call already sees it. A state changes with the next render, and several calls would pass before that.

Question: How do you let users choose a photo without asking for a permission?
Answer: Use the picker of the system. It runs outside the app, the user chooses, and the app receives only the chosen file. Access to the whole library is not needed.

Question: Why ask first for the last known position?
Answer: It is available at once and uses no battery. For many functions, such as finding a city, a position that is some minutes old is enough. Only if there is none do you start a new measurement.

## Notifications and work in the background
A user leaves your app after a minute. What happens to a running upload? How can the app remind the user tomorrow? The answers differ from the web, because the system decides what runs.

### The states of an app

```tsx
import { AppState } from 'react-native';

export function useOnReturn(callback: () => void) {
  const latest = useRef(callback);
  useEffect(() => { latest.current = callback; });

  useEffect(() => {
    let previous = AppState.currentState;
    const sub = AppState.addEventListener('change', (next) => {
      if (previous !== 'active' && next === 'active') latest.current();
      previous = next;
    });
    return () => sub.remove();
  }, []);
}
```

`active` means in front. `background` means that another app is in front. iOS also has `inactive` for short moments, such as an incoming call or the list of open apps.

A few seconds after the app goes to the background, its JavaScript is **paused** on iOS. On Android, it may run a little longer. Timers stop. The system can also end the app at any time without telling you. So:

- Save what matters when the state leaves `active`, or better, at each change.
- Do not count time with a timer. Store the moment when something ends and calculate the rest from the clock.
- Load data again when the user returns.

```typescript
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

const start = 1_000_000;
const endsAt = start + 90_000;
console.log(secondsLeft(endsAt, start + 500));
console.log(secondsLeft(endsAt, start + 60_000));
console.log(secondsLeft(endsAt, start + 500_000));
```

Output:
```text
90
30
0
```

### Work in the background

`expo-background-task` runs a function from time to time, even if the app is closed. The system decides when, usually not more often than every 15 minutes, and sometimes only after hours. It considers the battery and how often the app is used. If the user closes the app by force on iOS, it does not run at all.

```typescript
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

const SYNC = 'sync-pantry';

TaskManager.defineTask(SYNC, async () => {
  try {
    await sendPendingChanges();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export const startSync = () =>
  BackgroundTask.registerTaskAsync(SYNC, { minimumInterval: 60 });
```

`defineTask` must stand at the top level of a file that is loaded at the start. When the system wakes the app, there is no screen and no component. Treat this as a bonus. The safe place for a sync is the moment when the app is opened.

### Local notifications

A **local** notification is planned on the phone, without a server.

```typescript
import * as Notifications from 'expo-notifications';

export async function remindBefore(item: Item, date: Date) {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return null;
  return Notifications.scheduleNotificationAsync({
    content: {
      title: 'Use it soon',
      body: `${item.name} is good until tomorrow`,
      data: { path: `/item/${item.id}` },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
      channelId: 'reminders',
    },
  });
}
```

Save the returned id with the item, so that you can cancel the reminder when the item is deleted. On Android, each notification belongs to a **channel**, which you create once with `setNotificationChannelAsync('reminders', { ... })`. The user can turn off each channel alone. On new Android versions, create the channel before you ask for the permission.

### Push notifications

A **push** comes from a server, also when the app is closed. It travels through the services of Apple (APNs) and Google (FCM).

1. The app asks for the permission and gets a **push token** that names this installation.
2. It sends the token to your server, which stores it with the user.
3. Your server sends a message to the service, for example through the push service of Expo.
4. The phone shows it. When the user taps, the app gets the `data`.

```tsx
export function useNotificationLinks() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const path = response?.notification.request.content.data.path;
    if (typeof path === 'string' && path.startsWith('/item/')) {
      router.push(path as Href);
    }
  }, [response]);
}
```

This hook also returns the tap that started a closed app. Check the path, because it comes from outside.

Three facts save trouble. A push can be late or lost, so the app must load the truth itself. Tokens change, so send the present one at each start, and delete those that the service reports as invalid. While the app is in front, no banner is shown unless you allow it with `setNotificationHandler`.

Push does not work in every simulator and not fully in Expo Go. Use a development build on a real phone.

### Exercise

A cooking timer with `setInterval` runs correctly while the app is open. When the user locks the phone for 10 minutes, it shows the wrong rest, and no sound comes. Redesign it.

### Solution

At the start, save `endsAt = Date.now() + minutes * 60_000` in the storage and plan a local notification for this moment, with sound. The screen calculates the rest from `endsAt` once per second; the interval only makes the screen render again. After a pause or a restart of the app, the rest is still correct, because it comes from the clock. If the user stops the timer, delete `endsAt` and cancel the notification by its id.

### Key points

- In the background, JavaScript is soon paused, and the app can be ended at any time.
- Calculate time from stored moments, not from counting.
- Background tasks run when the system likes, so also sync when the app opens.
- Local notifications are planned on the phone, and push messages come from a server.
- A push may be lost, so it is only a hint to load new data.

### Questions

Question: A timer shows the wrong time after the phone was locked. Why?
Answer: The JavaScript of the app was paused in the background, so the interval did not run. Store the end time and calculate the rest from the clock, and plan a local notification for the end.

Question: What is the difference between a local and a push notification?
Answer: A local one is planned by the app on the phone and needs no server or network. A push is sent by a server through Apple or Google and can reach an app that is closed. Both need the permission of the user.

Question: Can you rely on a background task that runs every 15 minutes?
Answer: No. 15 minutes is only the shortest distance. The system decides by battery and use, and it may run hours later or never. Sync when the app is opened, and use a push for urgent things.

Question: Why should the server not treat a push token as permanent?
Answer: It belongs to one installation and can change, for example after the app is installed again. The app sends its present token at each start, and the server deletes tokens that the push service reports as invalid.

## Animations that stay smooth
Motion shows what has changed and where something has gone. But a stuttering animation is worse than none. To keep it smooth, you must know which thread does the work.

### Two threads

Your React code runs on the **JavaScript thread**. The screen is drawn by the **UI thread**. At 60 frames per second, each frame has about 16 ms, and at 120 only about 8. If an animation needs JavaScript for each frame, it stops whenever JavaScript is busy, for example with a large answer from the server. The solution is to run the animation completely on the UI thread.

| Tool | Where it runs | Use it for |
|---|---|---|
| `useState` in a loop | JavaScript | never for animations |
| `LayoutAnimation` | native | a simple change of layout with one line |
| `Animated` (built in) | native with `useNativeDriver: true` | simple fades and moves |
| **Reanimated** | UI thread | almost everything, also gestures |

### Reanimated: shared values

```tsx
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Pressable } from 'react-native';

export function LikeButton({ onLike }: { onLike: () => void }) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      onPressIn={() => { scale.value = withSpring(1.3); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={onLike}
    >
      <Animated.Text style={style}>Like</Animated.Text>
    </Pressable>
  );
}
```

- A **shared value** lives on both threads. Changing it does **not** render the component again.
- `useAnimatedStyle` takes a **worklet**, a small function that Reanimated runs on the UI thread. It runs again when a shared value that it reads changes.
- Only animated components, such as `Animated.View` or one made with `Animated.createAnimatedComponent`, accept such a style.

Do not read `scale.value` while rendering. Rendering happens on the JavaScript thread, so the value may be old, and the component will not update when it changes. Read it in worklets or event handlers. With the React Compiler, use `scale.get()` and `scale.set(...)`, which do the same.

### Ways to get there

| Function | Effect |
|---|---|
| `withTiming(1, { duration: 200 })` | fixed time with a curve |
| `withSpring(1)` | like a spring, feels natural and takes over the present speed |
| `withDelay(100, ...)` | wait first |
| `withSequence(a, b)` | one after the other |
| `withRepeat(a, -1, true)` | without end, back and forth |
| `cancelAnimation(value)` | stop |

`interpolate` maps one range to another. The header of a list can get smaller while the user scrolls:

```tsx
export function ScrollHeader({ children }: { children: React.ReactNode }) {
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    y.value = event.contentOffset.y;
  });
  const headerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, 120], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: -y.value / 2 }],
  }));

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={[styles.header, headerStyle]} />
      <Animated.ScrollView onScroll={onScroll}>{children}</Animated.ScrollView>
    </View>
  );
}
```

`CLAMP` stops at the ends. Without it, the opacity would go below 0 after 120.

### Appear, disappear and move

A component that React removes is gone at once, so there is nothing left to animate. Reanimated solves this with props:

```tsx
<Animated.View
  entering={FadeIn.duration(200)}
  exiting={FadeOut.duration(150)}
  layout={LinearTransition}
>
  <ItemRow item={item} />
</Animated.View>
```

`layout` animates the neighbors to their new places when a row is removed. For simple cases, current versions of Reanimated also support transitions in the style, as in CSS: `transitionProperty`, `transitionDuration`.

### What is cheap to animate

Animate `transform` and `opacity`. They change how a finished view is drawn. `width`, `height`, `top` and `margin` force a new layout of this view and its neighbors on each frame. Instead of growing the width of a progress bar, scale it or move it with `translateX` inside a parent that cuts it off.

### Respect the user

Some people get sick from motion and switch it off in the system. `useReducedMotion()` tells you. By default, Reanimated already follows this setting for its animations. Keep times short: 150 to 300 ms for most changes. An animation must not make the user wait.

### Exercise

Write a loading placeholder: a gray box whose opacity goes slowly up and down until the content is there. It must not render on each frame.

### Solution

```tsx
export function Placeholder({ width, height }: { width: number; height: number }) {
  const opacity = useSharedValue(0.4);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
    return () => cancelAnimation(opacity);
  }, [opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      style={[{ width, height, borderRadius: 8, backgroundColor: '#ddd' }, style]}
    />
  );
}
```

`-1` means without end, and `true` means back and forth. The component renders once. Everything else happens on the UI thread, so the placeholder stays smooth while JavaScript handles the answer of the server.

### Key points

- Animate on the UI thread, so that a busy JavaScript thread cannot disturb it.
- A shared value changes without a render, and a worklet reads it on the UI thread.
- Do not read shared values while rendering.
- Animate `transform` and `opacity`, not sizes and margins.
- Respect the setting for reduced motion.

### Questions

Question: An animation is smooth until new data arrives, and then it stutters. What is the likely cause and fix?
Answer: The animation probably depends on the JavaScript thread, which is busy with the new data. Run it on the UI thread with the native driver or Reanimated worklets, and reduce the work done on the data.

Question: What is a shared value, and how is it different from state?
Answer: It is a value that both the JavaScript and the UI thread can use. Changing it does not render the component; worklets that read it run again on the UI thread. State causes a render on the JavaScript thread, which is too slow for each frame.

Question: Why animate transform and not width?
Answer: A change of width needs a new layout of the view and its neighbors on each frame. A transform only changes how the finished view is drawn, which is much cheaper.

Question: How do you animate a component that is being removed?
Answer: React removes it at once, so a normal style cannot animate it. With the exiting prop of Reanimated, the native view stays until its animation is done.

## Gestures
Buttons are not the only way to use a phone. People swipe rows, pull sheets down and zoom pictures. The view must follow the finger exactly, so gestures and animations belong together.

### Gesture Handler

The library `react-native-gesture-handler` recognizes gestures on the native side. With Reanimated, its callbacks run as worklets on the UI thread. Wrap the app once in `<GestureHandlerRootView style={{ flex: 1 }}>`; Expo Router does this for you.

```tsx
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle, useSharedValue, withSpring,
} from 'react-native-reanimated';

export function DragCard({ children }: { children: React.ReactNode }) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const start = useSharedValue({ x: 0, y: 0 });

  const pan = Gesture.Pan()
    .onStart(() => {
      start.value = { x: x.value, y: y.value };
    })
    .onUpdate((event) => {
      x.value = start.value.x + event.translationX;
      y.value = start.value.y + event.translationY;
    })
    .onEnd(() => {
      x.value = withSpring(0);
      y.value = withSpring(0);
    });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={style}>{children}</Animated.View>
    </GestureDetector>
  );
}
```

`translationX` is the way since the start of this gesture. If the card is still moving back when the user takes it again, it must continue from where it is. That is why `onStart` saves the present place.

| Gesture | Useful data |
|---|---|
| `Tap`, `LongPress` | position, `numberOfTaps(2)` |
| `Pan` | way and speed |
| `Pinch` | `scale` and center |
| `Rotation` | angle |
| `Fling` | a quick swipe in one direction |

### Swipe to delete, step by step

The rule: if the row was moved far enough or fast enough to the left, delete it. Otherwise it goes back. Write the rule as a small function first, so you can test it.

```typescript
export function shouldDelete(
  way: number, speed: number, width: number,
): boolean {
  'worklet';
  const projected = way + speed * 0.1;
  return projected < -width * 0.4;
}

console.log(shouldDelete(-200, 0, 400));
console.log(shouldDelete(-60, -1500, 400));
console.log(shouldDelete(-60, 0, 400));
```

Output:
```text
true
true
false
```

`projected` asks where the row would be a tenth of a second later. So a short but fast swipe also counts, which feels right to users. The text `'worklet'` marks the function, so that Reanimated may call it on the UI thread. In normal JavaScript it has no effect.

```tsx
export function SwipeRow({ children, onDelete }: SwipeRowProps) {
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);

  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .onUpdate((e) => { x.value = Math.min(0, e.translationX); })
    .onEnd((e) => {
      if (shouldDelete(e.translationX, e.velocityX, width)) {
        x.value = withTiming(-width, { duration: 150 }, (finished) => {
          if (finished) scheduleOnRN(onDelete);
        });
      } else {
        x.value = withSpring(0);
      }
    });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={style}>{children}</Animated.View>
    </GestureDetector>
  );
}
```

Two details make it work in a list.

- **`activeOffsetX` and `failOffsetY`.** The list wants vertical moves, and the row wants horizontal ones. The gesture starts only after 10 units to the side and gives up after 10 units up or down. Then scrolling works.
- **`scheduleOnRN`** from `react-native-worklets`. `onDelete` is a normal function that changes React state, so it must run on the JavaScript thread. Calling it directly from a worklet crashes the app. Older code uses `runOnJS(onDelete)()` for this.

A swipe is hidden, and a screen reader user cannot do it. Always offer the same action in another place, for example a button on the detail screen or an `accessibilityActions` entry.

### Combine gestures

- `Gesture.Simultaneous(pinch, rotate)`: both at the same time, as on a photo.
- `Gesture.Exclusive(doubleTap, singleTap)`: the first has priority. The single tap waits until it is clear that no second one follows.
- `Gesture.Race(a, b)`: the first that starts wins, and the other is cancelled.

### Use ready parts

A bottom sheet, a row that swipes and a photo with zoom are harder than they look: keyboard, scrolling inside, back gesture, accessibility. Look for a good library first, for example `ReanimatedSwipeable` in Gesture Handler or `@gorhom/bottom-sheet`. Write your own when you need something special, and to understand how it works.

### Exercise

A picture can be made larger with two fingers. When the user pinches a second time, the size jumps back to 1 first. Repair it, and keep the size between 1 and 4.

### Solution

```tsx
const scale = useSharedValue(1);
const saved = useSharedValue(1);

const pinch = Gesture.Pinch()
  .onUpdate((event) => {
    const next = saved.value * event.scale;
    scale.value = Math.min(4, Math.max(1, next));
  })
  .onEnd(() => {
    saved.value = scale.value;
  });
```

`event.scale` starts at 1 for each gesture. The old code used it directly, so the size of the last gesture was lost. Now the saved size is multiplied, and `onEnd` saves the result.

### Key points

- Gesture callbacks run on the UI thread and change shared values.
- Save the present value at the start, because event data counts from the start of the gesture.
- Use offsets, so that a row in a list does not block scrolling.
- Call React functions from a worklet only with `scheduleOnRN` (older: `runOnJS`).
- Every gesture needs another way for users who cannot do it.

### Questions

Question: A swipe on a list row makes vertical scrolling hard. How do you repair it?
Answer: The pan gesture starts too early. With activeOffsetX it starts only after some way to the side, and with failOffsetY it gives up when the finger moves up or down first. The list then gets the vertical moves.

Question: Why does calling setState in a gesture callback crash the app?
Answer: With Reanimated, the callback is a worklet on the UI thread, but React state lives on the JavaScript thread. Pass the call over with scheduleOnRN, or runOnJS in older versions.

Question: How do you decide whether a swipe was meant?
Answer: By way and speed together. I calculate where the view would be a moment later and compare it with a limit, such as 40 percent of the width. A short fast swipe then counts like a long slow one.

Question: What do you have to do for accessibility when you add a swipe action?
Answer: Offer the same action without the gesture, for example a button in the details or a custom accessibility action on the row. A screen reader uses swipes for its own navigation.
