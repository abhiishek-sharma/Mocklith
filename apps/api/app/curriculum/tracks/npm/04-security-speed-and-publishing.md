---
title: Security, speed and publishing
level: advanced
---

## Install scripts and supply chain attacks
When you install a package, you trust its authors, everyone who can publish it, and the same people for each transitive dependency. An attack through this chain is called a **supply chain attack**. It is attractive for criminals, because one bad release reaches thousands of machines within hours, and those machines hold passwords and cloud keys.

### How bad code gets in

- **Typosquatting.** A package has a name that looks like a popular one, and somebody mistypes it.
- **A stolen account.** An attacker gets the login or the token of a real author and publishes a new patch version. Everyone with a caret range is a target.
- **A new owner.** An author hands a small package to a helpful stranger, who later adds bad code.
- **Dependency confusion.** A public package takes the name of an internal one.
- **Protest or damage by the author.** The code is changed on purpose to break its users.

### Install scripts

A package may define scripts with the names `preinstall`, `install` and `postinstall`. They exist for good reasons, such as compiling native code. But they are arbitrary commands with your rights, and they run before you have imported a single line. Most large attacks used them.

npm changed its rule here. From npm 12 on, scripts of dependencies do **not** run by default. The install finishes and lists the packages whose scripts were skipped. You allow the ones that really need it:

```bash
npm approve-scripts --allow-scripts-pending   # only list them
npm approve-scripts sharp                     # allow this version
npm deny-scripts some-banner                  # record a no
```

The decision is stored in `package.json`, so the whole team shares it:

```json
{
  "allowScripts": {
    "sharp@0.34.5": true,
    "some-banner": false
  }
}
```

An approval names a version. After an update you decide again. Older npm versions run every script without asking. There you set `ignore-scripts=true` in `.npmrc`, and then rebuild the few packages that need their script by name, with `npm rebuild sharp --ignore-scripts=false`. This older option also skips the `pre` and `post` scripts of your own project, which surprises people.

Blocking install scripts removes the easiest way in. It does not make a package safe. As soon as your program or your tests import it, its code runs.

### Layers of defense

No single step is enough. Use several cheap ones:

1. **Have fewer dependencies.** A function of ten lines does not need a package. Before adding one, look at its age, its authors, its own dependencies and its source.
2. **Lock and install strictly.** With `npm ci`, a new bad version cannot enter through a range. The checksums stop changed content.
3. **Wait.** Many bad releases are discovered within hours or days. `min-release-age=3` in `.npmrc` leaves out versions that are younger than three days. Make an exception by hand for an urgent security fix.
4. **Refuse unusual sources.** A dependency can also be a Git address or a URL of a tarball, which skips the registry. Current npm versions refuse both by default (`allow-git` and `allow-remote`).
5. **Keep secrets away.** The build job that installs packages should not hold the keys for production. Give them only to a later job that needs them.
6. **Protect your own account.** Use two factor sign-in, and do not keep tokens that can publish forever.

### If it happens

Suppose a warning says that `color-tool` 4.1.3 steals environment variables. First find out whether you have it: `npm ls color-tool` in each project, and a search through lock files and build logs. If it was installed anywhere, treat every secret on that machine as stolen. Remove the version, change the secrets, and then look at what was accessed. Changing only the version is not enough, because the theft has already happened.

### Exercise

A build job runs `npm install`, then the tests, then a deployment. The environment variable `CLOUD_KEY` with full rights is set for the whole job. List three changes that make an attack through a dependency less likely or less harmful.

### Solution

Use `npm ci` with a committed lock file, so that no new version enters by itself. Allow install scripts only for named packages, or turn them off. Split the job, so that the installing and testing part does not know `CLOUD_KEY`, and only a small deployment job without third party packages gets it. A key with fewer rights that expires quickly helps as well.

### Key points

- Every installed package runs with your rights, including all transitive ones.
- npm 12 and later skip the install scripts of dependencies unless `allowScripts` permits them. Older versions run them.
- Lock files, a waiting time, few packages and separated secrets work together.
- After an infection, change all secrets that the machine could read.

### Questions

Question: Why are install scripts such a common way to attack people?
Answer: They run automatically during the install, before anyone has used or reviewed the package, and with all rights of the user. A developer machine or build server usually holds tokens and keys, so the script can collect them at once. Newer npm versions block these scripts by default.

Question: Does blocking install scripts make third party packages safe?
Answer: No. It closes the easiest way in. The package's normal code still runs when your application, your build or your tests import it. You still need locked versions, few dependencies, review and limited secrets.

