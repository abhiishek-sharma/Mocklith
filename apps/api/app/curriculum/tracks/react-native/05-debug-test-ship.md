---
title: Debug, test and ship
level: intermediate
---

## Find and fix problems
An error in a React Native app can come from four places: your JavaScript, the native code of a library, the bundler or the build. The first step is always to find out which one it is, because each has its own tools.

### Where did it come from?

| What you see | Where to look |
|---|---|
| red screen with a file and a line of yours | JavaScript error, read the first line and the stack |
| yellow or gray box at the bottom | warning; read it, it is often a real bug |
| "Unable to resolve module" | Metro: a missing package or a wrong path |
| the app closes without a message | native crash: Xcode or Logcat |
| the build stops | Gradle, CocoaPods or Xcode; read the first error, not the last |
| "native module cannot be found" | the library is not in this build, so build again |

The last line is the most common trap. If you install a library with native code, reloading is not enough. The code must be compiled into the app: `npx expo run:ios`, `npx expo run:android` or a new development build.

### React Native DevTools

Press `j` in the terminal of the development server, or choose "Open DevTools" in the developer menu. You open this menu with a shake of the phone, `Cmd+D` in the iOS Simulator or `Cmd+M` (`Ctrl+M`) in the Android emulator.

- **Console** shows `console.log` and lets you run code in the app.
- **Sources** stops at breakpoints and shows all variables. The line `debugger;` in the code does the same.
- **Network** lists requests, in current versions.
- **Components** and **Profiler** come from React: props, state and what rendered why.
- **Memory** records what fills the memory of JavaScript.

The older remote debugging in a normal browser is gone. It ran your code in another engine, so some bugs disappeared as soon as you looked for them.

### Native logs

```bash
adb logcat '*:E'
xcrun simctl spawn booted log stream --level=error
```

The first command shows errors of a connected Android device, and the second those of the running iOS Simulator. In a crash on Android, look for `FATAL EXCEPTION` and then for `Caused by`. For iOS, open the project in Xcode and run it there, or read the crash report under Devices and Simulators.

### Clean up, from light to heavy

Strange errors after an update often come from old files. Clean step by step, not everything at once.

1. Start the bundler with an empty cache: `npx expo start --clear`.
2. Check the versions: `npx expo-doctor` and `npx expo install --check`.
3. Delete `node_modules` and install again.
4. Remove the app from the phone and build it again.
5. If the native folders are generated, create them again: `npx expo prebuild --clean`.

### Errors that everyone meets

- **"Text strings must be rendered within a Text component."** A text or a 0 stands directly in a `View`.
- **"Invariant Violation: requireNativeComponent ... was not found"** or a missing Turbo Module. The library is not in the build.
- **"Rendered more hooks than during the previous render."** A hook stands after an early `return` or in a condition.
- **Works in development, fails in release.** Look for a missing environment variable, a permission, plain HTTP, code behind `__DEV__`, or names that R8 has removed. Test the release variant: `npx expo run:android --variant release` or `npx expo run:ios --configuration Release`.

### Errors of your users

You cannot stand beside each user. Two things help.

An **error boundary** catches errors while rendering and shows something better than an empty screen. In Expo Router, export a component named `ErrorBoundary` from a route file.

```tsx
import type { ErrorBoundaryProps } from 'expo-router';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
      <Text>Something went wrong on this screen.</Text>
      {__DEV__ && <Text>{error.message}</Text>}
      <PrimaryButton label="Try again" onPress={retry} />
    </View>
  );
}
```

It does not catch errors in event handlers or promises. For these, and for native crashes, use a crash reporting service such as Sentry. In a release, JavaScript is compressed, so a stack trace is unreadable without **source maps**. Upload them with each build and each update. Add what helps to repeat the error: app version, update id, device, the last screens. Never send tokens or personal texts.

### A method for hard bugs

1. Repeat it. Write down the exact steps, the device and the version.
2. Make it smaller: remove parts until it disappears.
3. Say a cause, and test exactly that.
4. Change one thing at a time.
5. When it is repaired, write a test so that it does not come back.

