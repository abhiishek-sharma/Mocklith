---
title: Electron
group: frameworks
summary: Build desktop apps with web technology, safe process boundaries and signed updates.
aliases: Electron.js, ElectronJS
---

# Basic

## Main process and renderer process
Electron lets you build desktop apps with JavaScript, HTML and CSS. It ships with Chromium to show the pages and Node.js to reach the system. An app has two kinds of process. There is one main process. It starts first, creates windows, and handles menus, files and other system features. Each window has a renderer process that shows a web page. By default the renderer has no access to Node.js, so a page cannot read files directly. It must ask the main process. This split is there for safety and stability: a crash in one window does not have to end the whole app. The price is a large download and more memory than a native app, because each app brings its own browser.

```javascript
// main.js
const { app, BrowserWindow } = require('electron');

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 900, height: 600 });
  win.loadFile('index.html');
});
```

Question: Which process may open a file from the disk, and why not the other one?
Answer: The main process may, because it has access to Node.js and the system. The renderer shows web content and has no such access by default, so harmful content on a page cannot reach the files of the user.

## Windows and the app lifecycle
The app sends events that you must handle, because desktop systems have different habits. You may create windows only after the app is ready. On Windows and Linux, users expect the app to end when the last window is closed. On macOS, the app stays open, and a click on its icon in the Dock should open a new window. If two copies of the app can run at once, they may write to the same files. Ask for the single instance lock at the start, and bring the first window to the front when a second start is tried. Create the window hidden and show it when it is ready, so the user does not see a white flash.

```javascript
const { app, BrowserWindow } = require('electron');

function createWindow() {
  const win = new BrowserWindow({ show: false });
  win.once('ready-to-show', () => win.show());
  win.loadFile('index.html');
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => BrowserWindow.getAllWindows()[0]?.focus());
  app.whenReady().then(createWindow);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
```

Question: Why does the code not quit on macOS when the last window is closed?
Answer: On macOS, users expect an app to stay open without windows until they quit it. A click on the Dock icon then opens a new window, which the activate event handles.

# Intermediate

## Messages through a preload script
The page and the main process talk by messages, called IPC. A preload script runs before the page and stands between them. With `contextBridge` it gives the page a few named functions. The page calls `window.notes.save(text)`, the preload script sends the request with `ipcRenderer.invoke`, and the main process answers through `ipcMain.handle`. The result comes back as a promise.

Keep this interface narrow. Do not hand the whole `ipcRenderer` to the page, and do not offer a function such as `readFile(path)` that takes any path. If harmful code gets into the page, it can use everything you offer. Messages are copied, so functions and most class instances cannot be sent. Avoid `sendSync`, because it freezes the page until the answer comes.

```javascript
// preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('notes', {
  save: (text) => ipcRenderer.invoke('notes:save', text),
});

// main.js
const { app, ipcMain } = require('electron');
const { writeFile } = require('node:fs/promises');
const path = require('node:path');

ipcMain.handle('notes:save', async (event, text) => {
  if (typeof text !== 'string' || text.length > 100_000) {
    throw new Error('Invalid note');
  }
  await writeFile(path.join(app.getPath('userData'), 'note.txt'), text);
});
```

Question: Why is a function saveNote(text) safer to offer to the page than writeFile(path, text)?
Answer: The page may one day run harmful code, and it can use everything the preload script offers. With saveNote it can only change the note. With writeFile it could overwrite any file the user can write.

## Packaging, signing and updates
Users do not have Node.js, so a tool such as Electron Forge or electron-builder packs your code, Chromium and Node.js into an installer for each system. Your source is placed in an `asar` archive. It is easy to unpack, so never put a secret key in the app. Sign the installer with a certificate. Without it, macOS and Windows warn the user or block the app. On macOS, the app must also be notarized, which means it is checked by Apple.

Automatic updates are important for security, because an old app contains an old Chromium. Release a new version to a small group first, since a bad update can break the updater itself. Native modules must be built for the exact Electron version. A module that was built for your normal Node.js can fail to load.

```javascript
// forge.config.js
module.exports = {
  packagerConfig: {
    asar: true,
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

Question: Why do Electron apps need frequent updates even when your own code did not change?
Answer: Each app contains its own copy of Chromium and Node.js. Security problems found in them are fixed only when you ship a build with a newer Electron version.

# Advanced

## Limiting the damage of injected code
In a normal website, injected script is limited by the browser. In a desktop app it may reach the whole computer, so you need several layers. Keep the safe defaults: `contextIsolation` on, `sandbox` on and `nodeIntegration` off. Context isolation keeps the page and the preload script in separate JavaScript worlds, so the page cannot change functions that your preload code uses.

Then reduce what can go wrong. Set a strict content security policy. Load remote content only when you must, over HTTPS, and without your preload interface. Stop navigation to foreign pages and decide yourself what happens to new windows. Pass only checked `https:` links to `shell.openExternal`, because other schemes can start programs. In each IPC handler, check the sender and the input, as you would in a public web API.

```javascript
const { app, shell } = require('electron');

app.on('web-contents-created', (event, contents) => {
  contents.on('will-navigate', (navigation) => {
    if (new URL(navigation.url).origin !== 'https://app.example.com') {
      navigation.preventDefault();
    }
  });

  contents.setWindowOpenHandler(({ url }) => {
    if (new URL(url).protocol === 'https:') {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
});
```

Question: What does context isolation protect against?
Answer: It runs the preload script and the page in separate JavaScript contexts. Code in the page therefore cannot change built-in functions to trick the preload script or reach its powerful objects.

## Startup time, memory and a busy main process
The main process handles input and coordinates all windows. If you run a synchronous file call or a long calculation there, every window can freeze. Use async calls, and move heavy work to a worker thread or to a `utilityProcess`, a separate process with Node.js that can also talk to a window directly through a message port. This also keeps a crash in a native module away from the main process.

Startup is often slow because too many modules are loaded before the first window appears. Bundle your code, load modules when they are needed, and delay work such as the update check. Every window costs a renderer process, so reuse hidden windows with care, since they keep their memory. Send small messages over IPC, because large objects are copied. Measure with the Chromium tools for the page and a CPU profile for the main process.

```javascript
// main.js
const { app, utilityProcess } = require('electron');
const path = require('node:path');

let indexer;

app.whenReady().then(() => {
  createWindow();
  indexer = utilityProcess.fork(path.join(__dirname, 'indexer.js'));
  indexer.on('message', (result) => showIndexState(result));
  indexer.on('exit', (code) => {
    if (code !== 0) reportIndexerCrash(code);
  });
  indexer.postMessage({ type: 'start' });
});
```

Question: All windows of an Electron app freeze for a moment while it indexes files. What is the likely cause and the fix?
Answer: The indexing probably runs in the main process, which coordinates every window. Move it to a utility process or worker thread and send back only small results.
