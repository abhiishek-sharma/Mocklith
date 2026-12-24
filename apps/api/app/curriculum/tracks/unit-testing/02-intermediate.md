---
title: Going further
level: intermediate
---

## Stubs, mocks and fakes
A test double stands in for something slow, costly or hard to control. A stub returns fixed answers. A mock records how it was called, so the test can check the call. A fake is a simple working version, such as a store that keeps its data in memory. Use a double at the border of your system: the network, the clock, the mail service. If you replace every internal class as well, the test only repeats the code line by line and proves little. Also remember that a stub returns what you believe the real service returns. If that belief is wrong, the tests pass and production fails, so keep a few tests against the real thing.

```python
class FakeMailer:
    def __init__(self):
        self.sent = []

    def send(self, to, subject):
        self.sent.append((to, subject))


def register(email, mailer):
    mailer.send(email, "Welcome")


mailer = FakeMailer()
register("sam@example.com", mailer)
assert mailer.sent == [("sam@example.com", "Welcome")]
print("one mail recorded")
```

Output:
```text
one mail recorded
```

### Key points

- The tests then check only that the code calls the mocks as written, and the mocks return what you assumed.

### Questions

Question: What is the risk of replacing every dependency with a mock?
Answer: The tests then check only that the code calls the mocks as written, and the mocks return what you assumed. They break when you refactor and can still pass when the real parts do not work together.

## Keeping tests independent
Each test should pass alone, in any order, and many times in a row. Trouble starts when tests share state: a global list, a file or a database row that one test changes and another reads. Then a failure depends on which tests ran before it, and it is slow to find. Create fresh data for each test, usually in a setup function, and clean up what you must share. Running the tests in random order brings hidden links to light. Avoid the opposite trap too: if setup builds a huge set of data for everyone, readers cannot see which part matters for the test in front of them.

```python
import unittest


class CartTest(unittest.TestCase):
    def setUp(self):
        self.cart = []

    def test_add(self):
        self.cart.append("pen")
        self.assertEqual(self.cart, ["pen"])

    def test_starts_empty(self):
        self.assertEqual(self.cart, [])


result = unittest.TestResult()
unittest.defaultTestLoader.loadTestsFromTestCase(CartTest).run(result)
print(result.testsRun, "run,", len(result.failures), "failed")
```

Output:
```text
2 run, 0 failed
```

### Key points

- Another test probably leaves shared state behind, such as a changed global, file or database row.

### Questions

Question: A test fails in the full run but passes when you run it alone. What do you suspect?
Answer: Another test probably leaves shared state behind, such as a changed global, file or database row. Give each test fresh data or proper cleanup, and use random order to find other cases.

## Test behavior, not the implementation
A good test describes what the code promises, not how it does it. It calls the public function and checks the result or the visible effect. If a test looks at private fields or counts internal calls, it fails when you clean up the code without changing what it does. Such tests make refactoring expensive, and people start to ignore them. Ask yourself: if I rewrote this function in another way, should this test still pass? If yes, the test must not know about the current way. Good names help as well: `rejects an expired coupon` says more than `test coupon 2`.

```javascript
import assert from "node:assert/strict";

class Basket {
  #lines = new Map();
  add(name, price) {
    this.#lines.set(name, price);
  }
  total() {
    return [...this.#lines.values()].reduce((sum, price) => sum + price, 0);
  }
}

const basket = new Basket();
basket.add("pen", 2);
basket.add("book", 9);
assert.equal(basket.total(), 11);
console.log("total is right");
```

Output:
```text
total is right
```

### Key points

- It depends on how the code works inside.

### Questions

Question: Why does a test that checks private fields make refactoring harder?
Answer: It depends on how the code works inside. A change that keeps the same behavior still breaks the test, so you must rewrite tests that should have protected you during the change.
