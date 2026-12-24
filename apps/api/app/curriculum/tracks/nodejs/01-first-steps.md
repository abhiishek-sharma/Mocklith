---
title: First steps with Node.js
level: basic
---

## What Node.js is and your first program
JavaScript was made for web pages. For years it could run only inside a browser, so a server had to be written in another language. **Node.js** is a program that runs JavaScript outside the browser. With it you write web servers, command line tools, build tools and small jobs that move data around.

Node.js is a **runtime**: the engine that runs your code, plus the functions your code can call. It has three main parts.

- **V8**, the JavaScript engine that Chrome also uses. It compiles and runs your code and cleans up memory.
- **libuv**, a library written in C. It talks to the operating system about files, network connections and timers, and it runs the event loop, which you will meet soon.
- **The standard library**, a set of modules such as `node:fs` for files and `node:http` for servers.

### Installing and checking

Install a release that is marked **LTS**, which means long term support. Such a release gets bug fixes and security fixes for years. Many developers install Node.js through a version manager, because two projects on one computer may need two versions. After that, check it in a terminal:

```bash
node --version
npm --version
```

Then create a file `hello.js` with one line, `console.log("Hello from Node.js");`, and run it with `node hello.js`. The program starts, runs the file from top to bottom, and ends when there is nothing left to do.

### What is the same and what is not

The language is the same as in the browser: variables, functions, classes, promises. What differs is the world around the language.

| In the browser | In Node.js |
|---|---|
| `window` and `document` | no page, so neither exists |
| `globalThis` is the window | `globalThis` is the Node.js global object |
| no free access to files | `node:fs` reads and writes files |
| code comes from a stranger, so it is locked in | code runs with the rights of the user who started it |
| `fetch`, `URL`, `setTimeout`, `console` | the same functions exist |

The third and fourth rows matter most. A Node.js program can delete files, read secrets and open network connections. So think before you run code that you did not write.

```javascript
import path from "node:path";

const file = "/var/data/orders-2026.csv";
console.log(path.basename(file, ".csv"));
console.log(typeof process.pid, typeof document);
console.log(new URL("/orders?page=2", "https://example.com").href);
```

Output:
```text
orders-2026
number undefined
https://example.com/orders?page=2
```

The first line loads a module of the standard library. The `node:` in front says clearly that the module is built in and not a package from the internet. `process` is a global object that describes the running program, and `process.pid` is its number in the operating system.

### One thread that does not wait

Node.js runs your JavaScript on one main thread. That sounds like a weakness for a server with many users. It is not, because most server work is waiting: for a database, a file or another service. Node.js starts such a job, goes on with other code, and comes back when the answer is ready. This is called **non-blocking** input and output, often written as non-blocking I/O.

```javascript
import { setTimeout as sleep } from "node:timers/promises";

async function serve(name, waitMs) {
  console.log(`${name}: started`);
  await sleep(waitMs);
  console.log(`${name}: answered`);
}

await Promise.all([serve("Ana", 60), serve("Ben", 30), serve("Cid", 10)]);
```

Output:
```text
Ana: started
Ben: started
Cid: started
Cid: answered
Ben: answered
Ana: answered
```

`sleep` stands for a slow database. All three requests started at once, and the whole program took as long as the slowest wait, not the sum of all waits. A server that uses one thread per request can also do this, but it needs memory for each thread. A waiting request in Node.js costs only a little memory.

### Where it fits and where it does not

Node.js fits work with much waiting and many connections: web APIs, chat, streaming, tools for web development. It is less suited to long calculations, such as video encoding or training models, because the calculation keeps the one thread busy and all other requests must wait. Later you will learn to move such work to other threads or processes.

### Exercise

Write a program that prints whether it runs in Node.js or in a browser. It must not fail in either place. In Node.js it prints `running in Node.js`.

### Solution

```javascript
const inNode =
  typeof process !== "undefined" && Boolean(process.versions?.node);
console.log(inNode ? "running in Node.js" : "running in a browser");
```

Output:
```text
running in Node.js
```

`typeof` is safe with a name that does not exist, while `process.versions` alone would throw a ReferenceError in a browser. Looking for `process.versions.node` is more exact than looking for `process`, because some tools define a small `process` object in the browser.

### Key points

- Node.js is V8 plus libuv plus a standard library. It is a runtime and not a language or a framework.
- Your JavaScript runs on one main thread, and waiting for files and the network does not block it.
- There is no DOM, but there is access to files, processes and the network.
- It is strong at I/O with many connections and weak at long calculations on the main thread.

