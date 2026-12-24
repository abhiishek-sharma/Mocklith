---
title: Your first desktop app
level: basic
---

## What Electron is and how to start
A website runs in a tab of the browser. It cannot open any file it likes, it has no icon in the taskbar, and it ends when the tab is closed. A desktop app can do all of this, but the usual way to write one is different for Windows, macOS and Linux. **Electron** gives you one way for all three. You write HTML, CSS and JavaScript, and Electron runs it as a normal desktop program.

It does this by shipping two things inside each app:

- **Chromium**, the open source base of several browsers. It draws your pages.
- **Node.js**, the JavaScript runtime that can read files, start programs and open network connections.

Around these, Electron adds its own functions for windows, menus, dialogs, notifications and more.

### What you gain and what you pay

The gain is clear. A web team can build a desktop app, the same code runs on three systems, and because you ship the browser yourself, pages look the same everywhere. The price is just as clear. Each app contains a whole browser, so even a tiny app is large on disk and uses more memory than a native one. You also take on the duty to ship updates, because a security hole in Chromium is a hole in your app.

Electron fits tools that people keep open for hours, such as editors, chat programs and dashboards that need local files. For a small helper, or if a website would do, choose something lighter.

### A first app by hand

You need Node.js for development. Users of the finished app do not.

```bash
mkdir notely
cd notely
npm init -y
npm install --save-dev electron
```

Three files are enough. First, in `package.json`, name the start file and add a script:

```json
{
  "name": "notely",
  "version": "1.0.0",
  "main": "main.js",
  "scripts": { "start": "electron ." }
}
```

`electron .` starts Electron with the app in the current folder. Electron reads `main` and runs that file.

```javascript
// main.js
const { app, BrowserWindow } = require('electron');

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 900, height: 600 });
  win.loadFile('index.html');
});
```

```html
<!-- index.html -->
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'"
    />
    <title>Notely</title>
  </head>
  <body>
    <h1>My notes</h1>
    <textarea id="text"></textarea>
    <script src="renderer.js"></script>
  </body>
</html>
```

`app` stands for the whole program. `whenReady()` returns a promise that is done when Electron has started. Creating a window earlier is an error. `BrowserWindow` is a real window of the system, and `loadFile` shows a page in it. The meta tag is a **content security policy**. It tells the page to run only scripts that come from the app itself. You will read more about it in the security lesson. Run `npm start` to see the window.

### Two kinds of process

A **process** is a running program with its own memory. An Electron app has several.

| Point | Main process | Renderer process |
|---|---|---|
| How many | exactly one | usually one per window |
| Starts with | the file named in `main` | an HTML page |
| Can use | Node.js and all of Electron | the web platform, such as DOM and `fetch` |
| Job | windows, menus, files, the life of the app | the user interface |

By default, the page has **no** access to Node.js. If you write `require('fs')` in `renderer.js`, you get an error. This is on purpose. A page shows content, and content can be harmful: a note, a message, an image from the web. If such content could run code with Node.js, it could read or delete the files of the user. So the page must ask the main process, which decides. The next lessons show how.

The split has a second benefit. If a page crashes or hangs, the main process and other windows can go on.

### A project from a tool

For real work, use a tool that also handles building installers. **Electron Forge** is the one that the Electron project maintains.

```bash
npm init electron-app@latest notely -- --template=vite
cd notely
npm start
```

The result has the same three parts: a main file, a page and a small file between them, called the preload script. The template adds a bundler, which joins your files and reloads the page while you work.

### First help when something fails

- Output of `console.log` in the main process appears in the terminal. Output of the page appears in the developer tools of the window. Open them from the View menu or with `win.webContents.openDevTools()`.
- A white window usually means a wrong path or a script error. Look in the developer tools first.
- If you change `main.js`, you must restart the app. For the page, a reload is enough.

### Key points

- An Electron app ships its own Chromium and Node.js, so it runs without either being installed.
- There is one main process with full access, and a renderer process per window without Node.js.
- Create windows only after `app.whenReady()`.
- Logs of the main process are in the terminal, and logs of a page are in its developer tools.

### Questions

Question: What does Electron consist of?
Answer: It combines Chromium, which draws the user interface, with Node.js, which gives access to files, processes and the network, and adds its own APIs for desktop features such as windows, menus and notifications. Each app ships its own copy of all this.

