---
title: Accessibility and interactive elements
level: intermediate
---

## Keyboard, focus and screen readers
Some of your visitors cannot see the page, some cannot hold a mouse, some have a broken arm this month or sit in bright sun. **Accessibility** means that they can all use it. In many countries it is required by law for shops and public services. The short form **a11y** stands for the word: an a, eleven letters, a y.

### How people use a page

- With a **screen reader**: a program that reads the page aloud or shows it on a Braille line. Its users jump by headings, landmarks, links and form fields.
- With the **keyboard** only: Tab moves forward, Shift and Tab back, Enter and Space press, arrow keys move within a group, Escape closes.
- With **large text** or a zoom of 200 to 400 percent.
- With **voice control**: "click Add to cart". This works only if the visible text and the name in the code agree.

You help all of these at once by using the right elements. A `<button>` can be focused, reacts to two keys, is announced as "button", and works in high contrast mode. A `<div>` with a click handler has nothing of that.

### The accessibility tree

From the DOM, the browser builds a second tree for assistive programs. Each useful element has:

- a **role**: what is it? Button, link, heading.
- a **name**: which one? "Close", "Email address".
- a **state**: checked, expanded, disabled.

In the developer tools you find it in the Accessibility panel. If the name there is empty or wrong, a screen reader user has a problem.

Where does the name come from? For a button or link, from its content. For a field, from its label. For an image, from `alt`. `aria-label` and `aria-labelledby` override all of these.

### Focus

The **focus** marks the element that receives the keys. Links with `href`, buttons and form fields can have it. The order is that of the HTML. `tabindex` changes that:

| Value | Meaning |
|---|---|
| `tabindex="0"` | can be reached with Tab, at its place in the order |
| `tabindex="-1"` | cannot be reached with Tab, but a script can set the focus |
| `tabindex="1"` or more | jumps before everything else. Never use it |

The focus must be **visible**. The rule from an earlier lesson, `:focus-visible` with an outline of good contrast, belongs in every project. And it must not disappear behind a sticky header. `scroll-padding-top` on `html` keeps room for one.

When the page changes, think about where the focus goes:

- A dialog opens: into the dialog. It closes: back to the button that opened it.
- An entry is deleted: to the next entry or to the heading of the list, because the button that was pressed is gone.
- A new view in an app without a page load: to the heading of the new view.

### Messages that appear

Text that a script inserts is not announced by itself. A **live region** does this:

```html
<p role="status" id="cart-status"></p>
<p role="alert" id="error"></p>
```

```javascript
document.getElementById("cart-status").textContent = "Tea added to the cart";
```

`status` is announced when the user has a pause, `alert` at once, interrupting everything. The region should be in the page from the start, and empty. If you insert it together with its text, some screen readers miss it.

### Testing

Automatic tools, such as the one in Lighthouse or axe, find missing names, weak contrast and wrong attributes. They find only a part of the problems, so also do this:

1. Put the mouse away. Can you reach and use everything with the keyboard, in a sensible order, and see where you are?
2. Zoom to 200 and 400 percent.
3. Turn on a screen reader and walk through the most important way, for example an order. VoiceOver is part of macOS and iOS, TalkBack of Android, and NVDA is free for Windows.
4. Look at the list of headings.

The standard is called **WCAG**, with the levels A, AA and AAA. AA is the usual goal. Its four principles are: the content is perceivable, operable, understandable and robust.

### Exercise

A page has this "button". List what is missing compared with a real one, and write the correct version.

```html
<div class="btn" onclick="save()"><img src="/img/disk.svg"></div>
```

### Solution

It cannot be focused, does not react to Enter and Space, has no role, and no name, because the image has no `alt`. It cannot be disabled, and it is not visible as a control in high contrast mode.

```html
<button type="button" class="btn" aria-label="Save">
  <img src="/img/disk.svg" alt="" width="24" height="24">
</button>
```

With `tabindex`, `role` and key handlers one could rebuild all this, in some 20 lines. The element gives it for free, and correctly.

### Key points

- The right HTML element brings role, name, focus and keys.
- Everything must work with the keyboard, in the order of the HTML, with a visible focus.
- Use only `tabindex` 0 and -1.
- After a change, move the focus to a useful place, and announce messages in a live region.
- Tools find only some problems. Test with the keyboard, zoom and a screen reader.

