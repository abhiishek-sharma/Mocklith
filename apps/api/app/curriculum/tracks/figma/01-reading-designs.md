---
title: Reading a design and its rules
level: basic
---

## Files, pages, frames and layers
Figma is a design tool that runs in the browser and as a desktop app. Designers draw the screens of a product in it, and everyone who has access sees the same live file. As a developer, you open the file to learn what to build: sizes, colors, texts, states and the way a screen reacts. You do not need to draw well. You need to read a file well, ask good questions, and sometimes change a small thing.

### How things are organized

```text
Team
  Project             "Web shop"
    File              "Checkout"
      Page            "Final", "Ideas", "Old"
        Section       "Payment step"
          Frame       "Payment / phone"
            Layers    texts, shapes, images, buttons
```

A **file** has one or more **pages**, listed on the left side. Each page has an endless surface, the **canvas**. On it lie **frames**. A frame is a box with a size, and it can stand for a whole screen or for a part, such as a card. A **section** is a labeled area that groups frames which belong together.

Below the pages you see the **layers**, a tree of everything on the page. This tree is like the DOM: a frame contains a button, and the button contains a text. Clicking an element on the canvas selects its layer, and the panel on the right shows its properties.

### Frame, group and section

| Kind | Has its own size? | Use |
|---|---|---|
| Frame | yes, and it can clip, scroll and lay out its content | screens, cards, buttons |
| Group | no, it is only as big as its content | moving a few things together |
| Section | yes, for order on the canvas | marking work, for example as ready |

This matters for your code. A frame usually becomes an element such as a `div`, a `section` or a `button`. A group often has no counterpart, because nobody chose a box there.

### Moving around

- Hold the space key and drag to move the canvas. Zoom with Ctrl or Cmd and the wheel.
- Click selects the outer element. Double-click goes one level deeper.
- Ctrl-click, or Cmd-click on a Mac, selects the deepest layer directly.
- Select an element, hold Alt or Option, and move over another one. Red lines show the **distance** in pixels between them.
- Shift+1 shows everything, and Shift+2 zooms to the selection.
- Ctrl+/ or Cmd+/ opens a search for all commands.

The distance tool is the one you will use most. It answers "how much space is between the title and the text?" without any guess.

### The right panel

For a selected element you find position and size, layout, fill (the background or text color), stroke (the border), effects (such as shadows), corner radius, and for texts the font, weight, size and line height. A row that shows a name, such as `color/action`, and not a raw value is valuable. It means that the designer used a shared value, and your code should use the shared one too.

### Which frame is the right one?

A real file is full of old ideas, copies and tests. Before you build, find out what is final. Look for a page or section with a clear name, for the mark "Ready for dev", or for a date in the frame names. If you are not sure, ask. Building the wrong version is a common and expensive mistake.

Copy a **link to the selection** and put it into your ticket. A link to the whole file is not enough, since the next reader has to search again.

### Comments, versions and copies

Press C and click to leave a **comment** at an exact place. This is better than a chat message with a picture, because the answer stays next to the design. A file also keeps its **version history**, so you can see last week's state.

If you want to try something, do it on your own page or in a copy. A change to the main file is seen by everyone at once.

### Exercise

A designer sends you a link to a file with five pages. The page "Checkout" has eleven frames with names such as "Payment", "Payment copy", "Payment copy 2" and "Payment new". Write down the steps you take before you write code.

### Solution

1. Look for a section or frame with the mark for finished work, and look at the comments and the version history for the most recent talk.
2. Ask the designer which frames are final, and ask for a section that contains only these.
3. Put a link to that section into the ticket, not a link to the file.
4. Open the final frames and note which states are missing, for example the error after a refused card.

Do not choose "Payment new" because of its name. It may be older than "Payment copy 2".

### Key points

- A file has pages, a page has frames, and frames contain a tree of layers, much like the DOM.
- A frame is a box with a size and rules for its content, and a group is only a loose bundle.
- Hold Alt or Option over a second element to measure distances.
- Ask which frames are final, and link to the exact selection.

