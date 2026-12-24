---
title: Interview preparation
level: advanced
---

## Classic layout tasks
In many interviews you get an empty editor and a sketch. "Build this." The layouts are nearly always the same few. If you know the pattern of each, you have time to talk about details, and these make the difference.

### Before you type

Ask two or three questions: What happens on a small screen? Can the text be longer? Which browsers count? Then write the HTML with the right elements, and only then the CSS. Say aloud what you do and why.

### Center a box

```css
.parent {
  display: grid;
  place-items: center;
  min-height: 100dvh;
}
```

Know a second and a third way, because the question often goes on: flexbox with `justify-content` and `align-items`, `margin: auto` on the child of a flex or grid container, and for an overlay `position: absolute; inset: 0; margin: auto` with `width: fit-content` and `height: fit-content`. The oldest is `top: 50%; left: 50%; transform: translate(-50%, -50%)`.

### Header, content, footer at the bottom

```css
body {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  margin: 0;
}
main {
  flex: 1;
}
```

`min-height` and not `height`, so that long pages still grow.

### The holy grail

This old name stands for a header, a footer, and three columns between them, of which the middle one is flexible.

```css
.page {
  display: grid;
  min-height: 100dvh;
  grid-template: auto 1fr auto / 12rem minmax(0, 1fr) 12rem;
}
.page > header,
.page > footer {
  grid-column: 1 / -1;
}
@media (max-width: 50rem) {
  .page { display: block; }
}
```

`grid-template` takes the rows before the slash and the columns after it. On small screens, the normal flow is enough.

### Media object

An image on the left, text on the right, and the text may be long.

```css
.media {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
}
.media img {
  flex: none;
  width: 4rem;
  aspect-ratio: 1;
  object-fit: cover;
}
.media div {
  min-width: 0;
  overflow-wrap: anywhere;
}
```

Without `align-items: flex-start`, the image would be stretched. Without `flex: none`, it would be squeezed. Without `min-width: 0`, a long word would make the row too wide. These three lines are what the interviewer waits for.

### Sidebar beside scrolling content

A chat: the list on the left and the messages on the right scroll independently, and the input stays at the bottom.

```css
.chat {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  height: 100dvh;
}
.chat__list {
  overflow-y: auto;
}
.chat__room {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.chat__messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
```

An area scrolls only if its height is limited. `min-height: 0` allows the messages to become smaller than their content, so that the scrollbar appears there and not on the page.

### Card grid

```css
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
  gap: 1rem;
}
```

Say when you would take `auto-fit`: if few cards should fill the line.

### Text over a picture

Put both into the same grid cell, or use `position: absolute` with `inset: auto 0 0` for the text. Add a dark gradient for the contrast.

### Shapes with CSS

A triangle is a frequent small task. The modern way is `clip-path: polygon(50% 0, 100% 100%, 0 100%)` on a box with a background. The classic way uses borders on an element without a size:

```css
.triangle {
  width: 0;
  height: 0;
  border-inline: 10px solid transparent;
  border-block-end: 16px solid #1f6f54;
}
```

Two borders meet in a diagonal line. Without content, only these triangles are left, and two of them are transparent. Say which one you would use today, and that you know the other from old code.

### A switch without a script

```html
<label class="switch">
  <input type="checkbox" role="switch">
  <span>Newsletter</span>
</label>
```

```css
.switch input {
  appearance: none;
  position: relative;
  width: 2.5rem;
  height: 1.5rem;
  border-radius: 999px;
  background: #8a938f;
  transition: background-color 150ms;
}
.switch input::before {
  content: "";
  position: absolute;
  inset: 3px auto 3px 3px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: white;
  transition: translate 150ms;
}
.switch input:checked { background: #1f6f54; }
.switch input:checked::before { translate: 1rem 0; }
.switch input:focus-visible { outline: 3px solid #f2a33a; }
```

`appearance: none` removes the native look, but the element stays a checkbox with focus, Space key and form value. With this, most browsers allow `::before` on it.

### Exercise

Build a row of a price list: the name on the left, the price on the right, and a dotted line between them that fills the space. Long names may break.

