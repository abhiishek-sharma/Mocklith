---
title: Teams and large projects
level: intermediate
---

## Settings, registries and private packages
So far npm talked to the public registry with its default settings. A company usually needs more: packages that only its own people may install, a server that all downloads pass through, and the same options on each machine. All of this is **configuration**, and most of it lives in files called `.npmrc`.

### Where a setting comes from

npm reads settings from several places. The first one in this list that has a value wins:

1. An option in the command: `--registry=https://npm.example.com`
2. An environment variable: `npm_config_registry=...`
3. The file `.npmrc` in the project, next to `package.json`
4. The file `.npmrc` in your home folder
5. A file for the whole machine

Commit the project file. It carries rules for the whole team. The file in your home folder holds personal things, above all your login. Two commands show the result:

```bash
npm config get registry
npm config ls -l | grep cache
```

A small project file could look like this:

```ini
engine-strict=true
save-exact=true
min-release-age=3
```

The third line tells npm to use only versions that were published more than three days ago. It exists in current npm versions, and an old npm ignores it.

### Scopes

A package name can have a **scope**, a prefix with an at sign: `@acme/money`. A scope belongs to one user or organization on a registry, so nobody else can publish below it. Scopes do two jobs. They prevent name clashes, and they can be tied to a registry:

```ini
@acme:registry=https://npm.acme.example/
//npm.acme.example/:_authToken=${NPM_TOKEN}
```

Now each package that starts with `@acme/` comes from the internal server, and all others come from the public one. The second line gives the login for that server. `${NPM_TOKEN}` is replaced by an environment variable, so the file has no secret in it and can be committed.

> A token in a committed `.npmrc` is a leaked token, even in a private repository. Everyone who can read the history has it. If it happens, revoke the token first and clean the file afterwards.

### Private packages, proxies and mirrors

There are three usual ways to share code inside a company.

| Way | Good for | Weak point |
|---|---|---|
| private packages on the public registry | small teams, no server | every machine needs a login |
| a registry of your own that also passes on public packages | larger companies, control in one place | someone must run it |
| workspaces in a single repository | code that changes together | works only inside that repository |

A server that passes on public packages is called a **proxy** or **mirror**. It keeps copies, so builds still work when the public registry has a problem, and it can block packages that are known to be bad.

### Dependency confusion

An internal package is named `billing-core`, without a scope. The name does not exist on the public registry. An attacker finds it in a public file, publishes a `billing-core` with version 99.0.0, and waits. If some machine asks the public registry, for example because its `.npmrc` is missing, it installs the attacker's code. This is **dependency confusion**. The protection is to use a scope that you own for every internal package, tie the scope to your registry, and commit that rule with the project.

### The cache

npm keeps downloaded tarballs in a cache in your home folder, sorted by checksum. The next install takes them from there. You need no `npm cache clean` in daily life, because npm checks the content when it reads it. `npm ci --prefer-offline` uses the cache without asking the registry whether something is newer, and `--offline` fails if anything is missing.

### Exercise

Your team has packages under `@harbor/` on `https://npm.harbor.example/`. Public packages should come from the normal registry. Write a project `.npmrc` that can be committed, and say what each developer must do.

### Solution

```ini
@harbor:registry=https://npm.harbor.example/
//npm.harbor.example/:_authToken=${HARBOR_NPM_TOKEN}
```

Each developer sets the variable `HARBOR_NPM_TOKEN` in their own shell, with a token that may only read. The build server gets another token from its secret store. No secret is in the file, and a missing variable leads to a login error instead of a wrong package.

### Key points

- Command options beat environment variables, which beat the project `.npmrc`, which beats the one in your home folder.
- A scope can be tied to its own registry, and it protects internal names.
- Put tokens in environment variables, never in a committed file.
- Dependency confusion happens when an internal name can be taken on a public registry.

### Questions

Question: What belongs in the project's .npmrc and what in your personal one?
Answer: The project file holds rules for everyone, such as the registry for a scope or engine-strict, and it is committed. The personal file holds logins and personal preferences. If the project file needs a token, it refers to an environment variable.

Question: How do scopes help against dependency confusion?
Answer: A scope belongs to one owner on the public registry, so a stranger cannot publish a package with your scope. If the scope is also tied to your internal registry in .npmrc, npm never looks for those names in another place. An internal name without a scope can be registered by anyone.

Question: The public registry is unreachable for an hour. Which setups can still install?
Answer: A setup with a proxy registry that has copies of the needed versions, and machines that have everything in the npm cache and use the prefer-offline or offline option. A clean build server that talks to the public registry directly cannot.

