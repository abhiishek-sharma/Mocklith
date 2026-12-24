---
title: Theme, detection and reuse
level: intermediate
---

## Your own theme with CSS variables
The colors and sizes that come with Tailwind are a start. A real product has its own brand color, its own font, perhaps an extra screen size. In version 4 you define them in your CSS file, inside `@theme`.

```css
@import "tailwindcss";

@theme {
  --color-brand: oklch(0.55 0.18 255);
  --color-brand-soft: oklch(0.95 0.03 255);
  --font-heading: "Lora", serif;
  --breakpoint-3xl: 120rem;
  --radius-card: 0.75rem;
  --shadow-card: 0 1px 3px rgb(0 0 0 / 0.12);
}
```

These lines do two things. They create normal CSS variables on `:root`, which any CSS or script can read. And they create **classes**, because the first part of the name says for what the value is.

| Variable | Classes |
|---|---|
| `--color-brand` | `bg-brand`, `text-brand`, `border-brand`, `bg-brand/20` and more |
| `--font-heading` | `font-heading` |
| `--text-hero` | `text-hero`, a text size |
| `--breakpoint-3xl` | the variant `3xl:` |
| `--container-form` | `max-w-form` and `@form:` |
| `--spacing-gutter` | `p-gutter`, `gap-gutter`, `w-gutter` |
| `--radius-card` | `rounded-card` |
| `--shadow-card` | `shadow-card` |
| `--ease-snappy` | `ease-snappy` |
| `--animate-slide-in` | `animate-slide-in` |

A variable in `:root` without `@theme` creates no class. This is the difference: use `@theme` for design values that should become classes, and `:root` for other variables.

### Change, add, remove

- A new name **adds** a value. The built-in ones stay.
- A known name **replaces** the value: `--breakpoint-md: 50rem`.
- `--color-*: initial` removes a whole group. Then only your own colors exist, and nobody can use `bg-pink-300` by accident. For a strict design, this is a good idea.
- `--spacing: 0.2rem` changes the basic step, and all distances with it.

`--text-hero--line-height: 1.1` adds a line height to your text size, so that `text-hero` sets both.

### Names by role

`brand`, `surface`, `ink`, `line`, `danger` say what a color is **for**. `blue` says how it looks. With roles, a new design or the dark mode changes the values and not the HTML. A useful set is small: one or two surfaces, two text colors, one line, one brand color with its text color, and one each for danger, warning and success.

### inline and static

```css
:root { --surface: white; }
.dark { --surface: oklch(0.2 0.02 260); }

@theme inline {
  --color-surface: var(--surface);
}
```

Without `inline`, the class would be `background-color: var(--color-surface)`, and this variable is calculated once at the root. An element further down that has another `--surface` would not notice. With `inline`, the class contains `var(--surface)` itself. The rule: when a theme value points to **another variable**, use `inline`.

Tailwind writes only the theme variables that are used. If a script needs one that no class uses, take `@theme static`, which writes all of them.

### Using the values in your own CSS

```css
.chart-line {
  stroke: var(--color-brand);
  margin-block: --spacing(4);
  fill: --alpha(var(--color-brand) / 20%);
}
```

`--spacing(4)` and `--alpha(...)` are functions that the build replaces. In JavaScript, read a value with `getComputedStyle(document.documentElement).getPropertyValue('--color-brand')`.

### Own utilities and variants

When a CSS property has no class, create one with `@utility`. It then works with all variants, such as `md:scrollbar-hidden`.

```css
@utility scrollbar-hidden {
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
}

@utility tab-* {
  tab-size: --value(integer);
}

@custom-variant busy (&[aria-busy="true"]);
```

The star takes a value, so `tab-2` and `tab-4` both work. `busy:opacity-50` applies to elements with `aria-busy="true"`. A normal class in your CSS, such as `.scrollbar-hidden { ... }`, would work too, but not together with `md:` or `hover:`.

### Colors in oklch

The built-in colors are written in `oklch(lightness chroma hue)`. The first number is how light the color appears, from 0 to 1, the second how strong it is, the third its angle on the color circle. Two colors with the same lightness really look equally light, which helps when you build a scale. This small program writes a scale by hand:

```javascript
const steps = { 50: 0.97, 200: 0.88, 500: 0.62, 700: 0.46, 900: 0.3 };
const hue = 255;

for (const [step, light] of Object.entries(steps)) {
  const chroma = (0.18 * (1 - Math.abs(light - 0.6) / 0.6)).toFixed(3);
  console.log(`--color-brand-${step}: oklch(${light} ${chroma} ${hue});`);
}
```

