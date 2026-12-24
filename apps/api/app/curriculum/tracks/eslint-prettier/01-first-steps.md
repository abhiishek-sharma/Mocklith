---
title: First steps with both tools
level: basic
---

## A linter and a formatter do different jobs
JavaScript runs a program that contains obvious mistakes. A variable that nobody uses, a comparison with the wrong sign, a branch that can never be reached: no message appears, and the bug shows up at the user. At the same time, two people write the same code with different spaces and quotes, and spend review time on it. Two tools solve these two problems, and you should not confuse them.

### The linter

A **linter** reads your code without running it and reports patterns that are probably wrong. This is called **static analysis**. ESLint is the usual linter for JavaScript and TypeScript. Look at this program:

```javascript
function total(prices, discount) {
  let sum = 0;
  for (const price of prices) {
    sum += price;
  }
  return sum;
}

console.log(total([200, 950], 50));
```

Output:
```text
1150
```

It runs without an error, and it is wrong: the discount is ignored. ESLint reports `'discount' is defined but never used`, and that line leads you straight to the bug. A linter does not know what you wanted. It knows that a parameter which nobody reads is suspicious.

### The formatter

A **formatter** rewrites the layout: spaces, line breaks, quotes, commas. Prettier is the usual one. It never changes what the program does. You give it this:

```text
function total( prices ){
    return prices.filter(p=>p>0)
  .reduce((sum,p)=>sum+p,0) }
```

It gives back this:

```javascript
function total(prices) {
  return prices.filter((p) => p > 0).reduce((sum, p) => sum + p, 0);
}
```

Prettier throws your layout away and prints the program again in its own style. So two people who write the same code in different ways get exactly the same file.

### Who finds what

| Problem | Prettier | ESLint |
|---|---|---|
| Spaces, line length, quotes | fixes it | leaves it to the formatter |
| Unused variable | no | yes |
| `if (total = 0)` instead of `===` | no | yes |
| `==` instead of `===` | no | yes, if you turn the rule on |
| Wrong result of a calculation | no | no |
| Wrong type passed to a function | no | no, this is the job of TypeScript |

The last two rows matter. A linter does not replace tests or types. It removes a layer of simple mistakes, so that people can look at the difficult ones.

### What a team gains

- **Fewer comments about style.** Nobody writes "missing space" in a review again.
- **Small differences.** If every file always has the same format, a change of one line shows as one line.
- **Early feedback.** The editor marks a mistake while you type, minutes before a test would find it.
- **Shared knowledge.** A rule with a good message teaches a new colleague why something is a problem.

ESLint could also check layout in the past, with hundreds of small rules. Its authors have moved these rules out of the core, because a formatter does the job better. So the division is clear today: Prettier for the look, ESLint for the meaning.

### Exercise

Which of the two tools would report each of these, if any? (a) A line of 160 characters. (b) A `return` followed by more code. (c) A price that is calculated without tax. (d) A file that mixes single and double quotes. (e) A variable `user` that is used but was never created.

### Solution

(a) and (d) are layout, so Prettier rewrites them. (b) is a likely mistake: ESLint has the rule `no-unreachable`. (e) is found by ESLint's rule `no-undef`. (c) is found by neither. The code is valid and looks normal, and only a test that knows the expected price can catch it.

### Key points

- ESLint looks at the meaning and reports likely mistakes, and Prettier looks only at the layout.
- Neither runs your code.
- Prettier prints the program again and ignores your own layout.
- Tests and types are still needed.

### Questions

Question: What can ESLint find that Prettier never will?
Answer: ESLint looks at the structure of the code and reports likely mistakes, such as unused variables, code after a return, or an assignment inside a condition. Prettier changes only the layout and does not judge whether the code is right.

Question: Why does a team use a formatter with so few options?
Answer: The benefit comes from having one style, not from having the best one. Few options leave little to discuss, every file looks the same, and differences between versions show only real changes.

Question: ESLint reports no problems. What do you know about the program?
Answer: Only that it contains none of the patterns that the active rules look for. It can still calculate wrong results, call an interface in a wrong way, or fail with unusual input. You need tests, and types help as well.

## Installing ESLint and reading its report
The fastest way into ESLint is to run it on a small project and read what it says. You need Node and a folder with a `package.json`.

```bash
npm init @eslint/config@latest
```

This starts a short dialog: which files, which module system, TypeScript or not, which framework. It installs the packages as dev dependencies and writes a file `eslint.config.js`. By hand, the same takes two steps:

```bash
npm install -D eslint @eslint/js
```

```javascript
// eslint.config.js
import js from "@eslint/js";
import { defineConfig } from "eslint/config";

export default defineConfig([js.configs.recommended]);
```

