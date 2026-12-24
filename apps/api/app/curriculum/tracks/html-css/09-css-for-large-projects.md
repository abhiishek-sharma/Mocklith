---
title: Modern CSS and large projects
level: advanced
---

## Nesting, :has and logical properties
CSS has changed more since 2022 than in the ten years before. Things that needed a build tool or JavaScript are now part of the language. Interviewers like to ask what is new, because the answer shows whether you keep learning.

### Nesting

Rules can stand inside other rules.

```css
.card {
  padding: 1rem;

  h3 {
    margin: 0;
  }
  &:hover {
    background: #f3f6f4;
  }
  &.featured {
    border: 2px solid goldenrod;
  }
  .sidebar & {
    padding: 0.5rem;
  }
  @media (min-width: 45rem) {
    padding: 2rem;
  }
}
```

`&` stands for the outer selector. `h3` inside means `.card h3`. `&:hover` means `.card:hover`, and without the `&` it would mean `.card :hover`, so any hovered element **inside** the card. `.sidebar &` is a card in a sidebar. Media queries may stand inside a rule too, so everything about the card is in one place.

Two differences from Sass matter. You cannot build names: `&__title` does not work, because `&` is a selector and not a piece of text. And for the specificity, `&` acts like `:is()`: with `#a, .b { p { } }`, the `p` rule counts with the id, also for elements in `.b`.

Do not nest more than one or two levels. Otherwise you write the same long selectors as before, only hidden.

### :has, the parent selector

`:has()` selects an element by what is **in** it or **after** it. For twenty years people asked for this.

```css
.card:has(img) {
  grid-template-columns: 10rem 1fr;
}
label:has(input:checked) {
  background: #e2f1eb;
}
form:has(:user-invalid) .summary {
  display: block;
}
h2:has(+ p) {
  margin-bottom: 0.25rem;
}
ul:has(> li:nth-child(6)) {
  columns: 2;
}
```

Read them: a card with an image gets two columns. The label of a checked box is colored. A form with an error shows its summary. A heading that is directly followed by a paragraph gets a small distance. A list with at least six entries is shown in two columns.

Each of these needed a script that sets a class. Avoid very wide questions such as `body:has(.x .y)` on pages that change constantly, because the browser must check them again after many changes.

### Logical properties

`margin-left` is wrong as soon as the page is in Arabic or Hebrew, which are written from right to left. **Logical properties** name the sides by the direction of writing.

| Physical | Logical |
|---|---|
| `margin-left`, `margin-right` | `margin-inline-start`, `margin-inline-end` |
| both of them | `margin-inline` |
| `margin-top`, `margin-bottom` | `margin-block-start`, `margin-block-end` |
| `padding-left` | `padding-inline-start` |
| `width`, `height` | `inline-size`, `block-size` |
| `left`, `right` | `inset-inline-start`, `inset-inline-end` |
| `text-align: left` | `text-align: start` |

**Inline** is the direction of the letters, and **block** the direction in which paragraphs follow each other. With `<html dir="rtl">`, everything turns around by itself, and flexbox and grid do so anyway. Even without other languages, `margin-inline: auto` and `padding-block: 1rem` are useful, because they set two sides at once.

### Asking for support

```css
.gallery {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
}
@supports (grid-template-rows: subgrid) {
  .photo {
    grid-row: span 2;
    grid-template-rows: subgrid;
  }
}
@supports not selector(:has(a)) {
  .hint { display: block; }
}
```

First write what works everywhere, then the better version inside `@supports`. For a single property you do not need it, because an unknown declaration is ignored anyway. Use it when several declarations belong together.

How do you decide whether a feature is ready? Look at the support tables for the browsers that your visitors really use. The label **Baseline** says that a feature works in the current versions of all important browsers, and "widely available" means that this has been so for two and a half years. Then ask what happens where it is missing. If the page is only less pretty, you can use the feature today. If it is broken, you need a fallback.

### Other additions worth knowing

