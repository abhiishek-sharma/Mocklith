---
title: Inside the build, upgrades and a project
level: advanced
---

## Layers, Preflight and the cascade
When a style does not win, people add `!important` until it does. It is better to know the order. Tailwind's CSS uses a feature of the browser for it, **cascade layers**.

### What the import contains

`@import "tailwindcss"` stands for these four lines:

```css
@layer theme, base, components, utilities;

@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/preflight.css" layer(base);
@import "tailwindcss/utilities.css" layer(utilities);
```

The first line sets the order. A rule in a **later layer always wins** over one in an earlier layer, however heavy its selector is.

| Layer | Content |
|---|---|
| `theme` | the CSS variables |
| `base` | Preflight and your styles for plain elements |
| `components` | your classes such as `.btn` |
| `utilities` | all utility classes |

So `<button class="btn bg-red-600">` is red, even if `.btn` sets another background, because utilities come later.

### CSS without a layer

Here is the surprise: rules **outside** of every layer win over all layers. An old line in your file such as

```css
h2 {
  color: navy;
}
```

beats `class="text-red-600"` on the heading, although an element selector is weaker than a class. The same happens with the CSS of a foreign library. Two repairs exist: put your own rules into a layer, and import foreign CSS into one.

```css
@import "tailwindcss";
@import "./calendar-widget.css" layer(components);

@layer base {
  h2 {
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
  }
}
```

The next program puts the rules of the cascade in order. A larger number wins, and the numbers are compared from left to right.

```javascript
const layers = ['theme', 'base', 'components', 'utilities', 'none'];

const rules = [
  { css: 'h2 without layer', layer: 'none', weight: 1, line: 1 },
  { css: '#page h2 in base', layer: 'base', weight: 101, line: 2 },
  { css: '.btn in components', layer: 'components', weight: 10, line: 3 },
  { css: '.text-red-600', layer: 'utilities', weight: 10, line: 4 },
];

const order = (rule) => [layers.indexOf(rule.layer), rule.weight, rule.line];
const sorted = [...rules].sort((a, b) => {
  const [x, y] = [order(a), order(b)];
  const i = x.findIndex((n, k) => n !== y[k]);
  return i === -1 ? 0 : y[i] - x[i];
});
console.log(sorted.map((rule) => rule.css).join('\n'));
```

Output:
```text
h2 without layer
.text-red-600
.btn in components
#page h2 in base
```

With `!important`, the order of the layers is **reversed**: an important rule in `base` beats an important one in `utilities`. This is a rule of CSS, not of Tailwind, and one more reason to avoid it.

### Preflight in detail

Preflight makes all browsers start from the same point. What people notice:

- All margins and paddings are zero, and every element uses `box-sizing: border-box`, so padding does not add to the width.
- Headings have the size and weight of normal text.
- `ol` and `ul` have no markers. Add `list-disc pl-5` where you want them.
- `img`, `svg` and `video` are block elements, and pictures are at most as wide as their parent.
- Borders are 0 wide and solid, so that `border` alone is enough.
- Fields and buttons take over the font of the page and have no frame.

If you add Tailwind to an old site, Preflight changes every page. You can leave it out: import only `theme.css` and `utilities.css`, with the layers as above. Then you need `border-solid` with each border.

For a list without markers, some screen readers do not say "list" anymore. If this matters, add `role="list"`.

### How the build works

1. A fast scanner, written in Rust, reads the files and collects possible names.
2. For each name, Tailwind splits off the variants: `md:hover:bg-brand/20` is `md`, `hover`, the utility `bg`, the value `brand`, the opacity `20`.
3. It asks the theme for the value. If there is none, the name is ignored without an error, because the scanner finds many words that are no classes.
4. Rules are wrapped in the conditions of their variants and sorted in a fixed order: plain ones first, then states, then screen sizes from small to large.
5. The result is checked, imports are joined, old syntax is added where needed, and for production everything is made smaller.

Version 4 does steps such as import handling and prefixes itself, so you need no `postcss-import` and no `autoprefixer`. It is a tool for the whole CSS file and is not meant to be used together with Sass or Less.

### Next to other CSS

