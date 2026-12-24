---
title: Project: a page built step by step
level: advanced
---

## Project step 1: content and HTML
In this chapter you build a complete page for a small workshop, "Bread baking for beginners". It has a header with a menu, an introduction with a photo, three course dates as cards, a timetable, questions and answers, and a form. You use what the earlier chapters taught, without a framework and with only a few lines of JavaScript at the end.

### Start with the content

Write down what the visitor wants to know, in the order of importance. What is it? When and where? What does it cost? How do I book? The order of this list becomes the order of the HTML. The look comes later.

```text
header      name of the bakery, links to the parts of the page
main
  intro     headline, one sentence, link to the form, photo
  dates     three cards: day, time, free places, price
  day       table with the timetable
  questions three boxes that open
  booking   form
footer      address, legal links
```

Ask also what may change later. New dates come every month, so the cards must work with one date and with nine. Photos differ in size, and a course title can be long. If you know this now, you will not build a layout that fits only the text of today.

### Files

```text
index.html
css/
  site.css
img/
  dough-800.jpg, dough-1600.jpg
js/
  booking.js        comes in step 3
```

One style sheet is enough for a page of this size. Start a small local web server in the folder, for example with `npx serve` or `python3 -m http.server`, and open the address that it prints. If you open the file directly from the disk, addresses such as `/css/site.css` do not work.

### The frame of the page

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Bread baking for beginners | Rye Corner</title>
    <meta name="description"
          content="Learn to bake two breads in one day. Small groups.">
    <link rel="stylesheet" href="/css/site.css">
  </head>
  <body>
    <a class="skip-link" href="#content">Skip to content</a>
    <header class="site-header">
      <a class="logo" href="/">Rye Corner</a>
      <nav aria-label="Main">
        <ul class="menu">
          <li><a href="#dates">Dates</a></li>
          <li><a href="#day">The day</a></li>
          <li><a href="#booking">Booking</a></li>
        </ul>
      </nav>
    </header>
    <main id="content"></main>
    <footer class="site-footer">
      <address>1 Mill Street, Porto</address>
    </footer>
  </body>
</html>
```

Read the frame once as a user of a screen reader would hear it: a link that skips the menu, a header with a named navigation, the main part, and a footer. The title in the head names the course first and then the bakery, because the first words are what remains visible in a narrow tab. The `id` on `<main>` is the target of the skip link.

### The introduction and the dates

These parts stand inside `<main>`:

```html
<section class="intro">
  <div class="intro__text">
    <h1>Bread baking for beginners</h1>
    <p class="lead">Bake two breads in one day. You need no experience.</p>
    <a class="button" href="#booking">Book a place</a>
  </div>
  <img class="intro__photo" src="/img/dough-800.jpg"
       srcset="/img/dough-800.jpg 800w, /img/dough-1600.jpg 1600w"
       sizes="(min-width: 55rem) 50vw, 100vw"
       alt="Two hands knead dough on a wooden table"
       width="800" height="600" fetchpriority="high">
</section>

<section aria-labelledby="dates">
  <h2 id="dates">Dates</h2>
  <ul class="cards">
    <li class="card">
      <h3><time datetime="2027-03-06">Saturday, 6 March</time></h3>
      <p>9:00 to 16:00, 4 places left</p>
      <p class="card__price">85 euros</p>
    </li>
    <li class="card card--full">
      <h3><time datetime="2027-03-13">Saturday, 13 March</time></h3>
      <p>9:00 to 16:00, <strong>fully booked</strong></p>
      <p class="card__price">85 euros</p>
    </li>
  </ul>
