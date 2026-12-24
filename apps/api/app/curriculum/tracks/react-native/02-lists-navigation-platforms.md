---
title: Lists, navigation and two platforms
level: basic
---

## Long lists with FlatList and SectionList
A `ScrollView` creates all of its children at once. With hundreds of rows, the screen opens slowly and uses a lot of memory. `FlatList` creates only the rows near the visible area. This is called **virtualization**.

### A complete list

```tsx
import { FlatList, Text } from 'react-native';

type Item = { id: string; name: string; amount: number };

const renderItem = ({ item }: { item: Item }) => (
  <Row name={item.name} amount={String(item.amount)} />
);

export function PantryList({ items, refreshing, onRefresh }: PantryListProps) {
  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      ItemSeparatorComponent={Separator}
      ListHeaderComponent={<Text>{items.length} products</Text>}
      ListEmptyComponent={<Text>Nothing here yet. Add your first product.</Text>}
      contentContainerStyle={{ paddingBottom: 96 }}
      refreshing={refreshing}
      onRefresh={onRefresh}
    />
  );
}
```

- `data` is the array, and `renderItem` gets an object with `item` and `index`.
- `keyExtractor` returns a stable, unique text. With the index as the key, state inside rows moves to the wrong item after an insert or a delete.
- `onRefresh` with `refreshing` adds the pull gesture.
- `ListEmptyComponent` is shown for an empty array. Do not forget it.
- `contentContainerStyle` leaves space, so the last row is not hidden by a button.

`renderItem` stands outside the component, so it is the same function at each render.

### Rows come and go

Rows that are far away can be removed, and their component state is lost. If a row can be opened, keep the set of open ids in the parent.

`FlatList` is a pure component. It renders its rows again only if a prop has changed. If a row uses something that is not in `data`, such as the selected id, pass it as `extraData`:

```tsx
<FlatList data={items} renderItem={renderItem} extraData={selectedId} />
```

If you change the array in place with `push`, the prop is the same object and the list does not update. Make a new array.

### Load more at the end

```tsx
<FlatList
  data={items}
  renderItem={renderItem}
  onEndReached={() => {
    if (hasMore && !loadingMore) loadMore();
  }}
  onEndReachedThreshold={0.5}
  ListFooterComponent={loadingMore ? <ActivityIndicator /> : null}
/>
```

The threshold 0.5 means: call me when half a screen is left. The function can be called more than once, so check that no request is running. Ask the server for the next part with a cursor, such as the id of the last item. With page numbers, an insert at the top shifts all pages, and an item appears twice.

```typescript
type Row = { id: string };

export function appendPage<T extends Row>(old: T[], page: T[]): T[] {
  const known = new Set(old.map((row) => row.id));
  return [...old, ...page.filter((row) => !known.has(row.id))];
}

const first = [{ id: 'a' }, { id: 'b' }];
console.log(appendPage(first, [{ id: 'b' }, { id: 'c' }]).map((r) => r.id));
```

Output:
```text
[ 'a', 'b', 'c' ]
```

Two rows with the same key cause a warning and strange behavior, so removing duplicates is worth the few lines.

### Sections and grids

`SectionList` shows groups with headers.

```tsx
<SectionList
  sections={[
    { title: 'Fridge', data: cold },
    { title: 'Shelf', data: dry },
  ]}
  keyExtractor={(item) => item.id}
  renderItem={renderItem}
  renderSectionHeader={({ section }) => <Text>{section.title}</Text>}
/>
```

For a grid, `FlatList` has `numColumns={2}`. It cannot be changed while the list is shown, unless you also give the list a new `key`. `horizontal` makes a list that scrolls sideways.

### Never nest lists in the same direction

A `FlatList` inside a vertical `ScrollView` has endless room, so it believes that every row is visible and creates all of them. React Native warns: "VirtualizedLists should never be nested". Put the other content into `ListHeaderComponent` and `ListFooterComponent`. A horizontal list in a vertical one is fine.

### When FlatList is not enough

If fast scrolling shows blank areas, the rows are too slow to create. The performance lesson covers this step by step. **FlashList** is a library with almost the same props. It reuses the views of rows that leave the screen, and it is often faster with long and complex lists. Because it reuses rows, local state in a row must be reset when the item changes.

### Exercise

Users can select items by tapping. The rows do not change their look, although the state changes. Repair the code.

