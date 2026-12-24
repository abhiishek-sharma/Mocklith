---
title: In depth
level: advanced
---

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

### Key points

- Their old page refers to chunk files whose names contain old hashes, and the release removed them.

### Questions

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

### Key points

- A CSS import has no export that anyone uses, so its only purpose is its effect on the page.

### Questions

Question: A package marks itself as free of side effects, and its styles vanish in the production build. Why?
Answer: A CSS import has no export that anyone uses, so its only purpose is its effect on the page. The package told the bundler that no such effect exists, so the import was removed. List the CSS files as having side effects.
