---
title: In depth
level: advanced
---

## How node_modules is searched and shared
When code imports a package by name, Node looks in `node_modules` next to the file, then in each parent folder up to the root. npm uses this to save space. It places packages as high in the tree as it can, so many can share one copy, and nests a second copy only where versions conflict. This has a side effect: your code can import a package you never listed, because another one brought it to the top level. That is a phantom dependency, and it breaks when the other package drops it. Also, two copies of one library are two different modules, so shared state and `instanceof` checks fail between them.

pnpm avoids phantom dependencies with a stricter layout. It keeps files in one store and links into `node_modules` only what you declared. Moving a project to it often reveals missing entries in `package.json`.

```bash
npm ls date-lib        # every copy and who asked for it
npm explain date-lib   # why it is installed
npm dedupe             # share copies where the ranges allow it
```

### Key points

- It works only because another dependency happened to put it at the top of node_modules.

### Questions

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

### Key points

- It means none of your installed versions appear in the list of known problems.

### Questions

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

### Key points

- It limits imports to the paths you list, so users cannot depend on internal files.

### Questions

Question: What does an exports field protect you from as the author of a package?
Answer: It limits imports to the paths you list, so users cannot depend on internal files. You can then reorganize the inside of the package in a minor release without breaking them.
