---
title: Forms and validation
level: basic
---

## Forms, fields and labels
Whenever a visitor gives you something, a search word, an address, a payment, there is a form. It is the part of a page where money is made or lost, and the part that is most often hard to use. HTML already does most of the work, if you use the right elements.

### A form from start to end

```html
<form action="/signup" method="post">
  <p>
    <label for="name">Full name</label>
    <input id="name" name="name" autocomplete="name" required>
  </p>
  <p>
    <label for="email">Email address</label>
    <input id="email" name="email" type="email" autocomplete="email"
           required aria-describedby="email-help">
  </p>
  <p id="email-help">We send the receipt to this address.</p>
  <p>
    <label>
      <input type="checkbox" name="news" value="yes">
      Send me news once a month
    </label>
  </p>
  <button type="submit">Create account</button>
</form>
```

When the visitor presses the button, the browser collects the values and sends them to the address in `action`. `method` says how.

- `method="get"` puts the values into the address: `/search?q=green+tea`. Use it for searches and filters. The result can be bookmarked and shared.
- `method="post"` puts them into the body of the request. Use it for everything that changes data, and for private values. Addresses end up in histories and logs.

### Names and values

Each field is sent as a pair `name=value`. **A field without a `name` is not sent at all.** This is the most common reason for a value that never arrives at the server. The `id` is only for the page itself: the label, CSS and scripts.

What the form above sends, if the box is checked:

```text
name=Ana+Silva&email=ana%40example.com&news=yes
```

An unchecked box sends **nothing**, not `news=no`. A field with `disabled` is not sent either. A field with `readonly` is sent, but the visitor cannot change it.

### Labels

Every field needs a visible label that belongs to it. There are two ways: the `for` of the label has the same value as the `id` of the field, or the field lies inside the label, as with the checkbox.

A real label does three things. A screen reader says it when the field gets the focus. A click on it moves into the field, which makes a tiny checkbox easy to hit. And it stays visible.

A `placeholder` is no label. It disappears with the first letter, so the visitor can no longer check what was asked. It is often too pale to read, and some people take it for a value that is already filled in. Use it only for an example, in addition to the label.

Put help beside the field, not only inside it, and connect it with `aria-describedby`. A screen reader then reads it after the label.

### Filling in for the visitor

`autocomplete` tells the browser what a field means, so that it can offer stored values. This saves a lot of typing on a phone. Common values are `name`, `given-name`, `family-name`, `email`, `tel`, `street-address`, `postal-code`, `country`, `username`, `current-password`, `new-password` and `one-time-code`. `new-password` lets a password manager suggest a strong one. Do not switch this off for sign-in fields, and never prevent pasting into them. It makes people choose weaker passwords.

### Buttons

| Button | Effect |
|---|---|
| `<button type="submit">` | sends the form |
| `<button type="button">` | does nothing by itself, for scripts |
| `<button type="reset">` | sets everything back, almost never wanted |

A `<button>` **without** a type inside a form is a submit button. So a "Show password" button without `type="button"` sends the form when it is clicked.

Pressing Enter in a text field sends the form too, as long as there is a real submit button. If you build a form from `<div>` elements and a click handler, this is lost, as are autofill, validation and the "Go" key on phones.

### Handling a form with JavaScript

Listen to the event `submit` of the form and not to the click on the button. Otherwise you miss the Enter key.

```javascript
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  await fetch(form.action, { method: form.method, body: data });
});
```

`preventDefault` stops the normal sending, and `FormData` collects all named fields. Without JavaScript the form still works, since `action` and `method` are set. This way of building is called **progressive enhancement**.

### Exercise

This search field works with the mouse but not with Enter, and the server receives no search word. Find the reasons and correct it.

```html
<div>
  <input id="search" placeholder="Search">
  <div class="button" onclick="search()">Go</div>
</div>
```

### Solution

```html
<form action="/search" method="get" role="search">
  <label for="search">Search the shop</label>
  <input id="search" name="q" type="search">
  <button type="submit">Search</button>
</form>
```

There was no form, so Enter had nothing to send. The field had no `name`, so its value could not be sent. The label was missing, and the `<div>` could not be reached with the keyboard. `GET` puts the word into the address, so a search can be shared.

### Key points