```tsx
const [selected, setSelected] = useState(new Set<string>());

function toggle(id: string) {
  selected.has(id) ? selected.delete(id) : selected.add(id);
  setSelected(selected);
}
```

### Solution

```tsx
function toggle(id: string) {
  setSelected((old) => {
    const next = new Set(old);
    if (!next.delete(id)) next.add(id);
    return next;
  });
}
```

The old code changed the same `Set`, so React saw no new value. Now each change makes a new one. The list also needs `extraData={selected}`, because the selection is not part of `data`. `delete` returns false when the id was not in the set, so one call checks and removes.

### Key points

- `FlatList` creates only rows near the screen, and `ScrollView` creates all.
- Keys must be stable and unique, and state that matters lives outside the rows.
- `extraData` tells the list about values that are not in `data`.
- Never put a vertical list inside a vertical `ScrollView`; use header and footer.
- Protect `onEndReached` against double calls, and remove duplicates.

### Questions

Question: Why does a FlatList use less memory than a ScrollView for a thousand rows?
Answer: FlatList creates only the rows near the visible part of the screen and can remove the others. A ScrollView creates all of its children at once.

Question: The selected row does not change its color in a FlatList. What is missing?
Answer: The list renders its rows again only if a prop changes. The selection is not part of data, so it must be passed as extraData, and it must be a new object after each change.

Question: Why is the index a bad key?
Answer: After an insert or a delete, the same index belongs to another item. React then keeps the state and views of the old row for the new item, and more rows are updated than needed.

Question: You put a FlatList in a ScrollView and the screen gets slow. Why?
Answer: The list gets unlimited height, so it treats all rows as visible and creates each one. Remove the ScrollView and move the other content into the header and footer of the list.

## Navigation with stacks and tabs
A phone app has no address bar and no links in the page. Screens lie on top of each other, and a gesture goes back. A navigation library manages this. **React Navigation** is the common base. **Expo Router** builds on it and creates the routes from your files.

### Files become routes

```text
app/
  _layout.tsx            Stack for the whole app
  (tabs)/
    _layout.tsx          Tabs
    index.tsx            /
    shopping.tsx         /shopping
  item/
    [id].tsx             /item/42
  add.tsx                /add
  +not-found.tsx         every unknown address
```

A name in brackets such as `(tabs)` groups files without changing the address. `[id]` is a parameter. A `_layout.tsx` is the frame for the files beside and below it.

```tsx
// app/_layout.tsx
import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="item/[id]" options={{ title: 'Product' }} />
      <Stack.Screen
        name="add"
        options={{ presentation: 'modal', title: 'Add product' }}
      />
    </Stack>
  );
}
```

```tsx
// app/(tabs)/_layout.tsx
import { Tabs } from 'expo-router';

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: 'Pantry' }} />
      <Tabs.Screen name="shopping" options={{ title: 'Shopping' }} />
    </Tabs>
  );
}
```

A **stack** puts a new screen on top. A **tab** navigator keeps several screens side by side. Here, the detail screen lies above the tabs, so it covers the tab bar. If it should keep the bar, put a stack inside the tab.

### Move and pass values

```tsx
import { Link, useLocalSearchParams, useRouter } from 'expo-router';

export function ItemLink({ id, name }: { id: string; name: string }) {
  return (
    <Link href={{ pathname: '/item/[id]', params: { id } }}>{name}</Link>
  );
}

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const item = useItem(id);
  if (!item) return <NotFound onBack={() => router.back()} />;
  return <ItemDetails item={item} onDeleted={() => router.back()} />;
}
```

| Call | Effect |
|---|---|
| `router.push('/add')` | put a screen on top |
| `router.back()` | go back one screen |
| `router.replace('/')` | replace the present screen, so back does not return to it |
| `router.dismissTo('/')` | close screens until this one |

Parameters are part of an address, so they are always **text**. `params: { count: 3 }` arrives as `'3'`. Pass an id and load the item by it. Do not pass a whole object. It would be a copy that gets old, and a link from outside could not contain it.

In React Navigation without Expo Router, you create navigators in code, and a screen gets `navigation` and `route`. The ideas are the same: `navigation.navigate('Item', { id })` and `route.params.id`.

### Screens stay mounted

