---
title: Layout with flow, flexbox, grid and position
level: intermediate
---

## Normal flow, display and overflow
Before you use any layout tool, the browser already has one. It is called **normal flow**, and it places blocks below each other and words beside each other, like a text document. Much of a good page is just that. Fighting against it is the most common beginner mistake.

### Block and inline

| Point | Block | Inline |
|---|---|---|
| Starts on a new line | yes | no |
| Width | fills the parent | as wide as its content |
| `width` and `height` | work | are ignored |
| Vertical margin | works | is ignored |
| Vertical padding | pushes others away | is drawn, but pushes nothing |
| Examples | `div`, `p`, `h1`, `ul`, `section` | `span`, `a`, `strong`, `em` |

So `margin-top` on a link seems broken. It is not, because the link is inline. Give it `display: inline-block`. Then it stays in the line but accepts width, height and vertical margins, like one large letter.

Because inline things behave like letters, the spaces between them in the HTML are visible. Two `inline-block` elements on separate lines in the file have a small gap. And an `<img>` stands on the line of the text, with a few pixels below it for letters such as g and p. `display: block` on the image removes this famous gap.

### The property display

`display` answers two questions: how does the element behave **outside**, among its neighbors, and how does it arrange its children **inside**?

| Value | Outside | Inside |
|---|---|---|
| `block` | block | flow |
| `inline` | inline | flow |
| `inline-block` | inline | flow, as a box of its own |
| `flex`, `grid` | block | flexbox, grid |
| `inline-flex`, `inline-grid` | inline | flexbox, grid |
| `flow-root` | block | flow, as a box of its own |
| `contents` | the box disappears | its children take its place |
| `none` | nothing is there | nothing is there |

### Ways to hide something

| Way | Takes space | Read by screen readers | Can be clicked |
|---|---|---|---|
| `display: none` or `hidden` | no | no | no |
| `visibility: hidden` | yes | no | no |
| `opacity: 0` | yes | **yes** | **yes** |
| a visually hidden class | almost none | yes | yes |

The last one is for text that only screen readers need:

```css
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
```

### When the content is too large

`overflow` decides what happens with content that does not fit.

- `visible`, the default: it sticks out and lies over what follows.
- `hidden`: it is cut off. A script can still scroll the element.
- `clip`: it is cut off, without any scrolling.
- `auto`: scrollbars appear if they are needed.
- `scroll`: scrollbars are always there.

If a page scrolls sideways on a phone, some element is wider than the screen. Do not hide it with `overflow-x: hidden` on the body. Find it. In the console, this lists the guilty ones:

```javascript
const width = document.documentElement.clientWidth;
const wide = [...document.querySelectorAll("*")].filter(
  (element) => element.getBoundingClientRect().right > width,
);
console.log(wide);
```

`scrollbar-gutter: stable` keeps the place for a scrollbar free, so that the page does not jump when one appears.

### Float

`float: left` puts an element at the left edge and lets the text flow around it. Before flexbox, whole pages were built with it, and you will still see that in old code. Today it has one good use, an image within a text:

```css
.portrait {
  float: left;
  margin-inline-end: 1rem;
}
.article::after {
  content: "";
  clear: both;
  display: block;
}
```

A float leaves the normal flow, so its parent does not count its height. If a container holds only floats, its height is zero, and its background vanishes. The rule with `clear: both` is the old repair, called clearfix. Today, `display: flow-root` on the container does the same.

Behind this stands the **block formatting context**. It is an area that lays out its inside independently. It contains its floats, does not let floats from outside in, and its margins do not collapse with those of its children. `flow-root` creates one on purpose. `overflow` other than `visible` or `clip`, flex and grid items, `inline-block`, floats and absolutely positioned elements also create one.

### Exercise

A row of three links must be 44 pixels high, so that fingers can hit them. `a { height: 44px; margin-top: 10px; }` changes nothing. Explain why and give the correction.

### Solution

Links are inline, so `height` and vertical margins are ignored.

```css
nav a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  margin-block-start: 10px;
}
```

`inline-flex` keeps the links in one line, accepts sizes, and centers the text vertically. `min-height` instead of `height` lets a link grow if its text needs two lines.

### Key points

- Blocks fill the width and stack. Inline elements flow like letters and ignore width, height and vertical margins.
- `display` sets the behavior outside and the layout inside.
- `display: none` removes, `visibility: hidden` keeps the space, and `opacity: 0` stays clickable.
- Find what is too wide instead of hiding the scrollbar.
- `display: flow-root` contains floats and margins.

### Questions

Question: What is the difference between inline, block and inline-block?
Answer: A block starts a new line, fills the width and accepts all sizes. An inline element stays in the text and ignores width, height and vertical margins. An inline-block stays in the line but accepts sizes and margins like a block.

