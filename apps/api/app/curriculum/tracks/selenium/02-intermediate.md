---
title: Going further
level: intermediate
---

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

### Key points

- It goes on as soon as the condition is true, so fast pages lose no time.

### Questions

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

### Key points

- The locators for that page are in one class, so you update them in one place.

### Questions

Question: What do you gain from page objects when the design of a page changes?
Answer: The locators for that page are in one class, so you update them in one place. The tests call methods such as sign_in and need no change, as long as users still do the same thing.
