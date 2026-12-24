---
title: Screen sizes, states and dark mode
level: intermediate
---

## Responsive design and container queries
The same page is read on a phone and on a wide monitor. In CSS you write **media queries** for this. In Tailwind you put a prefix before a class, a **variant**, that says from which width it applies.

```html
<div class="flex flex-col gap-4 md:flex-row">
  <aside class="md:w-64">Menu</aside>
  <main class="flex-1">Content</main>
</div>
```

On small screens, the two parts stand below each other. From the width `md` on, they stand side by side, and the menu gets a fixed width.

| Prefix | Applies from | At normal text size |
|---|---|---|
| none | always | 0 |
| `sm:` | 40rem | 640 px |
| `md:` | 48rem | 768 px |
| `lg:` | 64rem | 1024 px |
| `xl:` | 80rem | 1280 px |
| `2xl:` | 96rem | 1536 px |

### Small screens first

This is the most important rule: a class **without** a prefix applies to all sizes. A prefix means "this width **and wider**". So `sm:text-center` does nothing on most phones, because they are narrower than 40rem. To center on phones only, write `text-center sm:text-left`.

Build a page in this order: first the narrow version without any prefix. Then make the window wider, and when something looks wrong, add a class with a prefix. Often one or two are enough.

The next program imitates how the browser decides.

```javascript
const widths = { sm: 640, md: 768, lg: 1024 };

function active(classes, screen) {
  let result = null;
  for (const name of classes) {
    const [prefix, value] = name.includes(':') ? name.split(':') : ['', name];
    if (!prefix || screen >= widths[prefix]) result = value;
  }
  return result;
}

const columns = ['grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-3'];
for (const screen of [390, 700, 800, 1200]) {
  console.log(screen, active(columns, screen));
}
```

Output:
```text
390 grid-cols-1
700 grid-cols-2
800 grid-cols-2
1200 grid-cols-3
```

In the real CSS, all matching rules apply, and the wider ones stand later in the file, so they win. The order in your `class` attribute does not matter.

### Up to a width, and between two

`max-md:hidden` applies **below** `md`. Both can be joined: `md:max-lg:flex` only between the two. For one special width, use brackets: `min-[53rem]:flex`. Use these rarely. A page with many exceptions is hard to follow.

### Showing and hiding

`hidden md:block` shows an element from `md` on, and `md:hidden` only below it. Do not write the whole content twice, once for phones and once for monitors. Both copies are loaded, ids appear twice, and one is forgotten at the next change. Use it for small things, such as a menu button.

### Container queries

A card may stand in a wide column on one page and in a narrow one on another. The width of the **window** says nothing about this. A **container query** asks for the width of a parent.

```html
<div class="@container">
  <article class="flex flex-col gap-3 @md:flex-row">
    <img class="w-full @md:w-40" src="/lamp.jpg" alt="Lamp" />
    <p>A lamp for your desk.</p>
  </article>
</div>
```

`@container` marks the parent, and `@md:` applies when this parent is at least 28rem wide. Note that these sizes are different from the screen sizes: `@md` is 28rem, `md` is 48rem.

| Variant | From a container width of |
|---|---|
| `@xs:` | 20rem |
| `@sm:` | 24rem |
| `@md:` | 28rem |
| `@lg:` | 32rem |
| `@xl:` | 36rem |
| `@3xl:` | 48rem |

The element with `@container` cannot ask for its own size. The query goes to an element **around** the one with the variant. With several nested containers, give names: `@container/card` and `@md/card:flex`.

Use container queries for components that appear in different places, and screen sizes for the frame of the page. Container queries are part of version 4 and need no plugin.

### Sizes that flow

Sometimes no step is needed. `text-[clamp(1.5rem,1rem+2vw,3rem)]` grows with the window between two limits. The part in `rem` is necessary, so that the text still grows when a user zooms.

### Other conditions

