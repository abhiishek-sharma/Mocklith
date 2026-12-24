---
title: First steps with npm
level: basic
---

## What npm is and what happens when you install
Most programs need code that somebody else has already written: reading dates, talking to a database, drawing a chart. You could copy such files into your project by hand. Then you would have to find every file they need, and repeat the work for each bug fix. A **package manager** does this for you. For JavaScript the standard one is **npm**, and it comes together with Node, the program that runs JavaScript outside a browser.

### Three things with one name

- The **command** `npm`, which you type in a terminal.
- The **registry**, a public server that stores packages. Anyone can publish there.
- The company service around it: accounts, organizations and private packages.

A **package** is a folder with a file `package.json` in it. That file gives the package a name and a version. What the registry stores is this folder, packed into one compressed file called a **tarball**.

Check that both programs exist:

```bash
node --version
npm --version
```

### A first project

```bash
mkdir greeting
cd greeting
npm init -y
npm install kleur
```

`npm init -y` writes a `package.json` with default values. The option `-y` accepts all of them, and without it npm asks you a question for each. `npm install kleur` adds a small package that colors text in the terminal. A program can now use it by name:

```javascript
import kleur from "kleur";

console.log(kleur.green("The install worked"));
```

Save this as `hello.mjs` and run `node hello.mjs`. The ending `.mjs` tells Node that the file uses `import`. A later lesson shows how to choose this for a whole project.

### What the install did

1. npm asked the registry for a description of `kleur`, with all its versions.
2. It chose the newest normal version and read which other packages that version needs. These are **dependencies**, and a dependency of a dependency is a **transitive dependency**.
3. It downloaded each tarball, compared a checksum with the one from the registry, and unpacked it into the folder `node_modules`.
4. It wrote the name and an allowed range of versions into `package.json`.
5. It wrote the exact result, with every package, into `package-lock.json`.

```text
greeting/
  node_modules/
    kleur/
  hello.mjs
  package.json
  package-lock.json
```

The first install of a normal web project often brings hundreds of packages, although you asked for ten. They are transitive dependencies. Each is code from a stranger that runs with your rights, which is why later lessons spend so much time on locking and safety.

### What to commit

Commit `package.json` and `package-lock.json`. Together they are enough to build `node_modules` again on any machine. Do not commit `node_modules`. It is large, it changes often, and some packages contain parts that were built for one operating system. Put one line in `.gitignore`:

```text
node_modules/
```

After you clone a project, run `npm install` without a name. It reads the two files and installs everything in them. Do the same after you pull changes. The classic message `Cannot find package 'x'` right after a pull means that a colleague added a package and you have not installed it yet.

### Exercise

You clone a project that has `package.json`, `package-lock.json` and `src/`, but no `node_modules`. `node src/index.js` fails with "Cannot find package 'kleur'". Your friend suggests `npm install kleur`. What do you run instead, and why?

### Solution

Run `npm install` without a name. The package is already listed, so nothing is missing from the project itself. Only the installed files are missing on your machine. `npm install kleur` could also change the version in `package.json` and in the lock file, which nobody asked for, and it would hide the fact that all the other packages are missing too.

### Key points

- npm is a command, and the registry is the server that it downloads from.
- An install writes files to `node_modules`, a range to `package.json` and exact versions to `package-lock.json`.
- Commit the two JSON files, never `node_modules`.
- After a clone or a pull, run `npm install` without a name.

### Questions

Question: Why do you commit package.json and the lock file but not node_modules?
Answer: The two files are small and are enough to build the folder again. node_modules is large, changes a lot and can contain parts that were built for one operating system, so each machine should install its own copy.

Question: You installed five packages, and node_modules holds two hundred. Where do the others come from?
Answer: They are transitive dependencies. Each package that you chose lists packages that it needs itself, and npm installs the whole tree. You can see who asked for one of them with npm explain.

Question: What does npm do between typing npm install and the package being ready?
Answer: It asks the registry for the description of the package, picks a version, works out the full tree of dependencies, downloads the tarballs, checks their checksums, and unpacks them into node_modules. Then it records a range in package.json and the exact versions in the lock file.

## Reading and writing package.json
`package.json` is the identity card of a project. npm reads it to know what to install, Node reads it to know how to load your files, and many tools keep their settings in it. It is plain JSON, so it allows no comments, no single quotes and no comma after the last entry.

