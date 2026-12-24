---
title: Accessibility, design systems and tools
level: advanced
---

## Accessibility in a design
**Accessibility** means that people can use the product even if they see little, cannot use a mouse, hear nothing, or tire quickly. It also helps people in bright sunlight or with a broken arm. In many countries it is required by law for some products. Most problems are born in the design, so finding them in the file is far cheaper than after the release.

The common standard is **WCAG**, a list of testable rules with the levels A, AA and AAA. Most companies aim at AA.

### Contrast

Text must stand out from its background. The rule uses a **contrast ratio** between 1 (the same color) and 21 (black on white).

| What | Minimum for AA |
|---|---|
| Normal text | 4.5 to 1 |
| Large text: from 24 pixels, or about 18.7 pixels in bold | 3 to 1 |
| Borders of fields, icons with a meaning, focus marks | 3 to 1 |
| Disabled elements, logos, decoration | no rule |

The ratio can be calculated. Each color channel becomes linear light, the three are weighted by how bright we see them, and the two results are compared:

```javascript
function light(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one, two) {
  const [low, high] = [light(one), light(two)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

for (const color of ["#1c2128", "#57606a", "#8c959f", "#1f6feb"]) {
  const ratio = contrast(color, "#ffffff");
  console.log(color, ratio.toFixed(2), ratio >= 4.5 ? "ok" : "too weak");
}
```

Output:
```text
#1c2128 16.18 ok
#57606a 6.39 ok
#8c959f 3.04 too weak
#1f6feb 4.63 ok
```

The third gray is a typical find. It looks elegant on a good screen and is hard to read for many people. Check hint texts, placeholders and white text on colored buttons first. Do not round up: 4.47 is not 4.5.

### Not by color alone

About one in twelve men cannot tell some reds from some greens. If an error is only a red border, they may miss it. Add a text or an icon. The same is true for lines in a chart and for links inside a text, which need an underline or another clear sign.

### Focus and order

People who use a keyboard move with the Tab key. Two things are often missing in a design:

- a **focus mark** for every element that can be used, visible on every background
- the **order**, in which the focus moves. It should follow the reading order. If a design puts a button at the top right that belongs to a form at the bottom, talk about it.

Never remove the outline with `outline: none` without a replacement.

### Size and distance

Fingers are not precise. The rule for AA asks for targets of at least 24 by 24 CSS pixels, or enough distance around smaller ones, with some exceptions such as links in a sentence. About 44 by 44 is comfortable on touch screens. An icon may look like 20 pixels, and its clickable area can still be larger through padding.

### Text that grows

Users can enlarge text to 200 percent. A button with a fixed height of 32 pixels then cuts its label. Look for fixed heights in the design and use `min-height` and padding. At a width of 320 CSS pixels, the page should still work without scrolling sideways. The same thing happens to someone who zooms to 400 percent on a normal laptop.

### What a designer can note in the file

Annotations are a good place for things that cannot be seen:

- the level of each heading, since a large text is not always a heading
- the name of each button that shows only an icon
- the alternative text for images, or "decoration"
- the focus order, if it is not obvious
- what a screen reader should announce after an action, such as "Saved"

If these notes are missing, propose them.

### Exercise

A design has a search field without a label, only with the gray placeholder "Search orders" in `#8c959f`. Next to it is a 20 by 20 icon button for filters. Active filters are shown by a blue icon and no other sign. List the problems and your proposals.

### Solution

1. The placeholder is too weak against white, and it disappears when someone types. Add a visible label, or at least a label for screen readers, and use a darker gray.
2. The button has no name: `aria-label="Filters"`.
3. The target is too small. Keep the icon at 20 and make the button 44 by 44 with padding.
4. The active state depends on color alone. Show a number, "Filters (2)", and put it into the name of the button as well.
5. No focus state is drawn for the field and the button.

### Key points

- Normal text needs a contrast of 4.5 to 1, and large text, field borders and focus marks need 3 to 1.
- Never use color as the only sign.
- Every control needs a visible focus mark, a name and a target that is large enough.
- Avoid fixed heights, since text may be enlarged to 200 percent.

### Questions

