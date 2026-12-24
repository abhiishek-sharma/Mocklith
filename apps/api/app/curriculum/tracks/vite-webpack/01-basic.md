---
title: The basics
level: basic
---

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

### Key points

- It converts languages such as TypeScript or JSX into JavaScript, and it finds packages by name and joins many modules into a few small files.

### Questions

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

### Key points

- Vite only strips the types so it can work file by file, and it does not check them.

### Questions

Question: The Vite build succeeds, but your editor shows a type error. How is this possible, and what do you add to the build?
Answer: Vite only strips the types so it can work file by file, and it does not check them. Run the TypeScript compiler without output as its own step before the build.
