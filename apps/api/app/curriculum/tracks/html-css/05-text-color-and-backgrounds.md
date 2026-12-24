---
title: Typography, color and backgrounds
level: intermediate
---

## Typography and web fonts
People come to read. If the lines are too long, too close or too pale, they leave, and they rarely know why. Good typography on the web needs only a few decisions, made once for the whole site.

### A solid base

```css
body {
  font-family: system-ui, "Segoe UI", Roboto, sans-serif;
  font-size: 1rem;
  line-height: 1.5;
  color: #1c2321;
}
h1, h2, h3 {
  line-height: 1.2;
  text-wrap: balance;
}
p {
  max-width: 65ch;
  text-wrap: pretty;
}
```

- `font-family` is a list. The browser takes the first font that it has. The last entry is a **generic family** that always exists: `serif`, `sans-serif`, `monospace`, `system-ui`. Names with spaces need quotes.
- `line-height: 1.5` gives long text air. Large headings need less, because their lines are short.
- `65ch` limits the length of a line. With more than about 80 letters, the eye loses the next line.
- `text-wrap: balance` makes the lines of a heading similar in length, and `pretty` avoids a single word in the last line. Browsers that do not know a value ignore it.

### The properties of text

| Property | Typical values |
|---|---|
| `font-weight` | 400 is normal, 700 is bold |
| `font-style` | `italic` |
| `text-align` | `start`, `end`, `center` |
| `text-transform` | `uppercase`, `capitalize` |
| `letter-spacing` | `0.05em` for capitals, seldom for normal text |
| `text-decoration` | `underline`, `none` |
| `text-underline-offset` | the distance between the text and its line |
| `font-variant-numeric` | `tabular-nums` for columns of numbers |
| `white-space` | `nowrap`, `pre`, `pre-wrap` |

Write normal capitalization in the HTML and use `text-transform` for the look. Some screen readers spell words that are written in capitals letter by letter. Avoid `text-align: justify` on narrow columns, since it tears holes into the lines.

### Text that does not fit

A long word or address can push the layout wider than the screen.

```css
.comment {
  overflow-wrap: anywhere;
}
.one-line {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.three-lines {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
```

`overflow-wrap: anywhere` breaks a word only when it would not fit otherwise. The second rule cuts one line and shows three dots. All three declarations are needed, and the element must have a limited width. The third cuts after three lines. Its names look old, but all current browsers support exactly this form. With `hyphens: auto` the browser hyphenates, if the page's `lang` is set.

Hidden text is a loss for someone. Think about whether the full text can be reached.

### Web fonts

A font that visitors do not have must be loaded.

```css
@font-face {
  font-family: "Harbor";
  src: url("/fonts/harbor.woff2") format("woff2");
  font-weight: 400 700;
  font-style: normal;
  font-display: swap;
}
body {
  font-family: "Harbor", system-ui, sans-serif;
}
```

- **WOFF2** is the format to use. It is compressed, and all current browsers read it.
- `font-weight: 400 700` describes a **variable font**: one file that contains all weights in between. With normal fonts, each weight is a file and has its own `@font-face`.
- If the bold file is missing, the browser makes a false bold by thickening the letters. It looks bad, so load the weights that you use.

`font-display` decides what happens while the font loads.

| Value | Effect |
|---|---|
| `block` | invisible text for up to about 3 seconds, then the fallback font |
| `swap` | the fallback at once, and a change when the font arrives |
| `fallback` | a very short invisible time, then the fallback, and a change only if the font comes soon |
| `optional` | like `fallback`, but on a slow connection the font may not be used at all |

`swap` shows text quickly, but the text jumps if the two fonts have different widths. You can make the fallback fit better with `size-adjust` and `ascent-override` in an `@font-face` for a local font. `optional` never jumps late.

To load fonts quickly: use one or two families, one variable file, only the characters you need, host them yourself, and preload the most important file. System fonts need no loading at all and are a good choice for tools.

### A scale for sizes

Do not invent a size for each element. Choose a small scale and use only its steps, for example 0.875, 1, 1.25, 1.5, 2 and 3 rem. The page looks calmer, and decisions are faster.

### Exercise

A card shows a file name such as `2026-final-report-version-7-corrected.pdf` in a box of 180 pixels. The name sticks out on the right. Give two solutions and say when you would choose which.

### Solution

