---
title: First steps
level: basic
---

## Utility classes and your first setup
In normal CSS you invent a class name, such as `card-header-left`, write rules for it in another file, and connect the two. After some months the file has thousands of lines. Nobody dares to delete a rule, because nobody knows which page needs it. Every new page adds more.

**Tailwind CSS** turns this around. It offers small classes that each do one thing, called **utilities**. You combine them in the HTML.

```html
<article class="flex gap-4 rounded-lg border border-gray-200 p-4">
  <img class="size-16 rounded-full" src="/mira.jpg" alt="Mira" />
  <div>
    <h2 class="text-lg font-semibold">Weekly report</h2>
    <p class="text-sm text-gray-600">Ready to read</p>
  </div>
</article>
```

Read it class by class: a flexible row (`flex`) with a space of 1rem between the children (`gap-4`), rounded corners, a thin gray border, and a padding of 1rem (`p-4`). The picture is 4rem wide and high and round. The title is larger and bold, and the line below smaller and gray.

You should know basic CSS before: selectors, the box model, flexbox. Tailwind does not replace this knowledge. Each class is a short name for one or a few CSS rules, and you must know what they do.

### What you gain

- You stay in one file and see the look where the element is.
- You do not invent names.
- A change to one element cannot break another page. If you delete the HTML, its styles are gone too.
- The CSS file stops growing, because new pages use the same classes again.
- Sizes and colors come from a fixed **scale**, so spaces of 13, 14 and 17 pixels do not appear side by side.

### What it costs

The class lists get long, and you must learn the names. Repeated groups of classes need a component or a loop in your template language. If your project cannot do this, for example plain HTML pages with many copies, normal CSS classes may fit better.

### Why not the style attribute

`style="padding: 1rem"` also stands in the HTML. But it has no scale, and it cannot say "when the mouse is over it", "on wide screens" or "in dark mode". Utilities can.

### Setup

Tailwind is a build tool. It reads your files, finds the class names and writes a CSS file with exactly the rules you use. With Vite, there are three steps.

```bash
npm install tailwindcss @tailwindcss/vite
```

```javascript
// vite.config.js
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [tailwindcss()],
});
```

```css
/* src/style.css, imported by your app */
@import "tailwindcss";
```

This is version 4. There is no JavaScript configuration file. Your own settings go into the CSS file, as a later chapter shows. For other build tools there is the PostCSS plugin `@tailwindcss/postcss`. Without any build tool, use the command line program from the package `@tailwindcss/cli`:

```bash
npx @tailwindcss/cli -i src/input.css -o dist/output.css --watch
```

A script that you load from a server and that builds the CSS in the browser also exists. It is good for a quick try, but not for a real site, because each visitor would wait for that work.

### What the build creates

For the classes `p-4` and `text-center`, the result contains something like this:

```css
.p-4 {
  padding: calc(var(--spacing) * 4);
}
.text-center {
  text-align: center;
}
```

`--spacing` is a CSS variable with the value `0.25rem`. A class that you never use is not in the file.

Install the official extension for your editor. It suggests names, shows the CSS of a class when you point at it, and marks conflicts.

### A blank start

Tailwind removes the browser's own styles. Headings look like normal text, lists have no bullets, and buttons no frame. This part is called **Preflight**. It surprises beginners, but it means that every element looks the same in all browsers until you decide something.

### Exercise

Build a message box: a light blue background, a darker blue border, rounded corners, space inside of 1rem, a bold title "Update" and a smaller text under it. Use only the kinds of classes from this lesson and `bg-blue-50`.

### Solution

```html
<div class="rounded-lg border border-blue-300 bg-blue-50 p-4">
  <p class="font-semibold">Update</p>
  <p class="text-sm">The office is closed on Friday.</p>
</div>
```

`border` sets the width to 1 pixel, and `border-blue-300` only the color. You need both, because Preflight sets all border widths to zero.

### Key points

- A utility class does one thing, and you combine them in the HTML.
- Values come from a shared scale, so the design stays even.
- The build creates CSS only for the classes that it finds in your files.
- In version 4, `@import "tailwindcss"` in a CSS file is the whole basic setup.
- Preflight removes the browser's default styles.

### Questions

Question: What is the idea of utility-first CSS?
Answer: You build the look from small classes with one purpose each, directly in the markup, and do not write new CSS for each part. Styles stay local to the element, and the CSS file hardly grows with the number of pages.

Question: How do utility classes differ from inline styles?
Answer: They use a fixed scale of values and can be combined with states, screen sizes and dark mode. Inline styles accept any value, cannot express hover or media queries, and win over nearly all other rules, which makes them hard to change.

