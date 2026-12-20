#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("..", import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(source, "package.json"), "utf8"));
const windows = process.platform === "win32";
const home = path.resolve(process.env.MOCKLITH_DATA_DIR || path.join(os.homedir(), ".mocklith"));
const app = path.join(home, "app", pkg.version);
const api = path.join(app, "apps", "api");
const web = path.join(app, "apps", "web");
const python = windows
  ? path.join(api, ".venv", "Scripts", "python.exe")
  : path.join(api, ".venv", "bin", "python");
const ready = path.join(app, ".installed");
const next = path.join(web, "node_modules", "next", "dist", "bin", "next");

function findPython() {
  const candidates = process.env.MOCKLITH_PYTHON
    ? [[process.env.MOCKLITH_PYTHON]]
    : windows ? [["py", "-3"], ["python"]] : [["python3"]];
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

function setup() {
  if (existsSync(ready)) {
    console.log("Mocklith is installed. Run mocklith start.");
    return;
  }
  const [systemPython, pythonArgs] = findPython();
  for (const relative of pkg.files.flatMap((entry) =>
    entry === "apps/api/app/**/*.py" ? ["apps/api/app"] : [entry]
  )) {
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
  console.log("Mocklith is installed. Run mocklith start.");
}

function start() {
  if (!existsSync(ready)) throw new Error("Run mocklith setup first.");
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
  };
  const services = [
    [python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8100"], api],
    [process.execPath, [next, "start", "--hostname", "127.0.0.1", "--port", "3100"], web],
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
  console.log("Open http://127.0.0.1:3100 when Mocklith is ready.");
}

try {
  const command = process.argv[2];
  if (command === "setup") setup();
  else if (command === "start") start();
  else if (command === undefined || command === "--help") {
    console.log("Usage: mocklith setup | mocklith start");
  } else {
    throw new Error(`Unknown command: ${command}. Run mocklith --help.`);
  }
} catch (error) {
  console.error(`Mocklith: ${error.message}`);
  process.exitCode = 1;
}
