---
title: First steps
level: basic
---

## A program that uses a browser
You can test a function by calling it. But how do you test that a customer can really put a pen into the cart? Somebody has to open a browser, find the button and press it. **Selenium** lets a program do this. It controls a real browser, such as Chrome, Firefox, Edge or Safari, as a person would: open a page, type, click, read.

### The parts

Three parts work together:

1. Your **script** uses the Selenium library. It exists for Python, Java, C#, JavaScript and Ruby. This course uses Python, and a table in the last chapter shows the Java names.
2. A **driver** program for the browser, such as `chromedriver` or `geckodriver` for Firefox. The library starts it and sends it commands over HTTP.
3. The **browser**, which the driver controls.

The language between the first two is a web standard called **WebDriver**. All large browsers support it, and this is why one script can run in all of them.

### Installing

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install selenium
```

You need a browser on your computer. You do not have to install a driver. The library contains **Selenium Manager**, which finds the version of your browser and downloads the driver that fits. In older tutorials you still see manual downloads and paths to the driver. That is no longer necessary, unless your computer has no access to the internet.

### A page to practice on

All examples of the first chapters use this small page. Save it as `shop.html` in an empty folder.

```html
<!doctype html>
<html lang="en">
  <head><title>Pen shop</title></head>
  <body>
    <h1>Pen shop</h1>
    <label>Email <input id="email" name="email"></label>
    <label>Size
      <select id="size"><option value="s">Small<option value="l">Large</select>
    </label>
    <label><input type="checkbox" id="gift"> Gift wrap</label>
    <table id="products">
      <tr data-sku="p1"><td>Blue pen</td><td class="price">2</td>
        <td><button class="btn add">Add</button></td></tr>
      <tr data-sku="p2"><td>Red pen</td><td class="price">3</td>
        <td><button class="btn add">Add</button></td></tr>
      <tr data-sku="p3"><td>Ink</td><td class="price">7</td>
        <td><button class="btn add" disabled>Sold out</button></td></tr>
    </table>
    <p id="status">Cart is empty</p>
    <a href="help.html">Help and contact</a>
    <script>
      let count = 0;
      for (const button of document.querySelectorAll(".add"))
        button.onclick = () => setTimeout(() => {
          count += 1;
          document.getElementById("status").textContent = `${count} in cart`;
        }, 700);
    </script>
  </body>
</html>
```

The cart changes 0.7 seconds after the click, like a page that asks a server. Start a small web server in the folder with `python -m http.server 8000`, and the page is at `http://localhost:8000/shop.html`.

### The first script

```python
from selenium import webdriver
from selenium.webdriver.common.by import By

driver = webdriver.Chrome()
try:
    driver.get("http://localhost:8000/shop.html")
    assert driver.title == "Pen shop"
    heading = driver.find_element(By.TAG_NAME, "h1")
    assert heading.text == "Pen shop"
    print("passed")
finally:
    driver.quit()
```

`webdriver.Chrome()` starts the driver and a new browser window with an empty profile, so there are no cookies, no logins and no extensions. `get` opens a page and waits until it is loaded. `find_element` finds something in the page, and `text` is the visible text of it. For another browser write `webdriver.Firefox()` or `webdriver.Edge()`.

### Always quit

`driver.quit()` closes all windows and ends the driver program. It stands in `finally`, so it also runs when a check fails. Without it, each failed run leaves a browser behind, and after a day the build server has no memory left. `driver.close()` is something else. It closes only the current window, and the driver keeps running.

### What Selenium is not

Selenium is a library for controlling a browser. It has no test runner, no reports and no checks of its own. You combine it with pytest, JUnit or another framework. It cannot control desktop programs either. For phones there is Appium, which uses the same standard.

Tests through a browser are slow and need a complete system. Use them for the few journeys that matter, and test rules and calculations directly in the code.

### Exercise

Extend the script: go to the page, read the address and the title, reload the page, and check that the status says `Cart is empty`.

### Solution

```python
driver.get("http://localhost:8000/shop.html")
print(driver.current_url, "|", driver.title)
driver.refresh()
assert driver.find_element(By.ID, "status").text == "Cart is empty"
```

`current_url` is the present address, which may differ from the one you opened if the server redirects. `driver.back()` and `driver.forward()` move through the history.