### Questions

Question: What is the difference between a frame and a group in Figma?
Answer: A frame is a box with its own size that can clip its content, use auto layout and have constraints for its children. A group has no size of its own and only follows its content. In code, a frame usually becomes an element, and a group often does not.

Question: You open a design file with many similar frames. How do you know what to build?
Answer: I look for a section or frame that is marked as ready for development, and check comments and dates. If any doubt is left, I ask the designer and write the link to the exact frame into the ticket.

Question: How do you find the exact space between two elements?
Answer: I select the first element, hold Alt or Option and move over the second one. Figma shows the distance. If the parent uses auto layout, I read its gap and padding instead, because those are the values the designer has set.

## Space, alignment and visual order
Developers often hear "it does not look right yet" and cannot see what is meant. Most of the time the reason is not talent. It is a small set of rules that you can learn. If you know them, you also understand why a design has the values it has.

### Order: what do people see first?

A screen should have one thing that catches the eye first, then a second and a third. This is called **visual hierarchy**. Designers create it with a few tools:

| Tool | Effect |
|---|---|
| Size | larger is read first |
| Weight | bold comes before regular |
| Contrast | dark on light comes before gray on light |
| Color | one strong color on a calm page draws the eye |
| Space | an element with room around it looks important |
| Position | the top and the start of the line are read first |

If everything is bold, nothing stands out. So a page normally has one **primary** button, and the others are quiet. When you build an extra button that was not in the design, do not copy the primary style without thinking.

### Closeness

People read things that are close together as a group. This rule is called **proximity**. The space inside a group must be smaller than the space between groups.

```text
wrong: equal space            right: closer inside, wider between

Name                          Name
                              [______________]
[______________]

Email                         Email
                              [______________]
[______________]
```

On the left you cannot see at once which label belongs to which field. No line or box is needed to fix it. In CSS this means that a label has a small gap to its field, for example 4 pixels, and the pairs have a larger gap, for example 24 pixels.

### A spacing scale

Good designs do not use 13, 17 and 22 pixels at random. They use a **spacing scale**, a short list of allowed values, often based on steps of 4 or 8:

```css
:root {
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;
}
```

The scale makes screens feel calm, and it makes decisions easy. If you measure 15 pixels in a design whose other values are 8, 16 and 24, the 15 is probably a slip of the mouse. Use 16 and mention it. Do not copy the mistake exactly.

### Alignment

Each extra starting line on the left makes a page look less tidy. Text blocks, labels and fields should share as few vertical lines as possible. Long text is aligned to the start of the line, because the eye finds the next line more easily. Centered text is fine for a short title or an empty state. Numbers in a table are aligned to the end, so that the digits stand below each other:

```css
.price {
  text-align: end;
  font-variant-numeric: tabular-nums;
}
```

`tabular-nums` gives every digit the same width, if the font supports it, so columns of numbers do not jump.

### Optical and exact

Sometimes a thing is mathematically centered and still looks wrong. A play triangle in a circle looks as if it stands too far to the left, so designers move it a little to the right. If you find such a strange offset of 1 or 2 pixels on an icon, it is often on purpose. If you find it between two paragraphs, it probably is not.

### Consistency

If two cards have a radius of 8 pixels and the third has 10, people feel that something is off, even if they cannot say what. Repeat the same decision for the same kind of thing. This is the reason why shared components and shared values exist, which you will meet in the next chapters.

### Checking your own work

Look at your page with half-closed eyes. What stands out? Is it the thing that the user should do? Then compare it with the design at the same width, area by area: space, sizes, alignment, color. Most differences are in the space.

### Exercise

A colleague built this form: all gaps are 16 pixels, there are three buttons with the same blue background ("Save", "Cancel", "Delete"), and the prices in the table are centered. Name three changes and the rule behind each.

### Solution

