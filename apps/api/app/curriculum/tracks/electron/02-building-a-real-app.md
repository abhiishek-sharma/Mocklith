---
title: Building a real app
level: intermediate
---

## Storing data on the user's computer
A web app keeps its data on a server. A desktop app often keeps it on the machine itself. You must decide where, in which form, and what happens if the computer loses power in the middle of a write.

### Where files belong

Never write into the folder of your app. After installation it is often read-only, and an update replaces it. Ask Electron for the right folder of the system.

| Call | Use it for |
|---|---|
| `app.getPath('userData')` | settings and data of your app |
| `app.getPath('documents')` | files the user should see, better chosen in a dialog |
| `app.getPath('temp')` | files that may vanish at any time |
| `app.getPath('logs')` | log files |
| `app.getAppPath()` | your own code and images, only for reading |

Electron itself also uses `userData`, for cookies, caches and `localStorage`. Put your files in a subfolder of your own, so that names cannot clash.

### A settings file that survives a crash

Small data fits in one JSON file. The simple version has two faults. If the program ends during the write, the file is cut in half and the next start fails. And if two saves overlap, their parts can mix. This class deals with both. It is plain Node.js, so you can run it without Electron.

```javascript
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

class JsonStore {
  #file;
  #queue = Promise.resolve();

  constructor(file, defaults) {
    this.#file = file;
    this.data = structuredClone(defaults);
  }

  async load() {
    try {
      const saved = JSON.parse(await readFile(this.#file, "utf8"));
      Object.assign(this.data, saved);
    } catch (error) {
      if (error.code === "ENOENT") return "new";
      await rename(this.#file, `${this.#file}.broken`);
      return "reset";
    }
    return "loaded";
  }

  set(key, value) {
    this.data[key] = value;
    const text = JSON.stringify(this.data, null, 2);
    const job = this.#queue.then(async () => {
      await writeFile(`${this.#file}.tmp`, text);
      await rename(`${this.#file}.tmp`, this.#file);
    });
    this.#queue = job.catch(() => {});
    return job;
  }
}

const folder = await mkdtemp(path.join(tmpdir(), "store-"));
const file = path.join(folder, "settings.json");
const defaults = { theme: "light", zoom: 1 };

const first = new JsonStore(file, defaults);
console.log(await first.load());
await Promise.all([first.set("theme", "dark"), first.set("zoom", 2)]);

const second = new JsonStore(file, { ...defaults, language: "en" });
console.log(await second.load(), JSON.stringify(second.data));

await writeFile(file, '{"theme": "da');
const third = new JsonStore(file, defaults);
console.log(await third.load(), JSON.stringify(third.data));
await rm(folder, { recursive: true });
```

Output:
```text
new
loaded {"theme":"dark","zoom":2,"language":"en"}
reset {"theme":"light","zoom":1}
```

Three ideas carry the class.

- **Write, then rename.** The text goes into a second file. The rename then swaps it in one step. A reader sees either the old file or the new one, never half of it.
- **A queue.** Each save starts after the one before has ended.
- **Defaults first.** Saved values are laid over the defaults. So a new setting in a later version gets a value even with an old file.

A broken file is moved aside and not deleted. Perhaps the user or your support can still read it.

### When JSON is not enough

One JSON file must be read and written as a whole. With thousands of records, or when you need search, use a database in a file. **SQLite** is the usual choice. A popular package is `better-sqlite3`. It is a **native module**, which means it contains compiled code that must be built for your Electron version. The lesson on packaging explains this.

Open the database in the main process or, for heavy work, in a separate process. Keep the version of the table structure in the database, and update old structures step by step when the app starts. Users skip versions, so an update from version 2 to version 5 must run the steps 3, 4 and 5.

In the page, the browser's own **IndexedDB** is another option for larger data. It needs no messages, but the main process cannot read it directly.

### Secrets

A sign-in token does not belong in a plain file. `safeStorage` encrypts text with a key that the system protects: the Keychain on macOS, a user-bound service on Windows, and a secret service on Linux, if one is present.

```javascript
const { safeStorage } = require('electron');

function encryptToken(token) {
  if (!safeStorage.isEncryptionAvailable()) return null;
  return safeStorage.encryptString(token).toString('base64');
}