`git bisect` finds the commit that brought the error, if you can say for each version whether it is good or bad.

### Exercise

After `npx expo install expo-haptics`, the app shows "Cannot find native module 'ExpoHaptics'". Reloading does not help. Your colleague says it works in Expo Go. Explain both facts.

### Solution

Expo Go already contains the native code of this module, so only JavaScript was missing there. Your development build was made before the installation, and it does not contain the module. Reloading brings new JavaScript but no native code. Build the app again with `npx expo run:android` or make a new development build. The rule: a package with native code needs a new build, and a package with only JavaScript does not.

### Key points

- First decide if the error is in JavaScript, native code, the bundler or the build.
- After installing a native library, build again; a reload is not enough.
- React Native DevTools shows logs, breakpoints, components and the profiler.
- Clean caches step by step.
- Error boundaries catch render errors, and crash reports need source maps.

### Questions

Question: The app closes at once without a red screen. How do you find the cause?
Answer: This is a native crash, so JavaScript tools show nothing. On Android I read Logcat and look for FATAL EXCEPTION and Caused by. On iOS I run the app from Xcode or open the crash report.

Question: A function works in development and fails in the release build. What do you check?
Answer: I run the release variant on a device and read the native log. Usual causes are missing environment variables, blocked plain HTTP, permissions, code that depends on __DEV__, and native names removed by R8.

Question: What does an error boundary not catch?
Answer: Errors in event handlers, in timers and in promises, and native crashes. It covers only errors while React renders. Handle the others with try and catch and with a crash reporting service.

Question: What are source maps for?
Answer: The release bundle is compressed and compiled, so a stack trace shows meaningless positions. A source map connects them with your files and lines. It must belong to exactly this build or update.

## Test logic, components and whole flows
An app has more ways to break than a website: two systems, many devices, no quick repair after the release. Tests that run on each change protect you. There are three levels, and each has its place.

| Level | Tool | Speed | Finds |
|---|---|---|---|
| functions and stores | Jest | very fast | wrong rules |
| components | React Native Testing Library | fast | wrong behavior of a screen |
| whole app | Maestro or Detox | slow | broken connections, native problems |

### Functions first

Move rules out of components, and test them without React.

```typescript
export type Item = { id: string; name: string; goodUntil: string | null };

export function expiresSoon(items: Item[], today: string, days = 3): Item[] {
  const limit = new Date(today);
  limit.setUTCDate(limit.getUTCDate() + days);
  const last = limit.toISOString().slice(0, 10);
  return items
    .filter((i) => i.goodUntil !== null && i.goodUntil <= last)
    .sort((a, b) => a.goodUntil!.localeCompare(b.goodUntil!));
}

const items: Item[] = [
  { id: '1', name: 'Milk', goodUntil: '2026-03-02' },
  { id: '2', name: 'Salt', goodUntil: null },
  { id: '3', name: 'Rice', goodUntil: '2027-01-01' },
  { id: '4', name: 'Eggs', goodUntil: '2026-02-28' },
];
console.log(expiresSoon(items, '2026-02-28').map((i) => i.name));
```

Output:
```text
[ 'Eggs', 'Milk' ]
```

The day is a parameter. A function that reads the clock itself gives other results tomorrow.

### Set up Jest

`npx expo install jest-expo jest @types/jest --dev`, then add this to `package.json`:

```json
{
  "scripts": { "test": "jest" },
  "jest": {
    "preset": "jest-expo",
    "setupFiles": ["./jest.setup.ts"]
  }
}
```

Jest runs in Node.js, not on a phone. There are no native modules. `jest-expo` brings replacements for most Expo modules, and other libraries often have a ready mock. If you see "Cannot use import statement outside a module", a package in `node_modules` is not translated yet. Add it to the exceptions in `transformIgnorePatterns`.

### Component tests

React Native Testing Library renders a component and lets you use it like a person.