## Workspaces: several packages in one repository
A shop has a web app, an API and some code that both use, for example the rules for prices. If each lives in its own repository, a change to the price rules needs a release, an update in two places and two reviews. **Workspaces** let several packages live in one repository, with one install and one lock file, and let them use each other without publishing. A repository like this is called a **monorepo**.

### The layout

```text
shop/
  package.json
  package-lock.json
  packages/
    money/
      package.json
      index.js
    web/
      package.json
      start.js
```

The root file lists the folders. The star stands for each folder in `packages`.

```json
{
  "name": "shop",
  "private": true,
  "workspaces": ["packages/*"]
}
```

`packages/money/package.json` is a normal package file with the name `@shop/money`. The web app lists it like any other dependency:

```json
{
  "name": "@shop/web",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "start": "node start.js" },
  "dependencies": { "@shop/money": "^1.0.0" }
}
```

### What npm install does here

Run it once, in the root. npm reads all package files, solves the versions for all of them together, and writes one lock file. Then it creates links:

```text
node_modules/@shop/money -> ../../packages/money
node_modules/@shop/web   -> ../../packages/web
```

A **symbolic link** is an entry in a folder that points to another place. So `import { euros } from "@shop/money"` in the web app reads the live source folder. You edit the price rules, and the web app sees the change at once, with nothing to publish.

The link is made only if the version fits. If `@shop/web` asked for `^2.0.0` and the folder has version 1.0.0, npm would look for the package in the registry. The error "404 Not Found" for a package that is right there in your repository usually has this reason.

### Working with one or all packages

```bash
npm start -w @shop/web           # a script in one workspace
npm install dayjs -w @shop/web   # add a dependency to one workspace
npm test --workspaces --if-present   # in all that have a test script
npm ls --workspaces
```

`-w` is short for `--workspace`. Always install from the root. An `npm install` inside `packages/web` also works on the root, which is right, but a separate `package-lock.json` in a subfolder is a sign that something went wrong.

npm runs scripts of all workspaces one after the other, in the order of the list. It does not work out that `money` must be built before `web`, and it does not skip work that did not change. For three packages this is fine. For thirty, teams add a task runner on top, which knows the dependency graph, runs tasks in parallel and stores results, so that an unchanged package is not built again.

### Typical problems

- **A phantom dependency.** `money` imports `dayjs`, but only `web` lists it. Hoisting puts it at the top of the root, so it works here. After publishing `money`, users get an error. Each package must list what it imports.
- **Two versions of a tool.** Shared dev tools such as the linter belong in the root `package.json`. Then there is one version for everyone.
- **Build output missing.** If `@shop/money` points to `dist/index.js`, somebody must build it before the web app can use it. A fresh clone fails until then. Either build in a fixed order, or let the packages export their source during development.

### When a monorepo is the wrong tool

Workspaces are good for code that changes together and is owned by people who talk to each other. If two products share almost nothing and are released by different companies, one repository brings only slower checkouts and mixed permissions. The reverse holds too: many tiny packages that are never used alone add configuration without benefit. A folder is often enough.

### Exercise

In the shop above, `npm install` in the root ends with "404 Not Found: @shop/money@^2.0.0". The folder `packages/money` exists. What is the cause, and what are the two possible fixes?

### Solution

Some workspace asks for `^2.0.0`, but the folder contains a package with a version below 2, so npm does not link it and asks the registry, where it does not exist. Either raise the version in `packages/money/package.json` to 2.0.0, if the breaking change is really there, or correct the range in the package that asks for it.

### Key points

- `workspaces` in the root package.json turns folders into linked packages with one lock file.
- npm links a workspace only if its version fits the range.
- `-w name` runs a command for one workspace, and `--workspaces` for all of them.
- Every package must list its own imports, even if hoisting hides the mistake.

### Questions

Question: How can one workspace import another one without publishing it?
Answer: npm creates a symbolic link in the root node_modules that points to the folder of the workspace. Node finds the package there by its name. Changes in the source are visible at once, because the link leads to the real folder.

Question: What advantages does a monorepo have, and what does it cost?
Answer: You can change shared code and all its users in one commit, use one version of the tools and review everything together. The cost is that builds and tests grow with the repository, access rights are coarser, and you soon need a task runner that skips unchanged packages.

Question: A workspace package works in the repository but fails for people who install it from the registry. What do you look for?
Answer: Dependencies that it imports but does not list. In the repository they are hoisted to the root because another workspace needs them. Also check that the build output is part of the published files.

## pnpm, Yarn and choosing a package manager
npm is not the only program that reads `package.json`. **pnpm** and **Yarn** use the same registry and the same packages. They differ in how they arrange files on disk, how strict they are and how fast they work. You will meet all three in real projects, so you should know what changes and what does not.