- `print:hidden` for paper
- `landscape:flex` and `portrait:block` for the direction
- `pointer-coarse:p-4` for devices that are used with a finger, which need larger targets
- `motion-reduce:hidden` for people who want less movement

### Checking

Test real widths, not only the named ones. Drag the window slowly from 320 pixels up and watch for the places where something breaks. Look at the page with 200 % zoom too, which gives the same effect as a narrow screen. The page needs `<meta name="viewport" content="width=device-width, initial-scale=1" />`, or phones show the wide version in a small form.

### Exercise

A product area: on phones, picture above the text and the button over the whole width. From `md` on, the picture takes one third at the left, and the button is only as wide as its text.

### Solution

```html
<section class="grid gap-6 md:grid-cols-3">
  <img class="w-full rounded-lg" src="/desk.jpg" alt="Wooden desk" />
  <div class="md:col-span-2">
    <h2 class="text-xl font-semibold">Desk</h2>
    <p class="mt-2">Made of oak, 140 cm wide.</p>
    <button
      class="mt-4 w-full rounded bg-blue-600 px-4 py-2 text-white md:w-auto"
    >
      Add to cart
    </button>
  </div>
</section>
```

The version for phones has no prefix at all. Only three classes describe the difference.

### Key points

- Classes without a prefix apply everywhere. A prefix means "from this width on".
- Design the narrow version first and add what changes.
- `max-md:` is for below a width, and `md:max-lg:` for a range.
- `@container` with `@md:` reacts to the parent, not to the window.
- The page needs the viewport meta tag.

### Questions

Question: What does mobile-first mean in Tailwind?
Answer: Classes without a prefix are the base for all sizes, starting with phones. Prefixes such as `md:` add changes from a minimum width upward. So you describe the small layout first and then only the differences.

Question: `sm:hidden` should hide something on phones, but it hides it on the desktop. Why?
Answer: `sm:` applies from 40rem upward, so it hides on wider screens and not on most phones. For small screens only, use `max-sm:hidden`, or `hidden sm:block`.

Question: When do you need a container query instead of a breakpoint?
Answer: When a component is used in places of different width, such as a card in the main column and in a sidebar. The window has the same size in both cases. A container query reacts to the space that the component really has.

Question: Does the order of classes in the class attribute decide which one wins?
Answer: No. The order of the rules in the CSS file decides. Tailwind sorts them so that variants come after plain classes and wider breakpoints after narrower ones.

## Hover, focus and other states
A button looks different when the mouse is over it, when it is reached with the keyboard, when it is pressed, and when it is disabled. Each state is a variant before the class.

```html
<button
  class="rounded bg-blue-600 px-4 py-2 font-medium text-white
         hover:bg-blue-700
         focus-visible:outline-2 focus-visible:outline-offset-2
         focus-visible:outline-blue-600
         active:bg-blue-800
         disabled:cursor-not-allowed disabled:opacity-50"
>
  Save
</button>
```

`hover:bg-blue-700` creates one rule that applies only in this state. Unlike a normal CSS class with `:hover`, you see directly at the element what happens when.

### Focus must be visible

People who use the keyboard need to see where they are. `focus:` applies at every focus, also after a mouse click. `focus-visible:` applies when the browser thinks that a mark is helpful, mostly with the keyboard. Use the second for buttons. Never remove the outline without a replacement.

`focus-within:` applies to a parent when something inside has the focus. It is good for a frame around a field with an icon.

### Frequent variants

| Variant | When |
|---|---|
| `hover:`, `active:` | mouse over, pressed |
| `disabled:`, `checked:`, `required:` | state of a field |
| `invalid:`, `user-invalid:` | the content breaks a rule, the second only after the user has typed |
| `placeholder:` | the placeholder text |
| `first:`, `last:`, `odd:`, `even:` | position in the list |
| `empty:` | an element without content |
| `open:` | an open `<details>` or `<dialog>` |
| `before:`, `after:` | pseudo elements |
| `aria-expanded:`, `aria-selected:` | an ARIA attribute is `true` |
| `data-active:`, `data-[state=open]:` | a data attribute exists or has a value |

