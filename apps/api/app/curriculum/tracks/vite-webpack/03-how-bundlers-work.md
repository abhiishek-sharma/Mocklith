---
title: How bundlers work inside
level: advanced
---

## Building a small bundler yourself
A bundler seems like magic until you write one. The core needs about forty lines: find the imports, visit each file once, wrap the modules, and add a small loader. After this lesson you can read the output of webpack without fear, and you can answer the interview question "what does a bundler do?" with details.

### Step 1: the graph

Real tools read files from the disk and parse them into a tree of their grammar, an **abstract syntax tree**. To keep the example short, the files here are texts in an object, and a pattern finds the imports.

```javascript
const files = {
  "/main.js": `import { total } from "./cart.js";
console.log("total", total([200, 950]));`,
  "/cart.js": `import { add } from "./add.js";
export const total = (list) => list.reduce(add, 0);`,
  "/add.js": `export const add = (a, b) => a + b;`,
};
const IMPORT = /import \{ (.+?) \} from "\.(\/.+?)";/g;

function buildGraph(entry) {
  const graph = new Map();
  const queue = [entry];
  for (const id of queue) {
    if (graph.has(id)) continue;
    const imports = [...files[id].matchAll(IMPORT)].map((m) => m[2]);
    graph.set(id, imports);
    queue.push(...imports);
  }
  return graph;
}

for (const [id, imports] of buildGraph("/main.js")) {
  console.log(id, "->", imports.join(", ") || "nothing");
}
```

Output:
```text
/main.js -> /cart.js
/cart.js -> /add.js
/add.js -> nothing
```

The queue grows while the loop runs. The check `graph.has(id)` does two jobs. A module that is imported twice is read only once, and two modules that import each other do not lead to an endless loop.

### Step 2: put the modules into one file

Two modules may use the same inner name, such as `add`. If you simply join the texts, the names clash. So each module becomes a function with its own scope. Its imports become calls of a function `load`, and its exports are put into an object.

```javascript
const files = {
  "/main.js": `import { total } from "./cart.js";
console.log("total", total([200, 950]));`,
  "/cart.js": `const tax = 1.2;
export const total = (l) => l.reduce((a, b) => a + b, 0) * tax;`,
};
const IMPORT = /import \{ (.+?) \} from "\.(\/.+?)";/g;
const EXPORT = /export const (\w+)/g;

function wrap(id) {
  const names = [...files[id].matchAll(EXPORT)].map((m) => m[1]);
  const code = files[id]
    .replace(IMPORT, 'const { $1 } = load("$2");')
    .replace(EXPORT, "const $1");
  return `"${id}"(load, exports) {
${code}
Object.assign(exports, { ${names} });
}`;
}

const runtime = `const cache = {};
function load(id) {
  if (!cache[id]) {
    cache[id] = {};
    modules[id](load, cache[id]);
  }
  return cache[id];
}
load("/main.js");`;
const modules = Object.keys(files).map(wrap).join(",\n");
const output = `const modules = {\n${modules}\n};\n${runtime}`;
new Function(output)();
console.log(output.split("\n").slice(1, 5).join("\n"));
```

Output:
```text
total 1380
"/main.js"(load, exports) {
const { total } = load("/cart.js");
console.log("total", total([200, 950]));
Object.assign(exports, {  });
```

The first line comes from running the bundle. The rest is a part of the generated text.

The small function `load` is called the **runtime**. webpack has the same thing under the name `__webpack_require__`. Each module runs once, on its first use, and its exports are stored. The empty object goes into `cache` **before** the module runs. So with a circular import, the second module gets an object that is not yet complete, instead of an endless loop. This explains why values are sometimes `undefined` in circular imports.

### Step 3: what real tools add

- **Resolving.** Find the file for `./cart`, for a folder, or for a package with its `exports` field.
- **Scope hoisting.** Wrapping costs size and speed. Rollup, Rolldown, esbuild, and webpack in production mode put ES modules into one shared scope and rename clashing names. The text becomes shorter and the browser can optimize it better.
- **Live bindings.** In real ES modules, an import sees later changes of the exported variable. A copy, as in our `const { total } = ...`, does not. Real bundlers keep the connection.
- **Chunks.** A dynamic `import()` starts a new file, which the runtime loads when it is needed.
- **Source maps, minifying and caching** of each step.

### Why some bundlers are faster