```json
{
  "name": "orders-api",
  "version": "1.4.0",
  "private": true,
  "description": "Stores and lists orders",
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "start": "node src/server.js",
    "test": "node --test"
  },
  "dependencies": {
    "express": "^5.1.0"
  },
  "devDependencies": {
    "eslint": "^10.0.0"
  }
}
```

### The fields you meet every day

| Field | Meaning |
|---|---|
| `name` | lower case name, required only if you publish |
| `version` | three numbers, required only if you publish |
| `private` | `true` makes npm refuse to publish the project |
| `type` | `module` or `commonjs`, decides how `.js` files are loaded |
| `scripts` | short names for commands |
| `dependencies` | packages that your code needs when it runs |
| `devDependencies` | packages that you need only for developing |
| `engines` | versions of Node that the project supports |
| `license` | the rules under which others may use the code |

Set `"private": true` in every application. It costs nothing, and it protects you from publishing company code with a careless `npm publish`.

### The type field

JavaScript has two module systems. The older one, **CommonJS**, loads files with `require()` and shares values with `module.exports`. The standard one, **ES modules**, uses `import` and `export`. A Node program must know which one a file uses before it runs it. Node decides like this:

- A file ending in `.mjs` is an ES module, and `.cjs` is CommonJS.
- A file ending in `.js` follows the `type` field of the nearest `package.json` above it.
- Without a `type` field, `.js` is treated as CommonJS. Current Node versions also look at the syntax, and they accept the file as an ES module if it contains `import` or `export`. Write the field anyway, so that nothing has to guess.

"Nearest" matters. A `package.json` in a subfolder applies to the files below it, even if it holds only this one field. This program shows the rule by building two small folders:

```javascript
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "types-"));
for (const type of ["module", "commonjs"]) {
  const folder = join(root, type);
  mkdirSync(folder);
  writeFileSync(join(folder, "package.json"), JSON.stringify({ type }));
  writeFileSync(join(folder, "a.js"), "console.log(typeof require);");
  const result = execFileSync("node", [join(folder, "a.js")]);
  console.log(type, "->", String(result).trim());
}
```

Output:
```text
module -> undefined
commonjs -> function
```

The same file content behaves differently, because `require` exists only in CommonJS.

### Changing it with commands

You may edit the file by hand. For scripts and quick fixes, npm can read and write single fields, which avoids broken JSON:

```bash
npm pkg get version
npm pkg set engines.node=">=22"
npm pkg set scripts.lint="eslint ."
npm pkg delete description
```

If you change `dependencies` by hand, run `npm install` afterwards. Otherwise the lock file and `node_modules` still describe the old state.

### The engines field warns only

`engines` tells people which Node version you support. By default npm prints a warning if the version does not fit, and it installs anyway. A project can turn the warning into an error with the line `engine-strict=true` in a file named `.npmrc`. For daily work, teams also commit a file such as `.nvmrc`, which version managers read to switch to the right Node.

### Exercise

A teammate's `package.json` contains the lines below, and npm reports a JSON error. Find two mistakes that JSON does not allow and one entry that is risky for an internal application.

```text
{
  "name": "payroll",
  "version": "1.0.0",
  // talks to the bank
  "scripts": { "start": "node index.js", },
}
```

### Solution

JSON has no comments, so the line with `//` must go. JSON also allows no comma after the last entry, and here there are two of them, after `"node index.js"` and after the closing brace of `scripts`. The risk is a missing entry: without `"private": true`, one wrong `npm publish` would try to put an internal program on the public registry.

### Key points

- package.json is strict JSON, without comments or trailing commas.
- The nearest `type` field decides how a `.js` file is loaded.
- Set `"private": true` in every application.
- `engines` is only a warning, unless `engine-strict` is on.

### Questions

Question: How does Node decide whether a .js file is an ES module or CommonJS?
Answer: It looks at the type field in the nearest package.json. The value module means ES module, and commonjs means CommonJS. The endings .mjs and .cjs decide it for a single file, regardless of the field. Without a field, current versions fall back to CommonJS and check the syntax.

Question: What does "private": true do?
Answer: npm refuses to publish the project. It is a guard against an accident, so every application and every repository root with workspaces should have it. It does not hide or encrypt anything.