The file uses `import`, so your `package.json` needs `"type": "module"`. Otherwise call the file `eslint.config.mjs`. The package `@eslint/js` contains the **recommended** set, a list of rules that find real mistakes and rarely disturb.

### The first run

Save this as `cart.js`:

```javascript
const discount = 5;
export function total(prices) {
  if (prices.length === 0) return 0;
  return prices.reduce((sum, p) => sum + p, 0);
  prices = [];
}
```

```bash
npx eslint .
```

```text
/home/you/shop/cart.js
  1:7  error  'discount' is assigned a value but never used  no-unused-vars
  5:3  error  Unreachable code                               no-unreachable

✖ 2 problems (2 errors, 0 warnings)
```

Each line has four parts: the place as line and column, the severity, the message, and the **name of the rule**. The name is the important part. With it you find the rule's documentation page, which shows wrong and right examples and the options.

The dot means "this folder and everything below". ESLint leaves out `node_modules` and `.git` on its own. Without further settings, it looks at files ending in `.js`, `.mjs` and `.cjs`.

### Severity and exit code

Every rule has one of three levels. `"off"` or 0 turns it off. `"warn"` or 1 reports it. `"error"` or 2 reports it and makes the command fail. The **exit code** of the command tells other programs the result:

| Exit code | Meaning |
|---|---|
| 0 | no errors, warnings are possible |
| 1 | at least one error |
| 2 | ESLint itself could not work, for example a broken configuration |

Build servers and Git hooks look only at this number.

### Automatic fixes

Some rules can repair the code:

```bash
npx eslint . --fix
```

ESLint applies a fix only if it should not change the behavior, for example `let` to `const` for a variable that never changes. The report says how many problems are fixable. For others, it only makes a **suggestion**, which you accept in the editor, because a person must decide. Removing an unused variable is one of them: maybe the variable is unnecessary, or maybe you forgot to use it.

> Commit your work before the first `--fix` on a project. Then you can look at the difference and undo it with one command.

### Scripts and the editor

Add the command to `package.json`, so that everyone runs it in the same way:

```json
{
  "scripts": {
    "lint": "eslint .",
    "lint:fix": "eslint . --fix"
  }
}
```

Then install the ESLint extension of your editor. It uses the ESLint and the configuration of the project, and it marks problems while you type. This is where the tool helps most, because the mistake is corrected in the moment you make it.

Do not install ESLint globally. A global version does not know the plugins of your project, and it may be another version than the one of your colleagues.

### Exercise

`npx eslint .` prints "Parsing error: Unexpected token <" for a file with JSX, and `echo $?` shows 1. Is this a mistake in the configuration or in the code? Which level of help do you need: a rule, a fix, or a setting?

### Solution

The code is right, but ESLint reads it as plain JavaScript, where a tag is not allowed. It cannot build the structure of this file, so no rule ran on it at all. You need a setting: turn on JSX in the language options, or use the configuration of the React or TypeScript plugin, which does it for you. A parsing error always means that the file was not checked.

### Key points

- `eslint.config.js` holds the configuration, and `js.configs.recommended` is a good start.
- A report line shows place, severity, message and rule name.
- Exit code 1 means errors in the code, and 2 means that ESLint itself failed.
- `--fix` repairs what is safe, and suggestions need your decision.

### Questions

Question: What is the difference between a fix and a suggestion in ESLint?
Answer: A fix should not change the behavior, so ESLint applies it automatically with --fix. A suggestion may change it, so it is only offered in the editor, and a person has to accept it.

Question: ESLint ends with exit code 2 in the build. What does this tell you?
Answer: ESLint could not do its work. The configuration is broken, a plugin is missing, or a pattern matched no file. It says nothing about the quality of the code. With code 1, ESLint worked and found errors.

Question: Why should ESLint be a dev dependency of the project?
Answer: Then its version is locked, and everyone, the editor and the build server use the same one with the same plugins. It is not needed when the program runs, so it belongs to the dev dependencies.

## The flat config, object by object
A real project has several kinds of files. Source code runs in the browser, tests use extra global names, scripts run in Node, and generated files should not be checked at all. The configuration must say what applies where. ESLint calls its format **flat config**, because it is one flat list.

```javascript
// eslint.config.js
import js from "@eslint/js";
import globals from "globals";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["dist/", "coverage/"]),
  js.configs.recommended,
  {
    files: ["src/**/*.js"],
    languageOptions: { globals: globals.browser },
    rules: {
      eqeqeq: "error",
      "no-console": "warn",
    },
  },
  {
    files: ["**/*.test.js"],
    languageOptions: { globals: globals.node },
    rules: { "no-console": "off" },
  },
]);
```