Question: Which accessibility problems can you find in a design file before any code exists?
Answer: Weak contrast, information shown only by color, missing focus states, targets that are too small, fields without labels, icon buttons without names, and text in boxes with fixed heights. I also look at the reading order and the heading levels.

Question: A brand color fails the contrast check with white text. What do you suggest?
Answer: Options are a darker shade of the color for buttons, dark text on the bright color, or using the bright shade only for large areas and decoration. I show the measured values. The brand can keep its color, and the text token gets a shade that works.

Question: Why is a placeholder not a replacement for a label?
Answer: It disappears as soon as the user types, so people forget what the field was for. It is often too pale, and not every assistive tool reads it reliably as a name. A visible label solves all three.

Question: The designer wants to remove the focus outline because it looks ugly. What do you answer?
Answer: Without it, keyboard users do not know where they are, and the product fails a basic rule. I propose our own style, for example a 2 pixel ring with some distance in the accent color. With `:focus-visible` it usually does not appear after a mouse click on a button.

## Design systems: structure, versions and rules
When three teams build one product, you soon have five blues, four kinds of dialogs and two date pickers. A **design system** is the shared answer: common tokens and components in design and code, together with the rules for using them.

It is more than a library. A **component library** is the code. A **style guide** describes the look. A design system contains both, plus documentation, a process for changes, and people who are responsible.

### The parts

| Layer | Content |
|---|---|
| Foundations | tokens for color, spacing, type, shadow, motion |
| Components | button, field, dialog, table |
| Patterns | how to combine them: forms, empty states, errors |
| Content | words, tone, date and number formats |
| Rules | when to use what, accessibility, how to contribute |

Good documentation of a component tells more than its props: when to use it, when to use something else, what it does with the keyboard, and one example of wrong use.

### Is it worth it?

A system costs time all year. For one small product with two developers, a folder of shared components and a token file is enough. It pays off when several teams or products repeat the same work. Many companies start from an existing library with accessible behavior and only add their own look, since things like a date picker or a combo box are hard to get right.

### Which side leads?

Design files and code drift apart as soon as both are changed by hand. So decide for each kind of thing which side is the **source of truth**. A common choice: token values start in design, behavior and accessibility start in code, and names are agreed together. Then automate the path, as the next lesson shows.

### Changes without pain

A system has users, and they are your colleagues. Treat it like a public package:

- Use **semantic versioning**: a fix raises the last number, a new feature the middle one, and a change that breaks users the first one.
- Keep a list of changes in words that a user of the system understands.
- Mark old parts as **deprecated**, with the replacement and a date, before you remove them.
- For large renames, offer a script that changes the code of the users.

```typescript
type ButtonProps = {
  tone?: "primary" | "quiet" | "danger";
  /** @deprecated Use tone="quiet" instead. Will be removed in version 5. */
  ghost?: boolean;
};
```

Editors show such a comment as a warning at each use, so people hear about it early.

A changed look can also break users. If all buttons become 4 pixels taller, no type check fails, but toolbars overflow. **Screenshot tests** compare pictures of components before and after a change, and a person accepts or refuses the difference.

### Requests from teams

A team needs a button with a counter. A healthy process looks like this:

1. The team builds it locally and tells the system group.
2. If a second team needs the same thing, it is a candidate for the system.
3. The group and the team design a general version, with states, accessibility, tests and documentation.
4. The local versions are replaced.

If the only answer is "wait for our plan next quarter", teams copy the component and change it. Count these copies. Many copies mean that the system lacks something, and a strict rule against copies does not solve that.

### Keep components open but not endless

A component with 40 props is a sign that it does too many jobs. Prefer small parts that can be combined:

```tsx
<Card>
  <CardHeader title="Order 1042" action={<StatusBadge status="open" />} />
  <CardBody>3 items, 48.00 EUR</CardBody>
</Card>
```

A `className` or `style` prop lets people do everything, and so the rules disappear. Many systems allow only layout from outside, such as margins, and no colors.

### Is it used?

Useful measures: how many screens use system components, how many raw colors are left in the code, how old the versions are that teams use, and how long a request waits. Ask people too. A system that nobody likes to use will be avoided, whatever the numbers say.

### Exercise

You find 14 different modal dialogs in the code. The system has one, but teams say that it "does not fit". What do you do?

### Solution

