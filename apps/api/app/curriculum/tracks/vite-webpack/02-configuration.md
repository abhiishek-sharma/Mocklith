---
title: Configuring Vite and webpack
level: intermediate
---

## Vite options that real projects need
A new Vite project works without options. A real one soon needs a few: a way to reach the API, short import paths, a page that lives below a folder. This lesson shows a complete configuration and explains each part.

```typescript
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/shop/",
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      "/api": { target: "http://localhost:8080", changeOrigin: true },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: "hidden",
  },
});
```

### base: the folder of your app

If the finished app is not at the root of a domain but at `https://example.com/shop/`, every path in the HTML must begin with `/shop/`. That is what `base` does. If it is missing, the page is white and the console shows 404 for `/assets/index-....js`. In your code, use `import.meta.env.BASE_URL` instead of writing the folder again.

### proxy: one address for page and API

During development the page comes from port 3000 and the API from port 8080. For a browser these are two different **origins**, so it blocks requests between them, unless the API allows them with special headers. With a **proxy**, the page asks its own server for `/api/orders`, and Vite passes the request on. The browser sees one origin and has nothing to block. `changeOrigin` sets the host name in the request to that of the target, which some servers need.

The proxy exists only in development. In production, your web server must do the same, or the API must send the right headers. A call to `/api` that works locally and gives 404 after the deployment usually has this reason.

### alias: short paths

`@/money` is easier to read than `../../../money`, and it survives moving a file. The alias tells only Vite. TypeScript has its own setting `paths`, so you must keep the two in step. Current versions of Vite can read the paths from `tsconfig.json` with `resolve: { tsconfigPaths: true }`, and then one place is enough.

### server and build

- `strictPort: true` makes the start fail if the port is taken. Otherwise Vite takes the next free port, and you may look at the wrong app.
- `server.host: true` makes the server reachable from other devices, for example your phone. Do this only in a network that you trust.
- `build.target` says which browsers the output must support. The default covers browsers from the last years. It changes syntax only. A missing function, such as a new array method, is not added. For this you need a **polyfill**, code that supplies the function.
- `build.sourcemap` controls the files that connect the output with your source. A later lesson explains the value `hidden`.

### Different settings per command

The configuration can be a function. It receives the command and the **mode**, a name that is `development` for the server and `production` for the build:

```typescript
export default defineConfig(({ command, mode }) => ({
  base: command === "build" ? "/shop/" : "/",
  define: {
    __RELEASE__: JSON.stringify(mode === "production" ? "1.4.0" : "dev"),
  },
}));
```

`define` replaces a name in your code by a text during the build. The value must be valid code, so strings need `JSON.stringify`. Without it, `__RELEASE__` would become the bare characters `1.4.0` and break the program.

### Several pages

An app can have more than one HTML file. List them as inputs:

```typescript
build: {
  rolldownOptions: {
    input: { main: "index.html", admin: "admin.html" },
  },
}
```

In versions before Vite 8 this option is called `rollupOptions`. Both pages share common chunks.

### Finding the active settings

If an option seems to be ignored, look for a second config file, for an option set by a plugin, and for the place in the object, because an option in the wrong place usually has no effect and gives no error. `vite --debug` prints much detail, and `vite build --logLevel info` shows the written files. Using a config file in TypeScript with `defineConfig` finds most spelling mistakes in the editor.

### Exercise

An app runs at `https://example.com/portal/`. Its API is at `https://example.com/portal/api/`, and on your laptop the API runs at port 9000 under `/api`. Write `base` and the proxy so that the code can call `fetch(import.meta.env.BASE_URL + "api/orders")` in both places.

### Solution

```typescript
export default defineConfig({
  base: "/portal/",
  server: {
    proxy: {
      "/portal/api": {
        target: "http://localhost:9000",
        rewrite: (path) => path.replace(/^\/portal/, ""),
      },
    },
  },
});
```

`BASE_URL` is `/portal/` in both modes, so the request goes to `/portal/api/orders`. The proxy catches it and removes `/portal`, because the local API does not know this prefix.

