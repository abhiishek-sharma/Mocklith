---
title: First pages with HTML
level: basic
---

## Your first page and how a browser reads it
Every web page starts as a text file. **HTML**, the HyperText Markup Language, says what each part of the text is: a heading, a paragraph, a link, an image. **CSS** says how it looks. JavaScript says how it behaves. This course teaches the first two. HTML comes first, because CSS and JavaScript have nothing to work on without it.

### Elements, tags and attributes

HTML marks a piece of content with **tags**. An opening tag, the content and a closing tag together are an **element**.

```html
<p class="intro">Welcome to the <em>tea shop</em>.</p>
```

- `<p>` opens a paragraph, and `</p>` closes it. The slash marks the closing tag.
- `<em>` lies inside the paragraph. This is **nesting**. Elements must be closed in the reverse order, so `<p><em>text</p></em>` is wrong.
- `class="intro"` is an **attribute**. It gives the element further information as a name and a value. Put the value in double quotes.

Some elements have no content and no closing tag, such as `<img>`, `<br>` and `<input>`. They are called **void elements**. Some attributes need no value, such as `disabled`. If the name is there, it is on. Writing `disabled="false"` still switches it on.

### A complete page

Create a file named `index.html` with this content and open it in a browser.

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Tea shop: opening hours</title>
  </head>
  <body>
    <h1>Opening hours</h1>
    <p>We are open from Monday to Friday, 9 to 18.</p>
    <!-- This is a comment. The browser does not show it. -->
  </body>
</html>
```

- `<!DOCTYPE html>` tells the browser to follow the modern rules. Without it, the browser uses **quirks mode**, which copies the mistakes of browsers from the 1990s, and sizes come out wrong.
- `<html lang="en">` is the root, and it names the language. A screen reader needs this for the right pronunciation, and the browser needs it for hyphens and translation.
- `<head>` holds information **about** the page. The visitor does not see it on the page.
- `<meta charset="utf-8">` says how letters are stored. Without it, letters with accents may turn into strange signs.
- The `viewport` line makes phones use their real width. Without it, a phone draws a page of about 980 pixels and shrinks it.
- `<title>` is the text in the browser tab, in bookmarks and in search results.
- `<body>` holds everything that is visible.

### From text to a tree

The browser reads the file from top to bottom and builds a tree of objects, the **DOM**, which means Document Object Model. Each element is a node with a parent and children.

```text
html
  head
    meta, meta, title
  body
    h1  "Opening hours"
    p   "We are open from Monday to Friday, 9 to 18."
```

CSS rules pick nodes of this tree, and JavaScript changes it. You can see it in the **developer tools**: press F12, or right-click on the page and choose Inspect. What you see there is the tree as it is now. The original text of the file is under "View page source".

### Spaces and broken HTML

Several spaces and line breaks in the text count as **one** space. So you can indent your file as you like. For a line break use `<br>`, and for the distance between paragraphs use CSS.

HTML never shows an error message. The browser repairs what it finds: it closes a forgotten `<p>` when the next one starts, and it moves elements that stand in a forbidden place. The result may look right and still have a tree that you did not expect. A `<div>` inside a `<p>`, for example, ends the paragraph early, because a paragraph can contain only text and inline elements. When a page behaves strangely, check the file with an HTML validator and compare the tree in the developer tools with your file.

### Files and folders

The page at the address of a folder is `index.html` by custom. Use lower case letters, digits and hyphens in file names. Many servers treat `Photo.JPG` and `photo.jpg` as two different files, although your computer may not.

### Exercise

Write a complete page with the title "Ana Silva: baker". The body has a heading with the name, and a paragraph that says "I bake bread in Lisbon." The word "bread" is emphasized.

### Solution

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Ana Silva: baker</title>
  </head>
  <body>
    <h1>Ana Silva</h1>
    <p>I bake <em>bread</em> in Lisbon.</p>
  </body>
</html>
```

The title describes the page for tabs and search results, so it holds more than the heading. The first lines are the same on every page, so keep them as a template.

### Key points

- An element is an opening tag, content and a closing tag. Attributes stand in the opening tag.
- Start every page with `<!DOCTYPE html>`, a language, the charset, the viewport line and a title.
- The browser turns the text into a tree, the DOM, and repairs mistakes without a message.
- Many spaces count as one. Distances belong in CSS.

### Questions