function decryptToken(text) {
  return safeStorage.decryptString(Buffer.from(text, 'base64'));
}
```

This protects against another user or a stolen copy of the file. It does not protect against a program that runs as the same user in every case. On some Linux systems without a secret service, only weak protection is available.

> An API key inside your app is not secret. Anyone can unpack the app and read it. Calls that need such a key must go through your own server, where each user signs in.

### Exercise

Old versions of an app stored `{"dark": true}`. The new version uses `{"version": 2, "theme": "dark"}`. Write `migrate(data)` that accepts both, and also an empty object.

### Solution

```javascript
function migrate(data) {
  const result = { ...data };
  if (!result.version) {
    result.theme = result.dark ? "dark" : "light";
    delete result.dark;
    result.version = 2;
  }
  return result;
}

console.log(JSON.stringify(migrate({ dark: true })));
console.log(JSON.stringify(migrate({})));
console.log(JSON.stringify(migrate({ version: 2, theme: "dark" })));
```

Output:
```text
{"theme":"dark","version":2}
{"theme":"light","version":2}
{"version":2,"theme":"dark"}
```

A later change adds another block, `if (result.version === 2) { ... result.version = 3; }`. So any old file passes through all steps in order.

### Key points

- Save data in the `userData` folder, never in the folder of the app.
- Write to a second file and rename it, so a crash cannot leave half a file.
- Use SQLite for many records, and update old structures step by step.
- `safeStorage` is for tokens of the user. Keys of your company do not belong in the app at all.

### Questions

Question: Why write to a temporary file and rename it instead of overwriting the settings file?
Answer: If the app or the computer stops during a write, an overwritten file is incomplete and the settings are lost. A rename within one folder replaces the file in one step, so there is always a complete old or new version.

Question: Where do you store the sign-in token of a user?
Answer: Encrypt it with safeStorage, which uses the key store of the operating system, and save the encrypted text in the userData folder. Do not put it in localStorage or a plain JSON file, where any script in the page or a copied file would reveal it.

Question: Can you ship a secret API key in an Electron app if the code is minified?
Answer: No. The app runs on the user's computer, its archive is easy to unpack, and network calls can be watched. Put the key on your own server and let the app call that server as a signed-in user.

## Message patterns for larger apps
With three channels, IPC is easy. With forty, names get mixed up, errors lose their meaning and a slow answer blocks the interface. A few patterns keep order.

### Which direction, which method

| Need | Method |
|---|---|
| page asks, main answers | `ipcRenderer.invoke` and `ipcMain.handle` |
| page informs, no answer needed | `ipcRenderer.send` and `ipcMain.on` |
| main informs one page | `win.webContents.send` and `ipcRenderer.on` |
| main informs all pages | loop over `BrowserWindow.getAllWindows()` |
| two processes talk directly, often | a `MessageChannelMain` with two ports |

There is also `ipcRenderer.sendSync`. It stops the page completely until the answer comes. No typing, no animation. Avoid it.

### One source of truth

With several windows, each may show the same notes. If every page keeps its own copy and changes it, they drift apart. Let the main process own the data. A page asks for a change, the main process makes it and then tells all pages.

```javascript
function broadcast(channel, data) {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(channel, data);
  }
}

ipcMain.handle('notes:rename', async (event, id, title) => {
  const note = await store.rename(id, title);
  broadcast('notes:changed', note);
  return note;
});
```

A page that loads later calls `invoke('notes:list')` first and then listens for changes. Register the listener before the call, so that no change falls between the two.

### Errors

If a handler throws, the page gets a new error whose message starts with "Error invoking remote method". Your own fields, such as `error.code`, are not carried over. For failures that you expect, return a result instead of throwing.

```javascript
export async function answer(work) {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error.code === "ENOENT") {
      return { ok: false, reason: "missing" };
    }
    throw error;
  }
}

const missing = Object.assign(new Error("no file"), { code: "ENOENT" });
console.log(await answer(async () => "text"));
console.log(await answer(async () => { throw missing; }));
```

Output:
```text
{ ok: true, value: 'text' }
{ ok: false, reason: 'missing' }
```

The page can now show "This file was moved or deleted" for `missing`, and a general message for the rest. Log unexpected errors in the main process, where you still have the full details.

### Checking the input

Handlers receive data from outside your trust. Check type, size and meaning. For paths, checking means more than looking for two dots. Resolve the path and see if it is still inside the allowed folder.

```javascript
import path from "node:path";

