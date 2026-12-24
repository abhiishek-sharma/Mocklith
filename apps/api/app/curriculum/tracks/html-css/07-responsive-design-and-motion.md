---
title: Responsive design, themes and motion
level: intermediate
---

## Responsive pages and media queries
Your page is read on a phone with 360 pixels, on a laptop with 1,400, on paper, and by someone who has doubled the size of the text. You cannot design a version for each. **Responsive design** means one page that adapts to the space and the settings it meets.

### Flexible first

Most of the adapting needs no special rules. A page without any CSS already fits every width. Problems begin with your own fixed sizes. So the base is:

- the viewport line in the head,
- `max-width` instead of `width`,
- images with `max-width: 100%`,
- sizes in `rem`, `%`, `fr` and `clamp()`,
- grids with `auto-fit`, and flex lines that wrap.

Only when this is not enough do you need a **media query**: a condition around some rules.

### Mobile first

Write the styles for small screens without a condition. Then add rules for wider ones with `min-width`.

```css
.product {
  display: grid;
  gap: 1rem;
}
@media (min-width: 45rem) {
  .product {
    grid-template-columns: 2fr 3fr;
    gap: 2rem;
  }
}
```

The small version is usually the simple one, with everything below each other, so you add things instead of undoing them. The newer notation reads like mathematics: `@media (width >= 45rem)` and `@media (30rem <= width < 60rem)`.

Where should the limits lie, the **breakpoints**? Not at the sizes of certain phones, since next year there are others. Make the window slowly wider. Where the page begins to look bad, a line gets too long or a gap too large, there is a breakpoint. Two or three are enough for many sites. Use `rem` for them: when a user has larger text, the simple version stays longer, which is what they need. In a media query, `rem` always means the browser's font size, even if you changed the size of `html`.

### More than the width

| Query | True when |
|---|---|
| `(orientation: landscape)` | wider than high |
| `(prefers-color-scheme: dark)` | the user has chosen dark mode |
| `(prefers-reduced-motion: reduce)` | the user wants less movement |
| `(prefers-contrast: more)` | the user wants more contrast |
| `(forced-colors: active)` | the system replaces the colors, as in high contrast mode |
| `(hover: hover)` | the main pointer can hover, such as a mouse |
| `(pointer: coarse)` | the main pointer is not exact, such as a finger |
| `print` | the page is printed |

Combine them with `and`, with a comma for "or", and with `not`.

```css
@media (hover: hover) {
  .card:hover { background: #f3f6f4; }
}
@media (pointer: coarse) {
  .menu a { padding-block: 0.75rem; }
}
```

The first rule avoids the hover color that sticks after a tap. The second gives fingers larger targets. The width says nothing about the pointer: there are laptops with touch screens, and tablets with a mouse. The guidelines ask for targets of at least 24 by 24 CSS pixels, and about 44 is comfortable.

### Paper

```css
@media print {
  nav,
  .chat-button { display: none; }
  body { font-size: 11pt; color: black; background: white; }
  .recipe { break-inside: avoid; }
  a[href^="http"]::after { content: " (" attr(href) ")"; }
}
```

The navigation is useless on paper. `break-inside: avoid` tries not to divide a block between two pages, and the last rule prints the addresses of links.

### Navigation on small screens

Eight menu entries do not fit beside a logo on a phone. The usual choices are a line that can be scrolled sideways, a wrapping line, or a menu behind a button. For the button, use a real `<button>` with `aria-expanded`, a visible word "Menu" if possible, and hide the closed menu with `display: none` or `hidden`, so that the keyboard does not walk through invisible links.

### Testing

The developer tools have a device mode with the usual sizes. It is good for the layout, but it shows neither the speed of a real phone nor its keyboard, which covers half of the screen. Test on one real phone too. In addition, zoom to 400 percent on a laptop: the page must work without scrolling sideways, because then it has 320 CSS pixels left. Test long words and missing images, since real content is never as tidy as in the design.

