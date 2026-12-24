---
title: The basics
level: basic
---

## What a unit test checks
A unit test runs one small piece of code, such as a function, and checks the result. Most tests have three steps: arrange the input, act by calling the code, and assert that the result is right. Unit tests are fast because they use no network, no database and no real clock, so you can run them after every change. They tell you at once when a change breaks something that worked. Always see a new test fail once, for example by breaking the code on purpose. A test that cannot fail proves nothing.

```python
def price_with_tax(price, rate):
    return round(price * (1 + rate), 2)


def test_adds_tax():
    price, rate = 50, 0.2  # arrange
    result = price_with_tax(price, rate)  # act
    assert result == 60.0  # assert


test_adds_tax()
print("passed")
```

Output:
```text
passed
```

### Key points

- A test may pass for the wrong reason, for example because it never calls the code or checks nothing useful.

### Questions

Question: Why should you make sure that a new test can fail?
Answer: A test may pass for the wrong reason, for example because it never calls the code or checks nothing useful. Seeing it fail when the code is broken shows that it can really catch the mistake.

## Choosing the cases to test
You cannot test every input, so choose the ones most likely to reveal a mistake. Take one normal case, then the edges: empty, zero, one, the largest allowed value, and the values just below and just above each limit. Off by one errors live there. Inputs that the code treats in the same way form a group, and one example from each group is usually enough. Ten tests of ordinary values feel thorough but often check the same path ten times. When a bug is found, add its input as a new test before you fix it.

```python
def shipping(total):
    return 0 if total >= 50 else 5


cases = [(0, 5), (49, 5), (50, 0), (51, 0)]
for total, expected in cases:
    assert shipping(total) == expected, total
print(len(cases), "cases passed")
```

Output:
```text
4 cases passed
```

### Key points

- Test 49, 50 and 51, because mistakes such as using greater than instead of at least show up right at the limit.

### Questions

Question: Shipping is free from 50 upward. Which totals would you test, and why those?
Answer: Test 49, 50 and 51, because mistakes such as using greater than instead of at least show up right at the limit. Add zero as an extreme and maybe one ordinary value.

## Testing that errors happen
Code should fail in a clear way on bad input, and that behavior deserves tests too. The test must pass only if the right error is raised. A common mistake is a `try` block around the call with the check in the `except` part. If no error is raised, the check is skipped and the test passes. Test frameworks have a tool for this, such as `assertRaises` in Python's `unittest` or `assert.throws` in Node. Check the type of error, and perhaps an important part of the message, but not the whole text, or the test breaks with every small change of wording.

```javascript
import assert from "node:assert/strict";

function withdraw(balance, amount) {
  if (amount > balance) throw new RangeError("Not enough money");
  return balance - amount;
}

assert.equal(withdraw(10, 4), 6);
assert.throws(() => withdraw(10, 11), RangeError);
console.log("passed");
```

Output:
```text
passed
```

### Key points

- If the code raises no error, the catch block never runs and the test passes although the behavior is broken.

### Questions

Question: What is wrong with a test that calls the code in a try block and makes its check only in the catch block?
Answer: If the code raises no error, the catch block never runs and the test passes although the behavior is broken. The test must fail when the expected error does not happen.