On touch screens, there is no real hover. In version 4, `hover:` applies only on devices that can hover, so buttons do not stay colored after a tap. So never hide something important behind a hover.

Variants can be joined and are read from left to right: `md:hover:underline`, `dark:disabled:bg-gray-800`.

### The state of a parent: group

Often the state is on the card, and the change should be in the title.

```html
<a href="/lamp" class="group block rounded-lg border p-4">
  <h3 class="font-semibold group-hover:underline">Desk lamp</h3>
  <p class="text-gray-600 group-focus-visible:text-black">Warm light</p>
</a>
```

`group` marks the parent, and `group-hover:` reads its state. With nested groups, use names: `group/item` and `group-hover/item:underline`. Without the `group` class on the parent, nothing happens, and there is no error.

### The state of a neighbor: peer

```html
<label class="block">
  Email
  <input
    type="email" required
    class="peer block w-full rounded border px-3 py-2 user-invalid:border-red-600"
  />
  <span class="hidden text-sm text-red-700 peer-user-invalid:block">
    Please enter a complete address.
  </span>
</label>
```

`peer` marks an element, and `peer-...:` works on elements that come **after** it with the same parent. It cannot look backward, because the CSS selector behind it only goes forward.

### Asking for the inside: has

`has-checked:bg-blue-50` colors a parent when a checked field is inside it. A whole choice card can so be marked without JavaScript:

```html
<label
  class="flex gap-3 rounded-lg border p-4 has-checked:border-blue-600
         has-checked:bg-blue-50 has-focus-visible:outline-2"
>
  <input type="radio" name="plan" value="team" />
  Team plan
</label>
```

`not-` turns a condition around: `not-last:border-b` gives a line to all but the last.

### States from JavaScript

If a script opens a menu, it should set an attribute that already has a meaning. The style follows from it, and there is only one truth.

```html
<button aria-expanded="false" class="group flex items-center gap-1">
  Filters
  <svg
    class="size-4 transition-transform group-aria-expanded:rotate-180"
    viewBox="0 0 16 16" aria-hidden="true"
  ><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" /></svg>
</button>
```

The script changes only `aria-expanded` to `true`. The arrow turns, and a screen reader learns the same news.

### Any selector

For a case without a name, write the selector in brackets with `&` for the element: `[&_a]:underline` styles all links inside, and `[&>p]:mt-4` direct paragraphs. This is useful for HTML that you do not write yourself. In your own HTML, put classes on the elements. The variants `*:` for direct children and `**:` for all descendants are similar.

### Exercise

Build a checkbox line without JavaScript: a hidden real checkbox, a drawn square that turns blue when checked, and a text that gets a line through it. Keyboard focus must be visible on the square.

### Solution

```html
<label class="flex items-center gap-2">
  <input type="checkbox" class="peer sr-only" />
  <span
    class="size-5 rounded border border-gray-500 peer-checked:border-blue-600
           peer-checked:bg-blue-600 peer-focus-visible:outline-2
           peer-focus-visible:outline-offset-2"
  ></span>
  <span class="peer-checked:line-through">Buy milk</span>
</label>
```

`sr-only` hides the field from the eyes but keeps it for keyboard and screen reader. `hidden` would remove it for everybody. Both spans come after the input, so `peer` reaches them. In many projects, `accent-blue-600` on a normal checkbox is enough and simpler.

### Key points

- A state is a prefix: `hover:`, `focus-visible:`, `disabled:`.
- `group` reads a parent, `peer` an earlier neighbor, `has-` the inside.
- Always keep a visible keyboard focus.
- Let scripts set `aria-` or `data-` attributes, and style from them.
- `hover:` in version 4 applies only on devices with real hover.

### Questions