### Exercise

A page has `.page { width: 1200px; display: flex; }` with a sidebar of `300px` and the content of `900px`. Rewrite it mobile first. The sidebar stands beside the content from 60rem, and the page is never wider than 75rem.

### Solution

```css
.page {
  max-width: 75rem;
  margin-inline: auto;
  padding-inline: 1rem;
  display: grid;
  gap: 1.5rem;
}
@media (min-width: 60rem) {
  .page {
    grid-template-columns: 18rem minmax(0, 1fr);
  }
}
```

Without a query, everything stands below each other and is as wide as the screen. From 60rem on, there are two columns. No fixed width is left except for the sidebar, which has room for it.

### Key points

- Begin with flexible sizes. Media queries are for what remains.
- Mobile first: simple styles without a condition, additions with `min-width`.
- Set breakpoints where the content needs them, in `rem`.
- Ask for the pointer and the user's preferences, not only for the width.
- Test with zoom, long words and a real phone.

### Questions

Question: What does mobile first mean, and what are its advantages?
Answer: The base styles are for small screens, and min-width queries add rules for larger ones. The base is simple, there is less to undo, and devices that match no query still get a working layout.

Question: How do you choose breakpoints?
Answer: By the content and not by device names. I make the window wider until the layout looks wrong, and set the limit there, usually in rem, so that it also reacts to the user's text size.

Question: Why should hover styles stand in a (hover: hover) query?
Answer: On touch screens there is no hover. Browsers imitate it after a tap, so the style may stay visible until the next tap. The query applies it only where the main pointer can really hover.

Question: What happens to a page at 400 percent zoom, and why does it matter?
Answer: The number of CSS pixels falls, a window of 1280 pixels has only 320 left, so the queries for small screens apply. People with low vision work this way, and the page must be usable without scrolling sideways.

## Container queries
You have a good card. In the main column it shows the image on the left and the text on the right. In the narrow sidebar this does not work. A media query cannot help, because the **window** is the same for both. A **container query** asks instead how much room the surrounding element has.

### Setting up

```html
<aside class="slot">
  <article class="card">
    <img src="/img/tea.jpg" alt="Green tea leaves" width="300" height="200">
    <div>
      <h3>Green tea</h3>
      <p>Fresh and light, from Nepal.</p>
    </div>
  </article>
</aside>
```

```css
.slot {
  container-type: inline-size;
  container-name: slot;
}
.card {
  display: grid;
  gap: 1rem;
}
@container slot (min-width: 28rem) {
  .card {
    grid-template-columns: 10rem 1fr;
  }
}
```

1. `container-type: inline-size` makes the element a **container**, whose width may be asked for.
2. `@container` looks for the nearest ancestor that is a container, here the one with the name `slot`, and compares its width. The name is optional.
3. The rules inside apply to elements **within** the container.

The card is now the same component everywhere. Someone can move it from the sidebar into the main column, and it changes by itself.

### An element cannot ask for itself

`.card` cannot be the container and also change its own columns by the query. The reason is simple. If a card became wider when it is narrow, the condition would change, and the browser would never come to an end. So a query styles only the inside. In practice you need a wrapper around the card, or you make the card the container and style its children.

`container-type: inline-size` has a price. The width of the container may no longer depend on its content, or there would be the same circle. For a normal block this is no problem, since it fills its parent anyway. But a container as a flex item with the width `auto`, or as an `inline-block`, can shrink to zero width. If a component suddenly disappears after you made it a container, this is the reason. Give it a width or `flex: 1`.

The value `size` allows queries on the height too, but then the height must also be given from outside.

### Units of the container

Inside a container there are units: `cqi` is 1 percent of its width, and `cqb` of its height, if it may be asked for.

```css
.card h3 {
  font-size: clamp(1.1rem, 0.9rem + 1.5cqi, 1.75rem);
}
```

The title grows with the space of the card and not with the window. Without a container, these units refer to the small viewport.

### Media query or container query?

