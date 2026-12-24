---
title: CSS from zero
level: basic
---

## Adding CSS and writing rules
An HTML page without CSS is black text on white, with blue links. **CSS**, Cascading Style Sheets, describes how elements look and where they stand. Structure and look live in separate files, so you can change the design of a hundred pages in one place.

### A rule

```css
.price {
  color: #1f6f54;
  font-weight: 700;
}
```

- `.price` is the **selector**. It says which elements the rule is for, here all with `class="price"`.
- Between the braces stand **declarations**. Each has a **property**, a colon, a **value** and a semicolon.

A comment is written as `/* text */`. There is no comment with `//` in CSS.

### Three places for CSS

```html
<head>
  <link rel="stylesheet" href="/css/site.css">
  <style>
    .notice { padding: 1rem; }
  </style>
</head>
<body>
  <p class="notice" style="color: darkred">Closed today</p>
</body>
```

1. **An external file**, connected with `<link>`. This is the normal way. All pages share it, and the browser keeps it in its cache.
2. **A `<style>` element**, only for this page. It is useful for a small part that is needed at once.
3. **The `style` attribute** on one element. It is hard to override and cannot contain media queries or states such as hover. Leave it to scripts that set a calculated value.

### When CSS is wrong

CSS never reports an error on the page. If the browser does not understand a declaration, it **ignores that one** and goes on. This is a strength: you can write a new property, and old browsers skip it.

```css
.card {
  background: #eef4f1;
  background: color-mix(in oklab, seagreen 10%, white);
  colour: red;
  padding: 10;
}
```

A browser that knows `color-mix` takes the second background, and others keep the first. `colour` is a typing mistake and is ignored. `padding: 10` is ignored too, because a length needs a unit. Only 0 may stand without one. In the developer tools, ignored declarations are crossed out with a warning sign. If a **selector** is invalid, the whole rule is dropped, also the good selectors in the same list.

A missing brace is worse, because everything after it is read as part of the rule. If a file works down to a certain line and not after it, look there.

### Shorthand properties

A **shorthand** sets several properties at once.

```css
.box {
  margin: 10px;                 /* all four sides */
  margin: 10px 20px;            /* top and bottom, left and right */
  margin: 10px 20px 5px;        /* top, left and right, bottom */
  margin: 10px 20px 5px 0;      /* top, right, bottom, left: clockwise */
  border: 1px solid #ccc;       /* width, style, color */
  background: #fff url("/img/leaf.svg") no-repeat right top;
}
```

A shorthand also **resets** the parts that you do not name. `background: white` after `background-image: url(...)` removes the image. If you want to change only one part, use the long form, such as `background-color`.

### Styles that are there already

