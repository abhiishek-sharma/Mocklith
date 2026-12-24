---
title: Vite and webpack
group: tools
summary: Turn source files into a fast web app, in development and in production.
aliases: Vite, webpack, module bundler, frontend build tools
---

# Basic

## Why web apps have a build step
Browsers understand HTML, CSS and JavaScript, but they do not run TypeScript or JSX, and they cannot find a package by a bare name such as `react` on their own. A bundler starts at an entry file, follows each `import` and builds a graph of all files. It converts what the browser cannot read, joins modules into fewer files, removes what is not used and makes the result small. Without this, a page might load hundreds of files one after another. The output folder, often `dist`, is generated. Never edit it by hand and do not commit it, because the next build replaces it.

```bash
npm create vite@latest shop -- --template react-ts
cd shop
npm install
npm run dev       # development server
npm run build     # writes the production files to dist
npm run preview   # serves dist on your computer to check it
```

Question: Name two things a bundler does that a browser cannot do by itself.
Answer: It converts languages such as TypeScript or JSX into JavaScript, and it finds packages by name and joins many modules into a few small files. The browser would refuse the first and would need many slow requests without the second.

## Why the Vite dev server starts quickly
webpack normally builds the whole graph before the dev server shows a page, so start time grows with the app. Vite takes another way in development. It serves your source files as native ES modules, and the browser asks for each one when it needs it. Vite converts only the files that are requested. Packages from `node_modules` change rarely, so it prepares them once and stores the result. When you save a file, hot module replacement sends only the changed module and often keeps the page's state. One trap: Vite removes TypeScript types but does not check them. An app can run and build with type errors, so run `tsc --noEmit` as a separate step.

```json
{
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc --noEmit",
    "build": "npm run typecheck && vite build"
  }
}
```

Question: The Vite build succeeds, but your editor shows a type error. How is this possible, and what do you add to the build?
Answer: Vite only strips the types so it can work file by file, and it does not check them. Run the TypeScript compiler without output as its own step before the build.

# Intermediate

## Loaders and plugins in webpack
webpack understands only JavaScript and JSON by default. A loader teaches it another file type: `css-loader` turns CSS into a module, and `style-loader` puts it into the page. When a rule lists several loaders, they run from the last to the first, which surprises many people. A plugin works on the build as a whole. It can write an HTML file, copy assets or define constants. So a loader changes one file and a plugin changes the result. The `mode` setting matters as well: `production` makes the output small and removes unused code, while `development` favors speed and readable output. Vite has the common cases built in and uses plugins for the rest.

```javascript
// webpack.config.js
const HtmlWebpackPlugin = require("html-webpack-plugin");

module.exports = {
  mode: "production",
  entry: "./src/index.js",
  module: {
    rules: [{ test: /\.css$/, use: ["style-loader", "css-loader"] }],
  },
  plugins: [new HtmlWebpackPlugin({ template: "./src/index.html" })],
};
```

Question: What is the difference between a loader and a plugin, and in which order do the two CSS loaders run?
Answer: A loader converts single files as they are imported, while a plugin acts on the whole build. Loaders run from last to first, so css-loader reads the CSS and then style-loader puts it into the page.

## Environment variables end up in the browser
A frontend has no environment of its own when it runs. It is only files in a visitor's browser. When a bundler offers environment variables, it writes their values into the code during the build. Two things follow. First, everything you expose this way is public. Vite passes on only names that start with `VITE_`, to stop you from leaking others by accident, but the prefix does not make a value safe. A secret key belongs on a server, which makes the call for the browser. Second, the value is fixed at build time. If you want one build for the test system and for production, load a small settings file when the app starts instead.

```typescript
// .env.production contains: VITE_API_URL=https://api.example.com
const response = await fetch(`${import.meta.env.VITE_API_URL}/orders`);

console.log(import.meta.env.MODE); // "production" in a production build
```

Question: Why can you not hide a secret key in a frontend environment variable?
Answer: The build copies the value into the JavaScript files, and every visitor can download and read those. Keep the key on a server and let the browser call that server.

# Advanced

## Code splitting and long term caching
One large bundle makes each visitor download code for pages they never open. A dynamic `import()` tells the bundler to put that module and its own dependencies into a separate file, called a chunk, which is loaded on demand. Splitting by route is the usual first step. Too many small chunks are bad as well, because one may only reveal the next, and the requests follow one after another.

File names contain a hash of the content, so browsers may keep them for a year. A changed file gets a new name. `index.html` has no hash, so it must not be stored for long, since it points to the current names. A typical failure happens right after a release. A user with an open tab clicks a link, and the old page asks for a chunk that no longer exists on the server. Keep the files of earlier releases for a while, and reload the page when a dynamic import fails.

```javascript
const routes = {
  "/": () => import("./pages/home.js"),
  "/reports": () => import("./pages/reports.js"), // its own chunk
};

export async function open(path) {
  try {
    const page = await routes[path]();
    page.render();
  } catch {
    location.assign(path); // the chunk may be from an older release
  }
}
```

Question: After each release, some users with an open tab get errors when they move to another page. What is the cause?
Answer: Their old page refers to chunk files whose names contain old hashes, and the release removed them. Keep old files on the server for a while and reload the page when loading a chunk fails.

## Tree shaking and why it fails
Tree shaking removes exports that nobody imports. It relies on ES modules, because their imports and exports are fixed and can be read without running the code. CommonJS modules build their exports while running, so a bundler often has to keep all of them. The second condition is side effects. If a module does something when it is loaded, such as changing a global object, removing it could change the program. A package can state in `package.json` that it has no side effects with `"sideEffects": false`. If it also imports CSS files, list them there, or the bundler may drop the styles from production.

When a bundle is too big, measure before you change anything. A bundle analyzer shows what takes up space. Typical finds are a whole library imported for one function, two versions of the same package, or an index file that pulls in everything. Check the compressed size and the time to run the code on a slow phone, not only the raw file size.

```json
{
  "name": "@example/ui",
  "type": "module",
  "exports": "./dist/index.js",
  "sideEffects": ["**/*.css"]
}
```

Question: A package marks itself as free of side effects, and its styles vanish in the production build. Why?
Answer: A CSS import has no export that anyone uses, so its only purpose is its effect on the page. The package told the bundler that no such effect exists, so the import was removed. List the CSS files as having side effects.