| Question | Tool |
|---|---|
| How is the whole page arranged? | media query |
| What does the user prefer: dark, less motion? | media query |
| How does a component use its space? | container query |
| Do columns only need to wrap? | often neither, `auto-fit` or `flex-wrap` is enough |

### Asking for a style

There is a second kind, the **style query**. It asks for the value of a custom property on the container:

```css
@container style(--look: quiet) {
  .button { background: transparent; }
}
```

Support for style queries has come later than for size queries, so check it before you depend on them.

### Order of building

Think of a component as a thing that knows nothing about the page. It gets a space and makes the best of it. The page decides about columns and distances. This division makes components easy to reuse, and it is what interviewers want to hear when they ask about container queries.

### Exercise

A list of products has cards in a grid with `auto-fit`. From a card width of 20rem, the price should stand to the right of the title instead of below it. Show the necessary HTML structure and the CSS.

### Solution

```html
<ul class="products">
  <li class="product">
    <div class="head">
      <h3>Green tea</h3>
      <p class="price">6.50</p>
    </div>
  </li>
</ul>
```

```css
.products {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(15rem, 100%), 1fr));
  gap: 1rem;
}
.product {
  container-type: inline-size;
}
@container (min-width: 20rem) {
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
}
```

The `<li>` is the container, and `.head` inside changes. The `<li>` gets its width from the grid, so the containment does no harm. A media query would be wrong here, because the width of a card does not grow evenly with the window: when a new column fits, all cards become narrower again.

### Key points

- A container query reacts to the size of an ancestor, and a media query to the window or the user's settings.
- The ancestor needs `container-type: inline-size`, and only elements inside it can be styled.
- A container's width does not depend on its content, so it can collapse if nothing gives it a width.
- `cqi` is one percent of the container's width.

### Questions

Question: Why are container queries better than media queries for a reusable card?
Answer: The same card can stand in a wide column and in a narrow sidebar at the same time. The window has one width for both. A container query looks at the space that each card really has.

Question: Why can an element not query its own size to change itself?
Answer: It would lead to an endless circle: the query changes the size, and the new size changes the result of the query. So the rules apply only to descendants of the container.

Question: After you added container-type: inline-size, a component has no width. Why?
Answer: The container's width is calculated as if it had no content. If its width came from the content, as with a flex item or an inline-block, it becomes zero. Give it a width, flex: 1, or put the container on a block element.

## Custom properties and theming
The brand color stands in 80 places. The design changes, you search and replace, and you miss the three places where someone wrote it in another notation. **Custom properties**, often called CSS variables, give a value a name.

### Defining and using

```css
:root {
  --accent: #1f6f54;
  --space: 1rem;
}
.button {
  background: var(--accent);
  padding: calc(var(--space) / 2) var(--space);
}
```

A name begins with two hyphens, and capital letters count. `:root` is the `<html>` element. `var()` reads the value. A second argument is used if the property is not defined: `var(--accent, seagreen)`.

### They are inherited

This is the great difference from variables in tools such as Sass. A Sass variable is replaced once, when the file is built. A custom property lives in the browser. It is inherited like `color`, and each element can give it a new value for itself and everything inside.

```css
.button {
  --button-color: var(--accent);
  background: var(--button-color);
  border: 1px solid var(--button-color);
}
.button.danger {
  --button-color: #b3261e;
}
.dark-area {
  --accent: #7fd1b2;
}
```

The variant `.danger` changes one value, and all places follow. In `.dark-area`, every button gets the lighter green, although the rule knows nothing about buttons.

### A trap: when is it calculated?

```css
:root {
  --size: 1rem;
  --double: calc(var(--size) * 2);
}
.large {
  --size: 2rem;
  width: var(--double);
}
```

The width is 2rem and not 4rem. `--double` was calculated on `:root`, with the value that was valid there, and the **result** is inherited. If a value should follow the new `--size`, define `--double` on the element that uses it, for example with `* { --double: ... }` or in the class itself.

