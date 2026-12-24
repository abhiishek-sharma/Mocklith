---
title: HTML and CSS
group: languages
summary: Build pages that everyone can use, with clear structure, solid layout and smooth rendering.
aliases: HTML, HTML5, CSS, CSS3
---

# Basic

## Elements carry meaning
HTML describes what each part of a page is, and CSS describes how it looks. Choose an element for its meaning: `nav` for main links, `main` for the main content, `h1` to `h6` for headings, `button` for an action and `a` for a link. Browsers, search engines and screen readers use that meaning. A screen reader user can jump from heading to heading or go straight to `main`. A page made only of `div` elements can look the same but gives none of this. The common trap is picking a heading level for its size. Pick the level that fits the outline, then set the size in CSS.

```html
<header>
  <nav aria-label="Main">
    <a href="/">Home</a>
    <a href="/orders">Orders</a>
  </nav>
</header>
<main>
  <h1>Your orders</h1>
  <article>
    <h2>Order 1042</h2>
    <button type="button">Cancel order</button>
  </article>
</main>
```

Question: Two pages look identical, but one uses only div elements. Who notices the difference, and why?
Answer: People who use screen readers or a keyboard notice, and so do search engines. Semantic elements tell them what each part is and give built-in behavior, such as jumping between headings and pressing a button with a key, while a div says nothing.

## The box model
Every element is drawn as a box. From the inside out it has content, padding, a border and a margin. By default `width` sets only the content, so padding and border are added on top. A box with a width of 200px, 20px of padding and a 2px border takes up 244px. With `box-sizing: border-box`, the width includes the padding and the border, which makes layouts much easier to plan. One surprise is margin collapse. In normal block layout, the bottom margin of one block and the top margin of the next join into one margin of the larger size. This does not happen between flex or grid items.

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}

.card {
  width: 200px;
  padding: 20px;
  border: 2px solid #ccc;
  margin-block: 16px;
}
```

Question: A box has width 200px, 20px of padding and a 2px border on each side. How wide is it by default, and what changes with border-box?
Answer: By default it is 244px wide, because padding and border are added to the content width. With box-sizing: border-box it is 200px in total, and the content area shrinks to make room.

## How the cascade picks a winner
When several rules set the same property on one element, the browser must pick one. For normal rules in your own style sheets, it compares specificity first. An id beats any number of classes, a class beats any number of element names, and an inline `style` attribute beats them all. If the specificity is equal, the later rule wins. `!important` jumps ahead of normal rules, so it often starts a fight in which every fix needs another one. Keep selectors short, mostly one class, and overriding stays easy. Some properties, such as `color`, also pass from parent to child, but any rule that targets the child directly beats an inherited value.

```css
p { color: black; }
.note { color: green; }
#intro { color: blue; }
.note { color: red; }

/* <p class="note"> is red: same specificity, later rule wins.
   <p class="note" id="intro"> is blue: an id beats a class. */
```

Question: You added a rule at the end of the file, but the old color still shows. What do you check?
Answer: Check the specificity of the rule that wins. A later rule wins only when the specificity is equal, so an older rule with an id, more classes, an inline style or !important still beats it.

## Labels make forms usable
Each form field needs a label that belongs to it. Connect them by giving the input an `id` and the label a matching `for`. A screen reader then says the label when the field gets focus, and a click on the label moves into the field. A placeholder is not a label, because it disappears as soon as the user types. Use the right `type` and `autocomplete` as well, so phones show a fitting keyboard and browsers can fill in the value. Link help or error text with `aria-describedby`, and do not show an error by color alone, because some people cannot see the difference.

```html
<form action="/signup" method="post">
  <label for="email">Email address</label>
  <input id="email" name="email" type="email"
         autocomplete="email" required aria-describedby="email-help">
  <p id="email-help">We send the receipt to this address.</p>
  <button type="submit">Continue</button>
