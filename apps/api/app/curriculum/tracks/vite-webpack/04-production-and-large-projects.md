---
title: Production and large projects
level: advanced
---

## Measuring size and build time
"The app is slow" and "the build is slow" are two different complaints. The first costs users, the second costs developers. Both are solved in the same way: measure, change the largest thing, measure again. Settings copied from an article rarely help.

### What users feel

The file size matters in three ways. The browser must **download** the compressed file, then **parse** the full text, then **run** it. On an old phone the last two take longer than the download. So look at two numbers: the compressed size, called gzip or brotli size, for the network, and the full size for the processor.

`vite build` prints both for each file, and warns about chunks above 500 KB:

```text
dist/index.html                  0.46 kB │ gzip:  0.30 kB
dist/assets/index-9fPzLm.css     8.21 kB │ gzip:  2.10 kB
dist/assets/index-B7x2kQ.js    612.40 kB │ gzip: 190.12 kB
```

Raising the warning limit makes the message disappear and nothing else.

### What is inside

A **bundle analyzer** draws each module as a rectangle, as large as its share. For Vite there is `rollup-plugin-visualizer`, and for webpack `webpack-bundle-analyzer`. Typical finds, in the order in which you should look:

| Find | What to do |
|---|---|
| a large library for one function | import a smaller one, or write the function |
| two versions of one package | align the versions, look with `npm ls name` |
| all languages of a date library | import only the ones you need |
| polyfills for browsers that nobody uses | raise the build target |
| code of a rare page | load it with a dynamic import |
| pictures inside JavaScript | lower the limit for data URLs |

A **budget** keeps the result. In webpack, `performance.maxAssetSize` with `hints: "error"` stops the build when a file grows too large. In any project a small script can compare the sizes with a stored limit in the automatic checks. Without a budget, size returns with every feature, a few kilobytes at a time.

### Why a build is slow

First find out where the time goes. `vite build --profile` and `vite --profile` write a profile that you open in the browser's developer tools. `vite --debug plugin-transform` lists the time per plugin and file. For webpack, `webpack --profile --json > stats.json` writes a report.

The usual reasons:

1. **Too much work per file.** Babel with many plugins on every file is the classic case. SWC, esbuild or Oxc do the common translations many times faster.
2. **Checks inside the build.** Type checking and linting are useful, but they need not block the bundler. Run them as separate, parallel jobs.
3. **Loaders without limits.** A rule without `include` also processes `node_modules`. Add `include: path.resolve(__dirname, "src")`.
4. **No cache.** webpack can store its work on disk:

```javascript
module.exports = {
  cache: {
    type: "filesystem",
    buildDependencies: { config: [__filename] },
  },
};
```

The second start is then often several times faster. `buildDependencies` makes the cache invalid when the configuration changes. On a build server, keep the folder `node_modules/.cache` between runs.

5. **Exact source maps.** They need time and a lot of memory. Choose a cheaper kind for development.

If a build ends with `JavaScript heap out of memory`, the program reached Node's memory limit. `NODE_OPTIONS=--max-old-space-size=8192` raises it and gives you time. The cause is often source maps, a plugin that keeps everything, or an app that should be split.

### When the Vite server is slow

Vite's plan has its own weak point. The browser asks for each module, so a page that needs 3,000 modules causes 3,000 requests. The remedies fit the cause:

- Do not import from large barrel files.
- Write full file endings where many paths are guessed, because each guess is a look at the disk.
- `server.warmup` translates often used files in advance.
- Check plugins that transform every file.
- Close the option "Disable cache" in the browser's tools, since the server relies on cached modules.

### Exercise

A webpack build takes six minutes: 200 seconds in `babel-loader`, 90 in a type checking plugin, 40 in minifying, 30 for the rest. The build server starts empty each time. Propose steps in a sensible order.

### Solution

Start with the largest part. Check that `babel-loader` does not process `node_modules`, then replace it with `swc-loader` if no special Babel plugin is needed. Move type checking to a separate job that runs at the same time. Turn on the filesystem cache and keep its folder between runs. Minifying is already a small part, so leave it. Measure after each step, because the first may already be enough.

### Key points

- Look at the compressed size for the network and the full size for the processor.
- Use an analyzer before you change anything, and a budget afterwards.
- Slow builds usually come from per file translation, checks inside the build, or a missing cache.
- A slow Vite page usually has too many modules.

### Questions

Question: How do you reduce a bundle that has become too large?
Answer: I look at it with a bundle analyzer first. Then I remove duplicates and oversized libraries, load rare pages with dynamic imports, check the build target, and make sure that tree shaking works. At the end I add a size budget to the automatic checks, so that it does not grow again unnoticed.

