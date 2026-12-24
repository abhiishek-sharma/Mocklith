---
title: First builds with Vite
level: basic
---

## Why web apps have a build step
A browser understands HTML, CSS and JavaScript. You could write three files, open the page and be done. Yet almost every larger web app has a **build step**, a program that turns the files you write into other files for the browser. This lesson explains which problems it solves, because every option of Vite and webpack is an answer to one of them.

### Problem 1: names of packages

JavaScript files can load each other with `import`. In a browser the name must be an address, such as `./cart.js` or `https://example.com/cart.js`. Your code says something else:

```javascript
import { createRoot } from "react-dom/client";
```

This is a **bare name**. The browser stops with `Failed to resolve module specifier`, because it knows nothing about your folder `node_modules`. A tool must find the file behind the name.

### Problem 2: languages that browsers do not know

TypeScript, JSX, Sass and Vue files are comfortable for people, but no browser runs them. They must be translated. The translation of one language or version into another of the same kind is called **transpiling**. It can also turn new JavaScript into older JavaScript, if you must support old browsers.

### Problem 3: too many files

An app with 80 source files and 40 packages can consist of thousands of modules. If the browser loads them one by one, it finds out about each file only after reading the one that imports it. Such a chain of requests, each waiting for the last, is a **waterfall**. On a phone network each step takes a noticeable time, so the page would take many seconds.

A **bundler** starts at an entry file, follows each `import`, and builds a map of all modules and their connections, the **module graph**. Then it writes the content into a few files, called **chunks** or bundles.

```text
main.js ---> cart.js ---> money.js
   |
   +-------> menu.js ---> money.js

becomes:  assets/index-B7x2kQ.js
```

### Problem 4: size

What reaches the user should be small. The build does two things for this. **Minifying** removes spaces and comments and shortens inner names. **Tree shaking** leaves out exports that nobody imports. You can keep long names and good comments in the source and pay nothing for them.

### Problem 5: old copies in the browser

Browsers keep files to avoid loading them again. If `app.js` changes but keeps its name, some users see the old one. So the build puts a **hash** of the content into the name, `index-B7x2kQ.js`. A changed file gets a new name, and an unchanged one can be kept for a year.

### Development and production

You have two situations with opposite needs. While you write code, you want to see a change at once, with readable errors. For your users, you want small files, and the build may take a minute. So every tool has a **development server** and a **production build**, and they do not work in the same way. A bug that appears only in production often has its cause in this difference.

### Vite and webpack

**webpack** has been in wide use for more than ten years. It can do nearly everything, but you describe much of it yourself. **Vite** came later. It has good defaults for modern browsers and starts quickly. New projects usually choose Vite, or a framework that uses it or brings its own tool. Many existing companies run webpack, so you should be able to read both. The ideas are the same.

### When you need no build at all

A page with a little script needs none of this. A library for Node can often be published as plain JavaScript. A server in TypeScript needs translation, but no bundler. Each tool is one more thing that can break, so add it for a reason.

### Exercise

For each problem, name the part of a build that solves it: (a) a visitor sees last week's script, (b) `Unexpected token '<'` in a file with JSX, (c) the page makes 900 requests, (d) a chart library is in the bundle, although only one of its functions is used.

### Solution

(a) Hashes in file names, together with the right cache settings on the server. (b) Transpiling, because JSX is not JavaScript. (c) Bundling, which joins modules into few files. (d) Tree shaking, if the library is written in a way that allows it.

### Key points

- A bundler follows imports from an entry file and builds a module graph.
- The build resolves package names, translates languages, joins files, shrinks them and adds hashes to names.
- Development and production have different goals and work differently.
- The output folder is generated, so never edit or commit it.

### Questions

Question: Name two things a bundler does that a browser cannot do by itself.
Answer: It finds packages by their bare name in node_modules, and it translates languages such as TypeScript or JSX into JavaScript. It also joins many modules into few files, which avoids a long chain of requests.

Question: Browsers support import natively. Why do we still bundle for production?
Answer: Without bundling, the browser discovers each file only after it has read the file that imports it, so a deep graph leads to a waterfall of requests. Bundling also allows minifying across files, tree shaking and hashed names. For very small sites it may not be worth it.

Question: What is the purpose of the hash in a file name such as index-B7x2kQ.js?
Answer: It depends on the content. If the content changes, the name changes, so the browser must load the new file. If it does not change, the browser can keep its copy for a very long time without asking.

