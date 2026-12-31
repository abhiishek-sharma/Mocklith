const { app, BrowserWindow, Menu, dialog, shell } = require("electron");
const { spawn } = require("node:child_process");
const { createServer } = require("node:net");
const { mkdirSync, existsSync } = require("node:fs");
const { cp, mkdtemp, readFile, rename } = require("node:fs/promises");
const path = require("node:path");

app.setName("Mocklith");
const packaged = app.isPackaged;
const port = packaged ? 3416 : Number(process.env.MOCKLITH_WEB_PORT || 3100);
const apiPort = packaged ? 8416 : 8100;
const home = "http://127.0.0.1:" + port;
const api = "http://127.0.0.1:" + apiPort;
const children = new Set();
let window;
let closing = false;
let failed = false;

function external(url) {
  if (!URL.canParse(url)) return;
  const link = new URL(url);
  if (link.origin === home) {
    void window.loadURL(link.href);
  } else if (["https:", "http:", "mailto:"].includes(link.protocol) && !link.username && !link.password) {
    void shell.openExternal(link.href).catch(() => {});
  }
}

function fail(message) {
  if (closing || failed) return;
  failed = true;
  dialog.showErrorBox("Mocklith could not start", message);
  app.quit();
}

function available(port) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", () => reject(new Error("Port " + port + " is busy. Close the other local service and open Mocklith again.")));
    server.listen(port, "127.0.0.1", () => server.close(resolve));
  });
}

function launch(name, command, args, env, cwd) {
  const child = spawn(command, args, { env, cwd, stdio: "inherit", windowsHide: true });
  children.add(child);
  child.once("error", error => fail(name + " could not start. " + error.message));
  child.once("exit", code => {
    children.delete(child);
    if (!closing) fail(name + " stopped unexpectedly (exit " + code + "). Restart Mocklith.");
  });
}

// Next writes route, image and fetch caches beside its server files.
// Keep these writes out of signed bundles and read-only installation folders.
async function writableServer(resources, data) {
  const source = path.join(resources, "web");
  const id = (await readFile(path.join(source, ".next", "BUILD_ID"), "utf8")).trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("The desktop build identifier is invalid.");
  const target = path.join(data, "web-" + id);
  if (!existsSync(path.join(target, "server.js"))) {
    const stage = await mkdtemp(path.join(data, "install-"));
    await cp(source, stage, { recursive: true, verbatimSymlinks: true });
    await rename(stage, target);
  }
  return target;
}

async function startServices() {
  await Promise.all([available(port), available(apiPort)]);
  if (closing) return;
  const data = app.getPath("userData");
  mkdirSync(data, { recursive: true });
  const resources = process.resourcesPath;
  const service = path.join(resources, "mocklith-api", process.platform === "win32" ? "mocklith-api.exe" : "mocklith-api");
  const web = await writableServer(resources, data);
  if (closing) return;
  const env = { ...process.env, MOCKLITH_DATA_DIR: data };
  delete env.NODE_OPTIONS;
  delete env.NODE_PATH;
  launch("Interview service", service, [], {
    ...env, API_CORS_ORIGINS: home, MOCKLITH_API_PORT: String(apiPort),
    DATABASE_URL: "sqlite:///" + path.join(data, "mocklith.db").split(path.sep).join("/"),
  }, data);
  launch("App server", process.execPath, [path.join(web, "server.js")], {
    ...env, ELECTRON_RUN_AS_NODE: "1", NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
    HOSTNAME: "127.0.0.1", PORT: String(port), MOCKLITH_LOCAL_BROWSER: "1",
  }, web);
}

async function open() {
  window = new BrowserWindow({
    title: "Mocklith", width: 1312, height: 870, minWidth: 380, minHeight: 520,
    backgroundColor: "#F7F3EA", autoHideMenuBar: true, show: false,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false },
  });
  window.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: "deny" }; });
  window.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== home) {
      event.preventDefault();
      external(url);
    }
  });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  window.once("ready-to-show", () => { if (!closing) window.show(); });
  await window.loadFile(path.join(__dirname, "starting.html"));
  if (packaged) await startServices();
  for (let attempt = 0; attempt < 100 && !closing; attempt++) {
    try {
      const response = await fetch(api + "/health", { redirect: "error", signal: AbortSignal.timeout(3500) });
      const status = await response.json();
      if (status.service === "mocklith-api" && status.dependencies?.database === "ok" && !closing) {
        const web = await fetch(home, { redirect: "error", signal: AbortSignal.timeout(4000) });
        await web.body?.cancel();
        if (web.ok && !closing) return await window.loadURL(home);
      }
    } catch {
      // The two services start in parallel and can be ready at different times.
    }
    await new Promise(resolve => setTimeout(resolve, 450));
  }
  fail("The local services did not become ready. Close any other instance and try again.");
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
  app.on("before-quit", () => {
    closing = true;
    for (const child of children) child.kill();
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {
    const mac = process.platform === "darwin";
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(mac ? [{ role: "appMenu" }] : [{ role: "fileMenu" }]),
      { role: "editMenu" },
      { label: "View", submenu: [
        { label: "Home", accelerator: "CmdOrCtrl+Shift+H", click: () => window.loadURL(home) },
        { label: "Back", accelerator: "Alt+Left", click: () => window.webContents.navigationHistory.goBack() },
        { label: "Forward", accelerator: "Alt+Right", click: () => window.webContents.navigationHistory.goForward() },
        { role: "reload" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" },
        { role: "togglefullscreen" },
      ] },
      { role: "windowMenu" },
    ]));
    return open();
  }).catch(error => fail(error.message));
}
