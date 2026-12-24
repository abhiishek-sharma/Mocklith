---
title: Selenium
group: tools
summary: Drive real browsers through WebDriver and keep the tests stable over time.
aliases: Selenium WebDriver, WebDriver, Selenium Grid
---

# Basic

## WebDriver controls a real browser
Selenium lets a program use a browser as a person would: open a page, type, click and read. Your code calls the WebDriver library, which sends commands to a driver program for that browser, and the driver carries them out. WebDriver is a web standard, so the same test can run in Chrome, Firefox, Edge and Safari, and you can write it in Java, Python, C#, JavaScript or Ruby. Current versions find or download a matching driver by themselves, so you seldom install one by hand. Always end with `quit()`, also when the test fails. `close()` closes only the current window, and browsers left behind slowly fill the memory of a build server.

```python
from selenium import webdriver

driver = webdriver.Chrome()
try:
    driver.get("https://shop.example.com")
    assert "Shop" in driver.title
finally:
    driver.quit()
```

Question: Why does the example call quit in a finally block?
Answer: The finally block runs even when a check fails, so the browser and its driver always stop. Without it, each failed test leaves a browser running that uses memory.

## Finding elements that stay findable
Before you can click something you must find it. Selenium offers several strategies: id, name, CSS selector, link text and XPath. An id is a good choice when it is unique and written by a person. Ids made by a tool may change with each build. A test attribute such as `data-testid` is stable, because developers know that tests use it. CSS selectors cover most other needs. XPath can also search by text or go from a child up to its parent, but a long path from the top of the page breaks with any layout change. `find_element` raises an error if nothing matches, while `find_elements` returns an empty list, which is useful to check that something is absent.

```python
from selenium.webdriver.common.by import By

driver.find_element(By.ID, "email").send_keys("sam@example.com")
driver.find_element(By.CSS_SELECTOR, "[data-testid='sign-in']").click()

errors = driver.find_elements(By.CSS_SELECTOR, ".error")
assert errors == []
```

Question: How do you check that no error message is shown, and why not with find_element?
Answer: Use find_elements, which returns an empty list when nothing matches. The single version raises an exception when the element is missing, so absence would look like a failure.

# Intermediate

## Explicit waits instead of pauses
A page may load data after it appears, so an element you need may not exist yet. A fixed `time.sleep(5)` wastes time when the page is fast and still fails when it is slow. An explicit wait checks a condition again and again until it is true or the time limit passes. Choose the condition that you really need. "Present" means the element is in the page, "visible" means it is shown, and "clickable" means visible and enabled. Selenium also has an implicit wait, which applies to every search. Do not combine the two, because the times can add up in ways that are hard to predict. Most teams use only explicit waits.

```python
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

wait = WebDriverWait(driver, timeout=10)
button = wait.until(EC.element_to_be_clickable((By.ID, "pay")))
button.click()
wait.until(EC.visibility_of_element_located((By.ID, "receipt")))
```

Question: Why is an explicit wait both faster and more reliable than a fixed pause?
Answer: It goes on as soon as the condition is true, so fast pages lose no time. On a slow page it keeps checking up to the limit, while a fixed pause may simply be too short.

## Page objects keep tests readable
A page object is a class for one page or one part of it. It holds the locators and offers methods named after what a user does, such as `sign_in`. Tests then read like a story, and when the page changes you fix one class and not forty tests. Keep checks about business results in the tests, and keep only finding and acting in the page object. A method that leads to another page can return the object for that page. The trap is one huge class for a whole application, or a method for every single element. Model what users do, and split out parts that repeat, such as a header or a date picker.

```python
from selenium.webdriver.common.by import By


class LoginPage:
    EMAIL = (By.ID, "email")
    PASSWORD = (By.ID, "password")
    SUBMIT = (By.CSS_SELECTOR, "button[type='submit']")

    def __init__(self, driver):
        self.driver = driver

    def sign_in(self, email, password):
        self.driver.find_element(*self.EMAIL).send_keys(email)
        self.driver.find_element(*self.PASSWORD).send_keys(password)
        self.driver.find_element(*self.SUBMIT).click()
        return HomePage(self.driver)
```

Question: What do you gain from page objects when the design of a page changes?
Answer: The locators for that page are in one class, so you update them in one place. The tests call methods such as sign_in and need no change, as long as users still do the same thing.

# Advanced

## Stale elements and changing pages
In Selenium, an element object is a reference to one exact node in the page. If a script replaces that node, even with one that looks the same, the reference is dead and the next use raises a stale element error. Frameworks that redraw parts of the page cause this often. It explains tests that find a button, wait for something else and then fail on the click. The cure is to find the element again when you use it, so store the locator and not the element.

Repeating the whole test hides the problem, and catching the error around every line hides other mistakes. Wait instead for a sign that the update has finished, such as a loading mark that disappears or new text that appears. When you know that a redraw is coming, take the old element, trigger the change, wait until the old one is stale, and then find the new one.

```python
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

wait = WebDriverWait(driver, 10)
old_row = driver.find_element(By.CSS_SELECTOR, "#orders tr")
driver.find_element(By.ID, "refresh").click()
wait.until(EC.staleness_of(old_row))
new_row = wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "#orders tr")))
```

Question: What causes a stale element error even though the button is clearly visible on the page?
Answer: The page replaced the node after the test found it. The visible button is a new node, while the test still holds a reference to the old one, so you must find it again.

## Running at scale with Grid
Browser tests are slow, so large suites run in parallel. Selenium Grid takes requests for browser sessions and passes them to machines, called nodes, that have the wanted browser and system. Your test uses a remote driver with the address of the Grid, and the rest of the code stays the same. Each parallel test needs its own driver, since a shared driver mixes the steps of two tests. Each test also needs its own data.

Every command is a network call, so a Grid far away makes tests with many small steps slow. Sessions that never end occupy places until a timeout, so always quit. More machines do not repair unstable tests. They only produce unstable results faster. Before you add nodes, ask which checks could move to API or unit tests, and keep browser tests for the journeys that matter. Never leave a Grid open to the internet, because it lets anyone run a browser inside your network.

```python
from selenium import webdriver

options = webdriver.FirefoxOptions()
driver = webdriver.Remote(
    command_executor="http://grid.internal.example.com:4444",
    options=options,
)
try:
    driver.get("https://shop.example.com")
finally:
    driver.quit()
```

Question: A team doubles its Grid nodes, but the test runs are still unreliable. Why was this to be expected?
Answer: More nodes give more speed, not more stability. Failures from shared data, missing waits or a shared driver stay, and more parallel tests can even make them more frequent.
