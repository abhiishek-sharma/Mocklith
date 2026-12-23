---
title: npm and Node packages
group: tools
summary: Install, version, publish and trust JavaScript packages with care.
aliases: npm, npx, package.json, pnpm, Node package manager
---

# Basic

## What package.json holds
`package.json` describes a Node project: its name, version, scripts and the packages it needs. When you run `npm install some-package`, npm downloads it into `node_modules`, adds it to `package.json` and records exact versions in `package-lock.json`. Commit both JSON files, but not `node_modules`, which is large and can be rebuilt from them. Some packages also contain parts built for one operating system. After you clone a project, run `npm install` with no name to get everything it lists. A classic error is "Cannot find module" right after a pull: a teammate added a package and you have not installed it yet.

```json
{
  "name": "shop",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "dependencies": {
    "express": "^5.0.0"
  }
}
```

Question: Why do you commit package.json and the lock file but not node_modules?
Answer: The two files are small and are enough to rebuild the folder. Node_modules is large, changes a lot and can contain parts built for one operating system, so each machine should install its own.

## Version ranges
Packages use versions of the form major.minor.patch. By agreement, a new major version may break your code, a minor version adds features and a patch fixes bugs. In `package.json`, `^1.4.2` allows any version from 1.4.2 up to, but not including, 2.0.0. `~1.4.2` allows only patch updates, below 1.5.0. A plain `1.4.2` allows only that one. Versions that start with zero are special: `^0.4.2` stays below 0.5.0, because before 1.0 a minor release may break things. The rules are a promise by people, not something npm checks, so even a patch can break you. That is why the lock file and tests matter.

```json
{
  "dependencies": {
    "alpha-lib": "^1.4.2",
    "beta-lib": "~1.4.2",
    "gamma-lib": "1.4.2",
    "delta-lib": "^0.4.2"
  }
}
```

Question: Your package.json says ^1.4.2. Which later versions may be installed, and why is this not free of risk?
Answer: Any version from 1.4.2 up to but not including 2.0.0. The rule assumes authors break things only in major versions, but nothing enforces that, so a minor or patch release can still cause a problem.

## Scripts and npx
The `scripts` part of `package.json` gives short names to the commands of a project. `npm test` and `npm start` have their own short form, and all others run with `npm run name`. Inside a script, commands from installed packages are found in `node_modules/.bin`, so nobody has to install the tool globally and everyone uses the version the project asks for. Pass extra arguments after `--`. `npx tool` runs a tool from the project if it is there, and otherwise offers to download it. Check the spelling before you agree, because a wrong name could download and run a stranger's package.

```bash
npm run build
npm test -- --watch
npx eslint src
npm run          # lists the scripts of this project
```

Question: Why is a tool in the project's own packages better than the same tool installed globally?
Answer: The version is recorded in the project, so everyone and the build server use the same one. A global install can differ on each machine and is a hidden step that new people miss.

# Intermediate

## The lock file and npm ci
`package.json` allows ranges, so two installs on different days could get different versions. `package-lock.json` records the exact version, source and checksum of every package, including those that your packages need. `npm install` follows the lock file as long as it fits `package.json`, and updates the file when it does not. `npm ci` is the strict form for build servers: it deletes `node_modules`, installs exactly what the lock file says, and stops with an error if the two files disagree. When the lock file has a merge conflict, do not delete it to make the problem go away. That silently updates everything. Fix `package.json`, then run `npm install` to repair the lock file.

```bash
npm ci                       # exact and strict, for build servers
npm install left-lib@2.1.0   # change one package and the lock file
npm outdated                 # show what has newer versions
npm ls left-lib              # show who brings a package in
```

Question: Why should a build server use npm ci instead of npm install?
Answer: It installs exactly the locked versions into a clean folder and fails if package.json and the lock file disagree. The build is then repeatable, and a forgotten lock file update is noticed instead of being hidden.

## Dependencies, dev and peer
`dependencies` are needed when your code runs. `devDependencies` are needed only to build and test it, such as a test runner. When someone installs your published package, npm does not install your dev dependencies, so a package your code imports must not be listed there. It would work on your computer and fail on theirs. `peerDependencies` say "I work together with your copy of this package". A plugin for React uses one, because two copies of React in one app cause errors. Since version 7, npm installs peer dependencies by itself and reports a conflict when ranges do not fit. Using `--force` or `--legacy-peer-deps` only hides that conflict, so first look for matching versions.