### Invalid values

The browser cannot check a custom property while it reads the file, because it does not know where the value will be used. If `--accent: 20px` ends up in `color`, the declaration is invalid only at the time of calculation. The browser then does **not** take an earlier `color` rule of the same element, as with normal mistakes. It uses the inherited value or the initial one. So this fallback does not work:

```css
.text {
  color: black;
  color: var(--accent); /* if --accent is 20px, not black but inherited */
}
```

### Working with JavaScript

```javascript
const root = document.documentElement;
root.style.setProperty("--accent", "#7a3cff");
const now = getComputedStyle(root).getPropertyValue("--accent").trim();
```

The script sets one value, and CSS does the rest. A script that writes `--x` with the position of the mouse, for example, leaves all decisions about the look in the style sheet.

### A theme with a switch

Users want three choices: light, dark, or like the system. Put the choice on the root as an attribute.

```css
:root {
  color-scheme: light dark;
  --page: light-dark(#ffffff, #141a18);
  --text: light-dark(#1c2321, #e6ece9);
  --accent: light-dark(#1f6f54, #7fd1b2);
}
:root[data-theme="light"] { color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; }
body {
  background: var(--page);
  color: var(--text);
}
```

`light-dark()` chooses by `color-scheme`. Without the attribute, the system decides. A short script in the head sets the stored choice before the first drawing. If it ran later, the page would flash in the wrong color.

Two layers of names keep a large project clean: raw values, such as `--green-700`, and roles, such as `--accent` and `--danger`, which point to them. Components use only the roles. Values that a design system shares in this way are called **design tokens**.

### Properties with a type

`@property` tells the browser what kind of value a custom property holds.

```css
@property --angle {
  syntax: "<angle>";
  inherits: false;
  initial-value: 0deg;
}
.ring {
  background: conic-gradient(from var(--angle), #1f6f54, #7fd1b2, #1f6f54);
  transition: --angle 1s;
}
.ring:hover {
  --angle: 360deg;
}
```

Without a type, the browser sees only text and cannot calculate steps between two texts, so nothing would move smoothly. With the type, it can. A wrong value also falls back to the initial value.

### What they cannot do

A custom property is a value and not a part of a name. It works neither in a selector nor in the condition of a media query: `@media (min-width: var(--wide))` is not valid. And `var(--n)px` gives no length. Multiply instead: `calc(var(--n) * 1px)`.

### Exercise

A component `.meter` shows a bar whose length comes from HTML: `<div class="meter" style="--value: 65">`. Write the CSS. If the value is missing, the bar is empty.

### Solution

```css
.meter {
  height: 0.75rem;
  border-radius: 999px;
  background: #e3e8e6;
  overflow: hidden;
}
.meter::before {
  content: "";
  display: block;
  height: 100%;
  width: calc(var(--value, 0) * 1%);
  background: var(--accent, #1f6f54);
}
```

The HTML gives only the data, and the CSS decides about the look. The number is multiplied by `1%`, because joining a number and a unit is not possible. This is one of the good uses of the `style` attribute. For screen readers, add the value as text.

### Key points

- Custom properties are inherited and can be changed for any part of the page, at any time.
- A property that uses another one is calculated where it is defined, and the result is inherited.
- Name roles, not colors, and let components use only the roles.
- They do not work in selectors and media conditions.
- `@property` gives a type, which makes them animatable.

### Questions

Question: What is the difference between a CSS custom property and a Sass variable?
Answer: A Sass variable is replaced when the file is built and does not exist in the browser. A custom property is part of the page: it is inherited, can have another value for each element or media query, and can be read and set by JavaScript.

Question: How do you build a theme switch without a flash of the wrong theme?
Answer: The colors are custom properties that depend on an attribute of the root element. A small blocking script in the head reads the stored choice and sets the attribute before the page is drawn for the first time.