### Key points

- Your script talks to a driver program, and the driver controls the browser, through a web standard.
- Selenium Manager downloads the matching driver by itself.
- `quit()` in a `finally` block ends the browser and the driver, while `close()` closes one window.
- Selenium controls the browser, and a framework such as pytest runs and reports the tests.

### Questions

Question: Explain how Selenium WebDriver works.
Answer: My script calls the Selenium library, which sends commands over HTTP to a driver program such as chromedriver. The driver carries them out in the real browser and returns the result. The commands are defined in the W3C WebDriver standard, so the same script works with different browsers.

Question: What is the difference between close and quit?
Answer: close closes the current window, and the session goes on if other windows are open. quit closes all windows and ends the driver process. At the end of a test I use quit, in a finally block or a fixture, so that no browser stays behind after a failure.

Question: What does Selenium Manager do?
Answer: It is part of the library and finds or downloads the driver that fits the installed browser. It can also download a browser. So the old problem of a driver that does not match the browser version has mostly gone. On machines without internet access I still set the path myself or use a prepared image.

Question: Is Selenium a test framework?
Answer: No. It controls a browser. Running tests, checks, setup, reports and parallel runs come from a framework such as pytest, JUnit or TestNG. Page objects and test data are the job of my own code.

## Finding elements
Before you can click a button you must tell the browser **which** button. This choice decides more than anything else whether your tests still work next month. The description of an element is called a **locator**, and it consists of a strategy and a value.

### The strategies

| Strategy | Finds by | Example |
|---|---|---|
| `By.ID` | the `id` attribute | `"email"` |
| `By.NAME` | the `name` attribute | `"email"` |
| `By.CSS_SELECTOR` | a CSS selector | `"[data-sku='p1'] button"` |
| `By.XPATH` | an XPath expression | `"//td[text()='Ink']"` |
| `By.LINK_TEXT` | the complete text of a link | `"Help and contact"` |
| `By.PARTIAL_LINK_TEXT` | a part of the text of a link | `"Help"` |
| `By.CLASS_NAME` | one single class | `"price"` |
| `By.TAG_NAME` | the tag | `"h1"` |

```python
email = driver.find_element(By.ID, "email")
blue = driver.find_element(By.CSS_SELECTOR, "[data-sku='p1'] button")
help_link = driver.find_element(By.LINK_TEXT, "Help and contact")
```

`By.CLASS_NAME` takes one class only. `"btn add"` with a space does not work, because these are two classes. For two classes use the CSS selector `.btn.add`.

### One or many

`find_element` returns the **first** match. If there is none, it raises `NoSuchElementException`. `find_elements` returns a list of all matches, and an **empty list** if there is none.

```python
names = [
    cell.text
    for cell in driver.find_elements(By.CSS_SELECTOR, "#products td:first-child")
]
assert names == ["Blue pen", "Red pen", "Ink"]

assert driver.find_elements(By.CSS_SELECTOR, ".error") == []
```

The last line checks that no error is shown. With `find_element` this would raise an exception exactly when everything is fine.

"The first match" is a trap. `find_element(By.CLASS_NAME, "add")` finds three buttons on our page and silently takes the first one. If somebody puts another product on top, your test buys something else. Write locators that match exactly one element.

### Searching inside an element

You can search from an element instead of the whole page. This is good for lists and tables:

```python
def row_of(driver, name):
    for row in driver.find_elements(By.CSS_SELECTOR, "#products tr"):
        if name in row.text:
            return row
    raise AssertionError(f"no row for {name}")


row_of(driver, "Red pen").find_element(By.TAG_NAME, "button").click()
```

First the row, then the button in this row. That is also how a person looks at a table.

### What makes a locator stable

Ask of each one: what must change so that it breaks?

| Locator | Breaks when |
|---|---|
| `[data-testid='pay']` | somebody removes it on purpose |
| `#email`, written by a person | the ID is renamed |
| `button[type='submit']` | a second form is added |
| `.btn.btn-primary.mt-3` | the design changes |
| `#ember1423` | the next build, because a tool creates it |
| `/html/body/div[2]/div/div[3]/button` | anything on the page changes |

Take them in this order: an attribute made for tests, such as `data-testid`; a stable ID or name; a short CSS selector with meaning; XPath, if you need the text or a relation. If there is nothing stable, ask the developers for a test attribute, or add it yourself. This takes a minute and saves hours.

