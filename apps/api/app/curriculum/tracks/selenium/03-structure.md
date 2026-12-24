---
title: Structure for a growing suite
level: intermediate
---

## Selenium with pytest
Until now each script created its own browser and closed it. With thirty tests you want a runner that starts and stops browsers, reports failures and keeps evidence. pytest does this well with **fixtures**: functions that prepare something for a test and clean it up. (In Java, JUnit or TestNG play this role.)

### The driver as a fixture

```python
# conftest.py
import pytest
from selenium import webdriver


def pytest_addoption(parser):
    parser.addoption("--browser", default="chrome", choices=["chrome", "firefox"])
    parser.addoption("--headed", action="store_true")
    parser.addoption("--base-url", default="http://localhost:8000")


def create_driver(name, headed):
    if name == "firefox":
        options = webdriver.FirefoxOptions()
        if not headed:
            options.add_argument("-headless")
        return webdriver.Firefox(options=options)
    options = webdriver.ChromeOptions()
    if not headed:
        options.add_argument("--headless=new")
    options.add_argument("--window-size=1280,900")
    return webdriver.Chrome(options=options)


@pytest.fixture
def driver(request):
    config = request.config
    driver = create_driver(config.getoption("browser"), config.getoption("headed"))
    yield driver
    driver.quit()


@pytest.fixture
def base_url(request):
    return request.config.getoption("base_url")
```

A test asks for `driver` as a parameter. The part after `yield` runs after the test, also when it fails, so no browser stays behind. Now one command chooses the browser and the system under test:

```bash
pytest --browser firefox --base-url https://staging.example.com
```

Never write an address into a test. The same tests should run on a laptop, on the build server and against a test system.

```python
# test_shop.py
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


def test_add_to_cart(driver, base_url):
    driver.get(f"{base_url}/shop.html")
    driver.find_element(By.CSS_SELECTOR, "[data-sku='p2'] button").click()
    WebDriverWait(driver, 5).until(
        EC.text_to_be_present_in_element((By.ID, "status"), "1 in cart")
    )
```

### One browser per test, or one for all?

Starting a browser takes about a second. It is tempting to share one with `scope="session"`. But then cookies, storage and open windows of one test are present in the next, and you get failures that depend on the order. Begin with one browser for each test. If the time really matters, share the browser within one file and delete the state before each test:

```python
@pytest.fixture
def clean(shared_driver, base_url):
    shared_driver.get(base_url)
    shared_driver.delete_all_cookies()
    shared_driver.execute_script("localStorage.clear(); sessionStorage.clear()")
    return shared_driver
```

You must open the site first, because cookies and storage belong to the address that is open. This cleanup never covers everything, and running tests in parallel usually gains more than sharing.

### Evidence when a test fails

A failure on the build server without a picture costs you an hour. pytest has a hook that sees the result of each test. Use it to save a screenshot, the address and the page:

```python
# conftest.py, continued
from pathlib import Path


@pytest.hookimpl(wrapper=True)
def pytest_runtest_makereport(item, call):
    report = yield
    driver = item.funcargs.get("driver")
    if report.when == "call" and report.failed and driver:
        folder = Path("artifacts")
        folder.mkdir(exist_ok=True)
        driver.save_screenshot(str(folder / f"{item.name}.png"))
        source = f"<!-- {driver.current_url} -->\n{driver.page_source}"
        (folder / f"{item.name}.html").write_text(source, encoding="utf-8")
    return report
```

`item.funcargs` contains the fixtures of the test, and `call` is the phase of the test itself, in contrast to setup and cleanup. The hook runs before the driver is closed. Let the build server keep the folder `artifacts`.

### Running selected tests

Mark browser tests, for example with `@pytest.mark.browser`, so that developers can run the fast tests alone. With parametrize you check the same journey with several inputs. But remember that each case opens a browser. Ten cases of a rule belong into a unit test.

### Exercise

You want to run the same tests with Chrome and Firefox in one call. Change the fixture `driver` so that every test runs in both.

