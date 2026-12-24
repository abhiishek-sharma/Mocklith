---
title: Running at scale
level: advanced
---

## Browser options, headless mode and the build server
On your laptop you see the browser. A build server has no screen. The same test then behaves a little differently: another window size, another language, other fonts, less speed. Most "it works on my machine" cases with browser tests come from these differences. So set them yourself instead of leaving them to chance.

### Options

```python
from selenium import webdriver

options = webdriver.ChromeOptions()
options.add_argument("--headless=new")
options.add_argument("--window-size=1280,900")
options.add_argument("--lang=en-US")
options.accept_insecure_certs = True
options.set_capability("goog:loggingPrefs", {"browser": "ALL"})
driver = webdriver.Chrome(options=options)
```

| Option | Purpose |
|---|---|
| `--headless=new` | run without a window |
| `--window-size=1280,900` | fixed size, since headless starts with a small one |
| `--lang=en-US` | language of the browser |
| `accept_insecure_certs` | accept self made certificates of a test system |
| `page_load_strategy` | when `get` returns |
| `binary_location` | use a certain browser file |

**Headless** means that the browser draws the page without showing it. In current Chrome it is the same browser, so results are close to normal use. If a test fails only headless, look at the window size first. On a narrow page the menu may be folded, and your link is invisible.

A named capability, such as the browser version, is chosen like this: `options.browser_version = "stable"`. Selenium Manager then provides this version.

### In a container

Most build servers run jobs in containers. Two problems with Chrome appear there again and again:

- **Shared memory.** Chrome uses `/dev/shm`, and Docker gives a container only 64 MB of it. Tabs then crash with `session deleted because of page crash`. Start the container with `--shm-size=2g`, or use the option `--disable-dev-shm-usage`.
- **The sandbox.** Chrome refuses to start as root. The better way is to run as a normal user. Many people set `--no-sandbox` instead. That switches off a protection, so do it only for pages that you trust.

The project publishes ready images with browser and driver:

```bash
docker run -d -p 4444:4444 -p 7900:7900 --shm-size=2g \
  selenium/standalone-chrome:latest
```

Tests connect to port 4444. On port 7900 you can **watch** the browser in your own browser, which is a great help while searching. For stable builds write a fixed version instead of `latest`. Otherwise a new browser version can turn your build red overnight.

### A build job

```yaml
jobs:
  browser-tests:
    runs-on: ubuntu-latest
    services:
      chrome:
        image: selenium/standalone-chrome:4
        options: --shm-size=2g
        ports: ["4444:4444"]
    steps:
      - uses: actions/checkout@v4
      - run: python -m pip install -r requirements.txt
      - run: docker compose up -d --wait shop
      - run: pytest tests/browser --junitxml=report.xml
      - if: failure()
        run: tar czf artifacts.tgz artifacts
```

Three points are important in any system: the application must be **ready** before the tests begin (`--wait` waits for its health check), the report is kept in a format that the server can show, and the screenshots are kept after a failure. If the browser is in one container and the application in another, `localhost` in the browser means the container of the browser. Use the name of the service in the base address.

### Which browsers?

Look at the statistics of your own users. Usually it is enough to run all tests in one browser on each change, and the most important journeys in Firefox, Safari and Edge at night. Chrome and Edge share the same engine, so differences between them are rare. Safari runs only on macOS, where you turn on remote automation once with `safaridriver --enable`.

### Exercise

A test clicks on "Reports" in the menu. It passes on the laptop. On the server it fails with `ElementNotInteractableException`. The screenshot shows a page with a menu button in the corner and no menu. What happened, and what are two solutions?

### Solution

The headless browser started with a small window, and the page shows its layout for narrow screens, in which the menu is folded. The link exists in the page but is hidden, so it is "not interactable". Solution one: set the window size to that of a normal computer. Solution two: if phones matter, write a separate test with a narrow window that opens the menu first. Then both layouts are covered on purpose and not by accident.

### Key points

- Set the window size, language and browser version yourself, so that laptop and server behave alike.
- In containers give Chrome enough shared memory and run it as a normal user.
- Ready images contain browser and driver, and fixed versions keep the build stable.
- Wait until the application is ready, and keep screenshots after failures.

