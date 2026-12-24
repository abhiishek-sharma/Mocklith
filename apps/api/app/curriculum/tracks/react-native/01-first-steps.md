---
title: First steps
level: basic
---

## What React Native is and your first app
Apps for iPhones are normally written in Swift, and apps for Android in Kotlin. That means two teams or two times the work. With **React Native** you write one app in JavaScript or TypeScript with React, and it runs on both. The screen is not a web page. React Native creates the real buttons, texts and lists of each system.

This course expects that you know basic React: components, props, `useState`, `useEffect` and lists with keys. Everything that is special to phones is explained from the start.

### What runs where

```text
your TypeScript  ->  JavaScript bundle  ->  Hermes engine in the app
                                               |
                                      native views of iOS or Android
```

- **Metro** is the tool that joins your files into one bundle and sends changes to the phone while you work.
- **Hermes** is a small JavaScript engine that is built into the app. There is no browser. `document`, `window.location` and CSS files do not exist.
- When you write `<View>`, React Native creates a `UIView` on iOS and a `ViewGroup` on Android.

### Expo or the plain project

**Expo** is a framework around React Native. It gives you ready modules for the camera, files and notifications, a file-based navigation and a build service. It is the recommended way for new apps, and this course uses it. A plain project, made with the React Native Community CLI, contains the `ios` and `android` folders from the start and leaves more of the work to you. The React code is the same in both.

### Create and start the app

You need Node.js and an editor. To run the app on your computer you also need the iOS Simulator, which comes with Xcode and only runs on a Mac, or an Android emulator from Android Studio.

```bash
npx create-expo-app@latest pantry
cd pantry
npx expo start
```

The terminal shows a QR code. There are two ways to open the app on a phone.

| Way | What it is | When |
|---|---|---|
| Expo Go | a ready app from the store that loads your bundle | first steps |
| development build | your own app with your own native modules | every serious project |

In the terminal, `i` opens the iOS Simulator, `a` the Android emulator, and `r` loads the app again. When you save a file, **Fast Refresh** shows the change at once and keeps the state of your components.

### The files

```text
app/                 the screens; each file is a route
  _layout.tsx        the frame around the screens
  index.tsx          the first screen
components/          your own components
assets/              pictures and fonts
app.json             name, icon, permissions, plugins
package.json         libraries and scripts
```

A first screen in `app/index.tsx`:

```tsx
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

export default function HomeScreen() {
  const [count, setCount] = useState(0);

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
      <Text>Eggs in the kitchen: {count}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => setCount((c) => c + 1)}
        style={{ padding: 16 }}
      >
        <Text>Add one</Text>
      </Pressable>
    </View>
  );
}
```

`onPress` takes the place of `onClick`. `style` takes an object. Everything else is React as you know it.

### Install libraries the right way

```bash
npx expo install expo-camera
npx expo-doctor
```

`expo install` picks the version of a library that fits your version of Expo. With plain `npm install` you may get a newer version that does not match the native code. `expo-doctor` checks the project for such mistakes.

### What React Native does not solve

You still build for two systems. The keyboard, the back button, permissions and fonts differ. You must test on both, and sometimes you need native code. For an app with heavy 3D graphics or for one that must use each new system feature on the first day, native development may be the better choice. For most apps that show data, forms and lists, one React Native code base works well.

### Exercise

Add a second button that removes one egg. The count must not go below zero, and at zero the button should be disabled.

### Solution

```tsx
<Pressable
  accessibilityRole="button"
  disabled={count === 0}
  onPress={() => setCount((c) => Math.max(0, c - 1))}
  style={{ padding: 16, opacity: count === 0 ? 0.4 : 1 }}
>
  <Text>Remove one</Text>
</Pressable>
```

`disabled` stops the touch and tells a screen reader about it. The user must also see it, so the opacity changes. `Math.max` protects the rule even if two quick taps arrive before the next render.

