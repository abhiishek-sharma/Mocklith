---
title: The basics
level: basic
---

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

### Key points

- The finally block runs even when a check fails, so the browser and its driver always stop.

### Questions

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

### Key points

- Use find_elements, which returns an empty list when nothing matches.

### Questions

Question: How do you check that no error message is shown, and why not with find_element?
Answer: Use find_elements, which returns an empty list when nothing matches. The single version raises an exception when the element is missing, so absence would look like a failure.