### Questions

Question: What does headless mean, and what do you watch out for?
Answer: The browser runs without a visible window, which is needed on servers without a screen. I set the window size, because the default is small and may show the layout for phones. In current Chrome the headless mode is the real browser, so other differences are rare.

Question: Chrome crashes in a Docker container with "page crash". What is the usual cause?
Answer: The shared memory in /dev/shm is limited to 64 MB in a container, which is too little for Chrome. I start the container with a larger shm-size or tell Chrome not to use it. I also check the memory limit of the container.

Question: The build has been red since this morning, and nobody has changed anything. What do you check?
Answer: Whether something without a fixed version has changed, above all the browser or the image with the tag latest. I compare the versions in the logs of the last good and the first bad run. Then I fix the version and test the new one separately.

Question: How do you decide in which browsers the tests run?
Answer: By the browsers of our users and by the cost. Every change runs in one browser. The most important journeys run in the others each night, because most functional bugs appear in all browsers and only layout and some interfaces differ.

## Selenium Grid and parallel tests
A browser test takes ten seconds. Three hundred of them take fifty minutes, one after the other. Browser tests profit from running side by side more than any others, because most of the time they only wait. One computer can handle a handful of browsers. For more you need several machines and somebody who distributes the work. That is **Selenium Grid**.

### Parallel on one machine

With pytest, the plugin pytest-xdist starts several worker processes:

```bash
pytest tests/browser -n 4
```

Each process runs its own tests with its own driver. The condition is that tests share nothing: no driver, no account, no download folder, no fixed port. In Java, JUnit or TestNG run tests in threads. There, one driver must never be used by two threads, so it is kept for each thread, for example in a `ThreadLocal`.

How many? A rough rule is one browser for each processor core and about one gigabyte of memory for each. Too many slow each other down until time limits are exceeded, and then the suite becomes flaky.

### The Grid

Your test no longer starts a local browser. It asks the Grid for one:

```python
from selenium import webdriver

options = webdriver.FirefoxOptions()
options.platform_name = "linux"
driver = webdriver.Remote(
    command_executor="http://grid.internal.example.com:4444",
    options=options,
)
```

The options describe what you need: browser, version, platform. Everything else in the test stays the same.

A Grid can be started in three ways:

| Mode | Use |
|---|---|
| Standalone | everything in one process, for one machine |
| Hub and nodes | one entry point, and machines that offer browsers |
| Distributed | each part on its own, for very large installations |

```yaml
services:
  hub:
    image: selenium/hub:4
    ports: ["4444:4444"]
  chrome:
    image: selenium/node-chrome:4
    shm_size: 2g
    environment:
      SE_EVENT_BUS_HOST: hub
      SE_NODE_MAX_SESSIONS: "2"
    depends_on: [hub]
```

`docker compose up -d --scale chrome=5` gives ten places for sessions. Inside, a **router** receives all requests, a **queue** holds new sessions until a place is free, the **distributor** picks a node, and the **session map** remembers which session runs where. The page at port 4444 shows nodes and running sessions.

### What becomes important

- **Quit.** A driver that is not closed occupies its place until a time limit ends the session, after five minutes by default. A few such tests block the whole Grid.
- **Distance.** Every command is a network request. If the Grid is far away, a test with 300 small steps becomes slow. Fetch a table with one `execute_script` instead of 300 calls of `find_element`.
- **Files.** A file on your machine does not exist on the node. For uploads, set the file detector once:

```python
from selenium.webdriver.remote.file_detector import LocalFileDetector

driver.file_detector = LocalFileDetector()
```

- **Safety.** Anyone who reaches the Grid can start browsers inside your network and open internal pages. Never make it reachable from the internet.

Instead of running a Grid, you can rent one. Providers offer many browsers and real phones through the same address style. That is practical for rare browsers. Think about cost, the distance and whether your test data may leave the company.

### More machines do not cure flaky tests

They only produce unstable results faster. Parallel running makes shared data and missing waits visible that were hidden before. Repair the tests first. And before you order more machines, ask how many of the 300 tests could be checked without a browser.