</section>
```

Look at the decisions. "Book a place" leads to another part of the page, so it is a link, even if it will look like a button. The dates are a list, so a screen reader says how many there are. The state "fully booked" is written as text and not only shown by a color. The photo has a size, an `alt`, and high priority, because it is the largest element at the top.

### Timetable, questions and form

```html
<section aria-labelledby="day">
  <h2 id="day">The day</h2>
  <table>
    <caption>Timetable</caption>
    <thead>
      <tr><th scope="col">Time</th><th scope="col">What we do</th></tr>
    </thead>
    <tbody>
      <tr><th scope="row">9:00</th><td>Prepare the dough</td></tr>
      <tr><th scope="row">12:30</th><td>Lunch together</td></tr>
      <tr><th scope="row">14:00</th><td>Shape and bake</td></tr>
    </tbody>
  </table>
</section>

<section aria-labelledby="questions">
  <h2 id="questions">Questions</h2>
  <details>
    <summary>What should I bring?</summary>
    <p>An apron and a box for your bread.</p>
  </details>
</section>

<section aria-labelledby="booking">
  <h2 id="booking">Booking</h2>
  <form class="form" action="/bookings" method="post">
    <p class="field">
      <label for="date">Date</label>
      <select id="date" name="date" required>
        <option value="">Please choose</option>
        <option value="2027-03-06">6 March</option>
      </select>
    </p>
    <p class="field">
      <label for="name">Full name</label>
      <input id="name" name="name" autocomplete="name" required>
    </p>
    <p class="field">
      <label for="email">Email address</label>
      <input id="email" name="email" type="email" autocomplete="email" required
             aria-describedby="email-hint">
      <span class="hint" id="email-hint">For the confirmation only.</span>
    </p>
    <button class="button" type="submit">Book for 85 euros</button>
  </form>
</section>
```

Check the small things in this part. Each section gets its name from its heading through `aria-labelledby`, so it appears in the list of landmarks. The times are header cells of their rows. The first option of the select has an empty value, so `required` works: the visitor must choose a date on purpose, and a wrong one is not sent by accident. The hint is connected with the field by `aria-describedby`. A `<p>` around each field keeps label and field together, even without CSS. And the button names the price, so nobody is surprised.

### Check before you write CSS

Open the page as it is. It looks plain, but it must already work: the links jump, the boxes open, the form refuses to send an empty name. Read it from top to bottom. If the order makes sense now, it will make sense in a screen reader. Run a validator too, since errors are cheap to correct at this point.

### Exercise

A customer wants the number of free places to be shown as a bar, too. Write the HTML for "4 of 10 places left", with the text and a suitable element.

### Solution

```html
<p>
  <label for="places-1">4 of 10 places left</label>
  <meter id="places-1" min="0" max="10" low="3" value="4">4 of 10</meter>
</p>
```

`<meter>` shows a value in a known range, and that fits here. `<progress>` would mean that a task moves forward. With `low="3"`, the browser may use another color when few places are left. The text beside it gives the same information in words.

### Key points

- Order the content by importance first. This becomes the order of the HTML.
- Choose links for places and buttons for actions, whatever they look like.
- Write states as text, not only as a color.
- The page must work and read well before the first line of CSS.

### Questions

Question: Why do you begin with HTML and not with the design?
Answer: The HTML holds the content, its order and its meaning. If it works without CSS, it works for screen readers, search engines and slow connections. The design can then change without touching the structure.

Question: Why is a list a good choice for a group of cards?
Answer: The cards are entries of the same kind. A screen reader announces the number of entries and lets the user skip the list. Each card can still have its own heading.

Question: Should a call-to-action that jumps to the form be a link or a button?
Answer: A link, because it leads to another place on the page. It may have the look of a button by a class. A real button would need a script and would be announced as an action.

## Project step 2: base styles, header and cards
Now the page gets its look. You go from general to special: values, elements, layout, components. After each part, look at the page in a narrow and in a wide window.

### Values and base

```css
@layer base, layout, components, utilities;