### Solution

```html
<li class="row"><span>Green tea</span><i></i><span>6.50</span></li>
```

```css
.row {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}
.row i {
  flex: 1 0 2rem;
  border-block-end: 2px dotted #999;
}
.row span:last-child {
  flex: none;
  font-variant-numeric: tabular-nums;
}
```

The empty element in the middle grows and is at least 2rem wide. The price never shrinks. For a clean HTML, you could draw the line with `::after` on the name, but then the name must be a flex container itself.

### Key points

- Ask about small screens and long content before you start.
- Know centering, the footer at the bottom, the three columns, the media object, the chat and the card grid by heart.
- `min-width: 0`, `min-height: 0` and `flex: none` are the details that interviewers check.
- Keep the native element when you draw a control of your own.

### Questions

Question: Name three ways to center an element in both directions.
Answer: A grid container with place-items: center. A flex container with justify-content and align-items set to center. Absolute positioning with top and left at 50% and a translate of minus 50% in both directions, which suits overlays.

Question: In a chat layout, the whole page scrolls instead of the list of messages. What is missing?
Answer: The height of the chain of containers must be limited, for example 100dvh at the top, and the flex or grid items in between need min-height: 0. Then overflow-y: auto on the messages creates a scroll area.

Question: How would you build a custom checkbox?
Answer: Keep the real input, so that keyboard, form value and screen readers work. Often accent-color is enough. For another shape, use appearance: none and draw with ::before or a background, and style :checked, :focus-visible and :disabled.

## Tricky cases and scenario questions
The last part of an interview tests whether you understand reasons. The questions sound small, but each one touches a rule that you know. Try to answer each before you read on.

### What do you see?

**Case 1.** The box is 300 pixels wide. How wide is the paragraph?

```css
.box { width: 300px; padding: 20px; }
.box p { width: 100%; padding: 10px; }
```

With `content-box`, the inside of the box is 300 pixels wide. The paragraph is 300 plus 20 for its padding, so 320, and reaches 20 pixels into the right padding of the box. The whole box is 340 wide. With `border-box` for all, the box is 300, its content 260, and the paragraph exactly 260. And without `width: 100%`, it would fit in both cases.

**Case 2.** Which color does the text have?

```html
<div class="blue green"><p>Text</p></div>
```

```css
.green { color: green; }
.blue { color: blue; }
div p { color: inherit; }
```

It is blue. Both classes are equally strong, so the later rule in the CSS counts, not the order in the attribute. The paragraph takes the value of its parent.

**Case 3.** How large is the distance between the two paragraphs, and between the box and the first paragraph?

```css
.box { background: #eee; }
.box p { margin: 20px 0; }
```

Between the paragraphs it is 20 pixels, because the margins collapse. Between the edge of the gray area and the first paragraph there is **no** distance. The margin of the first child goes through the parent and lies outside. With `padding: 1px` or `display: flow-root` on the box, the 20 pixels are inside.

**Case 4.** The child has `opacity: 1`. How visible is it?

```css
.parent { opacity: 0.5; }
.parent .child { opacity: 1; }
```

Half. The parent is drawn as a group with all its children and then made transparent. The child cannot leave this group.

**Case 5.** Where is the child?

```css
.outer { position: relative; padding: 50px; }
.inner { padding: 30px; transform: rotate(0deg); }
.child { position: absolute; top: 0; left: 0; }
```

It is in the corner of `.inner`, not of `.outer`. A transform, even one that turns by 0 degrees, makes the element the reference for absolute and fixed children.

### Comparisons in one sentence

| Question | Short answer |
|---|---|
| `display: none` or `visibility: hidden`? | no space, or the space stays |
| `em` or `rem`? | the font size of the element, or of the root |
| `auto-fit` or `auto-fill`? | closes empty columns, or keeps them |
| `:nth-child` or `:nth-of-type`? | counts all siblings, or those of one element name |
| `fixed` or `sticky`? | always out of the flow, or in the flow until an edge |
| `async` or `defer`? | runs when loaded, or in order after parsing |
| `section` or `div`? | a part with a topic, or no meaning |
| `overflow: hidden` or `clip`? | can still be scrolled by a script, or not at all |
| `inline` or `inline-block`? | ignores width and height, or accepts them |
| reflow or repaint? | positions are calculated again, or only pixels are drawn |