### Exercise

Your Grid has 10 places, and the build runs with 20 workers. Tests often fail with `SessionNotCreatedException` after a long time. Explain, and name two measures.

### Solution

Ten sessions run, and ten more wait in the queue. If a place does not become free within the limit of the queue, the request fails. It gets worse when tests do not quit and their places stay occupied. Measures: use at most as many workers as places, and make sure that `quit` runs in a fixture. If that is not enough, add nodes. The page of the Grid shows whether sessions are open that no longer belong to a running test.

### Key points

- Browser tests mostly wait, so running them in parallel saves the most time.
- Every parallel test needs its own driver and its own data.
- With Grid, only the creation of the driver changes, to `webdriver.Remote`.
- Always quit, keep the Grid near and private, and use a file detector for uploads.

### Questions

Question: What is Selenium Grid, and when do you use it?
Answer: It takes requests for browser sessions and distributes them to machines that offer the wanted browser and platform. I use it when one machine is not enough for the parallel tests or when I need browsers on other systems. The test only changes from a local driver to a remote one.

Question: A team doubles its Grid nodes, but the test runs are still unreliable. Why was this to be expected?
Answer: More nodes give more speed, not more stability. Failures from shared data, missing waits or a shared driver stay, and more tests at the same time can even make them more frequent. The causes must be repaired in the tests or in the product.

Question: What must you consider when browser tests run in parallel?
Answer: Each test needs its own driver, its own user and its own files. The number of browsers must fit the processor and memory. In Java, the driver is kept for each thread. I also check that the test system can handle the load, since otherwise I test its limits instead of its functions.

Question: Your upload test works locally and fails on the Grid. Why?
Answer: The path points to a file on my machine, but the browser runs on a node where this file does not exist. With LocalFileDetector, the library sends the file to the node first and uses the path there.

## Inside WebDriver: the protocol and BiDi
Errors such as `invalid session id` or `session not created` come from the layer below your library. When you know this layer, you can read such messages, and you understand what Selenium can and cannot do.

### Every command is an HTTP request

The W3C standard defines a small REST interface. Your library translates each method into a request to the driver:

| Method in Python | Request |
|---|---|
| `webdriver.Chrome()` | `POST /session` |
| `driver.get(url)` | `POST /session/{id}/url` |
| `driver.find_element(...)` | `POST /session/{id}/element` |
| `element.click()` | `POST /session/{id}/element/{element id}/click` |
| `element.text` | `GET /session/{id}/element/{element id}/text` |
| `driver.quit()` | `DELETE /session/{id}` |

You can talk to a driver without any library. Start `chromedriver --port=9515` and send this:

```bash
curl -s -X POST http://localhost:9515/session \
  -H "Content-Type: application/json" \
  -d '{"capabilities": {"alwaysMatch": {"browserName": "chrome"}}}'
```

The answer contains a **session ID**, which is part of all later requests. The search for an element looks like this:

```json
{"using": "css selector", "value": "#email"}
```

The answer is a reference, a random text such as `f.3A9C.d.8E1.e.12`, and nothing more. Now several things are clear. An element object in your program is only this ID. That is why it can be stale. The standard knows five strategies: CSS selector, XPath, link text, partial link text and tag name. The library turns `By.ID` and `By.NAME` into CSS selectors.

### Reading typical errors

| Message | Meaning |
|---|---|
| `session not created` | the driver cannot start the browser, or the versions do not fit |
| `invalid session id` | the session is over: `quit` was called or the browser crashed |
| `no such window` | the present window was closed, and nobody has switched |
| `element not interactable` | it is there but cannot be used, for example hidden |
| `chrome not reachable` | the browser process is gone |

The driver answers with an error name and a status, and the library makes an exception of it.

### One direction only

HTTP has a limit: the client asks, and the server answers. The browser cannot report by itself "an error appeared in the console" or "a request was sent". So classic WebDriver does not see the network and the console. Chrome has a protocol of its own for its developer tools, the Chrome DevTools Protocol (CDP). Selenium can use it, but it works only in browsers with this engine and changes from version to version.

