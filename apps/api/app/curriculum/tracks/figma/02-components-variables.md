---
title: Components, variables and prototypes
level: intermediate
---

## Components, instances and their properties
A product has one kind of primary button, but it appears on eighty screens. If each is a separate drawing, a change of the corner radius means eighty edits. So designers make a **component**, one main copy, and place **instances** of it. A change in the main component reaches all instances. You know the idea from code: the component is the definition, and an instance is one use of it.

In the layers list, a main component has a sign with four small diamonds, and an instance has one empty diamond.

### Overrides

An instance can differ in some points, such as its text, its icon or a color. This is called an **override**. When the main component changes, the overridden parts keep their own value, and everything else follows. An instance can be **reset** to remove the overrides. It can also be **detached**, which turns it into ordinary layers without any link. A detached copy no longer gets updates. If you see one in a design, ask why it was needed.

### Component properties

A component offers settings in the right panel. There are four classic kinds:

| Property | Example | In code |
|---|---|---|
| Variant | size: small, medium | a prop with fixed choices |
| Boolean | show icon: true, false | an optional prop, or a condition |
| Text | label: "Save" | a prop, or the children |
| Instance swap | icon: search, close | a prop that takes a component |

**Variants** are different versions of a component, collected in one **component set**. If a button has 2 sizes, 3 tones and 4 states, the set holds up to 24 drawings. In code you do not write 24 buttons. You write one, with rules for each property.

```typescript
import type { ReactNode } from "react";

type ButtonProps = {
  size?: "small" | "medium";              // variant "Size"
  tone?: "primary" | "quiet" | "danger";  // variant "Tone"
  icon?: ReactNode;                       // boolean and swap
  disabled?: boolean;                     // from variant "State"
  children: ReactNode;                    // text property
};
```

### Not every variant is a prop

The variant "State" often has default, hover, focus, pressed and disabled. In the browser, most of these are not decided by your app:

- **Hover, focus and pressed** come from the user's mouse and keyboard. They are CSS: `:hover`, `:focus-visible`, `:active`.
- **Disabled** and **loading** are decided by the app, so they are props.
- **Error** in a form field comes from checking the input, so it is a prop or part of the state.

```css
.button { background: var(--color-action); }
.button:hover { background: var(--color-action-hover); }
.button:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
.button:disabled { opacity: 0.5; cursor: not-allowed; }
```

If you make `hover` a prop, every caller must listen to the mouse, and the keyboard and touch screens are forgotten.

### The same names on both sides

If the design says "Tone: Quiet" and the code says `variant="ghost"`, each talk needs a translation. Agree on one name for each component and each property, and use the same choices. This costs an hour and saves many. Differences in writing, such as "Icon Left" and `iconLeft`, are fine.

Not every difference has to go away. A code component often needs more than the design shows, such as `type="submit"`, `aria-label` or a click handler. And one design component may be two in code.

### Nesting and libraries

Components can contain instances of others: a card contains a button, which contains an icon. The same happens in code. Components that several files need are published as a **library**. When the library changes, users of a file see an update and decide when to accept it. So a design may show an older button than the library. If something looks different from what you know, check if an update is waiting.

### What to do with a deviation

You find an instance with a green background that no variant offers. There are three possible reasons: a mistake, a single wish for one page, or a need that the component does not cover yet. Ask. Do not add `style={{ background: "green" }}` in silence, because the next person will copy it.

### Exercise

A component "Input" has these properties in the design: Size (medium, large), State (default, hover, focus, error, disabled), Has icon (true, false), Icon (swap), Label (text), Hint (text). Write the props in TypeScript and say what becomes CSS.

### Solution

```typescript
import type { ReactNode } from "react";

type InputProps = {
  label: string;
  hint?: string;
  error?: string;
  size?: "medium" | "large";
  icon?: ReactNode;
  disabled?: boolean;
};
```

Hover and focus are CSS states. "Has icon" is not needed as a prop, because the presence of `icon` says it. The error is a text and not only true or false, since the user must read what is wrong. The design should show where that text appears.