- A field is sent only if it has a `name` and is not disabled. An unchecked box sends nothing.
- Every field has a visible label. A placeholder does not replace it.
- `GET` for searches, `POST` for changes and private data.
- In a form, a button without a type sends the form.
- Listen to `submit`, not to the click.

### Questions

Question: What is the difference between id and name on an input?
Answer: name is the key under which the value is sent to the server. id identifies the element on the page, for labels, CSS and scripts. A field without a name is not sent.

Question: Why is a placeholder no replacement for a label?
Answer: It disappears when the user types, often has too little contrast, and is not reliably read by assistive technology as the name. A label stays visible and gives a larger area to click.

Question: A button that shows the password submits the form. Why?
Answer: The default type of a button inside a form is submit. Set type="button" for buttons that only run a script.

Question: When do you use GET and when POST in a form?
Answer: GET for requests that only read, such as a search, because the values are in the address and can be shared. POST for changes and for private data, because the values are in the body and not in addresses, histories and logs.

## Choosing the right control
A date typed into a plain text field comes back as "4.5.", "May 4th" or "tomorrow". The right control prevents most wrong input, shows a fitting keyboard on a phone, and is easier for everyone.

### Types of input

| `type` | What it gives you |
|---|---|
| `text` | one line of text, the default |
| `email`, `url` | a fitting keyboard and a check of the format |
| `tel` | a keyboard with digits, no check |
| `number` | only numbers, with `min`, `max` and `step` |
| `range` | a slider for a rough value |
| `date`, `time`, `datetime-local`, `month` | a calendar or clock of the browser |
| `password` | hidden letters |
| `search` | a text field, often with a button to clear it |
| `color` | a color picker |
| `file` | a file, with `accept` and `multiple` |
| `checkbox`, `radio` | choices |
| `hidden` | a value that is sent but not shown |

An unknown type behaves like `text`, so nothing breaks in an old browser. A date field always sends the format `2026-05-04`, however it is displayed.

**`number` is for amounts, not for everything that has digits.** A card number, a postcode or a one-time code is a text of digits. A number field would remove zeros at the start, add small arrows, and change the value when someone scrolls. Use text and ask only for the keyboard:

```html
<label for="code">Six-digit code</label>
<input id="code" name="code" inputmode="numeric"
       autocomplete="one-time-code" pattern="[0-9]{6}">
```

`inputmode` changes only the keyboard. Values such as `decimal`, `email` and `tel` exist too.

### One of several, or several

- **Radio buttons** allow exactly one choice. All buttons of a group have the same `name` and different values.
- **Checkboxes** are independent. Each can be on or off.
- **A select** saves space for long lists, but it hides the choices. With five or fewer, radio buttons are easier.

```html
<fieldset>
  <legend>Delivery</legend>
  <label><input type="radio" name="delivery" value="post" checked>
    By post, 3 days</label>
  <label><input type="radio" name="delivery" value="pickup">
    Pick up in the shop</label>
</fieldset>

<label for="country">Country</label>
<select id="country" name="country" autocomplete="country">
  <option value="">Please choose</option>
  <optgroup label="Europe">
    <option value="PT">Portugal</option>
    <option value="NO">Norway</option>
  </optgroup>
</select>
```

A `<fieldset>` groups fields, and its `<legend>` names the group. The screen reader then says "Delivery, by post, 3 days". Without it, the listener hears only "by post". Use the same for the parts of a date or an address. `disabled` on a fieldset switches off everything inside.

Radio buttons are one stop for the Tab key, and the arrow keys move between them. You get this for free with the same `name`.

### Longer text and suggestions

```html
<label for="message">Message</label>
<textarea id="message" name="message" rows="5" maxlength="500"></textarea>

<label for="tea">Tea</label>
<input id="tea" name="tea" list="teas">
<datalist id="teas">
  <option value="Green">
  <option value="Black">
  <option value="Mint">
</datalist>
```

The value of a `<textarea>` stands between the tags. It has no `value` attribute, and spaces between the tags become part of the text. `<datalist>` gives suggestions, but the visitor may still type something else. If only listed values are allowed, use a `<select>`.

### Files

```html
<form action="/photos" method="post" enctype="multipart/form-data">
  <label for="photo">Photo (JPEG or PNG, at most 5 MB)</label>
  <input id="photo" name="photo" type="file" accept="image/jpeg,image/png">
  <button>Upload</button>
</form>
```

