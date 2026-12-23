---
title: ESLint and Prettier
group: tools
summary: Catch JavaScript mistakes early and stop arguing about code style.
aliases: ESLint, Prettier, JavaScript linter, typescript-eslint
---

# Basic

## A linter and a formatter do different jobs
Both tools read your code without running it, but they answer different questions. Prettier is a formatter. It rewrites spaces, line breaks and quotes in one fixed style, and it never changes what the code does. ESLint is a linter. It looks for patterns that are probably mistakes, such as a variable that is never used, a condition that is always true or a promise that nobody handles. A formatter cannot find those, and a linter is not the best tool for line breaks. Use both, each for its own job. Prettier has few options on purpose. The benefit is that a team stops discussing style, and a diff shows only real changes.

```javascript
// Prettier would fix the spacing here.
// ESLint would report that "discount" is never used.
function total( prices ){
  const discount = 5
  return prices.reduce((sum,p)=>sum+p,0)
}
console.log(total([2, 9]));
```

Output:
```text
11
```

Question: What can ESLint find that Prettier never will?
Answer: ESLint looks at the meaning of the code and can report likely mistakes, such as unused variables or conditions that are always true. Prettier changes only the layout and does not judge whether the code is right.

## The flat config file
ESLint reads its settings from `eslint.config.js`. The file exports a list of objects, and each one can say which files it is for, which rules it sets and which plugins it uses. When several objects match a file, they are combined in order, and later ones win. This style is called flat config and has been the default since version 9. Many articles still show the older `.eslintrc` files, which cascade from folder to folder, so check which style an answer uses before you copy it. A rule can be `"off"`, `"warn"` or `"error"`. Only errors make the command fail. An object that holds nothing but `ignores` leaves files out for the whole project.

```javascript
// eslint.config.js
import js from "@eslint/js";

export default [
  { ignores: ["dist/"] },
  js.configs.recommended,
  {
    files: ["**/*.js"],
    rules: {
      eqeqeq: "error",
      "no-unused-vars": "warn",
    },
  },
];
```

Question: Two objects in a flat config set the same rule for the same file. Which one counts?
Answer: The later object in the list wins, because matching objects are combined in order. That is why shared presets come first and your own changes after them.

# Intermediate

## Using ESLint and Prettier together
Some lint rules are about layout, such as indentation or quotes. They can disagree with Prettier, and then each tool undoes the work of the other. The package `eslint-config-prettier` turns such rules off. Put it at the end of your config, so it wins over the presets before it. Then run the two tools as separate commands. It is possible to run Prettier as a lint rule, but that is slower and marks each small layout difference as an error while you type. In the editor, format on save. In the build, use `prettier --check`, which reports files that are not formatted and changes nothing.

```javascript
// eslint.config.js
import js from "@eslint/js";
import prettier from "eslint-config-prettier";

export default [
  js.configs.recommended,
  prettier, // last, so it turns off layout rules
];
```

Question: Why does the Prettier entry go at the end of the ESLint config?
Answer: Later entries win. It only turns off layout rules, so it must come after the presets that turn them on, or the two tools would keep disagreeing.

## Turning a rule off with care
Sometimes a rule is wrong for one line. Turn it off as narrowly as you can: name the rule, use the comment for the next line only, and add the reason after two hyphens. A bare `eslint-disable` at the top of a file switches off everything, also rules that would find a real bug next month. If the team turns off the same rule again and again, the rule does not fit, so change the config instead. Avoid leaving rules on "warn" for years. A list of three hundred warnings is ignored, and the new one that matters is lost in it. Make a rule an error, or turn it off. The option `--max-warnings 0` makes the build fail on warnings too.

```javascript
// eslint-disable-next-line no-console -- this script prints its result
console.log("import finished");
```

Output:
```text
import finished
```

Question: Why is a disable comment without a rule name a bad idea?
Answer: It turns off every rule for that place, so real mistakes that other rules would find stay hidden. Name the one rule and give a reason, so readers know what is accepted and why.

# Advanced

## Rules that need type information
A normal lint rule sees the shape of the code in one file. Some mistakes need more, such as a promise that nobody awaits. To see that, the rule must know that the function returns a promise, and that fact comes from the TypeScript compiler. The typescript-eslint project offers such rules. `no-floating-promises` and `no-misused-promises` find bugs that tests often miss, because the lost error shows up only when the call fails.

The price is speed, since the types of the whole project must be worked out first. Many teams accept it in the build and keep a faster set for quick checks. Turn the typed rules off for plain JavaScript files and config files that no `tsconfig.json` includes, or you get errors that a file was not found in the project. Lint results also depend on other files now: a changed return type in one file can cause a report in another. So a cache that checks only edited files can miss problems.

```javascript
// eslint.config.js
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  { files: ["**/*.js"], extends: [tseslint.configs.disableTypeChecked] },
);
```

Question: Why can a rule about unhandled promises not work from the text of one file alone?
Answer: Whether a call returns a promise depends on the type of the function, which may be defined in another file. The rule needs the compiler's type information for the project, and that is also why it is slower.

## Bringing the tools to an old codebase
Turning on fifty rules in a large old project gives thousands of errors, and people give up. Go in steps. First format everything with Prettier in one commit that contains nothing else, at a time with few open branches. Add that commit's id to a `.git-blame-ignore-revs` file, so `git blame` can skip it and still show who wrote a line. Then turn on rules one at a time, beginning with those that find bugs. Use `--fix` where a rule offers it, and review the result, because a fix can still be wrong for your case.

For rules with many old errors, record the existing ones and refuse only new ones. Recent ESLint versions can store them in a suppressions file for this purpose. Run the check in the build, since a hook on the developer's computer can be skipped. A hook that checks only staged files gives fast feedback, but it is a help and not the guard. When your project has its own rule, for example that a module must not import another, look for an existing rule such as `no-restricted-imports` before you write a plugin.

```bash
npx prettier --write .
git commit -am "Format all files with Prettier"
git rev-parse HEAD >> .git-blame-ignore-revs
git config blame.ignoreRevsFile .git-blame-ignore-revs
npx eslint . --suppress-all
```

Question: Why should the big formatting change be a commit of its own?
Answer: Reviewers can trust that it holds no change in behavior, and blame can be told to skip it. If it were mixed with real edits, those would be hidden among thousands of layout changes.
