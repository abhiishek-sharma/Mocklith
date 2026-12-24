---
title: Going further
level: intermediate
---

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

### Key points

- A loader converts single files as they are imported, while a plugin acts on the whole build.

### Questions

Question: What is the difference between a loader and a plugin, and in which order do the two CSS loaders run?
Answer: A loader converts single files as they are imported, while a plugin acts on the whole build. Loaders run from last to first, so css-loader reads the CSS and then style-loader puts it into the page.

## Environment variables end up in the browser
A frontend has no environment of its own when it runs. It is only files in a visitor's browser. When a bundler offers environment variables, it writes their values into the code during the build. Two things follow. First, everything you expose this way is public. Vite passes on only names that start with `VITE_`, to stop you from leaking others by accident, but the prefix does not make a value safe. A secret key belongs on a server, which makes the call for the browser. Second, the value is fixed at build time. If you want one build for the test system and for production, load a small settings file when the app starts instead.

```typescript
// .env.production contains: VITE_API_URL=https://api.example.com
const response = await fetch(`${import.meta.env.VITE_API_URL}/orders`);

console.log(import.meta.env.MODE); // "production" in a production build
```

### Key points

- The build copies the value into the JavaScript files, and every visitor can download and read those.

### Questions

Question: Why can you not hide a secret key in a frontend environment variable?
Answer: The build copies the value into the JavaScript files, and every visitor can download and read those. Keep the key on a server and let the browser call that server.