Question: Compare display: none, visibility: hidden and opacity: 0.
Answer: display: none removes the element from layout and from screen readers. visibility: hidden keeps its space but makes it invisible and not usable. opacity: 0 makes it only transparent, so it takes space, can be clicked and is still read out.

Question: Why is there a small gap below an image in its container?
Answer: An image is inline and stands on the baseline of the text, so space for the lower parts of letters remains. display: block or vertical-align: bottom on the image removes it.

Question: What is a block formatting context?
Answer: An independent layout area. It contains its floats, and its margins do not collapse with those of its children. display: flow-root creates one, and so do flex and grid items, inline-blocks and elements with overflow other than visible or clip.

## Flexbox: one line and its alignment
A header with a logo on the left and a menu on the right. Three cards in a row. A box in the exact middle. For years such simple wishes needed tricks. **Flexbox** makes them short. It arranges elements along **one** direction and shares out the free space.

### The container and two axes

`display: flex` turns an element into a **flex container**. Its direct children become **flex items**, and only the direct ones.

```css
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}
```

Everything in flexbox depends on two axes. The **main axis** is the direction in which the items stand. The **cross axis** is at a right angle to it.

```text
flex-direction: row              flex-direction: column

 main axis ----------->           cross axis ----------->
+-----+ +-----+ +-----+   |      +-----+   |
|  1  | |  2  | |  3  |   |      |  1  |   |
+-----+ +-----+ +-----+   |      +-----+   |
                    cross |      |  2  |   | main
                          v      +-----+   v
```

- `justify-content` places the items along the **main** axis.
- `align-items` places them along the **cross** axis.

With `flex-direction: column`, the axes swap, and so do the two properties. This is the reason for most confusion. If `justify-content: center` does not center vertically, ask first in which direction the main axis runs.

### Alignment

| `justify-content` | Effect on the main axis |
|---|---|
| `flex-start` | all at the start, the default |
| `center` | all in the middle |
| `flex-end` | all at the end |
| `space-between` | first and last at the edges, equal space between |
| `space-around` | equal space on both sides of each item |
| `space-evenly` | equal space everywhere, also at the edges |

| `align-items` | Effect on the cross axis |
|---|---|
| `stretch` | all as high as the line, the default |
| `flex-start`, `flex-end`, `center` | at the start, the end, in the middle |
| `baseline` | the lines of text stand at the same height |

`stretch` is why cards in one row are equally high without any work. `baseline` is right for a large title beside small text. A single item can differ with `align-self`.

`justify-content` works only if there is **free space**. If the items fill the line, you see no effect. In a column, the container is only as high as its content, unless you give it a `min-height`.

### Centering

```css
.center {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100dvh;
}
```

This is the standard answer to "center a box in both directions".

### Auto margins

An `auto` margin in a flex container takes all the free space on its side. So you can push one item away from the others:

```css
.nav {
  display: flex;
  gap: 1rem;
}
.nav .sign-in {
  margin-inline-start: auto;
}
```

The links stay on the left, and "Sign in" goes to the right end. For this, `justify-content` would need an additional wrapper.

### Several lines

By default, all items stay in one line and get narrower. `flex-wrap: wrap` allows new lines.

```css
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
}
```

`gap` sets the space between items, first between the lines and then between the columns. It adds nothing at the outer edges, which was the problem with margins. `align-content` places the lines together if the container is higher than they need.

Each line is laid out alone. So in a wrapped row of cards, the last line does not line up with the columns above it. If you need that, use grid.

### The order

`order: -1` moves an item to the front, and `row-reverse` turns the direction around. Both change only the picture. The keyboard and the screen reader still follow the HTML, so the focus jumps around. Change the HTML instead, whenever the order has a meaning.

### Exercise

Build a card: an image at the top, then a title and a text, and a button that always stands at the bottom, also when the neighboring card has more text. The cards stand in a row.

### Solution

```css
.cards {
  display: flex;
  gap: 1rem;
}
.card {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.card .button {
  margin-block-start: auto;
  align-self: flex-start;
}
```

The outer container stretches all cards to the same height. Each card is a flex container itself, with a vertical main axis. The `auto` margin above the button takes the free space, so the button moves to the bottom. `align-self` keeps the button from being stretched to the full width.

### Key points

- Flexbox works on the direct children, along one main axis.
- `justify-content` is for the main axis and `align-items` for the cross axis. With `column` they swap directions.
- `gap` sets distances without outer margins.
- An `auto` margin takes all free space on its side.
- `order` changes only the look, not the order for the keyboard.

### Questions