webpack and Rollup are written in JavaScript. esbuild is written in Go, and Rolldown and SWC in Rust. Compiled languages with threads work on many files at the same time, and they pass one syntax tree through all steps instead of printing and parsing the code again between plugins. A single JavaScript plugin that touches every file can take away much of this advantage.

### Exercise

In step 1, `/add.js` gets a new first line that imports something from `/main.js`. Does `buildGraph` end, and what does it return? Then explain what happens in step 2 if `/add.js` uses the import at once, while it loads.

### Solution

It ends. When `/main.js` comes up again, `graph.has` is true and it is skipped. The graph has the same three modules, and `/add.js` now lists `/main.js`. At run time, `load("/main.js")` was called first, so an empty object is in the cache. `/add.js` gets this object while the main module has not yet finished, so the value is `undefined`. If it uses the value only later, inside a function, a real bundler with live bindings gives the right result.

### Key points

- A bundler visits each module once and stores the graph.
- Modules are wrapped in functions or placed in a shared scope with renamed names.
- A small runtime runs each module once and caches its exports.
- Circular imports work, but values can be undefined while modules are still loading.

### Questions

Question: What does a bundler do, step by step?
Answer: It starts at the entry, parses the file and collects its imports. It resolves each import to a file, transforms the file and repeats this until the graph is complete. Then it decides which modules go into which chunk, removes unused exports, and writes code that connects the modules, with minified output, hashes and source maps.

Question: What is __webpack_require__?
Answer: It is the small loader function that webpack puts into the output. It receives the id of a module, runs the module's function on the first call, stores the exports in a cache, and returns them. Later calls return the stored object.

Question: What is scope hoisting, and why is it useful?
Answer: Instead of wrapping every module in its own function, the bundler puts modules into one scope and renames names that clash. The output gets smaller, there are fewer function calls at the start, and the minifier can remove more. It needs ES modules, because their imports and exports are fixed.

## Tree shaking and side effects
You import one function from a library with two hundred. Should your users download all of them? **Tree shaking** removes exports that nobody uses. It works well under certain conditions and fails silently when they are not met. So a developer must know the conditions.

### Why ES modules make it possible

The bundler must decide what is unused without running your code. ES modules allow this. `import` and `export` stand at the top level, their names are fixed, and they cannot depend on a condition. In CommonJS, exports are created while the program runs:

```javascript
const name = Math.random() > 0.5 ? "sum" : "total";
module.exports[name] = () => 1;
```

No tool can know which exports exist here. Bundlers do understand simple CommonJS patterns, but often they must keep the whole module. So prefer libraries that ship ES modules.

### Two questions for each piece of code

1. Is an export used by anyone? If not, the bundler does not export it.
2. Does the code do anything besides defining it? This is a **side effect**: writing to a global variable, adding a method to `Array.prototype`, printing, loading a stylesheet.

An unused function has no side effect and can go. A call at the top level is different:

```javascript
export const small = (list) => list.length < 10;

export const table = buildTable();

const registry = createRegistry();
registry.add("price");
```

`buildTable()` might change something, so the tool keeps the call, even if nobody uses `table`. You can help with a comment. `/* @__PURE__ */` in front of a call says that the call can be removed if its result is not used:

```javascript
export const table = /* @__PURE__ */ buildTable();
```

Many compilers write such comments for you, for example around React components.

### The sideEffects field

Even if no export of a module is used, the module may have to run for its side effects. To drop a whole module, the bundler needs a promise. The author of a package gives it in `package.json`:

```json
{
  "name": "@example/ui",
  "type": "module",
  "exports": "./dist/index.js",
  "sideEffects": ["**/*.css", "./dist/register.js"]
}
```

`false` means that no file has side effects. A list names the exceptions. This field has the largest effect of all, because it allows whole files and their own imports to disappear. If it is wrong, code is missing. The classic case is a component library with `"sideEffects": false` that imports its styles in JavaScript. The import of a CSS file has no used export, so the styles vanish in the production build.

### Barrel files

A **barrel** is an index file that only passes on other modules:

```javascript
export * from "./button.js";
export * from "./chart.js";
export * from "./date-picker.js";
```

It is comfortable: one address for everything. But an import of `Button` makes the bundler look at every module behind it. If all of them are free of side effects, and the tool knows it, the result is the same. If one is not, it comes along. In Vite's development server nothing is removed, so the browser loads **all** files behind the barrel, which can mean a thousand requests. For your own code, import directly from the file.