## A first Vite project, file by file
Vite is pronounced like "veet", the French word for fast. The quickest way to understand it is to create a project and look at every file. You need Node, which brings npm.

```bash
npm create vite@latest shop -- --template react-ts
cd shop
npm install
npm run dev
```

The first command downloads a small generator and runs it. The two hyphens pass the option to the generator. Other templates are `vanilla`, `vanilla-ts`, `vue-ts` and `svelte-ts`. The last command prints an address, usually `http://localhost:5173`. Open it, and leave the terminal running.

```text
shop/
  index.html
  package.json
  vite.config.ts
  tsconfig.json
  public/
  src/
    main.tsx
    App.tsx
    App.css
```

### index.html is the entry

In Vite, the HTML file stands in the root and is part of the source. Its script tag tells Vite where your code begins:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Shop</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`type="module"` turns on `import` in the browser. The path starts at the root of the project. No browser can run a `.tsx` file, but the development server translates it on the way. In the production build, Vite replaces this line with the hashed output file.

### The source and the configuration

`src/main.tsx` finds the empty `div` and draws the app into it. You change `App.tsx` and add your own files beside it. `vite.config.ts` is short:

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
```

The function `defineConfig` returns its argument unchanged. It exists so that the editor knows the options and completes them. The plugin adds support for JSX and keeps the state of React components while you edit.

### The three commands

| Script | Runs | Purpose |
|---|---|---|
| `npm run dev` | `vite` | development server with instant updates |
| `npm run build` | type check, then `vite build` | writes production files to `dist` |
| `npm run preview` | `vite preview` | serves `dist` on your machine |

After a build, `dist` looks like this:

```text
dist/
  index.html
  assets/
    index-B7x2kQ.js
    index-9fPzLm.css
```

These are plain files. You can put them on any web server. No Node is needed there, and Vite itself does not run in production.

> `vite preview` is for checking the result on your machine. It is not a production server. And do not open `dist/index.html` with a double click. The address then starts with `file://`, and browsers refuse to load modules from there.

### Types are removed, not checked

Vite removes TypeScript types from each file, because this is fast and needs no knowledge of other files. It does **not** check them. A page can run and build while the types are wrong. That is why the template's build script starts with the TypeScript compiler, and why you should run it in your automatic checks:

```json
{
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc --noEmit",
    "build": "npm run typecheck && vite build"
  }
}
```

The setting `isolatedModules` in `tsconfig.json` should stay on. It reports TypeScript features that need more than one file to translate.

### Exercise

Create a project with the template `vanilla`. Add a file `src/money.js` with a function `euros(cents)`, import it in `main.js` and show `euros(1250)` on the page. Run the build. How many JavaScript files are in `dist/assets`, and why?

### Solution

```javascript
// src/money.js
export function euros(cents) {
  return `${(cents / 100).toFixed(2)} EUR`;
}
```

```javascript
// src/main.js
import { euros } from "./money.js";

document.querySelector("#app").textContent = euros(1250);
```

There is one JavaScript file. The bundler followed the import from `main.js` and joined both modules. In the browser's network view of the development server you still see two separate files.

### Key points

- In Vite, `index.html` is the entry and names your first script.
- `vite` serves during development, and `vite build` writes static files to `dist`.
- Vite strips types and does not check them, so run `tsc --noEmit` as well.
- `vite preview` is only a local check of the build.

### Questions

Question: The Vite build succeeds, but your editor shows a type error. How is this possible, and what do you add to the build?
Answer: Vite only removes the types, so that it can work file by file. It does not check them. Run the TypeScript compiler without output as its own step before the build, for example tsc --noEmit.

Question: Does a server need Node to serve a Vite app in production?
Answer: No. The build produces static HTML, CSS and JavaScript files that any web server can deliver. Node is needed only for building, or if you also run server side rendering.

Question: Why is index.html in the root of a Vite project and not in the public folder?
Answer: It is part of the source. Vite reads the script tags in it to find the entry points and rewrites the paths in the build. Files in the public folder are copied without any processing.

## How the development server works
You start the server of a large webpack project and wait half a minute. A Vite project of the same size answers in about a second. The reason is not only a faster language inside the tool. It is another plan. Knowing this plan helps you to explain why something works in development and not in the build.

### Serve files, do not bundle them

A classic development server builds the whole graph first and then shows a page. The waiting time grows with the app. Vite starts the server at once and does nothing until the browser asks.