Question: What is the difference between justify-content and align-items?
Answer: justify-content distributes items along the main axis, and align-items aligns them on the cross axis. In a row, that is horizontal and vertical. With flex-direction: column it is the other way round.

Question: How do you center an element horizontally and vertically?
Answer: Make the parent a flex container with justify-content: center and align-items: center, or a grid container with place-items: center. The parent needs a height that is larger than the content, such as min-height: 100dvh.

Question: justify-content: center in a column container shows no effect. Why?
Answer: The main axis is vertical, and the container is only as high as its content. There is no free space to distribute. Give the container a min-height.

Question: Why should you be careful with the order property?
Answer: It changes only the visual order. Tab and screen readers follow the order in the HTML, so the focus seems to jump. The source order should be the logical one.

## Flexbox: growing, shrinking and wrapping
A search field should take all the space that the buttons leave. A sidebar should be 250 pixels wide but give way on small screens. The three numbers behind this are `flex-grow`, `flex-shrink` and `flex-basis`. Many developers copy `flex: 1` for years without knowing them.

### The three parts

- `flex-basis` is the size on the main axis **before** space is shared out. `auto`, the default, means: take `width`, and if there is none, the size of the content.
- `flex-grow` says how large a share of the **free** space the item gets. The default is 0, so items do not grow.
- `flex-shrink` says how much of the **missing** space the item gives up. The default is 1, so all items can become narrower.

The browser works in steps. It adds up all bases and gaps. If space remains, it is shared by `flex-grow`. If space is missing, it is taken away by `flex-shrink`, multiplied by the basis, so that large items give more. This program does the calculation for a container of 600 pixels:

```javascript
function layout(width, items) {
  const used = items.reduce((sum, item) => sum + item.basis, 0);
  const free = width - used;
  const weight = (item) =>
    free >= 0 ? item.grow : item.shrink * item.basis;
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  return items.map((item) =>
    Math.round(item.basis + (total ? (free * weight(item)) / total : 0)));
}
const item = (grow, shrink, basis) => ({ grow, shrink, basis });

console.log(layout(600, [item(1, 1, 100), item(1, 1, 200)]));
console.log(layout(600, [item(1, 1, 0), item(1, 1, 0)]));
console.log(layout(600, [item(0, 1, 100), item(1, 1, 200)]));
console.log(layout(600, [item(0, 1, 300), item(0, 1, 600)]));
```

Output:
```text
[ 250, 350 ]
[ 300, 300 ]
[ 100, 500 ]
[ 200, 400 ]
```

Look at the first line. Both items have `flex-grow: 1`, and yet they are not equal. They share the **free** space of 300 equally, and each keeps its own basis. Only with a basis of 0, as in the second line, are they equally wide.

### The short form

Always write the short form `flex`, because it sets sensible values for the parts you leave out.

| You write | Means | Use |
|---|---|---|
| `flex: 1` | `1 1 0%` | equal columns, whatever the content is |
| `flex: auto` | `1 1 auto` | grows from its own size |
| `flex: none` | `0 0 auto` | keeps its size: icons, buttons |
| `flex: 0 0 250px` | fixed 250 | a fixed sidebar |
| `flex: 2` | `2 1 0%` | twice the share of `flex: 1` |

### The item that does not want to shrink

This is the best known problem with flexbox:

```html
<div class="row">
  <img class="icon" src="/img/file.svg" alt="">
  <p class="name">a-very-long-file-name-without-any-space-inside.pdf</p>
  <button type="button">Open</button>
</div>
```

```css
.row { display: flex; align-items: center; gap: 0.5rem; }
.icon { flex: none; width: 24px; }
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
```

Without `min-width: 0`, the row becomes wider than the screen. The reason is that a flex item has `min-width: auto` by default. This means that it never becomes narrower than its content needs, here the whole name. `min-width: 0` allows it, and then the three dots work. `overflow: hidden` or `auto` also removes this limit on the item itself. But if the long text lies deeper, for example in a `<p>` inside the item, you need `min-width: 0` on the item. In a column, the same is true for `min-height: 0`, when an area inside should scroll.

`flex: none` for the icon is just as important. Otherwise the icon is squeezed when space is short.

### Wrapping without media queries

```css
.fields {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}
.fields > * {
  flex: 1 1 15rem;
}
```

Read it as "I would like 15rem. If there is more, I grow. If there is not enough for two, I move to the next line." The browser decides about a new line by the basis, before any shrinking. In the last line, a single item grows to the full width, which is fine for form fields and often ugly for cards.

### Order of limits

`min-width` and `max-width` are stronger than the flex calculation. An item with `flex: 1; max-width: 300px` grows to at most 300 pixels, and the others share the rest. `width` is weaker than `flex-basis`, unless the basis is `auto`.