### Questions

Question: Which steps do you take to check a page for accessibility?
Answer: I run an automatic check, then use the page with the keyboard only, zoom to 400 percent, check the contrast and the heading outline, and go through the main tasks with a screen reader. The automatic check alone misses many problems.

Question: What is the difference between tabindex="0" and tabindex="-1"?
Answer: 0 puts the element into the normal Tab order. -1 leaves it out, but a script can focus it, for example the heading of a new view or a dialog. Positive values change the order of the page and should not be used.

Question: Where should the focus be when a modal dialog closes?
Answer: On the element that opened it, so that the keyboard user continues at the same place. If this element no longer exists, choose the next useful one, such as the heading of the list.

Question: A message "Saved" appears, but screen reader users do not notice it. How do you fix it?
Answer: Put it into a live region, such as an element with role="status" that is on the page from the beginning, and change only its text. Then it is announced without moving the focus.

## ARIA and widgets of your own
HTML has no element for tabs, a tree or a menu with suggestions. If you build one, sighted users understand it by its look. For others, you must say it in the code. **ARIA** is a set of attributes for that: roles, states and names.

### The first rule: rather not

The first rule of ARIA says: if there is an HTML element with the meaning you need, use it. ARIA changes only what assistive programs are **told**. It adds no behavior. `<div role="button">` is announced as a button, but it does not react to Enter. That is a promise that is not kept, and it is worse than nothing.

Studies of many pages find again and again that pages with much ARIA have more errors on average than pages without it. So use little, and use it right.

### The attributes you need most

| Attribute | Use |
|---|---|
| `aria-label="Close"` | a name, when there is no visible text |
| `aria-labelledby="id"` | the name is the text of another element |
| `aria-describedby="id"` | additional information, such as a hint or an error |
| `aria-expanded="true"` | the button has opened something |
| `aria-controls="id"` | which element it controls |
| `aria-current="page"` | the present page, step or date in a group |
| `aria-hidden="true"` | hide from screen readers, for decoration |
| `aria-invalid="true"` | the value of the field is wrong |
| `aria-pressed="true"` | a button that can be on or off |
| `aria-selected="true"` | the chosen tab or option |
| `aria-live="polite"` | announce changes, `role="status"` contains it |

Never put `aria-hidden="true"` on something that can receive the focus, or on one of its ancestors. The keyboard would reach a thing that officially does not exist. And `aria-label` works only on elements with a role, such as buttons, links, fields and landmarks, and not reliably on a plain `<span>` or `<p>`.

### Example: a box that opens

This is the simplest pattern, called **disclosure**.

```html
<h3>
  <button type="button" aria-expanded="false" aria-controls="shipping">
    Shipping costs
  </button>
</h3>
<div id="shipping" hidden>
  <p>Free from 40 euros.</p>
</div>
```

```javascript
document.addEventListener("click", (event) => {
  const button = event.target.closest("button[aria-controls]");
  if (!button) return;
  const open = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!open));
  document.getElementById(button.getAttribute("aria-controls")).hidden = open;
});
```

```css
button[aria-expanded]::after { content: " +"; }
button[aria-expanded="true"]::after { content: " -"; }
```

The button is announced as "Shipping costs, button, collapsed". The state stands in **one** place, the attribute. The CSS reads it too, so the sign and the announcement can never differ.

### Example: tabs

Tabs need more. The HTML shows the roles:

```html
<div role="tablist" aria-label="Product">
  <button role="tab" id="tab-1" aria-selected="true"
          aria-controls="panel-1">Description</button>
  <button role="tab" id="tab-2" aria-selected="false"
          aria-controls="panel-2" tabindex="-1">Reviews</button>
</div>
<div role="tabpanel" id="panel-1" aria-labelledby="tab-1" tabindex="0">
  <p>Green tea from Nepal.</p>
</div>
<div role="tabpanel" id="panel-2" aria-labelledby="tab-2" tabindex="0" hidden>
  <p>No reviews yet.</p>
</div>
```

With the role comes an expectation about the keyboard: **one** Tab press reaches the group, the arrow keys move between the tabs, and Home and End go to the edges.