### Solution

```python
@pytest.fixture(params=["chrome", "firefox"])
def driver(request):
    driver = create_driver(request.param, request.config.getoption("headed"))
    yield driver
    driver.quit()
```

A fixture with `params` runs each test once for each value, and the report shows `test_add_to_cart[firefox]`. The time doubles. Most teams therefore run all tests in one browser on each change, and the other browsers at night.

### Key points

- Create the driver in a fixture, and quit it after `yield`.
- Take the browser and the address from command line options.
- One browser for each test keeps tests independent.
- Save a screenshot, the address and the page source when a test fails.

### Questions

Question: How do you make sure that the browser is closed even if a test fails?
Answer: I create it in a fixture and call quit after yield, since pytest runs this part in any case. In JUnit it belongs in the method with AfterEach. Without a framework I use try and finally.

Question: Should all tests share one browser to save time?
Answer: I avoid it, because cookies, storage and windows remain and tests begin to depend on their order. A new browser takes about a second. If I need more speed, I run tests in parallel, each with its own browser.

Question: How do you find out why a browser test failed on the build server?
Answer: The suite saves a screenshot, the address, the page source and, if possible, the console log at the moment of the failure, and the build keeps them. With the time and a request ID, I can also search the log of the server. Then I repeat it locally with the same browser size and version.

Question: How do you run the same suite against different environments?
Answer: The base address and the accounts come from command line options or environment variables, never from the test code. The same tests then run locally, on the build server and on staging. Passwords come from the secret store of the build system.

## Page objects and components
Forty tests contain the locator of the login button. The button gets a new ID, and forty tests must be changed. The usual answer to this problem is the **page object**: a class that knows one page, with its locators and with methods named after what a user does there.

### A first page object

```python
# pages.py
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


class ShopPage:
    STATUS = (By.ID, "status")

    def __init__(self, driver, base_url):
        self.driver = driver
        self.url = f"{base_url}/shop.html"

    def open(self):
        self.driver.get(self.url)
        return self

    def add(self, sku):
        button = (By.CSS_SELECTOR, f"[data-sku='{sku}'] button")
        wait = WebDriverWait(self.driver, 5)
        wait.until(EC.element_to_be_clickable(button)).click()
        return self

    def wait_for_items(self, count):
        wait = WebDriverWait(self.driver, 5)
        text = f"{count} in cart"
        wait.until(EC.text_to_be_present_in_element(self.STATUS, text), text)
```

```python
# test_cart.py
from pages import ShopPage


def test_two_products(driver, base_url):
    shop = ShopPage(driver, base_url).open()

    shop.add("p1").add("p2")

    shop.wait_for_items(2)
```

The test reads like an instruction for a person. It contains no locator and no wait. If the page changes, you repair one class. Note that locators are stored, not elements. An element that was found in the constructor would be stale after the next redraw.

### Rules that keep page objects useful

- **Name methods after intentions**: `sign_in(email, password)`, not `type_email`, `type_password` and `click_button`.
- **Checks belong to the test.** The page object offers information, such as `error_text()`, and the test decides what is right. A wait inside the page object is fine, because it says "ready".
- **A method that leads to another page returns its object**, for example `return OrderPage(self.driver)`. The editor then offers the right methods.
- **Do not wrap everything.** Add a method when a test needs it.
- **No inheritance tower.** A small base class with `wait` and `open` is enough.

### Components

Real pages consist of parts that repeat: a header, a table, a date picker. One class for the whole page becomes huge, and the header is copied into each. Build **components**. A component gets a root element and searches only inside of it:

```python
class ProductRow:
    def __init__(self, root):
        self.root = root

    @property
    def name(self):
        return self.root.find_element(By.CSS_SELECTOR, "td:first-child").text

    @property
    def price(self):
        return int(self.root.find_element(By.CLASS_NAME, "price").text)

    @property
    def available(self):
        return self.root.find_element(By.TAG_NAME, "button").is_enabled()


class ProductTable:
    def __init__(self, driver):
        self.driver = driver

    def rows(self):
        found = self.driver.find_elements(By.CSS_SELECTOR, "#products tr")
        return [ProductRow(root) for root in found]


def test_ink_is_sold_out(driver, base_url):
    driver.get(f"{base_url}/shop.html")
    rows = {row.name: row for row in ProductTable(driver).rows()}
    assert rows["Ink"].price == 7
    assert not rows["Ink"].available
```

`rows()` searches again at every call. Take the rows just before you use them, and do not keep them over an action that redraws the table.

### Other forms

Some teams use the **screenplay pattern**: actors have abilities and perform tasks, such as `ana.attempts_to(AddToCart("p1"))`. It suits very large suites with several roles, but it needs more code and more explanation. Others write plain functions, such as `add_to_cart(driver, "p1")`. For ten tests this is the best solution. The aim is always the same: locators in one place, and tests in the language of the user.

Selenium has an older helper named `PageFactory`, above all in Java, which fills fields with elements by annotations. Many teams have given it up, because plain locators are simpler and cause fewer stale elements.

### Exercise

Write a page object `LoginPage` with a method for a successful login, which returns `HomePage`, and one for a failed login, which returns the error text.

### Solution

```python
class LoginPage:
    EMAIL = (By.ID, "email")
    PASSWORD = (By.ID, "password")
    SUBMIT = (By.CSS_SELECTOR, "button[type='submit']")
    ERROR = (By.CSS_SELECTOR, "[role='alert']")

    def __init__(self, driver):
        self.driver = driver
        self.wait = WebDriverWait(driver, 10)

    def _submit(self, email, password):
        self.driver.find_element(*self.EMAIL).send_keys(email)
        self.driver.find_element(*self.PASSWORD).send_keys(password)
        self.driver.find_element(*self.SUBMIT).click()

    def sign_in(self, email, password):
        self._submit(email, password)
        self.wait.until(EC.url_contains("/home"))
        return HomePage(self.driver)

    def fail_to_sign_in(self, email, password):
        self._submit(email, password)
        return self.wait.until(EC.visibility_of_element_located(self.ERROR)).text
```

Two methods are better than one with a switch, because each waits for something else. `*self.EMAIL` unpacks the tuple into the two arguments of `find_element`.

### Key points

- A page object holds locators and offers what a user can do, so a change of the page needs one repair.
- Checks about results stay in the test.
- Store locators, not elements.
- Use components with a root element for parts that repeat.

### Questions

Question: What do you gain from page objects when the design of a page changes?
Answer: The locators of the page are in one class, so I update them in one place. The tests call methods such as sign_in and need no change, as long as users still do the same thing. The tests are also much easier to read.

Question: Should a page object contain assertions?
Answer: Checks about the business result belong in the test, so that a reader sees what is verified and the page object can be used in several situations. Waiting for the page to be ready inside a method is fine. The page object returns information, and the test judges it.

Question: How do you handle a header that appears on every page?
Answer: I write a component class for it, with its own root element and methods such as search or sign_out. Page objects contain or return this component. So its locators exist only once, without a base class that knows everything.

Question: What is wrong with finding all elements in the constructor of a page object?
Answer: They may not be loaded at that moment, and after a redraw they are stale. I store locators and search at the time of use, together with a wait.

## Test data and shortcuts to the right state
A test wants to check that a customer can cancel an order. Through the browser it would have to register, confirm the email, sign in, search, buy and pay, and only then cancel. This takes a minute, and if the search is broken, the cancel test fails as well. Good suites reach the starting point by a shorter way and use the browser only for the part that they test.

### Prepare through the API

```python
# conftest.py
import uuid

import pytest
import requests


@pytest.fixture
def customer(base_url):
    email = f"ui-{uuid.uuid4().hex[:8]}@example.com"
    body = {"email": email, "password": "Test-pass-1"}
    answer = requests.post(f"{base_url}/api/test/users", json=body, timeout=10)
    answer.raise_for_status()
    yield {**body, "id": answer.json()["id"]}
    requests.delete(f"{base_url}/api/test/users/{answer.json()['id']}", timeout=10)
```