### Scenario: a new page design

The question: "The team wants a new design for a large site. The CSS has 15,000 lines. How do you proceed?"

I would not start with a complete rewrite, because it takes months without a result and nobody can check it. First I would collect what exists: colors, sizes, buttons, in how many variants. From this I define tokens and a small set of components together with the designers. The old CSS goes into the lowest cascade layer, so new components win without tricks. Before that, I remove its `!important`, because in a low layer such rules get stronger and not weaker. Then we change page by page, beginning with one of medium importance to learn. Automatic screenshots show unwanted changes on other pages. When a page no longer needs an old part, it is deleted. I would measure progress by the share of pages that use only new components.

### Scenario: a complaint about accessibility

The question: "A blind customer writes that he cannot finish an order. What do you do?"

I thank him, ask which program and browser he uses and at which step it fails, and offer another way to order now. Then I go through the order myself, with the keyboard and with a screen reader. Typical findings are fields without labels, error messages that are not announced, a date picker that works only with the mouse, and a focus that gets lost after a step. I correct the blocking ones first. Then I add automatic checks to the build and a test with the keyboard to our definition of "finished", so that it does not happen again. A test with users who need these tools finds more than any checklist.

### Scenario: works on my computer

The question: "The page looks right in Chrome, but on iPhones the bottom button is hidden, and texts overlap."

The hidden button suggests `100vh`. The browser's bars cover the lower part, so I change to `100dvh` and add the safe area at the bottom. For the overlapping texts I look for fixed heights and absolute positions, and for a larger text size in the user's settings. I connect a real phone to the developer tools of Safari, or use a testing service. At the end I add an iPhone size and large text to our screenshots.

### Questions you may ask

Is there a design system? How do you test the look? Which browsers do you support? Who is responsible for accessibility? The answers tell you how the work will be.

### Exercise

Explain aloud, in at most two minutes, why this menu does not lie above the content, and how you would correct it.

```css
.header { position: sticky; top: 0; opacity: 0.98; }
.header .menu { position: absolute; z-index: 100; }
.content .teaser { position: relative; z-index: 1; }
```

### Solution

The header has `opacity` below 1 and is `sticky`, so it creates a stacking context. The 100 of the menu counts only inside. The header itself has `z-index: auto`, which is treated like level 0. The teaser has level 1. Nothing between it and the root creates a context, so it is compared directly with the header, and 1 is above 0. So the teaser covers the whole header, with the menu. The correction is a `z-index` on the header, such as 10, from the scale of the project. In addition, `isolation: isolate` on `.content` keeps the numbers of the content inside. If the opacity is only for the look, a half transparent background color is better.

### Key points

- Name the rule behind each surprise: box model, cascade, margin collapse, stacking context, containing block.
- A transform creates a reference for positioned children and a stacking context.
- In scenarios: understand the problem, limit the damage, find the cause, prevent it.
- Change large systems step by step, with visual tests.

### Questions

Question: What happens to position: fixed inside an element with a transform?
Answer: The transformed ancestor becomes the containing block. The element is then placed relative to it and scrolls with it, instead of staying in the window. Moving it out of the ancestor, or using a dialog or popover, avoids this.

Question: Why does the margin of the first child move its parent down?
Answer: Without a border, padding or a new formatting context between them, the top margins of parent and first child collapse into one, which lies outside the parent. display: flow-root or a small padding on the parent stops it.

Question: How would you explain CSS specificity to a junior developer?
Answer: Each selector has three numbers: ids, classes, elements. Compare them from the left, and the higher one wins. Only if all are equal does the later rule win. So use one class per rule, and then the order alone decides.

Question: You inherit a project full of !important. What is your plan?
Answer: I take screenshots of the important pages, then remove the !important component by component, and weaken the selectors that made it necessary. Only then do I move the old styles into a low cascade layer, because important rules in an early layer win against everything after it. New parts are written with single classes.
