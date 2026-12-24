---
title: Interview preparation
level: advanced
---

## Troubleshooting builds and design scenarios
Questions about bundlers come up in interviews in two forms: a broken build that you should explain, and a situation that you should judge. For the first, you should know which phase failed and how to make the problem smaller. This lesson shows the method, a comparison to remember, and two longer scenarios.

### Which phase is it?

| When | Typical message | Look at |
|---|---|---|
| start of the tool | `Cannot find module 'x-loader'` | installed packages, Node version |
| resolving | `Module not found`, `Failed to resolve import` | path, upper and lower case, alias, `exports` of the package |
| transforming | `Unexpected token`, "appropriate loader" | rule or plugin for this file type |
| linking | `"x" is not exported by "y"` | wrong name, or a CommonJS package |
| minifying | syntax error in the output | new syntax and an old minifier |
| browser, loading | 404, `Unexpected token '<'` | `base`, `publicPath`, server fallback |
| browser, running | `process is not defined`, `x is not a function` | replaced variables, removed or missing code |

First decide on the row. Then you know which part of the configuration can be guilty at all, and you can ignore the rest.

### Make it smaller

1. Read the first error. Later ones are often only consequences.
2. Does it happen in development, in the build, or in both?
3. Does it happen on a clean checkout with a strict install? If not, a cache or an old package is involved.
4. Remove caches once: `node_modules/.vite` for Vite, `node_modules/.cache` for webpack.
5. Turn off plugins one by one, or half of them at a time.
6. Build a tiny entry file that shows the same error.

### "Works in development, breaks in production"

This is the most frequent question on this subject. Go through the differences one by one:

- **Minified names.** Code that uses `constructor.name` or function names as keys gets other names. Use explicit texts.
- **Removed code.** A module was dropped because of a wrong `sideEffects` value.
- **Order of CSS.** Two rules of equal weight apply in another order. Make them independent of the order, for example with CSS modules.
- **Environment values.** The `.env.production` file has no entry, so the value is `undefined`.
- **Paths.** The app is served below a folder.
- **Circular imports.** The bundler may place modules in another order, and a value is `undefined` or you see `Cannot access 'x' before initialization`.

To see the real place of an error, build once with `minify: false` and source maps, and run `vite preview`.

### The "is not exported" family

`"default" is not exported by "node_modules/old-lib/index.js"` concerns the border between CommonJS and ES modules. A CommonJS package has one object, `module.exports`. Tools turn it into a default export and guess the named ones. If a named import fails, take the default and unpack it:

```javascript
import oldLib from "old-lib";
const { parse } = oldLib;
```

If a type is imported like a value in TypeScript, the same message appears, because the type does not exist after the translation. Write `import type { Order } from "./order"`.

### Vite and webpack compared

| Point | Vite | webpack |
|---|---|---|
| Development | serves native modules on request | bundles first, then updates |
| Production | Rolldown, or Rollup in older versions | its own bundler |
| Entry | `index.html` | JavaScript file |
| TypeScript, JSX, CSS | built in or one plugin | loaders |
| Extension | plugins with Rollup hooks | loaders and plugins |
| Dependencies | prepared once, cached | part of the bundle |
| Weak point | development and build differ | configuration and start time |

A good answer to "which one do you prefer?" contains a reason and a limit. For a new single page app I take Vite, because the defaults fit and the feedback is fast. In an existing webpack project I first compare what the team loses by waiting with the cost of a move.

### Scenario 1: the first page is slow

"Our shop needs eight seconds on a phone until anything can be clicked. The JavaScript bundle has 1.8 MB. What do you do in your first week?"

Begin with measuring on a real or simulated slow phone, and split the time into download, parsing and running. Open the analyzer. Expect a few large causes, not many small ones. Then act in order of effect: load each page with a dynamic import, move the large optional parts out of the first load, replace a heavy library that is used for one function, and align duplicate versions. Check compression and cache headers on the server, because a missing gzip setting costs more than any clever split. Finally add a budget to the checks and publish the numbers before and after.

### Scenario 2: choosing a setup for five teams

"Five teams build one customer portal. They want to release independently. How do you set up the build?"