- `text-wrap: balance` for headings.
- `color-mix()` and relative colors such as `oklch(from var(--accent) 95% c h)`, which take a color apart and change one value.
- `inset`, `aspect-ratio`, `gap` in flexbox, individual `rotate` and `scale`.
- `@starting-style`, popovers and anchor positioning for things that appear.
- **View transitions**, which blend smoothly from one state of the page to the next.

### Exercise

Rewrite this with nesting, `:has()` and logical properties. The class `has-icon` was set by a script when the button contains an `svg`.

```css
.button { padding-left: 16px; padding-right: 16px; }
.button:hover { background: #185843; }
.button.has-icon { padding-left: 10px; }
.button.has-icon svg { margin-right: 6px; }
```

### Solution

```css
.button {
  padding-inline: 16px;

  &:hover {
    background: #185843;
  }
  &:has(svg) {
    padding-inline-start: 10px;
  }
  svg {
    margin-inline-end: 6px;
  }
}
```

The script is no longer needed. In a language written from right to left, the icon and both distances change sides by themselves.

### Key points

- Nested rules use `&` for the outer selector. A pseudo-class needs the `&` directly before it.
- `:has()` selects by content or by what follows, and replaces many small scripts.
- Logical properties follow the direction of writing.
- Write the simple version first, and the better one in `@supports`.

### Questions

Question: What is the difference between native CSS nesting and nesting in Sass?
Answer: Native nesting runs in the browser, and & stands for a selector, not for text. So names such as &__title cannot be built. For specificity, & behaves like :is with the outer selector list.

Question: What can :has() do that was not possible in CSS before?
Answer: It selects an element by its descendants or following siblings, for example a card with an image, or a form with an invalid field. Before, a script had to add a class.

Question: What are logical properties good for?
Answer: They name sides by the direction of writing: inline-start instead of left. A layout then works for languages from right to left without a second style sheet. The short forms, such as margin-inline, also set two sides at once.

Question: How do you decide whether you may use a new CSS feature?
Answer: I look at the support in the browsers of our users, and at what happens without it. If the page still works and only looks simpler, I use it directly. If the layout would break, I add a fallback, with @supports if several rules belong together.

## Cascade layers and scope
You use a component library. Its button rule is `.lib .button.primary`. Your own `.button` is weaker, so you write a longer selector. Then a colleague needs an even longer one. In large projects, this fight about specificity costs more time than the design. **Cascade layers** end it.

### Deciding the order

```css
@layer reset, library, base, components, utilities;

@layer base {
  a { color: #1f6f54; }
}
@layer components {
  .button { padding: 0.5rem 1rem; }
}
@layer utilities {
  .hidden { display: none; }
}
```

The first line sets the order, from weak to strong. After that, the blocks may stand anywhere, in any order. If two rules for the same property lie in different layers, the **later layer wins, whatever the specificity is**. `#page .menu a` in `base` loses against a single class in `components`.

Within one layer, specificity and order work as always.

Foreign CSS goes into a low layer when you import it:

```css
@import url("/css/library.css") layer(library);
```

Now each simple selector of yours wins against the whole library. You need no `!important` and no tricks.

### Two rules that surprise

**Styles outside of any layer win against all layers.** This makes it possible to add layers to an old project step by step: the old rules, still outside, stay on top. But if you put your own rules into layers and a library stays outside, the library wins. This is the usual mistake.

**For `!important`, the order is reversed.** An important rule in an early layer wins against an important rule in a later one, and layers win against styles outside. That sounds strange, but it has a sense: a reset at the bottom can protect something that nobody above may change. Put together, the order from weak to strong is:

| Place | Declarations |
|---|---|
| 1, weakest | normal rules in the first layer |
| 2 | normal rules in later layers |
| 3 | normal rules without a layer |
| 4 | normal declarations in the `style` attribute |
| 5 | `!important` without a layer |
| 6 | `!important` in later layers |
| 7, strongest here | `!important` in the first layer |

An `!important` in the `style` attribute stands above these for the author's styles.

`revert-layer` as a value goes back to what the lower layers say. Layers can be nested: `@layer components.card`.

### How to introduce layers

1. Write the order line at the start of the first style sheet.
2. Import libraries into their layer.
3. Move your reset and your basic styles into layers.
4. Leave the rest outside, and move it piece by piece, from weak to strong.