Output:
```text
--color-brand-50: oklch(0.97 0.069 255);
--color-brand-200: oklch(0.88 0.096 255);
--color-brand-500: oklch(0.62 0.174 255);
--color-brand-700: oklch(0.46 0.138 255);
--color-brand-900: oklch(0.3 0.090 255);
```

Hex values such as `#1d4ed8` work just as well. Check the contrast in either case.

### In older projects

Version 3 kept all this in `tailwind.config.js`, under `theme.extend` to add and `theme` to replace. Such a file is not read automatically by version 4. Load it with `@config "./tailwind.config.js";` until you have moved the values.

### Exercise

A company wants: only its own colors (navy, sand, white), a text size `title` of 2.5rem with a line height of 1.1, and no class `md:` below 50rem. Write the theme.

### Solution

```css
@import "tailwindcss";

@theme {
  --color-*: initial;
  --color-navy: #14213d;
  --color-sand: #f1e9da;
  --color-white: #ffffff;
  --text-title: 2.5rem;
  --text-title--line-height: 1.1;
  --breakpoint-md: 50rem;
}
```

`--color-*: initial` must be there, or the built-in colors would still work. White is also gone with it, so it is added again.

### Key points

- `@theme` variables create CSS variables and classes. The name decides which.
- Add a value with a new name, replace it with a known one, remove a group with `initial`.
- Name colors by role.
- Use `@theme inline` when a value points to another variable.
- `@utility` and `@custom-variant` make your own classes and prefixes.

### Questions

Question: How do you add a brand color in version 4?
Answer: Define `--color-brand` inside `@theme` in the CSS file. This creates classes for background, text, border and more, with support for opacity and variants, and also a normal CSS variable.

Question: What is the difference between a variable in @theme and one in :root?
Answer: Both are CSS variables. Only those in @theme create utility classes or variants. Values that no class should use belong in :root.

Question: When do you need `@theme inline`?
Answer: When a theme value refers to another variable that can change further down in the page, such as a color for the dark mode. With inline, the class uses that variable directly, so it is looked up at the element.

Question: Why create a class with @utility and not as normal CSS?
Answer: A utility made this way works with all variants such as `hover:` and `md:`, is written only when used, and is sorted together with the other utilities. A normal class has none of this.

## How Tailwind finds your classes
Tailwind creates CSS only for the classes that you use. How does it know them? It does not run your program and does not understand your framework. It reads your files as **plain text** and collects everything that could be a class name. If you know this, you can explain the most frequent Tailwind bug.

This model of the search is simple, but close to the truth:

```javascript
const known = {
  'p-4': 'padding: 1rem',
  'bg-red-600': 'background: red',
  'bg-green-600': 'background: green',
};

function build(source) {
  const words = new Set(source.match(/[\w:\/.\-\[\]]+/g));
  return Object.keys(known).filter((name) => words.has(name));
}

const good = "const c = isBad ? 'bg-red-600' : 'bg-green-600'; // p-4";
const broken = "const c = 'bg-' + (isBad ? 'red' : 'green') + '-600';";
console.log(build(good));
console.log(build(broken));
```

Output:
```text
[ 'p-4', 'bg-red-600', 'bg-green-600' ]
[]
```

The first line contains both names in full, so both rules are made. Even `p-4` in the comment is found. In the second, no complete name appears anywhere. The program would create `bg-red-600` at run time, the element would have the class, and no rule would exist for it.

### Write complete names

```jsx
const tones = {
  info: "bg-blue-100 text-blue-900",
  error: "bg-red-100 text-red-900",
};

function Notice({ tone, children }) {
  return <p className={`rounded p-3 ${tones[tone]}`}>{children}</p>;
}
```

Map each value to complete class names. This has a second gain: `tone="error"` says what is meant, and the look can be changed in one place.

The nasty side of the bug is that it can hide. `bg-${color}-600` works as long as `bg-red-600` is used in some other file. Then someone removes it there, and a page that nobody touched loses its color.

### Values known only while running

A progress bar with 37 % or a color that a user picked cannot be a class name in the source. Use a style or, better, a CSS variable:

```jsx
<div
  className="h-2 w-(--done) rounded bg-(--tone)"
  style={{ "--done": `${percent}%`, "--tone": team.color }}
/>
```

`w-(--done)` is a fixed name that the build can find, and the variable brings the value.

### Which files are read

Tailwind starts at the folder of your project and reads all text files. It leaves out:

- everything in `.gitignore`,
- `node_modules`,
- CSS files, lock files, pictures and other binary files.

So a library of components in `node_modules` that uses Tailwind classes is not read, and its elements look bare. Add it:

```css
@import "tailwindcss";
@source "../node_modules/@example/ui/dist";
@source not "../src/legacy";
```