Question: A webpack build takes minutes. Where do you look first?
Answer: At a profile, to see which loader or plugin takes the time. The usual candidates are Babel on too many files, type checking inside the build, missing filesystem cache and expensive source maps. I fix the largest one and measure again.

Question: Why is the uncompressed size of JavaScript important, if the network transfers the compressed file?
Answer: After the download, the browser unpacks the file and must parse, compile and run the full text. On weak phones this takes longer than the transfer. Images of the same size are much cheaper, because they need no execution.

## Deploying safely
A finished build is a folder of files. Putting it on a server looks trivial, and yet the same handful of mistakes appears in many companies: a white page, a 404 after a reload, a secret in the bundle, the full source open to everyone. This lesson is a list to go through before you release.

### Routes that exist only in the browser

In a **single page application**, the script shows other content when the path changes, without asking the server. If a user reloads `/orders/7`, the browser asks the server for this path, and there is no such file. The server must answer with `index.html`:

```nginx
location /assets/ {
    try_files $uri =404;
    add_header Cache-Control "public, max-age=31536000, immutable";
}

location / {
    try_files $uri /index.html;
    add_header Cache-Control "no-cache";
}
```

The first block is as important as the second. A missing script must give 404. If it got `index.html`, the browser would try to run HTML and report `Unexpected token '<'`, or complain about a wrong MIME type, and some caches would store this wrong answer for a year.

### What may be in the files

Assume that every visitor reads the bundle. Search it before the first release:

```bash
grep -rEl "BEGIN PRIVATE KEY|localhost:|password" dist/
```

- **Secrets** do not belong there, as you saw with environment variables.
- **Source maps** contain your complete source. Create them with `hidden`, upload them to the error tracking tool, and delete them from the folder that you publish.
- **Addresses of test systems and hidden features.** A menu entry that you hide with a condition can still be read. The server must check rights in any case.

### Limiting what a page may load

A **Content Security Policy** is a header that tells the browser which scripts it may run. It reduces the damage if somebody manages to insert foreign code. A strict policy forbids code that is created from text. webpack's `eval` source maps create exactly such code. That is why they belong only in development. If your production page needs `unsafe-eval`, look for a wrong `devtool` first.

Scripts from another server can be protected with a checksum in the tag, the attribute `integrity`. The browser refuses the file if its content is different. This makes sense for files that you do not control.

### The build tools as an attack surface

Plugins and loaders are packages, and they run with your rights during the build. The rules for npm packages apply: lock the versions, install strictly, and keep production keys out of the build job.

The development server needs care, too. It can deliver source files and it translates files on request. It is not made for the open internet. Leave it bound to your own machine, which is the default. Vite also checks the host name of each request and refuses unknown ones, because a foreign website could otherwise trick your browser into reading from your local server. If you see "Blocked request. This host is not allowed", add that one name to `server.allowedHosts`, and do not turn the check off with `true`.

### A release in the right order

1. Install with the lock file, check types, run tests, build.
2. Run a few browser tests against the built files, not against the development server.
3. Upload the hashed files next to those of older releases.
4. Upload `index.html` last. From this moment, new visitors get the new version.
5. To go back, put the old `index.html` in place. Its files are still there.

This order avoids a moment in which the page refers to files that are not yet uploaded.

### Exercise

After a release, a tester reports: the start page works, a reload on `/account` gives 404 from nginx, and old users see the old version for an hour. The nginx configuration has a single block with `root` and `expires 1h`. What do you change?

### Solution

The 404 comes from the missing fallback, so unknown paths must be answered with `index.html` through `try_files`. The old version comes from `expires 1h`, which also applies to `index.html`. Give it `no-cache`, and give the hashed files in `/assets/` a long time with `immutable`. Missing files below `/assets/` should stay a real 404.

### Key points

- Unknown paths get `index.html`, but missing assets must give 404.
- Search the output for secrets and test addresses, and do not publish source maps.
- The development server is a tool for your machine, not a web server.
- Upload hashed files first and `index.html` last.

### Questions

Question: Why does a reload on /orders/7 give 404, although clicking to that page works?
Answer: After a click, the script changes the page without asking the server. A reload sends the path to the server, where no such file exists. The server must be configured to answer unknown paths with index.html.

Question: Would you publish source maps?
Answer: Normally not for a private product, because they contain the complete source. I create hidden source maps, upload them to the error tracking service and leave them out of the published folder. For an open source project it does no harm.

