---
title: Versions and the dependency tree
level: intermediate
---

## Semantic versions and ranges
When a package releases a new version, you want to know one thing before you take it: can this break my code? **Semantic versioning**, short semver, is an agreement that puts the answer into the number. A version has three parts, `major.minor.patch`.

| Change | Part that grows | Example |
|---|---|---|
| Something that existing users relied on works differently or is gone | major | 2.4.1 to 3.0.0 |
| A new feature, and old code keeps working | minor | 2.4.1 to 2.5.0 |
| A bug fix | patch | 2.4.1 to 2.4.2 |

A part that grows resets the parts to its right. A **pre-release** has a suffix, as in `3.0.0-beta.2`, and counts as lower than `3.0.0`.

This is a promise by people. npm does not check it. A "patch" can break you by mistake, and a bug fix is a breaking change for a program that depended on the bug. That is why the lock file and your tests exist.

### Ranges in package.json

You rarely write one exact version. You write a **range**, and npm picks the highest version inside it.

| Range | Allows |
|---|---|
| `^2.4.1` | 2.4.1 up to, but not including, 3.0.0 |
| `~2.4.1` | 2.4.1 up to, but not including, 2.5.0 |
| `2.4.1` | only this version |
| `2.x` or `2` | any version that starts with 2 |
| `>=2.4.0 <2.8.0` | both conditions must hold |
| `^2.0.0 \|\| ^3.0.0` | one of the two ranges |
| `*` | any version, so avoid it |

`npm install` writes the caret form by default. It says: give me features and fixes, but no announced breaks.

### Versions below 1.0

Before 1.0.0, authors say that anything may change. So the caret is stricter there. It keeps the leftmost number that is not zero. `^0.4.2` means at least 0.4.2 and below 0.5.0. `^0.0.3` allows only 0.0.3. An update from 0.4 to 0.5 may therefore break you, and npm treats it like a major step.

### The caret rule as code

A small function shows the logic better than words. It handles plain versions without a suffix.

```javascript
const parse = (version) => version.split(".").map(Number);

function compare(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function caretAllows(base, version) {
  const low = parse(base);
  const fixed = Math.max(0, low.findIndex((part) => part > 0));
  const high = low.map((part, i) =>
    i < fixed ? part : i === fixed ? part + 1 : 0,
  );
  const wanted = parse(version);
  return compare(wanted, low) >= 0 && compare(wanted, high) < 0;
}

console.log(caretAllows("2.4.1", "2.10.0"));
console.log(caretAllows("2.4.1", "2.4.0"));
console.log(caretAllows("0.4.2", "0.5.0"));
console.log(caretAllows("0.0.3", "0.0.4"));
```

Output:
```text
true
false
false
false
```

The parts are compared as numbers. As text, `"10"` would come before `"4"`, and 2.10.0 would look older than 2.4.1. In real code, use the package `semver`, which also knows pre-releases.

### Pre-releases are not picked by accident

A range such as `^3.0.0` does not include `3.1.0-beta.1`. npm takes a pre-release only if your range names one with the same three numbers, for example `^3.1.0-beta.0`. So people who do not ask for test versions never get them.

### Exercise

The registry has the versions 1.2.0, 1.2.9, 1.3.4, 2.0.0-rc.1 and 2.0.0. Which one does npm pick for a fresh install with `~1.2.0`, with `^1.2.0`, with `>=1.2.0`, and with `1.x || 2.x`?

### Solution

`~1.2.0` gives 1.2.9, because the tilde stays below 1.3.0. `^1.2.0` gives 1.3.4, the highest version below 2.0.0. `>=1.2.0` has no upper end, so it gives 2.0.0. `1.x || 2.x` also gives 2.0.0, the highest version that fits one of the two parts. The release candidate is never chosen, because no range names a pre-release.

### Key points

- Major means breaking, minor means new features, patch means fixes.
- `^` keeps the leftmost number that is not zero, and `~` keeps major and minor.
- Below 1.0.0, a new minor version counts as breaking.
- Semver is a promise by people, and npm checks nothing of it.

### Questions

Question: Your package.json says ^1.4.2. Which later versions may be installed, and why is this not free of risk?
Answer: Any version from 1.4.2 up to, but not including, 2.0.0. The rule assumes that authors break things only in major versions. Nothing enforces that, so a minor or patch release can still cause a problem.

Question: Why does ^0.4.2 not allow 0.5.0?
Answer: Before 1.0.0 the interface is considered unstable, so a new minor version may break users. The caret keeps the leftmost number that is not zero, which is the 4 here. The range ends before 0.5.0.

Question: You maintain a library and fix a function that returned wrong totals. Some users built workarounds. Which part of the version do you raise?
Answer: By the rules it is a patch, because the documented behavior is restored. If you know that many programs rely on the old result, treat it as breaking and release a major version, or offer the new behavior behind an option first. The aim of the number is to tell users the risk honestly.

