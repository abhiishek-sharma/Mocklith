---
title: Inside Electron, security and performance
level: advanced
---

## How Electron works inside
You can use Electron for a year without knowing what happens below. But when a handler blocks all windows, or a module refuses to load, the picture below helps you find the cause.

### The processes

Chromium splits a browser into many processes, so that one bad page cannot bring down the others. Electron keeps this design.

| Process | Task | Has Node.js |
|---|---|---|
| main, called browser process in Chromium | windows, messages, life of the app | yes |
| renderer, one per window or per site | HTML, CSS, scripts of a page | no, by default |
| GPU process | drawing with the graphics card | no |
| network service and other helpers | requests, audio and similar | no |
| utility process, started by you | your own heavy or risky work | yes |

So a small app with one window already shows four or more processes in the task manager. This is normal. Do not add up their memory without care, since they share a part of it.

If a page opens a page from another site, Chromium puts it into another renderer process. This is **site isolation**. A frame inside your page can therefore also run in its own process.

### One loop from two worlds

Chromium has its own **event loop** in the main process, because it must react to messages of the operating system: a mouse click, a window that moved. Node.js has another one, for files, timers and network. Two loops cannot both wait in one thread. Electron solves this by letting Chromium's loop lead. A helper thread watches the events of Node.js, and when something is ready, it wakes the main loop, which then lets Node.js do its work.

The result matters to you: **your JavaScript in the main process runs on the same thread that handles input for all windows**. A loop of 300 milliseconds in a handler means that nothing can be moved, clicked or closed for 300 milliseconds, even though the pages have their own processes.

You can feel the effect with plain Node.js. The timer should fire after 20 milliseconds, but it has to wait for the loop:

```javascript
const start = Date.now();
let late = false;
setTimeout(() => {
  late = Date.now() - start >= 100;
  console.log("timer was late:", late);
}, 20);

while (Date.now() - start < 120) {
  // a long calculation
}
console.log("calculation done");
```

Output:
```text
calculation done
timer was late: true
```

### What happens when a window opens

1. `new BrowserWindow` creates a native window and an object `webContents`, which stands for the page in it.
2. `loadURL` starts a renderer process or uses a waiting one.
3. The new process creates a JavaScript context for the page. With context isolation, it creates a second one for the preload script.
4. The preload script runs. The page's document is still nearly empty at this point, so wait for `DOMContentLoaded` before you touch elements from there.
5. The HTML is parsed, scripts run, the first picture is drawn, and `ready-to-show` arrives in the main process.

Two contexts share the same DOM but have separate global objects. If the page writes `Array.prototype.map = evil`, the preload script still has the original. `contextBridge` copies values across the border and creates proxies for functions.

### What a message costs

`invoke` turns the arguments into bytes, sends them through the operating system to the other process, and builds new objects there. The answer goes the same way back. A small message takes a fraction of a millisecond. The cost grows with the size, and the copying happens on the main threads of both sides. So ten thousand tiny messages are worse than one of medium size, and one of 100 megabytes is worse than all.

Between a page and a utility process, a **message port** avoids the detour through the main process.

```javascript
const { MessageChannelMain, utilityProcess } = require('electron');

function connectSearch(win, searchFile) {
  const search = utilityProcess.fork(searchFile);
  const { port1, port2 } = new MessageChannelMain();
  search.postMessage({ type: 'connect' }, [port1]);
  win.webContents.postMessage('search:port', null, [port2]);
  return search;
}
```

The preload script receives `port2` in `event.ports[0]` and can talk to the search process directly.

### Versions belong together

`process.versions` shows the numbers of Electron, Chromium, Node.js and V8, the JavaScript engine that both share. Each Electron version fixes this set. So you cannot update Chromium alone, and the features of JavaScript that you may use follow from the Electron version. You need no support for older browsers. A new version sometimes removes old functions, so read its list of breaking changes, and do not skip many major versions at once.

A compiled native module depends on the internal interface of V8, which changes between versions. This is the reason for rebuilding. Modules that use **Node-API** go through a stable layer instead and keep working.

### Exercise

An app has one window. Its search runs in the main process with a synchronous SQLite query of 400 milliseconds. Users say that typing in the page is smooth but the window cannot be moved for a moment. Explain both observations.

### Solution