### Key points

- An instance follows its main component, except for the parts that were overridden.
- Variant, boolean, text and swap properties become props, but browser states become CSS.
- Use the same names for components and properties in design and code.
- A deviation is a question for the designer and not a reason for a special style.

### Questions

Question: A button in Figma has the variants Size and State, where State is default, hover or disabled. Which of these become props?
Answer: Size becomes a prop, and so does disabled, because the app decides both. Hover comes from the browser and belongs in CSS as `:hover`. I would also ask for the focus state, which is missing.

Question: What is the difference between resetting and detaching an instance?
Answer: Resetting removes the overrides, so the instance looks like the main component again and stays linked. Detaching cuts the link, so the layers become ordinary copies that no longer get updates. Many detached copies are a sign that the component lacks something.

Question: The set in the design has 24 button variants. How many components do you write?
Answer: One. Size and tone are props that choose classes or tokens, states come from CSS and the disabled attribute. The 24 drawings are combinations of a few independent rules.

Question: Why is it useful to give design and code components the same names?
Answer: Then everyone means the same thing in tickets, reviews and talks, and a developer finds the right component at once. It also makes tools possible that connect a design component to its code.

## Variables, styles and modes
A file with the color `#1f6feb` in four hundred places has the same problem as code with that value in four hundred places. In Figma, shared values are stored as **variables** and **styles**.

### Variables

A **variable** is a named single value. There are four types:

| Type | Used for |
|---|---|
| Color | fills, borders, text |
| Number | spacing, radius, sizes, opacity, font size |
| String | texts, font names |
| Boolean | showing or hiding a layer |

Variables live in **collections**, such as "Colors" and "Spacing", and their names can have groups with a slash: `color/text/muted`. In code this is a **design token**, and it often becomes a CSS variable: `--color-text-muted`.

### Styles

A **style** is a named bundle of properties: a text style with family, weight, size and line height, a shadow with several layers, or a fill that can be a gradient. So the rule is: one value is a variable, a combination is a style. A style can use variables inside.

### Two layers of names

One variable can point at another. This is called an **alias**, and it allows two layers:

- **Base** tokens list what exists: `blue/600`, `gray/100`, `space/4`.
- **Meaning** tokens say what a value is for: `color/action`, `color/text/muted`. Each points at a base token.

Components use only the meaning layer. Large systems add a third layer for single components, such as `button/background`. Start without it. Three layers mean that you need three steps to find out why a button is blue.

### Modes

A collection can have several **modes**. A mode is a column of values for the same names:

| Variable | Light | Dark |
|---|---|---|
| `color/surface` | `white` | `gray/900` |
| `color/text` | `gray/900` | `gray/100` |
| `color/action` | `blue/600` | `blue/300` |

A designer sets the mode on a frame, and everything inside changes. In code, the same thing is a set of CSS variables that get new values:

```css
:root {
  --blue-600: #1f6feb;
  --blue-300: #79b8ff;
  --gray-900: #1c2128;
  --gray-100: #eef1f4;

  --color-surface: #ffffff;
  --color-text: var(--gray-900);
  --color-action: var(--blue-600);
}

[data-theme="dark"] {
  --color-surface: var(--gray-900);
  --color-text: var(--gray-100);
  --color-action: var(--blue-300);
}

.button { background: var(--color-action); }
```

No component knows which theme is active. Modes are also used for other things: brands, compact and comfortable spacing, languages, or phone and desktop sizes.

### Names that last

A name should describe the purpose. `light-gray-text` is wrong as soon as dark mode exists, because there the text is a different gray. `blue-button` is wrong after a new brand. `color-text-muted` is always right.

| Poor | Better |
|---|---|
| `light-gray-text` | `color-text-muted` |
| `blue` | `color-action` |
| `margin-big` | `space-8` |
| `red2` | `color-danger-hover` |

### Dark mode is not inverted light

