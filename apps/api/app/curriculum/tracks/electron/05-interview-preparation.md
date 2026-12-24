---
title: Interview preparation
level: advanced
---

## Electron compared, and the core questions
Interviewers want to know if you can defend the choice of Electron, and if you understand its borders. This lesson gives you the comparisons and the short answers. The next one trains longer cases.

### The one-minute explanation

"Electron runs web technology as a desktop app. Each app ships Chromium for the pages and Node.js for the system. A main process controls windows and has full access. Each page runs in its own sandboxed renderer process. They talk through messages, and a preload script exposes a narrow set of functions. The strength is one code base with the same engine everywhere. The cost is size, memory and the duty to ship security updates."

If you can say this freely, half of the usual questions are already answered.

### Alternatives

| Approach | Page engine | System side | Strong at | Weak at |
|---|---|---|---|---|
| Electron | ships Chromium | JavaScript in Node.js | same behavior everywhere, large ecosystem | size and memory |
| Tauri | web view of the system | Rust | small downloads | pages differ between systems |
| native, one app per system | none | Swift, C#, C++ and others | speed, perfect fit to the system | several code bases |
| Flutter, Qt | draws its own interface | Dart, C++ | one code base, fast drawing | less reuse of web skills |
| progressive web app | the user's browser | very limited | no installer, instant updates | no full access to the system |

A **web view of the system** is a browser part that the operating system provides. It makes apps small, because nothing is shipped. But you must test with different engines and with old versions that you do not control. Electron is the opposite: you choose the version, and you are responsible for it.

A mature answer names conditions. For an editor with many extensions and a team of web developers, Electron is reasonable. For a small background tool on millions of weak laptops, it is not. If the app needs no files, no tray and no offline mode, ask first whether a website is enough.

### Questions about borders

These come up in nearly every interview.

- **Which code may read a file?** The main process, a utility process, and in a limited way nothing else. The page asks.
- **What is in the preload script?** Only the bridge. No logic, no secrets, no checks that matter.
- **What travels over IPC?** Copies made with structured clone. No functions, no live objects.
- **What is shared between windows?** Nothing directly, apart from browser storage of the same session. The main process is the place for shared state.
- **What blocks what?** A busy page blocks itself. A busy main process blocks everybody.

### Terms in one sentence

| Term | Meaning |
|---|---|
| `webContents` | the object in the main process that stands for one page |
| session | cookies, cache, storage and permissions that a group of pages shares |
| context isolation | separate JavaScript worlds for page and preload script |
| sandbox | limits that the operating system sets on a renderer process |
| asar | an archive with the code of the app, readable by anyone |
| notarization | the scan of a signed app by Apple |
| fuse | a switch in the Electron program, set at packaging time |
| native module | a package with compiled code, tied to a version |
| utility process | an extra process with Node.js, started by the main process |

### What has changed over time

Old articles and old code bases show things that you should recognize but not repeat.

- The `remote` module let pages call the main process as if it were local. It was slow, because each access was a blocking message, and unsafe. It was removed from Electron. Replace each use with a named message.
- `nodeIntegration` was once on by default. Today it is off, and isolation and sandbox are on.
- `BrowserView` was replaced by `WebContentsView`.
- `file.path` on dropped files was replaced by `webUtils.getPathForFile`.

"How would you update an app from an old Electron version?" is a popular question. Go in steps of one or a few major versions, and read the breaking changes for each. First build a set of tests with Playwright for the main paths. Replace `remote`, then turn on context isolation, then the sandbox, window by window. Rebuild native modules or replace old ones. Release to a small group.

### Exercise

Your manager asks: "Our web app should become a desktop app. Is it just wrapping?" Prepare an answer in five sentences.

### Solution

"We can show the existing web app in a window within a day, but that alone gives the user little more than a browser tab. The value comes from what a website cannot do: working offline, files, notifications, a tray icon, global shortcuts. Each of these needs design, a safe interface between page and system, and tests on three systems. We also take on lasting work: signing, installers, automatic updates and new Electron versions for security. So I suggest that we first name the two or three desktop features our users need, and then compare Electron with an installable web app."

