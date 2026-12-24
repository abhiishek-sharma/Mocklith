---
title: In depth
level: advanced
---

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

### Key points

- It runs the preload script and the page in separate JavaScript contexts.

### Questions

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

### Key points

- The indexing probably runs in the main process, which coordinates every window.

### Questions

Question: All windows of an Electron app freeze for a moment while it indexes files. What is the likely cause and the fix?
Answer: The indexing probably runs in the main process, which coordinates every window. Move it to a utility process or worker thread and send back only small results.