### How pnpm stores packages

npm copies each package into each project. Ten projects with the same packages hold ten copies. pnpm keeps every file once, in a **store** in your home folder. In a project it creates **hard links**, which are additional names for the same data on the disk, so ten projects need the space of one.

The second difference is the layout:

```text
node_modules/
  express -> .pnpm/express@5.1.0/node_modules/express
  .pnpm/
    express@5.1.0/
      node_modules/
        express/
        cookie -> ../../cookie@0.7.2/node_modules/cookie
    cookie@0.7.2/
      node_modules/
        cookie/
```

At the top you find only the packages that you listed. Everything else is hidden in `.pnpm`, and each package sees just its own dependencies through links. So a phantom dependency is not found, and you notice the missing entry on the first day instead of a year later. When a project moves from npm to pnpm, this is the usual source of errors, and each one is a real mistake that was there before.

npm has a similar layout behind the setting `install-strategy=linked`, but its default is the hoisted form.

### Yarn

Yarn exists in two generations. Yarn 1, called Classic, looks much like npm and is only maintained. The modern line has a mode called **Plug'n'Play**. It creates no `node_modules` folder at all. Packages stay as zip files, and a generated file tells Node where each one is. Installs get very fast and phantoms are impossible, but tools that expect a `node_modules` folder may need special support. Modern Yarn can also create a normal folder if you set `nodeLinker: node-modules`.

### The commands side by side

| Task | npm | pnpm | Yarn |
|---|---|---|---|
| install everything | `npm install` | `pnpm install` | `yarn` |
| exact install in a build | `npm ci` | `pnpm install --frozen-lockfile` | `yarn install --immutable` |
| add a package | `npm install x` | `pnpm add x` | `yarn add x` |
| add a dev package | `npm install -D x` | `pnpm add -D x` | `yarn add -D x` |
| run a script | `npm run x` | `pnpm x` | `yarn x` |
| download and run | `npx x` | `pnpm dlx x` | `yarn dlx x` |
| lock file | `package-lock.json` | `pnpm-lock.yaml` | `yarn.lock` |

pnpm lists workspaces in a file of its own, `pnpm-workspace.yaml`, and refers to a sibling with `"@shop/money": "workspace:*"`. This form can never fall back to the registry, which avoids the 404 surprise of plain version ranges. On publishing, it is replaced by the real version.

### One project, one manager

Each manager installs from its own lock file. If two of them are used in one project, two lock files drift apart, and people install different versions. So choose one, commit only its lock file, and write down which one it is:

```json
{
  "packageManager": "pnpm@10.28.0"
}
```

A tool named **Corepack** reads this field and starts exactly that version. It was shipped with Node for some years. In newer Node versions you install it separately, with `npm install -g corepack`. pnpm can also read the field and switch to the named version by itself.

> If you see `package-lock.json` and `pnpm-lock.yaml` in one repository, find out which one the build uses, and delete the other in a commit of its own.

### Which one to choose

For a small or medium project, npm is there already, everybody knows it, and it is good enough. pnpm pays off with many projects on one machine, with large monorepos, and in teams that want strict dependencies. Yarn is a fine choice where it is already in use. Switching costs a day of small repairs, so do it for a reason that you can name, such as slow installs or repeated phantom dependencies.

### Exercise

A repository has `yarn.lock` and `package-lock.json`. The build script runs `npm ci`. Developers use both tools. Describe three steps to clean this up.

### Solution

First, take npm as the choice, since the build and therefore production already use it. Second, delete `yarn.lock`, and add the field `"packageManager"` with the npm version. Third, let everybody remove `node_modules` and run `npm ci`, then run the tests. Now all people and the build use the same tree. Choosing Yarn would also be possible, but then the build must change, and the versions in production would change with it.

### Key points

- pnpm keeps one copy of each file in a store and links it into projects.
- Its strict layout makes phantom dependencies fail at once.
- Each manager has its own lock file, so use exactly one per project.
- The `packageManager` field records which one and which version.

### Questions

Question: Why does pnpm need less disk space than npm?
Answer: It stores every file once in a store on the machine and creates hard links in each project. npm copies the files into every project. A new project with known packages therefore needs almost no space and little time.

Question: After a move from npm to pnpm, several imports fail with "Cannot find package". What happened?
Answer: The code imported packages that were not listed in package.json. npm's hoisting made them visible at the top of node_modules, and pnpm does not. Add each of them to the package.json of the package that imports it.

Question: What goes wrong if one half of a team uses npm and the other half uses Yarn?
Answer: Each tool installs from its own lock file, so the two files describe different trees after a while. Bugs then appear on some machines only, and the build tests just one of the two states. Agree on one manager and record it in package.json.