</form>
```

Question: Why is a placeholder a poor replacement for a label?
Answer: The placeholder disappears when the user types, so they can no longer check what the field is for. A real label stays visible, is read out with the field and gives a larger area to click.

# Intermediate

## Flexbox lays out one line
Flexbox arranges items along one direction, a row or a column. `justify-content` places items along that main direction, and `align-items` places them across it. `gap` sets the space between them. `flex: 1` lets an item grow into the free space, which is handy for a toolbar with one wide search box. A trap many people meet is an item that will not shrink. Flex items refuse by default to become narrower than their content, so a long word or a code block pushes the layout wider than the screen. Setting `min-width: 0` on that item lets it shrink.

```css
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
}

.toolbar .search {
  flex: 1;
  min-width: 0;
}
```

Question: A flex item with a long line of text makes the page scroll sideways. Why, and what is the usual fix?
Answer: A flex item has an automatic minimum width based on its content, so it will not shrink below its longest piece of text. Set min-width: 0 on the item, then wrap or cut the text.

## Grid controls rows and columns
Grid lays out items in two directions at once. You define the columns on the container, and the items fall into place. The unit `fr` shares out the space that is left. Use grid when rows and columns must line up, and flexbox when the content should flow along one line. They work well together: a grid for the page, flexbox inside a card. The pattern below fits as many columns as the width allows without a media query. Take care with `order` and manual placement. They change what people see but not the order in the HTML, so moving through the page with the Tab key can jump around.

```css
.products {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 1rem;
}

.products .featured {
  grid-column: 1 / -1;
}
```

Question: When do you choose grid over flexbox?
Answer: Choose grid when items must line up in both rows and columns, because the container defines both. Flexbox fits content that flows along one row or column, such as a toolbar.

## Layouts that adapt to space
A responsive page works on any width. Start with a `meta viewport` tag, or phones may draw the page as if the screen were wide and then shrink it. Write the small screen styles first and add columns with `min-width` media queries. A media query looks at the whole window. A container query looks at the space its parent has, so the same card can be narrow in a sidebar and wide in the main column. Prefer flexible sizes such as `rem`, percentages and `clamp()`. Do not size text only in `vw`, since it then ignores the reader's zoom and font settings.

```css
.panel {
  container-type: inline-size;
}

.card {
  display: grid;
  gap: 1rem;
  font-size: clamp(1rem, 0.9rem + 0.5vw, 1.25rem);
}

@container (min-width: 30rem) {
  .card {
    grid-template-columns: 8rem 1fr;
  }
}
```

Question: The same card sits in a wide main column and in a narrow sidebar. Why does a container query fit better than a media query?
Answer: A media query knows only the window size, which is the same for both places. A container query reacts to the width of the parent, so each card can pick the layout that fits its own space.

## Positioning and stacking contexts
`position: absolute` takes an element out of the normal flow and places it against its nearest positioned ancestor, so people often set `position: relative` on the parent. When elements overlap, `z-index` decides which is on top, but only inside the same stacking context. A stacking context is a group that is layered as one unit. A positioned element with a `z-index` makes one, and so do `transform`, an `opacity` below 1 and `position: fixed`. This explains the classic bug of a menu with `z-index: 9999` that still sits behind a banner: its parent group is below the banner. Raise the parent, or move the menu out of it.

```css
.card { position: relative; }
.card .badge { position: absolute; top: 8px; right: 8px; }

/* The header is one group with level 1. */
.header { position: relative; z-index: 1; }
.header .menu { position: absolute; z-index: 9999; }

/* This covers the menu, because 2 is above 1. */
.banner { position: relative; z-index: 2; }
```

Question: A menu has z-index 9999 but a banner with z-index 2 covers it. How can that happen?
Answer: The menu is inside a parent that forms its own stacking context with a lower level than the banner. The 9999 counts only inside that parent, so you must raise the parent or move the menu out of it.

# Advanced

## Cascade layers for large style sheets
In a large project, rules from a reset, a library and your own components compete, and people win by writing heavier selectors. Cascade layers fix the order on purpose. `@layer` names the layers once, and for normal rules a later layer beats an earlier one whatever the specificity. A single class in your components layer then beats a long selector in the library layer. Two details surprise people. Rules outside any layer beat all layered rules. For `!important` rules the order is reversed, so an important rule in an early layer wins over one in a later layer. `:where()` helps too, because it adds no specificity.

```css
@layer reset, library, components;