### Questions

Question: What is Node.js, and what are its main parts?
Answer: It is a runtime for JavaScript outside the browser. V8 compiles and runs the code, libuv provides the event loop and asynchronous I/O, and the standard library offers modules for files, networking and processes.

Question: How can Node.js handle thousands of connections with one thread?
Answer: Most of the time of a request is spent waiting for I/O. Node.js hands the waiting to the operating system and serves other requests in the meantime. When a result is ready, the event loop runs the callback for it.

Question: Would you use Node.js for a service that converts videos?
Answer: I would use it for the API that accepts uploads and reports progress. The conversion itself is heavy calculation, so I would run it in a separate process or service, because on the main thread it would stop all other requests.

## Running programs with arguments and settings
A program is more useful when you can tell it what to do without editing it. A script that imports orders needs the name of the file. A server needs a port and the address of its database, and both differ between your computer and production. Node.js gives you two ways in, **arguments** and **environment variables**, and one way out, the **exit code**.

### Arguments

Everything you type after the file name arrives in the array `process.argv`. The first two entries are the path of the `node` program and the path of your file, so your own arguments start at index 2.

Reading that array by hand becomes messy when there are options such as `--limit 10`. The function `parseArgs` from `node:util` does the work. Here the arguments are given as an array so that you can see them. In a real script you leave out `args`, and it reads `process.argv` itself.

```javascript
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  args: ["orders.csv", "--limit", "10", "-v"],
  allowPositionals: true,
  options: {
    limit: { type: "string", default: "100" },
    verbose: { type: "boolean", short: "v", default: false },
  },
});
console.log(positionals, values.verbose);
console.log(Number(values.limit) + 1);
```

Output:
```text
[ 'orders.csv' ] true
11
```

**Positionals** are values without a name, such as the file. A `string` option takes the next word as its value. A `boolean` option is true when it is present. Everything arrives as text, so turn numbers into numbers yourself. An unknown option makes `parseArgs` throw, which is good, because a typing mistake is noticed at once.

### Environment variables

An **environment variable** is a named text that the operating system passes to a program. You read it from `process.env`. This is the usual place for settings that differ per machine, and for secrets, which must never be in your code.

```javascript
process.env.CACHE = "false";
process.env.PORT = "8080";

console.log(process.env.PORT + 1);
console.log(Boolean(process.env.CACHE));
console.log(process.env.CACHE === "true");
console.log(process.env.NOT_SET);
```

Output:
```text
80801
true
false
undefined
```

Every value is a string. That explains two famous bugs. Adding 1 to the port gives `"80801"`. And the text `"false"` is truthy, so a check like `if (process.env.CACHE)` switches the cache on. Compare with the exact text instead.

For development, put the variables in a file named `.env` and start the program with `node --env-file=.env server.js`. The file has one `NAME=value` per line. Keep it out of version control, and commit a `.env.example` with names and harmless values, so that others know what to set.

### Exit codes

When a program ends, it gives the operating system a number. **0** means success, and any other number means failure. People rarely see it, but other programs do: a build server stops the build when a step returns something else than 0.

A thrown error that nobody catches ends the program with code 1. To report a failure yourself, set `process.exitCode = 1` and let the program end by itself.

```javascript
import { spawnSync } from "node:child_process";

const run = (code) =>
  spawnSync(process.execPath, ["-e", code], { encoding: "utf8" });

console.log(run("console.log('fine')").status);
console.log(run("process.exitCode = 3").status);
console.log(run("throw new Error('broken')").status);
```

Output:
```text
0
3
1
```

`spawnSync` starts another program and waits for its end. `process.execPath` is the path of `node`, and `-e` runs a piece of code given as text.

> `process.exit(1)` stops at once. Output that is still being written and callbacks that are still waiting are lost. Prefer `process.exitCode`, and use `process.exit` only when something would keep the program alive.

### Useful options of node

| Command | What it does |
|---|---|
| `node` | opens a prompt where you try out expressions, the REPL |
| `node -p "1/3"` | runs an expression and prints the result |
| `node --watch app.js` | restarts the program when a file changes |
| `node --env-file=.env app.js` | loads variables from a file |
| `node --test` | runs the tests of the project |
| `node --inspect app.js` | lets a debugger connect |
| `node --check app.js` | checks the syntax and runs nothing |

### Why a program does not end