### Key points

- `base` must match the folder in which the app is served.
- The proxy avoids cross origin problems in development only.
- Keep an alias in step with TypeScript's `paths`.
- `define` inserts code, so wrap strings in `JSON.stringify`.

### Questions

Question: After deployment the page is white, and the console shows 404 for the JavaScript files. The app is served under /shop/. What is missing?
Answer: The base option. Without it, Vite writes paths from the root of the domain, such as /assets/index.js. Set base to /shop/ and build again, so that all paths start with that folder.

Question: What does server.proxy solve, and why does it not help in production?
Answer: The browser blocks requests to another origin unless that server allows them. The proxy lets the page call its own development server, which passes the request on, so there is only one origin. The development server does not run in production, so there a web server must route the requests, or the API must allow the origin.

Question: You set the build target to older browsers, and one of them fails with "at is not a function". Why?
Answer: The target changes only syntax. Array.prototype.at is a function of the library, and the build does not add missing functions. Include a polyfill for it, or avoid the method.

## Environment variables and modes
Your app calls `http://localhost:8080` on your machine, one address in the test system and another in production. You do not want to edit code for this. A server program would read an environment variable when it starts. A web page cannot, because it runs in the visitor's browser, which has no such thing. So the build writes the values into the files.

### How Vite reads values

Vite reads files named `.env` from the root of the project:

| File | Read |
|---|---|
| `.env` | always |
| `.env.local` | always, only on your machine |
| `.env.production` | when the mode is `production` |
| `.env.production.local` | the same, only on your machine |

A more specific file wins over a more general one, and a variable that is already set in the shell wins over all files. Put `*.local` into `.gitignore`.

```ini
VITE_API_URL=https://api.example.com
VITE_SHOW_BANNER=false
DB_PASSWORD=not-for-the-browser
```

In the code, the values are fields of `import.meta.env`:

```typescript
const response = await fetch(`${import.meta.env.VITE_API_URL}/orders`);

if (import.meta.env.DEV) {
  console.log("mode:", import.meta.env.MODE);
}
```

Only names that start with `VITE_` are passed on. `DB_PASSWORD` stays unknown to the browser. This prefix protects you from passing a secret on **by accident**. It does not make a value secret.

> Everything that the browser can use, every visitor can read. Open the built file and search for the value, and you will find it. A key that must stay secret belongs on a server, which makes the call for the page.

### Values are text

`VITE_SHOW_BANNER=false` gives you the text `"false"`. A text that is not empty counts as true:

```javascript
const env = { VITE_SHOW_BANNER: "false", VITE_PAGE_SIZE: "20" };

console.log(env.VITE_SHOW_BANNER ? "shown" : "hidden");
console.log(env.VITE_SHOW_BANNER === "true" ? "shown" : "hidden");
console.log(env.VITE_PAGE_SIZE + 5, Number(env.VITE_PAGE_SIZE) + 5);
```

Output:
```text
shown
hidden
205 25
```

Compare with `"true"` and convert numbers in one place, for example a file `config.ts` that also stops with a clear message when a value is missing.

### Modes are more than production

A mode selects the files, so you can have a build for the test system:

```bash
vite build --mode staging     # reads .env.staging
```

Do not confuse the mode with `NODE_ENV`. A build with the mode `staging` is still a production build: minified, with `import.meta.env.PROD` equal to true.

### Build once, configure later

A value that is written during the build cannot change afterwards. So with this method you need one build per environment. Many teams want to test exactly the files that later go to production. Then the page loads its settings when it starts:

```typescript
type Settings = { apiUrl: string };

export async function loadSettings(): Promise<Settings> {
  const response = await fetch(`${import.meta.env.BASE_URL}settings.json`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("settings.json is missing");
  return response.json();
}
```

The server delivers another `settings.json` in each environment. The price is one more request before the app can begin. The content is still public.

### The same in webpack

