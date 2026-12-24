---
title: Interview preparation
level: advanced
---

## Core React Native questions and code reviews
A React Native interview checks three things: do you know React, do you know phones, and can you find problems that lie between the two. This lesson shows the questions that come up most, and how a strong answer sounds.

### Short questions and the point that matters

| Question | The point of a good answer |
|---|---|
| How does React Native work? | JavaScript in Hermes, native views, connected through JSI |
| Old and new architecture? | JSON messages in a queue against direct calls; Fabric, Turbo Modules |
| `ScrollView` or `FlatList`? | all children at once against only the visible ones |
| Expo or plain React Native? | the same code; who takes care of the native project |
| Where do you store a token? | SecureStore, never AsyncStorage |
| What can an over-the-air update change? | JavaScript and pictures, no native code |
| Why does an animation stutter? | it depends on the busy JavaScript thread |
| How do you handle offline? | local database, a queue of changes, ids from the phone |
| How do you write code for one platform? | `Platform.select`, or files with `.ios` and `.android` |

Answer in one sentence, then give the reason, then a case from your own work. "I use FlatList for long lists, because it creates only the rows near the screen. In our order list, that cut the opening time, but we had to move the open state of the rows into the parent, because rows are removed."

### Review this screen

```tsx
export default function OrdersScreen() {
  const [orders, setOrders] = useState([]);
  const width = Dimensions.get('window').width;

  useEffect(async () => {
    const token = await AsyncStorage.getItem('token');
    const res = await fetch('http://api.example.com/orders?token=' + token);
    setOrders(await res.json());
  }, []);

  return (
    <ScrollView>
      <FlatList
        data={orders}
        renderItem={({ item, index }) => (
          <TouchableOpacity key={index} onPress={() => open(item)}>
            {item.count && <Text>{item.count}</Text>}
            <Image source={{ uri: item.photo }} />
          </TouchableOpacity>
        )}
      />
    </ScrollView>
  );
}
```

Go from dangerous to small:

1. The token is stored as plain text, sent in the address, where it lands in logs, and over plain HTTP. Use SecureStore, a header and HTTPS.
2. `useEffect` gets an async function, which returns a promise and not a cleanup. There is no cancel, no check of `res.ok` and no state for loading or error.
3. The `FlatList` in a `ScrollView` creates all rows. Remove the outer one.
4. The key belongs into `keyExtractor`, with the id and not the index.
5. `item.count &&` with 0 puts a number into the view and causes an error.
6. The picture has no size, so it is not visible.
7. `Dimensions.get` does not react to rotation, and the value is not used.
8. The row has no role or label for a screen reader. `useState([])` has the type `never[]`; give it a type.

If you find five of these and explain them well, you are good. Say also what you would ask: "Is the list long? Must it work offline?"

### Small coding tasks

**Debounce as a hook.** "Give back a value only when it has not changed for some time."

```tsx
export function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}
```

Each new value cancels the timer of the last one. Follow-up question: why a cleanup and not a flag? Because the cleanup also covers the removal of the component.

**Group for a SectionList.** "Turn a list of messages into sections by day, newest day first."

```typescript
type Message = { id: string; day: string; text: string };

export function toSections(messages: Message[]) {
  const days = new Map<string, Message[]>();
  for (const message of messages) {
    const list = days.get(message.day);
    if (list) list.push(message);
    else days.set(message.day, [message]);
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([title, data]) => ({ title, data }));
}

const sections = toSections([
  { id: '1', day: '2026-01-02', text: 'hi' },
  { id: '2', day: '2026-01-03', text: 'hello' },
  { id: '3', day: '2026-01-02', text: 'bye' },
]);
console.log(sections.map((s) => `${s.title}: ${s.data.length}`));
```

Output:
```text
[ '2026-01-03: 1', '2026-01-02: 2' ]
```

Dates in this form sort correctly as text. The function walks through the list once. Mention that you would keep the result in `useMemo` or calculate it when the data arrives.

### What to prepare