## The lock file and npm ci
Ranges have a price. Two people install the same project on different days, and between the days a new version appears. Now they run different code, and a bug exists on only one machine. The **lock file**, `package-lock.json`, removes this difference.

### What it stores

```json
{
  "name": "orders-api",
  "lockfileVersion": 3,
  "packages": {
    "": {
      "dependencies": { "ms": "^2.1.0" }
    },
    "node_modules/ms": {
      "version": "2.1.3",
      "resolved": "https://registry.npmjs.org/ms/-/ms-2.1.3.tgz",
      "integrity": "sha512-6FlzubTLZG3J2a..."
    }
  }
}
```

(The checksum is shortened.) For each folder in `node_modules`, the file records the exact `version`, the address it was `resolved` from, and `integrity`, a checksum of the tarball. The checksum means that nobody can change the content behind a version without npm noticing. The entry with the empty name is your own project.

`package.json` says what you accept. The lock file says what you got. You write the first, and npm writes the second.

### npm install and npm ci

| Question | `npm install` | `npm ci` |
|---|---|---|
| Uses the lock file | yes, if it fits `package.json` | always |
| If the two files disagree | repairs the lock file | stops with an error |
| Existing `node_modules` | changes only what is needed | deletes it first |
| Can add a package | yes | no |
| Use it for | daily work | build servers, images, exact checks |

The name `ci` stands for clean install. A build server should use it, for two reasons. The result is exactly what was tested. And if somebody changed `package.json` and forgot to commit the lock file, the build fails at once with a clear message, instead of quietly installing something new.

> A common belief is that `npm install` ignores the lock file and updates everything. It does not. While the locked versions fit the ranges, they stay.

### Merge conflicts in the lock file

Two branches add different packages, and Git reports a conflict in thousands of generated lines. Do not repair them by hand, and do not delete the file. A deleted lock file means that every package jumps to the newest version in its range, which mixes a hundred unplanned updates into your merge. Do this instead:

```bash
git checkout --theirs package-lock.json   # take one complete version
# fix package.json by hand so that it has both additions
npm install                               # adds what is missing
npm ci && npm test
```

During a merge, `--theirs` is the version of the branch you merge in. During a rebase the two names are swapped. It does not matter much which version you take, as long as the file is complete and `package.json` is right.

### Applications and libraries

For an application, the lock file is what makes a release repeatable, so commit it. For a library you also commit it, because it gives contributors and the build the same tools. But it is not published. People who install your library get versions according to your ranges and their own lock file. So a library can work in your build and fail for a user who gets a newer dependency. Good libraries therefore also run their tests with fresh installs from time to time.

### Reviewing changes

A lock file change in a pull request deserves a look. If the change should add one package and two hundred lines differ, ask why. Look at `resolved` too. An address that points to an unknown server is a warning sign, because the file decides where code is downloaded from.

### Exercise

A build ran green on Monday and fails on Tuesday with an error inside a package. Nobody changed the project. The build script says `npm install`, and there is no lock file in the repository. Explain what happened and name the two changes that prevent it.

### Solution

A dependency, probably a transitive one, released a new version between the two runs, and the range allowed it. Without a lock file, each build solves the ranges again. First, create the lock file from a working state and commit it. Second, change the build script to `npm ci`, so that the build installs exactly these versions and fails if the file is missing or out of date.

### Key points

- package.json holds ranges, and the lock file holds exact versions, sources and checksums.
- `npm ci` deletes node_modules, installs exactly the lock file, and fails if it does not fit package.json.
- Never delete the lock file to solve a conflict or an error.
- The lock file of a library does not reach its users.

### Questions

Question: Why should a build server use npm ci instead of npm install?
Answer: It installs exactly the locked versions into an empty folder and fails if package.json and the lock file disagree. The build is then repeatable, and a forgotten lock file update is noticed instead of being hidden.

Question: What does the integrity field protect against?
Answer: It is a checksum of the package's tarball. If the registry, a mirror or somebody in between delivers other content for the same version, the checksum does not fit and npm stops. It does not help if the version was already bad when you locked it.

Question: A colleague fixed a strange error by deleting package-lock.json and node_modules. What is your concern?
Answer: Deleting node_modules is harmless, because it is built again. Deleting the lock file moves every package, also transitive ones, to the newest version in its range. The error may be gone, but many untested changes came in. Remove only node_modules and run npm ci, and update the guilty package on its own.

Question: Does your library's lock file protect the people who install the library?
Answer: No, it is not part of the published package. Their install follows the ranges in your package.json and their own lock file. So test your library also with the newest versions that your ranges allow.

## Dependencies, dev, peer and optional
A package can be listed in one of four places. The place decides who gets it and who is responsible for it. Interviewers like this topic, because mistakes here work on your own machine and fail at somebody else's.

