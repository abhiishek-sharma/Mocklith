---
title: Project: a time tracker in the tray
level: advanced
---

## Design the tracker and write its core
You now build a small tool that many people would really use: a time tracker. It sits in the tray. The user starts and stops work on a project, sees the hours of today and can export them. It must not lose time when the computer sleeps or the app ends.

### What must be true

Write the rules down before the code.

1. At most one project is running.
2. Starting a project stops the one that runs.
3. If the computer sleeps, the time of sleeping does not count.
4. If the app or the computer crashes, at most one minute is lost.
5. The page never decides what is stored. It asks, and the main process answers.

### Who does what

```text
src/
  core/tracker.js        rules and calculations, no Electron, no files
  main/main.js           start of the app, windows, tray
  main/ipc.js            handlers that check input
  main/store.js          the JSON store from the lesson on storing data
  preload/preload.js     the bridge
  renderer/index.html    the page
  renderer/page.js
```

The core knows nothing about its surroundings. It gets the time as a number, so a test can use any time it likes.

### An important choice about time

A simple design keeps a counter and adds one each second. It is wrong in several ways. Timers are slowed down in the background, they stop during sleep, and small errors add up. Store the **moments** instead: a list of entries with start and end. The duration is then a subtraction. A timer is only needed to redraw the display.

### The core

```javascript
export class Tracker {
  constructor(state = { entries: [], running: null }) {
    this.entries = state.entries;
    this.running = state.running;
  }

  start(project, now) {
    const name = String(project).trim();
    if (!name || name.length > 60) throw new Error("Invalid project");
    this.stop(now);
    this.running = { project: name, start: now, seen: now };
  }

  stop(now) {
    if (!this.running) return;
    const { project, start } = this.running;
    if (now > start) this.entries.push({ project, start, end: now });
    this.running = null;
  }

  heartbeat(now) {
    if (this.running) this.running.seen = now;
  }

  recover() {
    if (this.running) this.stop(this.running.seen);
  }

  totals(from, to, now) {
    const open = this.running
      ? [{ ...this.running, end: now }]
      : [];
    const result = {};
    for (const { project, start, end } of [...this.entries, ...open]) {
      const ms = Math.min(end, to) - Math.max(start, from);
      if (ms > 0) result[project] = (result[project] ?? 0) + ms;
    }
    return result;
  }
}

const MINUTE = 60_000;
const tracker = new Tracker();
tracker.start("Website", 0);
tracker.start("Meetings", 30 * MINUTE);
tracker.heartbeat(40 * MINUTE);
console.log(tracker.totals(0, 1e9, 45 * MINUTE));
console.log(tracker.totals(20 * MINUTE, 35 * MINUTE, 45 * MINUTE));

const saved = JSON.parse(JSON.stringify(tracker));
const afterCrash = new Tracker(saved);
afterCrash.recover();
console.log(afterCrash.entries.at(-1).end / MINUTE, afterCrash.running);
```

Output:
```text
{ Website: 1800000, Meetings: 900000 }
{ Website: 600000, Meetings: 300000 }
40 null
```

The example is one runnable file. In the project, the lines after the class move into tests. The core is written as an ES module, and the bundler from the lesson on builds joins it with the main process code, which uses `require` here.

Look at three parts.

- `heartbeat` notes, once a minute, that the app is alive. After a crash, `recover` closes the open entry at the last heartbeat. Without it, a computer that was off for the weekend would report 60 hours of work.
- `totals` cuts each entry to the wanted period with `Math.max` and `Math.min`. An entry from 23:30 to 00:30 thus counts half an hour for each day.
- The class has only plain fields, so `JSON.stringify` can store it and the constructor can take it back.

### Connecting it to the system

```javascript
// src/main/ipc.js
const { ipcMain, powerMonitor } = require('electron');

function connect({ tracker, save, changed }) {
  const summary = () => {
    const now = Date.now();
    const midnight = new Date().setHours(0, 0, 0, 0);
    return {
      running: tracker.running,
      today: tracker.totals(midnight, now, now),
      time: now,
    };
  };

  async function act(work) {
    work(Date.now());
    await save(tracker);
    const state = summary();
    changed(state);
    return state;
  }

  ipcMain.handle('tracker:get', () => summary());
  ipcMain.handle('tracker:start', (event, project) => {
    if (typeof project !== 'string') throw new Error('Invalid project');
    return act((now) => tracker.start(project, now));
  });
  ipcMain.handle('tracker:stop', () => act((now) => tracker.stop(now)));

  powerMonitor.on('suspend', () => act((now) => tracker.stop(now)));
  setInterval(() => act((now) => tracker.heartbeat(now)), 60_000);
  return { act, summary };
}

module.exports = { connect };
```

`act` is the only way to change something. It applies the change, saves, and informs everybody through `changed`. So it is impossible to forget one of the three steps.