Question: What is the difference between the main process and a renderer process?
Answer: There is one main process. It runs the start file, has Node.js and controls windows and the life of the app. Each window normally has a renderer process that shows a web page and has only web features by default. They exchange messages.

Question: Why can the page not simply use the fs module?
Answer: A page may show content from outside, and if harmful code gets in, Node.js would give it the whole computer. So Node.js is off in pages, and the page asks the main process for a few well-defined actions.

Question: Name two disadvantages of Electron.
Answer: Each app brings its own browser, so downloads and memory use are larger than for native apps. And you must ship regular updates, because security problems in Chromium or Node.js affect your app until you release a new build.

## Windows and the life of the app
A window appears, is moved, hidden, and closed. Meanwhile the app itself lives by the rules of each desktop system. Users notice at once if an app breaks these rules.

### Starting and ending

On Windows and Linux, people expect a program to end when its last window closes. On macOS, the program stays in the Dock, and a click on its icon opens a new window. Your code must handle both.

```javascript
const { app, BrowserWindow } = require('electron');
const path = require('node:path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    minWidth: 480,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile('index.html');
  return win;
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
```

- `process.platform` is `'darwin'` on macOS, `'win32'` on Windows and `'linux'` on Linux.
- `activate` is sent on macOS when the user clicks the Dock icon.
- `show: false` with `ready-to-show` avoids a white flash. The window appears when the page has been drawn once. If loading takes long, a window with a fitting `backgroundColor` that is shown at once can feel faster.
- `path.join(__dirname, ...)` builds a path next to the current file. A bare `'preload.js'` would depend on the folder from which the app was started.

### One copy of the app

If the user starts the app twice, two main processes may write to the same files and damage them. Ask for a lock at the start.

```javascript
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
}
```

The first copy gets the lock. The second gets `false` and quits, and the first receives `second-instance`, so it can bring its window to the front. Put the rest of your start code into the `else` part too.

### Closing with unsaved work

These events come in order when the user quits: `before-quit` for the app, `close` for each window, `closed` when a window is gone, then `will-quit`. In `close` you can still stop.

```javascript
let mayClose = false;

win.on('close', async (event) => {
  if (mayClose || !hasUnsavedText) return;
  event.preventDefault();
  const { response } = await dialog.showMessageBox(win, {
    type: 'question',
    message: 'Close without saving?',
    buttons: ['Cancel', 'Close'],
    defaultId: 0,
    cancelId: 0,
  });
  if (response === 1) {
    mayClose = true;
    win.close();
  }
});
```

`preventDefault()` must be called at once, before the first `await`, because Electron does not wait for the promise. After the answer, the code closes the window again with a flag set. Without the flag, the question would come back forever.

After `closed`, the window object can no longer be used. A call such as `win.show()` then fails with "Object has been destroyed". Set your variable to `null` in `closed`, or check `win.isDestroyed()`.

### Remembering size and place

Users expect a window to come back where they left it. Save `win.getNormalBounds()` when the window closes, and pass the saved values on the next start. Check first that the place still exists. The user may have unplugged the second monitor, and then the window would open where nobody can see it.

```javascript
const { screen } = require('electron');

function isVisible(bounds) {
  return screen.getAllDisplays().some(({ workArea }) =>
    bounds.x < workArea.x + workArea.width &&
    bounds.x + bounds.width > workArea.x &&
    bounds.y >= workArea.y &&
    bounds.y < workArea.y + workArea.height
  );
}
```

### Kinds of windows

| Option | Meaning |
|---|---|
| `parent: win` | stays above its parent |
| `parent: win, modal: true` | also blocks the parent until it is closed |
| `frame: false` | no title bar, so you draw your own |
| `titleBarStyle: 'hidden'` | hides the title but can keep the system buttons |
| `alwaysOnTop: true` | stays above other programs |

Without a frame, the user cannot move the window. Mark an area of your page with the CSS property `app-region: drag`, and its buttons with `app-region: no-drag`.

### Exercise

Extend `createWindow` so that the app reopens at the last size and position. Use two functions `readBounds()` and `writeBounds(bounds)`, which you may assume exist. If nothing was saved or the place is not visible, use 1000 by 700.

### Solution