Node.js ends a program when nothing is left that could run later. An open server, a repeating timer or an open database connection keeps it alive. If a script finishes its work and then hangs, look for a connection that nobody closed. A timer with `.unref()` does not keep the program alive.

### Exercise

Write `readPort(env)`. It returns the number in `env.PORT`, or 3000 if the variable is not set. If the value is not a whole number from 1 to 65535, it throws an error with a clear message.

### Solution

```javascript
function readPort(env) {
  const text = env.PORT ?? "3000";
  const port = Number(text);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be 1 to 65535, but it is "${text}"`);
  }
  return port;
}

console.log(readPort({}), readPort({ PORT: "8080" }));
try {
  readPort({ PORT: "80a" });
} catch (error) {
  console.log(error.message);
}
```

Output:
```text
3000 8080
PORT must be 1 to 65535, but it is "80a"
```

The function takes `env` as a parameter instead of reading `process.env` inside, so a test can pass any object. `Number("80a")` is `NaN`, and `Number.isInteger` rejects it. An empty string gives 0, which the range check rejects.

### Key points

- Your arguments start at `process.argv[2]`, and `parseArgs` reads options for you.
- Environment variables are always strings, so convert and check them.
- Exit code 0 means success. Set `process.exitCode` instead of calling `process.exit()`.
- An open server, timer or connection keeps the program running.

### Questions

Question: Why does if (process.env.DEBUG) turn debugging on when DEBUG=false is set?
Answer: Environment variables are strings. The text "false" is not empty, so it is truthy. Compare it with the exact text, for example process.env.DEBUG === "true".

Question: What is the difference between process.exit(1) and process.exitCode = 1?
Answer: process.exit stops the process at once, so waiting callbacks and unfinished output can be lost. process.exitCode only sets the number, and the program ends normally when no work is left.

Question: Your script has printed its last line but does not end. What do you look for?
Answer: Something still keeps the event loop alive, such as an open database connection, a server or a setInterval. Close it when the work is done, or call unref on a timer that should not hold the program.

Question: Why should secrets come from the environment and not from the code?
Answer: Code is copied, shared and kept in version history, so a secret in it is hard to take back. The environment is set per machine, so each place can have its own secret, and it can be changed without a new version of the code.

## ES modules and CommonJS
A program of 5,000 lines in one file is hard to read and impossible to share. A **module** is a file with its own scope. Names inside it are private unless the file exports them. Node.js has two systems for this, because it is older than the one in the language. You will see both, often in one project.

### ES modules, the standard

ES modules use `import` and `export`, the same as in the browser. This is the right choice for new code.

```javascript
// price.js
export const VAT = 0.2;
export function withVat(net) {
  return net * (1 + VAT);
}

// main.js
import { withVat } from "./price.js";
import { readFile } from "node:fs/promises";
```

Write the whole file name, with the ending. Node.js does not guess that `./price` means `./price.js` in an ES module. A path that starts with `./` or `../` is a file of yours. A name without a dot, such as `express`, is a package from the `node_modules` folder.

### CommonJS, the older system

CommonJS uses the function `require` and the object `module.exports`.

```javascript
// price.cjs
const VAT = 0.2;
function withVat(net) {
  return net * (1 + VAT);
}
module.exports = { withVat };

// main.cjs
const { withVat } = require("./price.cjs");
```

There is no magic in `require`. It reads the file, wraps the text in a function, calls the function, remembers the result, and returns `module.exports`. You can write a small version yourself:

```javascript
const files = {
  "./counter.js": "let n = 0; module.exports = { next: () => (n += 1) };",
  "./a.js": "require('./counter.js').next();",
  "./main.js": `require('./a.js');
    exports.result = require('./counter.js').next();`,
};
const cache = new Map();