### Exercise

A container is 900 pixels wide without a gap. Item A has `flex: 1`, item B has `flex: 2`, and item C has `flex: 0 0 300px`. How wide are they? What changes if A and B have `flex-basis: auto` and their contents are 100 and 200 pixels wide?

### Solution

C takes 300. The remaining 600 are shared 1 to 2, because A and B have the basis 0. So A is 200 and B is 400 pixels wide.

With `auto`, the bases are 100 + 200 + 300 = 600, and 300 are free. A gets a third of them, so 100 + 100 = 200. B gets two thirds, so 200 + 200 = 400. The result is the same here only because the contents have the same relation of 1 to 2. With other contents, the widths would differ.

### Key points

- `flex-grow` shares free space, `flex-shrink` shares missing space, and `flex-basis` is the size before that.
- `flex: 1` has the basis 0, so the columns are equal. `flex: auto` starts from the content.
- A flex item is not narrower than its content by default. `min-width: 0` changes this.
- Use `flex: none` for icons and buttons.
- `flex: 1 1 15rem` with `wrap` gives fields that adapt without a media query.

### Questions

Question: What does flex: 1 mean?
Answer: It is short for flex-grow: 1, flex-shrink: 1 and flex-basis: 0%. The items start from zero and share the whole space equally, so they get the same width, as long as their minimum size allows it.

Question: Why do two items with flex-grow: 1 have different widths?
Answer: Their basis is auto, so each starts with the size of its content, and only the remaining space is shared equally. With a basis of 0, as in flex: 1, they become equal.

Question: A long text in a flex item pushes the layout beyond the screen. What do you do?
Answer: The item has min-width: auto and refuses to become narrower than its content. I set min-width: 0 on the item, and then break the text or cut it with an ellipsis.

Question: How does flex-shrink decide who gets narrower?
Answer: The missing space is divided by shrink factor times basis. So with equal factors, an item with a larger basis gives up more pixels, and all lose the same share of their size.

## Grid: columns, rows and gaps
Flexbox is good for one line. A page with a header, a sidebar and content, or a gallery whose columns line up, has two directions. **Grid** is made for this. You draw the lines on the container, and the items fall into the cells.

### Defining columns

```css
.gallery {
  display: grid;
  grid-template-columns: 200px 1fr 2fr;
  gap: 1rem;
}
```

This grid has three columns. The first has 200 pixels. The unit **fr** means a fraction of the **free** space, which is what remains after fixed columns and gaps. In a container of 832 pixels, the two gaps take 32 and the first column 200, so 600 are free. One share is 200, and the columns are 200, 200 and 400 pixels wide.

You need not define rows. When there are more items than cells, the browser adds rows as high as their content. Such rows are **implicit**, and `grid-auto-rows: minmax(8rem, auto)` gives them a size.

### Functions for tracks

A **track** is a row or a column.

| Value | Meaning |
|---|---|
| `repeat(3, 1fr)` | the same as `1fr 1fr 1fr` |
| `minmax(10rem, 1fr)` | at least 10rem, at most one share |
| `auto` | as large as the content, and it takes free space if no `fr` is there |
| `min-content`, `max-content` | as narrow as possible, as wide as needed |
| `fit-content(20rem)` | as wide as needed, but at most 20rem |

### Columns that adapt by themselves

This one line is among the most useful in CSS:

```css
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
  gap: 1rem;
}
```

Read it from the inside. Each column is at least 16rem wide, or 100 percent if the container is narrower than that. It may grow up to one share. And `auto-fit` makes as many columns as fit. On a phone you get one, on a large screen four, without a media query.

`auto-fit` and `auto-fill` differ only when there are **too few** items for one row. `auto-fill` keeps the empty columns, so the items stay small. `auto-fit` closes the empty ones, and the items grow over the whole width.

```text
three items, space for five columns

auto-fill:  [ 1 ][ 2 ][ 3 ][   ][   ]
auto-fit:   [   1   ][   2   ][   3   ]
```

### When 1fr is not equal

`1fr` means `minmax(auto, 1fr)`. The minimum is the size of the content. So a long word or a wide image makes its column wider than the others, or the grid wider than the screen. It is the same problem as in flexbox, and the cure is similar:

```css
.two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
```

With a minimum of 0, the columns are really equal. Then take care of the content with `overflow-wrap` or `overflow`.

### Alignment

An item fills its cell by default. Four properties change that:

| On the container | Moves |
|---|---|
| `justify-items` | the items within their cells, in the direction of the row |
| `align-items` | the items within their cells, in the direction of the column |
| `justify-content` | the whole grid in the container, horizontally |
| `align-content` | the whole grid in the container, vertically |