Typing is handled in the renderer process, which has its own thread and is not blocked. It only waits for the promise of the answer. Moving the window needs the main process, whose single JavaScript thread is busy with the query, so its event loop cannot react. Run the query in a utility process or a worker thread, or add an index so that it takes a few milliseconds.

### Key points

- Electron keeps the process model of Chromium and adds Node.js to the main process.
- JavaScript in the main process shares a thread with the input of all windows, so it must never be busy for long.
- Context isolation gives the preload script and the page separate global objects on one DOM.
- Chromium, Node.js and V8 come as one set with each Electron version.

### Questions

Question: Why does a long loop in the main process freeze all windows if each window has its own process?
Answer: The main process handles window events and messages for all windows on one thread, and your JavaScript runs on that thread. While it is busy, input and window actions wait. Pages can still run their own scripts, but everything that needs the main process stops.

Question: How do Node.js and Chromium work together in one process?
Answer: Both have an event loop. Electron runs Chromium's loop as the main one and watches the events of Node.js from a helper thread. When Node.js has something to do, the main loop is woken and runs it. So both work on one thread without waiting for each other.

Question: Why does a simple Electron app show several processes in the task manager?
Answer: Besides the main process there is at least one renderer, a GPU process and helpers such as the network service. Chromium separates them for safety and stability. It is not a sign of an error.

Question: When would you use a message port?
Answer: When two processes exchange many messages, for example a page and a utility process that searches or streams data. The port connects them directly, so the main process does not have to receive and pass on each message.

## Limiting the damage of hostile code
On a website, a script injected by an attacker can do harm on that site. In a badly built desktop app, the same script can read the user's documents and install programs. So assume that one day hostile code will run in your page, and make sure that it finds nothing useful.

### How code gets in

- Text from others is inserted as HTML, for example a note, a chat message or a file name. This is **cross-site scripting**.
- The app loads a remote page or script, and that server is taken over.
- A package that you installed contains harmful code. If it is in the main process, no setting of Electron helps.
- A link or file tricks the app through a deep link.

### First layer: keep the safe defaults

| Setting | Default | What it does |
|---|---|---|
| `contextIsolation` | `true` | separates the page from the preload script |
| `sandbox` | `true` | the operating system limits the renderer process |
| `nodeIntegration` | `false` | no Node.js in the page |
| `webSecurity` | `true` | the browser rules between origins stay active |

Old tutorials turn these off to make `require` work in the page. Do not follow them. The preload script is the answer to that need. Setting `nodeIntegration: true` also turns the sandbox off.

### Second layer: a strict page

A **content security policy** tells the page which sources are allowed. Even if an attacker inserts a script tag, the browser refuses to run it.

```html
<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'none'; script-src 'self'; style-src 'self';
    img-src 'self' data:; connect-src https://api.example.com"
/>
```

`default-src 'none'` forbids everything that is not listed. `connect-src` names the servers to which the page may send requests, so stolen data cannot go to an unknown address by a simple request. Never add `'unsafe-inline'` or `'unsafe-eval'` for scripts. And insert foreign text with `textContent`, or clean it with a well-tested library.

### Third layer: control where the page can go

```javascript
const { app, session, shell } = require('electron');

function openOutside(address) {
  try {
    const url = new URL(address);
    if (url.protocol === 'https:') shell.openExternal(url.href);
  } catch {
    // not an address, so ignore it
  }
}

app.on('web-contents-created', (event, contents) => {
  contents.on('will-navigate', (navigation) => {
    if (navigation.url.startsWith('app://notely/')) return;
    navigation.preventDefault();
    openOutside(navigation.url);
  });
  contents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  contents.on('will-attach-webview', (e) => e.preventDefault());
});

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler(
    (contents, permission, callback) => callback(permission === 'notifications')
  );
});
```

- If a link changed the page in your window, the foreign page would receive your preload script and all its functions. So navigation stays inside your own address.
- `shell.openExternal` hands an address to the system. Other schemes than `https:` can start programs or open files on a network drive, so only `https:` passes.
- By default, Electron **grants** requests for the camera, location and similar. The handler allows only what the app uses.

### Fourth layer: distrust messages

Each handler checks its arguments, as you know. For sensitive actions, check also who is asking:

```javascript
function isOurPage(frame) {
  return frame !== null && new URL(frame.url).host === 'notely' &&
    frame.url.startsWith('app://');
}

ipcMain.handle('account:delete', (event) => {
  if (!isOurPage(event.senderFrame)) throw new Error('Not allowed');
  return account.delete();
});
```