If class names collide with an older framework, use a prefix: `@import "tailwindcss" prefix(tw);`. All classes then begin with `tw:`, such as `tw:p-4` and `tw:hover:underline`. If old CSS with heavy selectors always wins, `@import "tailwindcss" important;` makes all utilities important. Take it as a bridge while you clean up, not as a solution.

### Exercise

A page has the class `text-white` on a link in a header, but the link is blue. The styles panel shows `a { color: blue }` from `old.css` as the winner. Explain why, and name two ways to repair it.

### Solution

`old.css` is loaded without a layer. Rules without a layer win over every layer, so even a simple element selector beats the utility. First way: import the old file into a layer, `@import "./old.css" layer(base);`, in the main CSS file. Then all utilities win. Second way: move the single rule into `@layer base`. Adding `text-white!` would repair only this one link and leave the trap for the next person.

### Key points

- The order of the layers is theme, base, components, utilities. Later ones win.
- CSS outside of all layers wins over all of them.
- Put styles for plain elements into `@layer base` and foreign CSS into a layer.
- Preflight removes margins, sizes, markers and frames.
- Unknown class names are ignored without an error.

### Questions

Question: Why can a utility override a class from the components layer without a heavier selector?
Answer: Cascade layers are compared before the weight of selectors. The utilities layer stands after components in the order, so its rules win in any case.

Question: Your own `a { color: blue }` beats `text-white`. Why?
Answer: The rule is not in a layer. Styles without a layer have priority over all layered styles, and all utilities are in a layer. Move the rule into `@layer base`.

Question: What is Preflight?
Answer: A set of base styles that removes the differences between browsers and most default looks, such as margins, heading sizes and list markers. It gives an empty start, so that every look comes from classes or from your own base styles.

Question: What happens when you misspell a class name?
Answer: Nothing visible. Tailwind ignores names that it cannot resolve and creates no rule, without a warning. The editor extension and a lint rule help to find such names.

## Version 3 projects and moving to version 4
Many companies still have Tailwind 3. You must be able to read it, and interviewers like to ask what has changed. Version 4 is a new build with another way of configuration. Most class names are the same.

### What a version 3 project looks like

```javascript
// tailwind.config.js
module.exports = {
  content: ["./src/**/*.{html,js,jsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: { brand: "#1d4ed8" },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};
```

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

| Version 3 | Version 4 |
|---|---|
| `tailwind.config.js` | `@theme` in CSS |
| `content: [...]` | found automatically, `@source` for more |
| three `@tailwind` lines | `@import "tailwindcss"` |
| `darkMode: 'class'` | `@custom-variant dark ...` |
| `plugins: [...]` | `@plugin "..."` |
| `safelist` | `@source inline(...)` |
| `@layer utilities { .x {} }` | `@utility x { }` |
| `theme('colors.brand')` | `var(--color-brand)` |
| `prefix: 'tw-'` | `prefix(tw)`, written `tw:p-4` |
| plugin `tailwindcss` for PostCSS | `@tailwindcss/postcss` or `@tailwindcss/vite` |

In version 3, a file that was missing in `content` was the usual reason for missing styles. A pattern that was too wide, such as one that included `node_modules`, made the build slow.

### Classes with new names

Some scales were moved by one step, so that every size has a name.

| Version 3 | Version 4 |
|---|---|
| `shadow-sm` | `shadow-xs` |
| `shadow` | `shadow-sm` |
| `rounded-sm` | `rounded-xs` |
| `rounded` | `rounded-sm` |
| `outline-none` | `outline-hidden` |
| `ring` | `ring-3` |
| `bg-gradient-to-r` | `bg-linear-to-r` |
| `flex-shrink-0`, `flex-grow` | `shrink-0`, `grow` |
| `bg-black bg-opacity-50` | `bg-black/50` |
| `!p-4` | `p-4!` |
| `bg-[--brand]` | `bg-(--brand)` |

This is dangerous, because the old names still exist with **another** meaning. `rounded-sm` is valid in both versions, but now gives a larger corner. The short names `rounded` and `shadow` still work and look as before.

### Changes you can see without changing a class