`place-items: center` sets the first two together. With `display: grid; place-items: center`, you center a single child in two lines. For one item there are `justify-self` and `align-self`.

### Flexbox or grid?

- **From the outside in: grid.** You know the columns and put content into them. Rows and columns must line up.
- **From the inside out: flexbox.** You have some things in a line, and their content decides about the sizes. A menu, a group of tags, an icon with text.

They work together: a grid for the page, and flexbox within a card. A flex item can be a grid container, and the other way round.

### Exercise

A container is 1,000 pixels wide, with `grid-template-columns: 1fr 300px 1fr` and `gap: 20px`. Calculate the columns. Then a long table that cannot become narrower than 500 pixels is placed in the first column. What happens?

### Solution

Two gaps take 40, and the middle column 300. 660 remain, so each `1fr` is 330 pixels.

With the table, the first column cannot be narrower than 500, because its minimum is the content. The last column gets what remains, 160 pixels. With `minmax(0, 1fr)` both stay 330, and the table sticks out unless it lies in a box with `overflow-x: auto`.

### Key points

- `fr` shares the space that remains after fixed tracks and gaps.
- `repeat(auto-fit, minmax(min(16rem, 100%), 1fr))` gives columns that adapt without media queries.
- `auto-fill` keeps empty columns, and `auto-fit` closes them.
- `1fr` has the content as its minimum. Use `minmax(0, 1fr)` for equal columns.
- Grid for two directions, flexbox for one.

### Questions

Question: When do you choose grid and when flexbox?
Answer: Grid when I define columns and rows on the container and items must line up in both directions, such as page layouts and galleries. Flexbox when items stand in one line and their content decides the size, such as toolbars. Often I use both, one inside the other.

Question: What is the difference between auto-fit and auto-fill?
Answer: Both create as many columns as fit. If there are fewer items than columns, auto-fill keeps the empty columns, while auto-fit collapses them, so the items grow into the space.

Question: What does 1fr mean, and why can columns with 1fr be unequal?
Answer: It is one share of the free space. But its minimum is the size of the content, so a wide element makes its column larger. minmax(0, 1fr) removes this minimum.

Question: How do you build a responsive card grid without media queries?
Answer: With grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr)). The browser fits as many columns of at least 16rem as possible, and shares the rest. The inner min avoids overflow on very narrow screens.

## Grid: placing items, areas and subgrid
So far the items filled the cells one after the other. Real pages need exceptions: a title across the full width, a sidebar over two rows, a picture that is twice as large. For this you address the **lines** of the grid.

### Lines

A grid with three columns has four vertical lines, numbered from 1. From the end, they count from -1.

```text
line  1      2      3      4
      |  A   |  B   |  C   |
line -4     -3     -2     -1
```

```css
.title { grid-column: 1 / -1; }
.photo { grid-column: 2 / 4; grid-row: 1 / 3; }
.large { grid-column: span 2; }
```

- `1 / -1` reaches from the first to the last line, so over the full width, however many columns are defined.
- `2 / 4` starts at line 2 and ends at line 4, so it covers two columns.
- `span 2` covers two columns and leaves the place to the browser.

`-1` counts only the columns that you **defined**. With implicit rows, `grid-row: 1 / -1` does not reach the end, because the last defined line is the first one.

### Areas with names

For the layout of a page, names are easier than numbers:

```css
.page {
  display: grid;
  min-height: 100dvh;
  grid-template-columns: 16rem minmax(0, 1fr);
  grid-template-rows: auto 1fr auto;
  grid-template-areas:
    "header  header"
    "sidebar main"
    "footer  footer";
}
.page > header { grid-area: header; }
.page > aside { grid-area: sidebar; }
.page > main { grid-area: main; }
.page > footer { grid-area: footer; }

@media (max-width: 45rem) {
  .page {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr auto auto;
    grid-template-areas:
      "header"
      "main"
      "sidebar"
      "footer";
  }
}
```

The drawing in the CSS is the layout. Each text is a row, and each word a cell. A name must form a rectangle, and a dot stands for an empty cell. The row with `1fr` takes the remaining height, so the footer is at the bottom even on a short page. For small screens you draw another picture, and the items follow.

As with `order` in flexbox, the visual order can now differ from the HTML. Keep the HTML in the order in which one would read it.

### Automatic placement

Items without a position go into the next free cell, row by row. If a wide item does not fit, it moves to the next row and leaves a hole. `grid-auto-flow: dense` fills holes with later small items. That suits a photo gallery, but not content with a meaning in its order. `grid-auto-flow: column` fills columns first.