Each test gets its own new customer. The random part in the email makes collisions extremely unlikely, also with tests on other machines. If the application has no suitable interface, a small one for test systems is worth building. It must be **impossible** to reach in production.

`raise_for_status` matters. If the preparation fails, you want to see an error in the fixture and not a strange failure on some page.

### Signing in without the form

Test the login form in one or two tests. All others may start with a session. Most sites keep it in a cookie:

```python
@pytest.fixture
def signed_in(driver, base_url, customer):
    answer = requests.post(
        f"{base_url}/api/login",
        json={"email": customer["email"], "password": customer["password"]},
        timeout=10,
    )
    answer.raise_for_status()
    driver.get(f"{base_url}/robots.txt")
    for cookie in answer.cookies:
        driver.add_cookie({"name": cookie.name, "value": cookie.value, "path": "/"})
    driver.get(f"{base_url}/home")
    return driver
```

You can set cookies only for the site that is **open**. So the fixture first opens a small file of the site, sets the cookies and then opens the real page. If the application keeps its token in local storage, set it there with `execute_script`. Some applications tie the session to the browser, for example to its user agent. Then sign in through the form once and reuse the cookies within the same test.

### Rules for data

1. **Every test creates what it changes.** Shared accounts are the most common reason for tests that fail only in parallel runs.
2. **Do not count on emptiness.** "The list has exactly one entry" fails if others work on the system. Search for **your** entry by its unique name.
3. **Fixed data only if nobody changes it**, such as a list of countries.
4. **No real customers, no real mail addresses, no real cards.** Use `example.com` and the test cards of the payment provider.
5. **Passwords for test systems come from outside**, through environment variables.

### Cleaning up

Deleting after the test is polite, but it does not always happen, for example when the build is stopped. So do not build on it. Unique names make remains harmless, and a nightly job removes everything whose name begins with `ui-`. Best of all is a system that is created new for each run.

### Emails and other channels

"The customer receives a link" is hard to test with a real mailbox. In test systems, let the application send to a local mail catcher with an interface, read the newest mail to your unique address there, take the link and open it in the browser. For codes from a second factor, a test system usually has a fixed secret, from which the test can calculate the code.

### Exercise

A test opens the order list and checks that the first row is the order that it has just created. On the shared staging system it fails now and then. Why, and what do you change?

### Solution

Another test or a colleague created an order a second later, and that one is now in the first row. The assumption "I am alone" is wrong. Take the number of your own order from the answer of the API or from the confirmation page, and search for the row with this number: `//tr[td[normalize-space()='A-1042']]`. If the test is really about the sorting, create two orders for a customer of your own and compare their positions in the list of this customer.

### Key points

- Prepare data through the API, and use the browser only for the part under test.
- Give each test its own user and data with unique names.
- Set session cookies after opening a page of the same site.
- Do not rely on cleanup or on being alone on the system.

### Questions

Question: How do you avoid signing in through the form in every test?
Answer: The fixture calls the login interface over HTTP, opens a small page of the site and adds the session cookie to the browser. For tokens in local storage I set them with a script. One or two tests still use the form, so that it is covered.

Question: Why can add_cookie fail right after the browser was started?
Answer: A cookie can be set only for the domain of the present page, and a new browser shows an empty page. I first open any page of the site, preferably a small one, then add the cookies and load the page that I need.

Question: Two tests fail only when they run at the same time. What is your first suspicion?
Answer: They share data, for example one account whose cart both of them change. I give each test its own user with a unique name. If they need a limited resource, I run them one after the other or make the resource available several times.

Question: What are the advantages of preparing data through an API instead of the user interface?
Answer: It is much faster and more stable, and the test fails only for reasons that belong to its subject. If the registration is broken, only the registration test fails and not two hundred others.