```tsx
import { render, screen, userEvent } from '@testing-library/react-native';
import { AddForm } from '../AddForm';

test('saves a product with a clean name and a number', async () => {
  const onSave = jest.fn();
  const user = userEvent.setup();
  await render(<AddForm onSave={onSave} />);

  await user.type(screen.getByLabelText('Name'), ' Tea ');
  await user.type(screen.getByLabelText('Amount'), '2,5');
  await user.press(screen.getByRole('button', { name: 'Save' }));

  expect(onSave).toHaveBeenCalledWith({ name: 'Tea', amount: 2.5 });
});

test('explains a wrong amount and does not save', async () => {
  const onSave = jest.fn();
  const user = userEvent.setup();
  await render(<AddForm onSave={onSave} />);

  await user.type(screen.getByLabelText('Name'), 'Tea');
  await user.press(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  expect(onSave).not.toHaveBeenCalled();
});
```

- Search by role, label or text, as a user or a screen reader would. `getByTestId` is the last choice.
- `getBy` throws if nothing is found, `queryBy` returns null, which you need to check that something is absent, and `findBy` waits until it appears.
- Newer versions of the library render asynchronously, so `await render(...)` is right; with older ones it does no harm.
- Check what the user sees or what the component reports, not its inner state.

A component that needs a theme or a query client gets it in a small helper `renderApp(ui)` that wraps it in all providers. Give each test a new `QueryClient` with `retry: false`, or an error test waits through all attempts.

### Replace the network

Do not mock `fetch` in each test. The library **MSW** answers requests at the border, so your real code for requests is tested as well. For a single module, `jest.mock('../api', () => ({ getItems: jest.fn() }))` is enough. Mock your own small modules, not deep parts of React Native.

### Whole flows on a device

**Maestro** reads simple YAML files and controls a real app on a simulator or phone.

```yaml
appId: com.example.pantry
---
- launchApp:
    clearState: true
- tapOn: "Add product"
- tapOn: "Name"
- inputText: "Tea"
- tapOn: "Amount"
- inputText: "2"
- tapOn: "Save"
- assertVisible: "Tea"
```

It waits by itself until an element appears. **Detox** is another tool. Its tests are written in JavaScript, and it knows when the app is idle. These tests are slow and break more easily, so write few: sign in, the main job of the app, payment. Run them against a release build before each release.

### What to test

Test rules with many cases. Test each screen for loading, error, empty and content. Test one flow per important job. Large snapshots of whole screens are of little use, because they change all the time, and people accept the changes without reading.

### Exercise

Write a component test: a list gets `status: 'failed'`. The user sees a button "Try again", and pressing it calls `onRetry` once.

### Solution

```tsx
test('offers a retry after an error', async () => {
  const onRetry = jest.fn();
  const user = userEvent.setup();
  await render(
    <ItemsContent state={{ status: 'failed', reason: 'offline' }}
      onRetry={onRetry} />,
  );

  await user.press(screen.getByRole('button', { name: 'Try again' }));

  expect(onRetry).toHaveBeenCalledTimes(1);
});
```

This is easy because `ItemsContent` gets its state as a prop. If it loaded the data itself, the test would have to break the network first.

### Key points

- Put rules into functions with all inputs as parameters, also the date.
- Component tests search by role, label and text and check what the user sees.
- Native modules do not exist in Jest, so they are replaced by mocks.
- Keep tests of the whole app few, and run them on a release build.

### Questions

Question: Why does a test with a native module fail in Jest?
Answer: Jest runs in Node.js, where no native code exists. The module must be replaced by a mock. jest-expo brings many of them, and libraries often ship their own.

Question: What is the difference between getBy, queryBy and findBy?
Answer: getBy returns the element or throws at once. queryBy returns null if there is none, so it is right for checking absence. findBy returns a promise and waits until the element appears.

Question: Which tests would you write for a sign-in screen?
Answer: Function tests for checking the input, component tests for the error message, the blocked button while sending and the call with the right data, and one flow on a device that signs in and reaches the first screen.

Question: Why are large snapshots a weak kind of test?
Answer: They fail at every small change of the look, and people update them without reading. They also do not say what is important. A test that checks one behavior with a clear name is more useful.