### dependencies and devDependencies

`dependencies` are needed when your code runs: a web framework, a database driver. `devDependencies` are needed only to develop: test runner, linter, type checker, bundler.

The difference becomes real in two situations.

- Somebody installs your **published package**. npm installs its `dependencies` but not its `devDependencies`. If your code imports a package that is listed only as dev, it works for you and fails for every user.
- You prepare a **production install** of an application with `npm ci --omit=dev`. Only the first group is installed, which makes a server image smaller and leaves less to attack.

For a web page that is bundled into files, neither happens. The bundler takes whatever is imported, from either group. There the split is only information for readers.

> If the variable `NODE_ENV` is `production` during `npm install`, npm leaves out dev dependencies on its own. When a build says that a tool such as the bundler is missing, check this variable first.

### peerDependencies

Suppose you write a date picker for React. Your code needs React, but it must use the same React as the application around it. If each had its own copy, the picker's hooks would talk to the wrong one and fail. So you do not say "install React for me". You say "I work with your React, if it is version 18 or newer".

```json
{
  "name": "@example/date-picker",
  "version": "2.0.0",
  "peerDependencies": {
    "react": ">=18"
  },
  "devDependencies": {
    "react": "^19.0.0"
  }
}
```

The package is also listed as a dev dependency, so that you have a copy to test with. Plugins use the same idea: a plugin for a linter lists the linter as its peer.

Since npm 7, peers are installed automatically if they are missing. If the ranges cannot be met, npm stops with the error `ERESOLVE`:

```text
npm error ERESOLVE unable to resolve dependency tree
npm error Found: react@19.1.0
npm error   react@"^19.1.0" from the root project
npm error Could not resolve dependency:
npm error peer react@"^18.0.0" from old-chart@4.2.0
```

Read it from the bottom: `old-chart` accepts only React 18, and your project has 19. The good answers are a newer `old-chart`, another package, or an older React. `--legacy-peer-deps` tells npm to ignore peer ranges, and `--force` accepts the conflict. Both let you continue, and both can leave you with an error at run time that is harder to read.

A peer can be marked as optional in `peerDependenciesMeta`. Then npm does not install it, but it still checks the range if it is there.

### optionalDependencies

If one of these fails to install, npm continues. They are used for fast native parts that exist only for some systems. Many modern tools ship one small package per operating system in this list, and npm takes the one that fits. Your code must handle the case that the package is missing:

```javascript
let checksum;
try {
  ({ checksum } = await import("fast-checksum-that-is-missing"));
} catch {
  checksum = (text) => [...text].reduce((sum, c) => sum + c.codePointAt(0), 0);
}
console.log(checksum("abc"));
```

Output:
```text
294
```

### A table for decisions

| Situation | List it in |
|---|---|
| Imported by code that runs on your server | dependencies |
| Test runner, linter, compiler | devDependencies |
| The host application must share one copy with you | peerDependencies, plus dev for your tests |
| Speeds things up, but is not required | optionalDependencies |

### Exercise

You publish a plugin for the web framework `boxer`. It imports `boxer` itself, uses `ms` to read time spans, and is tested with `vitest`. Write the dependency part of its `package.json` for boxer 4 and up.

### Solution

```json
{
  "dependencies": { "ms": "^2.1.3" },
  "peerDependencies": { "boxer": ">=4" },
  "devDependencies": { "boxer": "^4.0.0", "vitest": "^5.0.0" }
}
```

`boxer` must be the user's copy, so it is a peer, and the dev entry gives you one for the tests. `ms` is an inner detail that users need at run time, so it is a normal dependency.

### Key points

- Users of a published package get its dependencies, not its devDependencies.
- A peer dependency says: share the copy of the application.
- `ERESOLVE` names two ranges that do not overlap, so look for matching versions first.
- `npm ci --omit=dev` gives a smaller production install.

### Questions

Question: Why does a React component library list React as a peer dependency and not as a normal one?
Answer: The application and the library must share one copy of React. A normal dependency could install a second copy inside the library's folder, and two copies in one application lead to errors with hooks and context. The peer entry states which versions the library supports and leaves the choice to the application.

Question: Your published package works for you, but users get "Cannot find package". What is the first thing you check?
Answer: Whether the package that is not found is listed under devDependencies, or not listed at all. Your own project has it installed, but npm does not install dev dependencies for users. Move it to dependencies and release a fix.

Question: What do --legacy-peer-deps and --force do, and when would you use them?
Answer: The first ignores peer ranges completely, and the second accepts conflicts and continues. Both hide the information that two packages were not made for each other. I would use one only for a short time, after checking that the combination really works, and note why.

Question: Does the split between dependencies and devDependencies change the size of a bundled web app?
Answer: No. The bundler follows the imports in the code and does not look at the lists. The split matters for published packages and for production installs on a server.