1. Labels move closer to their fields (4 to 8 pixels), and the pairs get more space between them (24 pixels). The rule is closeness.
2. "Save" stays the primary button. "Cancel" becomes quiet, with an outline or only text. "Delete" stands apart from the two and uses the danger style. The rule is visual order: one main action.
3. Prices are aligned to the end with digits of equal width, so people can compare them. The rule is alignment.

### Key points

- One element should stand out, and size, weight, contrast, color and space decide which.
- Space inside a group is smaller than space between groups.
- A spacing scale limits the allowed values, and an odd value is often a mistake worth asking about.
- Align long text to the start and numbers to the end.

### Questions

Question: What is visual hierarchy, and how is it created?
Answer: It is the order in which people notice things on a screen. It comes from size, weight, contrast, color, position and the space around an element. If several elements are equally strong, nothing leads the eye, so there should be one main action.

Question: You measure a gap of 15 pixels, while everything else uses multiples of 8. What do you do?
Answer: I assume that it is a slip and use the value from the scale, here 16. I tell the designer, so that the file can be corrected. If it is on purpose, they can explain the reason.

Question: Why does the space between a label and its field matter?
Answer: People see things that are close together as one group. If the label has the same distance to the field above and below, it is unclear where it belongs. A small gap inside the pair and a larger one between pairs solves this without lines or boxes.

## Color and type for developers
Color and text make up most of a screen. Both look simple, and both have details that differ between Figma and the browser.

### Ways to write a color

| Form | Example | Note |
|---|---|---|
| Hex | `#1f6feb` | red, green and blue in pairs of two digits |
| RGB | `rgb(31 111 235)` | the same values as numbers from 0 to 255 |
| HSL | `hsl(216 84% 52%)` | hue, saturation, lightness |
| With opacity | `rgb(31 111 235 / 0.5)` | half transparent |

HSL is easy to think in, but its lightness does not match what we see: a yellow and a blue with the same number look very different. Newer color forms such as `oklch()` are made so that equal steps look equal, and many design teams build their palettes with it.

Watch the opacity. In Figma, a fill can have an opacity, and the whole layer can have one too. The first makes only the background transparent, and in CSS it belongs in the color. The second also affects the text and everything else inside, and is the property `opacity`. A 50 percent gray text on a white card also looks different on a colored card, so a solid color is safer for text.

### Roles of colors

A palette has many shades, but a screen uses them in few **roles**: background, surface (cards), text, quiet text, border, action, danger, warning and success. When you read a design, ask for the role and not only for the code. "This is the border color" helps you in dark mode, and `#d0d7de` does not.

A common guide for balance: most of the area is neutral, a smaller part uses a second color, and only a little uses the strong accent color.

### Reading a text style

A text style in Figma has a family, a weight, a size, a line height and a letter spacing. It becomes CSS like this:

```css
/* Figma: Inter, Semi Bold, 20, line height 28, letter spacing -1% */
.card-title {
  font-family: Inter, system-ui, sans-serif;
  font-weight: 600;
  font-size: 1.25rem;
  line-height: 1.4;
  letter-spacing: -0.01em;
}
```

Every line hides a small conversion:

- **Weight names** become numbers: Regular 400, Medium 500, Semi Bold 600, Bold 700.
- **Size** in `rem` is the pixel size divided by 16. It grows when the user chooses a larger font in the browser settings. A size in `px` does not.
- **Line height** is best without a unit: 28 / 20 = 1.4. Then it fits when the size changes.
- **Letter spacing** in percent becomes `em`: -1 percent is `-0.01em`.

```javascript
function textStyle({ size, line, spacing }) {
  return {
    "font-size": `${size / 16}rem`,
    "line-height": Number((line / size).toFixed(3)),
    "letter-spacing": `${spacing / 100}em`,
  };
}

const title = textStyle({ size: 20, line: 28, spacing: -1 });
for (const [name, value] of Object.entries(title)) {
  console.log(`${name}: ${value};`);
}
```

Output:
```text
font-size: 1.25rem;
line-height: 1.4;
letter-spacing: -0.01em;
```