Question: Why should the fallback to index.html not apply to /assets/?
Answer: A request for a missing chunk would then get HTML with status 200. The browser tries to run it as a script and reports a confusing syntax or MIME error, and with long cache headers the wrong content may be stored. A real 404 makes the problem visible and can be handled.

## Libraries, monorepos and shared bundles
Not every build produces a website. You may publish a component library, build ten apps in one repository, or join apps that several teams release on their own. The same tools do this, with other rules.

### Building a library

An app bundles everything. A library must not. If your component package contained its own copy of React, every app that uses it would have two copies, and hooks would fail. So a library leaves its dependencies out. They are **external**:

```typescript
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: "index",
    },
    rolldownOptions: {
      external: ["react", "react-dom", "react/jsx-runtime"],
    },
  },
});
```

External imports stay in the output as they are, and the app's own bundler resolves them. List these packages as `peerDependencies`. Three more rules for libraries:

- Do not put values from `.env` files into a library. They would be fixed at your build.
- Vite writes no type declarations. Create the `.d.ts` files with `tsc --emitDeclarationOnly` or a plugin.
- Consider not bundling at all. If you only translate each file to JavaScript, the app's bundler can remove unused files more easily.

### Several apps in one repository

With workspaces, apps import shared packages through links in `node_modules`. In Vite, linked packages are treated as source: they are not pre-bundled, and a change in them updates the page at once. If a shared package is still written as CommonJS, this fails, and you list it in `optimizeDeps.include`.

Keep one base configuration in a package of its own and let each app add its part with `mergeConfig` in Vite or `webpack-merge` in webpack. Ten copies of a config file will soon be ten different files. A task runner that knows which packages changed makes the build of the whole repository fast, because unchanged apps are taken from a cache.

Make sure that there is one copy of each central library. `resolve.dedupe: ["react", "react-dom"]` tells Vite to use the copy in the root of the project, also for linked packages.

### Joining separately built apps

Large companies sometimes let teams release parts of one page independently. With **Module Federation**, a feature that came with webpack 5 and also exists as a plugin for Vite and others, one app loads code from another app at run time:

```javascript
new webpack.container.ModuleFederationPlugin({
  name: "shell",
  remotes: { cart: "cart@https://cart.example.com/remoteEntry.js" },
  shared: { react: { singleton: true, requiredVersion: "^19.0.0" } },
});
```

In the source, `import("cart/Summary")` then loads the component from the other deployment. `singleton` means that only one copy of React may be active.

The benefit is that teams release without waiting for each other. The price is high. Nobody checks at build time whether the parts fit together, so a change in the cart can break the shell in production. Types must be exchanged in some way, shared versions must be agreed, and a failure of one server needs a fallback in the page. For most companies, a normal package or a monorepo is the simpler answer. Choose federation for the organization's reasons, not for technical ones.

### Rendering on the server

A framework with **server side rendering** runs your components on the server first and sends finished HTML. Then there are two builds: one for the browser, and one for Node, in which packages usually stay external. Code that uses `window` at the top level of a module fails in the second build. Put such code into a function that runs only in the browser. In Vite, `import.meta.env.SSR` tells you which build you are in. Most teams get this through a framework, and it is useful to know that a bundler works below it.

### Exercise

You publish `@acme/forms`, built with the library mode of Vite. An app that uses it reports "Invalid hook call". The app's bundle analyzer shows React twice: once from `node_modules/react` and once inside `@acme/forms/dist/index.js`. What was wrong in your build, and how do you fix both the build and `package.json`?

### Solution

React was not external, so it was bundled into the library. Add `react`, `react-dom` and `react/jsx-runtime` to `external`, build again, and check that the output still contains the line `from "react"`. In `package.json`, move React from `dependencies` to `peerDependencies` with the range that you support, and keep it in `devDependencies` for your own tests.

### Key points

- A library keeps its dependencies external and lists shared ones as peers.
- Vite's library mode writes no type declarations.
- In a monorepo, share one base configuration and make sure that central libraries exist once.
- Module Federation gives teams independent releases and moves integration errors to run time.

### Questions

Question: What must be different when you bundle a library instead of an application?
Answer: Dependencies stay external, so that the app supplies one shared copy. The output keeps ES modules so that the app can remove unused parts, it needs type declarations, and it must not contain values from the environment of my build.

Question: What problem does Module Federation solve, and what are its risks?
Answer: It lets separately deployed apps load each other's modules at run time, so that teams can release independently. The risks are version conflicts of shared libraries, errors that appear only in production, missing type checks across the border, and dependence on several servers being available.

Question: A component library works in its own demo but fails with "window is not defined" in an app with server side rendering. Why?
Answer: Some module uses window while it is loaded, and on the server this object does not exist. Move the access into a function or effect that runs only in the browser, or load that part dynamically on the client.