```javascript
function createWindow() {
  const saved = readBounds();
  const bounds = saved && isVisible(saved) ? saved : { width: 1000, height: 700 };
  const win = new BrowserWindow({ ...bounds, show: false });
  win.once('ready-to-show', () => win.show());
  win.on('close', () => writeBounds(win.getNormalBounds()));
  win.loadFile('index.html');
}
```

`getNormalBounds` returns the size before maximizing, so a maximized window does not lose its normal size. The event is `close`, not `closed`, because the window must still exist when you ask it.

### Key points

- On macOS an app stays open without windows, and `activate` should open a new one.
- Use the single instance lock so that two copies do not write the same files.
- Call `preventDefault()` in `close` at once, ask, and then close again with a flag.
- Check that a saved window position is still on a display.

### Questions

Question: Why does the usual start code not quit the app on macOS when the last window is closed?
Answer: macOS users expect an app to stay open until they quit it. A click on its Dock icon should then open a new window, which the activate event handles. On Windows and Linux, closing the last window should end the program.

Question: How do you prevent two running copies of an app?
Answer: Call app.requestSingleInstanceLock at the start and quit if it returns false. The first copy receives the second-instance event, where it restores and focuses its window. It can also read the command line of the second start from that event.

Question: An async handler for the close event calls preventDefault after an await, and the window closes anyway. Why?
Answer: Electron checks the event as soon as the handler returns, and an async function returns at its first await. preventDefault must be called before that. Then you ask the user and close the window from code.

## Preload scripts and messages between processes
The page needs to save a note. It has no file access, and the main process has no access to the text in the page. They must talk. This is called **inter-process communication**, or IPC. Two rules shape it: processes share no memory, so everything is sent as a copy, and the page should be able to ask only for what you allow.

### The three files

```javascript
// preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('notes', {
  load: () => ipcRenderer.invoke('notes:load'),
  save: (text) => ipcRenderer.invoke('notes:save', text),
});
```

```javascript
// main.js (part)
const { app, ipcMain } = require('electron');
const { readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');

const noteFile = () => path.join(app.getPath('userData'), 'note.txt');

ipcMain.handle('notes:load', async () => {
  try {
    return await readFile(noteFile(), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
});

ipcMain.handle('notes:save', async (event, text) => {
  if (typeof text !== 'string' || text.length > 1_000_000) {
    throw new Error('Invalid note');
  }
  await writeFile(noteFile(), text);
});
```

```javascript
// renderer.js
const area = document.querySelector('#text');

async function start() {
  area.value = await window.notes.load();
}

area.addEventListener('change', async () => {
  try {
    await window.notes.save(area.value);
  } catch (error) {
    alert('Could not save the note.');
  }
});

start();
```

### Following one message

1. The page calls `window.notes.save(text)`. This is an ordinary function for the page.
2. The **preload script** has created this function. A preload script runs in the renderer process before the page, and it may use a few Electron modules, such as `ipcRenderer`. `contextBridge.exposeInMainWorld` puts the object `notes` on the `window` of the page.
3. `ipcRenderer.invoke('notes:save', text)` sends a message on the **channel** `notes:save` and returns a promise. A channel is only a name. A prefix such as `notes:` keeps names apart in a larger app.
4. In the main process, the function that was registered with `ipcMain.handle` for this channel runs. Its first parameter is an event object with information about the sender. The others are what the page sent.
5. What the handler returns goes back and becomes the result of the promise. If it throws, the promise in the page is rejected.

A channel can have one handler. If you call `handle` twice for the same name, for example each time a window is created, you get an error. Register handlers once, when the app starts.

`ENOENT` is the code for "no such file". On the first start there is no note yet, which is not an error, so the handler returns an empty text.

### Why this extra file exists

The page and the preload script share a process, but by default they live in separate JavaScript worlds. This is **context isolation**. The page cannot reach the variables of the preload script, and it cannot change built-in functions that the script uses. The bridge is the only door.

So keep the door small:

- Offer actions with a clear meaning, such as `save(text)`. Do not offer `writeFile(path, text)`, because then any code in the page could overwrite any file.
- Never expose `ipcRenderer` itself. With it, the page could send any message to any channel.
- Check each value in the main process. The preload script is not a safe place for checks alone.

> Treat the main process like a web server and the page like an unknown client. This one idea prevents most security problems in Electron apps.

### What can be sent

Values are copied with the **structured clone** method, the same that web workers use. Strings, numbers, arrays, plain objects, dates, maps, sets and byte arrays work. Functions, DOM elements and symbols cause an error. An instance of your own class arrives as a plain object without its methods.

