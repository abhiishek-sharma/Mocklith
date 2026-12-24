---
title: Interview preparation
level: advanced
---

## How Tailwind is asked, and tricky cases
Tailwind questions come in three forms: opinions ("Why would you use it?"), knowledge ("What does this class do?") and small building tasks. This lesson covers the first two. Behind most of them stands plain CSS, so an answer that names the CSS rule is always stronger.

### The opinion question

"Is Tailwind not just inline styles?" Do not defend it like a football team. A strong answer has three parts:

1. **What it solves.** Names, dead CSS, and fear of side effects. Styles stay at the element, and values come from one scale.
2. **What it costs.** Long class lists, names to learn, a build step, and a need for components.
3. **When you would not use it.** Mails, widgets in foreign pages, small text sites, a team with a working system of its own.

Compare it with the alternatives in one sentence each:

| Way | Strong | Weak |
|---|---|---|
| plain CSS with naming rules | no tools, full power | grows, needs discipline |
| CSS modules | names cannot collide | a second file, no shared scale |
| CSS in JavaScript | styles from data | costs work in the browser, trouble with server components |
| component library | finished parts | hard to give an own look |
| Tailwind | speed, one scale, small file | long lists, tied to markup |

### Translate at once

You should know the CSS for these without thinking.

| Class | CSS |
|---|---|
| `inset-x-0` | `left` and `right` zero |
| `size-full` | width and height 100 % |
| `flex-1` | `flex: 1` |
| `grid-cols-3` | `repeat(3, minmax(0, 1fr))` |
| `space-y-4` | margin on all children but the last |
| `truncate` | hidden overflow, no line break, three dots |
| `sr-only` | visually hidden, still read aloud |
| `mx-auto` | automatic margins left and right |
| `leading-none` | line height 1 |
| `ring-2` | a shadow of 2 px without blur |

Note that `grid-cols-3` contains `minmax(0, 1fr)`. That is why its columns stay equal even with long content, while `grid-cols-[1fr_1fr_1fr]` does not guarantee that.

### Tricky cases

**Which color?** `<p class="text-red-600 md:text-blue-600 text-green-600">` on a wide screen. Blue, because variants for screen sizes stand after plain classes in the CSS. On a narrow one, red and green fight, and the order in the file decides, not the order in the attribute. Say that you would never write this.

**Why does `h-full` do nothing?** 100 % of a parent without a fixed height is not defined. Give the parent a height, or use flex or grid, which stretch their children.

**Why does `z-50` not help?** The element has no position, or it stands inside a parent with its own **stacking context**, for example one with `opacity`, `transform` or `z-0`. Then it competes only with its brothers and sisters, not with the rest of the page.

**Why does `space-x-2` leave a gap when an item is hidden?** The margin belongs to the children, chosen by position. `gap` asks only for visible items.

**Why does `mt-4` on the first child move the parent?** Margins of a child and its parent join in plain CSS. Padding on the parent, `flow-root`, flex or grid stops that.

**`hidden` and `flex` on the same element?** Both set `display`, so one wins by file order. Use `hidden md:flex`, or switch between them in code.

**What does `bg-(--x)` mean?** It is the short form for `background-color: var(--x)`.

**Why is a class in the HTML but has no effect?** Go through the four steps: on the element, rule made, rule wins, CSS fits.

### Predict the number

"The scale says 4 is 1rem. What is `w-72` in pixels, and how large is the free space between three `w-72` cards with `gap-6` in a window of 1024 pixels with `px-8`?" Such questions test whether you can calculate with the scale.

```javascript
const px = (step) => step * 0.25 * 16;

const cards = 3 * px(72);
const gaps = 2 * px(6);
const sides = 2 * px(8);
console.log(px(72), cards, gaps, sides);
console.log('left over:', 1024 - cards - gaps - sides);
```

Output:
```text
288 864 48 64
left over: 48
```

The three cards fit, with 48 pixels left. With `gap-12`, the gaps need 96 pixels, and nothing is left.

### Good habits to mention

- "I start with the narrow layout and look where it breaks."
- "I put design values into the theme and name them by role."
- "I let ARIA attributes carry the state and style from them."
- "I never build class names from pieces."

### Exercise

Answer in three sentences: "Our designer says that Tailwind limits creativity, because everything has to come from the scale."

### Solution

The scale is a start, not a border: every value in it can be changed in the theme, and square brackets allow any single value. What it limits is accidental variety, such as five nearly equal grays, and most designers want that as well. I would sit down with the designer and turn their colors, sizes and fonts into the theme, so that design and code use the same names.