- `overflow-wrap: anywhere` breaks the name into several lines. Choose it when the full name matters and the height may grow.
- `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` cuts it in one line. Choose it for lists with rows of equal height, and make the full name reachable, for example on the page of the file.

If the card is a flex item, it also needs `min-width: 0`, which the lesson on flexbox explains.

### Key points

- Set font, size, line height and color once on `body`, and limit the line length.
- Always end a font list with a generic family.
- Use WOFF2 and `font-display`, few files, and preload the main one.
- Cutting one line needs `overflow`, `text-overflow` and `white-space` together.
- Use a fixed scale of sizes.

### Questions

Question: What does font-display: swap do, and what is its disadvantage?
Answer: The browser shows the text at once in the fallback font and changes to the web font when it has arrived. Text is readable early, but the change can move the layout, if the two fonts have different sizes.

Question: How do you cut a text with three dots after one line?
Answer: With overflow: hidden, text-overflow: ellipsis and white-space: nowrap on an element with a limited width. In a flex item, min-width: 0 is needed too, so that it may become narrower than its text.

Question: What is a variable font?
Answer: One font file that contains a continuous range of weights or widths. It replaces several files, so it often saves requests and size, and you can use any value in the range, such as 550.

Question: How can web fonts be made faster?
Answer: Use WOFF2, few families and weights, or one variable font, remove unused characters, serve the file from your own domain with long caching, and preload the font that is visible first. A good fallback with adjusted size prevents jumps.

## Color, contrast and dark mode
Color carries mood and brand, but it can also lock people out. Pale gray on white looks elegant on the designer's screen, and it cannot be read on a phone in the sun. So this lesson is about writing colors and about checking them.

### Ways to write a color

| Notation | Example | Remark |
|---|---|---|
| name | `tomato`, `white` | about 150 names, good for tests |
| hex | `#1f6f54`, `#fff`, `#1f6f5480` | red, green, blue in base 16, the last pair is opacity |
| `rgb()` | `rgb(31 111 84 / 50%)` | the same in decimal numbers |
| `hsl()` | `hsl(160 56% 28%)` | hue, saturation, lightness |
| `oklch()` | `oklch(50% 0.09 165)` | lightness, strength, hue, close to what the eye sees |
| keyword | `transparent`, `currentColor` | the last is the element's text color |

Hex is common because design programs export it. `hsl` is easier to read: the hue is an angle, with red at 0, green at 120 and blue at 240. But its lightness is only a formula. `hsl(60 100% 50%)`, a yellow, looks far brighter than `hsl(240 100% 50%)`, a blue, although both say 50 percent.

`oklch` corrects this. Two colors with the same first number look about equally light. So you can build a whole palette by changing the lightness and keep the rest:

```css
:root {
  --green-100: oklch(95% 0.03 165);
  --green-500: oklch(60% 0.12 165);
  --green-700: oklch(45% 0.1 165);
  --green-hover: color-mix(in oklch, var(--green-700), black 15%);
}
```

`color-mix()` mixes two colors, here 15 percent black into the green.

### Opacity: a color or the element?

`background: rgb(0 0 0 / 50%)` makes only the background half transparent. `opacity: 0.5` makes the **whole element** transparent, with its text and all children, and a child cannot undo it.

### Contrast

**Contrast** is the ratio between the lightness of the text and that of its background, from 1:1 to 21:1. The accessibility guidelines, WCAG, ask at level AA for:

| What | At least |
|---|---|
| normal text | 4.5 : 1 |
| large text, from 24px, or from about 19px in bold | 3 : 1 |
| borders of fields, icons, the focus ring | 3 : 1 |

The calculation is not hard, and doing it once shows why some colors surprise.

```javascript
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045
      ? value / 12.92
      : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light + 0.05) / (dark + 0.05)).toFixed(2);
}
console.log("black on white", contrast("#000000", "#ffffff"));
console.log("gray on white", contrast("#999999", "#ffffff"));
console.log("darker gray", contrast("#767676", "#ffffff"));
console.log("white on orange", contrast("#ffffff", "#ff8800"));
```

Output:
```text
black on white 21.00
gray on white 2.85
darker gray 4.54
white on orange 2.39
```

Green counts most, because the eye is most sensitive to it, and blue counts least. White on orange fails clearly, although many buttons look like that. The color picker in the developer tools shows the ratio, so you do not need the program.

