---
title: Going further
level: intermediate
---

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

### Key points

- Later entries win.

### Questions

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

### Key points

- It turns off every rule for that place, so real mistakes that other rules would find stay hidden.

### Questions

Question: Why is a disable comment without a rule name a bad idea?
Answer: It turns off every rule for that place, so real mistakes that other rules would find stay hidden. Name the one rule and give a reason, so readers know what is accepted and why.