### WebDriver BiDi

The standard solution is **WebDriver BiDi**, for "bidirectional". It uses a WebSocket, a connection in which both sides can send at any time. You turn it on with an option:

```python
from selenium import webdriver

options = webdriver.ChromeOptions()
options.enable_bidi = True
driver = webdriver.Chrome(options=options)

messages = []
driver.script.add_console_message_handler(
    lambda entry: messages.append(entry.text)
)
driver.get("http://localhost:8000/shop.html")
driver.execute_script("console.log('hello from the page')")
WebDriverWait(driver, 5).until(lambda _: messages)
assert messages == ["hello from the page"]
```

The page sends the message to your program while it runs. In the same way you can receive JavaScript errors with `add_javascript_error_handler`, and functions for the network let you watch, change or block requests. This part of the library is still growing, so look at the documentation of your version for the exact methods. Classic commands and BiDi work together in one session.

A practical use is a rule for the whole suite: collect all JavaScript errors in the driver fixture, and let the test fail at the end if there are any. You then find faults that no locator shows.

### Compared with newer tools

Tools such as Playwright keep one permanent connection to the browser and check inside the page whether an element is ready before they act. That is why they need fewer explicit waits. Cypress runs its tests inside the browser itself. Selenium stays strong where a standard counts: real Safari, many languages, old browsers, phones through Appium, and large existing suites. Knowing the difference is more useful in an interview than defending one tool.

### Exercise

A test with a remote driver ends with `InvalidSessionIdException` in the cleanup, in the line `driver.quit()`. The test itself reported a timeout before. What are two possible reasons?

### Solution

The session was already over when `quit` was called. Either somebody called `quit` before, for example a page object that closes the browser itself. Or the browser crashed during the test, for example because of too little shared memory in the container. The timeout before that fits the second reason: the page did not answer any more. Look for a crash message in the driver log and check the memory. On a Grid there is a third reason: the session was idle for too long, and the Grid ended it. The error in the cleanup is only the result.

### Key points

- Each method of the library is one HTTP request of the W3C standard to the driver.
- An element in your program is only an ID that the driver knows.
- Classic WebDriver cannot receive events. BiDi adds a connection in both directions for console, errors and network.
- `session not created` and `invalid session id` point to the browser or driver, not to your locators.

### Questions

Question: What happens between element.click() in your code and the click in the browser?
Answer: The library sends an HTTP POST with the session ID and the element ID to the driver. The driver scrolls the element into view, checks that it can be used and that nothing covers its middle, and creates the click in the browser. An error comes back as a name and becomes an exception.

Question: What is WebDriver BiDi, and which problem does it solve?
Answer: It is a W3C standard for a connection in both directions over a WebSocket. With classic WebDriver only the client can ask. With BiDi the browser can report events, such as console messages, JavaScript errors and network requests, and tests can intercept requests, in all browsers that support it.

Question: Why does "session not created" appear, and what do you do?
Answer: The driver could not start a browser for the wanted options. Usual reasons are a driver that does not fit the browser version, a missing browser, or a wrong path. I compare the versions in the message, let Selenium Manager choose the driver, or use an image in which both fit.

Question: How does Selenium differ from Playwright in its architecture?
Answer: Selenium sends each command as a separate HTTP request of a standard to a driver from the browser vendor. Playwright keeps one open connection to the browser and waits automatically before each action. Selenium supports more languages, real Safari and old browsers. Playwright needs less waiting code.

## Finding the cause of a failing browser test
The build says: `test_checkout failed: TimeoutException`. That can mean a bug in the shop, a mistake in the test, a slow machine or a changed page. People who guess change the time limit from 10 to 30 seconds. This lesson shows a way that leads to the cause.

### Sort the failure first

| Kind | Sign | Who acts |
|---|---|---|
| Product fault | the picture shows a real error, and you can repeat it by hand | developers |
| Outdated test | the page was changed on purpose | whoever maintains the test |
| Timing fault in the test | passes when repeated or run slowly | tests |
| Environment | many tests fail at the same time | operations |