Question: Why is the CSS file small, although Tailwind has thousands of classes?
Answer: The build reads the source files and creates rules only for class names that it finds there. The same class is used in many places but exists once in the file.

Question: After adding Tailwind, all headings look like normal text. Is this a bug?
Answer: No. Preflight resets the browser styles, so headings have no own size or weight. You set them with utilities such as `text-2xl font-bold`, or once in the base layer.

## Spacing, size and position
Most layout work is about distances: how much space is inside a box, how far apart things are, how wide they may get. In Tailwind, nearly all of them use one number scale.

### The spacing scale

One step is `0.25rem`, which is 4 pixels at the usual text size. So `p-4` is 1rem, or 16 pixels. Any whole number works, and also quarter steps such as `p-1.5`.

```javascript
const spacing = 0.25;
const steps = [1, 2, 3, 4, 6, 8, 12, 16];

for (const n of steps) {
  const rem = n * spacing;
  console.log(`p-${n}`.padEnd(6), `${rem}rem`.padEnd(8), `${rem * 16}px`);
}
```

Output:
```text
p-1    0.25rem  4px
p-2    0.5rem   8px
p-3    0.75rem  12px
p-4    1rem     16px
p-6    1.5rem   24px
p-8    2rem     32px
p-12   3rem     48px
p-16   4rem     64px
```

`rem` follows the text size that the user has set in the browser. If someone chooses larger text, spaces grow too.

### Padding and margin

The letter after `p` or `m` says which side.

| Class | Sides |
|---|---|
| `p-4` | all |
| `px-4`, `py-4` | left and right, top and bottom |
| `pt-4`, `pr-4`, `pb-4`, `pl-4` | top, right, bottom, left |
| `ps-4`, `pe-4` | start and end, following the reading direction |

`m` works in the same way and may be negative: `-mt-2`. `mx-auto` centers a block with a limited width. With `ps` and `pe`, a layout also works in languages that are read from right to left.

For space **between** children, use `gap-4` on a flex or grid parent. Then you need no margin on the children, and there is no extra space at the end. `space-y-4` puts a margin between children of a normal block. It works badly when children are hidden or wrap, so prefer `gap`.

### Width and height

| Class | Meaning |
|---|---|
| `w-64`, `h-10` | from the scale: 16rem, 2.5rem |
| `size-10` | width and height together |
| `w-1/2`, `w-2/3` | a part of the parent |
| `w-full` | 100 % |
| `w-screen`, `h-dvh` | the window, `dvh` follows the bars of phone browsers |
| `w-fit`, `w-max`, `w-min` | as wide as the content |
| `max-w-md`, `max-w-3xl` | an upper limit with a name |
| `min-h-screen` | at least as high as the window |
| `aspect-video` | keeps the shape 16 to 9 |

A normal pattern for a page is: as wide as possible, but with a limit, centered, with space at the sides.

```html
<main class="mx-auto w-full max-w-3xl px-4 py-8">
  <h1 class="text-2xl font-bold">Settings</h1>
</main>
```

Avoid a fixed height for boxes with text. When the text gets longer or the user enlarges it, it runs out of the box. Use padding, and `min-h-` if needed.

### Values outside the scale

Square brackets take any value: `w-[37rem]`, `top-[3px]`, `h-[calc(100dvh-4rem)]`. Spaces are not allowed in a class, so write an underscore: `grid-cols-[200px_1fr]`. For a CSS variable there is a short form with round brackets: `w-(--sidebar-width)`.

One such value is fine for a picture with an exact size. Many of them are a sign that a value is missing in your theme.

### Position and layers

`relative`, `absolute`, `fixed` and `sticky` set the position, and `top-0`, `right-4` or `inset-0` the place. `inset-0` means zero on all four sides.

```html
<div class="relative w-fit">
  <button class="rounded p-2">Inbox</button>
  <span
    class="absolute -top-1 -right-1 rounded-full bg-red-600 px-1.5 text-xs
           text-white"
  >3</span>
</div>
```

An `absolute` element is placed relative to the nearest parent that has a position. That is why the parent gets `relative`. Without it, the number would fly to the corner of the page. Forgetting this is the most common mistake here.

`z-10`, `z-20` and so on set the order when things overlap. They work only on elements with a position, or on children of flex and grid.

### Content that is too long

`overflow-hidden` cuts, and `overflow-auto` scrolls when needed. For text, `truncate` cuts one line with three dots, and `line-clamp-3` cuts after three lines. In a flex row, a text gets its dots only if it may shrink, so add `min-w-0` to it. This tip solves a problem on which people lose hours.