Look at the 14 and sort them by need. Perhaps nine only need another width, three have a form that scrolls with fixed buttons at the bottom, one is a side panel, and one is just old. Then extend the system dialog with sizes and a fixed footer. The side panel becomes a component of its own, because it behaves differently. Replace the old dialogs one by one, starting with those that have broken keyboard behavior. Announce each step and mark the old ones as deprecated. Forbidding new dialogs without closing the gap would only create dialog number 15.

### Key points

- A design system is tokens, components, patterns, documentation and a process, with people who are responsible.
- Decide which side is the source of truth for values, behavior and names.
- Use versions, a change list, deprecation and screenshot tests, because the users are your colleagues.
- Many local copies show a missing feature in the system.

### Questions

Question: What is the difference between a component library and a design system?
Answer: A component library is reusable code. A design system also has the design files, tokens, patterns, writing rules, documentation and a process for changes. The library is one part of it.

Question: When is building your own design system a mistake?
Answer: When one small team has one product. The upkeep costs more than the repeated work it saves. Shared tokens and some components on top of an existing accessible library are enough, and a system can grow from that later.

Question: How do you remove a component that many teams still use?
Answer: I offer a replacement, mark the old one as deprecated with a date, and describe the change step by step, if possible with a script. I look up who still uses it and help the last teams. It is removed only in a new major version.

Question: A product team copies a system component and edits it. How do you react?
Answer: I ask what was missing. If the need is common, the component gets a new variant. If it is special, a local version is fine, as long as it uses the tokens. A ban would hide the copies and not remove the reason.

## Design tokens from the file to the code
A designer changes the action color. In many teams, someone then copies a hex code into a CSS file, forgets the mobile app, and misses the dark theme. In this lesson you build a small path that does it without copying.

### The path

```text
variables in Figma
  -> export as JSON (plugin or API)
  -> pull request in the repository
  -> script makes CSS, TypeScript, Swift, Kotlin
  -> checks: aliases, contrast, screenshots
  -> review, merge, new version of the package
```

The JSON file in the repository is the important point. It is a neutral format. Every platform makes its own files from it, and each change has a review and a history.

### The format

There is a community standard for such files. Each token has a `$value` and a `$type`, groups are nested objects, and an alias is a path in braces:

```json
{
  "color": {
    "blue": {
      "600": { "$type": "color", "$value": "#1f6feb" }
    },
    "action": {
      "$type": "color",
      "$value": "{color.blue.600}",
      "$description": "Buttons and links"
    }
  }
}
```

Tools differ in how they write colors and sizes. Some use a hex string, and others an object with a color space and numbers. Check what your export gives before you write the script.

### A small generator

The script walks through the tree, collects all tokens under names with a dash, and writes aliases as `var()`:

```javascript
const tokens = {
  color: {
    blue: { 600: { $value: "#1f6feb" }, 300: { $value: "#79b8ff" } },
    action: { $value: "{color.blue.600}" },
  },
  space: { 4: { $value: "16px" } },
};

function flatten(node, path = []) {
  if ("$value" in node) return [[path.join("-"), node.$value]];
  return Object.entries(node)
    .filter(([key]) => !key.startsWith("$"))
    .flatMap(([key, child]) => flatten(child, [...path, key]));
}

const flat = new Map(flatten(tokens));

function toCss(name, value) {
  const alias = value.match(/^\{(.+)\}$/)?.[1].replaceAll(".", "-");
  if (alias && !flat.has(alias)) {
    throw new Error(`${name} points at the unknown token ${alias}`);
  }
  return `  --${name}: ${alias ? `var(--${alias})` : value};`;
}

const lines = [...flat].map(([name, value]) => toCss(name, value));
console.log([":root {", ...lines, "}"].join("\n"));
```

Output:
```text
:root {
  --color-blue-300: #79b8ff;
  --color-blue-600: #1f6feb;
  --color-action: var(--color-blue-600);
  --space-4: 16px;
}
```

Two details are worth a look. The script keeps the alias as `var(--color-blue-600)` and does not replace it with the final color. So a theme can change either layer in the browser. And it **fails** for an unknown name. Without this check, CSS would ignore the broken value in silence, and a button would lose its background.