function load(name) {
  if (cache.has(name)) return cache.get(name).exports;
  const module = { exports: {} };
  cache.set(name, module);
  const run = new Function("module", "exports", "require", files[name]);
  run(module, module.exports, load);
  return module.exports;
}
console.log(load("./main.js").result, cache.size);
```

Output:
```text
2 3
```

The counter was loaded once, although two files asked for it. That is why the second `next()` gives 2. This **module cache** exists in both systems. A file runs once per process, so a module is a natural place for one shared thing, such as a pool of database connections.

The small version also explains a classic mistake. `exports` is only a parameter that points at the same object as `module.exports`. If you write `exports = { withVat }`, you move your local name to a new object, and the caller still gets the old empty one. Write `module.exports = ...` or add a property, `exports.withVat = ...`.

### How Node.js decides

| File | Treated as |
|---|---|
| ends in `.mjs` | ES module |
| ends in `.cjs` | CommonJS |
| ends in `.js`, `package.json` has `"type": "module"` | ES module |
| ends in `.js`, `"type": "commonjs"` | CommonJS |

Set `type` in every project, so that nobody has to guess.

### The differences that matter

- `import` lines are found **before** the code runs, and they are **live**: when the exporting module changes a variable, you see the new value. `require` is a normal function call and can stand inside an `if`. In an ES module, use `await import("./file.js")` for that.
- An ES module can use `await` at the top level. CommonJS cannot.
- An ES module is always in strict mode, and `this` at the top is `undefined`.
- `__dirname`, `require` and `module` do not exist in an ES module. Use `import.meta.dirname` for the folder of the file.

An ES module can import a CommonJS package, and it gets `module.exports` as the default import. In the other direction, current releases let CommonJS call `require` on an ES module, as long as that module does not use `await` at the top level. In older releases this fails with the error `ERR_REQUIRE_ESM`, and `await import()` is the way that works everywhere.

### Two files that import each other

If `a.js` imports `b.js` and `b.js` imports `a.js`, you have a **circular dependency**. One of the two runs before the other is finished. In CommonJS it then sees a half filled `exports` object, so a function is suddenly `undefined`. In ES modules, reading a `const` too early throws a ReferenceError. It works as long as the names are used only later, inside functions, but it breaks easily. The cure is to move the shared part into a third file.

### Exercise

This CommonJS file does not work. `require("./text.cjs")` gives an empty object. Say why, and rewrite it as an ES module.

```javascript
exports = {
  shout: (text) => text.toUpperCase() + "!",
};
```

### Solution

The assignment only changes the local name `exports`. The caller gets `module.exports`, which is still the first, empty object. As an ES module:

```javascript
export function shout(text) {
  return text.toUpperCase() + "!";
}
console.log(shout("ready"));
```

Output:
```text
READY!
```

A named export is better here than a default export. The importing file must use the right name, and editors can find all uses.

### Key points

- Use ES modules in new code and set `"type": "module"`.
- A module runs once per process, and later imports get the same result from the cache.
- `exports = ...` does nothing useful. `module.exports = ...` does.
- ES modules need full file names, allow top level `await` and have live bindings.
- Solve a circular import by moving the shared code to a third file.

### Questions

Question: What happens when ten files import the same module?
Answer: The module's code runs once, at the first import. The result is cached, so all ten files get the same exports. State inside the module is therefore shared by the whole process.

Question: What are the main differences between require and import?
Answer: require is a function that runs when the line is reached and returns module.exports. import is part of the syntax, is resolved before the code runs and gives live bindings. ES modules also allow top level await, and they need the full file name.

Question: Why does exports = { save } not export anything in CommonJS?
Answer: exports is a local name that starts out pointing at module.exports. Assigning to it points the name at another object, and require returns module.exports, which has not changed.

Question: A function that you imported is undefined, but only when the app starts from one certain file. What do you suspect?
Answer: A circular dependency. Two modules load each other, and one runs before the other has filled its exports. I would find the circle and move the shared code into a separate module.

## npm and package.json in daily work
Almost no project is written from zero. You use **packages**, which are folders of code that others publish in a public registry. **npm** is the tool that comes with Node.js. It installs packages, records which versions you use, and runs the commands of your project.

### The file that describes a project

`npm init -y` creates `package.json`. This is a typical one for a small server:

```json
{
  "name": "orders-api",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "dev": "node --watch --env-file=.env src/server.js",
    "start": "node src/server.js",
    "test": "node --test"
  },
  "dependencies": { "express": "^5.1.0" },
  "devDependencies": { "eslint": "^9.0.0" }
}
```

- `private` prevents publishing the project by accident.
- `engines` says which Node.js versions the project supports.
- `scripts` are commands with a short name. `npm run dev` runs one, and `npm test` and `npm start` work without `run`.
- `dependencies` are needed when the program runs. `devDependencies` are needed only by developers, such as test tools. A production install skips them with `npm ci --omit=dev`.

`npm install express` adds a package, and `npm install -D eslint` adds one for development. The files go into `node_modules`. Never commit that folder, because it is large and can always be created again.

### Version numbers and ranges

A version such as `5.1.3` has three parts, called **semantic versioning**. The first number changes when something breaks for users. The second changes when a feature is added. The third changes for a bug fix. `package.json` stores a range, not one version.

| Range | Allows |
|---|---|
| `^5.1.3` | 5.1.3 and later, but below 6.0.0 |
| `~5.1.3` | 5.1.3 and later, but below 5.2.0 |
| `5.1.3` | exactly this version |
| `^0.4.2` | 0.4.2 and later, but below 0.5.0 |

The last row surprises people. Below version 1, the second number counts as the breaking one.

### The lock file

A range means that an install today and an install next month can give different code. So npm writes `package-lock.json`, with the exact version of every package, including the packages that your packages need, and a checksum for each. **Commit it.** Then use the right command in the right place:

- `npm install` on your computer, when you add or change packages. It may update the lock file.
- `npm ci` on build servers and in containers. It deletes `node_modules`, installs exactly what the lock file says, and fails if the lock file does not match `package.json`.

### Running tools

A package can bring a command. In a script you can use its name directly, because npm finds it in `node_modules/.bin`. In the terminal, write `npx eslint .`. If the package is not installed, `npx` offers to download it, so read the name twice before you agree.

### Every package is a risk

A dependency runs with all the rights of your program, and it may bring hundreds of others. Some habits keep the risk small:

- Ask first if you need it. Node.js has `fetch`, a test runner, `parseArgs`, `crypto.randomUUID()` and `structuredClone` built in.
- Look at the package before you install: when was the last release, how many packages does it bring, who maintains it? Attackers publish packages with names that differ by one letter from famous ones.
- `npm audit` lists known security problems in the installed versions. `npm outdated` shows what is old. Update often and in small steps.
- Packages may run scripts during the install. `npm ci --ignore-scripts` prevents that, though a few packages need it to compile native code.

`npm ls some-package` shows who brought a package into the project, which is the first step when an audit names something you never installed.

### Several packages in one repository

When a repository holds an API, a web page and shared code, npm **workspaces** link them together. The root `package.json` lists the folders in `"workspaces"`, one `npm install` serves all of them, and `npm run test -w packages/api` runs a script in one of them.

### Exercise

Write `inCaretRange(version, base)` for versions from 1.0.0 upwards. It says whether `version` fits the range `^base`. `inCaretRange("5.4.0", "5.1.3")` is true, `inCaretRange("6.0.0", "5.1.3")` is false.

### Solution

```javascript
function inCaretRange(version, base) {
  const [major, minor, patch] = version.split(".").map(Number);
  const [baseMajor, baseMinor, basePatch] = base.split(".").map(Number);
  if (major !== baseMajor) return false;
  if (minor !== baseMinor) return minor > baseMinor;
  return patch >= basePatch;
}