@layer base {
  :root {
    color-scheme: light dark;
    --page: light-dark(#fffdf9, #1b1815);
    --surface: light-dark(#f6efe4, #28231e);
    --text: light-dark(#2a2320, #efe8df);
    --muted: light-dark(#665a52, #b9aea3);
    --accent: light-dark(#8a4b14, #f0b676);
    --on-accent: light-dark(#ffffff, #2a1a08);
    --line: light-dark(#dccfbd, #453d35);
    --radius: 12px;
  }
  *, *::before, *::after { box-sizing: border-box; }
  html { scroll-padding-top: 5rem; }
  body {
    margin: 0;
    font-family: system-ui, sans-serif;
    line-height: 1.6;
    color: var(--text);
    background: var(--page);
  }
  h1, h2, h3 { line-height: 1.2; text-wrap: balance; margin-block: 0 0.5em; }
  h1 { font-size: clamp(2rem, 1.4rem + 3vw, 3.5rem); }
  h2 { font-size: clamp(1.5rem, 1.2rem + 1.5vw, 2.25rem); }
  p { margin-block: 0 1em; max-width: 65ch; }
  img { display: block; max-width: 100%; height: auto; }
  a { color: var(--accent); }
  :focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
}
```

The first line fixes the order of the layers for the whole file. From now on, a class in `components` wins against the element rules in `base`, and you never need a strong selector.

The colors have names by role, and `light-dark()` gives both modes at once. For each background color there is a color for the text on it, such as `--accent` and `--on-accent`. If someone changes the accent color later, they see at once that the second value must fit too. `scroll-padding-top` keeps headings out from under the sticky header when a link in the menu jumps to them. The sizes of the headings grow with the window but stay within limits.

### The layout of the page

```css
@layer layout {
  main > *,
  .site-header,
  .site-footer {
    padding-inline: max(1rem, (100% - 70rem) / 2);
  }
  main > * { padding-block: clamp(2rem, 5vw, 4rem); }
  main > :nth-child(even) { background: var(--surface); }

  .site-header {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 2rem;
    padding-block: 0.75rem;
    background: var(--page);
    border-block-end: 1px solid var(--line);
  }
  .menu {
    display: flex;
    gap: 1.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .site-header nav { margin-inline-start: auto; }

  .intro {
    display: grid;
    gap: 2rem;
    align-items: center;
  }
  @media (min-width: 55rem) {
    .intro { grid-template-columns: 1fr 1fr; }
  }
}
```

The first rule deserves a second look. The sections should have a background over the **full** width, but their content should be at most 70rem wide. Work it out for a window of 100rem: (100 - 70) / 2 = 15, so the padding is 15rem on each side, and 70rem remain. In a narrow window the result is negative, and `max()` takes 1rem. So you need no additional wrapper element.

The header wraps when the space is not enough, and the menu then moves to a second line. For three links this is a good solution, and no menu button is needed.

On a window narrower than 55rem, the introduction has one column: first the text, then the photo. This follows the order in the HTML, so nothing had to be moved. The breakpoint is not the width of any device. It is the point at which headline and photo have enough room beside each other.

### Buttons

```css
@layer components {
  .button {
    display: inline-block;
    padding: 0.75em 1.5em;
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    color: var(--on-accent);
    background: var(--accent);
    text-decoration: none;
    cursor: pointer;
  }
  .button:hover {
    background: color-mix(in oklab, var(--accent), black 12%);
  }
}
```

`.button` works on a link and on a real button, because it removes the border and takes over the font. The padding is given in `em`, so a button with larger text gets more room by itself. The hover color is calculated from the accent color, so it fits in both modes and needs no name of its own.

### Cards and photo

```css
@layer components {
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
    gap: 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .card {
    display: flex;
    flex-direction: column;
    padding: 1.25rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--page);
  }
  .card__price {
    margin-block: auto 0;
    font-size: 1.25rem;
    font-weight: 700;
  }
  .card--full {
    color: var(--muted);
    border-style: dashed;
  }
  .intro__photo {
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: var(--radius);
  }
}
```

The grid makes as many columns as fit, each at least 16rem wide. With two dates you see two wide cards, and with six you see several rows. The price has an `auto` margin at the top, so all prices stand at the bottom of their cards, even if one card has more text. A fully booked card differs by its color and by its dashed line, and by the words.

### What did not need a rule

There is one media query so far. The cards wrap by the grid, the header by flexbox, the sizes by `clamp()`. The dark mode needs no further rule. If you find yourself writing many exceptions, look for a more flexible base.

### Exercise

The footer should stick to the bottom of the window on short pages, and in the cards the date should be colored in the accent color, except in fully booked cards. Write both rules.

### Solution

```css
@layer layout {
  body {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
  }
  main {
    flex: 1;
  }
}
@layer components {
  .card:not(.card--full) time { color: var(--accent); }
}
```

`main` takes the free height and pushes the footer down. A grid with the rows `auto 1fr auto` looks the same, but it would break the sticky header. A grid item can stick only within its own grid area, and the area of the header is just as high as the header itself. In a flex container, it sticks within the whole body.

### Key points

- Build in the order values, elements, layout, components, each in its layer.
- `padding-inline: max(1rem, (100% - 70rem) / 2)` limits the content and leaves the background full.
- Let grid, flexbox and `clamp()` adapt before you write a media query.
- A sticky header needs `scroll-padding-top` on `html`.

### Questions

Question: How do you give a section a full-width background while its content stays at most 70rem wide?
Answer: With a padding that grows: padding-inline: max(1rem, (100% - 70rem) / 2). On wide windows it takes the space beyond 70rem, and on small ones it stays at 1rem. An inner wrapper with max-width and auto margins is the classic alternative.

Question: The anchor link jumps to a heading, but the sticky header covers it. How do you fix it?
Answer: Set scroll-padding-top on the html element to the height of the header, or scroll-margin-top on the headings. The browser then stops earlier.

Question: How do you keep the prices of all cards on one line at the bottom?
Answer: The grid stretches the cards to the same height. Each card is a flex column, and the price has margin-top: auto, which takes the free space above it.

## Project step 3: form, motion and final checks
The page looks good. What is left separates a draft from a finished product: the form with its states, the small movements, and a list of checks that you go through before every release.

### Form, table and questions

```css
@layer components {
  .form {
    display: grid;
    gap: 1.25rem;
    max-width: 30rem;
  }
  .field {
    display: grid;
    gap: 0.375rem;
    margin: 0;
  }
  .field label { font-weight: 600; }
  .field :is(input, select) {
    font: inherit;
    padding: 0.625rem 0.75rem;
    color: inherit;
    background: var(--page);
    border: 1px solid var(--muted);
    border-radius: 8px;
  }
  .field :user-invalid { border: 2px solid light-dark(#b3261e, #ffb4ab); }
  .hint { color: var(--muted); font-size: 0.875rem; }
  .form .button { justify-self: start; }

  table { border-collapse: collapse; width: 100%; max-width: 40rem; }
  caption { text-align: start; color: var(--muted); }
  th, td {
    padding: 0.625rem 0.75rem;
    text-align: start;
    border-block-end: 1px solid var(--line);
  }

  details { border-block-end: 1px solid var(--line); padding-block: 0.75rem; }
  summary { cursor: pointer; font-weight: 600; }
}
```

The border of the fields uses the darker `--muted` and not the pale `--line`, because the edge of a field needs a contrast of 3 to 1. `font: inherit` also prevents a well-known effect on iPhones: they zoom in when a field with letters smaller than 16 pixels gets the focus.

Label, field and hint stand below each other in a small grid with a small gap, and the fields have a larger gap between them. This nearness shows what belongs together, without any lines. One column is also the easiest form to fill in: the eye moves only down, and nothing has to change for a phone.

`:user-invalid` colors a field only after the visitor has worked with it. The thicker border is a second sign for people who cannot see the red. The browser adds its own message in words.

### Helpers

```css
@layer utilities {
  .skip-link {
    position: absolute;
    inset-inline-start: 1rem;
    top: 0.5rem;
    z-index: 20;
    padding: 0.5rem 1rem;
    background: var(--page);
    transform: translateY(-200%);
  }
  .skip-link:focus {
    transform: none;
  }
}
```

The link lies above the upper edge of the window until it gets the focus. `display: none` would not work, because then it could not receive the focus at all.

### A little motion

```css
@layer base {
  @media (prefers-reduced-motion: no-preference) {
    html { scroll-behavior: smooth; }
    .button { transition: background-color 150ms ease-out; }
    .card { transition: translate 150ms ease-out; }
    .card:not(.card--full):hover { translate: 0 -2px; }
  }
}
```

The card moves by two pixels and the button changes its color. That is enough to say "this reacts". `translate` moves the card without a new layout. All motion stands inside the query, so people who asked for less get none. This is safer than switching it off afterwards.

### After sending

Without JavaScript, the form goes to the server, which answers with a page. With a few lines it can stay on the page:

```javascript
const form = document.querySelector(".form");
const status = document.querySelector("#form-status");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  status.textContent = "Sending your booking...";
  try {
    const response = await fetch(form.action, {
      method: "POST",
      body: new FormData(form),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    form.reset();
    status.textContent = "Thank you. We have sent you an email.";
  } catch {
    status.textContent = "That did not work. Please try again.";
  } finally {
    button.disabled = false;
  }
});
```

`#form-status` is a `<p role="status" id="form-status"></p>` below the button, which is in the HTML from the start, so screen readers announce the changes. The event `submit` comes only if the browser's checks were passed. After an error, the typed values stay in the form.

### The checklist

| Check | How |
|---|---|
| valid HTML | validator |
| keyboard | Tab through everything, see the focus, open the boxes |
| headings | one `h1`, then `h2`, then `h3` |
| zoom | 200 and 400 percent, no sideways scrolling |
| narrow | 320 pixels wide |
| long content | a very long name, a card with three lines |
| dark mode | contrast of text, borders and focus |
| no image | block the photo, is the `alt` useful? |
| speed | Lighthouse with a slow phone, LCP and CLS |
| print | the timetable on paper |
| without CSS | order and content still make sense |

Do this list with real content. Most bugs are found by the second and the sixth line.

### What you could add

A map in an `<iframe>` with `loading="lazy"`, Open Graph tags for messages in chats, a page for the confirmation, a second language with `hreflang`, and automatic screenshots that are compared after each change.

### Exercise

During the check you find: at 400 percent zoom, the sticky header covers a third of the window. Correct it with CSS alone.

### Solution

```css
@media (max-height: 30rem) {
  .site-header { position: static; }
}
```

At this zoom, a window has very few CSS pixels in height, just as a phone held sideways. A query on the height finds both cases. The header then scrolls away with the page. People often forget to test the height, because all think only of the width.

### Key points

- Fields need a visible border, a readable size and states that do not rely on color alone.
- Hide a skip link by moving it, not with `display: none`.
- Put motion inside `prefers-reduced-motion: no-preference`.
- A form works without JavaScript first. The script makes it more comfortable.
- Go through a fixed checklist with real content before each release.

### Questions

Question: What do you check before you release a page?
Answer: Valid HTML, use with the keyboard and a visible focus, the heading order, zoom up to 400 percent, narrow windows, long content, contrast in light and dark mode, the loading speed on a slow phone, and whether the page still works when images or scripts are missing.

Question: Why is a skip link not hidden with display: none?
Answer: Elements with display: none cannot receive the focus, so a keyboard user would never reach it. It is moved out of the visible area and comes back when it has the focus.

Question: What does progressive enhancement mean in this form?
Answer: The form works with plain HTML: it has an action, a method and the browser's validation. JavaScript then improves it by sending in the background and showing a message. If the script fails to load, booking is still possible.