function safePath(folder, name) {
  if (typeof name !== "string") throw new Error("Invalid name");
  const full = path.resolve(folder, name);
  if (!full.startsWith(folder + path.sep)) throw new Error("Not allowed");
  return full;
}

for (const name of ["a.txt", "sub/../b.txt", "../secret", "/etc/hosts"]) {
  try {
    console.log(safePath("/data/notes", name));
  } catch (error) {
    console.log(name, "->", error.message);
  }
}
```

Output:
```text
/data/notes/a.txt
/data/notes/b.txt
../secret -> Not allowed
/etc/hosts -> Not allowed
```

Better still, let the page send an id, and let the main process find the path. Then there is nothing to check.

### Large data and long work

Every message is copied, and copying 200 megabytes stops both sides for a moment. So:

- Send only what the page shows: a page of rows, not the whole table.
- Send progress a few times per second, not for every file.
- For files such as videos, serve them through a custom protocol, which the next lesson covers, and use the address in the page.

For long work, the page needs progress and a way to cancel. Give each job an id.

```javascript
const jobs = new Map();

ipcMain.handle('import:start', async (event, id, files) => {
  const controller = new AbortController();
  jobs.set(id, controller);
  try {
    return await importFiles(files, controller.signal, (done) => {
      if (event.sender.isDestroyed()) return controller.abort();
      event.sender.send('import:progress', { id, done, all: files.length });
    });
  } finally {
    jobs.delete(id);
  }
});

ipcMain.on('import:cancel', (event, id) => jobs.get(id)?.abort());
```

`event.sender` is the page that asked. If the user closes the window during the import, sending to it would fail, so the code checks this first.

### Types for the bridge

In TypeScript, describe the bridge once and use the type on both sides. Then a wrong name is an error in the editor and not a surprise at run time.

```typescript
// shared/api.ts
export interface NotesApi {
  list(): Promise<{ id: string; title: string }[]>;
  rename(id: string, title: string): Promise<void>;
}

declare global {
  interface Window {
    notes: NotesApi;
  }
}
```

The preload script writes `const api: NotesApi = { ... }` and exposes `api`. Remember that types vanish when the code runs. They do not replace the checks in the main process.

### Exercise

The page has a search field that calls `invoke('search', text)` on each key press. Sometimes old results replace new ones. Correct it in the page without a change in the main process.

### Solution

```javascript
let latest = 0;

async function search(text) {
  const mine = ++latest;
  const results = await window.notes.search(text);
  if (mine === latest) show(results);
}
```

Each call remembers its number. When the answer arrives, it is shown only if no newer call has started. To reduce work, also wait about 150 milliseconds after the last key press before you call `search`.

### Key points

- Use `invoke` for questions, `webContents.send` for news from the main process, and never `sendSync`.
- With several windows, the main process owns the data and informs all pages.
- Return expected failures as data, because custom fields of errors are lost.
- Check every argument in the handler, and prefer ids to paths.

### Questions

Question: How do you keep several windows in step when one of them changes data?
Answer: The main process owns the data. A window asks for the change with invoke, the main process applies and saves it, and then sends a message to all windows with webContents.send. Each window updates its view from that message.

Question: A handler throws an error with the code ENOENT, but in the page error.code is undefined. Why?
Answer: Only a message is passed to the page, wrapped in a new error, and extra fields are lost. For expected failures, return an object that names the reason, and throw only for real faults.

Question: What is wrong with ipcRenderer.sendSync?
Answer: It blocks the whole renderer process until the main process has answered. The page cannot react to input or draw. If the main process is busy, the window looks frozen. Use invoke, which returns a promise.

Question: How do you protect a handler that opens a file by name from reading other files?
Answer: Resolve the name against the allowed folder and check that the result is still inside it, or accept only an id and look up the path yourself. Checking only for two dots is not enough, because absolute paths and other forms get through.

## Bundlers, frameworks and a custom protocol
Any web framework works in Electron, because a page is a page. What changes is the build. You now have three programs to build: the main process, the preload script and the page.

### Three builds

| Part | Runs in | Output |
|---|---|---|
| main | Node.js | one file, Electron itself not included |
| preload | sandboxed renderer | one single file, CommonJS |
| renderer | Chromium | HTML, scripts and styles, as for a website |

Electron Forge with its Vite template, and the tool `electron-vite`, both set this up. In development, the page comes from a small web server on your machine, so that changes appear at once. In the finished app, it comes from files. The main process must handle both.

```javascript
if (process.env.VITE_DEV_SERVER_URL) {
  win.loadURL(process.env.VITE_DEV_SERVER_URL);
} else {
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
}
```

The name of the variable depends on your tool. `app.isPackaged` tells you if the app runs as an installed program.

Three things often go wrong when a web project moves into Electron:

- **Absolute paths.** `/assets/logo.png` means the root of the disk when the page is opened as a file. Set the `base` option of Vite to `'./'`, or use a custom protocol.
- **Routing.** A router that uses clean addresses such as `/settings` fails after a reload, because no such file exists. Use a router with a hash, such as `#/settings`, or a custom protocol that always answers with `index.html`.
- **A bundled Electron.** Mark `electron` and native modules as external, so that the bundler does not try to pack them.

