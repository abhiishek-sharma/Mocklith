---
title: Images, media, tables and metadata
level: basic
---

## Images that are fast and accessible
Images are often the heaviest part of a page. A photo from a phone has 4 MB, while the whole text of the page has 20 KB. At the same time, some visitors cannot see images at all. A good `<img>` takes care of both.

```html
<img src="/img/teapot-800.jpg"
     alt="Blue teapot with a wooden handle"
     width="800" height="600">
```

### The alt text

`alt` holds the text that stands in for the image. A screen reader speaks it, and the browser shows it when the file cannot be loaded. What you write depends on the purpose of the image.

| The image is | `alt` |
|---|---|
| content, such as a product photo | what matters in it: `alt="Blue teapot with a wooden handle"` |
| the only content of a link or button | the target or action: `alt="Home page"` |
| a chart | the message: `alt="Sales doubled from 2024 to 2026"`, details in the text |
| only decoration | empty: `alt=""` |

An empty `alt=""` tells screen readers to skip the image. If you leave the attribute out, many of them read the file name aloud, which is worse than nothing. Do not begin with "Image of", because the screen reader says that already.

For a visible caption, wrap the image:

```html
<figure>
  <img src="/img/map.png" alt="Map: the shop is next to the station"
       width="600" height="400">
  <figcaption>The way from the station takes two minutes.</figcaption>
</figure>
```

### Width and height

The two attributes give the size of the file in pixels, without a unit. The browser needs them **before** the image has arrived, to keep the space free. Without them, the text jumps down when the image appears, and the visitor loses the line. If CSS makes the image flexible, the browser still uses the two numbers for the proportion:

```css
img {
  max-width: 100%;
  height: auto;
}
```

`max-width: 100%` prevents an image from being wider than its container, and `height: auto` keeps the proportion.

### The right size for every screen

A phone should not load a picture 2,400 pixels wide. With `srcset`, you offer several files with their widths, and with `sizes` you say how wide the image will be on the page. The browser then chooses, because only it knows the screen.

```html
<img src="/img/teapot-800.jpg"
     srcset="/img/teapot-400.jpg 400w,
             /img/teapot-800.jpg 800w,
             /img/teapot-1600.jpg 1600w"
     sizes="(min-width: 60rem) 50vw, 100vw"
     alt="Blue teapot with a wooden handle"
     width="800" height="600">
```

`400w` means "this file is 400 pixels wide". `sizes` reads: from a window width of 60rem, the image takes half of the window, otherwise the full width. Work through it for a phone that is 390 CSS pixels wide with a **device pixel ratio** of 2, so two real pixels per CSS pixel. The image needs 390 × 2 = 780 pixels, and the browser takes the 800 file.

If you leave out `sizes`, the browser assumes `100vw` and often loads too much.

### Different pictures with picture

`srcset` offers the same image in several sizes. `<picture>` lets you give a **rule**: another cut for small screens, or a newer format.

```html
<picture>
  <source type="image/avif" srcset="/img/teapot.avif">
  <source type="image/webp" srcset="/img/teapot.webp">
  <img src="/img/teapot.jpg" alt="Blue teapot with a wooden handle"
       width="800" height="600">
</picture>
```

The browser takes the first `<source>` that it supports. The `<img>` at the end is required. It carries the `alt` and the size, and it is what is really displayed.

| Format | Good for |
|---|---|
| AVIF, WebP | photos and pictures, much smaller than JPEG |
| JPEG | photos, works everywhere |
| PNG | screenshots, sharp edges, transparency |
| SVG | logos, icons, charts: shapes that stay sharp at any size |
| GIF | almost never, since video is much smaller for movement |

### When to load

`loading="lazy"` delays the loading until the image comes near the visible area. Use it for images further down. Never use it for the large image at the top, because this delays the most important picture. For that one, `fetchpriority="high"` tells the browser to load it early.

### Images in CSS or HTML?

If the image is content, use `<img>`. It has an `alt` text and is found by search engines. If it is only decoration, a CSS background is right.

### Exercise

A product page shows a photo at the top, across the full width on phones and 600 pixels wide on large screens. The files are 600, 1200 and 1800 pixels wide, with the proportion 3 to 2. Write the element. Which file does a large screen with pixel ratio 2 take?

### Solution

```html
<img src="/img/lamp-1200.jpg"
     srcset="/img/lamp-600.jpg 600w,
             /img/lamp-1200.jpg 1200w,
             /img/lamp-1800.jpg 1800w"
     sizes="(min-width: 50rem) 600px, 100vw"
     alt="Desk lamp with a green shade"
     width="1200" height="800"
     fetchpriority="high">
```

