#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error("Mocklith requires Node.js 22.13 or later.");
  process.exit(1);
}

const source = fileURLToPath(new URL("..", import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(source, "package.json"), "utf8"));
const windows = process.platform === "win32";
const home = path.resolve(process.env.MOCKLITH_DATA_DIR || path.join(os.homedir(), ".mocklith"));
const app = path.join(home, "app", pkg.version);
const webPort = Number(process.env.MOCKLITH_WEB_PORT || 3100);
const webUrl = "http://127.0.0.1:" + webPort;
const api = path.join(app, "apps", "api");
const desktop = path.join(app, "desktop");
const headless = process.argv.includes("--no-open");
const browser = process.argv.includes("--browser");
const beta = process.argv.includes("--beta") || pkg.version.includes("-beta.");

function desktopRuntime() {
  const manifest = path.join(desktop, "package.json");
  if (!existsSync(manifest)) return;
  const load = createRequire(manifest);
  if (!existsSync(path.join(desktop, "node_modules", "electron", "package.json"))) {
    const args = ["ci", "--ignore-scripts", "--no-fund", "--no-audit"];
    run(windows ? "cmd.exe" : "npm", windows ? ["/d", "/s", "/c", "npm", ...args] : args, { cwd: desktop });
  }
  return load("electron");
}
const web = path.join(app, "apps", "web");
const python = windows
  ? path.join(api, ".venv", "Scripts", "python.exe")
  : path.join(api, ".venv", "bin", "python");
const ready = path.join(app, ".installed");
const next = path.join(web, "node_modules", "next", "dist", "bin", "next");

function findPython() {
  const candidates = process.env.MOCKLITH_PYTHON
    ? [[process.env.MOCKLITH_PYTHON]]
    : windows ? [["py", "-3"], ["python"]]
    : [["python3"], ["python3.14"], ["python3.13"], ["python3.12"], ["python3.11"],
      ...process.platform === "darwin" ? [["/opt/homebrew/bin/python3.14"], ["/opt/homebrew/bin/python3"], ["/usr/local/bin/python3"]] : []];
  for (const [command, ...args] of candidates) {
    const test = spawnSync(command, [
      ...args, "-c", "import sys; sys.exit(sys.version_info < (3, 11))",
    ], { stdio: "ignore" });
    if (test.status === 0) return [command, args];
  }
  throw new Error("Install Python 3.11+ or set MOCKLITH_PYTHON to its executable path.");
}

function run(command, args, options) {
  const child = spawnSync(command, args, { stdio: "inherit", ...options });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(`${path.basename(command)} failed (${child.status ?? child.signal}).`);
}

function setup(launch = false) {
  if (existsSync(ready)) {
    console.log("Mocklith is installed. Run mocklith start.");
    return;
  }
  const [systemPython, pythonArgs] = findPython();
  // npm expands package globs when packing. Copy each bundled API file once.
  const files = new Set(pkg.files.map(entry => entry.startsWith("apps/api/app/") ? "apps/api/app" : entry));
  for (const relative of files) {
    const destination = path.join(app, relative);
    mkdirSync(path.dirname(destination), { recursive: true });
    cpSync(path.join(source, relative), destination, {
      recursive: true,
      filter: (filename) => path.basename(filename) !== "__pycache__",
    });
  }
  if (!existsSync(python)) {
    run(systemPython, [...pythonArgs, "-m", "venv", path.dirname(path.dirname(python))]);
  }
  run(python, ["-m", "pip", "install", "."], { cwd: api });
  const npmArgs = ["ci", "--include=dev", "--no-fund", "--no-audit"];
  run(windows ? "cmd.exe" : "npm", windows ? ["/d", "/s", "/c", "npm", ...npmArgs] : npmArgs, {
    cwd: web,
  });
  run(process.execPath, [next, "build"], {
    cwd: web,
    env: { ...process.env, NEXT_PUBLIC_API_URL: "http://127.0.0.1:8100" },
  });
  writeFileSync(ready, "");
  if (!launch) console.log("Mocklith is installed. Run mocklith start.");
}

