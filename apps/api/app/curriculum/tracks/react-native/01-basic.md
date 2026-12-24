---
title: The basics
level: basic
---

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

### Key points

- It becomes a real native view of iOS or Android, not an element in a web page.

### Questions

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

### Key points

- The default flex direction in React Native is column.

### Questions

Question: Two boxes that you expected side by side appear one below the other. What is the reason?
Answer: The default flex direction in React Native is column. Set flexDirection to row on the parent.