console.log(inCaretRange("5.4.0", "5.1.3"));
console.log(inCaretRange("5.1.2", "5.1.3"));
console.log(inCaretRange("6.0.0", "5.1.3"));
console.log(inCaretRange("5.10.0", "5.9.0"));
```

Output:
```text
true
false
false
true
```

The parts must be compared as numbers. As text, "10" comes before "9", and the last line would be wrong.

### Key points

- `package.json` holds ranges, and `package-lock.json` holds the exact versions. Commit both.
- Use `npm ci` in builds, because it installs exactly the lock file or fails.
- `^` allows new features and fixes, and `~` allows only fixes.
- Every dependency runs with the full rights of your program, so add few and update them often.

### Questions

Question: What is the difference between npm install and npm ci?
Answer: npm install reads the ranges in package.json and may change the lock file. npm ci removes node_modules, installs exactly the versions in the lock file, and fails if the two files disagree. Builds use npm ci so that every install gives the same code.

Question: What do ^1.4.2 and ~1.4.2 allow?
Answer: The caret allows every version from 1.4.2 up to, but not including, 2.0.0. The tilde allows only new patch versions, from 1.4.2 up to, but not including, 1.5.0.

Question: The app works for you but fails on the build server right after an install. How do you investigate?
Answer: I check that the lock file is committed and that the build uses npm ci, so both sides have the same versions. Then I compare the Node.js versions, and look for a package that is in devDependencies or only on my computer but needed at runtime.

Question: npm audit reports a problem in a package that you never installed. What do you do?
Answer: npm ls with the package name shows which dependency brings it in. I update that dependency, or, if there is no fixed release yet, check whether the vulnerable function is reachable from my code and consider an override or another package.
