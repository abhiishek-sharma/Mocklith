---
title: Rendering, speed and debugging
level: advanced
---

## From HTML and CSS to pixels
You change one color, and nothing special happens. You change one width, and the page stutters. To know why, you need a picture of what the browser does between your files and the screen. This sequence is called the **rendering pipeline**.

### The steps

1. **Parse.** The HTML becomes the DOM, and the CSS becomes a similar tree of rules, the **CSSOM**.
2. **Style.** For each element, the browser finds the rules that match and calculates the final value of each property.
3. **Layout.** From the DOM and the styles, it builds a tree of boxes. Elements with `display: none` are not in it, and `::before` parts are. Then it calculates the size and position of each box. This step is also called reflow.
4. **Paint.** It writes down what to draw: text, colors, borders, shadows.
5. **Composite.** Parts of the page lie in separate **layers**. They are turned into pixels and put together on the screen, mostly by the graphics chip.

When something changes, the browser starts again at the first step that is affected and must do all the steps after it.

| Change | Starts at |
|---|---|
| a class is added or removed | style, and then what the new values need |
| `width`, `margin`, `font-size`, `top`, text | layout |
| `color`, `background-color`, `box-shadow` | paint |
| `transform`, `opacity` | often composite only |

For smooth movement, a screen with 60 pictures per second gives the browser about 16 milliseconds for all of it. Layout of a large page can take longer than that alone. So move things with `transform`.

### Is the selector the problem?

Usually not. Browsers sort rules by their rightmost part and test only a few for each element. The difference between `.menu a` and `.menu-link` is hardly measurable. More important is **how many** elements must be calculated again. A class on `<body>` that changes a custom property can affect thousands of elements. Very complicated `:has()` questions on a page with constant changes can also cost time. Measure before you change.

### Layout that JavaScript forces

The browser collects changes and does one layout at the end. If a script asks for a size right after a change, the browser must do it at once. In a loop, that means hundreds of layouts.

```javascript
// slow: writes and reads in turn
for (const card of cards) {
  card.style.width = "50%";
  heights.push(card.offsetHeight);
}
// better: first all writes, then all reads
for (const card of cards) card.style.width = "50%";
for (const card of cards) heights.push(card.offsetHeight);
```

Often no script is needed. Equal heights, sticky headers, truncated text and responsive columns are work for CSS.

### Layers

A layer of its own can be moved without painting the rest again. The browser creates one for videos, for 3D transforms, for running animations of `transform` and `opacity`, and for `will-change: transform`. But every layer needs memory for its pixels: a layer as large as a phone screen needs some 10 megabytes. A hundred cards with `will-change` can make a phone slower instead of faster.

### Making the work smaller

The browser does not know that a change inside a card has no effect outside. You can tell it.

```css
.widget {
  contain: content;
}
.comment {
  content-visibility: auto;
  contain-intrinsic-size: auto 12rem;
}
```

- `contain: content` promises that nothing inside is drawn outside or changes the layout outside. Changes then stay local. What sticks out is cut off, so it is not right for a card with an open menu.
- `content-visibility: auto` goes further: as long as the element is far from the visible area, the browser skips the layout and painting of its content. For a page with 500 comments, this can shorten the first drawing a lot. `contain-intrinsic-size` gives an estimated size, so that the scrollbar does not jump. The text can still be found with the search in the page.

### What is expensive to paint?

Large blurred shadows, `filter: blur()`, `backdrop-filter` and huge gradients, above all when they cover a large area and something moves there. A fixed background image (`background-attachment: fixed`) can force the browser to paint again while scrolling.

### Seeing it

In the developer tools, the **Performance** panel records what happens. Bars for style, layout and paint show the costs, and warnings mark layouts that a script has forced. The **Rendering** tab can flash the areas that are painted, and show the borders of layers. Slow down the processor there by a factor of 4 or 6, since your computer is much faster than the phones of your visitors.

### Exercise

A drawer opens with `transition: left 300ms` from `left: -300px` to `0`. On cheap phones it jerks. In addition, each of the 60 list rows has `will-change: transform`. What do you change?

### Solution