webpack has no built-in reading of `.env` files. The plugin `DefinePlugin` replaces names during the build, and `EnvironmentPlugin` is a shorter form for environment variables:

```javascript
new webpack.EnvironmentPlugin({ API_URL: "http://localhost:8080" });
```

After that, `process.env.API_URL` in the source becomes the text. The page contains no object `process`. If you see `process is not defined` in the browser, some code uses a variable that nobody replaced. In a Vite project this happens with code that was written for webpack, and the fix is to use `import.meta.env`.

### Exercise

A colleague adds `VITE_PAYMENT_SECRET=...` to `.env.production`, "because it is not in Git, so it is safe". Explain the problem in two sentences, and describe a better design.

### Solution

The build copies the value into a JavaScript file that every visitor downloads, so the secret is public from the first deployment on. That it is missing in Git does not change this. The page should call an endpoint of your own server, such as `POST /payments`. The server holds the secret in its environment, checks who is asking, and talks to the payment service.

### Key points

- Values from `.env` files are written into the bundle during the build.
- Only names with the prefix `VITE_` reach the browser, and those are public.
- All values are text, so `"false"` counts as true.
- For one build in several environments, load a settings file at the start.

### Questions

Question: Why can you not hide a secret key in a frontend environment variable?
Answer: The build copies the value into the JavaScript files, and every visitor can download and read those. The prefix VITE_ only prevents accidents. Keep the key on a server and let the browser call that server.

Question: You changed .env on the server and restarted nginx, but the app still uses the old address. Why?
Answer: The value was written into the files during the build. nginx only delivers these files. You have to build again with the new value, or change the app so that it loads its settings when it starts.

Question: What is the difference between mode and NODE_ENV in Vite?
Answer: The mode is a name that decides which .env files are read, for example staging. NODE_ENV says whether it is a development or a production build, which libraries use to switch their checks on or off. vite build --mode staging still makes a production build.

## The core ideas of webpack
webpack looks difficult because of its long configuration files. Behind them are only five ideas: entry, output, loaders, plugins and mode. Learn these and you can read any file.

```bash
npm install -D webpack webpack-cli css-loader style-loader html-webpack-plugin
```

```javascript
// webpack.config.js
const path = require("node:path");
const HtmlWebpackPlugin = require("html-webpack-plugin");

module.exports = {
  mode: "production",
  entry: "./src/index.js",
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "[name].[contenthash].js",
    clean: true,
  },
  module: {
    rules: [
      { test: /\.css$/, use: ["style-loader", "css-loader"] },
      { test: /\.(png|svg)$/, type: "asset" },
    ],
  },
  plugins: [new HtmlWebpackPlugin({ template: "./src/index.html" })],
};
```

`npx webpack` reads this file and writes `dist`.

### Entry and output

The **entry** is the file where webpack begins to follow imports. The default is `./src/index.js`. Unlike Vite, webpack begins at JavaScript and not at HTML. The **output** says where the result goes. `[name]` is the name of the chunk, `main` by default. `[contenthash]` is the hash of the content. `clean` empties the folder first, so that files of older builds do not pile up.

### Loaders translate files

webpack understands JavaScript and JSON. For every other type you add a **rule**. `test` is a pattern for the file name, and `use` lists the **loaders** that translate it. A loader is a function that receives the content of one file and returns something else.

With several loaders, the order runs from **last to first**. For a CSS file, `css-loader` runs first. It reads the CSS, resolves `@import` and `url()`, and returns a JavaScript module. Then `style-loader` adds code that puts the CSS into the page. If you swap them, the build fails, because `css-loader` receives JavaScript. Think of nested calls: `style(css(file))`.

For images and fonts no loader is needed. `type: "asset"` is a built-in **asset module**. It writes large files to the output and turns small ones into data URLs. Old projects use `file-loader` and `url-loader` for this.

### Plugins act on the whole build

A **plugin** can take part in every phase of the build. It is an object that you create with `new` and put into the list. Common ones are:

| Plugin | Job |
|---|---|
| `HtmlWebpackPlugin` | writes an HTML file with the right script tags |
| `MiniCssExtractPlugin` | writes CSS into files of its own |
| `DefinePlugin` | replaces names by values |
| `CopyPlugin` | copies files without processing |

The short answer for interviews: a loader changes one file on its way into the graph, and a plugin changes the build or its result.

### Mode

`mode: "production"` minifies, removes unused exports, joins modules and sets `process.env.NODE_ENV` to `"production"`. `mode: "development"` keeps readable names and gives better messages. If you forget the setting, webpack warns and uses production.

### TypeScript and JSX

Here you choose the translator. Three common choices:

- `babel-loader` with presets. Very flexible, many plugins, slower.
- `ts-loader` uses the TypeScript compiler. It checks the types too, unless you set `transpileOnly`.
- `swc-loader` or `esbuild-loader` use fast tools and do not check types, like Vite.

```javascript
module.exports.module.rules.push({
  test: /\.tsx?$/,
  exclude: /node_modules/,
  use: { loader: "ts-loader", options: { transpileOnly: true } },
});
module.exports.resolve = { extensions: [".tsx", ".ts", ".js"] };
```

`exclude` skips packages, which are already translated. `resolve.extensions` lets you write `import "./cart"` for `cart.ts`. The first ending that fits wins.

### The most famous error

```text
ERROR in ./src/App.css 1:0
Module parse failed: Unexpected token (1:0)
You may need an appropriate loader to handle this file type, currently
no loaders are configured to process this file.
```

It means that no rule matched the file, so webpack read it as JavaScript. Check whether the rule exists, whether `test` fits the full name, and whether `exclude` or `include` leaves the file out.

### Exercise

A project imports `.scss` files. Installed are `sass`, `sass-loader`, `css-loader` and `style-loader`. Write the rule, and say in which order they run.

### Solution

```javascript
const rule = {
  test: /\.scss$/,
  use: ["style-loader", "css-loader", "sass-loader"],
};
```

They run from the end: `sass-loader` turns Sass into CSS, `css-loader` turns CSS into a module, and `style-loader` puts it into the page.

### Key points

- Entry, output, loaders, plugins and mode are the whole model.
- Loaders translate single files and run from last to first.
- Plugins act on the complete build and its output.
- "You may need an appropriate loader" means that no rule matched.

### Questions

Question: What is the difference between a loader and a plugin?
Answer: A loader translates single files as they are imported, for example Sass into CSS. A plugin hooks into the phases of the whole build. It can write extra files, define constants or change the output. Loaders stand in module.rules, and plugins in the plugins list.

Question: In which order do ["style-loader", "css-loader"] run, and why does it matter?
Answer: From last to first. css-loader reads the CSS and returns a module, and then style-loader adds the code that puts it into the page. In the other order css-loader would receive JavaScript instead of CSS and fail.

Question: What does mode production change in webpack?
Answer: It minifies the output, removes unused exports, joins modules into shared scopes and sets process.env.NODE_ENV to production, so that libraries drop their development checks. Development mode favors readable output and speed.

## A webpack setup for development and production
The small configuration from the last lesson can build, but nobody wants to work with it all day. A team needs a server with instant updates, readable errors, and a separate, careful build for users. This lesson builds that setup and explains the choices.

### One function, two results

Instead of an object, the file can export a function. It receives the options of the command:

```javascript
const path = require("node:path");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");

module.exports = (env, argv) => {
  const production = argv.mode === "production";
  return {
    entry: "./src/index.js",
    output: {
      path: path.resolve(__dirname, "dist"),
      filename: production ? "[name].[contenthash].js" : "[name].js",
      publicPath: "/",
      clean: true,
    },
    module: {
      rules: [
        {
          test: /\.css$/,
          use: [
            production ? MiniCssExtractPlugin.loader : "style-loader",
            "css-loader",
          ],
        },
      ],
    },
    plugins: [
      new HtmlWebpackPlugin({ template: "./src/index.html" }),
      production &&
        new MiniCssExtractPlugin({ filename: "[name].[contenthash].css" }),
    ].filter(Boolean),
    devtool: production ? "hidden-source-map" : "eval-cheap-module-source-map",
    devServer: { port: 3000, hot: true, historyApiFallback: true },
  };
};
```