If you swap black and white, the result is hard to look at. Pure white text on black is harsh, shadows are nearly invisible, and strong colors seem to glow. Designers choose softer values, show height with lighter surfaces and not with shadows, and use lighter versions of the accent color. This is why dark values are written by hand in each mode and not calculated.

### Reading values as a developer

When a fill shows the name `color/surface`, use that token. When it shows only `#f6f8fa`, there are three possibilities: the designer forgot to link it, the token does not exist, or it is a special case. Search the token list for the same value, and ask. If you just write the hex code, dark mode will show a bright box in this place, and nobody will know why.

> Two tokens may have the same value today, such as `color-border` and `color-surface-hover`. Choose by the role. Tomorrow one of them changes.

### Exercise

The team adds a second brand with a green action color. The buttons use `--blue-600` directly in 40 files. What do you change, and in which order?

### Solution

1. Create `--color-action` and point it at `--blue-600`. Nothing looks different.
2. Replace `--blue-600` with `--color-action` in all places that mean "action". Check each one, because some may be an info color that stays blue.
3. Add the second brand as a new set of values: `[data-brand="b"] { --color-action: var(--green-600); }`.
4. Check the contrast of the text on the green button. White on green is often too weak.

The first two steps can be released alone and are easy to review, since no pixel changes.

### Key points

- A variable holds one value, and a style bundles several properties.
- Meaning tokens point at base tokens, and components use only the meaning layer.
- A mode gives other values to the same names, for example light and dark.
- Name a token by its purpose and not by its look.

### Questions

Question: Why should components use a token such as color-action and not blue-600 directly?
Answer: The meaning stays the same when the theme or the brand changes, and only the value behind it is replaced. If components use the base color, dark mode or a new brand means editing each of them.

Question: What is the difference between a variable and a style in Figma?
Answer: A variable is one value, such as a color or a number, and can have different values per mode. A style is a bundle, such as a text style or a shadow. Styles can use variables inside.

Question: Can you create dark mode by inverting all light colors?
Answer: The result is technically dark but not good. Contrast becomes too harsh, shadows stop working and accent colors look too strong. A dark theme needs its own values for the same meaning tokens, and its contrast must be checked.

Question: A layer shows only a hex code and no variable name. What do you do?
Answer: I look for a token with this value and this role, and ask the designer whether the link was forgotten. If no token fits, we decide together if the system needs a new one. I do not write the raw value into the component.

## Constraints, sizes and responsive screens
A design shows a phone at 390 pixels and a desktop at 1440. Users have every width in between, and also a tablet turned sideways and a browser window at half the screen. Your job is to find the rules between the pictures.

### Constraints

In a frame without auto layout, each child has **constraints**. They say what happens when the frame changes its size.

| Constraint | Meaning | CSS idea |
|---|---|---|
| Left | keeps its distance to the left | normal flow, or `left` |
| Right | keeps its distance to the right | `right`, or `margin-left: auto` |
| Left and right | keeps both, so it stretches | full width |
| Center | stays in the middle | `margin-inline: auto` |
| Scale | grows in proportion | percent |

The same exists for the height. Constraints are old and simple. With auto layout, hug and fill do most of this work, and constraints are mainly used for elements that lie on top of others, such as a close button in a corner.

You can test a design yourself. Copy the frame to your own page and drag its edge. If things stretch well, the designer has thought about it. If they overlap, you need to ask.

### Column grids

Many designs show a **layout grid** over the frame, such as 12 columns with a gap of 24 and a margin of 80. It helps to line things up. In CSS, the margin is padding of the page, and the columns become a grid:

```css
.page {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 24px;
  max-width: 1280px;
  margin-inline: auto;
  padding-inline: 24px;
}

.main { grid-column: span 8; }
.side { grid-column: span 4; }
```

You do not need twelve columns for everything. If a page has a main part and a side part, `grid-template-columns: 2fr 1fr` says it more clearly.

### Breakpoints