For a dark theme, the script reads a second file with only the values that differ, and writes them under `[data-theme="dark"]`. In real projects, you can use a ready tool for this work, but it does the same steps.

### Why a pull request?

A changed token can touch every screen. In a pull request, people see exactly which names and values change. Automatic checks can calculate the contrast of each pair of text and background, and screenshot tests show the effect. And if it was wrong, one revert brings everything back. A script that writes from the design file straight to production has none of this. One wrong click in the design would be live.

### Renaming a token

Changing a value is easy. Changing a **name** breaks everyone who uses it. Do it in steps:

1. Add the new name, and make the old one an alias of it.
2. Mark the old one as deprecated.
3. Change all uses with a search or a script.
4. Remove the old name in the next major version.

### Finding what slips through

A path for tokens does not help if people keep writing raw values. A **lint rule** can forbid hex colors in component styles, so the build shows the problem at once:

```css
/* refused by the check */
.card { border-color: #d0d7de; }

/* accepted */
.card { border-color: var(--color-border); }
```

Give the rule a way out for real exceptions, with a comment that explains the reason.

### Exercise

A design export renames `color.action` to `color.primary`. The script runs without an error, the pull request changes one line in the CSS, and after the merge all buttons are transparent. What happened, and which check would have found it?

### Solution

The generated file now defines `--color-primary`, but the components still use `var(--color-action)`, which no longer exists. CSS treats that as an invalid value, so the background falls back to transparent. A check can collect all `var(--...)` names in the component styles and compare them with the generated names. Screenshot tests would have shown it too. The right change keeps the old name as an alias for a while.

### Key points

- Keep tokens as neutral JSON in the repository and generate the files for each platform.
- Keep aliases in the CSS output, and stop the build at unknown names.
- Send token changes through a pull request with contrast and screenshot checks.
- Rename a token in steps with an alias, because a missing variable fails in silence.

### Questions

Question: Why send design token changes through a pull request when the design file already has the new value?
Answer: The review shows exactly which values or names change, and checks for contrast and screenshots can run before users see it. It also leaves a history, so a wrong change can be found and reverted. A direct path would make each mistake in the design file live at once.

Question: What happens in CSS if a variable does not exist?
Answer: A property that uses it without a fallback becomes invalid when the page is computed, so it takes its inherited or initial value. A background becomes transparent, for example. There is no error message, so a build check is needed.

Question: Why keep aliases as var() in the generated CSS?
Answer: Then both layers stay changeable at run time. A theme or brand can replace a base or a meaning token, and everything that points at it follows. If the final value is written in, each theme must repeat every token.

Question: How would you share tokens between a web app and two mobile apps?
Answer: I keep one JSON source in a repository and generate CSS, Swift and Kotlin files from it. They are published as versioned packages, so each app can update when it is ready. Units and colors are converted in the generator and not by hand.

## Plugins, the API and automation
Some work in Figma is repeated again and again: exporting 80 icons, finding colors without a token, comparing names. For this, there are plugins and an API. You need only a little JavaScript.

### Two ways

| Point | Plugin | REST API |
|---|---|---|
| Runs | inside the open file | on your computer or a server |
| Started by | a person | a script, a build, a schedule |
| Can change the design | yes | almost only read |
| Good for | cleaning up, checks, filling in data | exports, reports, automation |

Figma can also send **webhooks**, which call your server when a file is saved as a new version or a library is published. And there are ways to give the data of a selected frame to a code editor. Always check who can read a file before you connect it to another service, since designs often show products that are not public yet.

### A plugin

A plugin is a folder with a `manifest.json`, which has the name and the entry file, and a script. The script sees a global object, `figma`. This plugin finds all layers on the page that use a plain color and no variable or style, and selects them:

```javascript
function hasRawFill(node) {
  if (!("fills" in node) || node.fills === figma.mixed) return false;
  if (node.fillStyleId) return false;
  return node.fills.some(
    (paint) =>
      paint.visible !== false &&
      paint.type === "SOLID" &&
      !(paint.boundVariables && paint.boundVariables.color)
  );
}

const found = figma.currentPage.findAll(hasRawFill);
figma.currentPage.selection = found;
figma.notify(`${found.length} layers use a raw color`);
figma.closePlugin();
```

