---
title: Rules and workflow for a team
level: intermediate
---

## Rules worth understanding
ESLint has nearly three hundred rules in its core and thousands in plugins. You do not need to know them all. You should understand the ones that find real bugs, because interviewers ask what a linter has found for you, and because a good configuration is a choice and not a copy.

### Rules in the recommended set

| Rule | Finds |
|---|---|
| `no-undef` | a name that was never created, often a typing mistake |
| `no-unused-vars` | a variable or import that nobody reads |
| `no-cond-assign` | `if (total = 0)` |
| `no-unreachable` | code after `return` or `throw` |
| `no-fallthrough` | a `case` without `break` that runs into the next one |
| `no-dupe-keys` | the same key twice in an object |
| `no-unsafe-finally` | a `return` in `finally` that swallows an error |
| `use-isnan` | `x === NaN`, which is always false |
| `valid-typeof` | `typeof x === "strnig"` |
| `no-async-promise-executor` | `new Promise(async ...)`, which loses errors |

Two of them, run as a program:

```javascript
function shipping(zone) {
  let cents = 0;
  switch (zone) {
    case "local":
      cents = 300;
    case "far":
      cents = 900;
  }
  return cents;
}

console.log(shipping("local"));
console.log(Number("abc") === NaN, Number.isNaN(Number("abc")));
```

Output:
```text
900
false true
```

The local price is 900 instead of 300, because the `break` is missing. `no-fallthrough` and `use-isnan` report both lines.

### Good additions

The recommended set is careful. These rules are not in it, and many teams turn them on:

- `eqeqeq` asks for `===`. The short form `==` converts types first, so `0 == ""` is true. With the option `{ null: "ignore" }` it allows `value == null`, a common short test for both `null` and `undefined`.
- `array-callback-return` finds a `map` or `filter` whose function returns nothing.
- `no-shadow` reports an inner variable with the same name as an outer one, which is easy to mix up.
- `prefer-const` asks for `const` if a variable never changes. A reader then knows that a `let` really changes.
- `no-param-reassign` forbids changing a parameter. With the option `{ props: true }` also its fields.
- `require-atomic-updates` looks for values that may change during an `await`. It reports false alarms, so try it first.

```javascript
const names = ["pen", "book"].map((item) => {
  item.toUpperCase();
});
console.log(names);
```

Output:
```text
[ undefined, undefined ]
```

The braces start a function body, and the `return` is missing. `array-callback-return` finds this at once.

### Rules that limit

`complexity`, `max-lines-per-function` and `max-depth` count something. A function with twenty branches is hard to test, so the idea is good. But a number does not know whether the code is clear. People split a good function in two just to satisfy the rule. Use these as warnings for a conversation, or with a high limit against extremes.

`no-restricted-imports` and `no-restricted-syntax` are the most underrated rules. They forbid what you name, with your own message:

```javascript
const rules = {
  "no-restricted-imports": [
    "error",
    { name: "moment", message: "Use src/dates.js instead." },
  ],
  "no-restricted-syntax": [
    "error",
    {
      selector: "MemberExpression[object.name='process'][property.name='env']",
      message: "Read settings through src/config.js.",
    },
  ],
};
```

The `selector` describes a piece of the program's structure, in a form similar to CSS. With these two rules you write down agreements of your team without a plugin.

### How to choose

Start with the recommended set. Add a rule when a real bug or a repeated review comment asks for it. Ask three questions: Does it find mistakes, or only taste? How often is it wrong? Can it repair the code itself? A set of 400 rules copied from a famous company leads to daily small fights and many disable comments.

### Exercise

For each comment from past reviews, name a rule: (a) "You forgot the return in filter." (b) "Please do not import from the internal folder of the billing module." (c) "`user` here hides the outer `user`." (d) "This function name is unclear."

### Solution

(a) `array-callback-return`. (b) `no-restricted-imports` with a pattern such as `**/billing/internal/*`. (c) `no-shadow`. (d) No rule. Whether a name is clear depends on its meaning, so this stays a task for people. Rules can only check the form of a name.

### Key points

- The recommended set finds real mistakes with few false alarms.
- `eqeqeq`, `array-callback-return` and `no-shadow` are useful additions.
- `no-restricted-imports` and `no-restricted-syntax` turn team agreements into checks.
- Add a rule for a reason, not because a list contains it.

### Questions

Question: Name three ESLint rules that find real bugs, and say what they find.
Answer: no-fallthrough finds a case without break that runs into the next one. array-callback-return finds a map or filter function without a return. no-cond-assign finds an assignment where a comparison was meant. All three describe code that runs without an error and gives a wrong result.

