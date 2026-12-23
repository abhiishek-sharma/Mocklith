---
title: React Native
group: frameworks
summary: Build native iOS and Android apps with React, smooth lists and native modules.
aliases: ReactNative, React Native CLI, Expo
---

# Basic

## Native views instead of HTML
React Native uses React components and state, but there is no browser page. `View`, `Text`, `Image` and `Pressable` become real iOS and Android views. Your JavaScript runs in an engine inside the app, usually Hermes. Some habits from the web do not work. All text must be inside a `Text` component, or the app shows an error. There are no CSS files and no `div`. A `View` does not scroll when its content is too long, so use a `ScrollView` or a list. Leave room for the notch and system bars with safe area insets, or content can sit under them.

```tsx
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

export function Counter() {
  const [count, setCount] = useState(0);

  return (
    <View>
      <Text>Pressed {count} times</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => setCount((c) => c + 1)}
      >
        <Text>Press me</Text>
      </Pressable>
    </View>
  );
}
```

Question: What does a View become when the app runs, and how is that different from a div?
Answer: It becomes a real native view of iOS or Android, not an element in a web page. So there is no browser, no CSS file, and it does not scroll by itself.

## Layout with flexbox and style objects
You style components with JavaScript objects, usually through `StyleSheet.create`. Property names use camel case, and sizes are numbers without a unit. They are density-independent, so they look about the same size on screens with different pixel densities. Layout uses flexbox, but the default direction is `column`, not `row` as on the web. `flex: 1` lets an element fill the free space. If a screen is empty, a parent without `flex: 1` or a height is a common reason. Styles are not inherited as in CSS. A color on a `View` does not reach the text inside, although nested `Text` components do inherit from each other.

```tsx
import { StyleSheet, Text, View } from 'react-native';

export function Row({ name, price }: { name: string; price: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.name}>{name}</Text>
      <Text>{price}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', padding: 16, gap: 8 },
  name: { flex: 1, fontWeight: '600' },
});
```

Question: Two boxes that you expected side by side appear one below the other. What is the reason?
Answer: The default flex direction in React Native is column. Set flexDirection to row on the parent.

# Intermediate

## Long lists need FlatList
A `ScrollView` creates all its children at once. With hundreds of rows, the screen opens slowly and uses a lot of memory. `FlatList` creates only the rows near the visible area. Give each row a stable key with `keyExtractor`. Rows that leave this area can be removed, so state kept inside a row may be lost. Keep important state outside of it.

If scrolling shows blank areas, the rows are too slow to create. Make them simpler, use small images, wrap the row in `memo`, and keep `renderItem` stable between renders. If all rows have the same height, `getItemLayout` saves measuring. Do not put a `FlatList` inside a `ScrollView` with the same direction, because it then renders everything. Use its header and footer props instead.

```tsx
const ROW_HEIGHT = 64;

const renderContact = ({ item }: { item: Contact }) => <ContactRow contact={item} />;

export function ContactList({ contacts }: { contacts: Contact[] }) {
  return (
    <FlatList
      data={contacts}
      keyExtractor={(contact) => contact.id}
      renderItem={renderContact}
      getItemLayout={(data, index) => ({
        length: ROW_HEIGHT,
        offset: ROW_HEIGHT * index,
        index,
      })}
      ListEmptyComponent={<Text>No contacts yet</Text>}
    />
  );
}
```

Question: Why does a FlatList use less memory than a ScrollView for a thousand rows?
Answer: FlatList creates only the rows near the visible part of the screen and can remove the others. A ScrollView creates all of its children at once.

## Native code, builds and updates
Some features, such as Bluetooth or a payment kit, need native code. A native module offers it to JavaScript. Expo gives you many ready modules, build tools and a config file from which the iOS and Android projects are generated. The Expo Go app contains only a fixed set of native code, so once you add another native library you need a development build of your own app.

An over-the-air update can replace JavaScript and images without the app store, but not native code. If the new JavaScript calls a native function that the installed app does not have, the app crashes. The runtime version prevents this: an update reaches only builds with the same version. Test on real phones and on both systems, because permissions, the back button and the keyboard behave differently.

```tsx
import { Platform, StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
  },
});

// Or use two files. The build picks the right one for each system:
// DatePicker.ios.tsx
// DatePicker.android.tsx
```

Question: Can you fix a bug with an over-the-air update if the fix needs a new native library?
Answer: No. Such an update replaces only JavaScript and assets. A new native library needs a new build that users install, usually through the app store.

# Advanced

## How JavaScript talks to native code
In the old architecture, JavaScript and native code sent each other messages as JSON over an asynchronous bridge. Nothing could be read at once, and large messages filled the queue. The New Architecture, the default in current versions, removes the bridge. Through JSI, a thin C++ layer, JavaScript can hold references to native objects and call them directly. Turbo Modules load native modules only when they are first used. Fabric is the new renderer. It can measure layout in the same step, so a tooltip can be placed before the user sees it jump.

Types come from a spec file, and code generation creates the native side from it. Direct calls also have a danger: a slow synchronous native call blocks JavaScript. Older libraries may rely on the bridge, so check that your libraries support the New Architecture before an upgrade.

```typescript
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  getBatteryLevel(): Promise<number>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('BatteryInfo');
```

Question: What was the main weakness of the old bridge, and what replaced it?
Answer: Every call was turned into a message and sent asynchronously, so there were no direct answers and large traffic caused delays. JSI replaced it and lets JavaScript call native objects directly.

## Smooth animation off the JavaScript thread
The screen is drawn by a UI thread, while your React code runs on the JavaScript thread. At 60 frames per second, each frame has about 16 milliseconds. If an animation sets React state on every frame, it stutters as soon as JavaScript is busy with a render or a large response. So let the animation run without JavaScript. The built-in `Animated` API can do this with `useNativeDriver: true`, mainly for transform and opacity. Reanimated goes further: small functions called worklets run on the UI thread and can follow a finger directly.

When an app feels slow, first find out which thread is late. A low JavaScript frame rate points to renders or heavy code. A low UI frame rate points to large images, shadows or too many views. Always measure in a release build, because development mode is much slower.

```tsx
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Pressable } from 'react-native';

export function LikeIcon({ onLike }: { onLike: () => void }) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPressIn={() => { scale.value = withSpring(1.3); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={onLike}
    >
      <Animated.Text style={style}>Like</Animated.Text>
    </Pressable>
  );
}
```

Question: An animation is smooth until new data arrives, and then it stutters. What is the likely cause and fix?
Answer: The animation probably depends on the JavaScript thread, which is busy with the new data. Run it on the UI thread with the native driver or Reanimated worklets, and reduce the work done on the data.
