---
title: The basics
level: basic
---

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

### Key points

- The main process may, because it has access to Node.js and the system.

### Questions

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

### Key points

- On macOS, users expect an app to stay open without windows until they quit it.

### Questions

Question: Why does the code not quit on macOS when the last window is closed?
Answer: On macOS, users expect an app to stay open without windows until they quit it. A click on the Dock icon then opens a new window, which the activate event handles.