### Key points

- React Native runs your JavaScript in an engine inside the app and shows real native views.
- There is no DOM, no CSS file and no browser.
- Expo is the usual start for a new app and adds modules, navigation and builds.
- Use `npx expo install`, so that library versions fit the native code.
- Test on iOS and on Android, because they behave differently.

### Questions

Question: How is React Native different from a web app in a wrapper?
Answer: A wrapper shows a web page inside a browser view. React Native creates the native views of the system, and JavaScript only tells it what to show. So scrolling, text fields and buttons are the real ones.

Question: What does a View become when the app runs, and how is that different from a div?
Answer: It becomes a real native view of iOS or Android, not an element in a web page. So there is no browser, no CSS file, and it does not scroll by itself.

Question: What is the difference between Expo Go and a development build?
Answer: Expo Go is a ready app with a fixed set of native modules. A development build is your own app with exactly the modules that you installed. As soon as you need another native library, you need a development build.

Question: What does Metro do?
Answer: It is the bundler. It resolves imports, turns TypeScript and JSX into JavaScript, and joins everything into one bundle. While you develop, it serves the bundle to the phone and sends changes for Fast Refresh.

## Core components: View, Text, Image and Pressable
React Native has a small set of basic components. Everything on a screen is built from them, also the components of large libraries.

| Component | Purpose | Closest thing on the web |
|---|---|---|
| `View` | box for layout | `div` |
| `Text` | all text | `span`, `p` |
| `Image` | pictures | `img` |
| `Pressable` | anything that can be tapped | `button` |
| `TextInput` | typing | `input` |
| `ScrollView` | content that scrolls, all at once | a `div` with overflow |
| `FlatList` | long lists | none |
| `Modal` | content above the screen | `dialog` |
| `Switch`, `ActivityIndicator` | on or off, waiting | checkbox, spinner |

### Text

Every piece of text must be inside a `Text`. A text directly in a `View` is an error.

```tsx
import { Text, View } from 'react-native';

export function ProductTitle({ name, count }: { name: string; count: number }) {
  return (
    <View>
      <Text style={{ fontSize: 18 }} numberOfLines={1} ellipsizeMode="tail">
        <Text style={{ fontWeight: '700' }}>{name}</Text> in the kitchen
      </Text>
      {count > 0 && <Text>{count} left</Text>}
    </View>
  );
}
```

A `Text` inside another `Text` inherits its style. `numberOfLines` cuts long text. Watch the condition: `{count && <Text>...</Text>}` with a count of 0 puts the number 0 straight into the `View`, and the app shows the error "Text strings must be rendered within a Text component". Write `count > 0 &&`.

Text grows with the font size that the user has set in the system. That is good. Do not turn it off with `allowFontScaling={false}`. Test your screens with large text.

### Images

```tsx
import { Image } from 'expo-image';

const boxPhoto = require('../assets/box.png');

export function ProductPhoto({ url, name }: { url: string | null; name: string }) {
  return (
    <Image
      source={url ?? boxPhoto}
      placeholder={boxPhoto}
      contentFit="cover"
      transition={150}
      accessibilityLabel={name}
      style={{ width: 96, height: 96, borderRadius: 12 }}
    />
  );
}
```

`expo-image` keeps pictures on the disk, shows a placeholder and is faster than the built-in `Image`. The built-in one works in a similar way, with `source={{ uri: url }}` and `resizeMode`.

A picture from the network has **no size** until it has arrived. Without `width` and `height`, or `aspectRatio`, you see nothing. This is the most common beginner problem with images. For a picture in the project, `require` is resolved while the bundle is built, so its path must be a fixed text. Files named `box@2x.png` and `box@3x.png` are picked for screens with more pixels.

### Pressable

`Pressable` reports touches and can change its look while it is held.

