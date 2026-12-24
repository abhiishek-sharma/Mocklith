---
title: Tests that can be trusted
level: intermediate
---

## Waiting for the right moment
Modern pages load in pieces. The frame appears first, then a script asks the server for data, then the list is drawn. Your script is much faster than a person. It looks for the list before it exists and fails. The most common cause of unreliable browser tests is not a wrong locator. It is a missing wait.

### Why a fixed pause is wrong

```python
import time

driver.find_element(By.CSS_SELECTOR, "[data-sku='p1'] button").click()
time.sleep(5)
assert driver.find_element(By.ID, "status").text == "1 in cart"
```

On a fast day this wastes more than four seconds, and with 200 tests that is a quarter of an hour. On a slow day five seconds are not enough, and the test fails. There is no right number.

### Explicit waits

An **explicit wait** checks a condition again and again until it is true or the time limit has passed.

```python
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

wait = WebDriverWait(driver, timeout=10)

driver.find_element(By.CSS_SELECTOR, "[data-sku='p1'] button").click()
wait.until(EC.text_to_be_present_in_element((By.ID, "status"), "1 in cart"))
```

`until` checks twice a second by default. It goes on as soon as the condition is true, so here after about a second. If ten seconds pass, it raises a `TimeoutException`. Notice the double parentheses: the condition takes a locator as a **tuple** and searches for the element at each check.

### Choosing the condition

| Condition in `EC` | True when |
|---|---|
| `presence_of_element_located` | it is in the page, perhaps invisible |
| `visibility_of_element_located` | it is shown |
| `element_to_be_clickable` | it is shown and enabled |
| `invisibility_of_element_located` | it is hidden or gone |
| `text_to_be_present_in_element` | it contains the text |
| `url_contains`, `title_contains` | the address or title has the text |
| `number_of_windows_to_be` | so many windows are open |
| `staleness_of` | the old element was removed |

Think about what **your next step** needs. Before a click: clickable. Before reading: visible, or better, the text that you expect. Many conditions return the element, so this works: `wait.until(EC.element_to_be_clickable((By.ID, "pay"))).click()`.

A condition is just a function that receives the driver, so you can write your own:

```python
def at_least(count, selector):
    def check(driver):
        rows = driver.find_elements(By.CSS_SELECTOR, selector)
        return rows if len(rows) >= count else False

    return check


rows = wait.until(at_least(3, "#products tr"), "fewer than 3 products")
```

`until` returns the first result that is true, here the list. The second argument is a message for the `TimeoutException`. Write it. "Fewer than 3 products" tells you more than an empty timeout.

### Implicit waits

`driver.implicitly_wait(5)` is a setting for the whole session. Each `find_element` then tries for up to five seconds. It sounds convenient, but it only waits for **existence**, not for visibility or text. It makes the check for absence slow: `find_elements` for an error that is not there takes the full five seconds. And together with explicit waits, times add up in ways that are hard to predict, because parts of the waiting happen in the driver and parts in your program. Decide on one. Most teams use only explicit waits and leave the implicit wait at 0.

### What get waits for

`driver.get` returns when the page has fired its load event, which means that the HTML, images and styles are there. It knows nothing about data that a script requests afterward. There is a setting, `options.page_load_strategy`. With `"eager"`, `get` returns when the HTML has been read, without waiting for images. That is faster, but then you need good explicit waits everywhere.

### Waiting for the absence of something

To check that nothing happens is difficult: how long do you wait? Wait for a sign that the action has **finished**, such as a loading mark that disappears, and check then. To check that an invalid form was not sent, wait for the error message and look at the address after that.

### Exercise

After a click on "Search", a loading mark `.spinner` appears for a while. Then there are either result rows `.result` or a text `.empty`. Write the wait.

### Solution

```python
driver.find_element(By.ID, "search").click()
wait.until(
    EC.any_of(
        EC.visibility_of_element_located((By.CSS_SELECTOR, ".result")),
        EC.visibility_of_element_located((By.CSS_SELECTOR, ".empty")),
    ),
    "neither results nor the empty message appeared",
)
results = driver.find_elements(By.CSS_SELECTOR, ".result")
```

Waiting only for the end of `.spinner` is risky. Directly after the click it may not have appeared yet, so "invisible" would be true at once. Wait for the thing that you need, not for the thing that disturbs.