- `border` without a color uses the text color and not light gray.
- `ring` is 1 pixel wide in the text color. It was 3 pixels in blue.
- Buttons show the normal arrow and not a hand. This is the browser's default.
- Placeholder text is the text color at half strength.
- `hover:` works only on devices with real hover.
- Variants are read from left to right, and in version 3 it was the other way round. What was `first:*:pt-0` is now `*:first:pt-0`. Only combinations where the order matters are affected.

To keep an old look during the move, set it in the base layer:

```css
@layer base {
  *, ::before, ::after {
    border-color: var(--color-gray-200, currentColor);
  }
  button:not(:disabled) {
    cursor: pointer;
  }
}
```

### Browsers

Version 4 needs modern browsers: Safari 16.4, Chrome 111, Firefox 128 or newer. It uses cascade layers, `@property` and `color-mix`. If your users have older ones, stay on version 3. Check your visitor numbers **before** you start.

### The way

1. Commit everything and make a branch.
2. Take screenshots of the main pages in light and dark, or better, let a test tool do it.
3. Run the official tool:

```bash
npx @tailwindcss/upgrade
```

It changes packages, moves the configuration into CSS and renames classes in your files.

4. Read the difference. The tool cannot repair names that your code builds from pieces, and it can touch words that only look like classes.
5. Look at plugins. Container queries and line clamping are now built in. Some plugins of other authors may not support version 4.
6. Update `tailwind-merge` and the editor extension to versions that know the new names.
7. Compare the screenshots.

If the configuration contains much logic, load the old file with `@config "../tailwind.config.js";` and move it piece by piece. Not every option is supported: `corePlugins`, `safelist` and `separator` are ignored.

This small program shows why renaming by hand with search and replace goes wrong:

```javascript
const steps = [['shadow-sm', 'shadow-xs'], ['shadow', 'shadow-sm']];
const input = 'shadow shadow-sm shadow-lg';

const naive = steps.reduce(
  (text, [from, to]) => text.replaceAll(from, to),
  input,
);
const byName = input
  .split(' ')
  .map((name) => Object.fromEntries(steps)[name] ?? name)
  .join(' ');

console.log(naive);
console.log(byName);
```

Output:
```text
shadow-sm shadow-sm-xs shadow-sm-lg
shadow-sm shadow-xs shadow-lg
```

Whole names must be compared, and each only once.

### Exercise

Translate to version 4: `<div class="flex-shrink-0 rounded-sm bg-gradient-to-b from-blue-500 to-blue-700 shadow !p-2 ring">`. It must look the same.

### Solution

```html
<div
  class="shrink-0 rounded-xs bg-linear-to-b from-blue-500 to-blue-700
         shadow-sm p-2! ring-3 ring-blue-500/50"
></div>
```

The ring needs its old width and its old color, a half transparent blue. One detail remains: version 4 mixes gradient colors in another color space, so the middle can look slightly different.

### Key points

- Version 4 is configured in CSS, finds files by itself and needs one import line.
- Some names moved by one step, so an old name can have a new meaning.
- Default colors of borders, rings and placeholders have changed.
- Use the upgrade tool on a branch and compare pictures of the pages.
- Check that your users' browsers are new enough.

### Questions

Question: What are the most important differences between Tailwind 3 and 4?
Answer: Configuration moved from a JavaScript file to `@theme` in CSS, files are found automatically, and one import replaces the three directives. The build is much faster, container queries are built in, some classes were renamed, and modern browsers are required.

Question: Why is `rounded-sm` a trap when upgrading?
Answer: It exists in both versions with different sizes. The scale was moved by one step, so the old `rounded-sm` is now `rounded-xs`. Without renaming, nothing fails, but corners look different.

Question: When would you not upgrade to version 4?
Answer: When users have older browsers than it supports, or when an important plugin does not work with it. Version 3 can go on running. I would check visitor numbers and plugins first.

Question: Can version 4 still use a tailwind.config.js?
Answer: Yes, with `@config` in the CSS file, as a bridge. It is no longer loaded automatically, and some options such as safelist and corePlugins are not supported.

## Production: size, speed, accessibility and teams
Tailwind makes it easy to build pages quickly. Whether they are good in daily use depends on a few more points. This lesson collects what you check before a release and what keeps a large project in order.

### The CSS file

Build with the production mode of your tool, or with `--minify` on the command line. The file is then small, and the server should compress it. Because all pages use the same classes, one file for the whole site is mostly right. It is loaded once and stored by the browser, so give it a name with a hash and a long cache time.