Browsers have a style sheet of their own, the **user agent style sheet**. It makes headings bold and large, gives lists a distance on the left and links a color. Your rules override it. Many projects begin with a short **reset** that removes differences:

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}
body {
  margin: 0;
  line-height: 1.5;
}
img,
svg,
video {
  display: block;
  max-width: 100%;
}
input,
button,
textarea,
select {
  font: inherit;
}
```

You will understand each line after this chapter. In short: sizes include the border, the page has no edge, media never leave their container, and form fields use the font of the page.

### Trying things out

Open the developer tools and choose an element. The Styles panel shows all rules that apply to it. You can switch declarations off, change values with the arrow keys, and add new ones. Nothing is saved, so you cannot break anything. When you like the result, copy it into your file. This is the fastest way to learn CSS.

### Exercise

The background of `.hero` disappears after this change. Explain and correct it. Also find the declaration that is ignored.

```css
.hero {
  background-image: url("/img/field.jpg");
  background-size: cover;
}
.hero {
  background: #20332b;
  font-size: 40;
}
```

### Solution

The shorthand `background` resets all its parts, also the image and the size. Use the long form, so that the color lies behind the image. `font-size: 40` has no unit and is ignored.

```css
.hero {
  background-color: #20332b;
  font-size: 2.5rem;
}
```

The color is still useful. It is visible until the image has loaded, and it keeps white text readable.

### Key points

- A rule is a selector and declarations. External files are the normal place.
- The browser ignores what it does not understand and reports nothing.
- Lengths need a unit, except 0.
- A shorthand resets all parts that it covers.
- Use the Styles panel to see which rules apply and to try values.

### Questions

Question: What are the ways to add CSS to a page, and which is preferred?
Answer: An external file with link, a style element in the page, and the style attribute. External files are preferred, because pages share them, the browser caches them, and structure stays separate from the look.

Question: What does the browser do with a property that it does not know?
Answer: It ignores that single declaration and continues. So you can write an older value first and a newer one after it, and each browser uses the last one that it understands.

Question: Why can a shorthand cause bugs?
Answer: It sets all its parts, and those that are not named go back to their initial values. For example, background: white removes a background image that was set before.

## Selecting elements
A rule is only as good as its selector. If it matches too little, some elements stay plain. If it matches too much, you break pages that you are not looking at.

### The basic selectors

| Selector | Matches |
|---|---|
| `p` | all `<p>` elements |
| `.note` | elements with the class `note` |
| `#intro` | the element with `id="intro"` |
| `*` | everything |
| `p.note` | `<p>` elements with the class `note` |
| `.note.large` | elements with **both** classes |
| `h1, h2` | a list: `h1` elements and `h2` elements |

An element can have several classes, separated by spaces: `<p class="note large">`. The order of the names does not matter.

Prefer classes. An element selector such as `p` is right for the basic look of all text. An `id` is unique and very strong in conflicts, as you will see, so keep it for labels and links.

### Combinators: where an element stands

| Selector | Matches |
|---|---|
| `nav a` | links anywhere inside a `nav`, at any depth |
| `ul > li` | list items that are direct children of a `ul` |
| `h2 + p` | a paragraph that directly follows an `h2` |
| `h2 ~ p` | all paragraphs after an `h2` with the same parent |

```html
<div class="card">
  <h2>Green tea</h2>
  <p>Fresh and light.</p>
  <p>From Nepal.</p>
  <div><p>In stock</p></div>
</div>
```

```css
.card p { color: gray; }          /* all three paragraphs */
.card > p { color: black; }       /* the first two */
.card h2 + p { font-size: 1.2em; } /* only "Fresh and light." */
```

A space is a combinator too, and the most common one. So `.note .large` and `.note.large` are different. The first means "an element `large` inside a `note`", the second "one element with both classes".

### Attributes

| Selector | Matches when the attribute |
|---|---|
| `[disabled]` | exists |
| `[type="email"]` | is exactly this value |
| `[href^="https"]` | starts with it |
| `[href$=".pdf"]` | ends with it |
| `[href*="example"]` | contains it |
| `[class~="note"]` | contains it as a whole word |
| `[lang\|="en"]` | is `en` or starts with `en-` |

```css
a[href$=".pdf"]::after { content: " (PDF)"; }
nav a[aria-current="page"] { font-weight: 700; }
input[type="checkbox"] { accent-color: #1f6f54; }
```

The second line is a good habit. The state is in the HTML for screen readers anyway, so the look follows it, and the two can never disagree.

### Read from right to left

To understand a long selector, start at the right end. `.sidebar ul li a` selects links. Then come the conditions: inside a list item, inside a list, inside the sidebar. The browser also begins at the right. It takes an element and checks whether the rightmost part fits, before it looks at the parents.

### Short selectors last longer

`.sidebar ul li a` breaks when someone changes the list into a `<nav>`. A class on the link, `.side-link`, works wherever the link stands. Long selectors are also strong in conflicts, so overriding them needs even longer ones. A good rule: one class, sometimes two, rarely more.

### Grouping with :is and :where

`:is()` takes a list and matches if one of the entries fits:

```css
:is(h1, h2, h3) + p { margin-top: 0; }
.article :where(h2, h3, p, ul) { margin-block: 0 1rem; }
```