- Animate `transform: translateX(-100%)` to `translateX(0)` instead of `left`. Then no layout and usually no painting is needed for each picture.
- Remove `will-change` from the rows. 60 layers cost memory and bring nothing, because the rows do not move alone. For the drawer itself, the browser creates a layer during the transition anyway.
- Record again in the Performance panel and compare, instead of trusting the theory.

### Key points

- The steps are parse, style, layout, paint, composite. A change starts at the first step it affects.
- `transform` and `opacity` can often skip layout and paint.
- Reading sizes after changes in a loop forces many layouts.
- `content-visibility: auto` skips work for parts that are not visible.
- Layers cost memory, so use `will-change` rarely.

### Questions

Question: Describe what happens from the HTML file to the pixels on the screen.
Answer: The browser parses the HTML into the DOM and the CSS into the CSSOM. It calculates the styles of each element, builds a tree of the visible boxes, and works out their sizes and positions. Then it paints them into layers, and puts the layers together on the screen.

Question: What is the difference between reflow and repaint?
Answer: Reflow, or layout, calculates sizes and positions again and is needed when geometry changes. Repaint draws pixels again, for example after a change of color. A reflow is normally followed by a repaint, but not the other way round.

Question: Does the length of a selector matter for speed?
Answer: Very little in practice. The number of elements whose style must be calculated again, the size of the DOM and forced layouts matter much more. Short selectors are good for maintenance.

Question: What does content-visibility: auto do?
Answer: The browser skips layout and painting of the content while the element is outside the visible area, and does it when the element comes near. With contain-intrinsic-size it gets a placeholder size, so the page length stays about right.

## A fast first view without jumps
Visitors decide within seconds whether they stay. Three questions describe how the loading feels: when do I see the main thing, how quickly does it react, and does it keep still? The browsers measure these three as the **Core Web Vitals**.

| Name | Question | Good value |
|---|---|---|
| **LCP**, Largest Contentful Paint | when is the largest visible piece there? | up to 2.5 seconds |
| **INP**, Interaction to Next Paint | how long until a click shows an effect? | up to 200 milliseconds |
| **CLS**, Cumulative Layout Shift | how much does the content jump? | up to 0.1 |

The values are meant for the 75th percentile of real visits: three of four visitors should have at least this experience. HTML and CSS decide mainly about LCP and CLS.

### What blocks the first picture

The browser shows nothing before it has the CSS in the head. Each of these delays the first picture:

- a slow answer of the server for the HTML,
- several style sheets, above all from other domains, because each domain needs a new connection,
- `@import` inside a CSS file, because the second file is discovered only when the first has arrived,
- a `<script>` in the head without `defer`.

```html
<head>
  <link rel="stylesheet" href="/css/site.css">
  <link rel="stylesheet" href="/css/print.css" media="print">
  <link rel="preload" href="/fonts/site.woff2" as="font"
        type="font/woff2" crossorigin>
  <script src="/js/site.js" defer></script>
</head>
```

A style sheet whose `media` does not fit is loaded with low priority and does not block. Build tools join your files, remove spaces and comments, and the server compresses them with Brotli or gzip.

**Critical CSS** goes one step further: the rules for the visible upper part stand directly in a `<style>` in the head, and the rest is loaded later. This saves a round trip. It is worth the trouble mainly for pages that are visited once from a search engine, and it needs a tool, because by hand it goes out of date.

### Making the largest element early

On most pages, the LCP element is the large image or the headline. For the image:

1. It must stand in the HTML as `<img>`, not as a CSS background and not be inserted by a script. Then the browser's **preload scanner**, which looks ahead in the HTML, finds it at once.
2. No `loading="lazy"`.
3. `fetchpriority="high"`.
4. The right size through `srcset`, in AVIF or WebP.

If the largest element is text, the font decides. `font-display: swap` shows it at once in the fallback font.

### Keeping the page still

You read, and suddenly the text jumps down, or you hit the wrong button because an advertisement appeared above it. The usual reasons and cures:

| Reason | Cure |
|---|---|
| image or video without a size | `width` and `height`, or `aspect-ratio` |
| advertisement or embedded content | a container with `min-height` |
| web font with other widths | a fallback with `size-adjust`, or `font-display: optional` |
| a message is inserted at the top | reserve the place, or lay it over the content |
| `top` or `height` is animated | animate `transform` |
| a list that is loaded later | placeholders of the same size |