### Key points

- Name gain, price and limits of Tailwind, and compare without praise.
- Know the CSS behind the classes.
- Conflicts are decided by the order in the CSS file and by layers.
- Many "Tailwind bugs" are CSS: stacking, percentage heights, joined margins, minimum sizes.

### Questions

Question: What would you say to someone who calls Tailwind inline styles with extra steps?
Answer: Both keep the look at the element, that is right. But utilities have a shared scale, work with states, screen sizes and dark mode, are normal classes in a file that can be cached, and can be overridden in an orderly way. The real costs are the long lists and the need for components.

Question: Why does z-50 sometimes not bring an element to the front?
Answer: Either it has no position and is no flex or grid child, or an ancestor forms its own stacking context, for example through opacity or a transform. Then the number counts only inside this ancestor. Move the element out, or raise the ancestor.

Question: What is the difference between `grid-cols-2` and `grid-cols-[1fr_1fr]`?
Answer: The first uses minmax(0, 1fr), so both columns stay equal and may become smaller than their content. The second uses 1fr, whose minimum is the size of the content, so a long word can make one column wider.

Question: Which disadvantages of Tailwind have you met yourself?
Answer: A good answer is concrete: long lists that make reviews harder, classes built from pieces that had no CSS, conflicts when components accept classes. Then say what helped, such as components with variants, a sorter, and a merge function.

## Building tasks and scenarios
In many front-end interviews you get twenty minutes and a picture: "Build this." The interviewer looks at your order of work, not only at the result. Talk while you build: structure first, then layout, then look, then states.

### Task 1: a pricing section

"Three plans side by side, the middle one stands out, all buttons on one line."

```html
<section class="mx-auto max-w-5xl px-4 py-12">
  <h2 class="text-center text-3xl font-bold">Plans</h2>
  <ul class="mt-8 grid gap-6 md:grid-cols-3">
    <li class="flex flex-col rounded-xl border border-gray-300 p-6">
      <h3 class="text-lg font-semibold">Free</h3>
      <p class="mt-2 text-3xl font-bold">0</p>
      <ul class="mt-4 mb-6 space-y-2 text-sm">
        <li>One project</li>
      </ul>
      <a href="/start"
        class="mt-auto rounded border border-gray-400 py-2 text-center"
      >Start</a>
    </li>
    <li
      class="flex flex-col rounded-xl border-2 border-blue-600 p-6 shadow-lg
             max-md:order-first"
    >
      <p class="text-sm font-medium text-blue-700">Most chosen</p>
      <h3 class="text-lg font-semibold">Team</h3>
      <a href="/team"
        class="mt-auto rounded bg-blue-600 py-2 text-center text-white"
      >Choose Team</a>
    </li>
  </ul>
</section>
```

What to say while building: "It is a list, so I use `ul`. The grid makes the cards equally high, and `mt-auto` puts the buttons at the bottom. The highlighted card has a text and not only a color. On phones I show it first. This changes only the visible order, so for a real page I would think about whether the HTML order should be the same." The third card repeats the first, and in a project all three come from data.

### Task 2: a menu for phones

"On small screens, a button opens the menu. On wide ones, the links are always visible."

```html
<header class="border-b p-4 md:flex md:items-center md:justify-between">
  <div class="flex items-center justify-between">
    <a href="/" class="font-bold">Shop</a>
    <button
      id="menu-button" type="button" aria-expanded="false"
      aria-controls="menu" class="peer rounded border px-3 py-2 md:hidden"
    >Menu</button>
  </div>
  <nav id="menu" class="hidden data-open:block md:block">
    <ul class="flex flex-col gap-2 max-md:mt-4 md:flex-row md:gap-6">
      <li><a href="/new">New</a></li>
      <li><a href="/help">Help</a></li>
    </ul>
  </nav>
</header>
<script>
  const button = document.querySelector('#menu-button');
  const menu = document.querySelector('#menu');
  button.addEventListener('click', () => {
    const isOpen = menu.toggleAttribute('data-open');
    button.setAttribute('aria-expanded', String(isOpen));
  });
</script>
```

`hidden` is the base, `data-open:block` shows it on phones, and `md:block` always shows it on wide screens. The state is in an attribute, and `aria-expanded` tells a screen reader the same.

### Task 3: repair this layout

"Our chat page scrolls as a whole. Only the messages should scroll."