```javascript
const list = document.querySelector('[role="tablist"]');
const tabs = [...list.querySelectorAll('[role="tab"]')];

function select(tab) {
  for (const other of tabs) {
    const chosen = other === tab;
    other.setAttribute("aria-selected", String(chosen));
    other.tabIndex = chosen ? 0 : -1;
    const panel = document.getElementById(other.getAttribute("aria-controls"));
    panel.hidden = !chosen;
  }
  tab.focus();
}
list.addEventListener("click", (event) => {
  const tab = event.target.closest('[role="tab"]');
  if (tab) select(tab);
});
list.addEventListener("keydown", (event) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!step) return;
  const now = tabs.indexOf(document.activeElement);
  select(tabs.at((now + step) % tabs.length));
});
```

Only the chosen tab has `tabindex="0"`. This technique, where the 0 moves with the choice, is called **roving tabindex**. You use it for toolbars and grids as well.

The guide for such patterns is the ARIA Authoring Practices Guide of the W3C. Follow it for each widget, because users have learned these keys from their desktop programs.

### Do you need the widget?

A combobox with suggestions, a date picker, a menu with submenus: each is days of work, until it is right for all browsers and screen readers. First ask if a `<select>`, a `<datalist>`, `<details>` or a simple list of links would do. If not, use a tested library of components without styles, and add your own CSS.

> A navigation on a website is a list of links and not a `role="menu"`. That role is for menus of commands, as in a desktop program, and it makes screen readers expect arrow keys.

### Exercise

Find four mistakes.

```html
<button aria-label="Delete">Remove entry</button>
<a role="button" href="/cart">Go to the cart</a>
<div aria-hidden="true"><button>Help</button></div>
<div role="checkbox" aria-checked="false">I accept</div>
```

### Solution

- The visible text says "Remove entry" and the name "Delete". Voice control users say what they see, and nothing happens. Leave out the `aria-label`.
- It goes to another page, so it is a link. The role is wrong.
- A button that can be focused is hidden from screen readers.
- The checkbox cannot be focused and does not react to Space. Use `<input type="checkbox">` with a label.

### Key points

- Use HTML first. ARIA tells something and adds no behavior.
- A role is a promise: you must build the keyboard behavior and the states.
- Keep the state in the ARIA attribute, and let the CSS read it.
- The visible text must be part of the accessible name.
- Never hide elements that can have the focus with `aria-hidden`.

### Questions

Question: What is the first rule of ARIA?
Answer: Do not use it if an HTML element with the needed meaning and behavior exists. A native button brings focus, keys and states. A role on a div only announces them.

Question: What is the difference between aria-label, aria-labelledby and aria-describedby?
Answer: aria-label gives the name as text. aria-labelledby takes the name from the text of other elements, which is better if a visible text exists. aria-describedby adds a description that is read after the name, such as a hint or an error.

Question: What is a roving tabindex?
Answer: In a group such as tabs, only one element has tabindex="0" and all others have -1. The arrow keys move the focus and the 0. So Tab enters and leaves the group with one press.

Question: Why is role="menu" usually wrong for a site navigation?
Answer: It stands for an application menu with commands, and screen readers then expect arrow keys and other behavior. A site navigation is a nav with a list of links, and buttons with aria-expanded for parts that open.

## Details, dialog and popover
For years, every page needed scripts for boxes that open, for windows and for small menus. Most of them were hard to use with a keyboard. Now HTML has elements for these three jobs. They bring the right behavior with them, and you only style them.

### Details: a box that opens

```html
<details name="faq">
  <summary>How long does delivery take?</summary>
  <p>Three days within the country.</p>
</details>
<details name="faq">
  <summary>Can I return tea?</summary>
  <p>Yes, within 14 days, if it is closed.</p>
</details>
```

`<summary>` is the visible line, and it works like a button. The rest appears when it is opened. The attribute `open` shows it from the start. With the same `name`, only one of a group is open at a time. A search in the page can open the box in some browsers, which no script of your own does.

```css
details[open] summary { font-weight: 700; }
summary::marker { color: #1f6f54; }
```

### Dialog: a window

```html
<button type="button" id="open">Delete account</button>

<dialog id="confirm" aria-labelledby="confirm-title">
  <h2 id="confirm-title">Delete your account?</h2>
  <p>Your orders stay in our books for ten years.</p>
  <form method="dialog">
    <button value="cancel" autofocus>Keep it</button>
    <button value="delete">Delete</button>
  </form>
</dialog>
```