Question: What is the difference between focus and focus-visible?
Answer: focus applies whenever the element has the focus, also after a click. focus-visible applies only when the browser considers a mark useful, mainly for keyboard use. So buttons show an outline for keyboard users and not at every click.

Question: How do you change a child when the mouse is over the parent?
Answer: Put `group` on the parent and a class such as `group-hover:underline` on the child. For nested groups, give them names, such as `group/card`.

Question: Why does `peer-checked:` not work on a label before the input?
Answer: It uses a CSS sibling selector, which only reaches elements that come after the marked one. Move the label after the input, or use `has-checked:` on a common parent.

Question: How would you style an open menu that is controlled by JavaScript?
Answer: Let the script set `aria-expanded` on the button or a data attribute on the panel, and use `aria-expanded:` or `data-[state=open]:` for the look. Then style and accessibility always agree.

## Dark mode
Many people set their system to dark. A page that stays white is unpleasant for them at night. Tailwind has the variant `dark:` for this.

```html
<div class="bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">
  <p class="text-gray-600 dark:text-gray-400">Last change: Monday</p>
</div>
```

By default, `dark:` follows the system setting through the media query `prefers-color-scheme`. You have nothing to set up.

### A switch on the page

Users often want to choose for this site alone. Then `dark:` must follow a class or an attribute that you control. In version 4, you redefine the variant in your CSS:

```css
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));
```

Now `dark:` applies to every element inside an element with the class `dark`, usually `<html class="dark">`. `:where` keeps the weight of the selector low, so the rule can still be changed by others. In version 3, the setting was `darkMode: 'class'` in the JavaScript configuration.

The choice has three values, not two: light, dark and "as the system". This function decides, and it can be tested without a browser.

```javascript
function isDark(saved, systemIsDark) {
  if (saved === 'dark') return true;
  if (saved === 'light') return false;
  return systemIsDark;
}

console.log(isDark('dark', false));
console.log(isDark('light', true));
console.log(isDark(null, true));
```

Output:
```text
true
false
true
```

### No white flash

If the class is set when your app starts, a dark user first sees a white page for a moment. So a very small script must run **before** the page is drawn, directly in the `<head>`:

```html
<script>
  const saved = localStorage.getItem('theme');
  const system = matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = saved === 'dark' || (saved !== 'light' && system);
  document.documentElement.classList.toggle('dark', dark);
</script>
```

It must be in the HTML itself, not in a file that loads later. If your site has a Content Security Policy, this script needs a permission by hash or nonce.

### Colors with a meaning

Writing `dark:` at every element is much work, and one forgotten class gives black text on a black ground. A better way for larger apps: name colors after their **role**, and change their values once.

```css
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

:root {
  --surface: white;
  --ink: oklch(0.21 0.03 265);
  --ink-soft: oklch(0.45 0.03 257);
}
.dark {
  --surface: oklch(0.21 0.03 265);
  --ink: oklch(0.97 0 0);
  --ink-soft: oklch(0.75 0.01 260);
}

@theme inline {
  --color-surface: var(--surface);
  --color-ink: var(--ink);
  --color-ink-soft: var(--ink-soft);
}
```

Now the HTML says `bg-surface text-ink`, once, and both modes are right. `@theme inline` tells Tailwind to write the inner variable directly into the class, so `bg-surface` becomes `background-color: var(--surface)`. This matters when the value is set again further down in the page. The next chapter explains `@theme`.

Use `dark:` for single exceptions, such as another shadow, and roles for the rest.

### Dark is not inverted

- Use a very dark gray and not pure black. Large white text on black seems to blur for many people.
- Raised parts are lighter than the ground. Shadows can hardly be seen in the dark, so use a lighter surface or a thin border.
- Strong colors look too bright. Take a lighter and paler step for text, for example `text-blue-300` and not `text-blue-600`.
- Check the contrast in both modes.
- Pictures with a white background need a frame or a dark version.

