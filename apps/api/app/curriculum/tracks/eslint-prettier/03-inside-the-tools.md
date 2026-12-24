---
title: Inside ESLint and Prettier
level: advanced
---

## How ESLint works inside
A rule such as `no-cond-assign` does not search the text for an equals sign. That would report strings and comments too. ESLint first turns the text into a structure and then walks through it. Once you have seen this, rule documentation makes sense, and you can write rules yourself.

### From text to tree

1. The **parser** splits the text into **tokens**, the smallest units: words, signs, numbers.
2. It builds an **abstract syntax tree**, short AST. Every part of the program becomes an object, called a **node**, with a `type` and with other nodes inside.
3. ESLint finds out which variables exist where and who uses them. This is the **scope analysis**.
4. It walks through the tree once. At each node it calls every rule that is interested in this type.
5. It removes reports that disable comments cover, applies fixes if asked, and prints the rest.

For `if (total = 0) clear();` the tree looks like this, shortened:

```text
IfStatement
  test: AssignmentExpression  operator "="
    left: Identifier  name "total"
    right: Literal  value 0
  consequent: ExpressionStatement
    expression: CallExpression
      callee: Identifier  name "clear"
```

Spaces and brackets are gone. The names of the node types belong to a common format named **ESTree**, which many tools share. Online viewers show you the tree for any code. They are the first place to look when you write a rule.

### A walk through the tree

This program contains the heart of a linter in a few lines. The tree is written by hand, because a parser would be too long here.

```javascript
const id = (name) => ({ type: "Identifier", name });
const tree = {
  type: "IfStatement",
  test: {
    type: "AssignmentExpression",
    left: id("total"),
    right: { type: "Literal", value: 0 },
  },
  consequent: { type: "CallExpression", callee: id("clear"), arguments: [] },
};

function visit(node, visitors) {
  visitors[node.type]?.(node);
  const values = Object.entries(node).filter(([key]) => key !== "parent");
  for (const child of values.flatMap(([, value]) => value)) {
    if (!child?.type) continue;
    child.parent = node;
    visit(child, visitors);
  }
}

visit(tree, {
  IfStatement(node) {
    if (node.test.type !== "AssignmentExpression") return;
    console.log("assignment in a condition:", node.test.left.name);
  },
  Identifier(node) {
    console.log(node.name, "inside", node.parent.type);
  },
});
```

Output:
```text
assignment in a condition: total
total inside AssignmentExpression
clear inside CallExpression
```

The object with functions is called a **visitor**. Every ESLint rule is one. All rules are visited in the same walk, so a further simple rule costs little time. Each node knows its `parent`, so a rule can look upwards.

### Scopes and references

To find an unused variable, the tree alone is not enough. The name `price` may exist in two functions and mean two different variables. The scope analysis connects each use of a name, a **reference**, with the variable it belongs to. A simple model:

```javascript
const code = [
  { does: "declare", name: "discount" },
  { does: "declare", name: "sum" },
  { does: "write", name: "sum" },
  { does: "write", name: "discount" },
  { does: "read", name: "sum" },
];

const variables = new Map();
for (const { does, name } of code) {
  if (does === "declare") variables.set(name, { reads: 0 });
  if (does === "read") variables.get(name).reads += 1;
}
for (const [name, { reads }] of variables) {
  if (reads === 0) console.log(`'${name}' is assigned a value but never used`);
}
```

Output:
```text
'discount' is assigned a value but never used
```

Writing to a variable does not count as use. That is why ESLint reports a variable that you only assign.

### What it cannot know

ESLint looks at one file at a time and does not run it. It does not know what an imported function returns, or whether a value is null at run time. Rules make careful guesses. Two consequences follow: some problems are not found, and some reports are wrong. The next lesson shows how types close a part of this gap.

### How fixes are applied

A fix is a small text change: replace the characters from position 24 to 29. ESLint collects all fixes, applies those that do not overlap, and runs the rules again on the new text, because a fix can make another one possible. It repeats this up to ten times. So one `--fix` can change a line several times, and very rarely two rules undo each other's work and leave a report behind.

### Exercise

Extend the visitor above in your head: write a visitor function for `CallExpression` that reports calls of `eval`. What does it report for `window.eval("x")`, where `callee` is a `MemberExpression`?