### Key points

- An explicit wait continues as soon as its condition is true, and it fails with a clear error after the limit.
- Choose the condition that the next step needs: present, visible, clickable, or a certain text.
- Do not mix implicit and explicit waits.
- `get` waits for the page to load, not for data that scripts request later.

### Questions

Question: Why is an explicit wait both faster and more reliable than a fixed pause?
Answer: It goes on as soon as the condition is true, so fast pages lose no time. On a slow page it keeps checking up to the limit, while a fixed pause may be too short. The time limit is only reached when something is really wrong.

Question: What is the difference between implicit and explicit waits?
Answer: An implicit wait is one setting for all searches and only waits until an element exists. An explicit wait belongs to one place and one condition, such as clickable or a certain text. I use explicit waits only, because mixing both leads to waiting times that are hard to predict.

Question: What is the difference between presence, visibility and clickable?
Answer: Present means that the element is in the page, even if it is hidden. Visible means that it is displayed and has a size. Clickable means visible and enabled. It does not check whether something else covers the element, so a click can still be intercepted.

Question: A test waits until the loading mark is invisible and still fails sometimes. Why?
Answer: Right after the click, the mark may not have appeared yet, so the condition is true at once and the test goes on too early. I wait for the result instead, such as the first row or the expected text.

## Stale elements and pages that change
A test finds a button, does something else, and then clicks the button. It fails with `StaleElementReferenceException`, although the button is clearly on the screen. This error confuses everybody at first. It becomes simple when you know what an element object in Selenium really is.

### A reference, not a description

`find_element` returns a reference to **one node** in the present page. It does not remember how the node was found. If a script removes this node and puts a new one in its place, even one that looks exactly the same, the reference points to something that no longer exists. The element is **stale**.

It happens in three situations:

1. The page was loaded again, or another page was opened.
2. A script has redrawn a part of the page. Frameworks such as React, Vue or Angular do this all the time.
3. You go through a list and each step changes the list.

```python
rows = driver.find_elements(By.CSS_SELECTOR, "#todo li")
for row in rows:
    row.find_element(By.CLASS_NAME, "done").click()
```

If the page draws the whole list again after the first click, all other elements in `rows` are stale.

### The cure: search late

Keep the **locator** and not the element. Search at the moment when you need it.

```python
def open_items():
    return driver.find_elements(By.CSS_SELECTOR, "#todo li:not(.finished)")


while items := open_items():
    before = len(items)
    items[0].find_element(By.CLASS_NAME, "done").click()
    wait.until(lambda _: len(open_items()) < before, "the item stayed open")
```

Each round looks at the present page, finishes the first open item, and waits until there is one item less. The page can redraw as often as it likes. (`:=` stores the list and tests it in the same line. An empty list ends the loop.)

### When you know that a redraw is coming

A click on "Refresh" loads new rows. If you search immediately, you may still get an **old** row, and it becomes stale a moment later. So wait until the old one is gone:

```python
old = driver.find_element(By.CSS_SELECTOR, "#orders tr")
driver.find_element(By.ID, "refresh").click()
wait.until(EC.staleness_of(old))
new = wait.until(
    EC.presence_of_element_located((By.CSS_SELECTOR, "#orders tr"))
)
```

`staleness_of` turns the problem into a tool. It is also a good way to notice that a new page has replaced the old one: take the `html` element before the click and wait until it is stale.

### Small windows between two calls

Even `find(...).text` consists of two calls to the browser. In between, a few milliseconds pass, and a redraw may fall into them. The conditions in `EC` deal with this by themselves in most cases. For your own condition you can tell the wait to ignore the error and try again:

```python
from selenium.common.exceptions import StaleElementReferenceException

calm_wait = WebDriverWait(
    driver, 10, ignored_exceptions=[StaleElementReferenceException]
)
calm_wait.until(
    lambda d: d.find_element(By.ID, "status").text.endswith("in cart")
)
```

This repeats the **search** as well, and that is the point. Repeating `element.text` on the same stale object would fail forever.

### What does not help

- A general "try three times" around every click. It hides real faults, for example a button that vanishes for users too.
- `time.sleep(1)` before the click. Perhaps the redraw comes after 1.1 seconds.
- Running the complete test again until it passes.

### Exercise