The large screen needs 600 × 2 = 1,200 pixels, so it takes the middle file. There is no `loading="lazy"`, because the photo is visible at once.

### Key points

- Every `<img>` has an `alt`. It is empty for decoration.
- `width` and `height` keep the space free, so nothing jumps.
- `srcset` with `sizes` lets the browser choose the file size. `<picture>` chooses by your rules.
- Load images further down lazily, and the main image early.

### Questions

Question: What is the difference between alt="" and no alt attribute?
Answer: An empty alt says that the image is decoration, and screen readers skip it. Without the attribute, the meaning is unknown, and many screen readers read out the file name.

Question: When do you use srcset and when picture?
Answer: srcset with sizes offers the same image in several resolutions, and the browser picks the best. picture is for different versions by a rule, such as another crop on small screens or a modern format with a fallback.

Question: The text jumps while your page loads. What is the usual reason and the fix?
Answer: Images without reserved space push the content down when they arrive. Set the width and height attributes, or the CSS property aspect-ratio, so the browser knows the proportion before the file is loaded.

Question: Why should the main image at the top not have loading="lazy"?
Answer: The browser would first work out the layout to see that the image is visible, and only then start loading it. This delays the largest visible element. It should load at once, possibly with fetchpriority="high".

## Video, audio, frames and SVG
Pages also show films, play sound, embed other pages and draw shapes. Each has an element of its own, and each has settings that decide whether visitors like it.

### Video and audio

```html
<video controls width="1280" height="720" preload="metadata"
       poster="/video/brewing.jpg">
  <source src="/video/brewing.webm" type="video/webm">
  <source src="/video/brewing.mp4" type="video/mp4">
  <track kind="captions" src="/video/brewing.en.vtt" srclang="en"
         label="English" default>
  <p><a href="/video/brewing.mp4">Download the video</a></p>
</video>
```

- `controls` shows the buttons for play and sound. Without it, the visitor sees only a picture.
- `poster` is the picture before the start.
- `preload="metadata"` loads only the length and the size. `none` loads nothing, and `auto` lets the browser load more.
- The browser plays the first `<source>` that it supports. The text at the end is for browsers without video support.
- `<track>` adds **captions**: spoken words and important sounds as text. Deaf visitors need them, and so does everyone in a quiet train.

A captions file is plain text:

```text
WEBVTT

00:00:01.000 --> 00:00:04.000
Warm the pot with hot water.

00:00:04.500 --> 00:00:07.000
[The kettle whistles]
```

Browsers block a video that starts by itself with sound. `autoplay muted loop playsinline` works for a silent background film. Moving pictures disturb many readers, so give them a way to stop it, and respect the setting for reduced motion, which you will meet in the lesson on animation. `<audio controls>` has the same attributes, without a picture.

### Embedding a page

An `<iframe>` shows another page inside yours, for example a map or a payment form.

```html
<iframe src="https://maps.example.com/shop"
        title="Map with the way to the shop"
        width="600" height="400" loading="lazy"
        sandbox="allow-scripts allow-same-origin"></iframe>
```

- `title` is required for screen readers. It says what is inside.
- `loading="lazy"` waits until the frame is near.
- `sandbox` takes rights away from the foreign page: scripts, forms, new windows. You give back only what it needs.
- `allow` controls features such as the camera and full screen.

A frame is a complete page with its own CSS and scripts. Your CSS does not reach into it, and it costs as much as a page. For security, the content of another origin cannot be read by your scripts, and the other way round. Many sites forbid being embedded, to protect their users against clicks that are stolen by an invisible frame above them.

> With `allow-scripts allow-same-origin`, a page from **your own** origin can remove its sandbox. Use the two together only for content from another origin.

### SVG: pictures made of shapes

**SVG** describes a picture with lines and shapes instead of pixels. It is sharp at any size and usually small.

```html
<button type="button">
  <svg width="24" height="24" viewBox="0 0 24 24"
       fill="none" stroke="currentColor" stroke-width="2"
       aria-hidden="true">
    <path d="M12 5v14M5 12h14"/>
  </svg>
  Add tea
</button>
```

`viewBox` sets the inner coordinates: from 0,0, with 24 units in both directions. `width` and `height` set the size on the page. In the path, `M` moves the pen, `v` draws a vertical line and `h` a horizontal one, so this is a plus sign. `currentColor` takes the text color of the surrounding element, so the icon follows your CSS, also on hover.

There are three ways to include an SVG:

| Way | Advantage | Disadvantage |
|---|---|---|
| `<img src="logo.svg" alt="...">` | cached, simple | cannot be changed by your CSS |
| inline in the HTML | CSS and scripts reach every shape | more HTML, no cache of its own |
| CSS background | for decoration | no alternative text |

An icon beside a text is decoration, so hide it from screen readers with `aria-hidden="true"`. If the icon is the **only** content of a button, the button needs a name: `<button type="button" aria-label="Close">`. An SVG file can contain scripts. So do not show SVG files that users uploaded inline, without a cleaning step.

### Canvas

`<canvas>` is an empty area on which JavaScript draws pixels, for games or large charts. What is drawn has no elements, so screen readers cannot read it. Offer the content in another form too, for example as a table.

### Exercise

A shop has a button with only a heart icon, and an embedded film with this code: `<iframe src="https://video.example.com/7"></iframe>`. Improve both.

### Solution

```html
<button type="button" aria-label="Save as favorite">
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 20 4 12a5 5 0 0 1 8-6 5 5 0 0 1 8 6z"/>
  </svg>
</button>

<iframe src="https://video.example.com/7"
        title="Film: how to brew green tea"
        width="640" height="360" loading="lazy" allowfullscreen></iframe>
```

The button has a name now, and the icon is hidden. The frame has a title, a reserved size, so that nothing jumps, and it loads late.

### Key points

- Give videos controls, a poster and captions. Automatic start works only without sound.
- An `<iframe>` needs a `title`, a size, and as few rights as possible.
- Inline SVG can use `currentColor` and CSS, and stays sharp at any size.
- An icon beside text is hidden from screen readers. A button with only an icon needs a name.

### Questions

Question: What are the ways to include an SVG, and when do you use which?
Answer: With img for logos and pictures that do not change, inline when CSS or scripts must reach the shapes, such as icons that follow the text color, and as a CSS background for decoration. Inline SVG costs HTML size but no extra request.

Question: How do you make an icon-only button accessible?
Answer: Use a real button, hide the icon with aria-hidden="true", and give the button a name with aria-label or with visually hidden text. The name says the action, such as "Close", and not the look of the icon.

Question: What does the sandbox attribute of an iframe do?
Answer: It removes rights from the embedded page: no scripts, no forms, no pop-ups, and an origin of its own. Tokens such as allow-scripts give single rights back, so you grant only what the content needs.

## Tables for data
A table is right when the data has two directions: rows **and** columns. Prices per size, a timetable, a comparison. It is wrong for placing parts of a page side by side. That was common twenty years ago, and CSS does it better today.

### A complete table

```html
<table>
  <caption>Prices per 100 g, in euros</caption>
  <thead>
    <tr>
      <th scope="col">Tea</th>
      <th scope="col">Loose</th>
      <th scope="col">Bags</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <th scope="row">Green</th>
      <td>6.50</td>
      <td>4.90</td>
    </tr>
    <tr>
      <th scope="row">Black</th>
      <td>5.20</td>
      <td>3.80</td>
    </tr>
  </tbody>
  <tfoot>
    <tr>
      <th scope="row">Average</th>
      <td>5.85</td>
      <td>4.35</td>
    </tr>
  </tfoot>
</table>
```

- `<tr>` is a row, `<td>` a cell with data, and `<th>` a cell that names a row or column.
- `<caption>` is the title. It is the first child of the table.
- `<thead>`, `<tbody>` and `<tfoot>` group the rows. The browser repeats the head on each page when the table is printed.
- `scope` says for what a header cell counts: `col` for the column, `row` for the row.

A person who sees the table looks up from "4.90" and left, and knows that it is the price for bags of green tea. A screen reader user moves from cell to cell and hears "Bags, Green, 4.90", but **only** if the headers are `<th>`. With bold `<td>` cells they hear only the number.

### Cells across several columns

`colspan` makes a cell wider, and `rowspan` makes it higher.

```html
<table>
  <caption>Opening hours</caption>
  <tr>
    <th scope="col">Day</th>
    <th scope="col">Morning</th>
    <th scope="col">Afternoon</th>
  </tr>
  <tr>
    <th scope="row">Monday</th>
    <td colspan="2">9 to 18</td>
  </tr>
  <tr>
    <th scope="row">Saturday</th>
    <td>9 to 13</td>
    <td>closed</td>
  </tr>
</table>
```

Count the columns in each row: the numbers of `colspan` must add up to the same total. Here every row has three. A `rowspan` cell also takes its place in the following rows, so those rows have fewer cells. Keep such cells rare. If a table needs many of them, two simple tables are usually better to read.