@layer library {
  .form .row .button.primary { background: gray; }
}

@layer components {
  .button { background: teal; }
}

/* A button that matches both rules is teal: the later layer wins. */
```

Question: How do cascade layers let a simple class override a very specific library selector?
Answer: The browser compares layers before it compares specificity. If the library sits in an earlier layer, any normal rule in a later layer wins, even one with a single class.

## ARIA and custom controls
ARIA attributes change what assistive technology announces. They do not add behavior. Putting `role="button"` on a `div` makes a screen reader say button, but the element still cannot get focus and ignores the Enter and Space keys. You would have to add all of that yourself, so use a native element whenever one fits. When you do build a widget, show its state with attributes such as `aria-expanded` and change them in script as the state changes. For a modal window, the native `dialog` element opened with `showModal()` moves focus inside, blocks the page behind it and closes with the Escape key. Test with a keyboard and a real screen reader, because automatic checks find only some of the problems.

```html
<button type="button" id="filters-button"
        aria-expanded="false" aria-controls="filters">
  Filters
</button>
<div id="filters" hidden>
  <label><input type="checkbox" name="stock"> In stock only</label>
</div>

<script>
  const button = document.getElementById("filters-button");
  const panel = document.getElementById("filters");
  button.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
  });
</script>
```

Question: A teammate adds role="button" to a div and says it is now accessible. What is still missing?
Answer: The role changes only what is announced. The div still needs to take keyboard focus and to react to Enter and Space, and it must show disabled and focus states. A native button element gives all of this.

## From styles to pixels
To show a page, the browser works out the styles, calculates the size and position of every box (layout), draws the boxes into layers (paint) and puts the layers together on screen (compositing). The property you change decides how much is repeated. Changing `width` or `top` needs layout, a new background color needs paint, and `transform` or `opacity` can often be handled in compositing alone. That is why smooth animations use those two. A second cause of jank is a script that changes a style and then reads a size such as `offsetWidth` in a loop. Each read forces the browser to do layout at once. Do all the reads first, then all the writes. `will-change` can prepare a layer, but each layer uses memory, so use it rarely.

```css
.drawer {
  transform: translateX(-100%);
  transition: transform 200ms ease-out;
}

.drawer.open {
  transform: translateX(0);
}

@media (prefers-reduced-motion: reduce) {
  .drawer { transition: none; }
}
```

Question: Why is animating transform usually smoother than animating left?
Answer: Changing left makes the browser repeat layout and often paint on every frame. A transform can often be applied in the compositing step alone, so there is much less work for each frame.

## Fast first view without layout shifts
A browser normally waits for the style sheets in the `head` before it draws anything, so large or slow CSS delays the first view. A plain `script` tag also stops HTML parsing, while `defer` lets the file download in the background and runs it after parsing. Pages also feel broken when content jumps. Give images a `width` and a `height`, so the browser can reserve the right space before the file arrives. Use `loading="lazy"` for images far down the page, but not for the main image at the top, because the browser then starts loading it later. Check your changes with field data from real users as well as a test on your own fast laptop.

```html
<head>
  <link rel="stylesheet" href="/css/site.css">
  <script src="/js/app.js" defer></script>
</head>
<body>
  <img src="/img/hero.jpg" alt="A wooden desk by a window"
       width="1200" height="600" fetchpriority="high">
  <img src="/img/team.jpg" alt="Four people around a table"
       width="800" height="600" loading="lazy">
</body>
```

Question: Text jumps down when an image finishes loading. What causes it, and how do you stop it?
Answer: The browser did not know the size of the image, so it left no space and moved the text when the file arrived. Set width and height, or an aspect ratio in CSS, so the space is reserved from the start.