### CommonJS and ES modules

Electron supports ES modules in the main process. Name the file `main.mjs`, or set `"type": "module"` in `package.json`. Two details differ from what you know: there is no `__dirname`, so use `import.meta.dirname` or build it from `import.meta.url`, and code that must run before the app is ready has to run before the first `await`. A sandboxed preload script must be CommonJS. Bundlers create that for you.

### Your own protocol instead of files

Pages loaded with `file://` have rights that you do not want, and they do not behave like normal web pages in every respect. For a finished app, a **custom protocol** is the better base. You register a name such as `app://`, and a function in the main process answers each request.

```javascript
const { app, net, protocol } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);

const root = path.join(__dirname, 'renderer');

function serve(request) {
  const { host, pathname } = new URL(request.url);
  if (host !== 'notely') return new Response('Not found', { status: 404 });
  const file = path.resolve(root, `.${decodeURIComponent(pathname)}`);
  const inside = file.startsWith(root + path.sep);
  const wanted = inside && path.extname(file) ? file : `${root}/index.html`;
  return net.fetch(pathToFileURL(wanted).toString());
}

app.whenReady().then(() => {
  protocol.handle('app', serve);
  createWindow().loadURL('app://notely/index.html');
});
```

- `registerSchemesAsPrivileged` must run before the app is ready. `standard` gives the scheme normal addresses with a host, so relative links and `localStorage` work. `secure` makes the page a secure context, which some web features need.
- `serve` accepts only files inside `root`. Everything without a file extension gets `index.html`, so clean addresses in a single-page app work.
- `net.fetch` reads the file and sets the type of the content.

The same technique delivers large media: `media://note/42` can stream a file that the page never sees by path.

### Showing foreign websites

Sometimes an app must show a page that you do not control. Do not put it into your main window. Open it in the normal browser with `shell.openExternal`. If it must be inside, use a `WebContentsView`, which is a separate page in a rectangle of your window. Give it no preload script and its own **session**, so that its cookies are kept apart.

```javascript
const { WebContentsView } = require('electron');

const view = new WebContentsView({
  webPreferences: { partition: 'persist:help' },
});
win.contentView.addChildView(view);
view.setBounds({ x: 300, y: 0, width: 700, height: 700 });
view.webContents.loadURL('https://help.example.com');
```

You must set the bounds yourself again when the window changes its size. The tag `<webview>` in HTML does something similar. It is off by default, and its own documentation advises against it.

### Exercise

A React app works in development. After packaging, the window is white, and the console says "Failed to load resource: net::ERR_FILE_NOT_FOUND" for `/assets/index.js`. Explain the cause and give two ways to correct it.

### Solution

The build wrote absolute addresses. With `file://`, `/assets/index.js` points to the root of the disk and not to the folder of the app. The first way is to set `base: './'` in the Vite configuration, so that addresses are relative to `index.html`. The second way is a custom protocol. With `app://notely/assets/index.js`, an absolute path starts at the host, and the handler looks in the right folder. The second way also repairs routes with clean addresses.

### Key points

- Main, preload and page are three builds with different targets, and `electron` stays external.
- A sandboxed preload script must be one CommonJS file.
- Absolute paths and clean routes break with `file://`. A custom protocol solves both.
- Foreign pages belong in the normal browser or in a separate view without your preload script.

### Questions