### Parts of the browser

`scheme-dark` sets the CSS property `color-scheme`. Scroll bars, date pickers and native fields then use dark colors too. Put it on the root: `<html class="scheme-light dark:scheme-dark">`. Without this, you see white scroll bars on a dark page.

### Exercise

Your app uses `@custom-variant` with the class `dark`. A preview box must always look **light**, even when the page is dark. With the roles from this lesson, how do you do that?

### Solution

```css
.dark .always-light {
  --surface: white;
  --ink: oklch(0.21 0.03 265);
  --ink-soft: oklch(0.45 0.03 257);
}
```

Inside the box, the variables have their light values again, so `bg-surface` and `text-ink` are light. This works because of `inline`: each element looks up `--surface` at its own place. Elements with explicit `dark:` classes inside the box would still be dark, which is one more reason to prefer roles.

### Key points

- `dark:` follows the system setting by default.
- For a switch, redefine it with `@custom-variant dark` and a class on the root.
- Set the class in a small script in the head to avoid a flash.
- Name colors by role and change their values once for the dark mode.
- Set `color-scheme` so that native parts are dark as well.

### Questions

Question: How do you let users switch between light and dark in version 4?
Answer: Redefine the variant in CSS with `@custom-variant dark (&:where(.dark, .dark *))` and set the class `dark` on the html element with JavaScript. Store the choice, and offer "as the system" as a third option.

Question: Why does a dark page flash white when loading, and how do you prevent it?
Answer: The class is set only after the app has started, when the page has already been drawn. A small inline script in the head must read the choice and set the class before the first drawing. On a server, a cookie can do the same.

Question: What is better than writing `dark:` on every element?
Answer: Colors named by role, such as surface and ink, based on CSS variables. The dark mode changes the values in one place, and the classes in the HTML stay the same. It avoids forgotten elements.

Question: What does color-scheme do?
Answer: It tells the browser which mode the page uses, so scroll bars, form fields and the default background match. In Tailwind you set it with `scheme-dark` or `scheme-light`.

## Transitions and animations
A change that happens at once can be hard to follow: a panel is suddenly there, a row is gone. A short movement shows what happened. Too much movement slows people down and makes some of them ill. So use it with a purpose.

### Transitions

A transition moves from one state to another when a value changes.

```html
<button
  class="rounded bg-blue-600 px-4 py-2 text-white transition-colors
         duration-150 hover:bg-blue-700"
>
  Send
</button>
```

- `transition-colors` says **which** properties change softly. `transition` covers the usual ones, `transition-transform` and `transition-opacity` a single one.
- `duration-150` is the time in milliseconds. 150 is already the default when a transition class is present.
- `ease-out`, `ease-in` and `ease-in-out` set the speed curve. `ease-out` starts fast and fits things that appear.
- `delay-100` waits first.

Put the transition on the normal state, not behind `hover:`. Otherwise the way back is sudden.

### Moving, turning, scaling

`translate-x-4`, `-translate-y-1`, `rotate-45` and `scale-95` change the picture of an element without moving its neighbors.

```html
<a
  href="/course"
  class="block rounded-lg border p-4 transition hover:-translate-y-1
         hover:shadow-lg motion-reduce:transition-none
         motion-reduce:hover:translate-y-0"
>
  Start the course
</a>
```

Browsers can animate transforms and `opacity` very cheaply, because no layout is calculated. Animating `width`, `height`, `top` or `margin` forces the browser to arrange the page again at each frame, and that can stutter on phones.

### Animations

Some movements run by themselves. Four are built in: `animate-spin` for a loading circle, `animate-pulse` for a placeholder, `animate-ping` for a signal, and `animate-bounce`.

```html
<div class="animate-pulse space-y-3" aria-hidden="true">
  <div class="h-4 w-2/3 rounded bg-gray-200"></div>
  <div class="h-4 w-full rounded bg-gray-200"></div>
</div>
```