The first replaces three selectors. `:where()` does the same, but it counts as nothing in conflicts, so each later class wins against it. This makes it the right tool for basic styles that should be easy to change.

### Exercise

Write selectors for: every second-level heading inside an `article`, links that open in a new tab, the paragraph directly after a `figure`, and buttons that have both the classes `button` and `danger` but are not inside a `dialog`.

### Solution

```css
article h2 { }
a[target="_blank"] { }
figure + p { }
.button.danger:not(dialog .button) { }
```

In the last line, there is no space between the two classes, because both are on one element. `:not()` takes a selector and excludes what fits it. `dialog .button` inside `:not()` is allowed in current browsers.

### Key points

- `.a.b` is one element with both classes, and `.a .b` is `b` inside `a`.
- `>` means child, a space means any depth, `+` the next sibling, `~` all following siblings.
- Attribute selectors can use states that are in the HTML, such as `aria-current`.
- Keep selectors short. One class is usually enough.
- `:where()` has no weight in conflicts, and `:is()` has.

### Questions

Question: What is the difference between ".a .b", ".a.b" and ".a > .b"?
Answer: The first matches elements with class b at any depth inside a. The second matches a single element that has both classes. The third matches b only when it is a direct child of a.

Question: What is the difference between + and ~ in a selector?
Answer: Both look at siblings that come after the first element. The plus sign matches only the one directly after it, and the tilde matches all that follow with the same parent.

Question: Why are long selectors a problem?
Answer: They depend on the exact HTML structure, so a small change breaks them. They also have a high specificity, so overriding them needs even longer selectors. A single class avoids both.

## Pseudo-classes and pseudo-elements
Some things cannot be written in the HTML: that the mouse is over a button, that a row is the third one, or the first line of a paragraph, which changes with the width. For these there are **pseudo-classes**, with one colon, and **pseudo-elements**, with two.

### States of the user

| Selector | Matches |
|---|---|
| `:hover` | the pointer is over the element |
| `:active` | it is being pressed |
| `:focus` | it has the focus |
| `:focus-visible` | it has the focus, and the browser thinks it should be shown, usually with the keyboard |
| `:focus-within` | it or something inside has the focus |
| `:disabled`, `:checked`, `:required` | states of form fields |
| `:link`, `:visited` | links not visited, or visited |
| `:target` | its `id` is in the address after `#` |

```css
.button {
  background: #1f6f54;
  color: white;
}
.button:hover {
  background: #185843;
}
.button:focus-visible {
  outline: 3px solid #f2a33a;
  outline-offset: 2px;
}
.button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
```

> Never write `outline: none` without a replacement. Someone who uses the keyboard then cannot see where they are.

Phones have no pointer that hovers. A `:hover` style may stay after a tap, and content that appears only on hover cannot be reached. So hover is an addition and never the only way.

For links, the order link, visited, hover, active matters, because the later rule wins when several match.

### Position among siblings

| Selector | Matches |
|---|---|
| `:first-child`, `:last-child` | the first, the last child |
| `:nth-child(3)` | the third |
| `:nth-child(even)` | 2, 4, 6 |
| `:nth-child(3n + 1)` | 1, 4, 7 |
| `:nth-child(-n + 3)` | the first three |
| `:nth-last-child(2)` | the second from the end |
| `:only-child` | a single child |
| `:first-of-type` | the first of its element name |
| `:empty` | no content at all, not even a space |

In `an + b`, the browser puts 0, 1, 2 and so on for `n`. For `-n + 3` this gives 3, 2, 1, and then values below 1, which match nothing.

A famous trap: `p:nth-child(2)` does **not** mean "the second paragraph". It means "an element that is the second child **and** a paragraph".

```html
<article>
  <h2>Title</h2>
  <p>One</p>
  <p>Two</p>
</article>
```

`p:nth-child(2)` matches "One", because it is the second child. `p:nth-of-type(2)` matches "Two". And `p:first-child` matches nothing here, because the first child is the heading. If classes matter, `:nth-child(2 of .note)` counts only elements with this class.