### Hiding

`hidden` removes an element from the page, also for screen readers. `invisible` keeps its place. `sr-only` hides it only from the eyes, for text that is meant for screen readers.

### Exercise

Build a dialog frame: the background covers the whole window and is black with half transparency (`bg-black/50`). In the middle stands a white box, at most `max-w-md` wide, with at least 1rem distance to the edges on a phone. If the content is higher than the window, the box scrolls.

### Solution

```html
<div class="fixed inset-0 grid place-items-center bg-black/50 p-4">
  <div class="max-h-full w-full max-w-md overflow-auto rounded-lg bg-white p-6">
    <h2 class="text-lg font-semibold">Delete file?</h2>
  </div>
</div>
```

The padding of the outer box guarantees the distance on small screens. `w-full` with `max-w-md` means "all the space up to a limit". `grid place-items-center` centers in both directions.

### Key points

- One spacing step is 0.25rem, so `4` means 1rem.
- Use `gap` for space between children, not margins.
- `w-full max-w-...` with `mx-auto` is the standard for a centered page.
- An absolute element needs a parent with `relative`.
- `min-w-0` lets text in a flex row shrink and be cut.

### Questions

Question: What does `p-4` mean in CSS?
Answer: A padding of four spacing steps. One step is 0.25rem by default, so it is 1rem, or 16 pixels at the normal text size.

Question: How do you center a block with a maximum width?
Answer: With `mx-auto` and a limit such as `max-w-3xl`, usually together with `w-full` and `px-4` for the distance on small screens. The automatic margins share the free space on both sides.

Question: The text in a flex row does not get its three dots, although it has truncate. Why?
Answer: A flex child is by default not allowed to become smaller than its content. Add `min-w-0` to the child. Then it can shrink, and truncate cuts the text.

Question: When do you use square brackets in a class?
Answer: For a single value outside the scale, such as an exact size from outside. If the same value appears several times, it belongs in the theme with a name.

## Text, colors and borders
A page consists mostly of text. Good sizes, line heights and contrasts decide whether people like to read it. Tailwind has classes for all of it.

### Text

| Class | Effect |
|---|---|
| `text-xs`, `text-sm`, `text-base`, `text-lg`, `text-xl` up to `text-9xl` | size with a fitting line height |
| `font-normal`, `font-medium`, `font-semibold`, `font-bold` | weight |
| `font-sans`, `font-serif`, `font-mono` | family |
| `leading-6`, `leading-relaxed` | line height |
| `tracking-tight`, `tracking-wide` | space between letters |
| `text-left`, `text-center`, `text-end` | alignment |
| `uppercase`, `capitalize`, `italic`, `underline` | style |
| `tabular-nums` | digits of equal width, for tables |
| `text-balance`, `text-pretty` | better line breaks |

`text-lg/7` sets the size and the line height in one class. A size already brings a line height, so a separate `leading-` class is needed only if you want another one.

For long texts, limit the width. `max-w-prose` allows about 65 characters per line, which is comfortable to read.

### Colors

A color has a name and a number from 50 (very light) to 950 (very dark): `blue-50`, `blue-600`, `gray-900`. The same names work with every kind of class.

- `text-gray-700` for text
- `bg-gray-100` for the background
- `border-gray-300`, `ring-blue-500`, `outline-red-600`
- `fill-current` and `stroke-2` for SVG

The number after a slash is the **opacity**: `bg-blue-600/20` is a transparent blue. It changes only this color. `opacity-50` makes the whole element with all its children transparent.

`text-current` and `bg-current` use the present text color. An SVG icon with `fill="currentColor"` takes the color of the text around it, so one class on the parent colors both.

### Contrast

Pale gray text looks elegant and many people cannot read it. Normal text should have a contrast of at least 4.5 to 1 to its background. On white, `text-gray-500` is just about enough for normal text, and `text-gray-400` is not. This program calculates the contrast with the usual formula.

```javascript
function light(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return ((high + 0.05) / (low + 0.05)).toFixed(1);
}

console.log('black on white', contrast('#000000', '#ffffff'));
console.log('dark gray     ', contrast('#4b5563', '#ffffff'));
console.log('light gray    ', contrast('#9ca3af', '#ffffff'));
```

Output:
```text
black on white 21.0
dark gray      7.6
light gray     2.5
```

### Borders and corners

`border` gives 1 pixel on all sides, `border-2` two, and `border-b` only the bottom. Without a color class, the border takes the **color of the text**. In version 3 it was light gray, so old designs can suddenly show dark lines after an update.

