---
title: The basics
level: basic
---

## Reading a design file
Figma is a design tool that runs in the browser, so designers and developers look at the same file. Click an element to see its size, spacing, color and text style. Dev Mode is a view made for developers. It shows these values together with code suggestions, though access to it depends on your seat in the plan. Use the code it shows as a hint and not as a finished component. It knows the picture but not your class names, your layout or your accessibility needs. Pages in a file often hold old ideas too. Before you build, ask which frame is final, or look for the mark that a section is ready for development.

```css
/* Values shown for a selected button */
padding: 12px 16px;
border-radius: 8px;
background: #1f6feb;
font: 600 14px/20px Inter, sans-serif;
```

### Key points

- The tool knows how the element looks, but not your existing components, naming, responsive behavior or accessibility needs.

### Questions

Question: Why should you not paste the code from the design tool straight into your app?
Answer: The tool knows how the element looks, but not your existing components, naming, responsive behavior or accessibility needs. Use it to read exact values and then build with your own components and styles.

## Auto layout maps to flexbox
Designers can place items freely or use auto layout. A frame with auto layout has a direction, a gap, padding and an alignment, which match `flex-direction`, `gap`, `padding` and `align-items` in CSS. Each child also says how it takes up space. "Hug" means as big as its content, "fill" means it takes the space that is left, and "fixed" means a set size. If you read these settings, you know how the layout should react when the text gets longer. If a frame has no auto layout, the positions are only numbers. Do not copy them as absolute positions. Work out the intended structure, or ask, because a fixed layout breaks with the first long name or larger font.

```css
/* Auto layout: horizontal, gap 8, padding 16, centered */
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px;
}

.row .title { flex: 1 0 0; min-width: 0; } /* "fill" */
.row .badge { flex: none; }                /* "hug"  */
```

### Key points

- Hug means the element is as large as its content, so it should not stretch.

### Questions

Question: What do the settings hug and fill tell you about how to write the CSS?
Answer: Hug means the element is as large as its content, so it should not stretch. Fill means it takes the free space, so it should grow in the flex row. They show how the layout behaves when the content changes.