### How the list is read

For each file, ESLint goes through the list from top to bottom and collects every object that fits. Then it merges them. If two objects set the same rule, **the later one wins**. So the order is: general presets first, your own rules after them, exceptions at the end.

- An object **without** `files` applies to every file that is checked.
- An object **with** `files` applies only to files that match one of its patterns.
- `ignores` in the same object takes files out of that object.

The pattern `**/*.test.js` means: any folder at any depth, then a file with this ending. Patterns are relative to the folder of the config file.

### Leaving files out completely

`globalIgnores` removes files from the whole run. In older examples you see an object that contains only `ignores`, which has the same effect. This is a famous trap. As soon as another key stands beside it, `ignores` limits only that one object, and the folder is checked by all others. The function `globalIgnores` makes the intention clear.

ESLint does not read `.gitignore` by itself. The package `@eslint/compat` has a function `includeIgnoreFile` that turns it into a config object.

### Language options

`languageOptions` describes the language of the files:

- `globals` lists names that exist without an import, such as `document` or `process`. The rule `no-undef` needs this. The package `globals` contains ready lists for browsers, Node and test tools.
- `sourceType` is `module` or `commonjs`. For `.js` files the default is `module`.
- `parserOptions: { ecmaFeatures: { jsx: true } }` allows JSX.
- `parser` replaces the parser, for example for TypeScript.

### Rules with options

A rule can be given as a list. The first entry is the level, and the rest are options:

```javascript
const rules = {
  "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
  "max-depth": ["warn", 3],
};
```

The first line allows unused parameters if their name starts with an underscore, which is a common agreement. If a later object sets only the level, `"no-unused-vars": "warn"`, the options of the earlier one stay. If it gives a list with options, they are replaced completely.

### Plugins

A **plugin** is a package with additional rules. You import it and choose the prefix under which its rules appear:

```javascript
import unicorn from "eslint-plugin-unicorn";

const config = {
  plugins: { unicorn },
  rules: { "unicorn/prefer-node-protocol": "error" },
};
```

Many plugins also offer ready sets, which you put into the list like `js.configs.recommended`. In an object with `files`, the key `extends` applies a set to these files only: `{ files: ["src/**"], extends: [plugin.configs.recommended] }`.

### Old and new format

Before version 9, the configuration was a file `.eslintrc.json` or `.eslintrc.js`, with keys such as `env` and `overrides`, and files in subfolders were added on top. ESLint 10 no longer reads this format. Many articles and answers still show it. If you see `env: { browser: true }`, it is old, and today it is `globals.browser`.

### Which settings apply?

When a rule surprises you, do not guess. Two commands show the truth:

```bash
npx eslint --print-config src/cart.js    # the merged settings for one file
npx eslint --inspect-config              # an interactive view in the browser
```

### Exercise

The configuration below should ignore `legacy/`. ESLint still reports errors in `legacy/old.js`. Why? Write the correction.

```javascript
export default [
  { ignores: ["legacy/"], rules: { eqeqeq: "error" } },
  js.configs.recommended,
];
```

### Solution

The first object has a second key, `rules`. So its `ignores` applies only to this object: `eqeqeq` is not used in `legacy/`, but the recommended rules are. Put the ignore into an object of its own.

```javascript
export default defineConfig([
  globalIgnores(["legacy/"]),
  js.configs.recommended,
  { rules: { eqeqeq: "error" } },
]);
```

### Key points

- All objects that match a file are merged, and later ones win.
- `ignores` alone in an object works globally, and beside other keys it does not.
- `languageOptions.globals` names what exists without an import.
- `--print-config` shows the merged result for one file.

### Questions

Question: Two objects in a flat config set the same rule for the same file. Which one counts?
Answer: The later object in the list wins, because matching objects are merged in order. That is why shared presets come first and your own changes after them.

Question: What is the difference between ignores in its own object and ignores beside rules?
Answer: Alone, it removes the files from the whole run. Beside other keys, it only limits this one object, and other objects still apply to the files. The helper globalIgnores avoids the confusion.

Question: You find a blog post with env and overrides in .eslintrc.json. Can you use it?
Answer: Not directly. This is the old format, which ESLint 10 does not read any more. env becomes languageOptions.globals, overrides become objects with files, and extends becomes entries in the list or the extends key of defineConfig.

## Formatting with Prettier
Prettier has one job: read a file, throw the layout away, and print it again. You install it, run it once over everything, and then never think about layout again.

```bash
npm install -D --save-exact prettier
npx prettier --write .
npx prettier --check .
```

`--write` changes the files. `--check` changes nothing. It lists the files that are not formatted and ends with an error code, so it is made for build servers.