The class lists make the HTML longer. After compression this hardly counts, because the same words repeat, and repeated text compresses very well. What costs more is a page with thousands of elements. Tailwind cannot help there.

Pages with other reasons for slowness need other repairs: large pictures, web fonts, much JavaScript. For fonts, load only the weights you use, and set `font-display: swap`.

### Expensive looks

`blur-xl`, `backdrop-blur-md` and large shadows on many elements cost time at each scroll, above all on phones. `transition-all` watches every property, so name the ones you mean. For long pages, `content-visibility` lets the browser skip parts that are not visible: `[content-visibility:auto]`.

### Accessibility checklist

| Check | Classes that help |
|---|---|
| focus is visible | `focus-visible:outline-2` |
| contrast at least 4.5 to 1, in dark mode too | darker text steps |
| text can grow | sizes in `rem`, no fixed heights |
| targets are large enough | `min-h-11`, `pointer-coarse:p-3` |
| icons have a name | `sr-only` text or `aria-label` |
| state is not only a color | an icon or a word in addition |
| less motion is respected | `motion-reduce:` |
| works in Windows high contrast mode | `forced-colors:`, real borders |

```html
<button class="rounded p-2 focus-visible:outline-2">
  <svg class="size-5" aria-hidden="true" viewBox="0 0 20 20">
    <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" />
  </svg>
  <span class="sr-only">Close</span>
</button>
```

`order-first`, `flex-row-reverse` and grid positions change only the **picture**. Keyboard and screen readers follow the HTML. If both differ, people jump across the page. Put the HTML in the right order first.

Utilities do not give meaning. `<div class="text-2xl font-bold">` looks like a heading and is none.

### Rules for a team

Without agreements, a project gets twelve grays and nine sizes of buttons, also with Tailwind.

- Limit the theme. Remove the colors that nobody should use.
- Name roles, and write down when each is used.
- Build the basic parts, button, field, card, dialog, once, with named variants.
- Treat square brackets as an exception. Look for them now and then: a value that appears three times belongs in the theme.
- Sort classes with Prettier, and check for unknown and conflicting classes with a linter.

This script finds free values and counts them. Run such a thing over your source files from time to time.

```javascript
const source = `
  <div class="w-[340px] p-4 text-[13px]">
  <p class="text-[13px] mt-[7px]">
  <span class="text-[13px] grid-cols-[1fr_2fr]">
`;

const counts = new Map();
for (const [name] of source.matchAll(/[\w-]+-\[[^\]\s]+\]/g)) {
  counts.set(name, (counts.get(name) ?? 0) + 1);
}
const often = [...counts].filter(([, n]) => n >= 2);
console.log(counts.size, 'different values');
console.log(often);
```

Output:
```text
4 different values
[ [ 'text-[13px]', 3 ] ]
```

The answer here is a theme value such as `--text-note: 0.8125rem`, or the question whether `text-sm` would do.

### Testing the look

Unit tests should not check class names. `expect(button).toHaveClass('px-4')` fails at every design change and proves nothing about the look. Test behavior by role and text. For the look, compare pictures of important pages in a real browser, in a narrow and a wide window and in both modes.

### Security

Classes from users are a danger. With square brackets, a class can hold nearly any CSS, but only those that the build has seen exist, so the danger is small. Free text in a `style` attribute is worse, since it can cover the page or load a picture from a foreign server. Allow a list of choices, not free text. If your Content Security Policy forbids inline styles, plain Tailwind works, because it is a normal CSS file.

### When Tailwind is not the right tool

- Emails: many mail programs ignore modern CSS and classes in the head. Use a tool made for mails.
- A widget that is placed into foreign pages: the styles of both sides disturb each other. Use a prefix or a shadow root.
- A team that does not know CSS well: Tailwind makes it shorter, not simpler. Learn the basics first.
- A site with much text and few layouts, where a short normal stylesheet does everything.

### Exercise

A colleague shows a card with these classes: `h-[182px] w-[343px] text-gray-400 focus:outline-none transition-all backdrop-blur-xl`. Name five points for the review.

### Solution