Question: How does a minimum release age help, and what is its cost?
Answer: Bad versions are often noticed and removed within a few days, so a delay means that others find the problem first. The cost is that you also get good fixes later. For an urgent security fix you make an exception for that one package.

Question: A malicious version was on your laptop for one hour. You removed it. What else must you do?
Answer: Assume that everything readable on that laptop was copied: tokens, keys, cookies and environment files. Revoke and replace them, check the logs of the services for foreign access, and look for the version in other projects and build machines.

## Audits, overrides and patches
An hour after you deploy, a message arrives: a known weakness in one of your packages. Is it serious? Are you affected? How do you replace a package that you never chose yourself? This lesson gives you a calm way through these questions.

### Reading npm audit

`npm audit` sends the list of your packages and versions to the registry and gets back known weaknesses, called **advisories**.

```text
qs-lite  <2.3.1
Severity: high
Slow parsing of long input - advisory EX-1042
fix available via `npm audit fix`
node_modules/qs-lite
  form-reader  1.0.0 - 1.4.2
  Depends on vulnerable versions of qs-lite
  node_modules/form-reader
```

The report says which versions are affected, how serious it is, and by which path the package reaches you. The severity describes the weakness in general, not in your project. So ask:

1. Does it run in production at all? `npm audit --omit=dev` leaves out developer tools. A slow parser in a test tool that reads only your own files is no emergency.
2. Can an attacker reach it? A weakness in reading form data matters if strangers send you forms.
3. Is there a fixed version inside your ranges?

`npm audit fix` updates within the ranges. `npm audit fix --force` also makes jumps to other major versions and may break your application, so do not use it without reading what it plans.

> A clean report means that none of your versions is on the list of known problems. It says nothing about attacks that nobody has reported yet.

In a build, `npm audit --audit-level=high --omit=dev` returns an error code only for serious findings in production packages. If every small finding stops the build, people learn to ignore it.

### Replacing a transitive package

`qs-lite` is needed by `form-reader`, not by you. The clean fix is a new version of `form-reader`. If there is none, you can force the version from your side with **overrides** in the root `package.json`:

```json
{
  "overrides": {
    "form-reader": {
      "qs-lite": "^2.3.1"
    }
  }
}
```

This says: below `form-reader`, use `qs-lite` 2.3.1 or higher, whatever it asked for. A plain `"qs-lite": "^2.3.1"` would apply everywhere in the tree. Some rules to know:

- Only the root project's overrides count. They have no effect if they stand in a published package or in a workspace.
- You combine versions that the author never tested, so run your tests.
- Write down why it exists, and remove it when `form-reader` has moved on. Old overrides hold packages back for years.

pnpm has `overrides` too, and Yarn calls it `resolutions`.

### Patching a package

Sometimes the fix is one line, and the author does not answer. You can keep a small change and apply it after each install. The tool `patch-package`, and commands named `patch` in pnpm and in current npm versions, all work the same way: you edit a copy, the tool stores the difference as a text file in your repository, and each install applies it again. Report the bug to the author as well, because you carry the patch until it is fixed there.

### Updates as a routine

Projects that never update suffer most, because a security fix then needs a jump over three major versions. A bot that opens a pull request for each new version makes updates small. Group harmless ones, such as patch versions of dev tools, and review major versions one by one. Good tests are what makes this routine cheap.

### Proof of origin and a list of parts

Two further tools help larger companies.

- `npm audit signatures` checks that the installed packages carry a valid signature of the registry. It also checks **provenance**, a signed statement that says from which repository and build a package was made, if the author published one.
- `npm sbom --sbom-format cyclonedx` writes a **software bill of materials**, a complete list of the parts in your product. When a new weakness is announced, you search these lists instead of guessing.

### Exercise

`npm audit` reports a critical problem in `tiny-shell`, a package used by your bundler. The bundler has no fixed version. Your application is a set of static files. Explain how you judge it and what you do.

### Solution

The package runs only on developer machines and in the build, not in front of users. The question is whether an attacker can control its input there. The bundler reads your own source, so the risk is low today, but not zero. I would try an override with a fixed `tiny-shell`, run a build and compare the result. I would write a note with a date for removing it, and I would not stop the release for this.

### Key points

- Severity describes the weakness, and you must judge whether your use is affected.
- `npm audit fix` stays inside your ranges, and `--force` does not.
- `overrides` in the root package.json replaces transitive versions.
- Small, regular updates are cheaper than rare, large ones.

### Questions

Question: What does a clean npm audit report mean, and what does it not tell you?
Answer: It means that none of your installed versions appears in the list of known problems. It says nothing about new or unreported attacks, so you still need locked versions, limited install scripts and care with new packages.