### Excluding and looking inside

`:not(.last)` matches everything that does not fit. `:has()` looks at what is inside or after an element, which was impossible in CSS for a long time:

```css
.card:has(img) { padding-top: 0; }
form:has(:user-invalid) .hint { display: block; }
li:not(:last-child) { border-bottom: 1px solid #ddd; }
```

A later lesson shows more uses of `:has()`.

### Pseudo-elements

A pseudo-element is a part that has no element of its own.

| Selector | Part |
|---|---|
| `::before`, `::after` | a generated child at the start or the end |
| `::first-line`, `::first-letter` | the first line or letter of a block |
| `::placeholder` | the placeholder text |
| `::marker` | the bullet or number of a list item |
| `::selection` | text that the user has marked |
| `::backdrop` | the layer behind an open dialog |

```css
.external::after {
  content: "";
  display: inline-block;
  width: 0.8em;
  height: 0.8em;
  margin-inline-start: 0.25em;
  background: url("/img/arrow.svg") center / contain no-repeat;
}
li::marker {
  color: #1f6f54;
}
```

`::before` and `::after` exist only if they have the property `content`, even if it is empty. A missing `content` is the usual reason why nothing appears. They are drawn **inside** the element, before or after its content. So they do not work on elements without content, such as `<img>` and `<input>`.

Use them for decoration only. Some screen readers read generated text, others do not, and it cannot be marked or found by searching. Real information belongs in the HTML.

### Exercise

A list has ten entries. The first three get a gold border on the left, every second row gets a gray background, and all but the last get a line below. Write three rules.

### Solution

```css
li:nth-child(-n + 3) {
  border-inline-start: 4px solid goldenrod;
}
li:nth-child(even) {
  background: #f3f3f3;
}
li:not(:last-child) {
  border-block-end: 1px solid #ddd;
}
```

The rules set different properties, so they do not disturb each other, and entry 2 gets all three. No entry needs a class, so new entries are styled at once.

### Key points

- One colon for a state or a position, two for a part of an element.
- Always show the focus, best with `:focus-visible`.
- `p:nth-child(2)` is the second child if it is a paragraph. `nth-of-type` counts by element name.
- `::before` and `::after` need `content` and are for decoration.

### Questions

Question: What is the difference between a pseudo-class and a pseudo-element?
Answer: A pseudo-class selects existing elements in a certain state or position, such as :hover or :first-child. A pseudo-element addresses a part that is not an element in the HTML, such as ::before or ::first-line.

Question: What is the difference between :nth-child(2) and :nth-of-type(2)?
Answer: nth-child counts all siblings, and the element must also match the rest of the selector. nth-of-type counts only siblings with the same element name. So p:nth-child(2) can match the first paragraph, if a heading comes before it.

Question: Why is :focus-visible often better than :focus?
Answer: It shows the focus ring when the browser expects that the user needs it, mainly with the keyboard, and not after each mouse click on a button. So designers have no reason to remove the ring.

Question: You wrote a rule for ::before and see nothing. What do you check first?
Answer: Whether the content property is set, since without it the pseudo-element is not created. Then whether it has a size, because an empty inline box is invisible, and whether the element can have generated content, which img and input cannot.

## Cascade, specificity and inheritance
You write `color: red`, and the text stays blue. Every beginner meets this, and many answer with `!important`. The browser is not random. It follows a fixed order of questions to choose one value for each property. This order is the **cascade**, the C in CSS.

### The questions, in order

If several declarations set the same property of the same element, the browser asks:

1. **Origin and importance.** Your style sheets win against the browser's own. `!important` reverses this order and puts a declaration above the normal ones.
2. **Layer.** If you use `@layer`, a later layer wins, and styles outside of any layer win against all layers. A later lesson explains it.
3. **Specificity.** The more specific selector wins. The `style` attribute stands above every selector.
4. **Order.** The last one wins.

It stops at the first question that has a clear answer. So the order in the file matters only if everything before is equal.

