---
title: The basics
level: basic
---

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

### Key points

- ESLint looks at the meaning of the code and can report likely mistakes, such as unused variables or conditions that are always true.

### Questions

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

### Key points

- The later object in the list wins, because matching objects are combined in order.

### Questions

Question: Two objects in a flat config set the same rule for the same file. Which one counts?
Answer: The later object in the list wins, because matching objects are combined in order. That is why shared presets come first and your own changes after them.