## Security in React Native apps
Everything that you ship can be read. Everything that arrives can be faked. These two sentences lead to most rules of this lesson.

### The bundle is public

An app file is a ZIP archive. The JavaScript in it is compiled to bytecode by Hermes, but all texts stay readable, and tools can turn the rest into code again.

```bash
unzip -o app-release.apk -d content
strings content/assets/index.android.bundle | grep -i "api_key"
```

So no secret belongs in the app: no key of a paid service, no database password, no OAuth client secret. The names of environment variables mislead people. Every variable that starts with `EXPO_PUBLIC_` is written into the bundle as plain text when it is built.

```typescript
const BASE = process.env.EXPO_PUBLIC_API_URL; // fine: an address is public
```

For a call that needs a secret, your server is in the middle. The app calls your server with the session of the user, and the server calls the service with the key. Some keys are made for apps, such as those for maps. Limit them to your app id and signature in the console of the service.

### Data on the phone

| Data | Place |
|---|---|
| refresh token | SecureStore |
| access token | memory |
| personal lists | SQLite; encrypt it if the data is sensitive |
| password | nowhere |

Watch the side ways out of the app: logs, crash reports, analytics, the clipboard, notifications on the lock screen, and the picture of the app in the list of recent apps. Remove `console.log` with personal data from releases; a Babel plugin can do this. `expo-screen-capture` prevents screenshots of single screens.

`expo-local-authentication` asks for a fingerprint or a face. This proves only that the phone says yes. Better, store the token with `requireAuthentication: true` in SecureStore, so the system gives it out only after the check.

### The way to the server

Use HTTPS only. Both systems block plain HTTP by default, so do not add a general exception. **Certificate pinning** protects against false certificates, but a changed key on the server locks out all users of old versions. Use it only with a backup key and a plan.

### Input from outside

- **Deep links and push data** can come from anyone. Check the form, and never perform an action such as "delete" or "pay" directly from a link.
- **WebView.** Load only addresses that you know, and check each new one in `onShouldStartLoadWithRequest`. `injectedJavaScript` and `onMessage` connect the page with your app, so treat each message as foreign input.

```tsx
const ALLOWED = 'https://help.example.com';

function isAllowed(address: string): boolean {
  try {
    return new URL(address).origin === ALLOWED;
  } catch {
    return false;
  }
}

export const HelpPage = () => (
  <WebView
    source={{ uri: `${ALLOWED}/app` }}
    originWhitelist={[ALLOWED]}
    onShouldStartLoadWithRequest={({ url }) => isAllowed(url)}
  />
);
```

Compare the whole origin. A test with `startsWith('https://help.example.com')` also accepts `https://help.example.com.attacker.example`.

- **SQL.** Use parameters.
- **`eval`.** Never run code that arrives as text.

### The server decides

A user can change the app on their own phone: hide a check, change a price, unlock a paid function. So the server must check every right, every price and every limit. A check in the app is there for a good experience.

Services such as App Attest on iOS and Play Integrity on Android tell your server whether a request seems to come from your real app. They make abuse harder, but they are not a proof.

### Packages

A typical app has more than a thousand packages, and each of them can run code. Commit the lock file, install with `npm ci` in the build, read what a new package does and how well it is cared for, and update regularly. Give the CI system only the rights it needs. An attacker who controls your update channel controls the app on every phone, so protect the account for over-the-air updates like the one for the store, and use signed updates if you can.

### Exercise

A colleague wrote: "The key for the payment service is safe. It is in `.env`, `.env` is in `.gitignore`, and Hermes compiles the code." Answer in three sentences and give the right design.

### Solution

`.gitignore` protects only the repository, but the build copies the value into the bundle. Hermes bytecode keeps texts readable, so anyone who downloads the app can find the key with a simple search. The key must be replaced now, because it counts as known.

Right design: the app asks your server to start a payment for an order. The server knows the user, calculates the price itself, calls the payment service with the secret key and returns a one-time token for this payment. The app passes the token to the payment library. A changed app can then neither read the key nor choose a price.