Question: A transitive dependency has a weakness, and its parent has no new release. What can you do?
Answer: Check first whether the weakness can be reached in your use. Then add an override in the root package.json that forces a fixed version below that parent, and test. If no compatible version exists, patch the package, replace the parent, or protect the entry point, and tell the author.

Question: Why is npm audit fix --force risky?
Answer: It may install versions outside your ranges, including new major versions with breaking changes, and sometimes even older ones. Read its plan first. It is better to update the affected packages one by one and run the tests after each.

## Fast installs in builds and containers
A build that spends three minutes on installing packages wastes those minutes a hundred times a day. Most of this time can be avoided, without giving up exact versions.

### Where the time goes

An install has four parts: solving the versions, downloading, unpacking many small files, and running scripts. A complete lock file removes the first part. A cache removes the second. The third depends on the disk and on the number of packages. The fourth depends on what you allow. So the biggest gains are a lock file, a cache, and fewer packages.

### The cache on a build server

A build server often starts empty, so npm downloads everything again. Keep the npm **cache** between runs. Use the content of the lock file as the key: if the file is the same, the cache fits exactly.

```yaml
steps:
  - uses: actions/checkout@v6
  - uses: actions/setup-node@v6
    with:
      node-version: 24
      cache: npm
  - run: npm ci
  - run: npm test
```

Here `cache: npm` saves the download folder, not `node_modules`. That is on purpose. `npm ci` deletes `node_modules` anyway, and a stored copy could belong to another Node version or operating system. Storing `node_modules` itself is possible if the key contains the lock file, the system and the Node version, and if you skip `npm ci` when the key matches. It saves more, and it is easier to get wrong.

### Containers

A container image is built in layers. A layer is used again if nothing it depends on has changed. Copy the two package files first, install, and copy your source afterwards:

```dockerfile
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]
```

If you change only source files, the slow line `RUN npm ci` comes from the cache. With `COPY . .` before it, each changed letter would start a full install. The second stage starts again from a clean image and holds only production packages. So the compiler, the test runner and your source do not reach the server.

Three details matter:

- Put `node_modules` in `.dockerignore`. Otherwise `COPY . .` may overwrite the installed packages with the ones from your laptop, which can hold native parts for another system.
- Start the program with `node`, not with `npm start`. npm as the first process does not reliably pass the stop signal on, so the server may be killed instead of closing its connections.
- Never write a registry token into the image. Use a build secret, because a file that a later line deletes still exists in the earlier layer.

### Native packages and different systems

Some packages contain compiled code. The author either ships a ready file per system or lets your machine compile it with a tool named `node-gyp`, which needs Python and a C++ compiler. When an install works on a laptop and fails in a small image with an error from `node-gyp`, there was no ready file for that system. Alpine images are a frequent case, because they use another C library than most other Linux systems. A `slim` image based on Debian usually solves it.

### Measuring

`npm ci --timing` writes a file with the time of each step, and prints where. Then look at the packages themselves. `npm ls --all | wc -l` counts the lines of the tree. Removing one large development tool that nobody uses often saves more than any setting.

### Exercise

This image takes four minutes to build after each small code change: `FROM node:24`, `WORKDIR /app`, `COPY . .`, `RUN npm install`, `CMD npm start`. Name four problems and their fixes.

### Solution

All files are copied before the install, so every change repeats it. Copy the two package files first. `npm install` may change versions, so use `npm ci`. The image contains dev dependencies and a large base, so use two stages, `--omit=dev` and a slim image. `npm start` stands between the container and the server, so start `node` directly. A `.dockerignore` with `node_modules` belongs to it as well.

### Key points

- Cache the npm download folder with the lock file as the key.
- In a Dockerfile, copy the package files and install before you copy the source.
- Use a second stage with `--omit=dev` for the final image.
- Errors from `node-gyp` mean that no ready native file fits your system.

### Questions

Question: Why do you copy package.json and the lock file before the rest of the source in a Dockerfile?
Answer: Docker reuses a layer while its inputs are unchanged. The install depends only on these two files, so a change in the source does not repeat it. If everything is copied first, each change makes the install layer invalid.

Question: Should a build server cache node_modules or the npm cache folder?
Answer: The npm cache folder is the safe choice, because npm ci checks each package by its checksum and builds a fresh node_modules. Caching node_modules is faster but only correct if the key includes the lock file, the operating system and the Node version.