A frame inside your page could otherwise send messages, if it has access to a bridge. Ask the user in a dialog of the main process before something is deleted. The page cannot press the button of such a dialog.

### Fifth layer: the package

**Fuses** are switches inside the Electron program itself. You set them when you package, before signing. Turn off those that you do not need. `RunAsNode` lets somebody use your signed app as a plain Node.js to run any script. `OnlyLoadAppFromAsar` and the integrity check of the archive make it harder to replace your code on disk.

Keep Electron current, keep the number of packages small, use a lock file, and look at reports of known holes in your packages.

> No layer is enough alone. Together, an attacker needs several mistakes at once.

### Exercise

Review this code and name every problem: `new BrowserWindow({ webPreferences: { nodeIntegration: true, contextIsolation: false } })`, then `win.loadURL('http://news.example.com')`, and in the page `box.innerHTML = message.text`.

### Solution

1. The page is loaded with `http`, so anybody on the network path can change it and add a script.
2. With Node.js on and no isolation, such a script can run `require('child_process')` and start programs. One of these mistakes alone is bad. Together they give away the computer.
3. `innerHTML` runs code from a message, for example through an image with an error handler. Use `textContent`.
4. There is no control over navigation, new windows or permissions, and no content security policy.

A safe version keeps the defaults, ships its own pages through a custom protocol, and fetches the news as data over `https`.

### Key points

- Plan for hostile code in the page, and give it nothing useful.
- Keep context isolation and the sandbox on, and Node.js off in pages.
- Block foreign navigation, and pass only `https:` addresses to `shell.openExternal`.
- Check arguments and sender in each handler, and decide about permissions yourself.

### Questions

Question: What does context isolation protect against?
Answer: It runs the preload script and the page in separate JavaScript contexts. So code in the page cannot change built-in functions or objects to trick the preload script, and it cannot reach the powerful modules that the script uses. Only what contextBridge exposes is visible.

Question: Why is shell.openExternal with an unchecked address dangerous?
Answer: It passes the address to the operating system, which may start any program that is registered for the scheme, or open a file on a remote drive. An attacker who controls a link could run code this way. Parse the address and allow only https, or a short list of hosts.

Question: What is the sandbox and how does it differ from context isolation?
Answer: The sandbox is a limit set by the operating system on the renderer process, so even an attack on Chromium itself cannot simply read files. Context isolation separates two JavaScript worlds inside that process. They protect against different attacks, so both stay on.

Question: How would you check the security of an existing Electron app?
Answer: I look at the webPreferences of every window, the functions exposed by preload scripts and the checks in each handler. Then the content security policy, navigation and permission handlers, use of openExternal and deep links, places where foreign text becomes HTML, and the age of Electron and its packages.

## Startup time, memory and heavy work
People complain about Electron apps for two reasons: they start slowly and they use much memory. Both can be improved a lot, if you measure first.

### Where the time goes at the start

Between the click on the icon and a usable window, these things happen: the system loads the program, Electron starts, your main file and all its modules are read, a window and a renderer process are created, and the page loads its scripts and draws. You control the last three.

```javascript
const { app, BrowserWindow } = require('electron');

const marks = [['file', performance.now()]];
const mark = (name) => marks.push([name, performance.now()]);

app.whenReady().then(() => {
  mark('ready');
  const win = new BrowserWindow({ show: false });
  win.once('ready-to-show', () => {
    mark('drawn');
    win.show();
    log.info('startup', marks);
  });
  win.loadFile('index.html');
});
```

Usual improvements, in the order in which they pay off:

1. **Load less.** Each `require` reads and runs a file. A package can pull in hundreds. Bundle the main process into one file, and load rare features inside the function that needs them.
2. **Do less before the first window.** The update check, statistics and indexing can wait some seconds.
3. **Do it in parallel.** Start reading the data before the window is ready, and hand it over when the page asks.
4. **Show something.** A page with its frame and grey boxes feels faster than an empty window, as long as it is honest.
5. **Ship a smaller page.** The same rules as for websites apply: split the code, and load an editor or chart library when it is needed.

Measure the packaged app on a slow machine, after a restart of the computer. The second start is always faster, because the system keeps files in memory.