The browser can copy a "full XPath" from its developer tools. Do not use it. It is the last row of the table.

### Trying a locator

Open the developer tools with F12 and the console. `$$("#products .price")` shows all matches of a CSS selector, and `$x("//td[text()='Ink']")` those of an XPath. Check that the number is what you expect before you put the locator into a test.

### Exercise

Write locators for: (1) the price of the red pen, (2) all buttons that can be pressed, (3) the check box for gift wrap. Then say which one is the weakest.

### Solution

```python
driver.find_element(By.CSS_SELECTOR, "[data-sku='p2'] .price")
driver.find_elements(By.CSS_SELECTOR, "#products button:not([disabled])")
driver.find_element(By.ID, "gift")
```

The first one uses the product number and the class `price`. Classes serve the design as well, so this is the weakest point. A `data-testid="price"` would be better.

### Key points

- A locator is a strategy with a value, and it should match exactly one element.
- `find_element` takes the first match or raises an error, and `find_elements` returns a list that may be empty.
- Use `find_elements` to check that something is absent.
- Prefer test attributes and IDs written by people, and never use a long path from the top of the page.

### Questions

Question: Which locator strategies does Selenium have, and which do you prefer?
Answer: ID, name, CSS selector, XPath, link text, partial link text, class name and tag name. I prefer an attribute made for tests or a stable ID. Then a short CSS selector, and XPath when I need the text or must go from a child to its parent.

Question: How do you check that no error message is shown, and why not with find_element?
Answer: With find_elements, which returns an empty list when nothing matches. The single version raises an exception when the element is missing, so the correct state would look like a failure. If the message may appear with a delay, I wait for the end of the action first.

Question: Why is an absolute XPath a bad locator?
Answer: It describes every step from the top of the document, such as the third div in the second div. Any change of the layout breaks it, although the element itself did not change. It also tells a reader nothing about what is meant.

Question: Your test clicks the wrong button since yesterday, without any error. What could be the reason?
Answer: The locator matches several elements, and find_element takes the first one. A new element was added before the old one. I make the locator exact, for example by searching inside the right row, and check in the console that it has one match.

## Acting on elements and reading them
Now you have an element and want to use it. The methods are few, but each has a detail that surprises beginners: `clear` that does not clear, a text that is empty although you see it, an attribute that shows the old value.

### Typing and clicking

```python
from selenium.webdriver.common.keys import Keys

email = driver.find_element(By.ID, "email")
email.clear()
email.send_keys("ana@example.com")
email.send_keys(Keys.TAB)

driver.find_element(By.ID, "gift").click()
```

`send_keys` types at the **end** of what is already there, like a person. So use `clear` before it if the field may have a value. Some pages with their own input components restore the old value after `clear`. Then select everything and type over it: `email.send_keys(Keys.CONTROL, "a")`, and then the new text. On a Mac it is `Keys.COMMAND`.

Special keys are in `Keys`: `ENTER`, `TAB`, `ESCAPE`, `ARROW_DOWN` and so on.

`click` does what a user can do. It scrolls to the element and clicks its middle. If the element is invisible, you get `ElementNotInteractableException`. If something lies over it, such as a cookie banner, you get `ElementClickInterceptedException`, and the message names the element that is in the way. This is useful, because a user could not click there either.

### Check boxes and lists

A click on a check box **changes** it. If you do not know the state, ask first:

```python
def set_checkbox(element, wanted):
    if element.is_selected() != wanted:
        element.click()


set_checkbox(driver.find_element(By.ID, "gift"), True)
```

For a real `<select>` there is a helper class:

```python
from selenium.webdriver.support.ui import Select

size = Select(driver.find_element(By.ID, "size"))
size.select_by_visible_text("Large")
assert size.first_selected_option.text == "Large"
assert [option.text for option in size.options] == ["Small", "Large"]
```

There are also `select_by_value("l")` and `select_by_index(1)`. Many modern pages build their lists from `div` elements. `Select` then raises `UnexpectedTagNameException`. In this case do what a user does: click to open the list, wait for the entry, click it.

### Reading