Question: Your container needs ten seconds to stop, and requests are cut off. It starts with npm start. What is the likely reason?
Answer: npm is the first process and does not reliably hand the stop signal to the Node program, so the program never starts its shutdown. After the waiting time the container is killed. Start the server directly with node and handle the signal there.

## Designing a package that others can use
Publishing takes one command. Publishing something that others can use without trouble needs a few decisions, because after the first release each of them is a promise. This lesson explains the fields that matter, and the next one uses them.

### What people may import

The field `exports` maps the paths that users write to files in your package:

```json
{
  "name": "@acme/price-text",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    },
    "./currencies": {
      "types": "./dist/currencies.d.ts",
      "default": "./dist/currencies.js"
    }
  }
}
```

The dot is the package name itself, so `import { priceText } from "@acme/price-text"` loads `dist/index.js`. The second entry allows `@acme/price-text/currencies`. Every other path is closed. Somebody who tries `@acme/price-text/dist/helpers.js` gets the error `ERR_PACKAGE_PATH_NOT_EXPORTED`. This protects you: you may rename inner files in any minor release, because nobody can depend on them.

The names inside an entry are **conditions**. They are tried from top to bottom, and the first that applies wins. `types` is for TypeScript and must come first. `import` applies to ES module imports, `require` to `require()`, and `default` always. The older field `main` names a single entry file. Node ignores it when `exports` exists.

### One format or two

Users with old CommonJS code load packages with `require`. For years a package had to ship both formats for them. Current Node versions can `require` an ES module, as long as it has no `await` at the top level. So a new package can ship ES modules only. If you must support old Node versions and ship both, one program can load both copies. Each has its own state, as with two installed versions. Keep state out of such a package.

### What gets uploaded

By default npm uploads the whole folder, except what `.gitignore` or `.npmignore` excludes and some fixed names such as `node_modules`. It is safer to list what you want:

```json
{
  "files": ["dist"]
}
```

`package.json`, the readme and the license are always included. Look at the result before you publish:

```bash
npm pack --dry-run
```

It prints each file with its size. Look for tests, notes, large pictures and above all `.env` files. What was public once must be treated as known.

### Commands and side effects

If the package offers a command, add a `bin` entry, and start the file with a line that names the program:

```json
{
  "bin": { "price-text": "./dist/cli.js" }
}
```

```javascript
#!/usr/bin/env node
console.log("price-text is ready");
```

Output:
```text
price-text is ready
```

`"sideEffects": false` tells bundlers that importing a file without using it does nothing, so unused files can be removed from a web page. Say this only if it is true. A file that changes a global object or loads CSS has a side effect.

### Changing it later

A **breaking change** is anything that can make correct code of a user fail. Some are easy to overlook:

- adding `exports` to a package that had none, because deep paths stop working
- raising the lowest supported Node version
- making a type stricter
- moving a package from `dependencies` to `peerDependencies`

Announce a removal first. Mark the function as deprecated in one minor release, name the replacement, and remove it in the next major one.

### Exercise

A package has `"main": "./dist/index.js"` and no `exports`. Users import `pack/dist/format.js` directly, although it was never documented. You want to rename that file. What are your options?

### Solution

Without `exports`, every file can be reached, so for these users the path is part of the interface. You can keep a small file at the old path that passes on the new one and rename freely behind it, which is a minor change. Or you add `exports` with only the paths that you support and release a new major version, with a note on what to import instead. Renaming without either breaks users in a release that looks harmless.

### Key points

- `exports` lists the public paths and closes all others.
- Conditions are read from top to bottom, with `types` first.
- `files` decides what is uploaded, and `npm pack --dry-run` shows it.
- Adding `exports` or raising the Node version is a breaking change.

### Questions

Question: What does an exports field protect you from as the author of a package?
Answer: It limits imports to the paths that you list, so users cannot depend on internal files. You can then reorganize the inside of the package in a minor release without breaking them.

Question: Why must types come first in a conditional export?
Answer: Conditions are checked in the order in which they are written, and the first that applies is used. TypeScript also accepts conditions such as import and default. If one of them comes first, it may stop there and look for types in the wrong place.

Question: How do you make sure that no secret file is published?
Answer: Use the files field as a list of what to include, instead of a list of what to exclude. Then run npm pack --dry-run, also in the build, and read the list. If a secret was published anyway, revoke it, because removing the version does not undo that others have copied it.

## Project: build, test and release a package
Now you put the pieces together. The package `@acme/price-text` turns an amount in cents into text. You write it, test it, try it like a user would, and release it from a build server without a stored password.

### Step 1: the code