Question: Why does an app that works in development show a white window after packaging?
Answer: In development the page comes from a web server, and in the package from files. Absolute paths such as /assets then point to the wrong place, or the path to index.html is wrong. Use relative paths or a custom protocol, and look at the console of the packaged app for the failed request.

Question: What is the advantage of a custom protocol over file://?
Answer: The page gets a normal origin of its own, so storage, relative and absolute paths, and routing work as on a website. The handler decides which files are served. Pages from file:// have wider access to local files than you want.

Question: How would you show a third-party website inside an Electron window?
Answer: In a separate WebContentsView with its own session partition, without a preload script and with sandbox and context isolation on. I would also limit where it can navigate. If possible, I would open it in the user's browser instead.

## Deep links, files and working with the system
A desktop app is part of a system. A click on a link in a mail may open it. A double click on a file may start it. The network may be gone.

### Links that open your app

After signing in with the browser, the user must return to the app. This works with a **deep link**, an address with a scheme of your own, such as `notely://open/42`.

```javascript
const { app } = require('electron');

function readLink(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'notely:' || url.host !== 'open') return null;
  const id = url.pathname.slice(1);
  return /^\d{1,10}$/.test(id) ? Number(id) : null;
}

function handleLink(text) {
  const id = readLink(text);
  if (id !== null) showNote(id);
}

app.setAsDefaultProtocolClient('notely');

app.on('open-url', (event, url) => {
  event.preventDefault();
  handleLink(url);
});

app.on('second-instance', (event, commandLine) => {
  handleLink(commandLine.at(-1) ?? '');
});
```

macOS sends the event `open-url`. Windows and Linux start your program a second time with the address as a command line argument, so it arrives in `second-instance`. If the app was not running, it is in `process.argv` of the first start. `open-url` can come before the app is ready, so keep the link until a window exists. The installer must also register the scheme. For that, name it in the configuration of your packaging tool.

> Any website can contain a link to your scheme. Treat it as hostile input. A link may show something. It must never delete, send or run something without asking the user.

For sign-in, use the **authorization code flow with PKCE** in the normal browser. The deep link brings back a short code, and the app exchanges it together with a secret that it created itself for this one sign-in. A program that catches the link has only half of what is needed.

### Files

To open a file by double click, declare its extension in the packaging configuration. macOS sends `open-file`. On the other systems the path is a command line argument again. `app.addRecentDocument(path)` adds the file to the list of recent files, where the system has one.

Files can also be dropped on the page. For safety, the browser's `File` object does not tell the page the path. The preload script can ask for it:

```javascript
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('files', {
  open: (file) => ipcRenderer.invoke('files:open', webUtils.getPathForFile(file)),
});
```

`getPathForFile` works only with a real `File` that came from the user, so the page cannot invent a path. The page must call `preventDefault()` in its `dragover` and `drop` handlers. Otherwise Chromium leaves your app and shows the dropped file.

### Offline first

A laptop loses its network all the time. `navigator.onLine` in the page tells you if there is any connection. It does not tell you that your server can be reached. So plan for failing requests:

1. Save each change locally first, and show it at once.
2. Put it into a list of waiting changes, with an id for each.
3. Send the list when the network works. If a request fails, wait a little, then longer each time.
4. The server uses the id to ignore a change that it already has. So sending twice does no harm.
5. If the same record was changed elsewhere, decide by a rule or ask the user. Do not overwrite silently.

After the computer sleeps, timers and connections are often dead. Listen to `powerMonitor.on('resume', ...)` and start the synchronization again.

### Languages, times and scaling

`app.getLocale()` gives the language of the app. Use the `Intl` functions of JavaScript for numbers and dates. Displays differ in their scaling, so give images in two sizes, `icon.png` and `icon@2x.png`. Electron then picks the right one.

### Being a good neighbor

- Do not start with the system unless the user asks for it.
- Do not keep the processor busy in the background. Laptops lose battery, and users notice.
- Respect the dark mode and the reduced motion setting.
- Remove nothing outside your own folders, and say what you store and where.

### Exercise

Your app has the deep link `notely://import?file=...`, which imports a file from the given path without a question. A tester calls this dangerous. Explain why, and propose a safer design.

### Solution