### Key points

- Nothing in the bundle is secret, also not `EXPO_PUBLIC_` variables.
- Tokens belong in SecureStore, and personal data stays out of logs and reports.
- Check links, push data and messages from web pages.
- Compare the full origin of an address, not its beginning.
- The server checks every right and every price.

### Questions

Question: Where do you put an API key that must stay secret?
Answer: On a server. The app calls your server with the session of the user, and the server adds the key. Anything in the app, also from environment variables, can be read from the bundle.

Question: Does Hermes bytecode protect the source code?
Answer: No. It is a format for a faster start. Texts are directly readable, and tools can rebuild much of the logic. Treat the code as public.

Question: What do you check when a WebView talks to your app?
Answer: That only known addresses load, by comparing the whole origin, and that each message has an expected form. A message must not start a dangerous action without a confirmation by the user.

Question: Is a fingerprint check in the app enough to protect a payment?
Answer: No. The app only learns that the phone accepted someone, and a changed app can skip this step. The server must ask for a proof, for example a token or key that the system releases only after the check.

## Expo config, native builds and upgrades
Sooner or later you need more than JavaScript: another icon, a permission, a library with native code. This lesson explains how the native side of your project is made and how you keep it up to date.

### Two kinds of folders

An app has the native projects `ios/` (Xcode) and `android/` (Gradle). There are two ways to handle them.

**Generated.** You do not have the folders in your repository. `app.json` describes the app, and `npx expo prebuild` creates the folders from it. Expo calls this **Continuous Native Generation**. You never edit the folders by hand, because the next run overwrites them.

**Owned.** The folders are in the repository, and you change them yourself. This gives full control, but each upgrade must be done by hand.

Prefer the first way. An upgrade is then mostly a new version number and a new `prebuild`.

### The config

```typescript
import type { ExpoConfig } from 'expo/config';

const isDev = process.env.APP_VARIANT === 'development';
const appId = isDev ? 'com.example.pantry.dev' : 'com.example.pantry';

const config: ExpoConfig = {
  name: isDev ? 'Pantry (dev)' : 'Pantry',
  slug: 'pantry',
  version: '1.4.0',
  scheme: 'pantry',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  ios: { bundleIdentifier: appId },
  android: { package: appId },
  plugins: [
    'expo-router',
    ['expo-camera', { cameraPermission: 'Scan the barcode of a product.' }],
  ],
};

export default config;
```

This is `app.config.ts`, the version of `app.json` that can calculate. Two different ids let the development app and the store app live on one phone.

A **config plugin** is a function that changes the native projects while they are generated: it adds a line to `Info.plist`, a permission to the manifest or a setting to Gradle. Many libraries bring one. For a single value you can write your own:

```typescript
import { type ConfigPlugin, withInfoPlist } from 'expo/config-plugins';

export const withHighFrameRate: ConfigPlugin = (config) =>
  withInfoPlist(config, (inner) => {
    inner.modResults.CADisableMinimumFrameDurationOnPhone = true;
    return inner;
  });
```

### Which build do I need?

| Change | Reload | New native build |
|---|---|---|
| TypeScript, pictures in the bundle | yes | no |
| package with only JavaScript | yes | no |
| package with native code | no | yes |
| icon, name, permission, plugin | no | yes |
| new Expo or React Native version | no | yes |

You can build on your own computer or in the cloud:

```bash
npx expo run:ios
npx expo run:android --device
npx eas-cli@latest build --profile development --platform all
```

**EAS Build** builds in the cloud, so you can make an iOS app without a Mac. `eas.json` holds the profiles:

```json
{
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "env": { "APP_VARIANT": "development" }
    },
    "preview": { "distribution": "internal", "channel": "preview" },
    "production": { "channel": "production", "autoIncrement": true }
  }
}
```

`developmentClient` makes a development build with the developer menu. `internal` gives a link for testers. Developers who only write TypeScript can use one development build for weeks.

### Signing