### Placing things on top of each other

Two items may use the same cell. This is a simple way to put text over an image, without absolute positioning:

```css
.stack {
  display: grid;
}
.stack > * {
  grid-area: 1 / 1;
}
.stack > figcaption {
  align-self: end;
  padding: 1rem;
  color: white;
  background: rgb(0 0 0 / 60%);
}
```

All children lie in the first cell, and the later one is on top. The container is as high as the highest child, so nothing is cut when the text gets longer. With `position: absolute` that would not be the case.

### Subgrid

Cards in a row have a title, a text and a price. The title of one card needs two lines, and suddenly the texts do not start at the same height, because every card has its own inner layout. **Subgrid** lets a card use the lines of the outer grid.

```css
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(15rem, 100%), 1fr));
  gap: 1.5rem 1rem;
}
.card {
  display: grid;
  grid-row: span 3;
  grid-template-rows: subgrid;
  gap: 0.5rem;
}
```

Each card covers three rows of the outer grid and hands them on to its children. All titles of one line now share a row, and the row is as high as the highest title. `subgrid` works for columns too, for example for forms, where all labels have the width of the longest.

### Seeing the lines

In the developer tools, a small badge "grid" stands beside the element. A click shows the lines with their numbers and names on the page. Turn it on whenever a grid surprises you.

### Exercise

A grid has four equal columns. The first article covers two columns and two rows. All others cover one cell. Below 40rem there is only one column, and nothing may be wider. Write the CSS.

### Solution

```css
.news {
  display: grid;
  gap: 1rem;
}
@media (min-width: 40rem) {
  .news {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .news > :first-child {
    grid-column: span 2;
    grid-row: span 2;
  }
}
```

The small version needs no columns, because a grid without a definition has one. The rule for the large article must stand **inside** the media query. A `span 2` in a grid with one column would create a second, implicit column, and the layout would break.

### Key points

- Lines are numbered from 1 and from the end from -1. `1 / -1` is the full defined width.
- `grid-template-areas` draws the layout with names.
- Two items in one cell lie on top of each other, and the container still knows their height.
- Subgrid lets children use the lines of the outer grid, so parts of neighboring cards line up.
- Automatic and manual placement change the look, not the reading order.

### Questions

Question: What does grid-column: 1 / -1 do?
Answer: The item reaches from the first to the last line of the defined columns, so it takes the full width. It works for any number of columns, but not for implicit tracks.

Question: What problem does subgrid solve?
Answer: Nested grids have independent tracks, so parts of neighboring cards do not line up. With subgrid, the inner grid uses the tracks of the outer one, so all titles or prices in a row have the same height and position.

Question: How do you build a page whose footer stays at the bottom when there is little content?
Answer: Make the page a grid with min-height: 100dvh and grid-template-rows: auto 1fr auto. The middle row takes the free height and pushes the footer down. A flex column with flex: 1 on the main element does the same.

Question: How can you overlay text on an image without position: absolute?
Answer: Put both into the same grid cell, for example with grid-area: 1 / 1 on both. The later one is drawn on top, and align-self places it. The container still grows with the text.

## Positioning elements
A badge at the corner of a card, a header that stays at the top while the page scrolls, a menu that opens over the content. These things leave the normal flow in some way, and the property `position` controls how.

### The five values

| Value | Keeps its space in the flow | Moves relative to |
|---|---|---|
| `static` | yes | nothing, it is the default |
| `relative` | yes | its own normal place |
| `absolute` | **no** | the nearest positioned ancestor |
| `fixed` | **no** | the window |
| `sticky` | yes | flows, then sticks within its scroll area |

With every value except `static`, the element is **positioned**, and `top`, `right`, `bottom` and `left` work. `inset: 0` sets all four at once.

### Relative and absolute

```html
<article class="card">
  <span class="badge">New</span>
  <h2>Green tea</h2>
</article>
```

```css
.card {
  position: relative;
}
.badge {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
}
```

An `absolute` element looks upwards for the first ancestor that is positioned, and uses its box, inside the border. If there is none, it uses the page. So `position: relative` on the card is there only to say "measure from here". Without it, the badge jumps to the corner of the page. This is one of the most frequent CSS bugs.

An absolute element takes no space. The others behave as if it were not there, so a longer text can run below the badge. Its width comes from its content. With `left: 0` and `right: 0` together, it is stretched between the two.

`position: relative` with `top: 5px` moves the element visually but leaves its old space free. For such small shifts, `transform` is usually better.

### Fixed

A `fixed` element stands still while the page scrolls: a chat button, a message at the edge.

```css
.chat-button {
  position: fixed;
  right: 1rem;
  bottom: calc(1rem + env(safe-area-inset-bottom));
}
```