### A type scale

Like spacing, text sizes come from a short list, for example 12, 14, 16, 20, 24 and 32. Each size has a role: body, label, title. Do not add a size of 15 for one screen. For reading, body text of about 16 pixels with a line height of about 1.5 works well, and lines should not be longer than about 75 characters:

```css
.article { max-width: 65ch; }
```

`ch` is roughly the width of a character, so the limit follows the font size.

### Why text never matches exactly

Your page and the design will differ by a pixel here and there. Browsers and Figma draw fonts in different ways, and operating systems differ too. The text box is the usual cause of wrong gaps: the box is as tall as the line height, not as tall as the letters. So a gap of 16 pixels between two boxes looks larger, because there is empty room above and below the letters. Compare boxes with boxes, and do not add odd margins to fix it.

### Fonts in the project

Before you start, check that the font may be used on the web and that you have the weights in the design. Every weight is a file to load, unless it is a **variable font**, which has all weights in one file. If the design uses five weights, ask if three are enough. Also define fallback fonts, because the page is seen before the font has arrived.

### Exercise

A design shows: Medium, size 16, line height 24, letter spacing 2 percent, color black with 60 percent opacity on a white card. Write the CSS. What do you ask the designer?

### Solution

```css
.hint {
  font-weight: 500;
  font-size: 1rem;
  line-height: 1.5;
  letter-spacing: 0.02em;
  color: rgb(0 0 0 / 0.6);
}
```

The question is whether this is meant to be the "quiet text" role. On white, the color is the same as the solid gray `#666666`. A named color with this value would also work on other backgrounds and in dark mode, where black with opacity cannot be read at all.

### Key points

- Ask for the role of a color, such as border or quiet text, and not only for its code.
- An opacity on the layer affects the content too, while an opacity on the fill does not.
- Convert size to rem, line height to a number without a unit, and letter spacing from percent to em.
- Small differences in text are normal, because browsers draw fonts differently.

### Questions

Question: Why should font sizes be set in rem and not in px?
Answer: A size in rem follows the font size that the user has chosen in the browser, so people with weak eyesight get larger text. Pixels ignore that setting. Dividing the design value by 16 gives the rem value for the default setting.

Question: The design says line height 28 for a text of size 20. What do you write in CSS, and why?
Answer: `line-height: 1.4`, which is 28 divided by 20. Without a unit, the line height is calculated again from the font size of each element. A fixed 28 pixels would be too small if a child or the user has larger text.

Question: In the design a layer has 50 percent opacity, and in your page the text is too pale or too strong. What do you check?
Answer: Whether the opacity is on the fill or on the whole layer. On the fill, only the background is transparent and it belongs in the color value. On the layer, the text is transparent as well, and the property is `opacity`.

## Auto layout and how it maps to flexbox
A designer can place elements freely at any position. Then every position is only a number, and nothing reacts when a text gets longer. With **auto layout**, a frame arranges its children by rules. These rules match CSS almost one to one, so they are the most useful thing in the file for a developer.

### The settings

Select a frame and look at its layout settings. If a direction, a gap and padding are shown, it uses auto layout.

| Auto layout | CSS |
|---|---|
| Horizontal | `display: flex; flex-direction: row` |
| Vertical | `flex-direction: column` |
| Wrap | `flex-wrap: wrap` |
| Gap | `gap` |
| Gap set to auto | `justify-content: space-between` |
| Padding | `padding` |
| Alignment | `align-items` and `justify-content` |
| Grid | `display: grid` |

### Hug, fill and fixed

Each element also says how it gets its width and its height.

- **Hug contents**: the element is as big as what is inside it. Longer text makes it wider.
- **Fill container**: it takes the space that is left in the parent. Two such children share it equally.
- **Fixed**: it has a set size.

```css
/* A row: horizontal, gap 8, padding 16, centered */
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px;
}

.row .title { flex: 1 1 0; min-width: 0; } /* fill  */
.row .badge { flex: none; }                /* hug   */
.row .photo { flex: none; width: 40px; }   /* fixed */
```