The path counts from the CSS file. `@source not` leaves a folder out. In a repository with several projects, set the starting point: `@import "tailwindcss" source("../src");`. With `source(none)`, only the folders that you name are read.

### Classes from outside

If class names come from a database or a content system, no file contains them. You can order them by hand:

```css
@source inline("{hover:,}bg-red-{100,200,300}");
```

The curly brackets are expanded, so this creates six classes. In version 3, this list was called `safelist`. Keep it small. Better still, do not store class names in a database, but words such as `warning`, and map them in the code.

### When a class does nothing

Go through these steps in order:

1. Is the class on the element in the browser? If not, the problem is in your code.
2. Is there a rule for it in the styles panel? If not, the build did not make it: a name in pieces, a typing error, or a file that is not read.
3. Is the rule there but crossed out? Then another rule wins. The lesson after the next one explains the order.
4. Is it active but without effect? Then it is CSS: `z-10` without a position, `truncate` without a limit, `h-full` in a parent without a height.

The editor extension helps at step 2: a class that it does not know shows no CSS.

### Speed and size

Because the search is text only, it is fast, even in large projects. The finished file of a big site often has only some tens of kilobytes before compression. If yours is much larger, look for a wide `@source inline`, or for a folder with built files that is read by accident.

### Exercise

This component shows no color. Say why, and write it correctly for the numbers 1 to 3.

```jsx
function Badge({ level }) {
  const color = ["green", "yellow", "red"][level - 1];
  return <span className={`px-2 bg-${color}-200`}>Level {level}</span>;
}
```

### Solution

```jsx
const colors = {
  1: "bg-green-200 text-green-900",
  2: "bg-yellow-200 text-yellow-900",
  3: "bg-red-200 text-red-900",
};

function Badge({ level }) {
  return <span className={`px-2 ${colors[level]}`}>Level {level}</span>;
}
```

The text `bg-${color}-200` contains no complete class name, so no rule was made. Now all names stand in the file. The text color was added for the contrast.

### Key points

- The build reads files as text and does not run your code.
- Write class names in full, and choose between complete names.
- For values that are known only while running, use a CSS variable.
- `@source` adds folders, for example a library in `node_modules`.
- Check a broken class in this order: on the element, rule exists, rule wins, CSS fits.

### Questions

Question: Why does `bg-${color}-500` not work?
Answer: Tailwind reads the source as text and never sees a complete name such as bg-red-500, so it creates no rule. At run time the element gets the class, but nothing belongs to it. Map the values to complete names.

Question: A dynamic class works on your machine for weeks and then breaks after an unrelated change. How is that possible?
Answer: The same class was written in full in another file, so its rule existed by luck. The change removed it there. The built name was never safe.

Question: Components from a package have no styles. What do you do?
Answer: The package lies in node_modules, which is not read. Add its folder with `@source` in the CSS file, so that its class names are found.

Question: How do you set a width that is calculated at run time?
Answer: With an inline style or a CSS variable that a class uses, such as `w-(--done)` together with a style that sets `--done`. A class name with a calculated number would not be found by the build.

## Reuse and conflicting classes
A button needs ten classes, and an app has two hundred buttons. Copying the list is no solution: the next design change would touch two hundred places. Where does repetition belong?

### First: loops and components

Often the repetition is only apparent. Ten rows of a list come from one loop, so the classes stand once. For the rest, make a **component** in your framework. It joins markup, look and behavior.

```jsx
const base =
  "inline-flex items-center gap-2 rounded font-medium " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "disabled:opacity-50";

const variants = {
  primary: "bg-blue-600 text-white hover:bg-blue-700",
  quiet: "bg-transparent text-blue-700 hover:bg-blue-50",
  danger: "bg-red-600 text-white hover:bg-red-700",
};
const sizes = { sm: "px-3 py-1 text-sm", md: "px-4 py-2" };

export function Button({ variant = "primary", size = "md", ...props }) {
  const classes = `${base} ${variants[variant]} ${sizes[size]}`;
  return <button type="button" className={classes} {...props} />;
}
```

`<Button variant="danger">Delete</Button>` says what is meant. The design is in one file. Libraries for variants exist and do the same with types and rules for combinations.

### Second: @apply, rarely

`@apply` puts utilities into a CSS rule.

```css
@layer components {
  .btn {
    @apply rounded px-4 py-2 font-medium;

    &:hover {
      @apply bg-blue-700;
    }
  }
}
```

It looks tidy, and many beginners move everything there. Then they have the old problems back: invented names, a growing file, fear of deleting. Use `@apply` where you cannot reach the HTML, for example for text from an editor or for a widget of another company. In a project without components, a few classes such as `.btn` are fine too.