When the computer goes to sleep, the running entry ends. There may be too little time to finish writing the file at this point. Then the heartbeat limits the loss to a minute, and `recover` runs only after a crash. If the app survives the sleep, the tracker in memory is right anyway.

Do not forget the clock itself. `Date.now()` follows the clock of the computer, and the user or a time server can change it. If it jumps back, an entry could end before it starts. The check `now > start` in `stop` drops such an entry instead of storing a negative time.

### Exercise

Users forget to stop the clock in the evening. Add a rule to the core: `heartbeat(now, idleSeconds)` stops the running entry if the user has not touched the computer for 15 minutes, at the moment when the pause began.

### Solution

```javascript
heartbeat(now, idleSeconds = 0) {
  if (!this.running) return;
  if (idleSeconds >= 15 * 60) this.stop(now - idleSeconds * 1000);
  else this.running.seen = now;
}
```

The main process passes `powerMonitor.getSystemIdleTime()`. The core stays free of Electron, so a test can call `heartbeat(60 * MINUTE, 1200)` and expect an entry that ends after 40 minutes. If the pause began before the start of the entry, `stop` stores nothing, because the end is not after the start.

### Key points

- Store moments and calculate durations. Do not count seconds.
- A heartbeat limits what a crash can cost.
- One function applies, saves and announces each change.
- The core gets the time as a parameter, so it can be tested without waiting.

### Questions

Question: Why store start and end times instead of counting seconds with a timer?
Answer: Timers are late or paused when the app is in the background, busy or asleep, and the errors add up. With stored moments, the duration is exact at any time, survives a restart and can be cut at midnight. The timer only refreshes the display.

Question: How does the tracker avoid counting a weekend after a crash on Friday?
Answer: Each minute, it saves the time at which it was last alive. At the next start, an entry that is still open is closed at that time. So at most about a minute is lost and nothing false is added.

Question: Why is the core class free of Electron and of Date.now?
Answer: It can then run in plain Node.js tests with any times, such as midnight or a crash. The outer layer supplies the real time, files and events. The same core could also be used in a website or a server.

## Tray, page, tests and release
The core works. Now it gets a face: a tray icon that shows the state, and a small window.

### The start of the app

```javascript
// src/main/main.js
const { app, BrowserWindow, Menu, Tray } = require('electron');
const path = require('node:path');
const { Tracker } = require('../core/tracker.js');
const { connect } = require('./ipc.js');
const { openStore } = require('./store.js');

let win = null;
let tray = null;

function showWindow() {
  if (win) return win.show();
  win = new BrowserWindow({
    width: 360,
    height: 480,
    webPreferences: { preload: path.join(__dirname, '../preload/preload.js') },
  });
  win.on('closed', () => (win = null));
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
}

function drawTray(state, stop) {
  const name = state.running?.project;
  tray.setToolTip(name ? `Working on ${name}` : 'Not working');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open', click: showWindow },
      { label: 'Stop', enabled: Boolean(name), click: stop },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    ])
  );
}

async function start() {
  await app.whenReady();
  const store = await openStore(app.getPath('userData'));
  const tracker = new Tracker(store.state);
  tracker.recover();

  tray = new Tray(path.join(__dirname, '../../images/tray.png'));
  const changed = (state) => {
    drawTray(state, stop);
    win?.webContents.send('tracker:changed', state);
  };
  const { act, summary } = connect({ tracker, save: store.save, changed });
  const stop = () => act((now) => tracker.stop(now));
  changed(summary());
  showWindow();
  stopBeforeQuit(stop);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', showWindow);
  app.on('window-all-closed', () => {});
  start();
} else {
  app.quit();
}
```

- The app lives in the tray, so `window-all-closed` does nothing. An empty handler is needed, because without any handler Electron quits.
- The window is created when it is needed and really closed afterwards. So the app needs little memory while it only waits.
- `win?.` sends only if a window exists. The tray menu and the page call the same functions, so both always agree.

Quitting should store the running entry. The save is asynchronous, so the first attempt to quit is stopped:

```javascript
function stopBeforeQuit(stop) {
  let saved = false;
  app.on('before-quit', (event) => {
    if (saved) return;
    event.preventDefault();
    stop().finally(() => {
      saved = true;
      app.quit();
    });
  });
}
```

### Bridge and page

```javascript
// src/preload/preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tracker', {
  get: () => ipcRenderer.invoke('tracker:get'),
  start: (project) => ipcRenderer.invoke('tracker:start', project),
  stop: () => ipcRenderer.invoke('tracker:stop'),
  onChange: (listener) => {
    ipcRenderer.on('tracker:changed', (event, state) => listener(state));
  },
});
```