Without `enctype="multipart/form-data"`, only the name of the file is sent. `accept` filters the file dialog, but the visitor can choose another file anyway, so the server must check. `capture` on a phone opens the camera at once.

### Showing values

`<output>` holds a result that is calculated from other fields. `<progress value="3" max="5">` shows how far a task is, and `<meter>` shows a value in a known range, such as the use of a disk.

### Styling controls

Text fields, buttons and textareas take normal CSS, but they do not take over the font of the page by default. So add `font: inherit`. Checkboxes, radio buttons and sliders accept your color with one line, `accent-color: #1f6f54`. The open list of a `<select>` can be changed only a little in many browsers. Before you replace it with elements of your own, think of what you must rebuild: arrow keys, typing to jump, closing with Escape, the phone's own list, and the meaning for screen readers.

### Exercise

Choose a control for each: the number of guests from 1 to 8, a T-shirt size out of S, M, L and XL, the allergies out of six, a year of birth, and a bank card number.

### Solution

- Guests: `type="number"` with `min="1"`, `max="8"`. It is a real amount.
- Size: four radio buttons in a `<fieldset>`. All choices are visible, and exactly one is right.
- Allergies: six checkboxes in a `<fieldset>`, because several can be true.
- Year of birth: a text field with `inputmode="numeric"` and `pattern="[0-9]{4}"`. A list of 100 years is slow, and a calendar starts at today.
- Card number: a text field with `inputmode="numeric"` and `autocomplete="cc-number"`, because it is not an amount and may contain spaces.

### Key points

- The `type` gives the keyboard, the picker and a first check.
- `number` is for amounts. For codes, use text with `inputmode="numeric"`.
- Radio buttons for one of a few, checkboxes for several, a select for long lists.
- Group related fields with `<fieldset>` and `<legend>`.
- A form with files needs `enctype="multipart/form-data"`.

### Questions

Question: Why should a postcode or a card number not use type="number"?
Answer: They are texts of digits and not amounts. A number field can drop leading zeros, shows arrows, may change the value by scrolling, and does not allow spaces. A text field with inputmode="numeric" gives the right keyboard without these problems.

Question: How does the browser know which radio buttons belong together?
Answer: By the same name within the same form. Only one of them can be chosen, and only its value is sent. A fieldset with a legend gives the group a visible and spoken title.

Question: What is the difference between select and datalist?
Answer: A select allows only the given options. A datalist offers suggestions for a text field, and the user can type another value.

Question: An uploaded file does not reach the server, only its name does. What is missing?
Answer: The form needs method="post" and enctype="multipart/form-data". With the default encoding, only the file name is sent as text.

## Validating forms in the browser
Nobody likes to fill in ten fields, press the button and read "Error". Good validation prevents mistakes, explains them at the right place, and never loses what was typed. The browser has a large part of this built in.

### Rules in HTML

| Attribute | Rule |
|---|---|
| `required` | must not be empty |
| `minlength`, `maxlength` | length of a text |
| `min`, `max`, `step` | range and steps of numbers and dates |
| `pattern` | a regular expression for the whole value |
| `type="email"`, `type="url"` | the general format |

```html
<form action="/book" method="post">
  <label for="guests">Guests</label>
  <input id="guests" name="guests" type="number" min="1" max="8" required>

  <label for="voucher">Voucher code, such as TEA-1234</label>
  <input id="voucher" name="voucher" pattern="[A-Z]{3}-[0-9]{4}"
         title="Three capital letters, a hyphen and four digits">
  <button>Book</button>
</form>
```

If a rule is broken, the browser does not send the form. It moves the focus to the first wrong field and shows a message. `pattern` is checked against the complete value, and an empty field passes it, unless it is `required`. The browser may add the `title` to its message.

Two details surprise people. `maxlength` stops the typing, but `minlength` and `maxlength` are checked only after the visitor has changed the value. And `type="email"` accepts `ana@home`, because such addresses are allowed in principle.

### Showing the state with CSS

The pseudo-classes `:valid` and `:invalid` match at once, so an empty required field is red before the visitor has typed a letter. Use `:user-invalid`. It waits until the visitor has left the field or tried to send the form.

```css
input:user-invalid {
  border-color: #b3261e;
  outline-color: #b3261e;
}
.error {
  color: #b3261e;
}
```

Never show an error by color alone. Some people cannot see the difference between red and green. Add a text.

### Your own messages