```tsx
import { Pressable, StyleSheet, Text } from 'react-native';

type Props = { label: string; onPress: () => void; disabled?: boolean };

export function PrimaryButton({ label, onPress, disabled = false }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      android_ripple={{ color: '#ffffff55' }}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { backgroundColor: '#1b5e20', padding: 14, borderRadius: 10 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.4 },
  label: { color: 'white', fontWeight: '600', textAlign: 'center' },
});
```

- `style` can be a function that knows `pressed`.
- `hitSlop` makes the touch area larger than what you see. A finger needs about 44 to 48 units.
- `accessibilityRole` tells a screen reader that this is a button.
- There are also `onLongPress`, `onPressIn` and `onPressOut`.

The built-in `Button` looks different on each system and can hardly be styled. Older code uses `TouchableOpacity`, which still works. Make one button component for the whole app, and use it everywhere.

### ScrollView

A `View` never scrolls. For a form or a page of text, use `ScrollView`. It creates all of its children at once, so for long lists there is `FlatList`, which has its own lesson. `contentContainerStyle` styles the content, and `style` styles the outer frame. For padding inside, use the first one.

### Modal

```tsx
<Modal
  visible={open}
  animationType="slide"
  transparent
  onRequestClose={() => setOpen(false)}
>
  <DeleteQuestion onCancel={() => setOpen(false)} onDelete={remove} />
</Modal>
```

`onRequestClose` handles the back gesture on Android. For a simple yes or no question, `Alert.alert('Delete?', 'This cannot be undone', [...])` shows the dialog of the system. For whole screens, use the modal style of the navigation library, because it handles back and links as well.

### Exercise

Write a component `Avatar` with the props `name` and `url`. It shows a round picture of 48 by 48. If there is no URL, it shows the first letter of the name in a gray circle.

### Solution

```tsx
import { Image } from 'expo-image';
import { Text, View } from 'react-native';

const round = { width: 48, height: 48, borderRadius: 24 } as const;

export function Avatar({ name, url }: { name: string; url?: string }) {
  if (url) {
    return <Image source={url} style={round} accessibilityLabel={name} />;
  }
  return (
    <View
      accessible
      accessibilityLabel={name}
      style={[
        round,
        { backgroundColor: '#ddd', alignItems: 'center', justifyContent: 'center' },
      ]}
    >
      <Text>{name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}
```

A radius of half the size makes a circle. `accessible` groups the circle and the letter, so a screen reader says the full name and not only "A".

### Key points

- All text must be inside `Text`, and nested texts inherit style.
- `count && <X />` with a count of 0 breaks the app; write a real condition.
- Network images need a size.
- `Pressable` gets a role, a large enough touch area and a pressed style.
- `ScrollView` creates everything at once.

### Questions

Question: Why does the app show an error about text strings that must be inside a Text component?
Answer: A text or a number stands directly in a View. Often the reason is a condition such as count && element, which gives the number 0. Use a comparison such as count > 0, or put the text in a Text component.

Question: A picture from a URL does not appear, but there is no error. What do you check first?
Answer: Its size. A network picture has no size of its own before it is loaded, so without width and height or an aspect ratio its area is zero. Then I check the address and whether it uses https.

Question: Why use Pressable with accessibilityRole?
Answer: A View with a touch handler looks like a button only to people who see it. The role lets a screen reader say that it is a button, and tests can find it by its role too.

## Styles and flexbox
React Native has no CSS files. You describe the look with JavaScript objects, and layout uses flexbox. If you know flexbox from the web, note the differences. If not, this lesson is enough.

### Style objects

```tsx
import { StyleSheet, Text, View } from 'react-native';

export function Row({ name, amount }: { name: string; amount: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.name} numberOfLines={1}>{name}</Text>
      <Text>{amount}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  name: { flex: 1, fontWeight: '600' },
});
```