A **breakpoint** is a width at which the layout changes. Take them from the content and not from a list of devices: make the window slowly narrower, and where it starts to look bad, something must change. Write the narrow version first, and add rules for more room:

```css
.cards {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
}

@media (min-width: 900px) {
  .page-title { font-size: 2rem; }
}
```

The grid needs no breakpoint at all. It puts as many cards into a row as fit, each at least 260 pixels wide. `min(100%, 260px)` prevents overflow on very narrow screens.

Sizes can also change smoothly. `clamp(1.5rem, 1rem + 2vw, 2.25rem)` gives a title that grows with the window, but never below or above the two limits.

### Component or screen?

A card in a narrow side column should look like the phone version, even on a wide screen. A media query cannot know this, since it asks for the window. A **container query** asks for the parent:

```css
.panel { container-type: inline-size; }

@container (min-width: 480px) {
  .card { display: flex; gap: 16px; }
}
```

When a design has a component in a wide and a narrow variant, this is often the right tool.

### Questions for the space between

Ask these for each screen that comes in two sizes:

- At which width does the menu change into a button?
- Which columns disappear, which move below, and in which order?
- Does the image get larger, or does it only show more?
- How wide may text get?
- What happens on a very wide screen: does it stretch or stay in the middle?

Also ask what happens on a **touch** screen. Hover does not exist there. If an action is only shown on hover, phone users cannot reach it.

### Pixels

A pixel in Figma is a **CSS pixel**, not a point of light on the screen. A phone with a sharp display uses two or three physical points for one CSS pixel. So a 390 wide frame is right for a modern phone, and you do not divide or multiply anything. Only photos need more points, as the lesson on exports explains.

### Exercise

The design shows a list of products: one column at 390, and four columns at 1440 with cards 280 wide and gaps of 24. There is nothing else. Write the CSS without a media query, and say how many columns appear with 700 pixels of room.

### Solution

```css
.products {
  display: grid;
  gap: 24px;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
}
```

With 700 pixels, two columns need 280 + 24 + 280 = 584, and three need 888. So two columns appear, each (700 - 24) / 2 = 338 wide. Show this to the designer. It is a decision that the file did not contain.

### Key points

- Constraints say how a child reacts when its frame changes, and auto layout covers most cases today.
- The rules between the drawn widths are missing, so propose them and ask.
- A grid with `auto-fill` and `minmax` often needs no breakpoint.
- Use a container query when a component depends on its own room and not on the window.
- One pixel in the design is one CSS pixel.

### Questions

Question: You get a phone and a desktop design. How do you decide what happens in between?
Answer: I build the narrow version and widen the window until it looks poor, and let the layout change there. I prefer rules that adapt by themselves, such as a grid with a minimum card width. The points that are a real decision, such as when the menu collapses, I show to the designer.

Question: When is a container query better than a media query?
Answer: When the look of a component depends on the room it has and not on the window. A card in a narrow side column needs its compact form even on a large screen. A media query cannot see that.

Question: The frame is 390 pixels wide, but the phone has 1170 physical pixels across. Do you scale the values?
Answer: No. Design values are CSS pixels, and the browser maps each to three physical ones on that phone. Only bitmap images need a higher resolution to look sharp.

## Prototypes, states and motion
A picture does not say what happens after a click. A **prototype** connects frames, so you can click through a design as if it were an app. Teams use it to test an idea with users before anyone writes code, and developers use it to learn the behavior.

### Reading a prototype

Select the Prototype tab on the right, and lines appear between frames. Each connection has three parts:

- a **trigger**: on click, on drag, while hovering, while pressing, on a key, after a delay
- an **action**: go to a frame, open an overlay, go back, scroll to a place, change a variant, set a variable
- an **animation**: none, dissolve, slide, or **smart animate**

Press the play button to try it. A frame can be marked as the start of a **flow**, and a file may have several, such as "First order" and "Return".

An **overlay** is a frame on top of another. Its settings answer questions that you would otherwise ask: where does it appear, is there a dark background, and does a click outside close it?