### When the preload script does not work

- `window.notes` is `undefined`: the path in `webPreferences.preload` is wrong, or the script threw an error before it reached the bridge. The console of the page shows both.
- `module not found` in the preload script: preload scripts are **sandboxed** by default. They can load only a small part of Electron and a few Node.js modules, and not your own files. If you want to split the script, let a bundler join it into one file.
- "No handler registered for ...": the names of the channels differ, or the handler was not registered yet.

### Exercise

Add a button "Word count" that asks the main process for the number of words in the saved file. Write all three parts.

### Solution

```javascript
// preload.js, inside the object
countWords: () => ipcRenderer.invoke('notes:count-words'),

// main.js
ipcMain.handle('notes:count-words', async () => {
  const text = await readFile(noteFile(), 'utf8').catch(() => '');
  return text.split(/\s+/).filter(Boolean).length;
});

// renderer.js
document.querySelector('#count').addEventListener('click', async () => {
  const words = await window.notes.countWords();
  document.querySelector('#result').textContent = `${words} words`;
});
```

`filter(Boolean)` removes the empty strings that `split` gives for an empty file or for spaces at the ends. The page never learns where the file is.

### Key points

- The page calls a function from the preload script, which sends a message, and a handler in the main process answers.
- `invoke` and `handle` belong together and give the page a promise.
- Expose a few functions with a clear purpose, never `ipcRenderer` or general file access.
- Messages are copies, so functions and class behavior are lost.

### Questions

Question: What is a preload script for?
Answer: It runs in the renderer process before the page and may use a few Electron modules. It uses contextBridge to give the page a small set of functions that send messages to the main process. So the page gets the features it needs without access to Node.js or to the message system itself.

Question: Why is a function saveNote(text) safer than writeFile(path, text)?
Answer: If harmful code runs in the page, it can call everything the preload script offers. With saveNote it can only change the note. With writeFile it could overwrite any file that the user can write, including programs that start by themselves.

Question: What happens if you send an object with methods over IPC?
Answer: Values are copied with structured clone. A plain object that contains a function causes an error, and an instance of a class arrives as a plain object without its methods. Send plain data and add behavior on the other side.

Question: You get "Attempted to register a second handler" after opening a second window. What is wrong?
Answer: ipcMain.handle is called inside the function that creates a window, so it runs again for each window. A channel accepts only one handler. Register all handlers once at the start of the app.

## Menus, dialogs, tray and other native features
An app feels at home on the desktop when it uses what the system offers. All these features live in the main process.

### The application menu

```javascript
const { app, Menu } = require('electron');

const isMac = process.platform === 'darwin';

const template = [
  ...(isMac ? [{ role: 'appMenu' }] : []),
  {
    label: 'File',
    submenu: [
      {
        label: 'Save',
        accelerator: 'CmdOrCtrl+S',
        click: (item, win) => win?.webContents.send('menu:save'),
      },
      { type: 'separator' },
      { role: isMac ? 'close' : 'quit' },
    ],
  },
  { role: 'editMenu' },
  { role: 'viewMenu' },
  { role: 'windowMenu' },
];

Menu.setApplicationMenu(Menu.buildFromTemplate(template));
```

A **role** is a ready entry with the right label, shortcut and behavior for the system. An **accelerator** is a keyboard shortcut. `CmdOrCtrl` means the Command key on macOS and Control elsewhere.

Do not drop `editMenu` on macOS. There, the shortcuts for copy and paste come from the menu. Without it, they stop working in your text fields.

Here the main process starts the conversation. `win.webContents.send` sends a message to one page. The preload script passes it on:

```javascript
// preload.js, inside the exposed object
onSave: (listener) => {
  const handler = () => listener();
  ipcRenderer.on('menu:save', handler);
  return () => ipcRenderer.removeListener('menu:save', handler);
},
```

The wrapper `() => listener()` is there for a reason. It keeps the event object, which gives access to `ipcRenderer`, away from the page. The returned function lets the page stop listening.

For a menu on right click, listen to `context-menu` on `webContents` and call `menu.popup()`.

### Dialogs