Question: Your package.json says engines node >=22, but a colleague installs with Node 18 and gets no error. Why?
Answer: engines is advisory by default. npm prints a warning and continues. With engine-strict=true in the project's .npmrc, the install stops with an error.

## Installing, updating and removing packages
You will use five or six npm commands every week. Most trouble starts when somebody uses the right command with the wrong expectation, for example an update that changes nothing. So look closely at what each one touches.

### Adding a package

```bash
npm install express              # a dependency of your running program
npm install --save-dev vitest    # a tool for development, short: -D
npm install date-lib@3.2.1       # one exact version
npm install date-lib@next        # the version behind a tag
npm install --save-exact date-lib  # write 3.2.1, not ^3.2.1
```

A **tag** is a movable name for a version. The tag `latest` is used when you name none. Authors use other tags, such as `next` or `beta`, for versions that are not ready for everyone.

`npm i` is a short form of `npm install`. The option `--save` that you see in old articles has been the default for many years and can be left out.

### Looking at what you have

```bash
npm ls                # your direct dependencies
npm ls --all          # the whole tree
npm ls cookie         # each copy of cookie and the path to it
npm explain cookie    # why it is installed, from the inside out
npm view express      # what the registry says about a package
npm view express versions
npm docs express      # opens its documentation page
```

Before you add a package, `npm view name` answers useful questions: when the last version appeared, how many dependencies it has, where the source code is, and which license applies.

### Updating

`npm outdated` compares three things:

```text
Package   Current  Wanted  Latest  Location
date-lib    3.2.1   3.4.0   4.0.2  node_modules/date-lib
```

- **Current** is what is installed now.
- **Wanted** is the newest version that the range in your `package.json` allows.
- **Latest** is what the tag `latest` points to in the registry.

`npm update` moves packages from Current to Wanted, never further. It follows your ranges, so it does not cross into version 4 here. For that step you decide on purpose:

```bash
npm install date-lib@latest
```

Read the release notes before a jump of the first number, because that number announces breaking changes. The next chapter explains the rule.

### Removing

```bash
npm uninstall date-lib
```

This removes the entry from `package.json`, updates the lock file and deletes the folder, together with transitive packages that nobody else needs. If you delete only the folder in `node_modules`, the next install brings it back.

### Global installs

`npm install -g tool` puts a command into a folder for the whole machine. Use this only for tools that belong to you, not to a project, such as npm itself. A tool that a project needs belongs in its `devDependencies`. Then everyone gets the same version, and a new colleague needs no list of things to install first.

If a global install fails with `EACCES`, the folder belongs to the administrator. Do not answer with `sudo`, because then code from strangers runs with all rights. Install Node with a version manager instead, which keeps everything in your home folder.

### Exercise

Your `package.json` has `"date-lib": "^3.2.0"`. The registry offers 3.2.0, 3.4.0 and 4.0.2, and 3.2.0 is installed. Say which version is installed after each command, run one after the other: `npm install`, `npm update`, `npm install date-lib@latest`.

### Solution

After `npm install` it is still 3.2.0. The lock file names this version and it fits the range, so there is no reason to change anything. After `npm update` it is 3.4.0, the newest version inside the range. After the last command it is 4.0.2, and `package.json` now says `^4.0.2`.

### Key points

- Use `-D` for tools that only developers need.
- `npm outdated` shows Current, Wanted and Latest.
- `npm update` stays inside your ranges, and `npm install name@latest` leaves them.
- Keep project tools in the project, not in a global install.

### Questions

Question: You run npm update, but a package stays on version 3 although version 4 exists. Is this a bug?
Answer: No. npm update moves only to the newest version that the range in package.json allows. ^3.2.0 excludes 4.0.0, because a new major version may break your code. You cross that line on purpose with npm install name@latest.

Question: What is the difference between npm ls and npm explain?
Answer: npm ls prints the tree from your project downwards, and with a name it shows each copy of that package. npm explain starts at the package and shows who asked for it, with the ranges they asked for. Use explain when you want to know why something is installed.

Question: Why is a global install a bad way to provide a build tool to a team?
Answer: The version is not written down anywhere in the project, so each machine may have another one, and the build server may have none. As a dev dependency it is locked, installed with everything else, and found automatically by npm scripts.