- Build a screen with a list, loading, error, refresh and a detail page from nothing in one hour. This is the most common practical task.
- Be able to draw the way from `setState` to the pixels.
- Have two stories ready: a performance problem that you measured and solved, and a bug that existed on only one platform.
- Know one weakness of your own project and what you would do about it.

### Exercise

Answer as in an interview, in at most five sentences: "Our list stutters. What do you do?"

### Solution

"First I look at a release build on a slow Android phone, because development builds are always slower. Then I check which thread is late: the JavaScript thread points to renders and heavy rows, the UI thread to pictures and shadows. For renders, I use the Profiler to see if rows render without need, and I make their props stable. For rows, I prepare texts early, load small pictures and set `getItemLayout` if the height is fixed. If this is not enough, I try FlashList and compare the numbers before and after."

### Key points

- Answer in one sentence, give the reason, and add a case of your own.
- In a review, start with security and data, then correctness, then speed and style.
- Many bugs come from the border between React and the phone: keyboard, permissions, app state, storage.
- Measure before you improve, and say so.

### Questions

Question: What would you say if someone asks how React Native works?
Answer: My JavaScript runs in the Hermes engine inside the app. React calculates what the screen should look like, and the renderer Fabric creates and changes real native views. JavaScript and native code call each other directly through JSI. The screen is drawn by the UI thread, which is separate from my code.

Question: When would you advise against React Native?
Answer: When the app is mostly 3D graphics or heavy processing of video, when it depends on new system features on the first day, or when the team has only native developers and one platform. For apps with forms, lists and data on both platforms, it saves much work.

Question: What do you do differently from a React web app?
Answer: I plan for lost connections, for an app that is paused or ended, for permissions and for old versions that stay installed. Lists must be virtualized, screens stay mounted under others, and a repair may need a store review.

Question: How would you share code between a web app and a mobile app?
Answer: Share types, rules, requests and stores in packages without any user interface. Screens are mostly separate, because navigation and layout differ. With React Native for Web, simple components can be shared too, if the design allows it.

## Scenario questions and mobile system design
Senior interviews give you an open situation. The interviewer wants to see an order in your thinking, questions before answers, and honest costs. Use this frame: ask, name the parts, go deep in the hard one, name failures, and say how you test and release.

### Case 1: a news app that must open fast and work in the subway

**Ask.** How many articles, with pictures or video, signed-in or not, how fresh must news be?

**Answer.** The list and the texts are stored in SQLite, and the pictures in the cache of the image library. At the start, the app shows the saved list at once and asks the server for changes since the last number it knows. The texts of the first 20 articles are loaded ahead when the phone is on Wi-Fi. The list uses pages with a cursor. The server delivers pictures in the needed size. An article that was open is restored after a restart, because its id is part of the route. For urgent news, a push with only the id arrives, and the app loads the rest. I would measure the cold start and the share of articles that open without a network.

### Case 2: a crash after an update over the air

**Situation.** Ten minutes after an update, crashes rise from 0.1 to 6 percent.

**Answer.** First I stop the damage: roll back the update, then look for the cause. I compare the crashes by platform, version and runtime version. If only old builds crash, the update used a native module that they do not have, so the rule for the runtime version is wrong. If all crash, it is a normal bug that our preview channel should have shown. Then I write down what would have prevented it: the fingerprint policy, a rollout to 5 percent with a pause, and an alarm on the crash rate.

### Case 3: "It works on iOS, but on Android ..."

| Complaint | Usual cause |
|---|---|
| the keyboard covers the input | other behavior of the window; set the keyboard view for Android |
| text is cut at the bottom | fonts have other heights; no fixed heights around text |
| a shadow is missing | iOS shadow styles; use `boxShadow` or `elevation` |
| the back gesture closes the app | a modal without `onRequestClose` |
| dates are wrong | parsing a text that is not ISO; use an ISO form or a library |
| requests fail | plain HTTP is blocked, or `localhost` is used |

I would add: test on both platforms during development, not at the end, and have a cheap Android phone on the desk.