Question: What does the doctype do?
Answer: It tells the browser to use standards mode. Without it, the browser falls back to quirks mode, which imitates very old browsers, so box sizes and other rules differ. It is not an HTML element.

Question: What happens when a browser meets invalid HTML?
Answer: It shows no error. The parser follows fixed rules to repair it, for example by closing elements or moving them. The page may look fine, but the tree can differ from the file, which causes confusing CSS and script problems.

Question: What is the difference between View source and the elements panel?
Answer: View source shows the text that the server sent. The elements panel shows the present DOM, after the browser's repairs and after changes by JavaScript.

Question: Why is the viewport meta tag needed?
Answer: Without it, phones lay the page out at about 980 pixels and scale it down, so text is tiny and media queries for small screens do not match. The tag sets the layout width to the width of the device.

## Text: headings, paragraphs and lists
Most of the web is text. If you mark it up by its meaning, a search engine finds the topic, a screen reader can jump through the page, and your CSS stays simple. The rule for this whole lesson is: choose an element for what the text **is**, never for how it looks by default.

### Headings

There are six levels, `<h1>` to `<h6>`. They form an outline, like the table of contents of a book.

```html
<h1>Tea guide</h1>
<h2>Green tea</h2>
<h3>Water temperature</h3>
<h3>Brewing time</h3>
<h2>Black tea</h2>
```

Use one `<h1>` for the topic of the page. Do not skip a level on the way down, so no `<h4>` directly after an `<h2>`. If the text of an `<h2>` is too large for you, change it in CSS. People who use screen readers often call up the list of headings first, and with a wrong order the list makes no sense.

### Paragraphs and breaks

`<p>` is a paragraph. `<br>` breaks a line where the break belongs to the content, as in an address or a poem. Do not use `<br><br>` for distance. `<hr>` marks a change of topic and is drawn as a line.

### Words inside a line

| Element | Meaning | Looks by default |
|---|---|---|
| `<strong>` | important or urgent | bold |
| `<em>` | stressed when spoken | italic |
| `<b>` | stands out without being more important | bold |
| `<i>` | another voice: a foreign word, a ship's name | italic |
| `<mark>` | relevant for the reader now, such as a search hit | yellow background |
| `<small>` | side notes and legal text | smaller |
| `<del>`, `<ins>` | removed and added text | crossed out, underlined |
| `<code>` | computer code | fixed width letters |
| `<kbd>` | a key or input | fixed width letters |
| `<abbr>` | an abbreviation | often a dotted line, with `title` |
| `<sub>`, `<sup>` | lower and raised, as in H2O | lower, raised |
| `<time>` | a date or time that programs can read | no change |

If you only want bold letters without a meaning, use a `<span>` with a class and CSS. A `<span>` is a neutral piece inside a line, and a `<div>` is a neutral block.

```html
<p>
  <strong>Warning:</strong> the cup is hot. Wait until
  <time datetime="2026-05-04T15:30">half past three</time>,
  or press <kbd>Esc</kbd> to cancel.
</p>
```

The reader sees "half past three", and a program reads the exact value in `datetime`.

### Lists

- `<ul>` is an **unordered** list, where the order does not matter: ingredients, menu entries.
- `<ol>` is an **ordered** list: steps, a ranking. `start` and `reversed` change the numbers.
- `<dl>` is a **description** list with terms `<dt>` and descriptions `<dd>`: a glossary, or facts such as "Weight" and "200 g".

```html
<ol>
  <li>Boil the water.</li>
  <li>Prepare the pot:
    <ul>
      <li>warm it</li>
      <li>add two spoons of tea</li>
    </ul>
  </li>
</ol>

<dl>
  <dt>Origin</dt>
  <dd>Nepal</dd>
  <dt>Caffeine</dt>
  <dd>medium</dd>
</dl>
```

Only `<li>` may stand directly in `<ul>` and `<ol>`. An inner list goes **inside** the `<li>` that it belongs to, and not between two of them. A screen reader says "list with 2 items", so the listener knows what comes. If you remove the bullets with CSS, the element is still the right one.

### Quotes and code blocks

`<blockquote>` holds a longer quote as its own block, and `<q>` is a short one in a sentence, with quotation marks from the browser. `<pre>` keeps all spaces and line breaks. For a code block, combine it: `<pre><code>...</code></pre>`.

### Characters with a special meaning