### Key points

- Explain Electron through its two engines, its processes, the message border and its costs.
- Compare by conditions: who builds it, for whom, on which machines, with which system features.
- Know the replaced parts: `remote`, Node.js in pages, `BrowserView`, `file.path`.
- Wrapping a website is quick, but signing, updates and security are lasting work.

### Questions

Question: When would you choose Electron and when not?
Answer: I choose it when the app needs desktop features, when the team knows the web and when the same behavior on all systems matters more than size. I avoid it for small background tools, for weak machines, or when a website or an installable web app covers the needs.

Question: How does Tauri differ from Electron?
Answer: Tauri uses the web view of the operating system and has its system side in Rust, so apps are much smaller. In return, pages run in different engines and versions, which needs more testing. Electron ships one Chromium, so pages behave the same, at the cost of size and memory.

Question: Why was the remote module removed?
Answer: It made objects of the main process look local in the page. Each access was a synchronous message that blocked the page, and code injected into the page could reach powerful functions. Named messages through a preload script are faster to reason about and much safer.

Question: How do two windows share data?
Answer: They do not share memory. The main process holds the data, windows ask for changes with invoke, and after a change the main process sends the new state to all windows. For frequent traffic between two pages, a message port can connect them.

Question: Where do you put business logic in an Electron app?
Answer: In modules that import neither Electron nor the DOM. The handlers in the main process check input and call them, and the page only shows results. So the logic can be tested in plain Node.js and reused elsewhere.

## Scenarios, code reviews and tricky cases
Practice these aloud. For each, say what you know, what you would check first, what you would change and what it costs.

### Read the code

**Case 1.** What is wrong with this bridge?

```javascript
contextBridge.exposeInMainWorld('api', {
  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
});
```

It looks tidy, but it opens every channel, also those that you will add next year. The bridge has lost its purpose. List the functions one by one.

**Case 2.** The event never comes.

```javascript
app.whenReady().then(async () => {
  await loadSettings();
  await checkForUpdates();
  createWindow();
});
app.on('open-url', (event, url) => win.webContents.send('open', url));
```

Two faults. The window waits for the network, so a slow server delays the start, and an offline machine may show nothing for a long time. And `open-url` can arrive before `win` exists. Keep the address in a variable and send it when the page has loaded.

**Case 3.** A message is lost at the start.

```javascript
const win = new BrowserWindow(options);
win.loadFile('index.html');
win.webContents.send('settings', settings);
```

The page has not loaded, so nobody is listening. Send after `did-finish-load`, or better, let the page ask with `invoke` when it is ready. A page that asks works after a reload too.

**Case 4.** Listeners pile up.

```javascript
ipcMain.on('export', (event, id) => {
  win.webContents.on('did-finish-load', () => runExport(id));
  win.reload();
});
```

Each export adds one more listener. The third export runs three times. Use `once`. Node.js prints a warning about a possible leak when more than ten listeners are on one event. Take it seriously.

**Case 5.** `path.join(app.getAppPath(), 'data.json')` is written to. It works in development. In the package, this path is inside `app.asar`, which is a file, so the write fails. Use `userData`.

### Longer scenarios

**"Design a chat client for the desktop."** Begin with questions: how many messages, offline use, several accounts? Then name the parts. The connection to the server lives in the main or a utility process, not in a window, so messages arrive when the window is closed. Messages go into SQLite, with an index for search. The page asks for 50 messages at a time and shows a virtual list. Text of others is shown as text, links open in the browser after a check, and pictures come through a custom protocol. Each account gets its own session. Tokens are encrypted with `safeStorage`. Notifications come from the main process, and a click opens the right chat.