### Counting specificity

Count three numbers for each selector and write them side by side:

- **A**: how many ids,
- **B**: how many classes, attributes and pseudo-classes,
- **C**: how many element names and pseudo-elements.

| Selector | A, B, C |
|---|---|
| `*`, `:where(.x)` | 0, 0, 0 |
| `li` | 0, 0, 1 |
| `ul li::marker` | 0, 0, 3 |
| `.menu` | 0, 1, 0 |
| `a:hover` | 0, 1, 1 |
| `.menu li.active a` | 0, 2, 2 |
| `[type="text"]` | 0, 1, 0 |
| `#nav a` | 1, 0, 1 |
| `:is(#nav, .menu) a` | 1, 0, 1 |

Compare from left to right. A higher A wins, whatever B and C are. It is not a decimal number: one class is stronger than any number of element names. Combinators such as `>` count nothing. `:is()`, `:not()` and `:has()` count as the **strongest** selector in their list, even if another one matched.

This small program does the comparison and may help you to remember it:

```javascript
function compare(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? "first wins" : "second wins";
  }
  return "equal, the later rule wins";
}
console.log(compare([0, 1, 0], [0, 0, 12]));
console.log(compare([1, 0, 0], [0, 5, 3]));
console.log(compare([0, 1, 1], [0, 1, 1]));
```

Output:
```text
first wins
first wins
equal, the later rule wins
```

### An example

```html
<p class="note" id="intro">Which color am I?</p>
```

```css
#intro { color: blue; }
p.note { color: green; }
.note { color: red; }
```

The text is blue, although two rules come later, because 1,0,0 beats 0,1,1 and 0,1,0. The order in the `class` attribute never matters, only the order in the CSS.

### Why !important makes things worse

`!important` wins against every normal declaration, also the `style` attribute. The next person who wants another value needs `!important` as well, and a stronger selector. Soon the file is full of it. Better ways are:

- find out in the developer tools which rule wins,
- make that selector weaker, or use the same specificity later in the file,
- put foreign styles into a lower layer.

It has a few honest uses: helper classes such as `.hidden { display: none !important; }`, or overriding inline styles that a foreign script sets.

### Inheritance

Some properties pass from parent to child. If you set `color` and `font-family` on `body`, all text inside uses them. In general, text properties are inherited: `color`, the `font` family, `line-height`, `text-align`, `letter-spacing`, `list-style`, `cursor`, `visibility`. Properties of the box are not: `margin`, `padding`, `border`, `width`, `background`, `display`, `position`.

**An inherited value is weaker than every rule that matches the element itself.** This explains a common surprise:

```css
#page { color: black !important; }
a { color: teal; }
```

A link inside `#page` is teal. The strong rule is for `#page` and not for the link. The link has a rule of its own, so nothing is inherited.

Every property accepts these words:

| Value | Meaning |
|---|---|
| `inherit` | take the value of the parent |
| `initial` | the value from the CSS standard |
| `unset` | `inherit` if the property is inherited, otherwise `initial` |
| `revert` | the value from the browser's own style sheet |

`initial` for `display` is `inline`, also for a `<div>`. If you want the usual look back, use `revert`. `all: unset` applies to nearly all properties at once.

### Exercise

Which color does the link have, and why? What is the smallest change to make it green?

```html
<nav id="top" class="menu"><a class="link active" href="/">Home</a></nav>
```

```css
#top a { color: gray; }
.menu .link.active { color: green; }
a { color: blue !important; }
.link { color: red; }
```

### Solution

It is blue. `!important` is decided before specificity, so the weakest selector wins. If you remove `!important`, the link is gray, because `#top a` has 1,0,1 and the green rule only 0,3,0. So you must also write the gray rule with a class, for example `.menu a`, with 0,1,1. Then the green rule wins in a clean way.

### Key points