## Scripts, arguments and npx
Every project has commands that people must remember: start the server, run the tests, check the style, build. If they live only in a wiki, they are soon out of date. The `scripts` part of `package.json` gives each of them a short name, stored next to the code.

```json
{
  "scripts": {
    "start": "node src/server.js",
    "test": "vitest run",
    "lint": "eslint .",
    "build": "vite build",
    "prebuild": "npm run lint",
    "check": "npm run lint && npm test"
  }
}
```

### Running them

```bash
npm run lint       # any script
npm test           # short form, also for start, stop and restart
npm run            # lists all scripts of this project
```

`npm run lint` starts a shell in the project's folder and executes the text. The important part is the search path. npm puts `node_modules/.bin` in front of it. When a package offers a command, npm places a link to it in that folder. So the script `eslint .` finds the project's own version, although typing `eslint` in your terminal says "command not found".

### Before and after

If a script `prebuild` exists, npm runs it before `build`, and `postbuild` runs afterwards. This works for any name. If the first one fails, the rest does not run. Some names are special because npm calls them itself at certain moments, such as `prepare` after a plain `npm install` in the project. Hidden steps surprise readers, so many teams prefer an explicit chain with `&&`.

### Passing arguments

Everything after two hyphens goes to your command and not to npm:

```bash
npm test -- --watch
npm run lint -- --fix
```

Without the `--`, npm reads the option as one of its own, and your tool never sees it. This is one of the most frequent npm questions.

### When a script fails

A program reports success with the exit code 0 and failure with any other number. npm passes the code on, so a failing script also makes a build server stop. `a && b` runs `b` only if `a` succeeded. `a ; b` runs both, and hides the failure of `a`. `npm run lint --if-present` does nothing if the script is missing, which helps in tools that visit many projects.

Your program can see npm's information as environment variables. When it is started through a script, `process.env.npm_package_version` holds the version from `package.json`.

> Scripts run in `sh` on Linux and macOS and in `cmd` on Windows. `NODE_ENV=test vitest` and `rm -rf dist` do not work in `cmd`. If your team uses Windows, put such work in a small Node file, for example `node scripts/clean.js`.

### npx for commands without a script

`npx` runs a command from a package:

```bash
npx eslint src/cart.js        # the project's own version
npx create-thing@latest demo  # not installed: download and run once
```

It first looks in `node_modules/.bin`. If the command is not there, it asks for permission, downloads the package to a cache outside your project and runs it. This is ideal for project generators that you need once.

It is also a risk. A typing mistake in the name can download a stranger's package and run it at once. So read the name in the question before you press Enter, prefer installed tools, and do not use `npx --yes` with unlocked names on a build server. `npm exec` is the same feature under another name.

### Exercise

Write the scripts for this wish: `npm run verify` checks the style with `eslint .`, then runs `node --test`, and stops at the first failure. Then give the command that runs only the style check with the option `--fix`.

### Solution

```json
{
  "scripts": {
    "lint": "eslint .",
    "test": "node --test",
    "verify": "npm run lint && npm test"
  }
}
```

```bash
npm run lint -- --fix
```

`&&` stops the chain when the first command returns an error code. The two hyphens hand `--fix` to ESLint.

### Key points

- npm scripts find commands in `node_modules/.bin`, so nothing has to be global.
- Arguments for your tool go after `--`.
- `pre` and `post` scripts run automatically around a script with the same name.
- `npx` prefers the project's version and otherwise downloads and runs a package.

### Questions

Question: Typing eslint in the terminal fails, but npm run lint works. Why?
Answer: npm puts node_modules/.bin at the front of the search path while a script runs, and the project's commands are linked there. Your normal terminal does not have this folder in its path. npx eslint works too, because npx looks in the same place.

Question: You run npm test --watch, and the test tool does not watch. What is wrong?
Answer: npm took --watch as an option for itself. Write npm test -- --watch. Everything after the two hyphens is handed to the script's command.

Question: What is dangerous about npx with a package that is not installed?
Answer: It downloads the newest version of a package and runs it immediately with your rights. If the name is mistyped or the package was taken over, you execute foreign code. Check the name, name a version, and prefer tools that are locked in the project.
