---
title: The basics
level: basic
---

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

### Key points

- The two files are small and are enough to rebuild the folder.

### Questions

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

### Key points

- Any version from 1.4.2 up to but not including 2.0.0.

### Questions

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

### Key points

- The version is recorded in the project, so everyone and the build server use the same one.

### Questions

Question: Why is a tool in the project's own packages better than the same tool installed globally?
Answer: The version is recorded in the project, so everyone and the build server use the same one. A global install can differ on each machine and is a hidden step that new people miss.
