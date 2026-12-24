---
title: Large projects
level: advanced
---

## Shared configs, monorepos, speed and safety
With one repository, a configuration of thirty lines is enough. With twenty repositories, twenty copies slowly become twenty different ones. And with a million lines of code, a lint run takes minutes. This lesson is about size.

### A configuration as a package

A shared configuration is a normal npm package that exports a list:

```javascript
// packages/eslint-config/index.js
import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export const base = defineConfig([
  js.configs.recommended,
  tseslint.configs.recommended,
  { rules: { eqeqeq: "error" } },
  prettier,
]);
```

```javascript
// eslint.config.js of an app
import { base } from "@acme/eslint-config";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([globalIgnores(["dist/"]), base]);
```

The plugins are `dependencies` of the shared package, so the apps need to install only this one and ESLint itself. ESLint is a `peerDependency`. Offer a few named parts, such as `base`, `react` and `node`, instead of one that tries to fit everyone.

A stricter rule in a new version makes builds fail in every app. By the logic of versions this is a breaking change. Release it as a major version, or first as a warning, and tell people how to repair the code, best with `--fix`.

For Prettier it is even simpler. Export the options as an object from a package and name it in `package.json`: `"prettier": "@acme/prettier-config"`.

### Monorepos

ESLint 10 looks for the configuration beginning in the folder of the **file** that it checks, and then goes upwards. (Version 9 began in the folder where you started the command.) The first `eslint.config.js` that it finds is used, and it is used alone. Nothing is merged from folders further up. So a package with its own file must import the common part itself, as above.

You have two choices. One file in the root with `files` patterns for each package is simple and gives one overview. One file per package fits better if the teams are independent or if a task runner checks only changed packages and stores the results.

### Finding out what is slow

```bash
TIMING=10 npx eslint .
```

```text
Rule                                    | Time (ms) | Relative
:---------------------------------------|----------:|--------:
@typescript-eslint/no-floating-promises |  8214.312 |    51.2%
import-x/no-cycle                       |  4980.127 |    31.0%
no-unused-vars                          |   402.664 |     2.5%
```

This prints the ten slowest rules. The first typed rule in the list often carries the time for loading the types, so removing only that one moves the cost to the next. Further steps, in the order of their effect:

1. Do not check what nobody wrote: `dist`, generated clients, copies of libraries.
2. Drop slow rules that rarely find something. A search for circular imports can run once a night.
3. Use `--cache` for local runs, and keep the file between runs on the build server. With `--cache-strategy content` it compares the content and not the time of the change, which is needed on a server, because a fresh checkout has new times.
4. Use several processor cores with `--concurrency auto`, available in ESLint 9.34 and later. For small projects it can be slower, because each worker has to start.
5. Check only changed packages in a pull request, and everything on the main branch.

### Faster alternatives

There are linters and formatters written in Rust, such as **Biome**, which does both jobs, and **Oxlint**, a linter. They are many times faster and contain rules with the same ideas as those of ESLint. What they lack is the breadth: plugins for each framework, own rules in a mature form, and all typed rules. A common way in large projects is to run the fast tool first for the simple rules, and ESLint only for the rest. For a new small project, one tool with one configuration can be attractive. Compare the list of rules that you really need, and not only the time.

### Plugins are code

A configuration is a program, and a plugin is a package that runs on every developer's machine and on the build server. Popular lint packages have been targets of attacks for exactly this reason. So the usual care applies: lock the versions, let new versions wait some days, block install scripts, and prefer few plugins that are maintained. Never open a strange repository and run its linter without thinking. `eslint.config.js` is executed. Editors ask whether you trust a folder for this reason.

### Exercise

A repository has the packages `api` and `web`. The root file `eslint.config.js` turns on `eqeqeq`. In `packages/web` somebody adds an `eslint.config.js` with only the React rules. From then on, `==` is no longer reported in `web`. Explain and correct it.

### Solution

For files in `web`, ESLint now finds the nearer file first and uses only this one. The root configuration is not merged. Import the common part and put the special rules after it:

```javascript
import { base } from "../../eslint.base.js";

export default [...base, ...reactRules];
```

Or delete the file in `web` and add an object with `files: ["packages/web/**"]` to the root configuration.

### Key points

- Publish the shared configuration as a package, and treat stricter rules as breaking.
- The nearest `eslint.config.js` is used alone, without merging.
- `TIMING=10` shows the slowest rules, and ignored folders bring the most.
- Configurations and plugins are code that runs with your rights.

### Questions

Question: How do you share ESLint rules between twenty repositories?
Answer: As an npm package that exports parts of a flat config, for example base and react. Each repository imports the parts it needs and adds its own exceptions. A stricter rule is released as a major version or as a warning first, so that no build breaks unexpectedly.

Question: Linting takes four minutes on the build server. What do you do?
Answer: I measure with TIMING and look at what is checked. Then I ignore generated files, remove or move slow rules, keep a cache with the content strategy, use several threads, and limit pull requests to changed packages. If simple rules still dominate, a faster linter can take them over.