### How to see whether it works

Do not trust it, test it. Build a small file that imports one function, and look at the size:

```javascript
// probe.js
import { formatPrice } from "@example/ui";
console.log(formatPrice(5));
```

If the output is large, find out what is inside with a bundle analyzer. In the output of webpack in development mode you also find comments such as `unused harmony export small`, which show what it recognized. Removing the code itself is then the job of the minifier.

Methods of a class are normally not removed, because `object[name]()` could call any of them. A library with one large class can therefore not be shaken. Libraries with many separate functions can.

### Exercise

After you switch to a new version of your own library `@example/ui`, the bundle of every app grows by 300 KB, although the apps use only two buttons. The new version has a file `charts.js` with the line `window.chartTheme = createTheme();`, and the index file exports everything. Explain and repair it.

### Solution

The line has a side effect, because it changes a global object, so `charts.js` must run in every app that imports the index, together with the chart library that it imports. Move the line into a function `setupCharts()` that apps with charts call. Then declare `"sideEffects"` in the package, with only the CSS files in the list. In addition, offer the charts under their own path, such as `@example/ui/charts`, so that apps without charts never touch them.

### Key points

- Tree shaking needs ES modules, because their exports are known without running the code.
- Code with side effects is kept, even if its result is unused.
- `sideEffects` in package.json allows whole files to be dropped, and a wrong value removes needed code.
- Barrel files are convenient, but they slow down development and can enlarge the bundle.

### Questions

Question: Why does tree shaking work better with ES modules than with CommonJS?
Answer: Imports and exports of ES modules are fixed in the source and cannot depend on conditions, so the bundler knows what is used without running anything. CommonJS builds its exports at run time, so the tool can often not prove that something is unused.

Question: A package marks itself as free of side effects, and its styles vanish in the production build. Why?
Answer: A CSS import has no export that anyone uses. Its only purpose is its effect on the page. The package told the bundler that no such effect exists, so the import was removed. List the CSS files as an exception in the sideEffects field.

Question: What does the comment /* @__PURE__ */ do?
Answer: It tells the bundler or minifier that the following call has no side effects. If the result is unused, the call can be removed. Without it, the tool must keep the call, because it cannot know what the function does.

Question: How would you check that importing one function does not pull in the whole library?
Answer: I build a tiny entry file with only this import and look at the output size, or open a bundle analyzer. If too much is included, I check whether the library ships ES modules, whether it has a sideEffects field, and whether a deeper import path exists.

## Code splitting and long term caching
One bundle for everything makes each visitor download the admin area, the chart library and the checkout, just to read the first page. **Code splitting** cuts the output into chunks and loads each when it is needed. **Caching** then makes sure that a returning visitor loads only what has changed.

### Dynamic import

`import()` as a function loads a module at run time and returns a promise. A bundler sees it and puts that module, with everything that only it needs, into a chunk of its own.

```javascript
const routes = {
  "/": () => import("./pages/home.js"),
  "/reports": () => import("./pages/reports.js"),
};

export async function open(path) {
  const page = await routes[path]();
  page.render(document.querySelector("#app"));
}
```

Splitting by page is the usual first step, because users expect a short wait when they change the page. Frameworks have a form of their own, such as `lazy` in React. Next come large parts that few people open: an editor, a map, an export to PDF.

Do not split everything. Each chunk costs a request, and compression works less well on small files. The worst case is a chunk that imports another chunk, which imports a third. Vite helps by adding hints to the page, so that the browser loads known sub-chunks at the same time.

### Shared code

If two pages need the same library, a bundler puts it into a common chunk, instead of twice. You can influence the grouping:

```typescript
// vite.config.ts, Vite 8 and later
build: {
  rolldownOptions: {
    output: {
      codeSplitting: {
        groups: [{ name: "vendor", test: /node_modules\/(react|react-dom)/ }],
      },
    },
  },
}
```

```javascript
// webpack.config.js
optimization: {
  splitChunks: { chunks: "all" },
  runtimeChunk: "single",
}
```

A **vendor chunk** holds packages that change rarely. Its name stays the same over many releases, so visitors keep it. Do not put all of `node_modules` into one vendor chunk. Then every update of any package makes the whole file new, and the first page loads libraries that only the admin area needs.