```json
{
  "scripts": {
    "dev": "webpack serve --mode development",
    "build": "webpack --mode production"
  }
}
```

`filter(Boolean)` removes the value `false` from the list when the plugin is not wanted. Large projects split this into three files, a common one and one per mode, and join them with the package `webpack-merge`.

### Why CSS is treated in two ways

`style-loader` keeps the CSS inside the JavaScript and adds it to the page when the script runs. In development this makes updates simple. In production it has two costs: the user sees the page without styles until the script has run, and the CSS cannot be cached on its own. So the production build writes real CSS files. By default webpack minifies only JavaScript. Add `CssMinimizerPlugin` to `optimization.minimizer` for the CSS, together with the text `"..."`, which means "keep the default minimizers too".

### The development server

`webpack serve` comes from the package `webpack-dev-server`. It keeps the result in memory, so you will not find it in `dist`.

- `hot: true`, the default, turns on hot module replacement.
- `historyApiFallback: true` answers unknown paths with `index.html`. You need this if your app handles paths such as `/orders/7` in the browser. Without it, a reload on that page gives 404.
- `proxy` works as in Vite, but it is a list: `[{ context: ["/api"], target: "http://localhost:8080" }]`.

### Source maps

The browser runs generated code. A **source map** is a file that connects each place in the output with a place in your source, so that errors and the debugger show your own files. `devtool` chooses the kind:

| Value | Use |
|---|---|
| `eval-source-map` | development, exact, slower |
| `eval-cheap-module-source-map` | development, exact to the line, faster |
| `source-map` | separate file, the browser finds it by a comment |
| `hidden-source-map` | separate file without the comment |
| `false` | none |

With `hidden-source-map` you upload the maps to your error tracking tool and do not deliver them to visitors. A map contains your complete source, so anyone who can load it can read it.

### Paths at run time

`publicPath` is the address under which the files will be found. It is the relative of Vite's `base`. If the app is served below `/shop/`, set it to `/shop/`. If chunks are requested from a wrong folder, only on deep pages such as `/orders/7`, then this value is probably missing or relative.

### Exercise

After a reload on `/orders/7` your webpack development server answers "Cannot GET /orders/7". You add `historyApiFallback: true`. Now you get the HTML, but the console says `Uncaught SyntaxError: Unexpected token '<'` for `main.js`. What happens, and what is the fix?

### Solution

The HTML refers to the script with a relative path, `main.js`. On the page `/orders/7` the browser turns this into `/orders/main.js`. This file does not exist, so the fallback answers with `index.html`, and the browser tries to run HTML as JavaScript. The first character is `<`. Set `output.publicPath` to `/`, so that the script tag says `/main.js`.

### Key points

- Export a function to have one configuration with two modes.
- Use `style-loader` in development and extracted CSS files in production.
- `historyApiFallback` is needed when the browser handles the paths.
- A source map contains your source, so decide who can load it.

### Questions

Question: Why is CSS extracted into files for production, but not in development?
Answer: Files can be loaded in parallel with the script and cached separately, and the page has its styles before the script runs. In development, styles inside JavaScript make hot updates easy, and the loading time on your own machine does not matter.

Question: What does "Unexpected token '<'" in a JavaScript file usually tell you?
Answer: The server answered with an HTML page instead of the script, mostly because a fallback rule returns index.html for unknown paths. The address of the script is wrong. Check publicPath or base and look at the request in the network view.

Question: Which source map setting would you use in production, and why?
Answer: hidden-source-map, or the same idea in Vite. The maps are created but not referenced in the files. I upload them to the error tracking tool, so that stack traces are readable, and I do not publish them, because they contain the source code.