```html
<div class="flex h-dvh flex-col">
  <header class="border-b p-4">Chat with Bo</header>
  <ol class="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
    <li class="w-fit max-w-[75%] rounded-lg bg-gray-100 px-3 py-2">Hello</li>
    <li class="ml-auto w-fit max-w-[75%] rounded-lg bg-blue-600 px-3 py-2
               text-white">Hi Bo</li>
  </ol>
  <form class="flex gap-2 border-t p-4">
    <input aria-label="Message" class="min-w-0 flex-1 rounded border px-3" />
    <button class="rounded bg-blue-600 px-4 py-2 text-white">Send</button>
  </form>
</div>
```

The page has exactly the height of the window. The list takes the rest with `flex-1`, may become smaller than its content with `min-h-0`, and scrolls inside. `dvh` follows the bars of phone browsers, while `h-screen` can hide the field behind them. Forgetting `min-h-0` on a parent in between is the usual fault.

### Scenario: styles are missing after the release

**Answer:** "On my machine it works" points to a difference in the build. I check whether the class is in the finished CSS file. If not, the name was built from pieces, or the file is not read in the release, for example because the folder is in `.gitignore` or comes from a package. If the rule is there, an old CSS file may still be in the cache, because its name has no hash. If another rule wins, the order of the files differs between the two builds, and CSS without a layer is the first suspect.

### Scenario: introduce Tailwind in an old shop

**Answer:** I would not rewrite everything. First I load Tailwind without Preflight, so the old pages do not change, and with a prefix if names collide. Old CSS goes into a layer, so that utilities win where they are used. Then I put the shop's colors and sizes into the theme. New parts are built with Tailwind, and old ones when they are changed anyway. When most is done, I switch Preflight on and compare pictures of all page types. The risk is a long time with two systems, so I would agree on an end and on who decides about the theme.

### Scenario: marketing wants a new look for each customer

**Answer:** This is a case for roles. The components use only `bg-surface`, `text-ink`, `bg-brand`. For each customer, a small block of CSS variables is set, chosen by an attribute on the root such as `data-customer`. With `@theme inline`, the classes follow. New builds are not needed for a new customer. I would check the contrast of the customer's colors automatically and offer a text color that fits.

```javascript
function textOn([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  return (light + 0.05) / 0.05 > 1.05 / (light + 0.05) ? 'black' : 'white';
}

console.log(textOn([20, 33, 61]), textOn([255, 214, 10]));
```

Output:
```text
white black
```

### Exercise

Build from memory: a field with a label, a help text and an error text. The error text appears only when the field is wrong, the border turns red, and a disabled field looks gray. Use no JavaScript.

### Solution

```html
<div>
  <label for="code" class="font-medium">Customer number</label>
  <input
    id="code" required pattern="[0-9]{6}" aria-describedby="code-help"
    class="peer mt-1 block w-full rounded border border-gray-400 px-3 py-2
           user-invalid:border-red-600 disabled:bg-gray-100
           disabled:text-gray-500"
  />
  <p id="code-help" class="mt-1 text-sm text-gray-600">Six digits.</p>
  <p class="mt-1 hidden text-sm text-red-700 peer-user-invalid:block">
    Please enter exactly six digits.
  </p>
</div>
```

`user-invalid` waits until the user has worked on the field, so nothing is red at the start. Both texts come after the input, so `peer` works. In an app with a script, I would also set `aria-invalid` and connect the error text with the field.

### Key points

- Build in the order structure, layout, look, states, and speak while you do it.
- Keep state in attributes such as `aria-expanded`, and style from them.
- For areas that scroll inside: a fixed outer height, `flex-1`, `min-h-0` and `overflow-y-auto`.
- Introduce Tailwind step by step, without Preflight at first.
- Themes for customers are sets of CSS variables behind role names.

### Questions

Question: How do you make only one part of a page scroll?
Answer: The outer container gets the height of the window and is a flex column. The part gets `flex-1`, `min-h-0` and `overflow-y-auto`. Without min-h-0, it cannot become smaller than its content, and the page scrolls instead.

Question: How would you add Tailwind to an existing site without breaking it?
Answer: Load it without Preflight, use a prefix if class names collide, and put the old CSS into a layer. Build new parts with utilities and move old ones when they change. Turn Preflight on at the end and compare pictures of the pages.

Question: A class works in development but not in production. What are the likely causes?
Answer: A class name built from pieces, a source file that is not read in the production build, an old cached CSS file, or another order of files. I look first whether the rule exists in the finished CSS file.

Question: How do you support different brand colors per customer with one build?
Answer: Name colors by role, define them with `@theme inline` pointing to CSS variables, and set the variables per customer on the root element. The classes stay the same, and only the variables change at run time.