Jumps within half a second after a click do not count, because the visitor expects a change then.

```css
.ad-slot {
  min-height: 250px;
}
@font-face {
  font-family: "Harbor fallback";
  src: local("Arial");
  size-adjust: 104%;
  ascent-override: 92%;
}
body {
  font-family: "Harbor", "Harbor fallback", sans-serif;
}
```

The second rule takes a font that is already there and stretches it a little, until its lines break at the same places as those of the web font. The numbers must be found for each pair of fonts, and there are tools for that.

### Less CSS

Large style sheets cost loading, reading and matching. Load only what a page needs, remove old components together with their CSS, and look into the Coverage panel. Do not split into too many tiny files either, since each one must be managed.

### Measuring

**Lab data** comes from a tool such as Lighthouse: one visit on a simulated phone, good for comparing before and after. **Field data** comes from real visitors, and it is the truth. The two often differ. A page can be fast in the lab and jump in the field, because real visitors scroll and see advertisements.

### Exercise

Order these measures by their likely effect for a page with an LCP of 5.2 seconds. The waterfall shows: HTML after 0.4 s, CSS after 0.9 s, a script finds the image address at 2.8 s, and the image of 1.9 MB arrives at 5.2 s.

a) shorten class names, b) put the image into the HTML, c) offer AVIF in the right size, d) inline critical CSS.

### Solution

- b) comes first. The image is discovered only at 2.8 seconds. In the HTML, the browser finds it at about 0.4 seconds.
- c) is next. 1.9 MB need 2.4 seconds here. A file of 150 KB arrives in a fraction of it.
- d) can save some tenths of a second, after b) and c).
- a) saves practically nothing, because compression makes repeated names small anyway.

### Key points

- LCP asks when the main content is there, INP how quickly the page reacts, CLS whether it keeps still.
- CSS in the head blocks the drawing, so keep it small and avoid `@import`.
- The main image stands in the HTML, with high priority and never lazy.
- Reserve space for everything that arrives late.
- Decide by field data, and use lab data for comparing.

### Questions

Question: What are the Core Web Vitals?
Answer: Three measures of the experience of real users. LCP is the time until the largest visible element is shown, INP the delay between an interaction and the next picture, and CLS the sum of unexpected movements of the layout. Good values are 2.5 seconds, 200 milliseconds and 0.1.

Question: Why is CSS called render-blocking?
Answer: The browser does not draw the page before the style sheets in the head are loaded, to avoid showing unstyled content. So slow or many CSS files delay the first picture. Files with a media condition that does not match do not block.

Question: How do you reduce layout shifts?
Answer: Give images, videos and embedded content a size or a proportion, reserve space for content that arrives late, choose a fallback font with similar measures, do not insert things above existing content, and animate only transform and opacity.

Question: The main image of a page is loaded late, although the server is fast. What are typical causes?
Answer: It is a CSS background or is inserted by a script, so the preload scanner cannot see it. Or it has loading="lazy", or it is much too large. It should be an img in the HTML with srcset and high priority.

## Debugging layouts step by step
"CSS is unpredictable" is what people say who change values until it looks right. Every pixel has a reason. With a method, you find it in minutes, and you understand it, so that the next bug takes seconds.

### The method

1. **Describe** the difference in one sentence: "The button should be on the right, but it is below the text."
2. **Find the element** that is responsible. Often it is not the one you look at but its parent.
3. **Ask which rule applies.** Look in the Styles and Computed panels.
4. **Change one thing** in the developer tools and watch.
5. **Explain** the result in words before you change the file.

### What the tools show

| Place | Use |
|---|---|
| Styles | all rules of the element, crossed out ones have lost or are invalid |
| Computed | the final value, and a click shows which rule it comes from |
| Box model drawing | content, padding, border, margin in pixels |
| Badges `grid`, `flex` | lines, gaps and free space on the page |
| The state switches | `:hover`, `:focus` without the mouse |
| Accessibility | role, name and states |
| Rendering | dark mode, reduced motion, print |

An icon or a hint beside a declaration often tells you why it has no effect, for example "display: inline prevents width". Read it.