This test fails in about one of five runs. Explain why, and repair it.

```python
name = driver.find_element(By.ID, "name")
name.clear()
name.send_keys("Ana")
driver.find_element(By.ID, "save").click()
assert name.get_property("value") == "Ana"
```

### Solution

After saving, the page draws the form again. If this happens before the last line, `name` is stale. If it happens after it, the test passes, but it has only checked what it typed itself and not what was saved. The repair solves both:

```python
driver.find_element(By.ID, "save").click()
wait.until(EC.visibility_of_element_located((By.ID, "saved-message")))
driver.refresh()
assert driver.find_element(By.ID, "name").get_property("value") == "Ana"
```

It waits for the message that saving is done, loads the page again, and reads the value that comes from the server.

### Key points

- An element object is a reference to one node, and it becomes stale when the node is replaced.
- Keep locators and search again at the moment of use.
- `staleness_of` waits until the old content is gone.
- Blind repetition hides real faults, so wait for a sign that the page is ready.

### Questions

Question: What causes a stale element error even though the button is clearly visible on the page?
Answer: The page replaced the node after the test had found it. The visible button is a new node, while the test holds a reference to the old one. I search for the element again when I need it and wait for the update to finish first.

Question: Why do pages built with React or Vue lead to more stale elements?
Answer: These frameworks change the page often without loading it again, and in doing so they may replace nodes. A reference that a test keeps for some time is then likely to be outdated. Locators that are resolved late avoid the problem.

Question: How do you wait for a table that is reloaded, when the old and the new rows look the same?
Answer: I take one old row, start the reload and wait for staleness_of that row. Then I wait for the presence of a new one. If the framework reuses nodes, I wait for another sign, such as a changed text, a new number or the end of a loading mark.

Question: A colleague catches StaleElementReferenceException around every action and tries again. What do you think?
Answer: It works in some cases if the search is repeated too, but as a general rule it hides timing faults and makes failures slow and confusing. I would resolve elements late and wait for clear conditions, and use a repeated try only inside such a wait.

## Windows, frames, alerts and shadow DOM
Sometimes an element is on the screen, the locator is right, the wait is long enough, and Selenium still finds nothing. Then the element is often in **another place**: in a frame, in a new window or behind a shadow root. Selenium always looks at one document at a time, and you have to switch.

### Frames

An `<iframe>` shows a whole other page inside a page. Payment fields, videos and editors often use it. Selenium does not look into it by itself.

```python
frame = (By.CSS_SELECTOR, "iframe[title='Payment']")
wait.until(EC.frame_to_be_available_and_switch_to_it(frame))
driver.find_element(By.NAME, "card").send_keys("4242")
driver.switch_to.default_content()
driver.find_element(By.ID, "pay").click()
```

After switching, **everything** goes to the frame. If you forget `default_content()`, the next search in the main page fails with `NoSuchElementException`. `parent_frame()` goes up one level only, for frames in frames. How do you recognize a frame? In the developer tools, look upward from the element for an `iframe` tag.

### Windows and tabs

A link with `target="_blank"` opens a new tab. The user sees it at once, but Selenium stays in the old one. Each window has a **handle**, a text that identifies it.

```python
original = driver.current_window_handle
driver.find_element(By.LINK_TEXT, "Terms").click()

wait.until(EC.number_of_windows_to_be(2))
new = next(h for h in driver.window_handles if h != original)
driver.switch_to.window(new)
assert "Terms" in driver.title

driver.close()
driver.switch_to.window(original)
```

Do not rely on the order of `window_handles`. Remember the old handle and take the other one. After `close()` you **must** switch back, because the present window no longer exists. For your own second tab there is `driver.switch_to.new_window("tab")`, for example to check in a second tab what another user sees.

Two tabs of one driver share their cookies. For two **different** users you need two drivers.

### Alerts

`alert`, `confirm` and `prompt` open small windows of the browser itself. They are not in the page, and no locator finds them. While one is open, other commands fail.

```python
driver.find_element(By.ID, "delete").click()
alert = wait.until(EC.alert_is_present())
assert "Really delete" in alert.text
alert.accept()
```

`accept()` is OK, `dismiss()` is Cancel, and `send_keys("text")` fills a `prompt`. If a dialog looks like the rest of the page, it is no alert but normal HTML. Then use normal locators.