If a browser does not know `@layer`, it ignores the **whole** block. All browsers of the last years know it.

### Scope: only within a part

Layers decide who wins. **Scope** decides where a rule applies.

```css
@scope (.article) to (.comments) {
  img { border-radius: 8px; }
  a { text-decoration: underline; }
  :scope { max-width: 65ch; }
}
```

The rules count for elements inside `.article`, but not inside `.comments`. The second selector is the lower limit. Such a "ring" could not be described with normal selectors. `:scope` is the root itself. `@scope` is newer than layers, so check whether your browsers support it.

If two scopes style the same element with the same specificity, the **nearer** root wins. This suits themes within each other: a light box in a dark area in a light page gets the right colors, whatever the order of the rules is.

### Where does isolation come from otherwise?

- **Naming**, as the next lesson shows. It works everywhere and needs discipline.
- **CSS Modules**, where a build tool makes each class name unique.
- **Shadow DOM**, part of web components. Outer selectors do not reach in, and inner ones do not get out. Only inherited properties and custom properties pass the border. This is the strongest isolation, and it makes styling from outside harder on purpose.

### Exercise

You see this file. A link has `class="link"` and lies in `<div id="page">`. Which color does it get? What happens if the last rule moves into the layer `base`?

```css
@layer base, theme;
@layer theme { .link { color: green; } }
@layer base { #page a.link { color: blue; } }
.link { color: red; }
```

### Solution

It is red, because the rule outside of the layers wins against both. If it moves into `base`, only layers remain, and `theme` stands later than `base`. So the link is green. The strong selector with the id does not matter, because the layer is decided before the specificity.

### Key points

- The order of layers is decided before specificity. The later layer wins.
- Rules without a layer win against all layers.
- With `!important`, the order of the layers is reversed.
- Import foreign CSS with `layer(...)`, and simple selectors of your own win.
- `@scope` limits where rules apply, with an upper and a lower border.

### Questions

Question: What problem do cascade layers solve?
Answer: They give groups of styles a fixed order that counts before specificity. So a simple class in a later layer wins against a complicated selector of a library in an earlier one, and nobody needs longer selectors or !important.

Question: You put your styles into layers, and suddenly a library overrides them. Why?
Answer: The library is loaded without a layer, and unlayered styles win against all layered ones. Import it with layer(library), and name that layer first.

Question: How does !important behave with layers?
Answer: The order is reversed. An important declaration in an earlier layer wins against one in a later layer, and layered important ones win against unlayered important ones. So a low layer can protect its essential rules.

Question: What is the difference between @layer and @scope?
Answer: A layer decides which of several matching rules wins. A scope decides on which elements the rules apply at all, within a root and optionally not below a limit.

## Naming and organizing CSS
A small style sheet stays clean by itself. In a file with 8,000 lines, nobody dares to delete anything, because nobody knows where it is used. So each change adds lines. CSS has no compiler that warns you, and every rule can touch every page. Order must come from agreements.

### What good CSS looks like

- You can change one component without looking at others.
- You find the rule for an element at once.
- You can delete a component together with its styles.
- New developers copy the good pattern, because it is visible.

Two habits bring you most of the way: **low specificity**, which means one class per rule, and **no dependence on the place**, so no `.sidebar .button`.

### BEM: names with a structure

**BEM** stands for block, element, modifier.

```html
<article class="card card--featured">
  <h3 class="card__title">Green tea</h3>
  <p class="card__price">6.50</p>
  <button class="button button--small" type="button">Add</button>
</article>
```

```css
.card { padding: 1rem; }
.card__title { font-size: 1.25rem; }
.card--featured { border: 2px solid goldenrod; }
```

- The **block** is a component: `card`.
- An **element** is a part that only makes sense within it: two underscores, `card__title`.
- A **modifier** is a variant: two hyphens, `card--featured`.

The name says where the rule belongs, each rule has one class, and a search finds all uses. The names are long, but that is the price. Do not repeat the depth of the HTML: `card__header__title` is wrong, `card__title` is enough.

### Utility classes