```text
Checking formatting...
[warn] src/cart.js
[warn] Code style issues found in the above file. Run Prettier with --write to fix.
```

The option `--save-exact` matters more here than for other packages. A new version of Prettier can format some code differently. If two people have two versions, each undoes the work of the other. So all must have exactly the same one.

Prettier understands JavaScript, TypeScript, JSX, CSS, HTML, JSON, Markdown, YAML and more. Other languages are added with plugins.

### What it decides and what you decide

```javascript
const order = {id: 7, items: ["pen","book"], address: {city: "Pune", zip: "411001"}}
console.log(order.items.length)
```

Output:
```text
2
```

Prettier turns the first line into this, because it is longer than 80 characters with the right spaces:

```javascript
const order = {
  id: 7,
  items: ["pen", "book"],
  address: { city: "Pune", zip: "411001" },
};
```

There is one place where your input counts. If you put a line break after the opening brace of an object, Prettier keeps the object on several lines, even if it would fit on one. Remove that break, and the object is joined again. Empty lines are kept too, but never more than one in a row.

### Options

The configuration is a file `.prettierrc`:

```json
{
  "printWidth": 100,
  "singleQuote": true,
  "overrides": [
    { "files": "*.md", "options": { "proseWrap": "always" } }
  ]
}
```

| Option | Default | Meaning |
|---|---|---|
| `printWidth` | 80 | the length at which lines should break |
| `tabWidth` | 2 | spaces per level |
| `useTabs` | false | tabs instead of spaces |
| `semi` | true | semicolons at the end |
| `singleQuote` | false | single instead of double quotes |
| `trailingComma` | `"all"` | a comma after the last entry on its own line |
| `arrowParens` | `"always"` | `(x) => x` instead of `x => x` |
| `endOfLine` | `"lf"` | the characters at the end of a line |

`printWidth` is a goal and not a strict limit. Some lines get longer, for example a long text, because Prettier never splits a string.

Trailing commas look strange to newcomers. Their reason is the difference view: if you add an entry at the end, only one line changes instead of two.

Settle these options in ten minutes and do not open the discussion again. The defaults are a good choice, because most people know them.

Even without a Prettier file, Prettier reads `.editorconfig` if there is one, and takes over the indentation, the line length and the line ending.

### Leaving something out

Files and folders go into `.prettierignore`, with the same patterns as `.gitignore`. Files in `.gitignore` are left out already. Typical entries are generated code and lock files.

For one piece of code there is a comment:

```javascript
// prettier-ignore
const rotate = [
  0, -1,
  1,  0,
];
console.log(rotate.length);
```

Output:
```text
4
```

The matrix keeps its two rows. Use this rarely, for tables and matrices where the position has a meaning.

### Line endings

On Windows, Git may write files with the characters CR and LF at the end of each line. Prettier expects LF alone, and then `--check` reports every file on that machine. Fix the cause with a file `.gitattributes` that contains `* text=auto eol=lf`, instead of setting `endOfLine` to `auto`.

### The first big change

Formatting an old project changes nearly every file. Do it in one commit that contains nothing else, and merge open branches before it if possible. `git blame`, which shows who changed a line last, would now point to this commit everywhere. Write its hash into a file `.git-blame-ignore-revs` and run `git config blame.ignoreRevsFile .git-blame-ignore-revs`. Then blame skips it.

### Exercise

Two developers get different results for the same file. Both ran `prettier --write`. Name three possible reasons and how to check each.

### Solution

They have different versions: compare `npx prettier --version`, and pin the exact version. They use different settings: `npx prettier --find-config-path src/cart.js` shows which file is used, and an editor may use its own settings when it finds no file. Or the lines end differently: `git ls-files --eol` shows it. A fourth reason is a plugin that only one of them has installed.

### Key points

- `--write` formats, and `--check` only reports.
- Pin the exact version, because a new one can format differently.
- Choose options once, and keep the defaults if you have no strong reason.
- Format an old project in a separate commit and hide it from `git blame`.

### Questions

Question: Why should Prettier be installed with an exact version?
Answer: Small releases can change how some code is printed. With a range, two people may get different versions and reformat each other's files, and the check in the build may fail without a change. The exact version keeps the result the same everywhere.

Question: Is printWidth a maximum line length?
Answer: No, it is the length that Prettier aims for when it decides where to break. Some things cannot be broken, such as a long string or address, so a line can be longer. If you need a strict limit, a lint rule would have to report it.

Question: How do you introduce Prettier into a project with ten years of history?
Answer: I agree on the few options, format everything in one commit without other changes, and announce it, so that open branches can be merged before. The commit goes into .git-blame-ignore-revs. From then on a check in the build keeps every file formatted.