Question: What happens if var() refers to a property that is not defined?
Answer: If there is a second argument, it is used. Otherwise the declaration becomes invalid when it is calculated, and the property takes its inherited value, or its initial value if it is not inherited.

Question: Why can a normal custom property not be animated smoothly?
Answer: The browser treats its value as unknown text, so it only jumps from one value to the other. When it is registered with @property and a syntax such as angle or color, the browser can calculate the values in between.

## Transforms and transitions
A panel that is suddenly there makes the visitor search for it. If it slides in within a fifth of a second, the eye understands where it came from. Movement in a user interface should explain something. This lesson covers the simplest kind: going from one state to another.

### Transforms

`transform` moves, turns or scales the finished picture of an element. The layout does not notice it: neighbors stay where they are.

```css
.a { transform: translate(20px, -50%); }
.b { transform: rotate(15deg); }
.c { transform: scale(1.1); }
.d { transform: translateX(100px) rotate(45deg); }
```

- The percentages of `translate` refer to the element **itself**. This makes `translate(-50%, -50%)` useful for centering.
- Several functions are applied so that the coordinate system changes step by step. `.d` moves to the right and turns there. `rotate(45deg) translateX(100px)` turns the direction first and then moves diagonally.
- `transform-origin` is the fixed point, by default the center.
- There are also single properties `translate`, `rotate` and `scale`. With them, one rule can change the scale without repeating the shift.

### Transitions

A **transition** draws the steps between an old and a new value.

```css
.button {
  background: #1f6f54;
  transition: background-color 150ms ease-out, transform 150ms ease-out;
}
.button:hover {
  background: #185843;
  transform: translateY(-2px);
}
```

The parts are the property, the duration, the timing function, and optionally a delay. Put the transition on the **normal state** and not on `:hover`. Otherwise it runs only on the way in, and the way back jumps. If you want two speeds, write both: the rule of the target state decides.

The **timing function** describes the course. `linear` is even and looks mechanical. `ease-out` starts fast and slows down, right for things that appear. `ease-in` suits things that leave. `cubic-bezier()` lets you draw your own curve, and `linear()` with many points can imitate a spring. For interfaces, 100 to 300 milliseconds are enough. Longer ones make people wait.

Avoid `transition: all`. It also animates changes that you did not think of, and it costs more.

### Which properties?

The browser can calculate steps between numbers, lengths and colors. It cannot between `display: none` and `block`.

For smooth movement, use `transform` and `opacity`. They can be handled by the graphics chip without calculating the layout again. `width`, `height`, `top` and `margin` need a new layout in every frame. A shadow that fades can be built with a pseudo-element whose `opacity` changes.

### Height to auto

"Open this box smoothly" is a common wish, and `height: auto` cannot be animated by default. A trick with grid works everywhere today:

```css
.box {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 250ms ease-out;
}
.box.open {
  grid-template-rows: 1fr;
}
.box > div {
  overflow: hidden;
}
```

The row grows from zero to the height of the content. The inner element must cut what sticks out. This needs layout work, but for one small box it is fine. When the box is closed, its links can still be reached with the keyboard, so also set `visibility: hidden` on the inner part, with a transition of the same length.

### Appearing and disappearing

An element that changes from `display: none` has no old state from which a transition could start. Two newer additions solve this:

```css
.toast {
  opacity: 0;
  display: none;
  transition: opacity 200ms, display 200ms allow-discrete;
}
.toast.visible {
  opacity: 1;
  display: block;
}
@starting-style {
  .toast.visible { opacity: 0; }
}
```

`@starting-style` gives the values for the first moment. `allow-discrete` keeps `display: block` until the way out is finished. Browsers without these simply show and hide the element at once, which is an acceptable fallback.

### Less motion

Large movements make some people dizzy or sick. They can say so in their system.

```css
@media (prefers-reduced-motion: reduce) {
  .panel {
    transition: opacity 150ms;
    transform: none;
  }
}
```

Less does not mean nothing. A short fade is fine, but nothing should fly across the screen.