1. The browser loads `index.html` and finds the script `/src/main.tsx`.
2. It asks for this file. Vite reads it, translates it to JavaScript and answers.
3. The browser finds the imports in the answer and asks for those files.
4. Vite translates only what is requested. Pages that you never open cost nothing.

So the browser itself follows the graph, with **native ES modules**. Open the network view of your browser, and you see one request per source file.

Vite changes the import lines on the way. `import { useState } from "react"` becomes something like this:

```javascript
import { useState } from "/node_modules/.vite/deps/react.js?v=4f1c2a90";
```

The bare name is now an address that the browser can load.

### Preparing the dependencies

Packages get a special treatment, for two reasons. Many are still written as CommonJS, which a browser cannot load. And some consist of hundreds of small files, which would mean hundreds of requests. So before the first page, Vite bundles each dependency into one ES module and stores it in `node_modules/.vite`. This step is called **dependency pre-bundling**. It is repeated only when the lock file or the related settings change. The `?v=` part lets the browser keep these files until then.

If Vite discovers a new dependency while you browse, it prepares it and reloads the page once. If the stored files are ever wrong, for example after you edited something inside `node_modules`, start with `vite --force`.

### Replacing a module without a reload

You change a color deep inside a form that is half filled in. A full reload would lose the input. **Hot module replacement**, short HMR, avoids it.

1. Vite sees that the file has changed and tells the browser over a WebSocket, a connection that stays open.
2. The browser loads the new version of that one module.
3. The module, or one that imports it, must say that it can handle the change. If nobody does, the page reloads.

Styles always support this. For components, the framework plugin adds the code, so React and Vue parts are replaced while their state stays. In plain JavaScript you can do it yourself:

```javascript
let timer = setInterval(() => console.log("tick"), 1000);

if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => clearInterval(timer));
}
```

`accept` says that this module can be replaced on its own. `dispose` cleans up the old version. Without it, each save would start one more timer. In production, `import.meta.hot` is missing and the block is removed.

A file that exports both a component and something else, such as a constant, often cannot be updated in place. If your React page reloads fully on each save, look for this first.

### The production build is different

For production, Vite bundles everything, for the reasons of the first lesson. The bundler inside is called Rolldown in current versions, and Rollup in older ones. So the two modes differ in several ways:

| Point | Development | Production |
|---|---|---|
| Modules | one request each | joined into chunks |
| Order of CSS | as the modules load | as the bundler sorts it |
| Unused code | present | removed |
| Names | readable | shortened |
| Unused broken files | not noticed | not noticed, unless imported |

Therefore, always test the build before a release, with `vite build` and `vite preview`, and let your browser tests run against it.

### Exercise

You edit a file inside `node_modules/chart-lib` to test an idea, save and reload the page. Nothing changes. Explain why, and what you can do.

### Solution

The page does not load that file. It loads the prepared copy in `node_modules/.vite`, which was made before your edit and is refreshed only when the lock file or the settings change. Start the server with `vite --force` to prepare it again. For a lasting change use a patch tool or a fork, because the next install removes your edit.

### Key points

- In development, Vite serves source files as native ES modules and translates them on request.
- Dependencies are bundled once, in advance, into `node_modules/.vite`.
- HMR replaces one module and keeps the state, if some module accepts the change.
- Production uses a real bundle, so test the build as well.

### Questions

Question: Why does the Vite development server start quickly even in a large project?
Answer: It does not bundle your source before it starts. It serves modules when the browser asks for them and translates only those. The dependencies are prepared once and stored, so later starts reuse them.

Question: Why does Vite pre-bundle dependencies?
Answer: Many packages use CommonJS, which browsers cannot load, so they are converted to ES modules. And packages with hundreds of small files are joined into one, which saves hundreds of requests. The result is cached until the lock file or the configuration changes.

Question: You save a file and the whole page reloads instead of updating in place. What are possible reasons?
Answer: No module on the way up accepts the change. For example, the file is plain JavaScript that a non-component module imports, or a component file also exports other values. Changes to index.html or to the configuration also need more than a replacement.

Question: Something works in development and fails after the build. Which differences do you think of?
Answer: Production bundles and minifies the code, removes unused code, may order CSS in another way, and uses other environment values and paths. I would run the build with preview locally, turn on source maps, and check first for code that depends on function names, on side effects or on the base path.

## Styles, images and other files
In a bundled project you import more than JavaScript. A component can import its styles and its pictures, and the build takes care of names and paths. This looks strange at first, because no browser can import a picture. The tool replaces each such import with something useful.