1. The fixed height cuts longer or enlarged text. Use padding and let the content decide.
2. The fixed width breaks on small phones. Use `w-full max-w-sm`.
3. `text-gray-400` on white has too little contrast. Use `text-gray-600` or a role.
4. `focus:outline-none` takes away the focus mark without a replacement. Add a `focus-visible:` outline.
5. `transition-all` and a strong `backdrop-blur` cost time for little gain. Name the property, and use a plain color with some transparency.

### Key points

- One small, compressed CSS file with a long cache time is enough for most sites.
- Blur, large shadows and `transition-all` cost time on phones.
- Check focus, contrast, zoom, targets and the order of the HTML.
- Limit the theme and build the basic parts once.
- Test the look with pictures, not with class names.

### Questions

Question: Do the long class lists make pages slow?
Answer: Hardly. The words repeat, so compression makes them very small, and the CSS file is smaller in exchange, because it does not grow with each page. A large number of elements or heavy pictures matters far more.

Question: How do you keep a design consistent in a large team with Tailwind?
Answer: Limit the theme to the values of the design and name them by role. Build shared components with named variants, sort and check classes automatically, and look at free values in square brackets in reviews.

Question: Why is flex-row-reverse a risk for accessibility?
Answer: It changes only the visible order. The keyboard and screen readers follow the order in the HTML, so the focus jumps in an unexpected way. Change the HTML order, and use visual order only where it has no meaning.

Question: Would you test that a component has the class `bg-red-600`?
Answer: No. It repeats the code and breaks at each design change. I test the meaning, for example that an error has the role alert and its text, and compare pictures for the look.

## Project: a course dashboard
You will now build a page that uses most of the course: a frame with a sidebar, a header, cards with progress, a table and a dark mode. Work in this order: roles, frame, parts, states, check.

### Step 1: roles

```css
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

:root {
  --surface: white;
  --ground: oklch(0.97 0.003 265);
  --ink: oklch(0.21 0.03 265);
  --ink-soft: oklch(0.45 0.03 257);
  --line: oklch(0.9 0.01 260);
  --brand: oklch(0.5 0.2 265);
}
.dark {
  --surface: oklch(0.26 0.02 265);
  --ground: oklch(0.2 0.02 265);
  --ink: oklch(0.96 0 0);
  --ink-soft: oklch(0.77 0.01 260);
  --line: oklch(0.36 0.02 265);
  --brand: oklch(0.75 0.13 265);
}

@theme inline {
  --color-surface: var(--surface);
  --color-ground: var(--ground);
  --color-ink: var(--ink);
  --color-ink-soft: var(--ink-soft);
  --color-line: var(--line);
  --color-brand: var(--brand);
}
```

Six roles are enough. The brand color is lighter in the dark mode, because it must stand out from a dark ground. From now on the HTML contains no `dark:` at all.

### Step 2: the frame

```html
<body class="bg-ground text-ink">
  <a
    href="#content"
    class="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:p-2"
  >Skip to content</a>
  <div class="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
    <aside class="border-line bg-surface p-4 max-md:border-b md:border-r">
      <p class="font-semibold">Learning</p>
      <nav class="mt-4 flex gap-1 max-md:overflow-x-auto md:flex-col">
        <a
          href="/courses" aria-current="page"
          class="rounded px-3 py-2 hover:bg-ground
                 aria-[current=page]:bg-ground
                 aria-[current=page]:font-medium"
        >Courses</a>
        <a href="/tests" class="rounded px-3 py-2 hover:bg-ground">Tests</a>
      </nav>
    </aside>
    <main id="content" class="mx-auto w-full max-w-5xl p-4 md:p-8">
      <h1 class="text-2xl font-bold">Your courses</h1>
    </main>
  </div>
</body>
```

- On phones, the menu is a row above the content that can be scrolled. From `md` on, it is a column at the left. There is one menu, not two.
- `minmax(0,1fr)` stops a wide table from pushing the page apart.
- The active link is marked with `aria-current`, and the look follows from it.
- The first link lets keyboard users jump over the menu. It is visible only when it has the focus.

### Step 3: a card with progress

