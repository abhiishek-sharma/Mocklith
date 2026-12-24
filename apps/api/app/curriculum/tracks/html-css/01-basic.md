---
title: The basics
level: basic
---

## Elements carry meaning
HTML describes what each part of a page is, and CSS describes how it looks. Choose an element for its meaning: `nav` for main links, `main` for the main content, `h1` to `h6` for headings, `button` for an action and `a` for a link. Browsers, search engines and screen readers use that meaning. A screen reader user can jump from heading to heading or go straight to `main`. A page made only of `div` elements can look the same but gives none of this. The common trap is picking a heading level for its size. Pick the level that fits the outline, then set the size in CSS.

```html
<header>
  <nav aria-label="Main">
    <a href="/">Home</a>
    <a href="/orders">Orders</a>
  </nav>
</header>
<main>
  <h1>Your orders</h1>
  <article>
    <h2>Order 1042</h2>
    <button type="button">Cancel order</button>
  </article>
</main>
```

### Key points

- People who use screen readers or a keyboard notice, and so do search engines.

### Questions

Question: Two pages look identical, but one uses only div elements. Who notices the difference, and why?
Answer: People who use screen readers or a keyboard notice, and so do search engines. Semantic elements tell them what each part is and give built-in behavior, such as jumping between headings and pressing a button with a key, while a div says nothing.

## The box model
Every element is drawn as a box. From the inside out it has content, padding, a border and a margin. By default `width` sets only the content, so padding and border are added on top. A box with a width of 200px, 20px of padding and a 2px border takes up 244px. With `box-sizing: border-box`, the width includes the padding and the border, which makes layouts much easier to plan. One surprise is margin collapse. In normal block layout, the bottom margin of one block and the top margin of the next join into one margin of the larger size. This does not happen between flex or grid items.

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}

.card {
  width: 200px;
  padding: 20px;
  border: 2px solid #ccc;
  margin-block: 16px;
}
```

### Key points

- By default it is 244px wide, because padding and border are added to the content width.

### Questions

Question: A box has width 200px, 20px of padding and a 2px border on each side. How wide is it by default, and what changes with border-box?
Answer: By default it is 244px wide, because padding and border are added to the content width. With box-sizing: border-box it is 200px in total, and the content area shrinks to make room.

## How the cascade picks a winner
When several rules set the same property on one element, the browser must pick one. For normal rules in your own style sheets, it compares specificity first. An id beats any number of classes, a class beats any number of element names, and an inline `style` attribute beats them all. If the specificity is equal, the later rule wins. `!important` jumps ahead of normal rules, so it often starts a fight in which every fix needs another one. Keep selectors short, mostly one class, and overriding stays easy. Some properties, such as `color`, also pass from parent to child, but any rule that targets the child directly beats an inherited value.

```css
p { color: black; }
.note { color: green; }
#intro { color: blue; }
.note { color: red; }

/* <p class="note"> is red: same specificity, later rule wins.
   <p class="note" id="intro"> is blue: an id beats a class. */
```

### Key points

- Check the specificity of the rule that wins.

### Questions

Question: You added a rule at the end of the file, but the old color still shows. What do you check?
Answer: Check the specificity of the rule that wins. A later rule wins only when the specificity is equal, so an older rule with an id, more classes, an inline style or !important still beats it.

## Labels make forms usable
Each form field needs a label that belongs to it. Connect them by giving the input an `id` and the label a matching `for`. A screen reader then says the label when the field gets focus, and a click on the label moves into the field. A placeholder is not a label, because it disappears as soon as the user types. Use the right `type` and `autocomplete` as well, so phones show a fitting keyboard and browsers can fill in the value. Link help or error text with `aria-describedby`, and do not show an error by color alone, because some people cannot see the difference.

```html
<form action="/signup" method="post">
  <label for="email">Email address</label>
  <input id="email" name="email" type="email"
         autocomplete="email" required aria-describedby="email-help">
  <p id="email-help">We send the receipt to this address.</p>
  <button type="submit">Continue</button>
</form>
```

### Key points

- The placeholder disappears when the user types, so they can no longer check what the field is for.

### Questions

Question: Why is a placeholder a poor replacement for a label?
Answer: The placeholder disappears when the user types, so they can no longer check what the field is for. A real label stays visible, is read out with the field and gives a larger area to click.