`env(safe-area-inset-bottom)` keeps it away from the bar at the lower edge of some phones. For this the viewport line needs `viewport-fit=cover`. Fixed things cover content, so give the page some padding, and check with large text.

One surprise: if any ancestor has a `transform`, a `filter` or similar, the fixed element is placed relative to **that ancestor** and scrolls away with it. If a fixed element behaves strangely, look at its ancestors.

### Sticky

`sticky` is a mixture. The element flows normally until it would scroll past the given edge. Then it stays there, but only as long as its **parent** is visible.

```css
.page-header {
  position: sticky;
  top: 0;
  background: white;
}
.table-scroll th {
  position: sticky;
  top: 0;
}
```

When `sticky` does not work, check three things:

1. Is there a `top` or `bottom`? Without it nothing happens.
2. Does an ancestor have `overflow: hidden`, `auto` or `scroll`? Then the element sticks to that ancestor's scroll area and not to the window. `overflow: clip` does not cause this.
3. Is the parent higher than the element? If the parent ends directly below it, there is no way to stick. A sidebar in a grid is stretched to the full height, so it has no room to move. `align-self: start` solves it.

### Menus and tooltips

A menu below a button is a common use of `absolute`. The classic version puts both into a `position: relative` box and sets `top: 100%`. It has two problems: an ancestor with `overflow: hidden` cuts the menu off, and at the edge of the window the menu is partly invisible.

New browsers solve both. The `popover` attribute draws the element above everything, and **anchor positioning** connects it to the button:

```css
.menu-button {
  anchor-name: --menu;
}
.menu {
  position: absolute;
  position-anchor: --menu;
  position-area: bottom span-right;
  position-try-fallbacks: flip-block;
}
```

`flip-block` places the menu above the button if there is no room below. This is a recent addition to CSS. Check whether the browsers you support have it, and test with `@supports (anchor-name: --a)`. Otherwise a small JavaScript library calculates the position.

### Do not build layouts with it

Columns made of absolutely positioned boxes do not know each other. As soon as one text gets longer, they overlap. Use flexbox and grid for the arrangement, and `position` for things that lie **on top**.

### Exercise

A round button with a number, such as unread messages, shows a small red circle at the upper right corner, half outside the button. Write the CSS.

### Solution

```css
.bell {
  position: relative;
}
.bell .count {
  position: absolute;
  top: 0;
  right: 0;
  transform: translate(50%, -50%);
  min-width: 1.25rem;
  padding: 0 0.25rem;
  border-radius: 999px;
  background: #b3261e;
  color: white;
  font-size: 0.75rem;
  line-height: 1.25rem;
  text-align: center;
}
```

`top: 0; right: 0` puts the circle into the corner. In `transform`, the percentages refer to the circle itself, so it moves by half of its own size to the right and up. Its center is then exactly at the corner, whatever size it has. `min-width` keeps one digit round, and more digits make it wider.

### Key points

- `absolute` measures from the nearest positioned ancestor. Give the intended one `position: relative`.
- `absolute` and `fixed` leave the flow and take no space.
- `sticky` needs an edge, a parent that is higher, and no scrolling ancestor in between.
- A `transform` on an ancestor changes what `fixed` refers to.
- Use positioning for overlays and not for the layout of a page.

### Questions

Question: Explain the difference between relative, absolute, fixed and sticky.
Answer: relative keeps its place in the flow and can be shifted from it. absolute leaves the flow and is placed from the nearest positioned ancestor. fixed leaves the flow and is placed from the window. sticky flows normally until it reaches a given edge, and then stays there while its parent is visible.

Question: An absolutely positioned icon appears in the corner of the page instead of the corner of the card. Why?
Answer: No ancestor is positioned, so it refers to the page. The card needs position: relative.

Question: position: sticky does nothing. What are the common reasons?
Answer: No top or other edge is set, an ancestor has overflow hidden, auto or scroll and so becomes the scroll area, or the parent is not higher than the element. In a grid or flex layout, the stretched item needs align-self: start.

Question: Why can a fixed element scroll with the page?
Answer: An ancestor with a transform, filter, perspective or similar property becomes the reference for fixed elements. Then the element is fixed to that ancestor. Moving it out of there, or removing the property, helps.

## Stacking contexts and z-index
A menu disappears behind a banner. You give it `z-index: 9999`. Nothing changes. You add more nines. The number is not the problem. To solve it, you must know the **stacking context**.

### The normal order

Without any `z-index`, the browser paints in a fixed order: first the backgrounds of blocks, then floats, then text and inline content, and then positioned elements. Within each group, what comes later in the HTML lies above what comes earlier. So a positioned element covers a normal one, even if it comes first.