Look at the whole run before you look at one test. If 80 tests failed at 10:14, the test system was probably down, and you need not read 80 traces.

### Evidence in this order

1. **The screenshot.** A login page instead of the shop? An error 500? A cookie banner in front of everything?
2. **The address** at the moment of the failure.
3. **The message.** Which condition was not fulfilled? With texts of your own in `until`, you see this at once.
4. **The console of the browser.** `driver.get_log("browser")` works in Chrome if logging was turned on in the options. A JavaScript error explains why a button does nothing.
5. **The log of the server** at this time.

### Read the exception

| Exception | First thought |
|---|---|
| `NoSuchElementException` | not there yet, wrong frame or window, locator outdated |
| `TimeoutException` | the condition never came true, so look at the screenshot |
| `StaleElementReferenceException` | the page was redrawn, search later |
| `ElementClickInterceptedException` | something lies on top, the message names it |
| `ElementNotInteractableException` | hidden or without size, perhaps a second hidden copy was found |
| `InvalidSelectorException` | a typing error in CSS or XPath |
| `UnexpectedAlertPresentException` | a dialog is open |

`ElementNotInteractableException` has a common hidden reason: many pages contain a form twice, one for wide and one for narrow screens. Your locator finds the first one, and it is the invisible one.

### Repeat it on purpose

If a test fails once in twenty runs, make it fail more often. Run it in a loop. Run several copies at the same time, so that the machine becomes slow. In Chrome you can slow down the network through the developer protocol:

```python
driver.set_network_conditions(
    offline=False,
    latency=400,
    download_throughput=50_000,
    upload_throughput=50_000,
)
```

A test that fails every time with a slow network has a missing wait, and now you can repair it calmly. After the repair it must pass with the slow network too.

You can also stop the test before the critical line with `breakpoint()`, with a visible browser, and try the locator in the console of the browser. But remember: at this speed timing faults disappear. "It works in the debugger" is itself a hint that the timing is the cause.

### Keep the suite healthy

- Measure which tests failed and then passed when repeated. This list is work, not noise.
- Move a flaky test out of the blocking build on the day you notice it, with a name and a date.
- Delete a test if a cheaper one covers the same.
- Update the library and browsers regularly in small steps, not once in two years.

### Exercise

`TimeoutException` while waiting for `#receipt` after a click on "Pay". The screenshot shows the form still filled in, no error, and the button looks normal. The console says `TypeError: cannot read properties of undefined (reading 'id')`. What do you conclude, and what do you do?

### Solution

The click arrived, but the script of the page broke off, so nothing was sent. This is a product fault, not a slow page. A longer time limit would change nothing. Report it with the console message, the version, the browser and the data of the test. Then find out what is special: the test data may lack something that the page expects, such as an address. Even then the page has a bug, because it must not stay silent. As a general improvement, let the suite collect JavaScript errors and show them next to each failure.

### Key points

- First decide whether product, test, timing or environment is at fault.
- Screenshot, address, message and console answer most questions.
- Make a rare failure frequent, for example with a slow network, and then repair it.
- A longer time limit is not a repair.

### Questions

Question: A test fails with a TimeoutException. How do you proceed?
Answer: I look at the screenshot and the address at the moment of the failure, then at the console and the server log. This shows whether the page was wrong, slow or broken. Then I repeat it, if necessary with a slow network. I raise the limit only if the operation is allowed to take that long.

Question: What does ElementNotInteractableException mean although you see the element on the screen?
Answer: The locator probably matches a second, hidden copy, for example the version for small screens, and find_element returned that one. I check the number of matches in the console and make the locator exact.

Question: How do you find out whether a failure comes from the test or from the product?
Answer: I repeat the steps by hand with the same data and look at the evidence. If a user would see the same problem, it is the product. If the page is right and the test looked too early or in the wrong place, it is the test. A failure in many tests at once usually points to the environment.

Question: A test passes in the debugger but fails in a normal run. What does this tell you?
Answer: Stepping slowly gives the page time, so the test acts too early in a normal run. A wait for the right condition is missing. I find the step by slowing down the network, which makes the failure appear every time.
