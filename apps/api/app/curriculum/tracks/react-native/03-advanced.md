---
title: In depth
level: advanced
---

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

### Key points

- Every call was turned into a message and sent asynchronously, so there were no direct answers and large traffic caused delays.

### Questions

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

### Key points

- The animation probably depends on the JavaScript thread, which is busy with the new data.

### Questions

Question: An animation is smooth until new data arrives, and then it stutters. What is the likely cause and fix?
Answer: The animation probably depends on the JavaScript thread, which is busy with the new data. Run it on the UI thread with the native driver or Reanimated worklets, and reduce the work done on the data.
