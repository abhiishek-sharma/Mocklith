---
title: In depth
level: advanced
---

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

### Key points

- Whether a call returns a promise depends on the type of the function, which may be defined in another file.

### Questions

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

### Key points

- Reviewers can trust that it holds no change in behavior, and blame can be told to skip it.

### Questions

Question: Why should the big formatting change be a commit of its own?
Answer: Reviewers can trust that it holds no change in behavior, and blame can be told to skip it. If it were mixed with real edits, those would be hidden among thousands of layout changes.