- Names use camel case: `backgroundColor`, not `background-color`.
- Sizes are numbers without a unit. They are **density-independent**: 16 has about the same physical size on every screen. Texts such as `'50%'` work too.
- `StyleSheet.create` gives you type checks and keeps the objects outside the component, so they are not made again at each render.
- An array joins styles, and later ones win: `style={[styles.row, active && styles.active]}`. `false` is ignored.
- Styles are **not inherited** from a `View`. A `color` on a `View` does not reach the text inside. Only nested `Text` components inherit from each other.

### Differences from the web

| Topic | Web | React Native |
|---|---|---|
| default direction | `row` | `column` |
| every box | block or inline | flex container |
| `box-sizing` | content-box | border-box: padding is inside the width |
| units | px, rem, vh | numbers and percent |
| `:hover`, media queries | yes | no, use code |
| shrinking | items shrink by default | items do not shrink by default |

### The main properties

There are two axes. The **main axis** follows `flexDirection`, and the **cross axis** stands across it.

| Property | On | Effect |
|---|---|---|
| `flexDirection` | parent | `column` (default) or `row` |
| `justifyContent` | parent | position along the main axis |
| `alignItems` | parent | position across; the default `stretch` fills |
| `gap` | parent | space between children |
| `flexWrap` | parent | go to a new line when it is full |
| `flex: 1` | child | take the free space |
| `alignSelf` | child | own position across |
| `position: 'absolute'` | child | leave the flow, placed with `top`, `left` and so on |

`flex: 1` means: grow from zero and share the free space. Two children with `flex: 1` and `flex: 2` share it one to two. The fixed children are measured first.

### Why is my screen empty?

`flex: 1` on a child needs a parent that has a size. If the parent has no height, there is no free space, and the child gets a height of zero. Follow the chain from the root: each container of a full-screen layout needs `flex: 1`. For a quick test, give each box another background color. The element inspector shows the real sizes.

```tsx
export function ChatFrame({ children, input }: ChatFrameProps) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: 56, backgroundColor: '#eee' }} />
      <View style={{ flex: 1 }}>{children}</View>
      <View style={{ padding: 8 }}>{input}</View>
    </View>
  );
}
```

The header has a fixed height, the input takes what it needs, and the middle gets the rest.

A long text in a row can push others off the screen, because items do not shrink. Give the text `flex: 1` or `flexShrink: 1`.

### Sizes of the screen

`useWindowDimensions()` gives width and height, and the component renders again after a rotation or when the window changes. Do not read `Dimensions.get('window')` once at the top of a file, because the value gets old.

```tsx
const { width } = useWindowDimensions();
const columns = width >= 600 ? 2 : 1;
```

Design with flexbox and percent, not with the fixed width of your own phone.

### Theme values

Put colors and spaces in one file and use names, not numbers, in components.

```typescript
export const space = { s: 8, m: 16, l: 24 } as const;

export const lightColors = { background: '#ffffff', text: '#1a1a1a' };
export const darkColors: typeof lightColors = {
  background: '#121212',
  text: '#f2f2f2',
};
```

`typeof lightColors` makes the compiler complain if the dark theme lacks a color. A later lesson uses this for dark mode. There are also libraries that bring utility classes or typed themes. They end in the same style objects, so learn these first.

### Shadows and borders

`boxShadow: '0px 2px 8px rgba(0,0,0,0.2)'` works on both systems in current versions. Older code uses `shadowColor`, `shadowOffset` and others for iOS and `elevation` for Android. To cut off a picture at round corners, put `overflow: 'hidden'` on the parent.

### Exercise

Build a card: a picture of 80 by 80 on the left, on the right a title and a text below each other, and a small badge in the top right corner of the card. A long title must not leave the card.

### Solution

```tsx
export function ProductCard({ title, text, badge }: ProductCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.photo} />
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        <Text>{text}</Text>
      </View>
      <Text style={styles.badge}>{badge}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 12 },
  photo: { width: 80, height: 80, backgroundColor: '#ccc' },
  body: { flex: 1, justifyContent: 'center' },
  title: { fontWeight: '700', paddingRight: 40 },
  badge: { position: 'absolute', top: 8, right: 8 },
});
```