`runtimeChunk` moves webpack's small loader with its list of chunk names to a separate file. Otherwise this list stands in the main file, and a change in any chunk also changes the main file.

### Cache headers

Hashed names allow the simplest and strongest caching rule:

| File | Header | Reason |
|---|---|---|
| `/assets/*` with a hash | `Cache-Control: public, max-age=31536000, immutable` | the content behind this name never changes |
| `index.html` | `Cache-Control: no-cache` | it holds the current names, so the browser must ask each time |

`no-cache` does not mean "do not store". It means "ask the server before you use it". If nothing changed, the server answers with a short 304. Many deployment problems come from an `index.html` that is cached for an hour.

### The failure after a release

A user has your app open since morning. At noon you release. The new build has other chunk names, and the old files are gone. The user clicks "Reports", the old page asks for `reports-A1b2.js`, and gets a 404. The import fails with `Failed to fetch dynamically imported module`. Do two things:

1. Keep the files of older releases on the server for some days. Copy new files next to the old ones, and upload `index.html` last.
2. Handle the error. In Vite, an event tells you about it:

```javascript
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  window.location.reload();
});
```

Protect this against an endless loop, for example by reloading only once per minute, because a network problem looks the same.

### Loading ahead

A split page waits after the click. You can load a chunk earlier, when the user is likely to need it: when the mouse is over the link, or when the browser is idle. Call the same `import()` and ignore the result. The second call gets the stored module.

### Exercise

An app has one bundle of 900 KB: 150 KB React, 350 KB chart library (only on `/reports`), 250 KB editor (only on `/edit`), and 150 KB own code. Propose a split and say what a visitor of `/` loads before and after.

### Solution

Load `/reports` and `/edit` with dynamic imports. The chart library and the editor then move into chunks of these pages by themselves. Put React into a vendor chunk, because it changes rarely. A visitor of `/` loads 900 KB before, and afterwards about 300 KB: React and your own code, minus the part that belongs to the two pages. After a release that changes only your code, a returning visitor loads 150 KB or less.

### Key points

- A dynamic `import()` creates a chunk, and splitting by page is the best first step.
- Hashed files can be cached for a year, and `index.html` must be checked every time.
- Keep old chunks for a while and handle failed imports, because open tabs still ask for them.
- One huge vendor chunk destroys the benefit of caching.

### Questions

Question: After each release, some users with an open tab get errors when they move to another page. What is the cause?
Answer: Their old page refers to chunk files with old hashes in the name, and the release removed them. Keep old files on the server for some days, upload index.html last, and reload the page once when loading a chunk fails.

Question: Which cache headers do you set for a bundled app?
Answer: Files with a hash get a long max-age and immutable, because the name changes with the content. index.html gets no-cache, so the browser asks each time and sees the new names at once.

Question: Can there be too much code splitting?
Answer: Yes. Many small chunks mean many requests, weaker compression and chains in which one chunk only reveals the next. I split by page and for large optional parts, then measure with a slow network profile.

Question: Why is a separate runtime chunk useful in webpack?
Answer: The runtime contains the mapping of chunk ids to hashed file names. If it is part of the main or vendor file, a change in any chunk changes that file too. In a file of its own, only this tiny file and the really changed chunks get new names.

## Writing plugins and loaders
Sooner or later a project needs something that no package offers: a file format of your own, a check for forbidden imports, a list of all pages. Both tools let you add it with little code. Writing one also shows you in which phases a build runs.

### A webpack loader

A loader is a function. It receives the source text and returns JavaScript. This one turns a simple price list into a module:

```javascript
// price-loader.cjs
module.exports = function priceLoader(source) {
  const prices = {};
  for (const line of source.trim().split("\n")) {
    const [name, cents] = line.split(":");
    prices[name.trim()] = Number(cents);
  }
  return `export default ${JSON.stringify(prices)};`;
};
```

```javascript
const rule = { test: /\.prices$/, use: "./price-loader.cjs" };
```

`this` inside the function holds the loader's tools, so do not write it as an arrow function. `this.getOptions()` reads options from the rule, `this.async()` allows a later answer, and `this.addDependency(file)` tells webpack to watch another file. If you read a second file and forget this call, a change in it does not start a new build.

### Vite plugins and their hooks

A Vite plugin is an object with a name and some functions called **hooks**. The three central ones come from Rollup:

1. `resolveId(source, importer)`: which file is meant by this name?
2. `load(id)`: what is its content?
3. `transform(code, id)`: change the content.