Do not use color as the only sign. About one in twelve men sees red and green differently. Add an icon, a word, or an underline for links in running text.

### Dark mode

Many people set their system to dark. The page learns this through a media query. The clean way is to give colors names by their **role** and change only the values.

```css
:root {
  color-scheme: light dark;
  --page: #ffffff;
  --text: #1c2321;
  --accent: #1f6f54;
}
@media (prefers-color-scheme: dark) {
  :root {
    --page: #141a18;
    --text: #e6ece9;
    --accent: #7fd1b2;
  }
}
body {
  background: var(--page);
  color: var(--text);
}
```

`color-scheme: light dark` tells the browser that the page supports both, so form fields and scrollbars change too. The function `light-dark(#fff, #141a18)` is a short form that works together with it: the browser takes the first value in light and the second in dark mode.

Dark mode is more than inverted colors. Pure black with pure white is hard on the eyes, so use very dark gray and soft white. Strong colors need lighter versions, as the accent shows. Shadows are hardly visible on dark ground, so show height with a slightly lighter background. Check the contrast in both modes.

### Exercise

A shop shows prices in `#8a8a8a` on white, discounts in red without any other sign, and links in the text without an underline in dark green. Which problems do you see, and what do you change?

### Solution

- `#8a8a8a` on white has a ratio of about 3.5, less than 4.5. `#767676` is the lightest gray that passes, and a darker one is better.
- The discount is marked only by color. Add a word such as "Sale" or show the old price crossed out.
- Dark green links in dark text are not seen by everybody. Underline links in running text. In a menu, where everything is a link, no underline is needed.

### Key points

- Hex, `rgb`, `hsl` and `oklch` describe the same colors, and `oklch` matches the eye best.
- Normal text needs a contrast of at least 4.5 to 1.
- Never give information by color alone.
- Name colors by their role, and change the values for dark mode.
- `opacity` affects the whole element. A color with an alpha value affects only itself.

### Questions

Question: What is the difference between opacity: 0.5 and a background with an alpha of 50%?
Answer: opacity makes the element with its text and all children half transparent, and children cannot undo it. The alpha value belongs only to that color, so the text stays solid.

Question: What contrast does text need?
Answer: At level AA of WCAG, 4.5 to 1 for normal text and 3 to 1 for large text. Parts of controls and icons with a meaning need 3 to 1 as well.

Question: How do you implement dark mode?
Answer: I define custom properties for roles such as page, text and accent, and give them other values in a prefers-color-scheme: dark query. color-scheme makes native controls follow. If users can choose by hand, an attribute on the root element overrides the system setting.

Question: Why is oklch useful for a palette?
Answer: Its lightness matches human vision. Colors with the same lightness value look equally light, so steps and contrasts are predictable when only the hue changes. In hsl, yellow and blue with equal lightness look very different.

## Backgrounds, gradients, borders and shadows
With a few properties you can give a plain box depth, structure and character, without a single image file. But each effect also has a trap: an unreadable text over a photo, a gray line in a gradient, or a page that scrolls slowly.

### Background images

```css
.hero {
  background-color: #20332b;
  background-image: url("/img/field.jpg");
  background-size: cover;
  background-position: center 30%;
  background-repeat: no-repeat;
}
```

- `cover` makes the image large enough to fill the box, and cuts what sticks out. `contain` shows the whole image and may leave empty space.
- `background-position` says which part stays visible. `center 30%` keeps the upper middle.
- Without `no-repeat`, a small image is repeated in both directions.
- The color below is a safety net, until the image is there or if it is missing.

For real `<img>` elements, `object-fit: cover` and `object-position` do the same: the image fills a box of a fixed proportion without being stretched.

```css
.avatar {
  width: 4rem;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 50%;
}
```

### Gradients

A **gradient** is an image that the browser calculates, so you use it in `background-image`.

```css
.a { background: linear-gradient(to right, #1f6f54, #7fd1b2); }
.b { background: radial-gradient(circle at top left, white, #dcebe4); }
.c { background: conic-gradient(#1f6f54 0 40%, #e0e0e0 40% 100%); }
.d {
  background: repeating-linear-gradient(45deg,
    #eee 0 10px, #fff 10px 20px);
}
```