`z-index` changes the order. It works on **positioned** elements and on flex and grid items. On a normal block it has no effect. A higher number is closer to the viewer. Negative numbers go behind the normal content.

### Groups

A **stacking context** is a group that is painted as one unit. Inside, the children are sorted by `z-index`. To the outside, the whole group has only **one** place. No child can leave the group, whatever its number is.

Think of version numbers. A child with 9999 inside a group with 1 has the number "1.9999". A banner with 2 is higher, because the first part decides.

```html
<header class="header">
  <nav class="menu">Menu</nav>
</header>
<div class="banner">Sale</div>
```

```css
.header { position: relative; z-index: 1; }
.menu { position: absolute; z-index: 9999; }
.banner { position: relative; z-index: 2; }
```

```text
page
  header   1       <- a stacking context
    menu   9999    <- counts only inside the header
  banner   2       <- is above the whole header
```

The correction is to change the group: give the header 3, or the banner no `z-index` at all.

### What creates a stacking context?

| Cause | Remark |
|---|---|
| the `<html>` element | the outermost one |
| `position: relative` or `absolute` with a `z-index` other than `auto` | the usual case |
| `position: fixed` or `sticky` | always |
| flex or grid item with a `z-index` | without `position` |
| `opacity` below 1 | common in fade effects |
| `transform`, `filter`, `backdrop-filter`, `perspective`, `clip-path`, `mask` | other than `none` |
| `will-change` with one of these | even before anything changes |
| `mix-blend-mode` | other than `normal` |
| `isolation: isolate` | does only this |
| `contain: paint` or `layout` | used for performance |

The entries without `position` are the traps. Someone adds a soft animation with `transform` or an `opacity: 0.99` to a card. From this moment, the dropdown inside the card can no longer rise above the next card.

### Finding the reason

1. Take both elements, the one in front and the one behind.
2. Go up from each to their common ancestor. On the way, note each ancestor that creates a context.
3. Compare the two outermost contexts below the common ancestor. Their `z-index`, or their order in the HTML, decides.
4. Change these, and not the inner element.

### Keeping order

Use a small scale with names for the whole project, instead of numbers that people invent:

```css
:root {
  --z-raised: 1;
  --z-sticky: 10;
  --z-menu: 20;
  --z-message: 30;
}
.card-list {
  isolation: isolate;
}
```

`isolation: isolate` creates a context on purpose and changes nothing else. A component that uses `z-index` inside should have it on its root. Then its numbers cannot disturb the rest of the page.

### The top layer

Dialogs and popovers do not need this game. An element that is opened with `showModal()`, or that has the `popover` attribute, moves into the **top layer**. It lies above everything, and neither `z-index` nor `overflow` of any ancestor touches it. For windows, menus and tooltips, this is the best solution today.

### Exercise

A list of cards. Each card has a menu that opens downwards over the next card. Since the cards got `transform: translateY(0)` for an animation, the open menu lies **behind** the next card. Explain and give two solutions.

### Solution

The `transform` makes each card a stacking context. All cards have the same level, so the later card in the HTML is painted above the earlier one, together with everything inside the earlier one. The `z-index` of the menu counts only within its card.

- Raise the card whose menu is open: `.card:has(.menu[data-open]) { position: relative; z-index: 1; }`.
- Or make the menu a popover, so that it is drawn in the top layer.

Removing the `transform` after the animation would help too, but the next change could bring the problem back.

### Key points

- `z-index` is compared only within the same stacking context.
- A child never leaves the context of its ancestor, whatever its number is.
- `transform`, `opacity` below 1, `filter`, `fixed` and `sticky` also create contexts.
- `isolation: isolate` keeps the numbers of a component inside.
- Dialogs and popovers use the top layer, above everything.

### Questions

Question: A menu has z-index: 9999 and is still behind a banner with z-index: 2. How can that be?
Answer: The menu lies in a stacking context, for example a header with z-index: 1. Outside, only the level of the header counts, and 1 is less than 2. The level of the header must change, or the menu must leave it.

Question: Which properties create a stacking context without a z-index?
Answer: For example opacity below 1, transform, filter, clip-path, position fixed or sticky, isolation: isolate, and will-change for such properties. This is why a harmless animation can change what lies on top.

Question: z-index has no effect on an element. What is the first thing you check?
Answer: Whether it is positioned or a flex or grid item. On a static element, z-index does nothing. Then I look for the stacking contexts of both elements.

Question: What is the top layer?
Answer: A special layer that the browser draws above the whole page, for modal dialogs, popovers and full screen elements. z-index and overflow of ancestors do not matter there. The order depends only on which element was opened last.