`fills` is a list, because a layer can have several fills on top of each other. For a text with several colors it is the special value `figma.mixed`, so the script checks this first. `closePlugin` is needed at the end. Without it, the plugin keeps running.

If a plugin changes something, two rules surprise beginners. Lists such as `fills` cannot be edited in place. You copy the list, change the copy and assign it. And before you change the text of a layer, its font must be loaded with `await figma.loadFontAsync(...)`.

### The REST API

A request needs a token, sent in the header `X-Figma-Token`. It belongs in a secret store. The **file key** is the long part in the address of a file, and each layer has an **id** such as `12:34`.

```bash
curl -s -H "X-Figma-Token: $FIGMA_TOKEN" \
  "$FIGMA_API/v1/images/$FILE_KEY?ids=12:34,12:35&format=svg"
```

The answer has one temporary address per id, from which you download the picture. To know the ids, first read the file: `GET /v1/files/KEY` returns the whole tree as JSON. For large files, ask only for a part with `ids` or limit the levels with `depth`, because the full answer can be huge.

### Working with the tree

The JSON has the same structure as the layers list. A function that calls itself can search it. This one finds the icons and prepares file names:

```javascript
const page = {
  name: "Icons", type: "CANVAS",
  children: [
    { id: "12:34", type: "COMPONENT", name: "icon/arrow left" },
    { id: "12:35", type: "COMPONENT", name: "icon/Close" },
    { id: "12:40", type: "FRAME", name: "Notes", children: [
      { id: "12:41", type: "COMPONENT", name: "icon/close" },
    ] },
  ],
};

function* components(node) {
  if (node.type === "COMPONENT") yield node;
  for (const child of node.children ?? []) yield* components(child);
}

const files = new Map();
for (const { id, name } of components(page)) {
  const file = name.replace("icon/", "").toLowerCase().replaceAll(" ", "-");
  if (files.has(file)) console.log(`double name: ${file} (${id})`);
  else files.set(file, id);
}
console.log([...files.keys()].join(", "));
```

Output:
```text
double name: close (12:41)
arrow-left, close
```

The check for double names is important. Without it, the second icon would replace the first one, and nobody would notice until users see the wrong picture.

### An icon pipeline

1. A nightly job, or a person, starts the script.
2. It reads the page "Icons", checks the names, and downloads the SVG files.
3. A cleaner removes needless data and sets `currentColor`.
4. The script opens a pull request if something has changed.
5. A person looks at the pictures and merges.

Handle the limits: when the server answers with status 429, wait and try again. Do not start 200 downloads at once.

### When not to automate

If you need four icons a year, export them by hand. A script has to be maintained, tokens expire, and a design file changes its structure when someone tidies up. Automate what happens often, or what goes wrong when people do it.

### Exercise

The nightly icon job suddenly wants to delete 60 of 80 icons in its pull request. What are likely reasons, and how do you make the job safer?

### Solution

Someone probably moved the icons to another page or renamed the group from `icon/` to `icons/`, so the script finds only 20. A failed or incomplete answer from the server that was not checked is also possible. Safer rules: stop with an error if the page is missing or an answer has an error status, refuse to delete more than a few icons without a person's confirmation, and find icons by a stable mark, such as a fixed page id. The pull request did its job here, because a person saw the problem before the release.

### Key points

- A plugin runs in the open file and can change it, while the REST API is mainly for reading from outside.
- Copy a list such as `fills`, change the copy, and assign it again.
- Keep the access token in a secret store and handle status 429.
- Check names for doubles, and refuse unusually large deletions.

### Questions

Question: When do you write a plugin and when do you use the REST API?
Answer: A plugin fits when a person works in the file and something should be checked or changed there. The API fits when a server or a build needs data or exports without a person, such as a nightly icon export. For changing layers, a plugin is the normal way.

Question: How would you find colors in a file that do not use a token?
Answer: With a small plugin that goes through all layers, looks at the solid fills and strokes, and collects those without a bound variable or style. It can select them, so the designer sees and fixes them. Running it before each handoff keeps the file clean.

Question: What can go wrong when icons are exported automatically?
Answer: Renamed or moved layers disappear from the export, two icons can get the same file name, and fixed colors can stay in the SVG. So the job checks names, compares the number of icons with the last run, and opens a pull request for a person to look at.