```javascript
const dialog = document.getElementById("confirm");
document.getElementById("open").addEventListener("click", () => {
  dialog.returnValue = "";
  dialog.showModal();
});
dialog.addEventListener("close", () => {
  if (dialog.returnValue === "delete") deleteAccount();
});
```

`showModal()` does what earlier needed a library:

- The dialog is in the top layer, above everything.
- The rest of the page is **inert**: it can be neither clicked nor focused.
- The focus moves into the dialog, and back again when it closes.
- Escape closes it.

`<form method="dialog">` sends nothing. A button in it closes the dialog, and its `value` becomes `returnValue`. The method `show()` opens a dialog that does not block the rest, and the attribute `open` alone does the same.

```css
dialog {
  width: min(32rem, 100% - 2rem);
  border: none;
  border-radius: 12px;
  padding: 1.5rem;
}
dialog::backdrop {
  background: rgb(0 0 0 / 50%);
}
html:has(dialog[open]) {
  overflow: hidden;
}
```

`::backdrop` is the layer behind. The last rule prevents the page from scrolling below the dialog. Do not write `display: flex` for `dialog` without a condition. The browser hides a closed dialog with `display: none`, and your rule would override it, so it would always be visible. Use `dialog[open]` instead.

### Popover: a layer without blocking

A small menu or a hint should not block the page, and it should disappear when the visitor clicks elsewhere.

```html
<button type="button" popovertarget="account-menu">Account</button>

<div id="account-menu" popover>
  <ul>
    <li><a href="/orders">Orders</a></li>
    <li><a href="/settings">Settings</a></li>
  </ul>
</div>
```

No script is needed. The button opens and closes the element. It lies in the top layer, closes with Escape or with a click outside, and opening another popover closes this one. The browser also tells screen readers whether it is open. With `popover="manual"`, it closes only on command, which is right for a message.

By default, a popover stands in the middle of the window. Place it beside its button with anchor positioning, where it is supported, or with a script.

### Which one?

| Need | Element |
|---|---|
| text that can be folded away | `<details>` |
| a question that must be answered first | `<dialog>` with `showModal()` |
| a menu, a hint, a small picker | `popover` |
| a message that disappears | `popover="manual"` with a live region |

Use modal dialogs rarely. They interrupt. A page of its own is better for a long form, because it has an address, a back button, and space for a phone's keyboard.

### Making a part unusable

The attribute `inert` on any element takes it and its content out of clicking, focus and the accessibility tree. It suits, for example, the old view while a new one slides in.

### Exercise

A colleague shows a hint for new customers with `<dialog open>`. It appears, but the background is not dark, the page behind can be clicked, and Escape does nothing. Explain it and correct it.

### Solution

The attribute `open` shows the dialog as a normal element of the page and not as a modal one. The dark background, the blocking and Escape come only with `showModal()`:

```javascript
document.getElementById("welcome").showModal();
```

Remove the attribute from the HTML, because `showModal()` on an open, non-modal dialog throws an error. Also ask whether a hint should block the page at all. A normal box at the top, or a popover, is less annoying.

### Key points

- `<details>` with `<summary>` opens and closes without a script.
- `showModal()` gives the top layer, an inert page, focus handling and Escape.
- `popover` with `popovertarget` gives menus that close by themselves.
- Never set `display` on a `dialog` without `[open]`.
- Modal windows interrupt, so use them only for real questions.

### Questions

Question: What does showModal() do that the open attribute does not?
Answer: It puts the dialog into the top layer with a backdrop, makes the rest of the page inert, moves the focus inside and back afterwards, and lets Escape close it. The attribute only makes the element visible within the page.

Question: What is the difference between a dialog and a popover?
Answer: A modal dialog blocks the page until the user answers. A popover blocks nothing, closes with a click outside, and needs no script for opening. Dialogs are for decisions, popovers for menus and hints.

Question: How do you find out which button closed a dialog?
Answer: The buttons stand in a form with method="dialog" and have a value. When the dialog closes, dialog.returnValue contains the value of the pressed button. When it was closed with Escape, the value has not been set by a button.

Question: After you style a dialog with display: grid, it is visible all the time. Why?
Answer: A closed dialog is hidden by the browser's rule display: none. Your rule overrides it. Write the display for dialog[open] only.