This surprises web developers. When you push a detail screen, the list below it stays **mounted**. Its state and scroll position are kept, and its timers keep running. A tab also stays mounted after its first visit. So `useEffect` with an empty array does not run again when the user comes back. If something must happen on each visit, use the focus:

```tsx
import { useFocusEffect } from 'expo-router';

useFocusEffect(
  useCallback(() => {
    const stop = startLocationUpdates();
    return stop;
  }, []),
);
```

The effect starts when the screen gets the focus and cleans up when it loses it. `useCallback` is needed, or the effect restarts on each render. For data that may have changed, a shared store or a query cache is better than loading on every focus.

### Options of the header

A screen can set its own options from the inside, for example a title that depends on the data.

```tsx
<>
  <Stack.Screen options={{ title: item.name }} />
  <ItemDetails item={item} />
</>
```

### Back on Android

Android has a system gesture or button for back. The library handles it: it closes a modal, goes back or leaves the app. To protect a form with changes, use `usePreventRemove(hasChanges, callback)` from React Navigation, which also covers the swipe on iOS. `BackHandler` is only for special cases.

### Typed routes

With `"typedRoutes": true` under `experiments` in `app.json`, TypeScript knows all routes, and a wrong `href` is an error while you type. In React Navigation, you write a type with all screens and their parameters and pass it to the navigator.

### Exercise

After saving a new product on `/add`, the user should see the detail screen of the new product. Going back from there should lead to the list and not to the form. Which call do you use?

### Solution

```tsx
async function save(item: NewItem) {
  const id = await addItem(item);
  router.replace({ pathname: '/item/[id]', params: { id } });
}
```

`replace` puts the detail screen in the place of the form. With `push`, the form would still lie below, and going back would show it with the old text.

### Key points

- Stacks put screens on top of each other, and tabs hold them side by side.
- In Expo Router, files are routes, `[id]` is a parameter and `_layout.tsx` is the frame.
- Parameters are text, so pass an id and load the data.
- Covered screens stay mounted; use `useFocusEffect` for work that depends on being visible.
- `replace` removes the present screen from the way back.

### Questions

Question: What is the difference between push and replace?
Answer: push puts a new screen on top, and back returns to the old one. replace swaps the present screen, so back skips it. It is right after a sign-in or after saving a form.

Question: Why does useEffect not run again when the user goes back to a screen?
Answer: The screen was never removed. It stayed mounted under the other one. Use useFocusEffect for work that must run on each visit.

Question: Why should you pass only an id as a parameter?
Answer: Parameters are part of the address and arrive as text. A passed object is also a copy that can be out of date. With an id, the screen reads the present data, and deep links work in the same way.

Question: How would you show a detail screen without the tab bar?
Answer: Put the detail screen into the outer stack, beside the tab group. It then covers the tabs. If the tab bar should stay, put a stack inside the tab.

## Two platforms, safe areas, dark mode and accessibility
One code base does not mean one behavior. Users expect the habits of their system, phones have notches and rounded corners, and many people use dark mode or a screen reader. This lesson covers what makes an app feel right everywhere.

### Code for one platform

```tsx
import { Platform, StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  title: {
    fontSize: Platform.select({ ios: 17, default: 20 }),
    textAlign: Platform.OS === 'ios' ? 'center' : 'left',
  },
});
```

For larger differences, use two files. The bundler picks the right one, and the import has no ending.

```text
components/
  DatePicker.ios.tsx
  DatePicker.android.tsx
```

`import { DatePicker } from './DatePicker'` works on both. Give both files the same props type, or one side breaks unseen. `Platform.Version` is a number (the API level) on Android and a text such as `"18.1"` on iOS.

Keep such branches few and in small components, not spread over screens.

### Safe areas

Notches, rounded corners, status bars and the line at the bottom of the iPhone cover parts of the screen. On current Android versions, apps also draw behind the system bars. The library `react-native-safe-area-context` tells you how much space is covered.

```tsx
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function BottomBar({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: 12, paddingBottom: insets.bottom + 12 }}>
      {children}
    </View>
  );
}
```

The header and the tab bar of the navigation library already leave this space. If you also add the inset at the top, you get a double gap. For a screen without a header, use `<SafeAreaView edges={['top']}>` from the same library. The component with this name in `react-native` itself is outdated.

For lists, put the inset into `contentContainerStyle`, not around the list. Then the content scrolls behind the bar and can still be reached at the end.

### Dark mode