Any website or mail can contain such a link, and one click would make the app read any file, perhaps from a network drive of an attacker. If the import then sends notes to the cloud, private files could leave the computer. A safer link has no path at all. `notely://import` opens the import dialog, and the user picks the file. If a link must name content, let it carry an id that your server checks for the signed-in user, and show what will be imported before it happens.

### Key points

- Deep links arrive in `open-url` on macOS and as command line arguments elsewhere.
- Links from outside are untrusted. They may show things, but not change them without a question.
- Get the path of a dropped file in the preload script with `webUtils.getPathForFile`.
- Save changes locally first, and send them later with ids, so that repeating is safe.

### Questions

Question: How does an app receive a deep link on the different systems?
Answer: On macOS it gets the open-url event. On Windows and Linux the system starts the program again with the address as an argument, so with the single instance lock it arrives in the second-instance event. If the app was not running, it is in process.argv of the first start.

Question: Why open the sign-in page in the normal browser and not in an app window?
Answer: The user can see the real address, use the password manager and is perhaps already signed in. The app never sees the password. The result returns by a deep link or a local address, protected with PKCE.

Question: How do you design saving for an app that is often offline?
Answer: Every change is stored locally first and added to a queue with a unique id. When the network works, the queue is sent, with growing pauses after failures. The server ignores ids it already knows, and conflicts with other devices are detected with versions and solved by a rule or by the user.

## Debugging and testing an app
With several processes, the first question is always: where does the problem happen?

### Looking into each process

| Part | Tool |
|---|---|
| page and preload script | developer tools of the window: console, sources, network, performance |
| main process, output | the terminal from which you started the app |
| main process, step by step | start with `electron --inspect=9229 .` and connect a debugger |
| all processes at once | `app.getAppMetrics()`, or the task manager of the system |

For the main process, your editor can attach to the port, or you open `chrome://inspect` in a Chromium-based browser. With `--inspect-brk` the program waits before the first line, which helps with errors at the start.

In an installed app there is no terminal. Write a log file into `app.getPath('logs')`, with the time, the version and the process. Do not write notes, tokens or names into it, because users send such files to support.

### Catching what goes wrong

```javascript
const { app, crashReporter } = require('electron');

crashReporter.start({ uploadToServer: false });

process.on('uncaughtException', (error) => {
  log.error('main', error);
  app.exit(1);
});
process.on('unhandledRejection', (reason) => log.error('promise', reason));

app.on('render-process-gone', (event, contents, details) => {
  log.error('page', details.reason, details.exitCode);
  if (details.reason !== 'clean-exit') contents.reload();
});

app.on('child-process-gone', (event, details) => {
  log.error('child', details.type, details.reason);
});
```

- After an unknown exception in the main process, its state may be damaged. Log it and end the app, or offer a restart.
- `render-process-gone` tells you that a page crashed. Common reasons are `crashed` and `oom`, which means out of memory. Count the reloads, so that a page that crashes at once does not reload forever.
- The window event `unresponsive` tells you that a page hangs.
- `crashReporter` writes a file for crashes in native code. With a server address, it can send them to you. Ask the user first.

### Three levels of tests

Most of your logic should not know Electron at all. The store and the path check from earlier lessons run in plain Node.js, so test them there, in milliseconds. This works if you keep handlers thin: they check the input and call a function.

```javascript
// notes-service.js: no import of Electron
export function createNotesService({ store, now }) {
  return {
    async create(title) {
      const clean = title.trim();
      if (!clean) throw new Error('A title is required');
      const note = { id: String(now()), title: clean, text: '' };
      await store.save(note);
      return note;
    },
  };
}
```

```javascript
// notes-service.test.js, run with: node --test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNotesService } from './notes-service.js';

test('a new note is saved with a clean title', async () => {
  const saved = [];
  const store = { save: async (note) => saved.push(note) };
  const service = createNotesService({ store, now: () => 42 });
  await service.create('  Plan ');
  assert.deepEqual(saved, [{ id: '42', title: 'Plan', text: '' }]);
});
```

The service receives its store and its clock from outside. This is **dependency injection**, and it is what makes the test so short.

The page can be tested like any web app, with a fake `window.notes`. Finally, a few tests should start the real program. Playwright can do this.

