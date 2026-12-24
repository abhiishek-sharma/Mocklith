---
title: Going further
level: intermediate
---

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

### Key points

- The page may one day run harmful code, and it can use everything the preload script offers.

### Questions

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

### Key points

- Each app contains its own copy of Chromium and Node.js.

### Questions

Question: Why do Electron apps need frequent updates even when your own code did not change?
Answer: Each app contains its own copy of Chromium and Node.js. Security problems found in them are fixed only when you ship a build with a newer Electron version.
