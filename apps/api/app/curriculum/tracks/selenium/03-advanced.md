---
title: In depth
level: advanced
---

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

### Key points

- The page replaced the node after the test found it.

### Questions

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

### Key points

- More nodes give more speed, not more stability.

### Questions

Question: A team doubles its Grid nodes, but the test runs are still unreliable. Why was this to be expected?
Answer: More nodes give more speed, not more stability. Failures from shared data, missing waits or a shared driver stay, and more parallel tests can even make them more frequent.
