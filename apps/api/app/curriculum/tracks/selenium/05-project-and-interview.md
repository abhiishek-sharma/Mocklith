---
title: Project and interview preparation
level: advanced
---

## Project: a suite for a booking page
You now build a small but complete suite. The page under test lets people book rooms. It has the usual difficulties: a list that is drawn again after each change, a delay, a message for wrong input, and a dialog of the browser before deleting. Save it as `rooms.html` and start `python -m http.server 8000` in this folder.

### The page

```html
<!doctype html>
<html lang="en">
  <title>Rooms</title>
  <h1>Room bookings</h1>
  <form id="new">
    <label>Room <input name="room" data-testid="room"></label>
    <label>People <input name="people" data-testid="people"></label>
    <button>Book</button>
  </form>
  <p role="alert"></p>
  <ul data-testid="bookings"></ul>
  <script>
    let items = [];
    const list = document.querySelector("ul");
    const alertBox = document.querySelector("[role=alert]");
    const draw = () => {
      list.innerHTML = items.map((b, i) =>
        `<li><b>${b.room}</b> <i>${b.people}</i>
         <button data-i="${i}">Cancel</button></li>`).join("");
    };
    document.querySelector("#new").onsubmit = (event) => {
      event.preventDefault();
      const { room, people } = Object.fromEntries(new FormData(event.target));
      const wrong = !room || !(Number(people) >= 1 && Number(people) <= 8);
      alertBox.textContent = wrong ? "Enter a room and 1 to 8 people" : "";
      if (wrong) return;
      setTimeout(() => { items.push({ room, people }); draw(); }, 600);
      event.target.reset();
    };
    list.onclick = (event) => {
      if (event.target.dataset.i && confirm("Cancel this booking?")) {
        items.splice(Number(event.target.dataset.i), 1);
        draw();
      }
    };
  </script>
</html>
```

### Step 1: choose the tests

The rule "1 to 8 people" has many cases, but they belong in a test of the rule, not in the browser. For the browser remain: book a room and see it, refuse wrong input, cancel one of two bookings, and keep it when the user says no. Four tests.

### Step 2: the page object

```python
# rooms_page.py
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


class RoomsPage:
    ROOM = (By.CSS_SELECTOR, "[data-testid='room']")
    PEOPLE = (By.CSS_SELECTOR, "[data-testid='people']")
    BOOK = (By.CSS_SELECTOR, "#new button")
    ROWS = (By.CSS_SELECTOR, "[data-testid='bookings'] li")
    ALERT = (By.CSS_SELECTOR, "[role='alert']")

    def __init__(self, driver, base_url):
        self.driver = driver
        self.wait = WebDriverWait(driver, 5)
        driver.get(f"{base_url}/rooms.html")

    def submit(self, room, people):
        for locator, text in ((self.ROOM, room), (self.PEOPLE, str(people))):
            field = self.driver.find_element(*locator)
            field.clear()
            field.send_keys(text)
        self.driver.find_element(*self.BOOK).click()

    def book(self, room, people):
        self.submit(room, people)
        self.wait.until(lambda _: room in self.rooms(), f"{room} is not listed")

    def rooms(self):
        script = "return [...document.querySelectorAll(arguments[0])]"
        script += ".map(row => row.querySelector('b').textContent)"
        return self.driver.execute_script(script, self.ROWS[1])

    def cancel(self, room, confirm=True):
        xpath = f"//li[b[normalize-space()='{room}']]//button"
        self.driver.find_element(By.XPATH, xpath).click()
        dialog = self.wait.until(EC.alert_is_present())
        dialog.accept() if confirm else dialog.dismiss()

    def error(self):
        self.wait.until(lambda d: d.find_element(*self.ALERT).text)
        return self.driver.find_element(*self.ALERT).text
```

Look at `rooms`. With `find_elements` and then `text` for each row, the list could be drawn again in the middle, and a row would be stale. One script reads everything at one moment. This also needs one request instead of many. `cancel` finds the row by its room, never by its position.

### Step 3: the tests