### Making it pleasant with CSS

```css
table {
  border-collapse: collapse;
  width: 100%;
}
caption {
  text-align: start;
  font-weight: 600;
  padding-block: 0.5rem;
}
th,
td {
  padding: 0.5rem 0.75rem;
  border-block-end: 1px solid #ccc;
  text-align: start;
}
td {
  text-align: end;
  font-variant-numeric: tabular-nums;
}
tbody tr:hover {
  background: #f3f6f4;
}
```

`border-collapse: collapse` joins the borders of neighboring cells into one line. Numbers belong on the right side, so that the digits stand below each other, and `tabular-nums` gives all digits the same width.

By default, the browser calculates the column widths from the content of **all** cells, which can be slow for long tables and makes columns jump when data changes. `table-layout: fixed` takes the widths from the first row and ignores the rest.

### Sorting

If users can sort the table, put a `<button>` inside the `<th>`, because a clickable cell cannot be reached with the keyboard. Set `aria-sort="ascending"` or `"descending"` on the `<th>` of the sorted column, and show the direction with a small arrow.

### Wide tables on small screens

A table with eight columns does not fit on a phone. The simplest honest solution is to let the table scroll sideways inside its own box, so that the page itself does not:

```html
<div class="table-scroll" role="region" tabindex="0"
     aria-label="Prices, scrollable">
  <table>...</table>
</div>
```

```css
.table-scroll {
  overflow-x: auto;
}
.table-scroll thead th {
  position: sticky;
  top: 0;
  background: white;
}
```

`tabindex="0"` lets keyboard users reach the box and scroll with the arrow keys. The second rule keeps the head visible while the reader scrolls down **inside** the box. For this, the box needs a limited height, such as `max-height: 70vh`.

Some designs turn each row into a small card on phones with `display: block`. This can look good, but in some browsers a changed `display` takes away the meaning of the table for screen readers. Test it, or hide columns that matter less.

### Exercise

Write a table for this: Ana works on Monday from 8 to 12 and on Tuesday from 8 to 16. Ben works on Monday from 12 to 18 and is free on Tuesday. The table needs a title, and both people and days are headers.

### Solution

```html
<table>
  <caption>Working hours this week</caption>
  <thead>
    <tr>
      <th scope="col">Name</th>
      <th scope="col">Monday</th>
      <th scope="col">Tuesday</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <th scope="row">Ana</th>
      <td>8 to 12</td>
      <td>8 to 16</td>
    </tr>
    <tr>
      <th scope="row">Ben</th>
      <td>12 to 18</td>
      <td>free</td>
    </tr>
  </tbody>
</table>
```

The names are `<th scope="row">`, so a screen reader says "Ben, Tuesday, free". The word "free" is better than an empty cell, which could also mean that something is missing.

### Key points

- Tables are for data with rows and columns, not for layout.
- Use `<caption>`, `<th>` with `scope`, and `<thead>` with `<tbody>`.
- Align numbers at the end, with digits of equal width.
- Put a wide table into a box that scrolls, so that the page does not.

### Questions

Question: When should you use a table, and when not?
Answer: For data that has a meaning in rows and columns, such as prices or schedules. Not for page layout, because screen readers announce rows and cells that mean nothing, and the layout cannot adapt to small screens. Grid and flexbox are made for that.

Question: What does the scope attribute do?
Answer: It says whether a header cell belongs to its column or its row. Screen readers use it to read the right headers with each cell. In simple tables they can guess it, but writing it is safe.

Question: What does border-collapse: collapse change?
Answer: By default, each cell has its own border with a gap between them. With collapse, neighboring borders are joined into one line, and border-spacing has no effect.

Question: How do you show a wide table on a phone?
Answer: Put it into a container with overflow-x: auto that can be reached with the keyboard and has a label. Only the table scrolls, and the page stays in place. Alternatives are fewer columns or a list of cards.

## The head: metadata, sharing and icons
The `<head>` is invisible, but it decides how your page appears in search results, in a chat message and on the home screen of a phone. It also decides which files the browser loads first.

### A complete head

```html
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Green tea from Nepal | Tea shop</title>
  <meta name="description"
        content="Fresh green tea, picked by hand. How to brew it, and prices.">
  <link rel="canonical" href="https://shop.example.com/teas/green">

  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <meta name="theme-color" content="#1f6f54">

  <link rel="stylesheet" href="/css/site.css">
  <script src="/js/site.js" defer></script>
</head>
```