```javascript
import { _electron as electron, expect, test } from '@playwright/test';

test('a note survives a restart', async ({}, info) => {
  const env = { ...process.env, NOTELY_DATA: info.outputPath('data') };
  let app = await electron.launch({ args: ['.'], env });
  let page = await app.firstWindow();
  await page.getByRole('textbox').fill('Buy paint');
  await expect(page.getByText('Saved')).toBeVisible();
  await app.close();

  app = await electron.launch({ args: ['.'], env });
  page = await app.firstWindow();
  await expect(page.getByRole('textbox')).toHaveValue('Buy paint');
  await app.close();
});
```

The main process should use `NOTELY_DATA` for its folder in tests, with `app.setPath('userData', ...)` before the app is ready. So tests never touch real notes. `app.evaluate(...)` runs code in the main process. You need it to replace dialogs of the system, because Playwright cannot click them:

```javascript
await app.evaluate(({ dialog }, file) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
}, '/tmp/example.txt');
```

Run these tests on all systems that you support. On a Linux server without a display, use a virtual one, for example `xvfb-run`.

### Messages that you will meet

| Message or sign | Usual cause |
|---|---|
| `require is not defined` in the page | the page tries to use Node.js; use the bridge |
| `Unable to load preload script` | wrong path, or an error at the top of the script |
| `An object could not be cloned` | a function or element was sent over IPC |
| `Object has been destroyed` | a closed window or its `webContents` is still used |
| `No handler registered for` | a typing error in the channel, or handlers registered too late |
| works with `npm start`, fails when installed | a path to a file that is not in the package, or a missing native module |

### Exercise

A user reports: "The app shows a white window since the update." You cannot reproduce it. List what you do.

### Solution

1. Ask for the version, the system and the log file. Look for `render-process-gone` and for a failed load of the page.
2. Install the released package, not your development version, on the same system. Test the update from the previous version, since old data may be the cause.
3. Start it from a terminal to see the output of the main process, and open the developer tools through a hidden shortcut or a flag.
4. Suspect in this order: old settings that the new code cannot read, a native module that was built for another version, a graphics driver. For the last one, start with `--disable-gpu`.
5. After the correction, add a test that starts the app with a data folder from the old version.

### Key points

- Find out first which process has the problem. Each has its own console.
- Keep logic free of Electron, so that it can be tested in plain Node.js.
- A few tests with Playwright start the real app with its own data folder.
- Log crashes of pages and child processes, without private data.

### Questions

Question: How do you debug the main process?
Answer: Start Electron with the inspect flag and connect a debugger from the editor or a Chromium browser. Output of console.log goes to the terminal. In an installed app, I rely on a log file in the logs folder.

Question: How do you make an Electron app easy to test?
Answer: Put the logic into modules that do not import Electron and receive their store or clock from outside. IPC handlers only check input and call this logic. Then most tests run in plain Node.js, and only a few start the whole app with Playwright.

Question: What do you do when a renderer process crashes?
Answer: Listen to render-process-gone, log the reason and reload the page or show a message, with a limit on repeated reloads. Because the main process still runs, unsaved data can be kept there, and other windows go on.

## Packaging, signing and updating
Your app runs on your machine. Users need an installer that their system trusts, and later a way to get new versions.

### What a package contains

A packaging tool takes the ready-made Electron program for one system, renames it, adds your icon and puts your code into the resources folder. Usually your files are joined in one archive called `app.asar`. Your code can read it like a folder, but not write to it. The archive is not encrypted.

Two tools are common. **Electron Forge** combines packaging, making installers and publishing. **electron-builder** is a separate tool with many installer formats. Choose one.

```javascript
// forge.config.js
module.exports = {
  packagerConfig: {
    asar: true,
    icon: 'images/icon',
    protocols: [{ name: 'Notely', schemes: ['notely'] }],
    osxSign: {},
    osxNotarize: {
      appleId: process.env.APPLE_ID,
      appleIdPassword: process.env.APPLE_APP_PASSWORD,
      teamId: process.env.APPLE_TEAM_ID,
    },
  },
  makers: [
    { name: '@electron-forge/maker-squirrel', config: {} },
    { name: '@electron-forge/maker-dmg', config: {} },
    { name: '@electron-forge/maker-deb', config: {} },
  ],
};
```

`npm run make` then creates installers for the system you are on. Build each system on its own machine in your automated pipeline. Signing for macOS needs a Mac. Processors differ too: build for `x64` and `arm64`, or for both in one universal app on macOS.