`flex: 1` on the body keeps the text inside. The badge is absolute, so it takes no space, and the padding of the title leaves room for it. In React Native, every `View` is `position: 'relative'` by default, so the badge is placed inside its parent.

### Key points

- Styles are objects with camel case names and numbers without units.
- The default direction is `column`, and items do not shrink by default.
- `flex: 1` needs a parent with a size, up to the root.
- Styles are not inherited, except between nested texts.
- Read the size with `useWindowDimensions`, so the layout reacts to changes.

### Questions

Question: Two boxes that you expected side by side appear one below the other. What is the reason?
Answer: The default flex direction in React Native is column. Set flexDirection to row on the parent.

Question: A screen with flex 1 is empty. How do you find the reason?
Answer: One of the parents has no height, so there is no free space to take. I follow the chain up to the root, give each box a background color or use the inspector, and add flex 1 to the container that lacks it.

Question: How is styling different from CSS on the web?
Answer: Styles are objects in JavaScript, sizes have no unit, and there are no selectors, no hover and almost no inheritance. Every view is a flex container with the direction column.

Question: Why is Dimensions.get at the top of a file a bug?
Answer: It runs once when the file is loaded. After a rotation or on a split screen, the value is wrong. The hook useWindowDimensions renders the component again with the new size.

## Text input, forms and the keyboard
Forms are harder on a phone than on the web. The keyboard covers half of the screen, typing is slow, and each kind of data wants another keyboard. A careful form saves the user much time.

### A controlled field

```tsx
import { useState } from 'react';
import { TextInput } from 'react-native';

export function NameField() {
  const [name, setName] = useState('');
  return (
    <TextInput
      value={name}
      onChangeText={setName}
      placeholder="Product name"
      accessibilityLabel="Product name"
      autoCapitalize="sentences"
      maxLength={60}
      style={{ borderWidth: 1, borderRadius: 8, padding: 12 }}
    />
  );
}
```

`onChangeText` gives you the text directly, not an event. The value lives in React state, as in a controlled input on the web.

### Help the user type

| Data | Props |
|---|---|
| email | `keyboardType="email-address"`, `autoCapitalize="none"`, `autoComplete="email"` |
| number | `keyboardType="number-pad"` or `"decimal-pad"` |
| password | `secureTextEntry`, `autoComplete="current-password"` |
| code from a text message | `autoComplete="one-time-code"`, `keyboardType="number-pad"` |
| several lines | `multiline` |

`autoComplete` lets the system offer saved data. It is a small line of code that saves the user the most work. A number field still gives you text, and in many countries the decimal key is a comma. Turn the text into a number yourself:

```typescript
export function parseAmount(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Number(clean);
}

console.log(parseAmount('2,5'), parseAmount(' 12 '), parseAmount('1.2.3'));
```

Output:
```text
2.5 12 null
```

Keep the text as the state of the field, not the number. If you store the number, the user cannot type "2," because it is not a number yet.

### From field to field

`returnKeyType` changes the label of the key at the bottom right. With refs, "next" moves to the next field.

```tsx
export function AddForm({ onSave }: { onSave: (item: NewItem) => void }) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const amountRef = useRef<TextInput>(null);

  function submit() {
    const number = parseAmount(amount);
    if (!name.trim()) return setError('Enter a name');
    if (number === null) return setError('Enter an amount such as 2 or 1.5');
    onSave({ name: name.trim(), amount: number });
  }

  return (
    <View style={{ gap: 12 }}>
      <TextInput
        value={name}
        onChangeText={setName}
        accessibilityLabel="Name"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => amountRef.current?.focus()}
      />
      <TextInput
        ref={amountRef}
        value={amount}
        onChangeText={setAmount}
        accessibilityLabel="Amount"
        keyboardType="decimal-pad"
      />
      {error && <Text accessibilityRole="alert">{error}</Text>}
      <PrimaryButton label="Save" onPress={submit} />
    </View>
  );
}
```