The window of the operating system for choosing a file and the one for printing are something else again. Selenium cannot control them. The next lesson shows how to upload without them.

### Shadow DOM

Web components can hide their inside in a **shadow root**. A normal search does not go in, and neither does XPath. First take the host element, then its root:

```python
host = driver.find_element(By.CSS_SELECTOR, "date-picker")
root = host.shadow_root
root.find_element(By.CSS_SELECTOR, "button.next").click()
```

Inside a shadow root use CSS selectors. XPath is not supported there. For components in components, repeat the two steps. A **closed** shadow root is not reachable even for scripts of the page. Test such a component by what can be seen outside.

### A helper that always switches back

A forgotten switch damages all later steps. A context manager solves this for good:

```python
from contextlib import contextmanager


@contextmanager
def inside_frame(driver, locator, timeout=10):
    wait = WebDriverWait(driver, timeout)
    wait.until(EC.frame_to_be_available_and_switch_to_it(locator))
    try:
        yield
    finally:
        driver.switch_to.default_content()


with inside_frame(driver, (By.ID, "editor")):
    driver.find_element(By.TAG_NAME, "body").send_keys("Hello")
```

### Exercise

`driver.find_element(By.ID, "code")` raises `NoSuchElementException`, but you see the field on the screen. Write down the five things that you check, in order.

### Solution

1. Is it there **yet**? Use an explicit wait.
2. Is it in an `iframe`? Look upward in the developer tools.
3. Is it in a shadow root? The tools show `#shadow-root`.
4. Is the driver in the right **window**, and not still in a frame of an earlier step? Print `driver.current_url` and the title.
5. Is the locator right **now**? Try `$$("#code")` in the console. IDs that a tool creates can change with each load.

A screenshot at the moment of the failure answers several of these questions at once.

### Key points

- Selenium works in one document at a time, so switch into frames and back.
- Remember the old window handle, wait for the second window, and switch back after closing.
- Alerts belong to the browser and are reached with `switch_to.alert` or `alert_is_present`.
- Reach into an open shadow root with `shadow_root` and CSS selectors.

### Questions

Question: An element is clearly visible, but Selenium raises NoSuchElementException. What are the usual reasons?
Answer: It is loaded later, it is inside an iframe or a shadow root, the driver is in another window or still in an earlier frame, or the locator is wrong because the ID changes with each load. I check these in this order and look at a screenshot and the current address.

Question: How do you work with a link that opens in a new tab?
Answer: I store the current window handle, click, and wait until there are two windows. Then I switch to the handle that is not the old one, do the checks, close it and switch back. Without switching back, the next command fails because its window is gone.

Question: How do you handle a JavaScript confirm dialog?
Answer: I wait for alert_is_present, read its text if it matters, and call accept or dismiss. It is not part of the page, so locators do not find it, and as long as it is open, other commands fail.

Question: How do you find elements inside a shadow DOM?
Answer: I locate the host element, take its shadow_root and search from there with CSS selectors. XPath does not work inside. For nested components I repeat this. Closed roots cannot be reached, so I test the component through its visible behavior.

## Mouse, keyboard, scripts and files
Clicking and typing cover most tests. The rest needs special means: a menu that opens when the mouse is over it, dragging a card, uploading a file, reading something that only JavaScript knows.

### Chains of actions

`ActionChains` builds a series of low level steps and runs them with `perform()`.

```python
from selenium.webdriver import ActionChains, Keys

menu = driver.find_element(By.ID, "account")
ActionChains(driver).move_to_element(menu).perform()
wait.until(EC.element_to_be_clickable((By.LINK_TEXT, "Sign out"))).click()

card = driver.find_element(By.ID, "card-1")
done = driver.find_element(By.ID, "done")
ActionChains(driver).drag_and_drop(card, done).perform()

ActionChains(driver).key_down(Keys.SHIFT).click(card).key_up(Keys.SHIFT).perform()
```

There are also `double_click`, `context_click` for the right button, `click_and_hold`, `release`, `pause` and `scroll_to_element`. Without `perform()`, nothing happens at all, and there is no error. This is a common oversight.

Dragging is the most fragile action. If `drag_and_drop` does not work, build it by hand: `click_and_hold(card)`, move by a few pixels, `pause(0.2)`, `move_to_element(done)`, `release()`. Some pages begin a drag only after a small movement. Good pages also offer a way without dragging, for keyboard users, and this is easier to test.