```javascript
// src/index.js
const SYMBOLS = { EUR: "€", USD: "$", INR: "₹" };

export function priceText(cents, currency = "EUR") {
  if (!Number.isInteger(cents)) {
    throw new TypeError("cents must be a whole number");
  }
  const symbol = SYMBOLS[currency];
  if (!symbol) throw new RangeError(`unknown currency: ${currency}`);
  const sign = cents < 0 ? "-" : "";
  const digits = String(Math.abs(cents)).padStart(3, "0");
  return `${sign}${symbol}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
```

`padStart` fills short numbers with zeros, so 5 cents become `005` and then `0.05`. Working with whole cents avoids the rounding errors of decimal numbers.

### Step 2: the package file

```json
{
  "name": "@acme/price-text",
  "version": "0.1.0",
  "description": "Turns cents into readable prices",
  "license": "MIT",
  "type": "module",
  "exports": "./src/index.js",
  "files": ["src"],
  "engines": { "node": ">=22" },
  "repository": {
    "type": "git",
    "url": "git+https://git.example.com/acme/price-text.git"
  },
  "publishConfig": { "access": "public" },
  "scripts": {
    "test": "node --test",
    "prepublishOnly": "npm test"
  }
}
```

A package with a scope is private by default, so `publishConfig` makes it public. `prepublishOnly` runs before each publish and stops it when a test fails. There is no build step, because the source is plain JavaScript.

### Step 3: tests

```javascript
// test/index.test.js
import assert from "node:assert/strict";
import { test } from "node:test";
import { priceText } from "@acme/price-text";

test("fills up small amounts", () => {
  assert.equal(priceText(5), "€0.05");
});

test("refuses fractions", () => {
  assert.throws(() => priceText(1.5), TypeError);
});
```

The test imports the package by its own name. Node allows this **self reference** when `exports` exists. So the tests also check that the public path works.

### Step 4: try it like a user

Tests inside the folder do not notice a missing file in the upload. Pack it and install the result in an empty project:

```bash
npm pack
mkdir /tmp/try && cd /tmp/try && npm init -y
npm install ~/code/price-text/acme-price-text-0.1.0.tgz
node -e 'import("@acme/price-text").then(m => console.log(m.priceText(1999)))'
```

This prints `€19.99`. `npm link` is another way to use a local package. It creates a link to your folder, which is comfortable during development but does not test which files are included.

### Step 5: the first release

```bash
npm login
npm publish
npm view @acme/price-text
```

From now on, the version 0.1.0 can never be used for other content, not even after a removal. Each correction needs a new number:

```bash
npm version patch     # 0.1.0 to 0.1.1, with a commit and a Git tag
git push --follow-tags
```

Use `npm version prerelease --preid beta` and `npm publish --tag beta` for a test version. Without `--tag`, a release becomes `latest`, and everyone gets it.

### Step 6: release from the build server

A token on the build server that can publish is a valuable target. **Trusted publishing** removes it. You tell the registry once which repository and workflow may publish the package. The build server then proves its identity with a signed message that is valid for minutes.

```yaml
on:
  push:
    tags: ["v*"]
permissions:
  contents: read
  id-token: write
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: 24
          registry-url: https://registry.npmjs.org
      - run: npm ci
      - run: npm publish
```

The permission `id-token: write` lets the job ask for that signed message. There is no secret in the file.

### When a release is bad

`npm deprecate @acme/price-text@0.1.1 "wrong sign, use 0.1.2"` shows a warning to everyone who installs that version, and does not break anyone. Unpublishing is allowed only under strict conditions, and it breaks the builds of people who locked that version. So release a fix, and deprecate the bad one.

### Key points

- Test the packed file in an empty project before you publish.
- A published version is final, so fixes need a new number.
- Releases without `--tag` become `latest` for everyone.
- Trusted publishing replaces long lived tokens with short proof from the build.

### Questions

Question: Your tests pass, but users get "Cannot find module" from inside your package. How could this happen, and how do you prevent it?
Answer: A file or a dependency is missing in the published version, for example because the files field does not list it. The tests ran in your folder, where everything exists. Run npm pack, install the tarball in an empty project and call the package there, also in the build.

Question: You published a version with a serious bug. Should you unpublish it?
Answer: Usually not. Unpublishing is limited, breaks people who locked that version, and the number cannot be used again. Publish a fixed version at once and deprecate the bad one with a message. If a secret was inside, revoke the secret as well.

Question: What is the advantage of trusted publishing over a token?
Answer: No long lived secret is stored that somebody could steal. The registry accepts only a short lived, signed proof from the named repository and workflow. It also allows the registry to record where a version was built.