### Solution

```javascript
const visitors = {
  CallExpression(node) {
    if (node.callee.type === "Identifier" && node.callee.name === "eval") {
      console.log("do not call eval");
    }
  },
};
```

For `window.eval("x")` it reports nothing, because the callee is not an `Identifier` but a `MemberExpression` with the object `window` and the property `eval`. A complete rule checks both forms. This shows a general point: one idea can be written in several ways, and a rule sees only the shapes that its author thought of.

### Key points

- The parser turns the text into a tree of nodes with types.
- Rules are visitors, and one walk through the tree serves all of them.
- Scope analysis connects each use of a name with its variable.
- ESLint sees one file and never runs it, so it can miss problems and report false ones.

### Questions

Question: What is an AST, and why does a linter need it?
Answer: An abstract syntax tree describes the program as nested nodes with types, such as IfStatement or CallExpression. With it, a rule can ask about the meaning of the code and is not fooled by spaces, comments or strings, as a text search would be.

Question: Why does adding ten simple rules hardly slow ESLint down?
Answer: The file is parsed once and the tree is walked once. At each node, ESLint calls the rules that registered for this type. Parsing and plugins that read other files or types take much more time than simple rules.

Question: Why can a lint rule report something that is actually correct?
Answer: It knows only the shape of the code in one file. It does not know the values at run time or the purpose of the author. When a rule is wrong for one place, you turn it off there with a reason.

## Rules that need type information
An ordinary rule sees the shape of the code. Some of the most expensive bugs in JavaScript have a perfect shape:

```typescript
async function saveOrder(order: Order): Promise<void> {
  await database.insert(order);
}

function checkout(order: Order) {
  saveOrder(order);
  showMessage("Saved");
}
```

`saveOrder` returns a promise, and nobody waits for it. The message appears before the order is stored, and if the insert fails, no code in `checkout` notices. In the call `saveOrder(order)` nothing looks wrong. You see the mistake only if you know that the function returns a promise, and this may stand in another file.

### Asking the compiler

The TypeScript compiler knows the type of every expression in the project. `typescript-eslint` can pass this knowledge to rules, which is called **type aware linting**:

```javascript
// eslint.config.js
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  js.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
]);
```

`projectService` uses the same machinery as your editor. It finds the right `tsconfig.json` for each file.

### Rules that are worth the time

| Rule | Finds |
|---|---|
| `no-floating-promises` | a promise that nobody awaits or handles |
| `no-misused-promises` | an async function where a normal one is expected, `if (isValid())` without `await` |
| `await-thenable` | `await` in front of something that is no promise |
| `no-unsafe-argument`, `no-unsafe-return` | the type `any` that spreads through the code |
| `restrict-template-expressions` | an object in a text, which prints `[object Object]` |
| `switch-exhaustiveness-check` | a `switch` that forgets a case of a union type |
| `no-unnecessary-condition` | a test that is always true or always false |

The last two are not in the recommended set. If you start a promise on purpose without waiting, show it: `void sendStatistics();`. The rule accepts this form. Handle the error inside that function, because `void` only silences the rule.

### What happens to a lost promise

```javascript
async function save(order) {
  if (order.items.length === 0) throw new Error("empty order");
  return "stored";
}

process.on("unhandledRejection", (error) => {
  console.log("lost error:", error.message);
});

save({ items: [] });
console.log("Saved");
```

Output:
```text
Saved
lost error: empty order
```

The user reads "Saved", and the error arrives later, where nobody can connect it with the order. Without the handler, Node ends the whole process.

### The price

Before the first rule runs, TypeScript must work out the types of all files that are involved. In a large project this makes linting several times slower and needs much memory. There are ways to live with it:

- Use the typed rules on the build server and in the editor, and a configuration without them in the commit hook.
- Turn them off for files that belong to no `tsconfig.json`, such as configuration files: `{ files: ["**/*.js"], extends: [tseslint.configs.disableTypeChecked] }`.
- Keep the TypeScript project itself fast. Slow types make both slow.

If you see `was not found by the project service`, the file is not included in any `tsconfig.json`. Add it there, or turn the typed rules off for it. Do not answer by including everything in one giant project.