| Call | Returns |
|---|---|
| `element.text` | the **visible** text |
| `element.get_attribute("href")` | the property, or the attribute if there is no property |
| `element.get_dom_attribute("href")` | exactly what the HTML says |
| `element.get_property("value")` | the present state of the page |
| `element.is_displayed()` | whether it is shown |
| `element.is_enabled()` | whether it can be used |
| `element.is_selected()` | whether a box or option is chosen |
| `element.value_of_css_property("color")` | the calculated style |

Two traps:

- The text in an input field is **not** its `text`. `email.text` is always empty. Read `email.get_property("value")`.
- `text` is empty for hidden elements. If you must read hidden text, use `get_property("textContent")`. But first ask yourself why the test needs something that no user sees.

An **attribute** is what stands in the HTML. A **property** is the present state in memory. After typing, the attribute `value` still has the old text and the property has the new one. `get_attribute` mixes both, which usually does what you want.

### Checks

```python
status = driver.find_element(By.ID, "status")
row = driver.find_element(By.CSS_SELECTOR, "[data-sku='p3']")

assert status.text == "Cart is empty"
assert not row.find_element(By.TAG_NAME, "button").is_enabled()
```

If you now click on "Add" and check directly that the status is `1 in cart`, the test fails, because the page needs 0.7 seconds. The chapter about waiting solves this.

### Exercise

Write a function `fill(driver, fields)` that takes a dictionary from the ID to the text, empties each field, types the text, and checks that the field really contains it.

### Solution

```python
def fill(driver, fields):
    for element_id, text in fields.items():
        field = driver.find_element(By.ID, element_id)
        field.clear()
        field.send_keys(text)
        actual = field.get_property("value")
        assert actual == text, f"{element_id} contains {actual!r}"


fill(driver, {"email": "ana@example.com"})
```

The check at the end is worth it. Fields with a script behind them sometimes lose letters or change the format. Without the check, the test would fail much later at a place that has nothing to do with it.

### Key points

- `send_keys` adds to the present text, so call `clear` first.
- `click` behaves like a user and refuses hidden or covered elements.
- The content of an input is its property `value`, not its `text`.
- Check the state of a check box before you click it.

### Questions

Question: Why does element.text return an empty string for an input field?
Answer: text returns the visible text between the tags, and an input has none. What the user typed is the property value, so I read it with get_property("value") or get_attribute("value"). text is also empty when an element is hidden.

Question: What is the difference between an attribute and a property?
Answer: The attribute is what is written in the HTML, and the property is the present state of the element in memory. After a user types, the attribute value keeps its old text and the property has the new one. get_dom_attribute reads the first and get_property the second.

Question: How do you choose an entry in a dropdown?
Answer: For a real select element I use the class Select with select_by_visible_text or select_by_value. For a list built from other elements I act like a user: click to open it, wait until the entry can be clicked, and click it.

Question: You get ElementClickInterceptedException. What does it mean?
Answer: The element was found, but at the point of the click another element lies on top, such as a cookie banner, a fixed header or a loading layer. The message names it. I close the banner or wait until the layer is gone. A click through JavaScript would hide a problem that users have as well.

## CSS selectors and XPath in depth
IDs and test attributes are not always there. Then you describe the element by its surroundings. CSS and XPath are two small languages for this. CSS is shorter and you may know it from styling pages. XPath can do two things that CSS cannot do well: search by **text**, and go **up** to a parent.

### CSS selectors

| Selector | Meaning |
|---|---|
| `#email` | the ID |
| `.price` | the class |
| `tr[data-sku]` | has the attribute |
| `[data-sku='p1']` | attribute with this value |
| `[href^='help']`, `[href$='.html']`, `[class*='add']` | begins with, ends with, contains |
| `#products button` | somewhere inside |
| `tr > td` | direct child |
| `h1 + label` | the next element beside it |
| `td:nth-child(2)` | the second child |
| `button:not([disabled])` | without |
| `tr:has(button[disabled])` | contains such an element |

`:has` is available in all current browsers. With it, CSS can select a parent by its content too: `tr:has(button[disabled]) td:first-child` finds the name of the product that is sold out.

### XPath

An XPath expression is a path through the tree of the page. `//` means anywhere below, `/` one level down, and square brackets contain a condition.