`<` starts a tag, and `&` starts a **character reference**. To show them as text, write `&lt;` and `&amp;`. The other useful ones are `&gt;` for the greater-than sign, `&quot;` inside attribute values, `&copy;` for the copyright sign, and `&nbsp;` for a space at which the line cannot break, as in `10&nbsp;kg`. All other letters and signs you can type directly, because the file is saved as UTF-8.

> If you put text from users into a page, `<` must become `&lt;`. Otherwise their text can contain a `<script>`. Template systems do this for you, as long as you do not switch it off.

### Exercise

Correct this piece. It is a heading, a hint and two steps.

```html
<h4>How to order</h4>
<b>Please read:</b> orders close at 17.<br><br>
1. Choose a tea<br>
2. Pay < 50 euros by card
```

### Solution

```html
<h2>How to order</h2>
<p><strong>Please read:</strong> orders close at 17.</p>
<ol>
  <li>Choose a tea</li>
  <li>Pay &lt; 50 euros by card</li>
</ol>
```

The level follows the outline, assuming that an `<h1>` comes before. The hint is important, so it is `<strong>`, and it stands in a paragraph instead of two breaks. The numbers come from the list, so a new step needs no new counting. The `<` sign is written as a reference.

### Key points

- Headings make an outline. Pick the level for the structure and the size in CSS.
- `<strong>` and `<em>` have a meaning, and `<span>` has none.
- Use `<ul>`, `<ol>` and `<dl>` for lists, and put an inner list inside its `<li>`.
- Write `&lt;` and `&amp;` for the two characters that HTML uses itself.

### Questions

Question: What is the difference between strong and b, and between em and i?
Answer: strong marks importance and em marks stress, so they carry meaning. b and i only set text apart without more importance, such as a keyword or a foreign term. All four have a default look, but the look should not decide which one you use.

Question: Why should you not choose a heading level by its size?
Answer: The levels describe the structure. Screen reader users move through the page by headings, and search engines use them to understand the content. The size is a matter of CSS.

Question: Where does a nested list go in the HTML?
Answer: Inside the li element of the outer list to which it belongs. Directly inside ul or ol only li elements are allowed.

Question: What do you use a description list for?
Answer: For pairs of names and values, such as a glossary, the facts about a product or questions with answers. dt holds the name, and dd holds the value, and one name can have several values.

## Links and paths
The link gave the web its name. It is a simple element, and yet links cause many of the errors that visitors meet: pages that cannot be found, buttons that are no buttons, and "click here" texts that say nothing.

### The anchor element

```html
<a href="https://example.com/teas">Our teas</a>
```

`<a>` means **anchor**, and `href` holds the address. An `<a>` without `href` is no link: it cannot be reached with the keyboard.

### How an address is built

```text
https://shop.example.com/teas/green.html?sort=price#reviews
|______||______________||______________||_________||______|
 scheme       host            path         query   fragment
```

The **fragment** never goes to the server. The browser uses it to jump to the element with this `id`.

### Absolute and relative addresses

An **absolute** address has a scheme and a host. A **relative** one is completed with the address of the current page. Assume that the page is `https://example.com/teas/green.html`.

| `href` | Leads to | Rule |
|---|---|---|
| `black.html` | `/teas/black.html` | same folder |
| `./black.html` | `/teas/black.html` | the same, more explicit |
| `../contact.html` | `/contact.html` | one folder up |
| `/img/cup.jpg` | `/img/cup.jpg` | from the root of the site |
| `#reviews` | the same page | jump to `id="reviews"` |
| `?sort=price` | `/teas/green.html?sort=price` | new query |
| `//cdn.example.com/a.css` | `https://cdn.example.com/a.css` | same scheme |

A slash at the start decides more than people expect. `/img/cup.jpg` works from every page of the site, but not when you open the file directly from your disk, because the root is then the root of the disk. Use a small local web server while you develop.

### Jumping within a page

```html
<nav aria-label="On this page">
  <a href="#brewing">Brewing</a>
  <a href="#reviews">Reviews</a>
</nav>

<h2 id="brewing">Brewing</h2>
<h2 id="reviews">Reviews</h2>
```

An `id` must be unique on the page. If a fixed header covers the heading after the jump, the CSS property `scroll-margin-top` on the heading gives it room. `href="#top"` or `href="#"` jumps to the start.