iOS needs a certificate and a **provisioning profile**, which connects the app, the certificate and the allowed devices. Android needs a **keystore**. EAS can create and keep them. Whoever keeps them, make sure that more than one person can reach them.

### Upgrade without fear

An Expo SDK version fixes the versions of React Native, React and all Expo modules that fit together. Move one SDK version at a time.

1. Read the release notes for changes that break something.
2. Make sure that your work is committed and the tests pass.
3. `npx expo install expo@latest`, then `npx expo install --fix`.
4. `npx expo-doctor`. It also warns about libraries that do not support the New Architecture.
5. Generate the native folders again and build both platforms.
6. Test the main flows on real devices, also in a release build.

Upgrade two or three times a year. If you wait for two years, you pay for all changes at once, and the stores require newer system versions in any case.

With owned folders, the web page "React Native Upgrade Helper" shows the differences between two versions of the template, which you then copy by hand.

When a library breaks, first look in its repository for a newer version. For an urgent repair, `patch-package` keeps a small change to a package in your repository. Write down why it exists, and remove it when the library is repaired.

### Exercise

Sort: which changes need a new build in the store, and which can be sent as an update of the JavaScript? (a) a wrong text, (b) a new icon, (c) a new library that vibrates, (d) a wrong calculation, (e) a new sentence in the camera dialog.

### Solution

(a) and (d) are only JavaScript, so an over-the-air update is enough. (b), (c) and (e) are part of the native app. The icon and the sentence for the dialog are in the native projects, and the library brings native code. They need a new build and a review. If a JavaScript update already used the new library, old apps would crash, because the code is missing there. The next lesson shows how the runtime version prevents this.

### Key points

- Describe the app in the config and let Expo generate the native folders.
- Config plugins change the native projects, so do not edit generated files.
- Native code, permissions and icons need a new build, and JavaScript does not.
- Upgrade one SDK version at a time with `expo install --fix` and `expo-doctor`.

### Questions

Question: What does prebuild do?
Answer: It creates the ios and android folders from the app config, the plugins and the installed packages. Manual changes in generated folders are lost at the next run, so changes belong in the config or in a plugin.

Question: What is a config plugin?
Answer: A function that changes the native projects while they are generated, for example by adding a permission or a line in Info.plist. Libraries use it, so you do not have to edit native files by hand.

Question: When do you need a new native build and when only a reload?
Answer: Changes to JavaScript and bundled pictures need a reload. Native libraries, permissions, icons, plugins and a new React Native version need a new build, because they change the compiled app.

Question: How do you upgrade a React Native app safely?
Answer: One version at a time. Read the notes, install fitting versions with expo install, run expo-doctor, build both platforms and test the main flows on devices. Regular small upgrades cost less than one large one.

## Release to the stores and update over the air
The stores stand between you and your users. A review takes hours or days, and an installed version cannot be taken back. Over-the-air updates make small repairs faster. This lesson shows the whole way.

### Build and send

```bash
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --platform ios
npx eas-cli@latest submit --platform android
```

For iOS you get an `.ipa` file, and for Android an app bundle, `.aab`. You need a paid developer account at both stores. There are two version numbers.

| Number | iOS | Android | Rule |
|---|---|---|---|
| for users | `version` | `version` | such as 1.4.0 |
| for the store | `buildNumber` | `versionCode` | must grow with every upload |

### Test groups first

On iOS, **TestFlight** gives the build to your team and to invited testers. On Google Play, there are the internal, closed and open tracks. New personal developer accounts on Play must first run a closed test with a group of testers for a time. Plan this in, because it delays the first release.

### The review

Common reasons for a refusal:

- the app crashes or shows an empty screen for the tester
- a sign-in is needed, and you gave no test account
- a permission has no clear reason
- users can create an account but cannot delete it in the app
- digital goods are sold without the payment system of the store, where its rules demand it
- the form about collected data does not fit what the app and its libraries really do

Read the message, repair exactly that and answer politely. You can also explain or appeal.

### Release in steps