`flex: 1 1 0` means grow, shrink, and start from zero, so all "fill" children get the same width. `min-width: 0` is important. By default, a flex item does not become narrower than its longest word, and a long name would push the badge out of the row.

"Fill" means something different across the direction. In a vertical frame, a child that fills the **width** is not growing along the direction. It is stretched, which is `align-items: stretch`, the default in CSS.

### Think in nested boxes

A real component is a few boxes inside each other:

```text
Card              vertical, gap 16, padding 16
  Header          horizontal, gap 12, center
    Photo         fixed 40 x 40
    Names         vertical, gap 2, fill
      Name        fill
      Role        fill
    Menu button   hug
  Text            fill
  Actions         horizontal, gap 8, align to the end
```

Read a design from the outside to the inside like this, and write your HTML with the same boxes. If you do it well, there are almost no margins in your CSS. Space between siblings is a `gap`, and space at the edge is `padding`.

### What to do without auto layout

Sometimes a frame has no auto layout. You then see only `x`, `y`, `width` and `height`. Do not turn these into `position: absolute`. Such a page breaks with the first long name, another language or a larger font. Work out the rules that are probably meant: which parts belong together, what grows, what stays. If you are not sure, ask.

A single child can also be taken out of the flow inside an auto layout frame, for example a small red dot on a bell icon. That one really is `position: absolute` inside a parent with `position: relative`.

### Limits

Elements can also have minimum and maximum sizes, which are `min-width`, `max-width` and so on. A "fill" text with a maximum of 640 means: grow, but stop there. Look for these values, because they describe the behavior on wide screens.

### Differences to know

- By default, a border in Figma may not take up room in the layout, while a CSS border does. In CSS, `box-sizing: border-box` keeps the outer size, and the content gets a little smaller. If the size is off by two pixels, look here.
- Later children lie on top of earlier ones when they overlap, as in CSS.
- Text in Figma can be set to stop after a number of lines. In CSS you need `text-overflow` or a line clamp for this.

### Exercise

A product row is horizontal with a gap of 12 and padding of 8 and 16 (top and bottom, left and right). It has an image of 48 by 48, a column with name and note that fills, and a price that hugs. Everything is centered vertically. Write the CSS, and make a long name end with three dots.

### Solution

```css
.product {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
}

.product img { flex: none; width: 48px; height: 48px; }
.product .text { flex: 1 1 0; min-width: 0; }
.product .price { flex: none; }

.product .name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
```

Without `min-width: 0` on the column, the three dots never appear. The column would grow with the name and push the price out.

### Key points

- Auto layout settings match flexbox: direction, gap, padding and alignment.
- Hug follows the content, fill takes the free space, and fixed is a set size.
- A "fill" child in a row is `flex: 1 1 0` together with `min-width: 0`.
- Positions in a frame without auto layout are not rules, so find the intended structure.

### Questions

Question: What do the settings hug and fill tell you about how to write the CSS?
Answer: Hug means the element is as large as its content, so it should not stretch: `flex: none`. Fill means it takes the free space: `flex: 1 1 0` in the direction of the row, or stretching across it. They show how the layout behaves when the content changes.

Question: Why do you often need `min-width: 0` on a flex child with text?
Answer: The default minimum is the size of its content, so the child cannot become narrower than its longest word or its unbroken text. The row then overflows. With `min-width: 0` it may shrink, and the text can wrap or be cut with an ellipsis.

Question: A frame has no auto layout. Do you use absolute positions?
Answer: No. The numbers only show one example with one text. I work out the intended structure, build it with flexbox or grid, and ask the designer how it should react to long text and other widths.

Question: Your button is 2 pixels taller than in the design. What is a likely cause?
Answer: The border. In the design it may be drawn inside the box without taking up room, while my CSS adds it to the height through padding and content. I use `box-sizing: border-box` with a set height, or reduce the padding by the width of the border.