Question: Why is no-async-promise-executor useful?
Answer: If the function given to new Promise is async and throws, the error rejects the promise of that function, which nobody holds. The outer promise stays pending forever. The rule reports the pattern, and usually the wrapper is not needed at all.

Question: How would you decide whether to turn on a rule that limits the length of functions?
Answer: I would look at how many places it reports and whether these are really hard to read. A high limit against extreme cases is fine. A low limit creates artificial splits, so I would use a warning or leave the matter to reviews.

## Exceptions, warnings and suppressions
A rule is right in most cases and wrong in some. If you have no good way to handle exceptions, one of two things happens. People turn the rule off everywhere, or they fill the code with comments that nobody understands. ESLint offers several tools, from narrow to wide.

### One line, one rule, one reason

```javascript
// eslint-disable-next-line no-console -- this script prints its result
console.log("import finished");
```

Output:
```text
import finished
```

The comment names the rule, applies only to the next line, and gives a reason after two hyphens. All three parts matter. A reader in a year sees what was accepted and why. The form `// eslint-disable-line no-console` stands at the end of the same line.

For a block there is a pair:

```javascript
/* eslint-disable no-bitwise -- the protocol uses bit flags */
const READ = 1;
const WRITE = 2;
const rights = READ | WRITE;
/* eslint-enable no-bitwise */
console.log(rights);
```

Output:
```text
3
```

Without the second comment, the rule stays off until the end of the file. And `/* eslint-disable */` without a name turns off **every** rule. Then the file is never checked again, and nobody notices.

ESLint warns about a disable comment that suppresses nothing. Such leftovers appear when the code changes. Delete them, or let `--fix` do it.

### An exception for many files

If a rule does not fit a kind of file, say so in the configuration and not in each file. `no-console` is off for scripts and tests, or `no-unused-expressions` for tests with a certain assertion style. If you see the same disable comment for the third time, move it to the configuration, or ask whether the rule fits your team at all.

### Why warnings rot

A warning does not stop anything. So a project collects 5, then 80, then 600. In a list of 600, nobody sees number 601, even if it is a serious one. A useful rule for teams is: a rule is either `"error"` or `"off"`. `"warn"` is only for a time of change, with a date.

If you keep warnings, limit them in the build:

```bash
npx eslint . --max-warnings 0
```

Now one warning lets the command fail, while the editor still shows it in a milder color.

### Turning on a rule in a large old project

You want `no-unused-vars` as an error, and it reports 900 places. You cannot repair them today, but you want to stop new ones from today on. **Bulk suppressions** solve this:

```bash
npx eslint . --suppress-rule no-unused-vars
```

ESLint writes a file `eslint-suppressions.json`. It holds the number of accepted problems for each file and rule. Commit it. From now on, the old places are quiet, and one more in any file is an error:

```json
{
  "src/cart.js": {
    "no-unused-vars": { "count": 3 }
  }
}
```

When you repair some, ESLint fails with a note that suppressions are left over, and `--prune-suppressions` lowers the count. So the number can only go down. `--suppress-all` accepts all present errors at once. Only rules with the level `error` are covered.

This is much better than 900 disable comments, because your source stays clean and the list of debts stands in one place.

### Forbidding exceptions

For security rules, a team may want no silent exceptions. `--no-inline-config` ignores all comments, for example in a separate check. The plugin `@eslint-community/eslint-plugin-eslint-comments` can demand a rule name and a description in every disable comment.

### Exercise

A file starts with `/* eslint-disable */`. After you delete the line, ESLint reports 14 problems: 12 times `eqeqeq`, once `no-undef`, and once `no-unreachable`. What do you do, in which order?

### Solution

Look at the two single ones first, because they are probably real bugs that the comment has hidden: a name that does not exist, and code that never runs. Fix them. Then change the comparisons. Each `==` that becomes `===` can change the behavior, so check with tests which types arrive there. If there is no time for all twelve, suppress only `eqeqeq` for this file through the suppressions file, so that every other rule is active again.

### Key points

- Turn off one named rule for one line, with a reason after `--`.
- A bare `eslint-disable` hides real mistakes for years.
- Use error or off, and limit warnings with `--max-warnings 0`.
- Bulk suppressions let you turn on a rule today and repair old code later.

### Questions

Question: Why is a disable comment without a rule name a bad idea?
Answer: It turns off every rule for that place, so real mistakes that other rules would find stay hidden. Name the one rule and give a reason, so that readers know what is accepted and why.