This is a **skeleton**: gray bars in the shape of the text that is being loaded.

You define your own in the theme, together with its keyframes:

```css
@theme {
  --animate-slide-in: slide-in 0.2s ease-out;

  @keyframes slide-in {
    from { opacity: 0; translate: 0 0.5rem; }
    to { opacity: 1; translate: 0 0; }
  }
}
```

The class is then `animate-slide-in`.

### Appearing without JavaScript

An element that comes from `display: none` has no state before, so a transition has nothing to start from. The variant `starting:` gives this first state:

```html
<div
  popover
  id="hint"
  class="rounded border p-4 opacity-0 transition-all transition-discrete
         open:opacity-100 starting:open:opacity-0"
>
  Saved for later.
</div>
<button popovertarget="hint">Show</button>
```

`open:` is the visible state, and `starting:open:` is where it begins. `transition-discrete` lets `display` take part, so that the element also fades when it closes. Browsers that do not know this feature show the box without the movement, which is fine.

### Respect the setting for less motion

In the system settings, people can ask for less movement, for example because of dizziness. The variants `motion-reduce:` and `motion-safe:` ask for it. `motion-safe:animate-bounce` moves only for people who have not asked for less. Fading is mostly fine for them, while large movements across the screen are not. A loading circle may keep turning, because it carries information.

You can also handle it once for all in your CSS:

```css
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

The very small time, instead of none, keeps scripts working that wait for the end of a transition.

### How long

| Situation | Time |
|---|---|
| color on hover | about 100 to 150 ms |
| a menu or a hint appears | 150 to 200 ms |
| a panel slides in | 200 to 300 ms |
| something disappears | a little shorter than appearing |

Longer than 300 ms feels slow in a tool that people use all day.

### Exercise

Build a switch: a rounded track, gray, with a white knob at the left. When the checkbox inside is on, the track is green and the knob slides to the right. It must work with the keyboard and respect the setting for less motion.

### Solution

```html
<label class="inline-flex items-center gap-3">
  <input type="checkbox" role="switch" class="peer sr-only" />
  <span
    class="flex h-6 w-11 rounded-full bg-gray-400 p-0.5 transition-colors
           peer-checked:bg-green-700 peer-focus-visible:outline-2
           peer-focus-visible:outline-offset-2 peer-checked:*:translate-x-5
           motion-reduce:*:transition-none"
  >
    <span class="size-5 rounded-full bg-white transition-transform"></span>
  </span>
  Notifications
</label>
```

The knob is a child of the track, so `peer` cannot reach it directly. `peer-checked:*:translate-x-5` on the track means: when the field is checked, move the children. The track is 11 steps wide, the knob 5, and the padding takes half a step on each side, so 5 steps remain for the way.

### Key points

- A transition needs a property, a time and a change of state.
- Put the transition class on the normal state, not behind `hover:`.
- Animate transforms and opacity. Sizes and positions cost layout work.
- Own animations are a theme variable `--animate-...` with keyframes.
- Respect `prefers-reduced-motion`.

### Questions

Question: Why is animating `transform` better than animating `left` or `width`?
Answer: Transforms and opacity do not change the layout, so the browser can move the finished picture of the element. Changing left or width makes it calculate the layout again for each frame, which can stutter.

Question: What is the difference between a transition and an animation?
Answer: A transition runs when a value changes, from the old to the new one. An animation has keyframes, starts by itself and can repeat. Hover effects are transitions, and a loading circle is an animation.

Question: How do you support users who want less motion?
Answer: With the variants `motion-reduce:` and `motion-safe:`, which use the media query prefers-reduced-motion. Remove large movements and keep changes that carry information, perhaps as a short fade.

Question: A panel fades in on hover but disappears at once. What is wrong?
Answer: The transition class is probably behind the hover variant, so it exists only while the mouse is there. Put it on the normal state, so that both directions are soft.