## How node_modules is searched and shared
Many strange errors become clear once you know how Node finds a package. The search is simple and has nothing to do with npm. npm only arranges folders so that the search succeeds.

### The search

When a file says `import x from "ms"`, the name has no path in front, so Node looks for a folder named `ms`. It looks in `node_modules` next to the file, then in the `node_modules` of the parent folder, and so on up to the root of the disk. The first match wins. A path such as `./money.js` is not searched, only opened.

This program builds a small tree and asks Node where it would find a package:

```javascript
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

const root = realpathSync(mkdtempSync(join(tmpdir(), "tree-")));
function addPackage(folder, version) {
  mkdirSync(join(root, folder), { recursive: true });
  const info = JSON.stringify({ name: "date", version, main: "index.js" });
  writeFileSync(join(root, folder, "package.json"), info);
  writeFileSync(join(root, folder, "index.js"), "module.exports = {};");
}
addPackage("node_modules/date", "2.0.0");
addPackage("node_modules/report/node_modules/date", "1.5.0");

for (const file of ["src/app.js", "node_modules/report/index.js"]) {
  const found = createRequire(join(root, file)).resolve("date");
  console.log(file, "->", relative(root, dirname(found)));
}
```

Output:
```text
src/app.js -> node_modules/date
node_modules/report/index.js -> node_modules/report/node_modules/date
```

Two versions of one package live side by side, and each file gets the one that is nearest. This is a real strength of Node. Many other languages can load only one version of a library per program.

### Hoisting

If npm nested every package below the one that needs it, the same package could be stored a hundred times. So npm moves packages as far up as possible, which is called **hoisting**. All packages that accept the same version share the copy at the top. Only a version that conflicts with the one at the top is nested.

```text
node_modules/
  date/                 2.0.0, shared by you and by calendar
  calendar/
  report/
    node_modules/
      date/             1.5.0, only for report
```

Which version gets the top place depends on the order in which npm meets them. `npm dedupe` arranges an existing tree again and removes copies where the ranges allow it.

### Phantom dependencies

Hoisting has a side effect. `calendar` needs `date`, and `date` lands at the top. Now your own code can import `date` too, although your `package.json` does not list it. It works, until `calendar` stops using `date` or moves to another version. Then your code breaks after an update that looks harmless. This is a **phantom dependency**. The rule is simple: list every package that your code imports. Lint rules can check it. The package manager pnpm, and npm with `install-strategy=linked`, build a stricter tree in which phantoms are not found at all.

### Two copies are two modules

Node loads each file once and keeps the result. Two copies in two folders are two files, so they are two modules with separate state. A class from one copy is not the class from the other:

```javascript
const copy = "export class Money { constructor(c) { this.cents = c; } }";
const load = (note) =>
  import(`data:text/javascript,${encodeURIComponent(copy + "//" + note)}`);

const first = await load("copy 1");
const second = await load("copy 2");
const price = new first.Money(500);
console.log(price instanceof first.Money, price instanceof second.Money);
```

Output:
```text
true false
```

The source is the same, but the modules are different. This explains errors such as "invalid hook call" in React, a registered plugin that seems to be missing, and `instanceof` checks that fail. When you suspect it, run `npm ls name` and count the versions.

### Exercise

Your code imports `cookie`. It is not in your `package.json`, but it works. After `npm update` you get "Cannot find package 'cookie'". Name the reason, the command that shows who brought it in before, and the right fix.

### Solution

`cookie` was a phantom dependency. Another package needed it, and hoisting placed it at the top, where your code could find it. The update removed or moved it. On the old state, `npm explain cookie` names the package that asked for it. The fix is `npm install cookie`, so that your project states its own need, with its own range.

### Key points

- Node searches `node_modules` from the importing file upwards, and the first match wins.
- npm hoists packages to the top and nests only versions that conflict.
- A package that you import but do not list is a phantom dependency.
- Two copies of a package are two modules with separate state and classes.

### Questions

Question: Your code imports a package that is not in your package.json, and it works. Why is that a problem?
Answer: It works only because another dependency happened to bring it to the top of node_modules. When that dependency changes or drops it, your code breaks. List every package that you import yourself.

Question: Can two versions of one package be installed in the same project, and what can go wrong?
Answer: Yes. npm nests the second version inside the package that needs it, and each file finds the nearest one. The two copies are separate modules, so shared state is not shared, instanceof fails between them, and the bundle gets bigger. For libraries such as React, two copies cause errors.

Question: What is the difference between npm dedupe and npm update?
Answer: npm dedupe rearranges the existing tree so that packages share copies where the ranges allow it. Its aim is fewer copies. npm update moves packages to newer versions inside their ranges. Dedupe may change a version too, but only to one that is already in the tree.