If you do not see where the boxes are, color them all:

```css
* {
  outline: 1px solid rgb(255 0 0 / 40%);
}
```

An outline takes no space, so it does not change the layout. A border would.

### A rule does not work: the checklist

- Is the file loaded? Look in the Network panel and think of the cache.
- Does the selector match? In the console: `document.querySelectorAll(".card__title").length`.
- Is the declaration valid? A missing unit, a missing semicolon in the line **before**, a typing mistake.
- Is it crossed out? Then another rule wins: importance, layer, specificity, order.
- Can the property work here? `width` on an inline element, `z-index` on a static one, `align-items` without flex or grid, `top` without `position`.
- Does the value depend on something that is missing? `height: 100%` without a height of the parent.
- Is it the right element? A flex property on a grandchild does nothing.

### Symptoms and usual causes

| You see | Think of |
|---|---|
| the page scrolls sideways | a fixed width, a long word, `100vw` with a scrollbar, a flex item without `min-width: 0` |
| a gap at the top of a section | margin collapse of the first child |
| a gap below an image | the image is inline |
| a gap between inline blocks | spaces in the HTML |
| the parent has no height | its children are floats or absolute |
| an element is under another | stacking contexts |
| `sticky` does not stick | no `top`, or an ancestor with `overflow` |
| text cannot be clicked | a transparent element lies above it |
| it is wrong only in one browser | a missing feature, or a default style |
| it is wrong only on the phone | the viewport line, `100vh`, hover |

`100vw` includes the width of the scrollbar on many computers, so an element with `width: 100vw` is a little too wide. Use `100%`. And `100vh` on phones is the height **without** the browser's bars, so the lower edge can be hidden. Use `100dvh` or `100svh`.

### Making the problem smaller

If you cannot see the reason, build a **minimal example**. Copy the part into an empty page. Remove half of it. Is the bug still there? Then remove another half. If it has gone, the reason was in the part that you removed. After a few steps, some ten lines remain, and the reason is usually obvious. This is also the best form for a question to colleagues.

In a large page you can do the same in the developer tools: hide elements with the H key, or delete them, and see when the problem disappears.

### Differences between browsers

They are rarer than they were. First check whether the feature is supported. Then look at default styles: buttons, form fields and margins differ. Test in the three engines, which are Blink in Chrome and Edge, WebKit in Safari, and Gecko in Firefox. On an iPhone, nearly all browsers use WebKit, so a test in Safari covers most of them.

### Exercise

A page scrolls sideways by about 15 pixels, but only on Windows computers and only when the page is long. In the CSS you find `.banner { width: 100vw; }`. Explain and correct it.

### Solution

On Windows, a scrollbar often takes about 15 pixels of the window. `100vw` is the width of the window **with** the scrollbar, but only the rest is free for the page. So the banner is 15 pixels too wide. On a short page there is no scrollbar, and on many Macs it lies over the content, so nobody noticed it there. `width: 100%`, or no width at all, is right, because a block fills its parent anyway.

### Key points

- Describe, find the element, find the rule, change one thing, explain.
- The Computed panel shows the final value and its origin.
- `outline` makes boxes visible without moving them.
- Know the frequent causes, such as `min-width: auto`, margin collapse, missing `position`, `100vw`.
- Make a minimal example by halving.

### Questions

Question: A CSS rule seems to have no effect. How do you proceed?
Answer: I check in the developer tools whether the rule appears at the element at all. If not, the file is not loaded or the selector does not match. If it is crossed out, it is invalid or a stronger rule wins. If it is active, the property probably cannot work here, for example width on an inline element.

Question: How do you find the element that makes a page scroll sideways?
Answer: I outline all elements, or run a small script that lists elements whose right edge is beyond the window. Then I look for fixed widths, long words, 100vw, or flex and grid items that refuse to shrink.

Question: Why is an outline better than a border for debugging?
Answer: An outline takes no space, so the layout stays as it is. A border changes sizes and may hide or create the problem.

Question: Why is 100vh a problem on phones?
Answer: It stands for the height with the browser's bars hidden. While the bars are visible, an element with 100vh is higher than the visible area, and its lower part, such as a button, is covered. dvh follows the present height, and svh uses the smallest.