### Exercise

A side menu, 280 pixels wide, should slide in from the left when the root has the class `menu-open`. When it is closed, its links must not be reachable with the Tab key.

### Solution

```css
.side-menu {
  position: fixed;
  inset: 0 auto 0 0;
  width: 280px;
  transform: translateX(-100%);
  visibility: hidden;
  transition: transform 250ms ease-out, visibility 250ms;
}
.menu-open .side-menu {
  transform: translateX(0);
  visibility: visible;
}
@media (prefers-reduced-motion: reduce) {
  .side-menu { transition: none; }
}
```

`transform` moves without layout work, and `-100%` fits any width. `visibility: hidden` takes the links out of the Tab order. In a transition, `visibility` stays `visible` for the whole time in both directions, so the menu does not vanish before it has slid out.

### Key points

- A transform changes the picture and not the layout. Its percentages refer to the element itself.
- Put the transition on the normal state, name the properties, and stay below about 300 milliseconds.
- Animate `transform` and `opacity` whenever possible.
- `grid-template-rows` from `0fr` to `1fr` opens a box to its content height.
- Respect `prefers-reduced-motion`.

### Questions

Question: Why does a transition work when the mouse enters but not when it leaves?
Answer: It is declared only in the :hover rule. When the state ends, the rule no longer applies, so the way back has no transition. Declare it on the element's normal state.

Question: Which properties are cheap to animate, and why?
Answer: transform and opacity. The browser can apply them when it puts the finished layers together, often on the graphics chip. Changes of size or position properties need layout and paint in every frame.

Question: How do you animate from height 0 to the height of the content?
Answer: Not directly, because auto cannot be animated by default. I use a grid whose row goes from 0fr to 1fr, with overflow: hidden on the child. Alternatively, a script measures the height, or a fixed max-height is used, which makes the timing inexact.

Question: What does prefers-reduced-motion mean for your code?
Answer: The user has asked the system for less motion, often because of dizziness. In this media query I remove large movements, parallax effects and automatic animation, and keep at most short fades.

## Keyframe animation
A transition needs a change of state and goes from A to B. An **animation** can start by itself, have many steps, and repeat. You need it for loading signs, for a hint that pulses once, and for effects that appear when the page is scrolled.

### Defining and using

```css
@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.08); }
}
.hint {
  animation: pulse 1.2s ease-in-out 2;
}
```

`@keyframes` gives the steps a name and values at certain times. `from` and `to` are other words for 0% and 100%. Several times can share a block. The property `animation` uses it: name, duration, timing, number of runs.

| Part | Values |
|---|---|
| `animation-name` | the name of the keyframes |
| `animation-duration` | `1.2s`, without it nothing moves |
| `animation-timing-function` | `ease`, `linear`, `steps(8)`, for each section between two steps |
| `animation-delay` | waiting time, a negative one starts in the middle |
| `animation-iteration-count` | a number or `infinite` |
| `animation-direction` | `normal`, `reverse`, `alternate` |
| `animation-fill-mode` | what applies before and after |
| `animation-play-state` | `running` or `paused` |

### Before and after

By default, an animation leaves nothing behind. After the end, the element jumps back to its normal styles. Before the start, during a delay, it shows them too. `animation-fill-mode` changes that:

- `forwards` keeps the values of the last step.
- `backwards` uses the first step already during the delay.
- `both` does both.

```css
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}
.list > li {
  animation: rise 300ms ease-out backwards;
  animation-delay: calc(var(--i, 0) * 60ms);
}
```

There is no `to` here. A missing step means "the normal styles of the element", so the entries move to where they belong. With `style="--i: 2"` on each entry, they come one after the other. Because the end is the normal state, `backwards` is enough. This is better than `forwards`, because kept animation values win over your normal rules, and a later `:hover` rule would have no effect on them.

### A loading sign