```javascript
const { BrowserWindow, dialog, ipcMain } = require('electron');
const { readFile } = require('node:fs/promises');

ipcMain.handle('notes:open', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'Text', extensions: ['txt', 'md'] }],
  });
  if (canceled) return null;
  return { name: filePaths[0], text: await readFile(filePaths[0], 'utf8') };
});
```

The user picks the file, and the page only receives its content. This is a safe pattern, because the page never names a path. There are also `showSaveDialog`, `showMessageBox` and `showErrorBox`. Avoid the versions that end in `Sync`. They stop the main process, and with it every window, until the user answers.

### Tray, notifications and shortcuts

A **tray** icon sits next to the clock. It suits programs that work in the background.

```javascript
const { app, Menu, Notification, Tray } = require('electron');
const path = require('node:path');

let tray;

function createTray(showWindow) {
  tray = new Tray(path.join(__dirname, 'icon.png'));
  tray.setToolTip('Notely');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open', click: showWindow },
      { label: 'Quit', click: () => app.quit() },
    ])
  );
}

function notify(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const note = new Notification({ title, body });
  note.on('click', onClick);
  note.show();
}
```

`tray` is a variable at the top of the file on purpose. If the only reference is inside a function, JavaScript may collect the object as garbage, and the icon vanishes after a while.

If closing the window should only hide it, stop the `close` event and call `win.hide()`. Then set a flag in `before-quit`, so that a real quit still works. Tell the user once that the program goes on in the tray.

`globalShortcut.register('CmdOrCtrl+Shift+N', ...)` reacts even when another program is active. It returns `false` if another program owns the combination. Use as few as possible, and release them in `will-quit` with `globalShortcut.unregisterAll()`.

### Other modules worth knowing

| Module | Purpose |
|---|---|
| `shell` | open a web page in the normal browser, show a file in its folder, move it to the trash |
| `clipboard` | read and write the clipboard |
| `nativeTheme` | dark or light mode, and an event when it changes |
| `powerMonitor` | events for sleep, wake-up and battery |
| `screen` | sizes and positions of displays |
| `app.setLoginItemSettings` | start with the system, on Windows and macOS |

For dark mode, the page can also use the CSS media query `prefers-color-scheme`, without any message.

### Differences that you must test

Icons need different formats and sizes. The menu is at the top of the screen on macOS and in the window elsewhere. Some Linux desktops show no tray icons. On Windows, notifications need an app id, which installers usually set. So test on each system that you support, on a real machine or a virtual one.

### Exercise

Add an "Export" action: a menu entry with the shortcut `CmdOrCtrl+E` lets the user choose a place, and the current text is written there. List the messages in order.

### Solution

1. The menu entry runs in the main process and sends `menu:export` to the page.
2. The page reads its text and calls `window.notes.export(text)`.
3. The preload script calls `ipcRenderer.invoke('notes:export', text)`.
4. The main process checks the text, opens the save dialog, writes the file and returns whether it was saved.

```javascript
ipcMain.handle('notes:export', async (event, text) => {
  if (typeof text !== 'string') throw new Error('Invalid note');
  const win = BrowserWindow.fromWebContents(event.sender);
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    defaultPath: 'note.txt',
  });
  if (canceled) return false;
  await writeFile(filePath, text);
  return true;
});
```

The page could send any text, but only to a place that the user has chosen in a dialog of the system.

### Key points

- Menus, dialogs, tray icons and notifications belong to the main process.
- Use roles for standard menu entries, and keep the edit menu on macOS.
- `webContents.send` sends a message from the main process to one page.
- Keep a reference to the tray object, and avoid dialogs that end in `Sync`.

### Questions

Question: How does the main process send a message to a page?
Answer: It calls webContents.send on the window with a channel name and data. The preload script listens with ipcRenderer.on and passes only the data to a function from the page. There is no answer by default, so the page calls invoke if it wants to reply.

Question: Copy and paste shortcuts do not work in your app on macOS. What is a likely cause?
Answer: The app sets its own menu without an edit menu. On macOS these shortcuts come from the menu entries. Add the editMenu role or entries with the roles copy, paste, cut and selectAll.

Question: The tray icon disappears after some minutes. Why?
Answer: The Tray object was stored only in a local variable, so the garbage collector removed it. Keep it in a variable that lives as long as the app.

Question: Why should the preload script not hand the event object of a message to the page?
Answer: The event object refers to ipcRenderer through its sender. With it, code in the page could send any message on any channel, which defeats the narrow interface. Pass only the data.