`rounded-md`, `rounded-lg` and `rounded-full` round the corners, and `rounded-t-lg` only the upper ones. `divide-y divide-gray-200` on a list draws lines between its children and none at the ends.

### Rings, outlines and shadows

`ring-2 ring-blue-500` draws a line around the element that takes no space, so nothing moves when it appears. `outline-2 outline-offset-2` does this with the outline, which is the usual choice for keyboard focus. `shadow-sm`, `shadow-md` and `shadow-lg` lift an element.

### Backgrounds

```html
<section
  class="bg-linear-to-r from-blue-600 to-violet-600 p-8 text-white"
>
  <h2 class="text-2xl font-bold text-balance">Learn something every day</h2>
</section>
```

`bg-linear-to-r` is a gradient to the right, and `from-`, `via-` and `to-` are its colors. In version 3 the class was called `bg-gradient-to-r`. For pictures use `bg-cover bg-center`. An `<img>` with `object-cover` fills its box without distortion.

### Exercise

Build a list of three invoices in a frame: white background, thin gray border, rounded, lines between the entries. Left the number in medium weight, right the amount. The amounts must stand exactly under each other.

### Solution

```html
<ul class="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
  <li class="flex justify-between px-4 py-3">
    <span class="font-medium">Invoice 101</span>
    <span class="text-gray-700 tabular-nums">1,250.00</span>
  </li>
  <li class="flex justify-between px-4 py-3">
    <span class="font-medium">Invoice 102</span>
    <span class="text-gray-700 tabular-nums">88.50</span>
  </li>
  <li class="flex justify-between px-4 py-3">
    <span class="font-medium">Invoice 103</span>
    <span class="text-gray-700 tabular-nums">311.11</span>
  </li>
</ul>
```

`tabular-nums` gives each digit the same width, so units stand under units. `divide-y` draws two lines for three entries, without a special case for the last one.

### Key points

- Text sizes bring a line height. `text-lg/7` sets both by hand.
- Colors have steps from 50 to 950, and `/20` sets the opacity of that color.
- Keep a contrast of at least 4.5 to 1 for normal text.
- `border` sets only the width. In version 4 its default color is the text color.
- Rings and outlines take no space, so the layout does not move.

### Questions

Question: What is the difference between `bg-black/50` and `bg-black opacity-50`?
Answer: The first makes only the background color half transparent. The second makes the whole element half transparent, including its text and children.

Question: What is the difference between a border and a ring?
Answer: A border is part of the box and takes space, so adding it moves the content unless there was a transparent one before. A ring is drawn with a shadow and takes no space, so it is good for states such as focus.

Question: After an update from version 3 to 4, borders look dark. Why?
Answer: In version 3, a border without a color class was light gray. In version 4 it uses the text color, as in plain CSS. Add a color class, or set a default border color in the base layer.

Question: How do you give an icon the color of the text beside it?
Answer: Let the SVG use `currentColor` for fill or stroke, for example with `fill-current`. Then it follows the text color of its parent, also in hover and dark mode.

## Layouts with flex and grid
Two systems of CSS do nearly all layouts. **Flexbox** arranges items in one direction, a row or a column. **Grid** works in rows and columns at the same time. Tailwind gives short names to both.

### Flex: one direction

```html
<header class="flex items-center justify-between gap-4 px-4 py-3">
  <a href="/" class="font-bold">Shop</a>
  <nav class="flex gap-4">
    <a href="/orders">Orders</a>
    <a href="/help">Help</a>
  </nav>
</header>
```

`flex` makes a row. `justify-` works **along** the row, and `items-` **across** it. Here the free space goes between the two parts, and both are centered in height. With `flex-col`, the direction changes to a column, and the two words change their roles.

| Class | Meaning |
|---|---|
| `justify-start`, `-center`, `-end`, `-between` | along the main direction |
| `items-start`, `-center`, `-end`, `-stretch`, `-baseline` | across it |
| `flex-wrap` | go to a new line when there is no space |
| `flex-1` | grow and shrink, ignore the own size at the start |
| `flex-none` or `shrink-0` | keep the size |
| `grow` | take free space |
| `self-end` | another alignment for one child |
| `order-last` | show it last |

The most used pattern is one part with a fixed size and one that takes the rest:

```html
<div class="flex gap-3">
  <img class="size-12 shrink-0 rounded-full" src="/bo.jpg" alt="" />
  <div class="min-w-0 flex-1">
    <p class="truncate font-medium">Bo has sent you a very long message</p>
    <p class="text-sm text-gray-600">Yesterday</p>
  </div>
</div>
```

`shrink-0` protects the picture from being pressed flat. `min-w-0` allows the text to be cut.