### Caches and types

`eslint --cache` checks only files that have changed. With typed rules this is not quite safe. If you change the return type of `saveOrder` from `void` to a promise, a problem appears in `checkout.ts`, which itself did not change, and the cache skips it. So run the full check without a cache at least on the main branch.

### Exercise

Which rule would find each problem, and does it need types? (a) `items.forEach(async (item) => { await save(item); }); done();` (b) `if (user.isAdmin)`, where `isAdmin` is an async method. (c) An unused import.

### Solution

(a) `no-misused-promises`: `forEach` ignores the promise that the function returns, so `done()` runs too early. It needs types, to know that `forEach` expects a function without a result. A `for...of` loop with `await` is the repair. (b) A method in a condition is always true. The TypeScript compiler reports this itself in strict mode, and `no-unnecessary-condition` does too, with types. Both the call and the `await` are missing. (c) `no-unused-vars`, which needs no types.

### Key points

- Some bugs are visible only if you know the type of an expression.
- `no-floating-promises` and `no-misused-promises` find errors that tests often miss.
- Typed rules are slower, so many teams use a faster set in the commit hook.
- With typed rules, a change in one file can cause a report in another, so a cache can miss it.

### Questions

Question: Why can a rule about unhandled promises not work from the text of one file alone?
Answer: Whether a call returns a promise depends on the type of the function, which may be defined in another file. The rule needs the compiler's type information for the project, and that is also why it is slower.

Question: What happens at run time when an async function is called without await and it fails?
Answer: The caller goes on as if everything had worked. The promise is rejected without a handler, which Node treats as an unhandled rejection and normally answers by ending the process. In a browser it only appears in the console. The user may have seen a success message already.

Question: How do you keep linting fast in a large TypeScript project?
Answer: I separate the rules that need types from those that do not. The quick set runs in the commit hook on changed files, and the full set on the build server and in the editor. I also measure with the TIMING variable and check that the TypeScript projects are not larger than needed.

## Writing and testing your own rule
Your team keeps making a mistake that no existing rule knows: a wrong use of an internal function, or a forbidden call in one folder. A rule of your own explains the problem at the moment it happens, and it never forgets. Writing one takes an hour.

### Do you need code at all?

First try `no-restricted-syntax` with a selector. It covers many cases with one line of configuration. A real rule is better if you need several conditions, options, a fix or good tests.

### The rule

`parseInt(text)` without a second argument is a source of small errors. The rule finds it and adds the number base 10.

```javascript
// rules/parse-int-base.js
export default {
  meta: {
    type: "suggestion",
    docs: { description: "Give parseInt its number base" },
    fixable: "code",
    schema: [],
    messages: { missing: "Pass the base to parseInt, usually 10." },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (node.callee.type !== "Identifier") return;
        if (node.callee.name !== "parseInt") return;
        if (node.arguments.length !== 1) return;
        context.report({
          node,
          messageId: "missing",
          fix: (fixer) => fixer.insertTextAfter(node.arguments[0], ", 10"),
        });
      },
    };
  },
};
```

- `meta` describes the rule. `fixable` is required if it repairs code. `schema` describes the options, and an empty list means that there are none. `messages` holds the texts under short names.
- `create` is called once per file and returns the visitor. Variables that you create here belong to this file.
- `context.report` creates the message. `node` gives the place that the editor underlines.
- The `fixer` describes a text change. It does not change the tree.

Return early for everything that is not your case. The check of `callee.type` matters: `api.parseInt(x)` has another type there and no `name`.

### Using it

You need no package. Import the file and give it a prefix:

```javascript
// eslint.config.js
import parseIntBase from "./rules/parse-int-base.js";

export default [
  {
    files: ["src/**/*.js"],
    plugins: { shop: { rules: { "parse-int-base": parseIntBase } } },
    rules: { "shop/parse-int-base": "error" },
  },
];
```

```text
src/cart.js
  2:13  error  Pass the base to parseInt, usually 10  shop/parse-int-base

✖ 1 problem (1 error, 0 warnings)
  1 error and 0 warnings potentially fixable with the `--fix` option.
```

If several repositories need it, move the rules into a package with a name such as `eslint-plugin-shop`.