```json
{
  "name": "date-picker",
  "version": "2.0.0",
  "peerDependencies": {
    "react": ">=18"
  },
  "devDependencies": {
    "react": "^19.0.0",
    "vitest": "^3.0.0"
  }
}
```

Question: Why does a React component library list React as a peer dependency and not as a normal one?
Answer: The app and the library must share one copy of React. A normal dependency could install a second copy next to the app's own, and two copies in one app lead to errors.

## ES modules and CommonJS
Node has two module systems. CommonJS uses `require` and `module.exports` and loads files at once. ES modules use `import` and `export`, are the language standard and also work in browsers. Node decides by file: `.mjs` is an ES module, `.cjs` is CommonJS, and `.js` follows the `type` field in the nearest `package.json`. In an ES module, relative imports need the full file name, and `__dirname` does not exist, though `import.meta.dirname` does in current versions. An ES module can import CommonJS. The other direction was not possible for years. Current Node versions let `require` load an ES module if it has no top level `await`, but older ones throw an error.

```javascript
import { basename } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const path = require("node:path");

console.log(basename("/home/you/notes.txt"));
console.log(path.basename === basename);
```

Output:
```text
notes.txt
true
```

Question: How does Node decide whether a file that ends in .js is an ES module or CommonJS?
Answer: It looks at the type field in the nearest package.json. The value module means ES module, while commonjs means CommonJS. The endings .mjs and .cjs decide it for a single file.

# Advanced

## How node_modules is searched and shared
When code imports a package by name, Node looks in `node_modules` next to the file, then in each parent folder up to the root. npm uses this to save space. It places packages as high in the tree as it can, so many can share one copy, and nests a second copy only where versions conflict. This has a side effect: your code can import a package you never listed, because another one brought it to the top level. That is a phantom dependency, and it breaks when the other package drops it. Also, two copies of one library are two different modules, so shared state and `instanceof` checks fail between them.

pnpm avoids phantom dependencies with a stricter layout. It keeps files in one store and links into `node_modules` only what you declared. Moving a project to it often reveals missing entries in `package.json`.

```bash
npm ls date-lib        # every copy and who asked for it
npm explain date-lib   # why it is installed
npm dedupe             # share copies where the ranges allow it
```

Question: Your code imports a package that is not in your package.json, and it works. Why is that a problem?
Answer: It works only because another dependency happened to put it at the top of node_modules. When that dependency changes or removes it, your code breaks. List every package you import yourself.

## Limiting supply chain risk
Installing a package means trusting its authors and everyone who can publish what it depends on. Packages may have install scripts, which run on your computer or build server with your rights. Attackers use names that look like popular ones, and they take over accounts to publish a bad version. No single step solves this. Keep few dependencies. Use the lock file with `npm ci`, because its checksums stop changed contents. Turn install scripts off and allow only the packages that need them. Wait a few days before you take brand new versions, since many bad ones are found quickly. Keep secrets out of jobs that install packages.

`npm audit` compares your tree with known reports. It cannot find an unknown attack, and it lists problems that may not be reachable in your app, so judge each one. When you publish, use two factor sign in, or publish from your build system with short lived credentials.

```bash
npm ci --ignore-scripts
npm audit --omit=dev
npm audit signatures
```

Question: A clean npm audit report means what, and what does it not tell you?
Answer: It means none of your installed versions appear in the list of known problems. It says nothing about new or unreported attacks, so you still need locked versions, limited install scripts and care with new packages.

## Publishing a package that is easy to consume
Three fields decide what users get. `exports` maps the paths that people may import to files. Everything not listed is private, so you can move internal files later without breaking anyone. Adding `exports` to an existing package is itself a breaking change if users imported deep paths. `files` is a list of what to upload. Without it you can publish tests, notes or even a secrets file, so check with `npm pack --dry-run`. `types` points to the TypeScript declarations, and inside `exports` it must come first, because conditions are read in order.

A published version can never be used again for other contents, so a bad release needs a new number. Use `npm deprecate` to warn users of the bad one. If you ship both module systems, one app can load both copies, so keep state out of the module or ship only one format.

```json
{
  "name": "@example/dates",
  "version": "3.1.0",
  "type": "module",
  "files": ["dist"],
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  }
}
```

Question: What does an exports field protect you from as the author of a package?
Answer: It limits imports to the paths you list, so users cannot depend on internal files. You can then reorganize the inside of the package in a minor release without breaking them.