| Expression | Meaning |
|---|---|
| `//button` | all buttons |
| `//input[@name='email']` | with this attribute |
| `//td[text()='Ink']` | with exactly this text |
| `//button[normalize-space()='Add']` | text without extra spaces |
| `//a[contains(., 'contact')]` | text contains |
| `//tr[2]` | the second row in its table |
| `(//button)[1]` | the first button on the page |
| `//button[@disabled or @hidden]` | one or the other condition |

`text()` looks only at text that is directly in the element. The dot `.` means the whole text, including text in inner tags. If a button contains an icon and a `<span>Add</span>`, then `//button[text()='Add']` finds nothing and `//button[normalize-space()='Add']` works. So use the second form by default.

Counting begins with **1**. And `//td[1]` does not mean the first cell of the page, but every cell that is the first in its row. For the first one of all matches put parentheses around it: `(//td)[1]`.

### Axes: walking through the tree

This is where XPath is strong. You find something that you can recognize, and walk from there.

```python
add_red = "//td[normalize-space()='Red pen']/ancestor::tr//button"
driver.find_element(By.XPATH, add_red).click()

price_of_ink = "//td[normalize-space()='Ink']/following-sibling::td[1]"
assert driver.find_element(By.XPATH, price_of_ink).text == "7"
```

| Axis | Goes to |
|---|---|
| `..` or `parent::` | the parent |
| `ancestor::tr` | all rows around it |
| `following-sibling::td[1]` | the next cell in the same row |
| `preceding-sibling::td[1]` | the cell before it |
| `descendant::button` | buttons inside |

The first example reads: take the cell with "Red pen", go up to its row, and find the button in it. It stays right when the rows change their order. You can write the same with a condition instead of a walk: `//tr[td[normalize-space()='Red pen']]//button`. Many people find this easier to read: a row that has such a cell, and in it the button.

### Searching inside an element with XPath

If you search from an element, begin with a **dot**: `row.find_element(By.XPATH, ".//button")`. Without the dot, `//button` starts at the top of the document again and returns the first button of the page. This mistake gives no error message.

### Text with quotes and other languages

A text with an apostrophe breaks an expression in single quotes. Use double quotes inside: `//td[.="Ana's pen"]`. If your page exists in several languages, a locator by text works in only one of them. Then use attributes.

### Which one?

Use CSS for attributes, classes and nesting. Use XPath for text and for going from a known cell to another one. Speed is no argument today, since both are fast compared with loading a page. What counts is whether a colleague understands it in a few seconds. If an expression needs more than about three steps, ask for a test attribute.

### Exercise

Write for our page: (1) a CSS selector for all prices, (2) an XPath for the names of all products that can be bought, (3) an XPath for the input field that belongs to the label "Email".

### Solution

```text
1. #products .price
2. //tr[.//button[not(@disabled)]]/td[1]
3. //label[contains(., 'Email')]//input
```

The second takes rows that contain a usable button, and then their first cell, so it finds "Blue pen" and "Red pen". The third works because the input is inside the label. If the label only refers to it with `for`, take the ID from this attribute.

### Key points

- CSS is short and good for attributes and nesting. XPath can search by text and walk up.
- Use `normalize-space()` for texts instead of `text()`.
- XPath counts from 1, and `//td[1]` means the first cell in each row.
- Inside an element, an XPath must begin with a dot.

### Questions

Question: When do you use XPath instead of a CSS selector?
Answer: When I need the visible text of an element or must go from a known element to a parent or sibling, for example from the name of a product to the button in the same row. For IDs, attributes and classes a CSS selector is shorter and easier to read.

Question: What is the difference between / and // in XPath?
Answer: A single slash goes to direct children, and a double slash searches at any depth. At the start, / means the root of the document. A path with only single slashes from the root is absolute and breaks with every change of the layout.

Question: You call row.find_element(By.XPATH, "//button") and always get the button of the first row. Why?
Answer: An expression that begins with // searches from the top of the document, even when I call it on an element. With a dot at the start, .//button, the search begins at the row.

Question: `//button[text()='Save']` finds nothing, but the button says Save. What are possible reasons?
Answer: The text may be in an inner element such as a span, there may be spaces or a line break around it, or CSS shows it in capitals while the HTML has other letters. normalize-space() handles inner elements and spaces. The button could also be in a frame or not be loaded yet.