The first goes from left to right, the second from a point outwards, and the third around a center, here as a simple pie chart with 40 percent. In the fourth, two stops at the same place give a hard edge, so you get stripes. If the middle of a gradient between two strong colors looks gray, write `linear-gradient(in oklch, ...)`. The colors are then mixed in a way that keeps their strength.

### Several layers

A box can have several background images. The first one in the list is on top. That solves the problem of text over photos:

```css
.hero {
  background:
    linear-gradient(rgb(0 0 0 / 60%), rgb(0 0 0 / 20%)),
    url("/img/field.jpg") center / cover no-repeat;
  color: white;
}
```

The half transparent dark gradient lies over the photo, so white text keeps enough contrast. In the shorthand, the size follows the position after a slash.

### Borders and corners

```css
.card {
  border: 1px solid #d5deda;
  border-radius: 12px;
}
.tab {
  border-block-end: 3px solid transparent;
}
.tab[aria-selected="true"] {
  border-block-end-color: #1f6f54;
}
.pill {
  border-radius: 999px;
}
```

A border has a width, a style and a color, and without a style nothing is drawn. The tab shows a useful habit: the line is there from the start but transparent. If you added the border only for the chosen tab, its size would change and the text would jump.

`border-radius: 50%` makes a circle out of a square and an oval out of a rectangle. A very large pixel value gives round ends. If an image sticks out over round corners, the parent needs `overflow: hidden` or `overflow: clip`.

### Shadows

```css
.card {
  box-shadow: 0 1px 2px rgb(0 0 0 / 10%), 0 8px 24px rgb(0 0 0 / 8%);
}
.field:focus-visible {
  box-shadow: 0 0 0 3px #7fd1b2;
}
.icon {
  filter: drop-shadow(0 2px 3px rgb(0 0 0 / 30%));
}
```

The values are the shift to the right, the shift down, the blur, and optionally the spread. Two soft shadows look more natural than one dark one. With no blur and a spread, a shadow becomes a ring. `inset` draws the shadow inside. A shadow takes no space.

`box-shadow` follows the rectangle of the box. `filter: drop-shadow()` follows the visible shape, which is right for an icon with transparent parts.

> Windows has a high contrast mode, where shadows and backgrounds disappear. If a focus ring exists only as a shadow, it is invisible there. Add `outline: 2px solid transparent`, which becomes visible in that mode.

### Filters and shapes

`filter: blur(4px)`, `grayscale(1)` or `brightness(0.8)` change an element. `backdrop-filter: blur(10px)` blurs what lies behind it, for a glass effect. Both can be slow on large areas, because the browser must calculate them again when something moves. `clip-path: polygon(0 0, 100% 0, 100% 85%, 0 100%)` cuts the element into a shape, here with a sloping lower edge.

### Exercise

Draw with CSS alone: a progress bar 12 pixels high with round ends, filled to 65 percent in green, on a light gray ground. Use one element.

### Solution

```css
.progress {
  height: 12px;
  border-radius: 999px;
  background:
    linear-gradient(#1f6f54, #1f6f54) 0 / 65% 100% no-repeat,
    #e3e8e6;
}
```

A gradient between two equal colors is a plain colored image, and unlike a background color it can have a size. It is 65 percent wide and lies above the gray. If the value matters to the visitor, use a `<progress>` element, or add the number as text, because a background says nothing to a screen reader.

### Key points

- `cover` fills and cuts, `contain` shows everything. `object-fit` does the same for `<img>`.
- Gradients are images. Several backgrounds are stacked, with the first on top.
- Reserve space for a border that appears later, with a transparent one.
- `box-shadow` takes no space. `drop-shadow` follows the shape.
- Put a dark layer between a photo and the text on it.

### Questions

Question: What is the difference between background-size: cover and contain?
Answer: cover scales the image until it fills the whole box, and parts may be cut off. contain scales it so that it is completely visible, and empty space may remain. Both keep the proportion.

Question: How do you keep text readable on top of a photo?
Answer: Put a half transparent dark or light gradient between them as the first background layer, choose the text color for enough contrast, and set a background color as a fallback until the photo has loaded.

Question: The page jumps by a few pixels when a border appears on hover. How do you fix it?
Answer: Give the element a transparent border of the same width from the start and change only the color. An outline or a box-shadow also works, because they take no space.

Question: When do you use object-fit?
Answer: When an img or video has a box with a fixed proportion that differs from the file. object-fit: cover fills the box without stretching and cuts the rest, and object-position chooses the visible part.