Question: Why is it risky to run the linter of an unknown repository?
Answer: The configuration file is JavaScript that is executed, and it can load any plugin. So the repository's author can run code on my machine with my rights. I read it first or use an isolated environment.

## Project: bringing both tools into an old codebase
You take over an application with 400 JavaScript files that eight years and thirty people have written. There is no linter and no common style. The team fears a huge change that breaks something. Here is a plan that works, step by step, in about one week beside normal work.

### Day 1: look, without changing anything

```bash
npm install -D eslint @eslint/js globals
npm install -D --save-exact prettier
npx prettier --check . | tail -n 1
npx eslint . --format json --output-file lint.json
```

A short program sums up the report by rule. The data here is a small sample of the same form:

```javascript
const report = [
  { filePath: "src/cart.js", messages: [
    { ruleId: "no-unused-vars", severity: 2 },
    { ruleId: "no-undef", severity: 2 },
  ] },
  { filePath: "src/old/print.js", messages: [
    { ruleId: "no-unused-vars", severity: 2 },
    { ruleId: "no-unused-vars", severity: 2 },
  ] },
];

const counts = new Map();
for (const file of report) {
  for (const { ruleId } of file.messages) {
    counts.set(ruleId, (counts.get(ruleId) ?? 0) + 1);
  }
}
const sorted = [...counts].sort((a, b) => b[1] - a[1]);
for (const [rule, count] of sorted) console.log(String(count).padStart(5), rule);
```

Output:
```text
    3 no-unused-vars
    1 no-undef
```

Suppose the real numbers are: 1,900 times `no-undef`, 640 times `no-unused-vars`, 35 others. A high number of `no-undef` nearly always means that the configuration is not finished: `document`, `window` or a global library is unknown. Add `globals.browser` and your own globals. Now 12 are left, and these are real mistakes.

### Day 2: the format

Agree on the Prettier options in one short meeting, and take the defaults for all that nobody has a strong opinion about. Put generated files and old libraries into `.prettierignore`. Then make two commits: the first adds the tool and its settings, the second contains only the result of `prettier --write .`. Choose a time with few open branches.

How do you show that nothing broke? Run the tests. Build the application before and after, with minifying, and compare the two outputs. They should be the same, or nearly so, because minifying removes the layout. This is a strong argument for careful colleagues.

Colleagues with an open branch can avoid conflicts: take the commit with the settings, run Prettier on the branch, and then merge.

### Day 3: real bugs first

Go through the rare rules by hand. `no-undef`, `no-dupe-keys`, `no-unreachable`, `no-cond-assign`, `use-isnan`: each report is probably a bug that has been there for years. Repair them in small commits with a test. Show the three best finds to the team. Nothing convinces people more than a real mistake in a file that they know.

### Day 4: stop new problems

Now make the state binding, without repairing the 640 unused variables:

```bash
npx eslint . --suppress-all
git add eslint-suppressions.json
```

Add the hook with `lint-staged` and the job on the build server with `prettier --check .` and `eslint .`. From this moment on, the code can only get better.

### Later: reduce the rest

- `--fix` for safe rules such as `prefer-const`, one rule per commit. Such a commit is long but quick to review.
- Repair the suppressed places in a file when you work on this file anyway, and lower the count with `--prune-suppressions`.
- Add one stronger rule per month, chosen by real incidents.
- If a file is dead, delete it. Unused variables often lead you to whole unused functions.

### What usually goes wrong

| Mistake | Result |
|---|---|
| format and lint fixes in one commit | nobody can review it |
| 300 rules from the first day | resistance, and disable comments everywhere |
| `==` changed to `===` automatically everywhere | behavior changes where types were mixed |
| no check on the server | after a month everything is as before |

`eqeqeq` deserves a warning. ESLint repairs it by itself only in cases that are safe, such as a comparison with `typeof`. The others need a look at the values. `"5" == 5` is true and `"5" === 5` is false, and an old program may live from this.

### Key points

- Finish the configuration before you believe the numbers.
- Put the pure format change into its own commit, and compare the minified builds.
- Repair the rare reports first, because they are the real bugs.
- Suppress the rest in one file and make the check binding at once.

### Questions

Question: A first ESLint run reports 1,900 times no-undef. What does this probably mean?
Answer: Not 1,900 bugs, but a missing setting. The rule does not know global names such as document or a library loaded by a script tag. After adding the right globals, a small number remains, and those are likely to be real mistakes.

Question: How do you convince a team that formatting the whole project breaks nothing?
Answer: The formatter keeps the syntax tree the same. To prove it, I run the tests and compare the minified build before and after, which should not differ. I also keep the change in its own commit, so that it could be undone easily.

Question: Why not repair all lint errors before making the check binding?
Answer: It takes weeks, and during that time new errors arrive. With suppressions the check is binding from the first day, new problems are stopped, and the old ones are repaired step by step, where people work anyway.