```python
# test_rooms.py
import pytest

from rooms_page import RoomsPage


@pytest.fixture
def page(driver, base_url):
    return RoomsPage(driver, base_url)


def test_booked_room_is_listed(page):
    page.book("Blue", 4)
    assert page.rooms() == ["Blue"]


def test_wrong_number_is_refused(page):
    page.submit("Blue", 9)
    assert "1 to 8" in page.error()
    assert page.rooms() == []


def test_cancel_removes_only_this_booking(page):
    page.book("Blue", 4)
    page.book("Red", 2)
    page.cancel("Blue")
    assert page.rooms() == ["Red"]


def test_booking_stays_when_the_user_says_no(page):
    page.book("Blue", 4)
    page.cancel("Blue", confirm=False)
    assert page.rooms() == ["Blue"]
```

The fixtures `driver` and `base_url`, and the hook for screenshots, are those from the lesson about pytest. The third test needs two bookings. With only one, a page that deletes everything would pass.

### Step 4: try to break it

Change the page and see which test notices: raise the limit to 9, remove `splice`, call `items = []` instead, or set the delay to 6000. Each time one test must fail, and its message should say why. With the long delay you read `Blue is not listed`, which is the text that you gave to the wait.

One gap remains. `test_wrong_number_is_refused` checks the empty list at once. If the page showed the error **and** still booked after 600 milliseconds, the test would not see it. Book a valid room afterward and check that only this one is in the list. This gives a clear moment at which the wrong booking would have arrived.

### Step 5: the build

Run `pytest -n 4 --junitxml=report.xml` with fixed versions of browser and library, keep the folder `artifacts`, and run the four tests on each change. They need a few seconds.

### Key points

- Choose few journeys for the browser and test the rule itself in the code.
- Read a changing list in one step, and find rows by their content.
- Use two entries when you test that one of them is deleted.
- Break the page on purpose to see that the tests notice.

### Questions

Question: Why read a list of rows with one script instead of a loop over elements?
Answer: A loop sends one or more commands for each row, and the page can redraw in between, which leads to stale elements. One script returns the state of a single moment. It is also much faster, above all with a remote browser.

Question: How do you prove that a refused form has not been saved a moment later?
Answer: I do something afterward whose effect I can wait for, such as a valid entry, and then check that only this one exists. If the wrong entry had been saved, it would be there by then. A fixed pause would be slow and still uncertain.

Question: Which parts of a feature do you test through the browser, and which not?
Answer: Through the browser I test the main journey, one refused input to see that errors are shown, and actions that depend on the browser, such as a dialog. All other cases of the rule I test directly in the code or through the API, because that is faster and more stable.

## Interview preparation for Selenium
Most interviews ask the same twenty questions about terms and then one or two about experience. The first group decides whether you get to the second. Here you find a compact repetition, the names in Java, which many companies use, and tasks as they appear in interviews.

### Python and Java

| Topic | Python | Java |
|---|---|---|
| Start | `webdriver.Chrome()` | `new ChromeDriver()` |
| Find | `find_element(By.ID, "x")` | `findElement(By.id("x"))` |
| Type | `send_keys("a")` | `sendKeys("a")` |
| Read | `element.text` | `element.getText()` |
| Wait | `WebDriverWait(d, 10)` | `new WebDriverWait(d, Duration.ofSeconds(10))` |
| Condition | `EC.element_to_be_clickable(loc)` | `ExpectedConditions.elementToBeClickable(loc)` |
| Frame | `switch_to.frame(f)` | `switchTo().frame(f)` |
| Mouse | `ActionChains(d)` | `new Actions(d)` |
| Runner | pytest | JUnit or TestNG |
| Remote | `webdriver.Remote(url, options=o)` | `new RemoteWebDriver(url, o)` |

In Java, `WebDriver` is an **interface**, and `ChromeDriver` is a class that implements it. That is why people write `WebDriver driver = new ChromeDriver();`. The rest of the test depends only on the interface, and the browser can be exchanged in one line. This is a favorite question.

### Pairs that are often confused

