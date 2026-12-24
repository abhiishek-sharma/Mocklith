---
title: Going further
level: intermediate
---

## The lock file and npm ci
`package.json` allows ranges, so two installs on different days could get different versions. `package-lock.json` records the exact version, source and checksum of every package, including those that your packages need. `npm install` follows the lock file as long as it fits `package.json`, and updates the file when it does not. `npm ci` is the strict form for build servers: it deletes `node_modules`, installs exactly what the lock file says, and stops with an error if the two files disagree. When the lock file has a merge conflict, do not delete it to make the problem go away. That silently updates everything. Fix `package.json`, then run `npm install` to repair the lock file.

```bash
npm ci                       # exact and strict, for build servers
npm install left-lib@2.1.0   # change one package and the lock file
npm outdated                 # show what has newer versions
npm ls left-lib              # show who brings a package in
```

### Key points

- It installs exactly the locked versions into a clean folder and fails if package.json and the lock file disagree.

### Questions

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

### Key points

- The app and the library must share one copy of React.

### Questions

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

### Key points

- It looks at the type field in the nearest package.json.

### Questions

Question: How does Node decide whether a file that ends in .js is an ES module or CommonJS?
Answer: It looks at the type field in the nearest package.json. The value module means ES module, while commonjs means CommonJS. The endings .mjs and .cjs decide it for a single file.