### Testing it

A rule that reports correct code annoys everybody, so test both sides. ESLint brings a `RuleTester`:

```javascript
// rules/parse-int-base.test.js
import { RuleTester } from "eslint";
import rule from "./parse-int-base.js";

new RuleTester().run("parse-int-base", rule, {
  valid: ["parseInt(text, 10);", "api.parseInt(text);"],
  invalid: [
    {
      code: "const n = parseInt(text);",
      output: "const n = parseInt(text, 10);",
      errors: [{ messageId: "missing" }],
    },
  ],
});
```

Run it with `node rules/parse-int-base.test.js` or inside your test runner. `output` is the code after the fix. If a rule has a fix and you leave `output` out, the test fails, so you cannot forget it.

### Useful helpers

`context.sourceCode` offers more than the tree:

- `getText(node)` returns the original text of a node.
- `getScope(node)` leads to the variables, for example to ask whether `parseInt` was replaced by a local function with the same name.
- `getCommentsBefore(node)` and `getTokenAfter(node)` reach things that are not in the tree.

`context.options` holds the options, and `context.filename` the file. The key of the visitor can be a selector: `"ImportDeclaration[source.value=/^internal/]"` calls your function only for matching nodes. A key such as `"Program:exit"` runs at the end of the file, when you have seen everything.

### Rules for good rules

1. Report only what you are sure about. When in doubt, stay silent.
2. The message says what to do, not only what is wrong.
3. A fix must not change the behavior. If it might, offer it under `suggest`.
4. Remember other ways to write the same thing: `window.parseInt`, a renamed import, a computed name.

### Exercise

Write a rule `no-env` that reports `process.env` in every file, except one whose name ends in `src/config.js`. Give the visitor and the valid and invalid tests in words.

### Solution

```javascript
export default {
  meta: {
    type: "problem",
    schema: [],
    messages: { direct: "Read settings through src/config.js." },
  },
  create(context) {
    if (context.filename.endsWith("src/config.js")) return {};
    return {
      "MemberExpression[object.name='process'][property.name='env']"(node) {
        context.report({ node, messageId: "direct" });
      },
    };
  },
};
```

Valid are: any code without `process.env`, and `process.env.PORT` in a test with `filename: "src/config.js"`. Invalid is the same line with another file name. A form that this rule misses is `const { env } = process`, so a stricter version would also look at that pattern. The exception could also be made in the configuration, which keeps the rule simpler.

### Key points

- A rule has `meta` for its description and `create`, which returns a visitor.
- Return early, and check the type of a node before you read its fields.
- Test valid and invalid code and the result of the fix with `RuleTester`.
- Try `no-restricted-syntax` before you write a rule.

### Questions

Question: What are the parts of an ESLint rule?
Answer: An object with meta and create. meta contains the type, messages, options and whether the rule can fix code. create receives the context and returns functions for node types, which ESLint calls during its walk. They report problems with context.report.

Question: When should a rule offer a suggestion instead of a fix?
Answer: When the change could alter the behavior or when there are several sensible repairs. Fixes are applied to many files at once without anyone looking at each, so they must be safe. A suggestion is accepted one by one in the editor.

Question: Your new rule reports correct code in a few files. What do you do?
Answer: I add these cases as valid tests, make the condition more exact, and accept that it misses rare cases. A rule with false alarms teaches people to ignore or disable it, which costs more than a missed report.

## How Prettier decides where to break lines
Prettier's output is always the same for the same program, whoever wrote it. Behind this is an idea that you can also use for other generators of code or text.

### Three steps

1. A parser turns the source into a tree, as in ESLint. Comments are remembered separately.
2. A printer turns the tree into a **document**. This is not yet text. It is a description with places where a line may break.
3. An algorithm turns the document into text for a given width.

The document consists of few building blocks:

| Block | Meaning |
|---|---|
| text | printed as it is |
| `line` | a space, or a line break if the group is broken |
| `softline` | nothing, or a line break if the group is broken |
| `hardline` | always a line break |
| `indent` | the content is moved to the right after a break |
| `group` | the content stays on one line, or all its lines break |

The most important rule is about `group`: **all or nothing**. If the content fits into the rest of the line, no break in the group is used. If it does not fit, every direct `line` of this group becomes a break. Inner groups decide for themselves again.