### Good link texts

Screen reader users can call up a list of all links. "Click here" five times tells them nothing. The text should say where the link leads: `Read the <a href="/brewing">brewing guide</a>`. Do not repeat a long address as a text. If a card has a link "Read more" for each article, add the title in a form that only screen readers hear, or make the title itself the link.

A link may contain a whole block, such as a card with an image and a heading. It must not contain another link or a button.

### New tabs, downloads and other schemes

- `target="_blank"` opens a new tab. Use it rarely, since it takes away the back button. If you use it, say so in the text. Current browsers treat such links as if they had `rel="noopener"`, so the new page cannot control the old one. Writing it explicitly does no harm.
- `rel="nofollow"`, or `ugc` for links written by users, tells search engines not to count the link as a recommendation.
- `download` asks the browser to save the file, if it comes from the same origin: `<a href="/menu.pdf" download>Menu (PDF, 200 KB)</a>`.
- `mailto:shop@example.com` opens the mail program, and `tel:+351000000` starts a call on phones.

### Link or button?

This is one of the most frequent interview questions on HTML. **A link goes somewhere. A button does something.** If the address changes, use `<a href>`. If something is saved, opened or deleted on this page, use `<button>`.

```html
<a href="/cart">Go to the cart</a>
<button type="button">Add to the cart</button>
```

The two behave differently. A link can be opened in a new tab, copied and bookmarked, and it reacts to Enter. A button reacts to Enter and Space. An `<a href="#">` with a script imitates a button badly: it jumps to the top, and "open in a new tab" shows the same page again.

### Exercise

A page lies at `/blog/2026/may.html`. Write the relative links to `/blog/2026/june.html`, to `/blog/index.html`, and to the comments section with `id="comments"` in `/blog/2025/may.html`.

### Solution

```html
<a href="june.html">Next month</a>
<a href="../index.html">All articles</a>
<a href="../2025/may.html#comments">Comments of last year</a>
```

Each `..` leaves one folder. For links across a large site, addresses from the root, such as `/blog/index.html`, are easier to read, and they survive when you move the page to another folder.

### Key points

- A relative address is completed from the current page, and one with a leading slash from the root of the site.
- `#id` jumps to an element on the page, and an `id` must be unique.
- The link text says where the link leads.
- Links navigate, and buttons act.

### Questions

Question: When do you use a link and when a button?
Answer: A link leads to another address and can be bookmarked or opened in a new tab. A button triggers an action on the page, such as saving or opening a dialog. Each has the right keyboard behavior and is announced correctly by screen readers.

Question: What is the difference between href="img/a.jpg" and href="/img/a.jpg"?
Answer: The first is relative to the folder of the current page, so it changes with the page. The second starts at the root of the site and means the same file from everywhere.

Question: Why is "click here" a bad link text?
Answer: It says nothing without the sentence around it. Screen reader users often read only a list of links, and search engines use the text to learn about the target. Good texts name the target.

Question: What does rel="noopener" protect against?
Answer: Without it, a page opened with target="_blank" could get a reference to the page that opened it and send that page to another address. Current browsers apply this protection by default for target="_blank".

## Semantic page structure
A page made only of `<div>` elements can look perfect and still be a flat mass for everyone who does not see it. HTML has elements that name the large parts of a page. They are called **semantic** elements, because they carry a meaning.

### The parts of a page

```html
<body>
  <a class="skip-link" href="#content">Skip to content</a>
  <header>
    <a href="/"><img src="/logo.svg" alt="Tea shop, home page"></a>
    <nav aria-label="Main">
      <ul>
        <li><a href="/teas" aria-current="page">Teas</a></li>
        <li><a href="/contact">Contact</a></li>
      </ul>
    </nav>
  </header>

  <main id="content">
    <h1>Our teas</h1>
    <article>
      <h2>Green tea from Nepal</h2>
      <p>Fresh and light.</p>
      <footer>Added on <time datetime="2026-05-04">4 May</time></footer>
    </article>
    <aside aria-labelledby="tips">
      <h2 id="tips">Tips</h2>
      <p>Keep tea away from light.</p>
    </aside>
  </main>

  <footer>
    <p><small>&copy; 2026 Tea shop</small></p>
  </footer>
</body>
```