- The `charset` line must stand within the first 1024 bytes of the file, so put it first.
- **Title**: the special part first, then the name of the site. Each page needs its own.
- **Description**: one or two sentences. Search engines often show it below the title. It does not move the page up in the results, but a good text brings more clicks.
- **Canonical**: if the same content can be reached at several addresses, such as with `?sort=price`, this names the main one.
- **Icons**: the tab, the bookmark list and the home screen of a phone use them.
- `theme-color` colors the bar of some mobile browsers.

Never write `user-scalable=no` or `maximum-scale=1` into the viewport line. It keeps people with low vision from enlarging the page.

### Previews in chats and social networks

When someone sends a link, the other program loads your page and looks for **Open Graph** tags.

```html
<meta property="og:title" content="Green tea from Nepal">
<meta property="og:description" content="Fresh, light and picked by hand.">
<meta property="og:image" content="https://shop.example.com/img/share.jpg">
<meta property="og:url" content="https://shop.example.com/teas/green">
<meta property="og:type" content="article">
```

These use `property` instead of `name`. The image needs an absolute address and is usually 1200 by 630 pixels large. The programs that read this normally run no JavaScript, so the tags must be in the HTML that the server sends.

### Search engines

- `<meta name="robots" content="noindex">` keeps a page out of the results.
- A file `robots.txt` in the root asks programs not to load certain addresses. It is not a lock, and a page that is blocked there can still appear in results, because the search engine never sees its `noindex`.
- **Structured data** describes the content for machines, as JSON in a `<script type="application/ld+json">`. A search engine can then show the price or the stars of a review.
- For pages in several languages, `<link rel="alternate" hreflang="pt" href="...">` names the other versions.

The most important things are still simple: a clear title, one `<h1>`, real text, links with good names, and a fast page.

### Loading CSS and scripts

The place and the attributes of a file change how fast the page appears.

| Line | What the browser does |
|---|---|
| `<link rel="stylesheet">` | loads it and draws nothing until it is there |
| `<script src>` | **stops** reading the HTML, loads and runs the script |
| `<script src async>` | loads it in parallel, runs it as soon as it is there, in any order |
| `<script src defer>` | loads it in parallel, runs it after the HTML is read, in order |
| `<script type="module">` | behaves like `defer` |

CSS belongs in the head, so that the visitor never sees the page without styles. Scripts of your own get `defer`. `async` suits a script that needs nothing else, such as statistics.

### Hints for the browser

- `<link rel="preload" href="/fonts/site.woff2" as="font" type="font/woff2" crossorigin>` loads a file early that the browser would discover late. Fonts need `crossorigin`, even from your own server, or they are loaded twice.
- `<link rel="preconnect" href="https://api.example.com">` opens a connection in advance.
- `<link rel="prefetch" href="/next.html">` loads something for the next page, when there is time.

Use few hints. If everything is urgent, nothing is.

### Exercise

A page has this head. Find five problems.

```html
<head>
  <title>Home</title>
  <meta name="viewport" content="width=device-width, maximum-scale=1">
  <script src="/js/app.js"></script>
  <link rel="stylesheet" href="/css/site.css">
  <meta property="og:image" content="/img/share.jpg">
</head>
```

### Solution

- There is no `<meta charset="utf-8">`, and it should be first.
- The title "Home" says nothing in a tab or in search results.
- `maximum-scale=1` can prevent zooming.
- The script stops the reading of the page, and it stands even before the CSS. It needs `defer`.
- `og:image` has a relative address, and many programs do not find it. A description is missing as well.

### Key points

- Charset first, then viewport, a special title and a description for each page.
- Open Graph tags control previews. They need absolute addresses and must come from the server.
- CSS in the head, scripts with `defer`.
- Never forbid zooming.
- Use `preload` only for a few important files.

### Questions

Question: What is the difference between async and defer?
Answer: Both load the script without stopping the HTML parser. async runs it as soon as it has arrived, so the order is not fixed and it may interrupt the parsing. defer runs scripts after the document is parsed, in their order in the file.

Question: Why does CSS block rendering, and is that bad?
Answer: The browser waits for the CSS so that it does not show unstyled content that changes a moment later. It is useful, but it means that the CSS must be small and arrive quickly. Styles for other media, such as print, do not block.

Question: What is the canonical link for?
Answer: It names the preferred address when the same content is available at several, for example with filter parameters. Search engines then collect the signals at one address instead of treating the pages as duplicates.

Question: You share a link, and the preview shows no image, although og:image is set by your JavaScript app. Why?
Answer: The programs that create previews usually do not run JavaScript. The tags must be in the HTML from the server, and the image address must be absolute and publicly reachable.