### Case 4: design a chat

**Ask.** Groups, pictures, read marks, how long is the history, how many people?

**Answer.** Messages lie in SQLite with an id from the phone, a number from the server for the order, and a state: waiting, sent, failed. Sending writes to the database first, so the message appears at once. While the app is open, a WebSocket brings new messages. In the background it is closed, and pushes tell the user. After each connection, the app asks for everything after its last number, so nothing is missed. The list is inverted and loads older pages at its end. Pictures are made smaller, uploaded first, and the message carries their id. The hard parts are the order, duplicates and connections that break, and I would test exactly these with a fake server.

### Case 5: a legacy app on an old version

**Situation.** The app is three years behind, uses the old bridge, and has 40 packages, some of them abandoned.

**Answer.** I list the packages with native code and check each: is there a version for the New Architecture, a replacement, or can we remove it? Then I add a few flow tests for the most important jobs, because the unit tests will not notice native problems. I upgrade in steps of one or two versions, and release each step to users, so that a problem can be found easily. If the native folders have few manual changes, I move to generated ones with config plugins, which makes later upgrades cheap. I would tell the product owner honestly that this takes weeks and what it brings: store rules met, security repairs, and new packages usable again.

### Case 6: battery and data

**Situation.** Users say that the app uses much data and battery.

**Answer.** I look for what runs without a reason: a location request that is never stopped, polling every few seconds, a screen under the stack whose timers go on, large pictures, a video that loads by itself. I count requests during five minutes of doing nothing; the right number is close to zero. Repairs: stop work when a screen loses focus, replace polling by a push or a socket, load only changes, and add cache headers on the server.

### Questions that you can ask them

- How do you test on devices, and how often do you release?
- Do you use Expo or your own native projects, and who maintains the native part?
- What do you do when an update goes wrong?
- Which part of the app would you most like to rewrite?

### Exercise

Design in eight steps: an app for a delivery driver. It shows today's stops, works in areas without a signal, takes a photo as a proof and sends the position every minute while the driver is working.

### Solution

1. Ask: how many stops per day, can the office change the plan, how exact must the position be, who may see it?
2. Data: stop, proof (photo, time, position), change. Ids for proofs are made on the phone.
3. In the morning on Wi-Fi, all stops and addresses are loaded into SQLite. The list shows only local data.
4. "Delivered" writes a change and the photo file, and the next stop opens at once.
5. A queue sends photos first and then the changes, in order, and each has an id against duplicates.
6. The position needs the permission for the background and a visible notification on Android. It starts with the shift and ends with it, and the points are collected and sent together.
7. If the office changes the plan, a push asks the app to sync. Finished stops are never overwritten.
8. Test in airplane mode, with an empty battery warning, with a stopped app and over a whole shift. Watch battery use and proofs that were not sent by evening.

### Key points

- Ask first, then name data, flow, the hard part, failures and tests.
- Stop the damage before you look for the cause.
- Offline tasks share one design: local database, a queue in order, ids from the phone.
- Platform differences mostly concern the keyboard, fonts, shadows, back and the network.
- Say what your solution costs.

### Questions

Question: How do you design a feature that must work without a network?
Answer: The screen reads and writes a local database. Changes go into a queue with ids from the phone and are sent in order later. The server ignores ids that it knows. I decide on a rule for conflicts and show the user what is still waiting.

Question: Crashes rise right after an over-the-air update. What is your first step?
Answer: Go back to the last good update, so that no more users are affected. Then I compare the crashes by platform and runtime version to see if the update met builds without the needed native code, and I repair the process as well.

Question: Why does a chat need a number from the server for each message?
Answer: Clocks of phones differ, so times cannot give a safe order. The number is the same for all devices. The app can also ask for everything after the last number it has, which closes gaps after a lost connection.

Question: How would you plan an upgrade over several versions of React Native?
Answer: Check all native packages first, protect the main flows with tests on devices, then move in small steps and release each. Remove abandoned packages early, and prefer generated native folders, so that the next upgrade is easier.
