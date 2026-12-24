---
title: Going further
level: intermediate
---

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

### Key points

- FlatList creates only the rows near the visible part of the screen and can remove the others.

### Questions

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

### Key points

- No.

### Questions

Question: Can you fix a bug with an over-the-air update if the fix needs a new native library?
Answer: No. Such an update replaces only JavaScript and assets. A new native library needs a new build that users install, usually through the app store.