Question: You want to enable a strict rule, but it reports 900 old problems. How do you proceed?
Answer: I set it to error and record the existing problems with ESLint's bulk suppressions. New problems then fail at once, and the recorded count can only shrink. The team repairs old places when it touches the files, or in planned small steps.

Question: What is wrong with leaving rules on "warn"?
Answer: Warnings do not stop the build, so they pile up until nobody reads them, and an important one is lost in the mass. I prefer error or off. A warning makes sense for a short time of change, or together with --max-warnings 0.

## Running both tools together, also in the editor
ESLint and Prettier can get in each other's way. A lint rule demands single quotes, Prettier writes double ones, and every save starts the fight again. With a clear division and two settings, you never see this.

### Turning off rules about layout

Some presets and plugins contain rules about layout, for example from the time before formatters. The package `eslint-config-prettier` contains no rules of its own. It only switches such rules off:

```bash
npm install -D eslint-config-prettier
```

```javascript
// eslint.config.js
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import prettier from "eslint-config-prettier/flat";

export default defineConfig([
  js.configs.recommended,
  prettier,
]);
```

It stands **after** all presets, because later entries win. Your own rules may come after it, as long as none of them is about layout. To check, the package has a small command: `npx eslint-config-prettier src/cart.js` lists rules that are in conflict.

If you use only the recommended set of ESLint and typescript-eslint, there is no conflict today. The package costs nothing and protects you from the next preset.

### Two commands, not one

There is also `eslint-plugin-prettier`, which runs Prettier inside ESLint and reports each difference as a lint error. It gives you a single command. The price: linting gets slower, and the editor marks a missing space in red while you are still typing the line. So the better way is to keep them separate:

```json
{
  "scripts": {
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "lint": "eslint .",
    "check": "npm run format:check && npm run lint"
  }
}
```

If you run both with automatic repair, run ESLint first and Prettier after it. A lint fix can leave code in an ugly layout, and Prettier cleans it up.

### The editor

Every common editor has an extension for both tools. The aim is: format when saving, and mark lint problems while typing. For VS Code, a project can store this in `.vscode/settings.json`:

```json
{
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": "explicit"
  },
  "prettier.requireConfig": true
}
```

- `editor.defaultFormatter` avoids that another extension formats the file.
- `source.fixAll.eslint` applies the safe fixes of ESLint when you save by hand.
- `prettier.requireConfig` formats only in projects that have a Prettier configuration. Otherwise you would reformat foreign projects by accident.

Commit this file, together with `.vscode/extensions.json`, which recommends the two extensions to new colleagues.

### When the editor and the command disagree

This is the most frequent complaint. Go through it in order:

1. Does the terminal, in the project's folder, give the result that you expect? If not, the configuration is wrong, and the editor is innocent.
2. Is the right folder open in the editor? If you open a folder above or below the project, the extension may not find the configuration or the packages.
3. Read the log of the extension. For ESLint in VS Code it is in the output panel. A missing plugin is reported there and not in your code.
4. Restart the ESLint server of the editor after you changed the configuration or installed packages.
5. Look for personal settings of the user that override those of the project.

### What belongs in no tool

Agree on the few things that remain, such as names of files or where tests stand, in a short text. If somebody asks about spaces, the answer is always: whatever Prettier does.

### Exercise

After each save, `const name = 'pen'` becomes `"pen"` and then the editor marks it red with the rule `quotes`. The configuration is `[prettier, js.configs.recommended, companyRules]`, and `companyRules` contains `quotes: ["error", "single"]`. Find the cause and two possible corrections.

### Solution

Prettier writes double quotes, and the company rules demand single ones. `eslint-config-prettier` would switch the rule off, but it stands first, so the later `companyRules` turns it on again. Move `prettier` to the end. Then the layout is decided by Prettier alone. If the company really wants single quotes, set `"singleQuote": true` in `.prettierrc` in addition. Both together are the clean solution.

### Key points

- `eslint-config-prettier` only turns rules off, and it stands after the presets.
- Run Prettier and ESLint as two commands, with ESLint's fixes first.
- Format on save, and keep the editor settings in the repository.
- If the editor disagrees, compare with the terminal first.

### Questions

Question: Why does the Prettier entry go at the end of the ESLint config?
Answer: Later entries win. It only turns off layout rules, so it must come after the presets that turn them on, or the two tools would keep disagreeing.

Question: What is the difference between eslint-config-prettier and eslint-plugin-prettier?
Answer: The config switches off lint rules that conflict with Prettier. The plugin runs Prettier as a lint rule and reports differences as errors. The first is recommended, and the second makes linting slower and noisier.