`useColorScheme()` returns `'light'` or `'dark'` and renders again when the system changes. In `app.json`, set `"userInterfaceStyle": "automatic"`, or the app always stays in one mode.

```tsx
const ThemeContext = createContext(lightColors);
export const useColors = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const colors = useColorScheme() === 'dark' ? darkColors : lightColors;
  return <ThemeContext value={colors}>{children}</ThemeContext>;
}

export function AppText(props: TextProps) {
  const colors = useColors();
  return <Text {...props} style={[{ color: colors.text }, props.style]} />;
}
```

`<ThemeContext value>` works from React 19 on; older code writes `<ThemeContext.Provider value>`. A component such as `AppText` replaces the missing inheritance: use it everywhere, and every text has the right color. Do not forget the colors of the navigation library and of the status bar.

### Accessibility

iOS has **VoiceOver** and Android has **TalkBack**. Both read the screen aloud and move from element to element.

| Prop | Meaning |
|---|---|
| `accessible` | treat this view and its children as one element |
| `accessibilityLabel` | the text to read, if the visible one is not enough |
| `accessibilityRole` | button, header, image, switch and others |
| `accessibilityState` | `{ disabled, selected, checked, expanded, busy }` |
| `accessibilityHint` | what will happen, if this is not clear |
| `accessibilityActions` | actions that replace a swipe |

```tsx
<Pressable
  accessibilityRole="checkbox"
  accessibilityLabel={`${item.name}, ${item.amount} pieces`}
  accessibilityState={{ checked: item.done }}
  onPress={() => toggle(item.id)}
>
  <Check visible={item.done} />
  <AppText>{item.name}</AppText>
</Pressable>
```

A `Pressable` is already one element, so its children are read together. The most common mistakes are icon buttons without a label, information that is shown only by color, touch areas that are too small, and swipe actions without another way. React Native also knows web names such as `role` and `aria-label`.

Test it yourself: switch on the screen reader, close your eyes and add a product. Ten minutes show more than any checklist.

### Languages

Dates, numbers and prices depend on the country. The `Intl` functions format them:

```typescript
const price = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});
console.log(price.format(1234567.5));
console.log(new Intl.PluralRules('en').select(1));
```

Output:
```text
₹12,34,567.50
one
```

`expo-localization` tells you the language of the phone, and a library such as i18next holds the texts. For Arabic and Hebrew the layout is mirrored. Use `paddingStart` and `marginEnd` instead of left and right, and flexbox does the rest.

### Exercise

A delete button is an icon only, 20 by 20 in size, in the top right corner of a screen without a header. Name what you would change.

### Solution

```tsx
const insets = useSafeAreaInsets();

<Pressable
  accessibilityRole="button"
  accessibilityLabel="Delete product"
  hitSlop={14}
  onPress={askBeforeDelete}
  style={{ position: 'absolute', top: insets.top + 8, end: 16 }}
>
  <TrashIcon size={20} color={colors.danger} />
</Pressable>
```

The inset keeps the button below the notch. `hitSlop` makes the touch area 48 by 48. The label tells a screen reader user what the icon means. `end` works for both reading directions. And a delete should ask first or offer to undo.

### Key points

- Use `Platform` for small differences and files with `.ios` and `.android` for large ones.
- Add insets only where no header or tab bar does it already.
- Take colors from a theme that follows `useColorScheme`.
- Icon buttons need a label, a role and a large enough touch area.
- Format dates and numbers with `Intl`, and use start and end for directions.

### Questions

Question: How do you write different code for iOS and Android?
Answer: For small values I use Platform.OS or Platform.select. For components that differ a lot, I make two files with the endings .ios.tsx and .android.tsx, and the bundler picks one. Both share one props type.

Question: What are safe area insets?
Answer: They are the distances at each side that are covered by a notch, rounded corners or system bars. The library react-native-safe-area-context provides them. You add them as padding where no navigation header or tab bar already does.

Question: How do you make a custom checkbox usable with a screen reader?
Answer: I use a Pressable with accessibilityRole checkbox, a label and accessibilityState with checked. The screen reader then says the name, the kind and the state, and a double tap toggles it.

Question: The app ignores the dark mode of the system. What do you check?
Answer: Whether userInterfaceStyle in the app config is automatic, and whether the colors come from useColorScheme and not from fixed values. A change of the config needs a new native build.