**"The app uses 1.5 gigabytes after a day."** Do not guess. Look at `app.getAppMetrics()` over time and see which process grows. If it is a page, take heap snapshots and compare. If it is the main process, attach the inspector. If it is the GPU process, look for large canvases and layers. Typical results: a list that never drops old items, listeners for each opened view, detached DOM elements held by a cache. Correct it, and add a test that opens and closes a view a hundred times and checks the growth.

**"A security report says that a message with special content can start the calculator on the user's machine."** First limit the harm: can the server filter such messages now? Then follow the chain: which text becomes HTML, what does the page reach through the bridge, where is an unchecked call to `openExternal`, or Node.js in the page? Repair every link in the chain and not only the first. Publish an update quickly with a full rollout, tell users honestly, check whether it was used, and add tests with hostile messages.

**"The update fails for some users in companies."** Ask for logs. Common causes are a proxy server, a program folder that needs administrator rights, and security software that blocks unknown programs. Electron's `net` module follows the proxy settings of the system, while the normal Node.js functions do not. Offer an installer that administrators can distribute, and a switch that turns automatic updates off.

**"Startup takes eight seconds on old laptops."** Measure the phases as shown in the lesson on startup. Then bundle, delay, load in parallel and make the first page smaller. Say what you would not do: a splash screen alone hides the problem.

### A live coding task

A frequent task: "Build an app with a button that opens a text file and shows its content." A good order is: main file with a window, handler with a dialog, bridge with one function, page. Then mention without being asked: cancelled dialog, large file, wrong encoding, `textContent` instead of `innerHTML`, handler registered once, and where the tests would be. The interviewer sees more in this list than in the code.

### Exercise

You join a team. The app is on an Electron version from several years ago, with `nodeIntegration: true` and 200 uses of `remote`. You have one quarter. Present a plan.

### Solution

1. **Weeks 1 and 2.** Write ten tests with Playwright for the main paths, and set up builds and signing for all systems if they are missing. Without this, each step is a gamble.
2. **Weeks 3 to 6.** Create a preload script with a typed interface. Replace `remote` by named messages, one feature at a time, and release along the way. A rule in the linter stops new uses.
3. **Weeks 7 to 9.** Update Electron in steps, and test after each. Rebuild or replace native modules.
4. **Weeks 10 and 11.** Turn off `nodeIntegration`, turn on isolation and sandbox, first in the windows that show foreign content. Add policy, navigation and permission handlers.
5. **Week 12.** Slow rollout with crash reports, and a buffer for surprises. Then a fixed rhythm: a new Electron version every two or three months.

If time gets short, do windows with foreign content first, because the risk is highest there.

### Key points

- Never expose a general `invoke`. List each function.
- Let the page ask for its data, so that no early message is lost.
- In scenarios, find the process first, then the cause, then the change and its price.
- Plan updates of old apps with tests first and small releases.

### Questions

Question: A message sent right after loadFile never reaches the page. Why?
Answer: The page has not loaded and has no listener yet, so the message is lost. Wait for did-finish-load, or let the page request the data with invoke when it starts. The second way also works after a reload.

Question: What is wrong with exposing a generic invoke function that takes any channel?
Answer: Any code in the page can then reach every handler in the main process, including ones added later. The bridge should list single functions with a clear purpose, so that you can see and limit what the page may do.

Question: An app writes a file next to its code, and this works only in development. Why?
Answer: In the package, the code is inside the asar archive, which cannot be written, and the installation folder is usually protected too. Files that change belong in the folder returned by app.getPath with userData.

Question: How do you react to a report that a chat message can run code in your app?
Answer: I reproduce it and block the attack on the server if possible. Then I fix the whole chain: insertion of text as HTML, the content policy, the exposed functions, unchecked links and unsafe window settings. I ship the update quickly to all users, inform them and add tests with such messages.

Question: Which process should hold the server connection of a chat app, and why?
Answer: The main process, or a utility process that it controls. Then the connection does not depend on an open window, there is only one for all windows, and notifications work in the background. Heavy handling of messages belongs in the utility process, so the main process stays free.
