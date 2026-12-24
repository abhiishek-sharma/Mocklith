---
title: Going further
level: intermediate
---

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

### Key points

- A flex item has an automatic minimum width based on its content, so it will not shrink below its longest piece of text.

### Questions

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

### Key points

- Choose grid when items must line up in both rows and columns, because the container defines both.

### Questions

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

### Key points

- A media query knows only the window size, which is the same for both places.

### Questions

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

### Key points

- The menu is inside a parent that forms its own stacking context with a lower level than the banner.

### Questions

Question: A menu has z-index 9999 but a banner with z-index 2 covers it. How can that happen?
Answer: The menu is inside a parent that forms its own stacking context with a lower level than the banner. The 9999 counts only inside that parent, so you must raise the parent or move the menu out of it.