### Styles

```javascript
import "./button.css";
```

In development, Vite adds the rules to the page through a `style` tag. In the build, it collects the styles into CSS files and links them. The rules are global: a class `.title` in one file changes every element with that class on the page.

To avoid clashes, name the file with `.module.css`. This is a **CSS module**:

```css
/* price.module.css */
.box {
  padding: 8px;
}

.box.sale {
  color: crimson;
}
```

```javascript
import styles from "./price.module.css";

const box = document.createElement("div");
box.className = `${styles.box} ${styles.sale}`;
```

The build renames the classes to something unique, such as `_box_1x9ab_2`, and `styles` is an object that gives you the real names. Two components can both have a class `box` without touching each other.

For Sass, install the compiler with `npm install -D sass-embedded` and import a `.scss` file. No further setup is needed. If a `postcss.config.js` exists, Vite also runs its CSS plugins.

### Images and fonts

```javascript
import logoUrl from "./logo.svg";

document.querySelector("img").src = logoUrl;
```

The import gives you an address as text. In the build this is a hashed file such as `/assets/logo-C1dQ9z.svg`. Small files, below 4 KiB by default, become a **data URL** instead, which means that the content itself stands in the text and saves a request. Paths in CSS, as in `url("./bg.png")`, are handled in the same way.

A suffix changes what you get:

| Import | Result |
|---|---|
| `./logo.svg` | address of the file, or a data URL |
| `./logo.svg?url` | always asks for the address |
| `./terms.txt?raw` | the content as text |
| `./worker.js?worker` | a class that starts a web worker |

### The public folder

Files in `public` are copied to the output without change. You refer to them from the root, so `public/robots.txt` is `/robots.txt`. Use it for files that must keep an exact name, such as `robots.txt` or a file that proves your ownership of a domain. Everything else is better imported, because then you get a hash in the name, and the build fails if the file is missing. A wrong path to a public file shows up only as a 404 at the user.

### Many files at once

Sometimes you want all files of a folder, for example every article:

```javascript
const pages = import.meta.glob("./articles/*.md", {
  query: "?raw",
  import: "default",
});
const text = await pages["./articles/returns.md"]();
```

`import.meta.glob` is a Vite feature. It is replaced during the build by a normal list of imports. By default each entry is a function that loads the file when you call it. With `eager: true` all files are loaded at once. The pattern must be plain text in the source, because the build has to understand it without running your code.

### A frequent mistake: paths built from pieces

```javascript
const icon = `/src/icons/${name}.svg`;
image.src = icon;
```

This works in development, because the server delivers the folder `src`. In the build it breaks. The bundler sees no import, so it copies no file. Use an import, a glob, or this form, which Vite understands if only a part of the file name is variable:

```javascript
const icon = new URL(`./icons/${name}.svg`, import.meta.url).href;
```

### Exercise

A page shows a flag for each country code. The files are `src/flags/de.svg`, `src/flags/in.svg` and so on. After the build all flags are missing. The code sets `img.src = "/src/flags/" + code + ".svg"`. Write a version that works in the build.

### Solution

```javascript
const flags = import.meta.glob("./flags/*.svg", {
  eager: true,
  import: "default",
});

export function flagUrl(code) {
  return flags[`./flags/${code}.svg`];
}
```

The glob tells the build which files exist, so they are copied with hashed names. With `eager`, the object holds the final addresses at once. For an unknown code you get `undefined`, so handle this case.

### Key points

- An imported stylesheet is global, unless its name ends in `.module.css`.
- An imported image gives you its final address, and small files become data URLs.
- `public` is for files that need a fixed name.
- The build copies only files that it can see in an import, a glob or a `new URL` with `import.meta.url`.

### Questions

Question: Images appear in development but are missing after the build. What is the usual cause?
Answer: The path is put together as text, so the bundler sees no import and does not copy the file. The development server delivers the source folder, which hides the mistake. Import the image, or use import.meta.glob or new URL with import.meta.url.

Question: When do you use the public folder instead of an import?
Answer: When the file must keep its exact name and place, such as robots.txt, or when something outside the bundle refers to it. Imported files get a hash for long caching and a missing file stops the build, so an import is the better default.

Question: What problem do CSS modules solve?
Answer: Normal CSS is global, so two components with the same class name affect each other. A CSS module gives each class a unique generated name, and you use it through an imported object. The styles then stay with their component.