### Signing

A signature proves who made the program and that nobody changed it.

- **macOS**: you need a developer certificate from Apple. The app must also be **notarized**: Apple scans it and issues a ticket. Without both, the system refuses to open a downloaded app in the normal way.
- **Windows**: without a signature, users see a warning about an unknown publisher. New signing keys are kept on special hardware or in a cloud service, so the pipeline calls that service.
- **Linux**: packages are usually trusted through the repository or store that they come from.

Certificates and passwords belong in the secret store of your pipeline, never in the repository. Certificates expire. Write down the date, because an app that cannot be signed cannot be updated.

### Native modules

A package such as `better-sqlite3` contains compiled code. It must fit the version of Node.js inside Electron, which often differs from the one on your machine. If it does not fit, you see an error with `NODE_MODULE_VERSION`. The tool `@electron/rebuild` compiles such modules again for Electron. Forge and electron-builder run it for you when they package. A compiled file cannot be loaded from inside the archive, so it must be unpacked next to it. The packaging tools have an option or plugin for that.

### Updates

Electron publishes a new major version about every eight weeks and supports the latest three. Security fixes for Chromium come more often. So automatic updates are a security feature.

The built-in `autoUpdater` works on macOS and Windows. electron-builder has its own package, `electron-updater`, which also covers some Linux formats. The flow is the same:

```javascript
const { autoUpdater } = require('electron-updater');

function startUpdates(askForRestart) {
  autoUpdater.on('error', (error) => log.error('update', error));
  autoUpdater.on('update-downloaded', async ({ version }) => {
    if (await askForRestart(version)) autoUpdater.quitAndInstall();
  });
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 10_000);
  setInterval(check, 4 * 60 * 60 * 1000);
}
```

The app asks a server for a small file that names the newest version. It downloads the package, checks the signature, and installs it on the next start. Never force a restart. The user may be in the middle of a sentence.

### Releasing without fear

1. Raise the version number, for example from 2.3.0 to 2.3.1. The updater compares numbers.
2. Build and sign in the pipeline, not on a laptop.
3. Install the package on each system, and update from the previous public version.
4. Give it to a small share of users first, for example five percent. Watch crash reports for a day, then continue.
5. If it is bad, stop the rollout and publish a corrected version with a **higher** number. Most updaters do not go back to a lower one.

> The worst mistake is a release whose updater is broken. Those users never receive the next version. Test the update from the new version to a dummy next version before you publish.

New versions must also read the data of old ones. And because a user may go back, keep a copy of the data before you change its structure.

### Exercise

After a release, users on Macs with Apple processors report that the app closes at once. On Intel Macs it works. The app uses one native module. What is the likely cause, how do you prove it, and how do you prevent it?

### Solution

The native module was probably compiled only for `x64`, so an `arm64` program cannot load it. Start the app from a terminal on such a Mac. The error names the wrong architecture. The `file` command on the unpacked `.node` file shows it as well. Build the package for both architectures with a rebuild for each, and add a step to the pipeline that starts the packaged app on both kinds of machine.

### Key points

- Your code sits in `app.asar`, which anyone can read, so it must hold no secrets.
- Sign on Windows and macOS, and notarize on macOS.
- Native modules must be compiled for the Electron version and for each processor type.
- Updates are a security duty. Roll out slowly, and test the updater itself.

### Questions

Question: Why do Electron apps need frequent updates even when your own code did not change?
Answer: Each app contains its own Chromium and Node.js. Security problems found in them are fixed for your users only when you ship a build with a newer Electron. Only the latest few major versions receive such fixes.

Question: What is the error about NODE_MODULE_VERSION?
Answer: A native module was compiled for a different Node.js version than the one inside Electron. Rebuild it for Electron with @electron/rebuild, or let the packaging tool do it. Modules built on Node-API are less sensitive, because that interface is stable across versions.

Question: What is notarization?
Answer: After you sign a macOS app, you upload it to Apple, which scans it automatically and confirms it. Without this confirmation, macOS blocks the normal opening of an app that was downloaded from the internet.

Question: You released a version with a serious bug to five percent of users. What now?
Answer: Stop the rollout at once so that no one else gets it. Fix the bug and publish a new version with a higher number, because updaters normally install only higher versions. Then check that affected users can still start the app and update, and add a test for the case.