Ask first how often they really need to release alone, and how much the parts share. Then compare three ways. One app in a monorepo with a package per team is the simplest: shared versions, one build, checks before the merge, and one release train that can run several times a day. Separate apps under different paths, `/billing` and `/support`, give full independence at the price of a page load between them and a shared menu that must be published as a package. Module Federation gives one smooth page with independent releases, but needs strict rules for shared libraries, contracts between the parts, fallbacks and good monitoring. I would start with the first, use separate paths where a natural border exists, and choose federation only when the release train is proven to be the problem.

### Exercise

A Vue app shows an empty page after deployment. The console says `Cannot access 'store' before initialization`. In development all is fine. The files `store.js` and `api.js` import each other. Explain the cause and a fix.

### Solution

The two modules form a circle. One of them must run first, while the other is not finished. In development the browser happens to load them in an order in which nothing is used too early. The bundler chose another order, so `api.js` reads `store` at its top level before that variable has a value. Break the circle: move the shared part into a third file, or pass the store to `api.js` with a function call at the start, `createApi(store)`.

### Exercise

Explain in at most five sentences to a product manager why the team wants two weeks for "changing the build tool", which brings no new feature.

### Solution

"Each developer waits about 40 seconds at the start and several seconds after every change, many times a day. The new tool reduces both to about a second, so changes and bug fixes reach customers sooner. We can do it step by step, and the app stays releasable all the time. After two weeks we can show you the waiting times before and after. The risk is small, because the old build stays available until the new one has proven itself." The answer names a cost, a benefit that can be measured, and a way back, and it uses no technical words.

### Key points

- Decide first in which phase an error happens, then remove caches, plugins and code.
- For production only errors, think of names, removed code, CSS order, environment, paths and circles.
- Linux distinguishes upper and lower case in file names, and most laptops do not.
- Performance answers begin with a measurement and end with a budget.
- For independent teams, start with the simplest structure that solves the real problem.

### Questions

Question: "Module not found" appears only on the build server. What do you check first?
Answer: The spelling with upper and lower case, because Linux distinguishes it and macOS and Windows usually do not. Then whether the package is really listed in package.json, and whether the server installs dev dependencies.

Question: How do you debug an error that exists only in the minified build?
Answer: I build locally with minifying off and source maps on, and run the preview. If the error stays, I can read it in my own source. If it disappears, the cause is related to renamed names or removed code, and I turn on the steps one by one.

Question: What does "Cannot access x before initialization" point to in a bundled app?
Answer: Most often to a circular import. A module uses a value at its top level, while the module that defines it has not finished. Move the shared code to a third module, or use the value later, inside a function.

Question: Explain the difference between how Vite and webpack work in development.
Answer: webpack builds the module graph and bundles it before it can show a page, and then updates the bundle. Vite starts at once, serves source files as native ES modules when the browser asks for them, and bundles only the dependencies in advance. So Vite's start time hardly depends on the size of the app, but a page with many modules causes many requests.

Question: Why does Vite not serve unbundled modules in production, too?
Answer: The browser would discover imports level by level, which means many requests one after another over a real network. A bundle also allows tree shaking, minifying across modules and good caching. On a developer's own machine requests are nearly free, so the trade is different.

Question: You must support a browser that is eight years old. What do you change?
Answer: I set the build target so that the syntax is translated, and add polyfills for missing functions, because the target does not add them. In Vite the legacy plugin builds a second set of files for such browsers and loads it only there. I also ask how many users this concerns, because everybody pays for the additional code if it is not separated.

Question: The chart library is in your main bundle although only /reports uses it. How can that be?
Answer: Something in the first page imports it statically, perhaps through a barrel file or a shared helper module. One static import anywhere on the start path is enough, even if /reports is loaded dynamically. The analyzer or the bundler's report of importers shows the chain, and I move or split the helper.

Question: What do you look at in a pull request that adds a plugin to the build?
Answer: Whether a built-in feature already does the job, how well the package is maintained, whether it transforms every file and slows the build, and whether it runs in development, production or both. It also runs with full rights in our build, so its origin matters.