The opposite idea: many tiny classes with one job each.

```html
<article class="p-4 rounded border flex gap-2">...</article>
```

Tools such as Tailwind CSS create such classes and keep only those that are used. You never invent names, the CSS file stops growing, and the values come from a fixed scale. In return, the HTML gets long, and repeated groups need a component in your template system. Without components, utilities lead to copies.

### Styles that belong to a component

In projects with React, Vue or similar, the style often lives beside the component.

| Way | How it isolates | Remark |
|---|---|---|
| CSS Modules | the build makes names unique | normal CSS, no cost at runtime |
| scoped styles in Vue or Svelte | the build adds an attribute | the same idea |
| CSS in JavaScript | the library creates classes | dynamic, some versions cost time at runtime |
| Shadow DOM | the browser separates | strongest, for web components |

### Sass and PostCSS

**Sass** is a language that is turned into CSS. Its variables and nesting are now in CSS itself. Mixins, loops and functions still make it useful. **PostCSS** changes finished CSS with plug-ins. The best known, Autoprefixer, adds prefixes such as `-webkit-` for older browsers. A **linter** such as Stylelint finds unknown properties, doubled rules and selectors that are too strong.

### Organizing files

```text
css/
  main.css            order of the layers, imports
  tokens.css          custom properties: colors, sizes, distances
  base.css            reset, elements such as body, a, h1
  layout/
    page.css
  components/
    button.css
    card.css
  utilities.css       hidden, visually-hidden
```

From general to special, each group in its own layer. One file per component, with the same name.

### Components do not know their outside

A button should not have an outer margin, because the right distance depends on the place. Let the **parent** decide, with `gap`, or with a rule for its children:

```css
.stack > * + * {
  margin-block-start: var(--stack-space, 1rem);
}
```

This small helper, sometimes called the "owl" because of its look, gives all children except the first a distance. Together with a "cluster", a flex line that wraps, and the `auto-fit` grid, you can build most layouts from a handful of such classes.

### Cleaning an old project

1. Do not rewrite everything. Write new components in the new way, and move the old CSS into a low layer when it is free of `!important`. Important rules would get stronger there.
2. Take screenshots of the important pages and compare them automatically after each change. This is **visual regression testing**.
3. Use the coverage tool of the browser to find rules that are never used. But be careful: it sees only the pages and states that you visited.
4. Write the agreement down, in one page, with examples.

### Exercise

Rewrite this so that the card works at any place and can be changed easily.

```css
#content .sidebar div.box h3 { font-size: 18px; color: #333 !important; }
#content .sidebar div.box { margin-top: 20px; background: #eee; }
```

### Solution

```css
.box { background: var(--surface, #eee); }
.box__title { font-size: 1.125rem; color: var(--text, #333); }
.sidebar { display: grid; gap: 1.25rem; }
```

Each rule has one class. The card no longer knows where it stands. The distance belongs to the sidebar, which arranges its children. Without the strong selector, `!important` is no longer needed, and the colors have names.

### Key points

- One class per rule, and no dependence on the place in the page.
- BEM puts block, element and modifier into the name. Utilities avoid names. Modules make them unique.
- Components have no outer margin. The parent sets the distance.
- Sort files from general to special, and use layers for the same order.
- Clean up step by step, with screenshots that are compared.

### Questions

Question: What is BEM, and which problem does it solve?
Answer: A way of naming classes as block, element and modifier, such as card, card__title and card--featured. All rules have the low specificity of one class, names do not collide, and you see where a rule belongs.

Question: What are advantages and disadvantages of utility classes?
Answer: No names to invent, a small CSS file, consistent values and no side effects on other pages. But the HTML becomes long, and repeated combinations must be put into components, or changes have to be made in many places.

Question: How do you keep CSS maintainable in a large team?
Answer: Low specificity with single classes, components that do not know their surroundings, design tokens for values, a fixed order with layers, a linter, and visual tests. One agreed method matters more than which one it is.

Question: Why should a component not set its own outer margin?
Answer: The right distance depends on where it is used. With a margin inside, each new place must override it. When the parent sets the distance, for example with gap, the component fits everywhere.