- The browser compares importance and origin, then layers, then specificity, then order.
- Specificity is ids, then classes, then elements, compared from the left.
- `!important` starts a fight that others must continue. Make selectors weaker instead.
- Text properties are inherited, box properties are not, and a direct rule always beats an inherited value.
- `revert` brings back the browser's style. `initial` does not.

### Questions

Question: How does the browser decide which of several rules wins?
Answer: First by origin and importance, then by cascade layer, then by specificity, and at last by order, where the later one wins. It goes to the next step only if the present one is equal.

Question: Which wins, one class or eleven element selectors?
Answer: The class. Specificity is compared column by column, ids, then classes, then elements. A higher column cannot be reached by any number in a lower one.

Question: A child has another color than its parent, although the parent's rule has a very strong selector. Why?
Answer: The child gets the parent's color only by inheritance. Any rule that matches the child directly, even the browser's own rule for links, is stronger than an inherited value.

Question: What is the difference between initial, unset and revert?
Answer: initial sets the default of the CSS standard. unset inherits if the property is an inherited one, and otherwise acts like initial. revert goes back to the browser's style sheet, so a div is a block again.

## The box model
Everything on a page is a rectangle. Even a round button is a rectangle with rounded corners. If you know how the browser calculates the size of this rectangle, most questions of the kind "why is there a gap?" answer themselves.

### Four areas

```text
+--------------------------------------+
| margin                               |
|  +--------------------------------+  |
|  | border                         |  |
|  |  +--------------------------+  |  |
|  |  | padding                  |  |  |
|  |  |  +--------------------+  |  |  |
|  |  |  | content            |  |  |  |
|  |  |  +--------------------+  |  |  |
|  |  +--------------------------+  |  |
|  +--------------------------------+  |
+--------------------------------------+
```

- **Content**: the text or the image.
- **Padding**: space inside the border. The background fills it.
- **Border**: the line around it.
- **Margin**: space outside, always transparent, which keeps others away.

The question "margin or padding?" is easy to answer: should the background or the clickable area include the space? Then it is padding.

### What does width mean?

By default, `width` is the width of the **content** only. Padding and border are added.

```css
.a {
  width: 200px;
  padding: 20px;
  border: 2px solid;
}
.b {
  box-sizing: border-box;
  width: 200px;
  padding: 20px;
  border: 2px solid;
}
```

| Box | Total width | Width of the content |
|---|---|---|
| `.a`, `content-box` | 200 + 40 + 4 = 244px | 200px |
| `.b`, `border-box` | 200px | 200 - 40 - 4 = 156px |

With `border-box`, the width includes padding and border. This is easier to plan: two boxes with `width: 50%` stand side by side, whatever padding they have. So nearly every project sets it for all elements:

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}
```

The margin is never part of the width, in both models.

### Auto and limits

A block element fills the width of its parent by itself. So `width: 100%` is mostly not needed, and with margins it even makes the box too wide. For a readable column in the middle, limit it and share the rest:

```css
.content {
  max-width: 65ch;
  margin-inline: auto;
  padding-inline: 1rem;
}
```

`margin-inline` is the left and right margin, and `auto` takes the free space in equal parts. `65ch` is about 65 letters, a good length for a line.

Do not set a fixed `height` on boxes with text. When a visitor enlarges the letters, or the text is translated, the content flows out of the box. Use `min-height`.

### Margins that collapse

If two blocks stand below each other, their vertical margins do not add up. The larger one counts. This is **margin collapse**.

```css
h2 { margin-bottom: 30px; }
p { margin-top: 20px; }
```

The distance is 30 pixels and not 50. The idea is good for text, since paragraphs keep even distances. The same rule has a surprising side: the top margin of the **first child** joins with the margin of its parent, and moves the parent down instead of the child.

```html
<section class="panel">
  <h2>Title</h2>