```css
@keyframes spin {
  to { rotate: 1turn; }
}
.spinner {
  width: 2rem;
  aspect-ratio: 1;
  border: 3px solid #d5deda;
  border-top-color: #1f6f54;
  border-radius: 50%;
  animation: spin 800ms linear infinite;
}
```

A round border with one side in another color turns evenly. `linear` is right here, because with `ease` it would brake in every round. Beside it stands a text such as "Loading" for those who cannot see it.

`steps(n)` jumps instead of gliding. With an image that shows eight pictures of a figure side by side, `steps(8)` plays them like a film.

### Animations that follow the scrolling

By default, time drives an animation. With `animation-timeline`, the scroll position can drive it:

```css
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: view()) {
    .photo {
      animation: rise linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 80%;
    }
  }
}
```

The photo appears while it enters the visible area. Not all browsers support this yet, so it is wrapped in `@supports`, and without it the photo is simply visible. The older way is an `IntersectionObserver` in JavaScript that adds a class.

> Make the visible state the normal one. If the CSS hides content and waits for a script or an effect to show it, some visitors see an empty page.

### Good manners

- An animation that never ends draws the eye away from the text. Use `infinite` only for loading signs, and stop them.
- Anything that moves for more than five seconds beside other content needs a way to pause it. The accessibility guidelines demand this.
- Nothing may flash more than three times per second. It can trigger seizures.
- For reduced motion, many projects write one general rule that switches animations off, and then allow the harmless ones:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

The very short duration, instead of `none`, still triggers the events `animationend` and `transitionend`, on which scripts may wait.

### Performance

The same rule as for transitions applies: `transform` and `opacity`. `will-change: transform` tells the browser to prepare a layer. Use it only shortly before an animation that is really not smooth. Each layer costs memory, and `will-change` on many elements makes a page slower.

### Transition or animation?

Use a transition if a state changes and the element should follow, because it can also turn around in the middle. Use an animation for a course with several steps, for repeating, or for something that starts without a change of state. When the movement depends on physics, on dragging, or on many connected parts, use JavaScript, for example with the method `element.animate()`, which takes the same keyframes.

### Exercise

A message should slide in from the right within 300 milliseconds, stay for 4 seconds, and fade out within 300 milliseconds, with one animation. Write the keyframes.

### Solution

The total is 4.6 seconds. 300 milliseconds of that are about 6.5 percent.

```css
@keyframes message {
  0% { opacity: 0; transform: translateX(100%); }
  6.5% { opacity: 1; transform: translateX(0); }
  93.5% { opacity: 1; transform: translateX(0); }
  100% { opacity: 0; transform: translateX(0); }
}
.message {
  animation: message 4.6s ease-out forwards;
}
```

`forwards` is needed, so that the message stays invisible at the end. It still lies in the page, so a script should remove it at `animationend`. For important messages, do not let them vanish by themselves, since slow readers need more time.

### Key points

- `@keyframes` describes the steps, and `animation` runs them with a duration and a number of repeats.
- `backwards` covers the delay, and `forwards` keeps the last step.
- A missing `to` or `from` means the element's normal styles.
- Let content be visible without the effect.
- Offer less motion, and a pause for everything that keeps moving.

### Questions

Question: What is the difference between a transition and an animation?
Answer: A transition runs when a property changes from one value to another, and it can reverse smoothly. An animation has named keyframes with any number of steps, can start by itself and can repeat.

Question: After an animation, the element jumps back to its old place. Why, and how do you change it?
Answer: By default, animation values apply only while it runs. animation-fill-mode: forwards keeps the last step. Often it is better to make the end state the normal style and animate only from the beginning.

Question: What does will-change do, and why not use it everywhere?
Answer: It tells the browser in advance that a property will change, so it can prepare a separate layer. Each layer needs memory and management, so using it on many elements makes the page slower. It is a last step for a measured problem.

Question: How do you make animations accessible?
Answer: Respect prefers-reduced-motion, let the user pause what moves for more than five seconds, avoid flashing more than three times per second, and never make information depend on having seen an animation.