### Running JavaScript

```python
height = driver.execute_script("return document.body.scrollHeight")
driver.execute_script("arguments[0].scrollIntoView({block: 'center'})", card)
driver.execute_script("localStorage.setItem('tour', 'seen')")
```

Values after the script arrive as `arguments`. Elements can be passed in as well. What `return` gives comes back to Python as a number, text, list, dictionary or element.

Good uses are reading a state, setting local storage before a test, and scrolling to a certain position. A **bad** use is this one:

```python
driver.execute_script("arguments[0].click()", button)
```

It clicks also when the button is covered, invisible or outside the screen. The test is green, and a real user cannot press the button. Many people use it to get rid of `ElementClickInterceptedException`, and thereby throw away the information that something is in the way.

### Uploading a file

The window for choosing a file belongs to the operating system. You do not need it. Send the **path** to the input element:

```python
from pathlib import Path

photo = Path("tests/data/photo.png").resolve()
driver.find_element(By.CSS_SELECTOR, "input[type='file']").send_keys(str(photo))
```

The path must be absolute. Do not click on the field first, or the window opens and stays. Often the input is hidden behind a nice button. `send_keys` usually still works, because browsers make an exception for file inputs. If the browser runs on another machine, the file must be sent there. The chapter on Grid shows it.

### Downloading a file

```python
import tempfile

folder = tempfile.mkdtemp()
options = webdriver.ChromeOptions()
options.add_experimental_option("prefs", {"download.default_directory": folder})
driver = webdriver.Chrome(options=options)
```

Selenium does not tell you when a download is finished. Wait until a file with the right ending is in the folder and none with `.crdownload`, which is Chrome's name for an unfinished one. In most cases there is a better way: read the address of the link, load it with an HTTP library together with the cookies of the browser, and check the content. This is faster and says more than "a file has appeared".

### Keyboard use

A quick test that a form works without a mouse is valuable, since many people depend on it:

```python
email = driver.find_element(By.ID, "email")
email.send_keys("ana@example.com", Keys.TAB)
focused = driver.switch_to.active_element
assert focused.get_attribute("id") == "size"
```

`active_element` is the element that has the focus at the moment.

### Exercise

A list loads 20 more entries when you scroll to its end. Write a loop that scrolls until no new entries appear.

### Solution

```python
def load_all(driver, selector, timeout=5):
    wait = WebDriverWait(driver, timeout)
    while True:
        items = driver.find_elements(By.CSS_SELECTOR, selector)
        if not items:
            return []
        ActionChains(driver).scroll_to_element(items[-1]).perform()
        try:
            wait.until(
                lambda d: len(d.find_elements(By.CSS_SELECTOR, selector))
                > len(items)
            )
        except TimeoutException:
            return items
```

`TimeoutException` is imported from `selenium.common.exceptions`. The loop ends when the number does not grow within the limit. The last wait always takes the full five seconds. If the page shows "end of list", wait for this text instead.

### Key points

- `ActionChains` runs only with `perform()`.
- Use JavaScript for reading and preparing a state, not for clicks that a user could not make.
- Upload by sending an absolute path to the file input.
- For downloads, loading the link with an HTTP library is often simpler and checks more.

### Questions

Question: How do you upload a file with Selenium?
Answer: I find the input with type file and send it the absolute path with send_keys, without clicking it. The dialog of the operating system never opens, since Selenium could not control it. With a remote browser I also set a file detector, so that the file is transferred to the other machine.

Question: Why is a click through JavaScript problematic?
Answer: It ignores whether the element is visible, enabled or covered, so the test can pass although no user could press the button. A normal click fails in this case and tells me what is in the way. I use the script only if I am sure that the page itself is right and the tool is at fault.

Question: How do you test a menu that appears only when the mouse is over it?
Answer: With ActionChains and move_to_element, followed by perform. Then I wait until the entry can be clicked and click it. If the menu closes too early, I put the movement and the click into one chain.

Question: What do you use execute_script for?
Answer: For reading things that WebDriver does not offer, such as a scroll position, for preparing a state such as local storage, and for scrolling an element to the middle of the screen. I avoid it for actions that belong to the user.