`submitBehavior="submit"` keeps the keyboard open while the focus moves. The number keyboard on iOS has no return key, so the button must be visible above the keyboard. The error says what to do, not only that something is wrong.

For large forms, a library such as React Hook Form keeps the values and errors, and a schema library checks the data. The fields work in the same way, through `value` and `onChangeText`.

### The keyboard covers the field

Wrap a form so that the content moves up when the keyboard appears.

```tsx
<KeyboardAvoidingView
  style={{ flex: 1 }}
  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
  keyboardVerticalOffset={headerHeight}
>
  <ScrollView keyboardShouldPersistTaps="handled">
    <AddForm onSave={save} />
  </ScrollView>
</KeyboardAvoidingView>
```

- `keyboardVerticalOffset` is the height of what stands above this view, such as the header.
- `keyboardShouldPersistTaps="handled"` solves a famous annoyance. Without it, the first tap on Save only closes the keyboard, and the user must tap again.
- `Keyboard.dismiss()` closes the keyboard from code.

The best value of `behavior` depends on the screen and the system, so test on both. Many teams use the library `react-native-keyboard-controller`, which follows the keyboard more smoothly and has a scroll view that keeps the active field visible.

### Sending

Disable the button while the request runs, or two taps create two items. Keep the text of the user if the request fails. Close the form only after success, or after the data is safely stored on the phone.

### Exercise

Write a field for a code of six digits. Letters are ignored, more than six digits are cut, and `onComplete` is called once when the sixth digit is typed. Write the cleaning as a pure function first.

### Solution

```typescript
export function cleanCode(text: string): string {
  return text.replace(/\D/g, '').slice(0, 6);
}

console.log(cleanCode('12 34-5'), cleanCode('a1234567'));
```

Output:
```text
12345 123456
```

```tsx
export function CodeField({ onComplete }: { onComplete: (code: string) => void }) {
  const [code, setCode] = useState('');

  function change(text: string) {
    const next = cleanCode(text);
    setCode(next);
    if (next.length === 6 && next !== code) onComplete(next);
  }

  return (
    <TextInput
      value={code}
      onChangeText={change}
      keyboardType="number-pad"
      autoComplete="one-time-code"
      accessibilityLabel="Six digit code"
    />
  );
}
```

The callback runs in the event handler and not in an effect, because it is caused by typing. There is no `maxLength`, so a pasted text with spaces is cleaned and not cut too early.

### Key points

- `TextInput` is controlled with `value` and `onChangeText`, which passes the text.
- Set `keyboardType`, `autoComplete` and `autoCapitalize` for every field.
- Keep the typed text in state and turn it into a number when you save.
- Move content above the keyboard, and use `keyboardShouldPersistTaps="handled"`.
- Block a second tap while a request runs, and never lose what the user typed.

### Questions

Question: Users must tap Save twice when the keyboard is open. Why?
Answer: A ScrollView uses the first tap to close the keyboard. With keyboardShouldPersistTaps set to handled, a tap that hits a button goes to the button at once.

Question: Why should a number field keep text in its state?
Answer: While the user types, the text is not always a valid number, for example "2," or an empty field. If the state held a number, such steps would be lost. Convert and check the text when the user saves.

Question: How do you move the focus to the next field?
Answer: Give the next TextInput a ref, set returnKeyType to next on the first one, and call focus on the ref in onSubmitEditing. The keyboard stays open if submitBehavior is submit.

Question: The keyboard covers the input at the bottom of a form. What do you do?
Answer: Put the form in a KeyboardAvoidingView with a ScrollView inside, choose the behavior for each system and set the offset for the header. A keyboard library gives smoother results. Then test on both systems with a small phone.