### Keeping the main process free

Never use functions that end in `Sync` after the start. Keep calculations out. Node.js offers two places for heavy work:

| Point | Worker thread | Utility process |
|---|---|---|
| Memory | same process, can share a buffer | separate process |
| If native code crashes | the whole app ends | only this process ends |
| Can talk to a page directly | no | yes, with a message port |
| Good for | short calculations | indexing, native modules, long services |

```javascript
const { app, utilityProcess } = require('electron');
const path = require('node:path');

function startIndexer(onState) {
  let quitting = false;
  let restarts = 0;
  app.on('before-quit', () => (quitting = true));

  function start() {
    const child = utilityProcess.fork(path.join(__dirname, 'indexer.js'));
    child.on('message', onState);
    child.on('exit', (code) => {
      if (code !== 0 && !quitting && restarts++ < 3) start();
    });
    child.postMessage({ type: 'start' });
  }
  start();
}
```

Inside `indexer.js`, messages arrive through `process.parentPort.on('message', (event) => ...)`, with the content in `event.data`. The limit on restarts stops an endless loop if the process always fails.

### Memory

Each renderer process costs tens of megabytes before your code does anything. So:

- Close windows that are not needed, instead of hiding many of them. One hidden window that opens at once can be a good trade.
- Use one window with several views, if they belong together.
- Look for leaks. In a website, a reload hides them. A desktop app may run for weeks.

Typical leaks in Electron are listeners that are added for each window and never removed, lists of closed windows in the main process, and large objects held by a closure. To find one, open the developer tools, take a heap snapshot, repeat an action ten times, take another and compare. If ten closed notes left ten editors behind, search for what still points to them. For the main process, connect the same tools with `--inspect`.

```javascript
function watchNote(win, store) {
  const listener = (note) => win.webContents.send('note:changed', note);
  store.on('changed', listener);
  win.once('closed', () => store.off('changed', listener));
}
```

Without the last line, each closed window stays in memory. Worse, the next change calls `webContents` of a destroyed window and throws.

### Smooth pages and battery

Chromium slows down timers in hidden windows. This saves energy. If you need exact background work, do it in the main or a utility process, not with `backgroundThrottling: false`. Avoid animations that run all the time, and asking a server every second. Use events from the system or a connection that the server uses to call you.

For long lists, draw only the visible rows. For smooth typing, keep IPC out of each key press, or wait for a short pause.

### Size of the download

Most of it is Chromium, which you cannot remove. Still, check what else is inside. Common surprises are source maps, tests of packages, development packages and images in huge sizes. List the files in the archive with `npx asar list app.asar`.

### Exercise

An app reads a folder with 20,000 text files at each start in order to build a search index. The window appears after nine seconds. Plan the improvement.

### Solution

Show the window first, with the list of recent files from a small saved file. Start a utility process that builds the index and reports its progress a few times per second. Save the index to disk with the size and modification time of each file. On the next start, only changed files are read again. While the index is not complete, search what is there, and say so in the page. Then watch the folder for changes instead of reading it again. Measure the time to the first usable window before and after.

### Key points

- Measure the packaged app on a slow machine, with marks from the start to the first drawing.
- Bundle the main process, load rare modules late and delay everything that the first window does not need.
- Heavy work goes to a utility process or a worker thread.
- Remove listeners when a window closes, because desktop apps run for a long time.

### Questions

Question: All windows freeze for a moment while the app indexes files. What is the cause and the fix?
Answer: The indexing runs in the main process, whose single JavaScript thread also handles window events. Move it to a utility process or a worker thread, use asynchronous file functions and send only small progress messages.

Question: When do you choose a utility process instead of a worker thread?
Answer: Choose it when the work uses a native module or may crash, because only that process ends, and when a page should talk to it directly through a message port. A worker thread is lighter and can share memory, so it fits pure calculations.

Question: How do you find a memory leak in an Electron app?
Answer: First see which process grows, with the task manager or app.getAppMetrics. Then connect the developer tools to it, take a heap snapshot, repeat one action several times, take another and compare. Objects that grow with the count lead to the reference that holds them, often a listener.

Question: How do you make an Electron app start faster?
Answer: Measure from start to first drawing. Then bundle the code, load rare modules only on use, delay updates and indexing, load data in parallel with the window, and make the first page small. Check the result with the packaged app on a slow computer.