`ml-auto` on one child pushes it and everything after it to the end. It is handy when only one button should stand at the right.

### Grid: rows and columns

```html
<ul class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
  <li class="rounded border p-4">One</li>
  <li class="rounded border p-4">Two</li>
  <li class="rounded border p-4 lg:col-span-2">Three</li>
</ul>
```

`grid-cols-3` makes three equal columns. `sm:` and `lg:` mean "from this screen width on", which the next chapter explains. `col-span-2` lets an item cover two columns, and `row-span-2` two rows.

A grid that decides the number of columns by itself needs no screen sizes:

```html
<ul class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-6">
  <li class="rounded border p-4">Card</li>
</ul>
```

Each column is at least 14rem wide. As many as fit stand side by side, and they share the rest. With `auto-fit` in place of `auto-fill`, a few cards stretch over the whole width.

For a page with a sidebar, give the columns by hand: `grid-cols-[16rem_1fr]`. The first is fixed, and the second takes the rest. If wide content, such as a table, breaks out of the second column, write `minmax(0,1fr)` instead of `1fr`.

### Aligning in a grid

`place-items-center` centers every item in its cell in both directions. `items-start` keeps cards at their own height. By default they are stretched, so all cards in a row have the same height, which is mostly what you want.

A card whose button always stands at the bottom, whatever the text length, combines both systems:

```html
<li class="flex flex-col rounded-lg border p-4">
  <h3 class="font-semibold">Basic</h3>
  <p class="mt-2 text-sm">For one person.</p>
  <button class="mt-auto rounded bg-blue-600 py-2 text-white">Choose</button>
</li>
```

The grid makes the cards equally high. Inside, `mt-auto` takes all the free space above the button.

If headings and texts in neighboring cards should start at the same height, use `grid-rows-subgrid` with `row-span-3` on the cards. They then share the rows of the outer grid.

### Which one to choose

- Items in a line that may have different sizes, such as a menu or buttons: flex.
- Things that must stand under each other in columns, such as cards or a form: grid.
- The frame of a page: grid.
- Centering one thing: `grid place-items-center`.

### A sticky header and footer

```html
<body class="flex min-h-dvh flex-col">
  <header class="sticky top-0 bg-white p-4">Shop</header>
  <main class="flex-1 p-4">Content</main>
  <footer class="p-4">Imprint</footer>
</body>
```

`min-h-dvh` makes the page at least as high as the window, and `flex-1` lets the middle take the free space, so the footer stands at the bottom even on a short page. `sticky top-0` keeps the header visible. A sticky element does not work if a parent has `overflow-hidden` or `overflow-auto`, because it then sticks to that parent.

### Exercise

Build an address form: "Street" uses the whole width. Under it stand "Postcode" and "City" in one row, where the city takes twice as much space. The button stands at the right end below.

### Solution

```html
<form class="grid grid-cols-3 gap-4">
  <label class="col-span-3">
    Street
    <input class="mt-1 w-full rounded border px-3 py-2" name="street" />
  </label>
  <label>
    Postcode
    <input class="mt-1 w-full rounded border px-3 py-2" name="postcode" />
  </label>
  <label class="col-span-2">
    City
    <input class="mt-1 w-full rounded border px-3 py-2" name="city" />
  </label>
  <button class="col-span-3 justify-self-end rounded bg-blue-600 px-4 py-2
                 text-white">
    Save
  </button>
</form>
```

Three columns give the ratio of one to two. `justify-self-end` moves the button inside its cell and keeps it from being stretched.

### Key points

- `justify-` works along the main direction, `items-` across it.
- `flex-1` takes the rest, `shrink-0` keeps a size, `ml-auto` pushes to the end.
- Grid with `auto-fill` and `minmax` adapts without screen sizes.
- `flex flex-col` with `mt-auto` keeps a button at the bottom of a card.
- `sticky` fails inside a parent with hidden or automatic overflow.

### Questions

Question: When do you use flex and when grid?
Answer: Flex for items in one direction whose sizes come from their content, such as toolbars. Grid when rows and columns must line up, such as cards, forms and page frames. They are often combined.

Question: What does flex-1 do?
Answer: It lets the item grow and shrink and starts from a size of zero, so the free space is shared evenly between all items with flex-1. The size of the content does not matter, apart from its minimum.

Question: How do you build a responsive card grid without breakpoints?
Answer: With `grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]`. The browser places as many columns of at least 14rem as fit and shares the rest.

Question: A sticky header scrolls away. What do you check?
Answer: Whether it has a top value, whether a parent has an overflow setting other than visible, and whether its parent is high enough. A sticky element stays only inside its parent.