## Project: moving a webpack app to Vite
A typical task in a real job: a React app of medium size runs on webpack, the server needs 40 seconds to start, and the team wants Vite. You will do it in small steps, so that the app works after each one. The plan is useful even if you never do it, because it repeats all the ideas of this course.

### Step 0: decide and prepare

Check first what is special. Unusual loaders, Module Federation, or a long list of Babel plugins make a move expensive. There is a way in between: a faster loader and the filesystem cache may already remove most of the pain. If you go on, note the current numbers: start time, build time, size of the files, and a list of pages to test.

### Step 1: install beside the old tool

```bash
npm install -D vite @vitejs/plugin-react
```

Keep webpack for now. Add new scripts with other names, `dev:vite` and `build:vite`, so that nobody is blocked.

### Step 2: the HTML file

webpack created the page from `src/index.html`. In Vite it is the entry. Move it to the root and add the script. Replace the placeholders of the template:

```html
<head>
  <title>Orders</title>
  <link rel="icon" href="/favicon.svg" />
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/index.jsx"></script>
</body>
```

Files that were copied by `CopyPlugin` go to `public`.

### Step 3: translate the configuration

| webpack | Vite |
|---|---|
| `entry` | script tag in `index.html` |
| `output.publicPath` | `base` |
| `resolve.alias` | `resolve.alias` |
| `DefinePlugin` | `define` or `import.meta.env` |
| `devServer.proxy` | `server.proxy` |
| `css-loader`, `style-loader`, asset modules | built in |
| `sass-loader` | install `sass-embedded` |
| `splitChunks` | defaults, or `codeSplitting` groups |
| `HtmlWebpackPlugin` | not needed |

Start with as few lines as possible. Do not copy options whose reason nobody knows.

### Step 4: repair the source

Now `npm run dev:vite` shows one error after the other. These are the common ones:

- **`process is not defined`.** Replace `process.env.API_URL` with `import.meta.env.VITE_API_URL`, and rename the variables in the `.env` files and on the build server.
- **`require is not defined`.** Your source uses CommonJS. Change `const x = require("./x")` to `import x from "./x"`. A `require` inside a condition becomes a dynamic `import()`, which returns a promise.
- **JSX in files with the ending `.js`.** Vite expects JSX in `.jsx` and `.tsx`. Rename the files. A script can do this in one commit.
- **`require.context`.** This webpack feature, which imports many files, becomes `import.meta.glob`.
- **SVG as a component.** This was a loader. Use the plugin for it, such as `vite-plugin-svgr`, or import the address.
- **`~package/style.css` in Sass.** Remove the tilde.

While both tools are in use, a small file can hide the difference:

```javascript
// src/config.js, the only file that knows where settings come from
export const apiUrl = import.meta.env.VITE_API_URL ?? "/api";
```

### Step 5: tests

If the tests ran with Jest and Babel, they do not know `import.meta.env`. Either move them to Vitest, which uses the Vite configuration, or keep such values in the one file above and replace it in tests. Do not do both changes in one step.

### Step 6: compare the builds

Run `build:vite` and `vite preview`, and go through the list of pages. Compare the sizes, the look of each page, since the CSS order may differ, the paths below the real base folder, and the browsers that you must support. Then change the build server, release to the test system first, and keep the webpack build for one or two weeks as a way back.

### Step 7: clean up

Delete `webpack.config.js`, all loaders and plugins, the Babel files if nothing else needs them, and the old scripts. Rename the new ones. A half finished move, with two tools for years, is worse than either of them.

### Key points

- Move in steps, with both tools working side by side for a short time.
- Most errors come from `process.env`, CommonJS in the source, and JSX in `.js` files.
- Start with a minimal Vite configuration instead of translating every option.
- Compare pages, sizes and CSS order in the production build, not only in development.

### Questions

Question: Which problems do you expect when a webpack app moves to Vite?
Answer: References to process.env, require calls in the source, JSX in .js files, webpack features such as require.context, and special loaders that have no built-in counterpart. In addition, the test setup may depend on Babel, and the order of the CSS can change.

Question: How do you keep the risk of such a migration small?
Answer: I add Vite beside webpack under other script names, fix the source in changes that work with both, and compare the built app page by page. Then the test system gets the new build, production follows, and the old build stays available for a short time.

Question: When would you advise against moving to Vite?
Answer: If the app depends on webpack features or plugins without a good counterpart, or if it changes rarely. Then a faster loader and the filesystem cache may bring most of the benefit for a small part of the work.