The messages of the browser are in its language and cannot be styled. When you want your own, switch off the built-in display with `novalidate` and read the state of each field from its `validity` object. The rules stay in the HTML.

```html
<label for="email">Email address</label>
<input id="email" name="email" type="email" required
       aria-describedby="email-error">
<p class="error" id="email-error" hidden></p>
```

```javascript
const messages = {
  valueMissing: "Please enter your email address.",
  typeMismatch: "An email address looks like ana@example.com.",
};

function check(input) {
  const error = document.getElementById(`${input.id}-error`);
  const kind = Object.keys(messages).find((key) => input.validity[key]);
  error.textContent = kind ? messages[kind] : input.validationMessage;
  error.hidden = input.validity.valid;
  input.setAttribute("aria-invalid", String(!input.validity.valid));
  return input.validity.valid;
}

form.noValidate = true;
form.addEventListener("submit", (event) => {
  const wrong = [...form.querySelectorAll("input")].filter((i) => !check(i));
  if (wrong.length === 0) return;
  event.preventDefault();
  wrong[0].focus();
});
form.addEventListener("focusout", (event) => {
  if (event.target.matches("input") && event.target.value) check(event.target);
});
```

`validity` has a property for each kind of problem. `aria-invalid` tells screen readers that the field is wrong, and `aria-describedby` connects the message. After a failed submit, the focus goes to the first wrong field. `novalidate` is set by the script, so without JavaScript the browser's own check still works.

For a rule that HTML cannot express, such as "both passwords are equal", call `input.setCustomValidity("The passwords differ")`. An empty string removes the error. If you forget to remove it, the field stays invalid for ever.

### Writing good messages

- Say what to do, not what is wrong: "Enter a date after 4 May" instead of "Invalid date".
- Place the message beside the field, and do not remove it while the visitor is reading it.
- Check when the visitor **leaves** a field, not with the first letter. Once an error is visible, check again while typing, so that it disappears at once when it is solved.
- For long forms, add a list of all errors at the top with links to the fields.
- Mark the optional fields if most are required, and explain the star if you use one.
- Accept input in several forms. Remove spaces from a card number yourself, instead of complaining.

### The server checks again

Everything in the browser can be switched off or avoided. A request can be sent without your page. So browser validation is only for comfort. The server must check every value again. When it finds an error, it shows the form with all values and the message beside the field, except for passwords.

### Exercise

A registration asks for a user name of 3 to 12 small letters or digits, and for a password with at least 12 characters that is entered twice. Write the fields with as many rules in HTML as possible, and say what is left for JavaScript.

### Solution

```html
<label for="user">User name</label>
<input id="user" name="user" required pattern="[a-z0-9]{3,12}"
       autocomplete="username" aria-describedby="user-help">
<p id="user-help">3 to 12 small letters or digits</p>

<label for="pass">Password</label>
<input id="pass" name="pass" type="password" required minlength="12"
       autocomplete="new-password">

<label for="again">Repeat the password</label>
<input id="again" type="password" required autocomplete="new-password">
```

JavaScript must compare the two passwords and call `setCustomValidity` on the second field. It is right that the last field has no `name`, because the server does not need it. A button that shows the password would make the repetition unnecessary. Whether the user name is still free, only the server knows.

### Key points

- Put the rules into HTML: `required`, `min`, `max`, `minlength`, `pattern` and the type.
- Style with `:user-invalid`, so that untouched fields are not red.
- Messages stand beside the field, say what to do, and are connected with `aria-describedby`.
- After a failed submit, move the focus to the first wrong field.
- The server always checks again.

### Questions

Question: Is validation in the browser enough?
Answer: No. It helps the user, but requests can be sent without the page or with changed HTML. The server must check everything again. The browser part saves time and round trips.

Question: What is the difference between :invalid and :user-invalid?
Answer: :invalid matches as soon as the value breaks a rule, so also an empty required field on a fresh page. :user-invalid matches only after the user has interacted with the field or tried to submit.

Question: How do you make an error message accessible?
Answer: Write it as text beside the field, connect it with aria-describedby, set aria-invalid="true" on the field, and move the focus to the first wrong field after a failed submit. Color alone is not enough.

Question: What does setCustomValidity do?
Answer: It marks a field as invalid with your own message, for rules that HTML does not know, such as two equal passwords. The field stays invalid until you call it again with an empty string.