async function openWhenReady(stopped) {
  for (let attempt = 0; attempt < 120 && !stopped(); attempt++) {
    try {
      const [webResponse, apiResponse] = await Promise.all([
        fetch(webUrl, { signal: AbortSignal.timeout(2500), redirect: "error" }),
        fetch("http://127.0.0.1:8100/health", { signal: AbortSignal.timeout(3000), redirect: "error" }),
      ]);
      await webResponse.body?.cancel();
      const health = await apiResponse.json();
      if (stopped()) return;
      if (webResponse.ok && apiResponse.ok && health.dependencies?.database === "ok") {
        const [command, args] = windows ? ["rundll32.exe", ["url.dll,FileProtocolHandler", webUrl]]
          : process.platform === "darwin" ? ["open", [webUrl]] : ["xdg-open", [webUrl]];
        const child = spawn(command, args, { detached: true, stdio: "ignore" });
        const fallback = () => console.log("Open " + webUrl + " in your browser.");
        child.on("error", fallback);
        child.on("exit", code => { if (code) fallback(); });
        child.unref();
        return;
      }
    } catch {
      // Both services can take a few seconds on first launch.
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!stopped()) console.log("Open " + webUrl + " once both services are ready.");
}

function start() {
  if (!Number.isInteger(webPort) || webPort < 1 || webPort > 65535) throw new Error("Invalid MOCKLITH_WEB_PORT.");
  if (!existsSync(ready)) {
    console.log("Preparing Mocklith for first use. This downloads dependencies and builds the app.");
    setup(true);
  }
  let runtime;
  if (!headless && !browser) {
    try { runtime = desktopRuntime(); }
    catch (error) { console.warn("Desktop window unavailable. Opening in your browser.", error.message); }
  }
  const children = [];
  let stopping = false;
  function stop(code) {
    if (stopping) return;
    stopping = true;
    for (const child of children) child.kill();
    process.exitCode = code;
  }
  process.once("SIGINT", () => stop(0));
  process.once("SIGTERM", () => stop(0));

  const databasePath = path.join(home, "mocklith.db").split(path.sep).join("/");
  const env = {
    ...process.env,
    DATABASE_URL: process.env.DATABASE_URL || `sqlite:///${databasePath}`,
    CODE_RUNNER_URL: process.env.CODE_RUNNER_URL || "http://127.0.0.1:8200",
    PYTHONUNBUFFERED: "1",
    MOCKLITH_LOCAL_BROWSER: "1",
    MOCKLITH_PREWARM_LIVE: process.env.MOCKLITH_PREWARM_LIVE || "true",
    ...(beta ? {
      MOCKLITH_LOCAL_FIRST: "true",
      MOCKLITH_LOCAL_PROBES_ONLY: "true",
      MOCKLITH_COMPACT_INFERENCE: "true",
      MOCKLITH_INCREMENTAL_GRADING: "true",
      MOCKLITH_COMPACT_LESSON_SCORES: "true",
      MOCKLITH_ASSESSMENT_SECONDS: "140",
    } : {}),
    MOCKLITH_DATA_DIR: home,
    API_CORS_ORIGINS: process.env.API_CORS_ORIGINS || webUrl + ",http://localhost:" + webPort,
  };
  const services = [
    [python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8100"], api],
    [process.execPath, [next, "start", "--hostname", "127.0.0.1", "--port", String(webPort)], web],
  ];
  for (const [command, args, cwd] of services) {
    const child = spawn(command, args, { cwd, env, stdio: "inherit" });
    children.push(child);
    child.once("error", (error) => {
      console.error(error.message);
      stop(1);
    });
    child.once("exit", (code) => stop(code || 1));
  }
  console.log("Mocklith is starting at " + webUrl + ". Press Ctrl+C to stop.");
  if (runtime) {
    // Terminals embedded in Electron apps can pass this flag to all children.
    const shellEnv = { ...env };
    delete shellEnv.ELECTRON_RUN_AS_NODE;
    const shell = spawn(runtime, [desktop], { cwd: desktop, env: shellEnv, stdio: "inherit" });
    children.push(shell);
    shell.once("error", error => { console.error(error.message); stop(1); });
    shell.once("exit", code => stop(code || 0));
  } else if (!headless) void openWhenReady(() => stopping);
}

try {
  const command = process.argv[2];
  if (command === "setup") setup();
  else if (command === undefined || command === "start" || command === "--no-open" || command === "--browser" || command === "--beta") start();
  else if (command === "--help" || command === "-h") {
    console.log("Usage: mocklith [start] [--beta] [--browser | --no-open] | mocklith setup");
  } else {
    throw new Error(`Unknown command: ${command}. Run mocklith --help.`);
  }
} catch (error) {
  console.error(`Mocklith: ${error.message}`);
  process.exitCode = 1;
}