Question: ESLint works in the terminal, but the editor shows nothing. What do you check?
Answer: Whether the project folder itself is open, whether the extension is installed and active, and what its log says. Often a plugin cannot be loaded, or the editor was started before the packages were installed. Restarting the ESLint server helps after a change.

## Git hooks and automatic checks
A check that depends on people remembering it will be forgotten. So the tools run at three points: in the editor while typing, before a commit, and on the build server. Each point has another task.

| Point | Speed | Task |
|---|---|---|
| Editor | instant | help the author |
| Before the commit | a few seconds | catch what was missed, only in changed files |
| Build server | minutes | the only binding check, for the whole project |

The last one is the only one that nobody can skip. The first two exist to save time.

### Hooks with changed files only

Git can run a program before each commit, called a **pre-commit hook**. If this program fails, the commit does not happen. Checking the whole project each time would take too long, so the tool `lint-staged` runs commands only on the **staged** files, the ones that are part of this commit. The tool `husky` installs the hook for everybody who runs `npm install`.

```bash
npm install -D husky lint-staged
npx husky init
echo "npx lint-staged" > .husky/pre-commit
```

```json
{
  "scripts": { "prepare": "husky" },
  "lint-staged": {
    "*.{js,ts,jsx,tsx}": ["eslint --fix --max-warnings 0", "prettier --write"],
    "*.{json,md,css,yml}": "prettier --write"
  }
}
```

npm runs `prepare` after an install in the project, and this connects the hook. `lint-staged` adds the file names to each command, and adds the repaired files to the commit. Commands in a list run one after the other, so Prettier has the last word.

Files that you staged only in part are handled as well: the rest of your change is put aside during the run and brought back afterwards.

### Limits of hooks

- `git commit --no-verify` skips them. So they are no protection, only a service.
- They must be fast. If a commit takes 30 seconds, people learn the option above. Type checks and tests of the whole project belong to the build server.
- A linter that sees only one file can miss problems that this change causes in others, for example with rules that use types.

### The build server

```yaml
jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npx prettier --check .
      - run: npx eslint . --max-warnings 0
```

`npm ci` guarantees the locked versions of both tools. Use `--check` here and never `--write`. A build server that repairs code and commits it creates commits that nobody has reviewed, and conflicts for the author.

Protect the main branch, so that a change can be merged only when this job is green.

### Reports for tools

`eslint . --format json --output-file lint.json` writes the results as data, which other tools can read. Further formats exist as packages. Many platforms show each problem directly at the line of the pull request, which is easier to read than a log.

### When the check fails only on the server

The usual reasons are: a different version, because someone uses a global tool; generated files that exist only in one place, so rules about imports give other results; line endings; and a cache. Run exactly the same commands after `npm ci` in a fresh clone, and the difference shows itself.

### Exercise

A team has a hook that runs `eslint .`, `tsc` and all tests. A commit takes 70 seconds, and half of the team uses `--no-verify`. The build server runs only the build. Improve the setup.

### Solution

Move the binding checks to the server: format check, lint for everything, `tsc` and tests, as steps that must be green before a merge. Reduce the hook to `lint-staged` with `eslint --fix` and `prettier --write` for the staged files, so that it needs a few seconds. Then there is no reason to skip it, and skipping it does no harm, because the server checks everything anyway.

### Key points

- Only the build server is binding, because hooks can be skipped.
- `lint-staged` checks just the files of the commit and keeps the hook fast.
- Use `prettier --check` and `eslint --max-warnings 0` on the server.
- Never let the server change code on its own.

### Questions

Question: Why do you need checks on the build server if every developer has a pre-commit hook?
Answer: Hooks run on the developer's machine and can be skipped with --no-verify, or they may not be installed. They also check only the changed files. The server checks the whole project in a clean environment, and the main branch can demand a green result.

Question: What does lint-staged do?
Answer: It takes the list of staged files, runs the configured commands on those that match a pattern, and adds the automatic repairs to the commit. So a commit is checked in seconds, regardless of the size of the project.

Question: Should the build server run prettier --write and commit the result?
Answer: I would not do it. The author's branch changes behind their back, which leads to conflicts, and unreviewed commits appear. It is better to fail with a clear message and let the author run one command.

## TypeScript, React and other files
Out of the box, ESLint understands JavaScript. Most projects contain more: types, JSX, JSON, CSS. Each needs a **parser**, which turns the text into a structure, and rules that know the language.

### TypeScript

The project `typescript-eslint` supplies both parts in one package:

```bash
npm install -D eslint @eslint/js typescript typescript-eslint
```

```javascript
// eslint.config.js
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  js.configs.recommended,
  tseslint.configs.recommended,
]);
```

The set does three things. It uses its parser for `.ts` and `.tsx` files. It turns off core rules that the TypeScript compiler already covers, such as `no-undef`. And it adds rules of its own, for example:

| Rule | Reports |
|---|---|
| `no-explicit-any` | the type `any`, which switches checking off |
| `no-unused-vars` | the same as the core rule, but it understands types |
| `ban-ts-comment` | `@ts-ignore` without a reason |
| `no-non-null-asserted-optional-chain` | `order?.items!`, which can lie |

All of them have the prefix `@typescript-eslint/`. If a rule exists in both places, use only the version with the prefix. Otherwise you get two reports, or a false one, because the core rule does not know types.

ESLint does not replace the compiler. It does not report that you pass a text to a function that wants a number. Run `tsc --noEmit` as well.

### React

```javascript
import reactHooks from "eslint-plugin-react-hooks";

const reactConfig = {
  files: ["src/**/*.{jsx,tsx}"],
  extends: [reactHooks.configs.flat.recommended],
};
```

This plugin is the most valuable one for React. `rules-of-hooks` reports a hook inside a condition or a loop, which breaks React's bookkeeping. `exhaustive-deps` reports a value that an effect uses but does not list:

```jsx
useEffect(() => {
  loadOrders(customerId);
}, []);
```

The effect runs only once and keeps the first `customerId`. When the user chooses another customer, the page shows the old orders. The rule asks you to add `customerId` to the list. If adding it causes an endless loop, the cause is usually an object or function that is created anew in each render. Repair that, and do not silence the rule.

`eslint-plugin-jsx-a11y` checks accessibility, for example pictures without a text for blind users, or a `div` that can be clicked but not reached with the keyboard.

### Imports

The rules of `eslint-plugin-import-x`, a maintained relative of the older `eslint-plugin-import`, look at the connections between files: imports that do not exist, circular imports, packages that are not listed in `package.json`. The last one finds phantom dependencies. These rules read many files, so they are among the slowest.

### Other languages

ESLint can also check files that are not JavaScript. There are official plugins for JSON, Markdown and CSS. An object then names the language:

```javascript
import json from "@eslint/json";

const jsonConfig = {
  files: ["**/*.json"],
  ignores: ["package-lock.json"],
  plugins: { json },
  language: "json/json",
  extends: ["json/recommended"],
};
```

It reports duplicate keys, for example, which JSON readers accept silently. Rules for JavaScript must not run on such files. If `js.configs.recommended` has no `files`, it applies to them too and can fail with strange errors. So limit it: `{ files: ["**/*.{js,mjs,ts,tsx}"], extends: [js.configs.recommended] }`.

### Vue, Svelte and Astro files

These files contain several languages in one. Their plugins bring a parser that separates the parts and passes the script to the TypeScript parser. Use the ready configuration of the plugin, because the order of the parsers is easy to get wrong.

### Exercise

A React project uses TypeScript. `npx eslint .` reports "Parsing error: Unexpected token interface" in `src/types.ts`. The configuration contains only `js.configs.recommended`. Explain the message and correct the configuration.

### Solution

The default parser knows only JavaScript, and `interface` is not part of it. The file was therefore not checked at all. Add the TypeScript configuration, which brings its own parser:

```javascript
export default defineConfig([
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ["src/**/*.tsx"],
    extends: [reactHooks.configs.flat.recommended],
  },
]);
```

### Key points

- `typescript-eslint` brings the parser and the rules for TypeScript, and `tsc` still checks the types.
- Use the version of a rule with the prefix instead of the core rule.
- `rules-of-hooks` and `exhaustive-deps` find real React bugs.
- Limit JavaScript rules with `files` when you check other languages too.

### Questions

Question: Do you still need ESLint if the project uses TypeScript in strict mode?
Answer: Yes. The compiler checks whether types fit. ESLint finds patterns that are allowed by the types but probably wrong, such as a promise that nobody awaits, missing effect dependencies or a forgotten return in a switch. The two complement each other.

Question: What does the rule exhaustive-deps protect against?
Answer: Against an effect or callback that uses old values. If a value from the component is used inside but not listed, React does not run the effect again when it changes, and the code works with a stale value.

Question: What does "Parsing error" in an ESLint report mean?
Answer: The parser could not understand the file, so no rule has checked it. Either the code has a syntax error, or the wrong parser is used, for example the JavaScript parser for a TypeScript file.