Give the new version to a small part of the users first: a **staged rollout** on Play, a **phased release** on the App Store. Watch crashes, ANRs and reviews. Stop if something is wrong. To go back, you must publish the old code with a higher build number, which needs another review on iOS. So put risky functions behind a flag that the server controls.

### Over-the-air updates

`expo-updates` lets a published app load new JavaScript and pictures without the store.

```bash
npx eas-cli@latest update --channel production \
  --message "Fix the total in the shopping list"
```

At the start, the app asks whether there is an update for its **channel** and its **runtime version**. It loads it in the background, and by default uses it at the **next** start. So users may see the old code once more.

The **runtime version** names the native side of a build. An update reaches only builds with the same runtime version. This prevents the worst case: new JavaScript calls a native function that an old app does not have, and the app crashes at the start. You can choose the rule in the config:

```json
{
  "expo": {
    "runtimeVersion": { "policy": "fingerprint" },
    "updates": { "url": "https://u.expo.dev/your-project-id" }
  }
}
```

With `appVersion`, the runtime version is the same as `version`, and you must raise it whenever native code changes. With `fingerprint`, it is calculated from everything that influences the native side, so you cannot forget it.

What you may send this way: repairs and small changes. The rules of the stores do not allow an update that changes the purpose of the app or avoids the review.

An update can break the app just as a release can. Test it on the `preview` channel first, roll it out to a part of the users with `--rollout-percentage`, and know how to go back: `eas update:rollback`. If the new code crashes right after the start, `expo-updates` can return to the version before.

### Old versions stay alive

Some users never update. So:

- The server must understand old apps for a long time. Add fields, and do not rename or remove them.
- Send the app version with each request, so you know who still uses what.
- Build a check into the first version: the server names the lowest supported version, and the app shows a friendly "please update" screen. You cannot add this later to apps that are already installed.

```typescript
export function isOlder(version: string, minimum: string): boolean {
  const a = version.split('.').map(Number);
  const b = minimum.split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  return false;
}

console.log(isOlder('1.9.0', '1.10.0'), isOlder('2.0', '2.0.0'));
```

Output:
```text
true false
```

A comparison of the texts would be wrong, because `'1.9.0' < '1.10.0'` is false for texts.

### Automate it

On each pull request: types, lint, tests. On each merge: a preview update for testers. On a version tag: a production build and an upload. Keep keys in the secret store of the CI system. A written list for the last steps, with screenshots, notes and test account, saves you at the tenth release.

### Exercise

An update over the air uses `expo-haptics`, which was added yesterday. Some users report a crash at the start. The policy is `appVersion`, and the version was not raised. Explain, and say what you do now and later.

### Solution

The old builds have the same version, so also the same runtime version. They received JavaScript that needs a native module which they do not contain. Now: go back with `eas update:rollback` or publish the last good update again. Then raise the version, make a new build with the module, and send it to the stores. Later: use the `fingerprint` policy, so that a new native library always leads to a new runtime version, and test each update on the released build before it goes out.

### Key points

- Every upload needs a higher build number, and installed versions cannot be taken back.
- Test groups, staged rollouts and flags limit the damage of a mistake.
- Over-the-air updates change JavaScript and pictures, never native code.
- The runtime version keeps updates away from builds that do not fit.
- The server must support old apps, and a check for the lowest version belongs in the first release.

### Questions

Question: Can you fix a bug with an over-the-air update if the fix needs a new native library?
Answer: No. Such an update replaces only JavaScript and assets. A new native library needs a new build that users install, usually through the app store.

Question: What is the runtime version for?
Answer: It names the native side of a build. An update is delivered only to builds with the same runtime version, so new JavaScript never meets an app that lacks the native code it needs.

Question: An update is published, but users still see the old text after opening the app. Is it broken?
Answer: Probably not. By default, the app starts with the code it has and loads the update in the background. It is used at the next start. You can ask the user to restart or reload in code, if it is urgent.

Question: How do you react when a new version crashes for some users?
Answer: Stop the rollout. If the cause is in JavaScript, go back or send a repaired update. If it is native, publish a repaired build with a higher number. A remote flag can switch the broken function off at once.