| Pair | Difference |
|---|---|
| `find_element`, `find_elements` | an error or an empty list when nothing matches |
| `close`, `quit` | one window, or the whole session |
| implicit, explicit wait | existence for all searches, or one condition at one place |
| `get`, `back` | open an address, or go back in the history |
| `/`, `//` in XPath | direct child, or any depth |
| visible, present | shown, or only in the page |
| attribute, property | what the HTML says, or the present state |
| `text`, `value` | visible text, or content of an input |

(In Java there is also `driver.navigate().to(url)`. It does the same as `get`.)

A question from another corner: a **fluent wait** in Java is an explicit wait for which you also set the interval and the errors to ignore. In Python, `WebDriverWait` takes the same settings as parameters.

### A live task

"Here is a table of products. Write a test that checks that the prices are sorted from low to high." Speak while you write:

```python
def test_prices_ascending(driver, base_url):
    driver.get(f"{base_url}/shop.html")
    cells = WebDriverWait(driver, 10).until(
        lambda d: d.find_elements(By.CSS_SELECTOR, "#products .price")
    )
    prices = [float(cell.text) for cell in cells]
    assert len(prices) > 1
    assert prices == sorted(prices)
```

Mention four things. The wait: an empty list counts as false, so it continues until rows exist. The conversion: as texts, `"10"` comes before `"9"`. The check `len(prices) > 1`: an empty or single list is always sorted, and the test would prove nothing. And the question behind it: does the sorting belong in a browser test at all, or in a test of the API?

### Things you cannot automate well

Interviewers like to ask about limits. A **CAPTCHA** exists to stop programs, so do not try to defeat it. In a test system it is switched off or set to a test mode. Windows of the operating system, such as a print dialog, are out of reach. The same goes for whether a page looks good. Comparing pictures finds differences, but a person must judge them.

### Exercise

"Tell us how you would build browser tests for our shop from zero." Prepare an answer of about two minutes.

### Solution

"First I would ask which journeys earn the money and what is tested already at lower levels. I would begin with five to ten journeys, such as search, cart, payment and order status. For the structure I would take pytest with a driver fixture, page objects with components, and only explicit waits. Together with the developers I would agree on test attributes. Data comes through the API, with a new user for each test. From the first day the tests run in the build, headless, with fixed versions, a screenshot and the console log on failure. When they are stable, I would add parallel runs and other browsers at night. I would watch two numbers: how long the run takes and how many failures have no real cause. And I would refuse to put rules with many cases into the browser."

### Key points

- Know the pairs by heart, with one example each.
- `WebDriver` in Java is an interface, so the browser can be exchanged easily.
- While coding live, explain waits, conversions and what an empty list would mean.
- Say clearly what does not belong in browser tests.

### Questions

Question: What is the most common cause of unstable Selenium tests, and how do you prevent it?
Answer: Acting before the page is ready. I use explicit waits for exactly the condition that the next step needs and never fixed pauses. The other frequent causes are shared test data and weak locators, so each test creates its own data and we add test attributes to the page.

Question: Why do people write WebDriver driver = new ChromeDriver() in Java?
Answer: WebDriver is an interface with the common methods, and ChromeDriver is one implementation. The test code depends only on the interface, so the same tests run with FirefoxDriver or RemoteWebDriver when only the creation changes.

Question: How do you deal with a CAPTCHA in automated tests?
Answer: I do not try to solve it, because it exists to stop programs. In the test environment it is switched off, or the provider offers test keys that always pass. The connection to the CAPTCHA service is checked separately, for example by a small manual test.

Question: When would you advise against Selenium?
Answer: If the checks concern rules or interfaces, tests of the code or the API are faster and more exact. For a new web project whose team writes TypeScript or Python, I would also look at Playwright, since waiting and traces are built in. Selenium is a good choice for real Safari, many languages, phones through Appium and existing suites.

Question: A page has 500 rows, and reading the table takes 40 seconds on the Grid. How do you improve it?
Answer: Each text of a cell is a separate request over the network. I read the whole table with one execute_script that returns a list of texts. If only the data matters, I check it through the API and test only a few rows in the browser.