| Element | Use it for |
|---|---|
| `<header>` | the introduction of the page or of a part |
| `<nav>` | an important group of links |
| `<main>` | the content that is special to this page, once per page |
| `<article>` | something complete in itself: a post, a product, a comment |
| `<section>` | a part with a topic, normally with a heading |
| `<aside>` | side information: tips, related links |
| `<footer>` | the end of the page or of a part: author, date, legal notes |
| `<address>` | contact details of the author of the page or article |
| `<div>` | a group without a meaning, for layout or scripts |

### Who uses this meaning?

- **Screen readers** offer **landmarks**: with one key, the user jumps to the main content or to the navigation. `<main>`, `<nav>`, `<aside>`, and the page's `<header>` and `<footer>` are landmarks.
- **Browsers** have a reader mode that keeps the main text and hides the rest.
- **Search engines** find out what the page is about.
- **Developers** see the structure at once, when they read the file or search in it.

If there are several `<nav>` elements, name each with `aria-label`, such as "Main" and "On this page". Do not add the word "navigation", since the screen reader says it anyway. `aria-current="page"` marks the entry of the present page, and your CSS can use the same attribute for the look.

### Article, section or div?

Ask three questions in this order:

1. Would this part make sense alone, for example in a feed or on another page? Then `<article>`.
2. Is it a part with its own topic, so that a heading fits? Then `<section>`.
3. Do you need it only for CSS or a script? Then `<div>`.

A `<section>` without a name is announced by most screen readers like a `<div>`. It becomes a landmark when it has one, for example with `aria-labelledby` and the `id` of its heading. A `<div>` is not bad. It is the honest element for "no meaning".

### The skip link

The first link in the example jumps over the menu. For someone who uses only the keyboard, 30 menu entries before the content are tiring on every page. The link is usually placed outside the screen with CSS and appears when it receives the focus.

### Headings inside parts

There was once a plan that each `<section>` starts its own outline, so that an `<h1>` could be used everywhere. No browser ever built this. So set the levels yourself: `<h1>` for the page, `<h2>` for its parts, `<h3>` below that.

### Common mistakes

- `<div class="button">` instead of `<button>`, and `<div class="nav">` instead of `<nav>`.
- Several visible `<main>` elements on one page.
- `<section>` around everything, only because it sounds better than `<div>`.
- Adding a role that the element has already, such as `<nav role="navigation">`.
- An order in the file that makes no sense without CSS. Switch the CSS off once. The page should still read well from top to bottom.

### Exercise

Give this blog post the right elements. The author's box is side information.

```html
<div class="post">
  <div class="big">Baking with rye</div>
  <div>4 May 2026 by Ana</div>
  <div>Rye needs more water than wheat.</div>
  <div class="box">Ana has baked since 2010.</div>
</div>
```

### Solution

```html
<article>
  <header>
    <h1>Baking with rye</h1>
    <p><time datetime="2026-05-04">4 May 2026</time> by Ana</p>
  </header>
  <p>Rye needs more water than wheat.</p>
  <aside aria-label="About the author">
    <p>Ana has baked since 2010.</p>
  </aside>
</article>
```

The post makes sense alone, so it is an `<article>`. On its own page the title is the `<h1>`. In a list of posts it would be an `<h2>`, below the title of the list.

### Key points

- Use `<header>`, `<nav>`, `<main>`, `<article>`, `<section>`, `<aside>` and `<footer>` for the parts of a page, and `<div>` for groups without a meaning.
- Landmarks let screen reader users jump. Name them when there are several of one kind.
- `<article>` is complete in itself. `<section>` is a part with a heading.
- Set the heading levels yourself, and offer a skip link.

### Questions

Question: What is semantic HTML, and why does it matter?
Answer: Choosing elements by meaning, such as nav, main and button, instead of div for everything. Assistive technology, search engines and browser features use this meaning, and many elements bring keyboard behavior for free. The code is also easier to read.

Question: What is the difference between article and section?
Answer: An article is complete in itself and would make sense on another page, such as a post, a comment or a product. A section is a thematic part of a larger whole and normally has a heading.

Question: Is it wrong to use div?
Answer: No. A div is right for a group that exists only for layout or scripts. It is wrong where an element with a fitting meaning exists, for example for a button or the navigation.

Question: What are landmarks, and which elements create them?
Answer: They are named regions that screen reader users can jump to. main, nav, aside, and the header and footer of the page create them, and a section does so when it has an accessible name.