Prototypes can also have logic. A variable can count the items in a cart, and a condition can choose the next frame. Even then, a prototype is only a sketch. Its data is invented and nothing is saved.

### Smart animate

Smart animate compares two frames, finds layers with the **same name** in the same place of the tree, and moves, scales or fades them from one state to the other. It looks good, and it says nothing about how to build it. In the browser, you have to decide which properties change.

### From motion to CSS

An animation has three values: what changes, how long it takes, and the **easing**, the change of speed over time.

```css
.menu {
  opacity: 0;
  transform: translateY(-8px);
  transition: opacity 160ms ease-out, transform 160ms ease-out;
}

.menu[data-open="true"] {
  opacity: 1;
  transform: none;
}

@media (prefers-reduced-motion: reduce) {
  .menu { transition: none; }
}
```

| Easing | Feels like | Use |
|---|---|---|
| `ease-out` | fast start, soft end | things that appear |
| `ease-in` | slow start, fast end | things that leave |
| `ease-in-out` | soft at both ends | things that move on the screen |
| `linear` | the same speed | progress bars, turning icons |

Useful times are short: about 100 to 200 milliseconds for small changes, and 200 to 400 for large areas. If an animation makes people wait, it is too long.

Animate `transform` and `opacity` where you can. The browser can draw them without laying out the page again. Animating `height`, `top` or `margin` often stutters on weak phones.

Some people feel sick when large things move. The media query for **reduced motion** respects their system setting. A fade or no animation at all is right then.

### States: the part that is often missing

A prototype shows the happy path. For each step, ask for the others:

| Moment | Question |
|---|---|
| Before | What is shown while data loads? |
| Nothing | What does an empty list say? |
| Waiting | What does the button look like after the click? Can it be clicked twice? |
| Error | Where is the message, and does the user's text stay? |
| Success | What tells the user that it worked? |
| Back | What happens with the browser's back button or the Escape key? |

For loading, a common choice is a **skeleton**, gray shapes in the form of the content. Do not show it for a very short wait, because a quick flash is worse than nothing.

### Overlays in code

A dialog needs more than its picture: the keyboard focus moves into it, stays there, and returns to the button afterwards, and Escape closes it. The HTML element `dialog`, opened with `showModal()`, does most of this. If the design draws no focus state in the dialog, ask for one.

### Exercise

A prototype shows a side panel that slides in from the right in 300 ms with "ease out" and covers half of the screen. The page behind becomes darker. List what you need to know or decide before you build it.

### Solution

- Width on a phone: half of 390 is too narrow, so it probably covers everything.
- Closing: a button, a click on the dark area, Escape. What happens to unsaved input?
- Focus: it moves to the panel and returns to the button that opened it.
- Scrolling: the panel scrolls, and the page behind should not.
- Motion: `transform: translateX(100%)` to `none`, 300 ms, `ease-out`. With reduced motion, only a fade or nothing.
- The browser's back button: does it close the panel? This matters if the panel has its own address.

### Key points

- A connection in a prototype has a trigger, an action and an animation.
- Read what changes, the duration and the easing, and prefer `transform` and `opacity`.
- Respect `prefers-reduced-motion`.
- Ask for loading, empty, error and success states, since prototypes show the happy path.

### Questions

Question: A designer hands you a prototype and says that everything is in there. What do you still ask?
Answer: I ask for the states that a prototype seldom has: loading, empty, errors, very long content and missing rights. I also ask how things behave with the keyboard, on touch screens and with the back button. A prototype shows one path with invented data.

Question: Why should you animate transform rather than top or height?
Answer: A change of `top` or `height` forces the browser to calculate the layout again for each frame, which can stutter. `transform` and `opacity` can usually be handled in the last drawing step. The result looks the same and runs more smoothly.

Question: What does prefers-reduced-motion mean, and how do you use it?
Answer: It is a media feature that tells you the user has asked the system for less motion, often because movement makes them feel ill. I turn off sliding and scaling in that case, and keep a short fade or show the change at once.
