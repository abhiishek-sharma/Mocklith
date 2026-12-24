---
title: In depth
level: advanced
---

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

### Key points

- The browser compares layers before it compares specificity.

### Questions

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

### Key points

- The role changes only what is announced.

### Questions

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

### Key points

- Changing left makes the browser repeat layout and often paint on every frame.

### Questions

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

### Key points

- The browser did not know the size of the image, so it left no space and moved the text when the file arrived.

### Questions

Question: Text jumps down when an image finishes loading. What causes it, and how do you stop it?
Answer: The browser did not know the size of the image, so it left no space and moved the text when the file arrived. Set width and height, or an aspect ratio in CSS, so the space is reserved from the start.