In the style blocks of Vue or Svelte files and in CSS modules, each block is built alone and does not know your theme. Add `@reference "../style.css";` at its top, which makes the theme known without copying CSS.

### When two classes fight

What color has `<p class="text-red-600 text-blue-600">`? The order in the attribute has **no** meaning. Both rules have the same weight, so the one that stands later in the CSS file wins, and that order is decided by Tailwind. You must not rely on it.

This becomes a problem when a component accepts classes from outside: `<Button className="px-8" />` gives an element with `px-4` and `px-8`. There are three solutions.

1. **Do not accept them.** Offer `size="lg"` instead. This is the cleanest way for a design system.
2. **Merge.** A function removes the earlier of two classes that set the same thing. The library `tailwind-merge` does this for all utilities.
3. **Force.** An exclamation mark at the end makes the class important: `px-8!`. Good for a single emergency only.

The idea of merging fits into a few lines:

```javascript
const groups = [
  [/^p-/, ['p', 'px', 'py']],
  [/^px-/, ['px']],
  [/^py-/, ['py']],
  [/^bg-/, ['bg']],
];

function merge(...lists) {
  const kept = [];
  const taken = new Set();
  const names = lists.filter(Boolean).join(' ').split(/\s+/);
  for (const name of names.reverse()) {
    const parts = name.split(':');
    const utility = parts.pop();
    const variant = parts.join(':');
    const group = groups.find(([pattern]) => pattern.test(utility));
    const keys = group ? group[1].map((key) => `${variant}|${key}`) : [name];
    if (taken.has(keys[0])) continue;
    keys.forEach((key) => taken.add(key));
    kept.unshift(name);
  }
  return kept.join(' ');
}

console.log(merge('px-4 py-2 bg-blue-600', 'px-8'));
console.log(merge('px-4 py-2 hover:bg-blue-700', 'p-6 bg-red-600'));
console.log(merge('rounded px-4', false, null));
```

Output:
```text
py-2 bg-blue-600 px-8
hover:bg-blue-700 p-6 bg-red-600
rounded px-4
```

It walks from the end, so the last class wins. `p-6` removes both `px-4` and `py-2`, because it covers them. `hover:bg-blue-700` stays, because it belongs to another state. The real library knows all groups. It must also know your own theme names, or it may throw away a class that it does not understand.

Most projects have a small helper, often called `cn`, that joins classes with conditions and merges them.

### Text that you do not write

Articles from an editor contain plain `<h2>`, `<p>` and `<ul>` without classes, and Preflight has removed their look. The official typography plugin gives a class for this:

```css
@import "tailwindcss";
@plugin "@tailwindcss/typography";
```

`<article class="prose dark:prose-invert">` then styles everything inside. `prose-headings:text-brand` changes a part.

### Keeping lists readable

- Use the official plugin for Prettier. It sorts the classes in a fixed order, so everybody's code looks alike, and conflicts stand side by side.
- Break long lists into lines: base, states, screen sizes.
- If a list has forty classes, the element probably does too much. Split it.

### Exercise

A `Card` component has the classes `rounded-lg border bg-white p-4`. Someone needs a card without padding, someone else a gray one. Both want to pass `className`. What do you offer, and why?

### Solution

I would offer named choices: `padding="none"` and `tone="muted"`. Each maps to complete classes, and only one padding class is ever on the element, so nothing fights. The component stays under control: when the design changes, I know all variants. A free `className` should be used only for things outside of the card, such as its margin or its place in a grid. If full freedom is really needed, I merge with a function so that the last class wins, and I accept that later design changes can break single uses.

### Key points

- Repetition goes into a loop or a component first.
- `@apply` is for HTML that you cannot change, not for tidying up.
- The order in the class attribute does not decide conflicts.
- Offer variants with names, or merge classes with a function.
- Sort classes automatically with the Prettier plugin.

### Questions

Question: How do you avoid repeating long class lists?
Answer: With loops for repeated elements and components of the framework for buttons, cards and fields. A component holds the classes in one place, together with markup and behavior. @apply is a last choice when the markup cannot be changed.

Question: What happens with `class="p-2 p-6"`?
Answer: Both rules apply with the same weight, and the one that stands later in the generated CSS wins. The order in the attribute has no influence. So one should not put two classes for the same property on an element.

Question: What does tailwind-merge do?
Answer: It takes several class lists and removes those that a later class overrides, for example px-4 when px-8 follows. It is used in components that accept classes from outside. It must be told about own theme names.

Question: Why is a large amount of @apply a bad sign?
Answer: It brings back what utilities avoid: invented names, a second file to look into, and CSS that nobody dares to delete. It also makes the CSS file larger, because each class repeats the same rules.