### A small version

```javascript
const line = { type: "line" };
const soft = { type: "soft" };
const group = (...parts) => ({ type: "group", parts });
const indent = (...parts) => ({ type: "indent", parts });

function flat(doc) {
  if (typeof doc === "string") return doc;
  if (doc.type === "line") return " ";
  if (doc.type === "soft") return "";
  return doc.parts.map(flat).join("");
}

function print(doc, width, column = 0, depth = 0, broken = false) {
  if (typeof doc === "string") return doc;
  if (doc.type === "line" || doc.type === "soft") {
    return broken ? "\n" + " ".repeat(depth) : flat(doc);
  }
  if (doc.type === "group") broken = column + flat(doc).length > width;
  const inner = doc.type === "indent" ? depth + 2 : depth;
  let out = "";
  for (const part of doc.parts) {
    const last = out.slice(out.lastIndexOf("\n") + 1);
    const at = out.includes("\n") ? last.length : column + last.length;
    out += print(part, width, at, inner, broken);
  }
  return out;
}

const list = group("[", indent(soft, '"pen",', line, '"book"'), soft, "]");
const call = group("save(", indent(soft, "order,", line, list), soft, ");");
for (const width of [40, 25, 14]) console.log(print(call, width));
```

Output:
```text
save(order, ["pen", "book"]);
save(
  order,
  ["pen", "book"]
);
save(
  order,
  [
    "pen",
    "book"
  ]
);
```

With 40 characters all fits. With 25 the outer group breaks, but the inner list still fits on its line. With 14 both break. The same description gives three correct layouts, and no rule about brackets was needed.

Real Prettier adds special cases. For example, if the last argument is a function or an object, it stays on the line of the call and only its body breaks. That is why this common form looks natural.

### What follows from it

- **Your layout has no influence**, apart from few exceptions, because the text is thrown away after the parsing. The exceptions are empty lines and the first line break in an object.
- **A small change can move many lines.** One more argument, and the group does not fit any more. The whole call is printed in several lines.
- **Code with a syntax error is not formatted.** Without a tree there is nothing to print. If saving suddenly does not format any more, look for a missing bracket.
- **The program stays the same.** After formatting, Prettier can compare the new tree with the old one. The option `--debug-check` does this for you.

### Why comments are difficult

A comment is not part of the grammar. Prettier attaches it to the nearest node by its position and prints it there again. In unusual places, for example between two arguments, it may land somewhere else. Put comments on their own line above the code, and it always works.

### Making it fast

Prettier formats each file on its own, so it can be cached well: `prettier --write . --cache` skips files that did not change since the last run. The key contains the version and the options. Files that must not be formatted, such as large generated ones, belong into `.prettierignore`.

### Exercise

Using the small version, what is printed for `call` with a width of 29, and what with 28? The text `save(order, ["pen", "book"]);` has 29 characters.

### Solution

With 29 it stays on one line. The condition for breaking is `column + length > width`, and 29 is not greater than 29. With 28 the outer group breaks and the result has four lines, as in the second example. The inner list needs 15 characters from column 2, so it still fits. This is the reason why a change of one character can turn one line into four.

### Key points

- Prettier parses, builds a document with possible breaks, and prints it for a width.
- A group is printed on one line, or all its direct breaks are used.
- The original layout is lost, except for empty lines and the first break in an object.
- Files with a syntax error cannot be formatted.

### Questions

Question: Why does Prettier produce the same output for the same code with different layouts?
Answer: It parses the code to a tree, in which the layout is not contained, and prints the tree with its own rules. Only a few traces of the original are kept, such as empty lines and the first line break inside an object.

Question: You add one argument to a call, and five lines change in the difference. Why?
Answer: The call was one group that fitted on a line. With the new argument it is too long, so all breaks of the group are used and each argument gets its own line. From then on, further arguments change only one line.

Question: Can Prettier change the behavior of a program?
Answer: It is designed not to. It changes spaces, breaks, quotes, brackets and semicolons in ways that keep the syntax tree the same, and it can check this itself. The rare exceptions are bugs, or places where white space has a meaning, such as in HTML, where it is careful for that reason.