For each module, the tool asks every plugin in order. In the first two hooks, the first plugin that returns something wins. In `transform`, the output of one plugin is the input of the next. This small model shows the rules:

```javascript
function pagesPlugin(pages) {
  return {
    name: "pages",
    resolveId: (source) => (source === "virtual:pages" ? "\0pages" : null),
    load: (id) =>
      id === "\0pages" ? `export default ${JSON.stringify(pages)};` : null,
  };
}
const shout = {
  name: "shout",
  transform: (code) => code.replaceAll("home", "HOME"),
};

function run(plugins, source) {
  const first = (hook, value) => {
    for (const plugin of plugins) {
      const result = plugin[hook]?.(value);
      if (result != null) return result;
    }
    return null;
  };
  const id = first("resolveId", source);
  let code = first("load", id);
  for (const plugin of plugins) code = plugin.transform?.(code, id) ?? code;
  return code;
}

console.log(run([pagesPlugin(["home", "orders"]), shout], "virtual:pages"));
```

Output:
```text
export default ["HOME","orders"];
```

`virtual:pages` is a **virtual module**. It exists in no file, and the plugin invents its content. By convention the inner id starts with the character `\0`, so that other plugins leave it alone.

In a real project you use the same plugin object without the function `run`:

```javascript
export default { plugins: [pagesPlugin(["home", "orders"])] };
```

```javascript
import pages from "virtual:pages";
```

### Vite's own hooks

- `config` and `configResolved` change or read the settings.
- `configureServer(server)` adds request handlers to the development server.
- `transformIndexHtml(html)` changes the page.
- `handleHotUpdate(context)` decides what happens when a file changes.

Two fields control when a plugin acts. `apply: "build"` or `"serve"` limits it to one mode. `enforce: "pre"` or `"post"` moves it before or after the others.

### webpack plugins

A webpack plugin is a class with a method `apply(compiler)`. The compiler offers many hooks, and you attach a function to each with `tap`:

```javascript
class SizeReport {
  apply(compiler) {
    compiler.hooks.done.tap("SizeReport", (stats) => {
      for (const { name, size } of stats.toJson({ assets: true }).assets) {
        console.log(name, Math.round(size / 1024), "KB");
      }
    });
  }
}
```

The **compiler** lives as long as webpack runs. A **compilation** is one single build, and in watch mode a new one is made for each change. Interviewers like this pair of words.

### Keep them fast

A `transform` hook is called for each module, also for packages. Leave early: check the file name first, and return `null` if it is not your file. Parsing every file a second time is the usual reason why one plugin makes a build twice as slow. If you change the code, return a source map too, or the debugger shows wrong lines.

### Exercise

Write a Vite plugin `noConsole` that works only in the build and stops it with an error if a file in `src` contains `console.log(`. The hook can call `this.error(message)`.

### Solution

```javascript
export function noConsole() {
  return {
    name: "no-console",
    apply: "build",
    transform(code, id) {
      if (!id.includes("/src/")) return null;
      if (code.includes("console.log(")) {
        this.error(`console.log found in ${id}`);
      }
      return null;
    },
  };
}
```

`return null` means "no change". The method needs `this`, so it is not an arrow function. A lint rule is the better place for such a check in daily work, because it reports the line while you type and does not react to the text inside a string.

### Key points

- A loader is a function from source text to JavaScript.
- `resolveId` and `load` stop at the first answer, and `transform` runs through all plugins.
- A virtual module has no file, and a plugin supplies its content.
- Check the file name first in `transform`, because it runs for every module.

### Questions

Question: What are the main hooks of a Vite or Rollup plugin?
Answer: resolveId turns an import name into an id, load returns the content for an id, and transform changes the content. The first two stop at the first plugin that answers, while transform passes its result on to the next plugin. Vite adds hooks for the configuration, the development server and HTML.

Question: What is a virtual module, and when is it useful?
Answer: It is an import that has no file. A plugin recognizes the name and creates the content during the build. It is useful for generated data such as a list of routes, build information or settings, without writing temporary files into the project.

Question: What is the difference between the compiler and a compilation in webpack?
Answer: The compiler is created once and holds the configuration for the whole run. A compilation is one pass that builds the modules and assets. In watch mode there are many compilations for one compiler, so state that belongs to one build must not be kept on the plugin.