</section>
```

If `h2` has a top margin and `.panel` has none, the background of the panel starts below the margin, and there is a white gap above it. It stops as soon as something lies between the two margins, such as a padding or a border on the panel, or when the panel gets `display: flow-root`. Margins never collapse horizontally, and not between the items of flexbox and grid.

Many teams avoid the whole subject. They give elements a margin in only one direction, or remove margins and use `gap` in a flex or grid container.

### Negative margins and outlines

A margin can be negative. `margin-inline: -1rem` pulls an image over the padding of its parent to the edges. Padding cannot be negative.

An `outline` is drawn around the border, but it takes no space, so it moves nothing. That is why browsers use it for the focus.

### Exercise

A card has `width: 300px`, `padding: 24px`, `border: 1px solid` and `margin: 16px`. How much space does it take horizontally with `content-box` and with `border-box`, with the margins? How wide is the text area in each case?

### Solution

- `content-box`: 300 + 48 + 2 = 350 for the box, plus 32 for the margins, so 382 pixels. The text has 300.
- `border-box`: 300 for the box, plus 32, so 332 pixels. The text has 300 - 48 - 2 = 250.

The padding and the border count twice, once for each side. That is the usual mistake in such calculations.

### Key points

- From the inside out: content, padding, border, margin.
- `content-box` adds padding and border to the width, and `border-box` includes them.
- Blocks fill their parent. Limit them with `max-width`, and avoid fixed heights.
- Vertical margins of blocks collapse to the larger one, also between a parent and its first child.
- Collapse does not happen in flex and grid containers.

### Questions

Question: What is the difference between content-box and border-box?
Answer: With content-box, the default, width covers only the content, and padding and border are added. With border-box, width is the total of content, padding and border, so the content area shrinks. The margin is outside in both.

Question: What is margin collapse?
Answer: Vertical margins of neighboring blocks, or of a parent and its first or last child, join into one margin with the size of the larger. It does not happen in flex or grid containers, horizontally, or when a border, padding or flow-root separates them.

Question: Do you use margin or padding for the space around the text in a button?
Answer: Padding. It belongs to the button, so the background covers it and it can be clicked. Margin is the distance to other elements.

Question: Two boxes with width 50% do not fit side by side. What are possible reasons?
Answer: With content-box, their padding and border come on top of the 50 percent. Margins or a gap are never included. With inline-block elements, the space between them in the HTML also takes room. Use border-box, or better flexbox or grid.

## Units, sizes and calculations
Is `16px` a good size for text? For you, perhaps. A person with low vision has set the browser to 24, and your pixels ignore this. Choosing the right unit decides whether a page adapts to people and screens.

### The units you need

| Unit | Relative to | Use it for |
|---|---|---|
| `px` | nothing, a CSS pixel | borders, small shadows |
| `rem` | the font size of the `<html>` element | text, spacing, most sizes |
| `em` | the font size of the element | spacing that grows with its text |
| `%` | usually the same size of the parent | flexible widths |
| `vw`, `vh` | 1 percent of the window's width or height | large areas |
| `dvh`, `svh`, `lvh` | the height with moving, with visible, or without browser bars | full-height areas on phones |
| `ch` | the width of the digit 0 | the length of lines |
| `fr` | a share of the free space, only in grid | columns |

A **CSS pixel** is not a point of the hardware. On a phone with a pixel ratio of 3, one CSS pixel covers three by three points. So text with `16px` has a similar real size on all devices.

### rem and em

The default font size of browsers is 16 pixels, and users can change it. `1rem` is this size. So `1.5rem` is 24 pixels for most people, and more for those who need more.

`em` uses the font size of the element. For `font-size` itself, it uses the size of the parent. That leads to a trap:

```css
ul { font-size: 0.8em; }
```

A list inside a list is 0.8 × 0.8 = 0.64 of the normal size, and the third level is 0.51. With `rem` this does not happen. `em` is right where something should follow its own text, such as the padding of a button:

```css
.button {
  font-size: 1rem;
  padding: 0.5em 1em;
}
.button.large {
  font-size: 1.5rem;
}
```

The large button gets larger padding by itself.

Do not write `html { font-size: 10px }` to make the numbers easier. It ignores the setting of the user. Some projects write `62.5%`, which respects it, but it makes every foreign component smaller.

### Percentages

The parent's **width** is the base for `width`, and also for `margin` and `padding`, even at the top and bottom. For `height`, the base is the parent's height, and this works only if the parent has a definite height. That is why `height: 100%` so often does nothing: the parent's height depends on its content, so there is no value to take a part of. Use `min-height: 100dvh` for a full screen, or let flexbox or grid stretch the element.

### Calculating

```css
.sidebar-layout {
  --sidebar: 16rem;
}
.main {
  width: calc(100% - var(--sidebar));
}
.dialog {
  width: min(40rem, 100% - 2rem);
}
.title {
  font-size: clamp(1.5rem, 1rem + 2.5vw, 3rem);
}
```

- `calc()` mixes units. Around `+` and `-` there must be spaces.
- `min(a, b)` takes the smaller value. The dialog is 40rem wide, but on a small screen it leaves one rem at each side. This one line replaces `width` with a `max-width`.
- `max(a, b)` takes the larger one. It works like a minimum, which confuses many people at first.
- `clamp(minimum, wish, maximum)` keeps a value between two limits.

Work through the `clamp`. With a window of 400 pixels, the wish is 16 + 10 = 26 pixels, and this lies between 24 and 48, so it counts. At 1,600 pixels, it would be 16 + 40 = 56, so the maximum of 48 counts.

> Never set text in `vw` alone, such as `font-size: 4vw`. It does not grow when the user zooms. Add a part in `rem`, as above.

### The size of the content

Three words describe sizes that come from the content:

- `min-content`: as narrow as possible, which is the longest word.
- `max-content`: as wide as the text needs without a break.
- `fit-content`: as wide as the content, but at most the space that is there.

`width: fit-content` with `margin-inline: auto` centers a small box without a fixed width.

`aspect-ratio: 16 / 9` calculates the missing side from the other. It keeps the space free for a video.

### Which unit?

Text in `rem`. Spacing in `rem`, or in `em` if it belongs to a text. Borders in `px`. Widths with `%`, `fr` or `max-width`. Line length in `ch`. Full screens in `dvh` or `svh`. Letter spacing in `em`. Line height without a unit, as `1.5`, so that each element multiplies its own font size.

### Exercise

With a root size of 16px, calculate the font size and the padding on the left in pixels for `.box` and `.inner`.

```css
.box { font-size: 1.25rem; padding: 1em; }
.inner { font-size: 0.8em; padding: 1rem 2em; }
```

`.inner` lies inside `.box`.

### Solution

- `.box`: 1.25 × 16 = 20px for the text. The padding is 1em of its own size, so 20px.
- `.inner`: 0.8 × 20 = 16px, because `em` in `font-size` means the size of the parent. The padding on the left is 2em of its own size, so 32px. At the top it is 1rem, so 16px.

### Key points

- `rem` follows the user's font size. Use it for text and spacing.
- `em` in `font-size` refers to the parent and multiplies when nested.
- Percentage heights need a parent with a definite height.
- `min()`, `max()` and `clamp()` make sizes flexible without media queries.
- Give `line-height` without a unit.

### Questions

Question: What is the difference between em and rem?
Answer: rem always refers to the font size of the root element. em refers to the font size of the element itself, or of its parent when it is used for font-size. So em values multiply in nested elements, and rem values do not.

Question: Why does height: 100% often have no effect?
Answer: It takes a part of the parent's height, and the parent must have a definite height. Normally the parent's height comes from its content, so the percentage cannot be calculated and is treated as auto.

Question: Why should line-height have no unit?
Answer: A number is inherited as a factor, so each element multiplies its own font size. A value such as 1.5em or 150% is calculated once and inherited as a fixed length, so a large heading inside gets lines that are too close.

Question: What does clamp(1rem, 2vw + 0.5rem, 2rem) do?
Answer: It uses the middle value, which grows with the window, but never goes below 1rem or above 2rem. The part in rem makes sure that the text still reacts to the user's settings and zoom.