```html
<ul class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
  <li class="@container flex flex-col rounded-lg border border-line bg-surface p-4">
    <h2 class="font-semibold text-balance">Working with data</h2>
    <p class="mt-1 line-clamp-2 text-sm text-ink-soft">
      Tables, joins and reports for daily work.
    </p>
    <div class="mt-auto pt-4">
      <div class="flex justify-between text-sm">
        <span>8 of 20 lessons</span>
        <span class="tabular-nums">40 %</span>
      </div>
      <div class="mt-2 h-2 overflow-hidden rounded-full bg-line">
        <div
          class="h-full w-(--done) rounded-full bg-brand transition-[width]"
          style="--done: 40%"
        ></div>
      </div>
      <a
        href="/courses/data"
        class="mt-4 block rounded border border-line px-3 py-2 text-center
               font-medium hover:bg-ground focus-visible:outline-2
               focus-visible:outline-offset-2 @xs:inline-block"
      >Continue</a>
    </div>
  </li>
</ul>
```

`mt-auto` keeps progress and link at the bottom, so they line up in all cards of a row. The width comes in through a variable, because it is known only at run time. The numbers stand there as text, so the bar itself needs no explanation for screen readers. In a very narrow card, the link takes the whole width, and with at least 20rem, only its own.

### Step 4: a table that survives a phone

```html
<div class="mt-8 overflow-x-auto rounded-lg border border-line bg-surface">
  <table class="w-full text-left text-sm">
    <caption class="p-4 text-left font-semibold">Last tests</caption>
    <thead class="border-b border-line text-ink-soft">
      <tr>
        <th scope="col" class="px-4 py-2 font-medium">Test</th>
        <th scope="col" class="px-4 py-2 text-right font-medium">Points</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-line">
      <tr class="hover:bg-ground">
        <td class="px-4 py-3 whitespace-nowrap">Joins</td>
        <td class="px-4 py-3 text-right tabular-nums">18</td>
      </tr>
    </tbody>
  </table>
</div>
```

The frame around the table scrolls, not the page. Numbers stand at the right with digits of equal width.

### Step 5: loading, empty, error

A design is finished only with these three states. While loading, show gray bars in the shape of the cards with `animate-pulse`, and set `aria-busy="true"` on the list. For no courses, show one sentence and a button to find one. For an error, show the text and a button to try again. Give all of them the same minimum height, so that the page does not jump.

### Step 6: check

Go through a list: 320 pixels wide, 200 % zoom, only the keyboard, both modes, a title of eighty letters, no picture, a hundred rows. Real data is longer than the text in your design.

### Exercise

Add a colored label to each card that says "New", "Active" or "Done". The colors must be readable in both modes, and the meaning must not depend on color. Write the CSS roles for "Done" and the HTML.

### Solution

```css
:root {
  --good: oklch(0.42 0.11 150);
  --good-soft: oklch(0.95 0.04 150);
}
.dark {
  --good: oklch(0.85 0.12 150);
  --good-soft: oklch(0.32 0.05 150);
}
@theme inline {
  --color-good: var(--good);
  --color-good-soft: var(--good-soft);
}
```

```html
<span class="w-fit rounded-full bg-good-soft px-2 py-0.5 text-xs text-good">
  Done
</span>
```

The word carries the meaning, and the color only supports it. In the dark mode, light text stands on a dark ground, so both values are exchanged, and the HTML stays the same.

### Key points

- Start with a few color roles, and dark mode needs no extra classes.
- One frame that changes its shape is better than two versions of the content.
- Values from data go into CSS variables that a class reads.
- Design loading, empty and error states too.
- Test with long texts, zoom, keyboard and a narrow window.

### Questions

Question: How do you start the design of a new page with Tailwind?
Answer: With the roles for colors and the few sizes that the theme needs. Then the frame for the narrow window, then the parts, then changes for wider windows, then states such as hover, focus, loading and error. At the end I check with long texts, zoom and the keyboard.

Question: How do you show a table on a phone?
Answer: The simplest way is a wrapper with `overflow-x-auto`, so that only the table scrolls. If users need all values at a glance, I show each row as a small card from the same data, or hide less important columns and offer the details on another page.

Question: Why does the project use `minmax(0,1fr)` for the content column?
Answer: A column of 1fr cannot become smaller than its content, so a wide table would push the page apart. With a minimum of zero, the column keeps its width, and the table scrolls inside its wrapper.