```javascript
// src/renderer/page.js
const list = document.querySelector('#today');
const form = document.querySelector('form');
let state = null;

function format(ms) {
  const minutes = Math.floor(ms / 60_000);
  const rest = String(minutes % 60).padStart(2, '0');
  return `${Math.floor(minutes / 60)}:${rest}`;
}

function draw() {
  const extra = Date.now() - state.time;
  const rows = Object.entries(state.today).map(([project, ms]) => {
    const active = state.running?.project === project;
    const row = document.createElement('li');
    row.textContent = `${project} ${format(active ? ms + extra : ms)}`;
    row.classList.toggle('active', active);
    return row;
  });
  list.replaceChildren(...rows);
}

function update(next) {
  state = next;
  draw();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  update(await window.tracker.start(form.elements.project.value));
  form.reset();
});
document.querySelector('#stop').addEventListener('click', async () => {
  update(await window.tracker.stop());
});

window.tracker.onChange(update);
window.tracker.get().then(update);
setInterval(() => state && draw(), 1000);
```

The page holds only the last state that it received. Each second it adds the time that has passed since then, so no message is needed for the display. The project name is inserted with `textContent`. A project called `<img onerror=...>` is therefore only a strange name.

A project that was just started has zero milliseconds, so `totals` leaves it out and the page shows it only after the next message. Correct this in the core by adding the running project with 0, or in the page. This is the kind of small fault that you find by using your own app.

### What you should notice

Compare the page with a web app that you know. It has no global state library, no framework and no knowledge of files. It asks, it receives a state and it draws. If the design changes later, you can replace the whole folder `renderer` with a React or Svelte app, and nothing else moves.

Look also at what happens in failure. If saving fails because the disk is full, `act` throws, the promise in the page is rejected, and the page should say so. In this short version it does not. Add a `try` around both calls and show the message in an element with `role="alert"`. The tray menu has no place for errors, so use a notification there.

### Tests

The core needs no Electron. Test midnight, a crash and a start while another project runs. Then one test with Playwright covers the whole chain:

```javascript
import { _electron as electron, expect, test } from '@playwright/test';

test('starting a second project stops the first', async ({}, info) => {
  const env = { ...process.env, TALLY_DATA: info.outputPath('data') };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  const running = () => page.evaluate(() => window.tracker.get());
  await page.evaluate(() => window.tracker.start('Website'));
  await page.evaluate(() => window.tracker.start('Meetings'));
  expect((await running()).running.project).toBe('Meetings');
  await app.close();
});
```

For this, `main.js` starts with a line that calls `app.setPath('userData', process.env.TALLY_DATA)` if the variable is set, so the test never touches real data.

### Before you release it

1. Read the security lesson again as a list. Add the policy to `index.html`, and the handlers for navigation, new windows and permissions.
2. Create icons for each system. On macOS, a tray image whose name ends in `Template` adapts to light and dark menu bars.
3. Configure signing, and build on all systems in the pipeline.
4. Try the hard cases by hand: pull the plug, close the lid, change the time zone, start the app twice, update from the last version.
5. Write down for the user where the data is and how to remove it.

### Exercise

Add the export of today's entries as a CSV file. Which part does what? Write the function that creates the text, and watch out for project names that contain a comma, a quote or a formula.

### Solution

```javascript
function toCsv(entries) {
  const cell = (value) => {
    let text = String(value);
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const rows = entries.map((e) => [
    e.project,
    new Date(e.start).toISOString(),
    (e.end - e.start) / 60_000,
  ]);
  return [["project", "start", "minutes"], ...rows]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}

console.log(toCsv([
  { project: 'Shop, "new"', start: 0, end: 90_000 },
  { project: "=1+1", start: 3_600_000, end: 7_200_000 },
]));
```

Output:
```text
"project","start","minutes"
"Shop, ""new""","1970-01-01T00:00:00.000Z","1.5"
"'=1+1","1970-01-01T01:00:00.000Z","60"
```

`toCsv` belongs to the core. The main process opens the save dialog and writes the file. The page only asks for the export. A text that starts with `=` could run as a formula in a spreadsheet, so a quote is put in front of it.

### Key points

- A tray app handles `window-all-closed` itself and creates its window on demand.
- To save during quitting, stop the first attempt, save, and quit again.
- Tray and page call the same functions and show the same state.
- Try sleep, crash, double start and update by hand before each release.

### Questions

Question: How do you run asynchronous work before an app quits?
Answer: In before-quit, call preventDefault, start the work, and call app.quit again when it is done, with a flag that lets the second attempt pass. The work should be short and must also continue to quit when it fails, or the app cannot be closed.

Question: Why does the page not ask the main process for the time each second?
Answer: It does not need to. It knows the state and the moment at which it was made, so it can add the passed time itself. Messages are sent only when something really changes, which saves energy and keeps the main process free.

Question: How do tray menu and window stay in step?
Answer: Both trigger the same function in the main process. It changes the state, saves it and then announces it, which redraws the tray and sends a message to the window. Neither of them keeps a state of its own that could differ.
