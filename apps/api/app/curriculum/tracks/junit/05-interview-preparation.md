---
title: Troubleshooting and interview preparation
level: advanced
---

## Reading failures and finding the cause
In a practical interview you may get a project with red tests and the request to find out why. Nobody expects you to know the code. They watch how you read, what you suspect first, and whether you repair the test or the program.

### Read a failure from the top

```text
OrderServiceTest > WithAnEmptyStock > refusesTheOrder() FAILED
    org.opentest4j.AssertionFailedError: Unexpected exception type thrown,
    expected: <shop.OutOfStockException>
    but was: <java.lang.NullPointerException>
        at shop.OrderServiceTest$WithAnEmptyStock.refusesTheOrder(...:41)
    Caused by: java.lang.NullPointerException: Cannot invoke
    "shop.Item.price()" because "item" is null
        at shop.OrderService.total(OrderService.java:27)
```

1. The name tells the situation and the rule.
2. The message says what was expected and what came.
3. The **last** "Caused by" shows the original place. Look for the first line below it that belongs to your own code: `OrderService.java:27`.

Only then open the code.

### Is the test wrong or the program?

Ask what changed last: `git log` for both files. Read the name of the test as a rule, and ask whether the rule still holds. If the rule was changed on purpose, change the test. If not, the program is wrong. Never adjust the expected value to the actual one just to see green. That turns the test into a guard of the bug.

### Problems and their usual causes

| Observation | Likely cause |
|---|---|
| zero tests found | wrong `@Test` import, no engine, name pattern, tag filter |
| `No ParameterResolver registered` | parameter without extension, or `@Test` instead of `@ParameterizedTest` |
| `NullPointerException` in a field with `@Mock` | `MockitoExtension` is missing |
| stub has no effect | other arguments, or the class uses another object than the mock |
| `UnnecessaryStubbingException` | leftover stub, or the code took another path |
| `Wanted but not invoked` | call did not happen, or happened with other arguments, see the list below the message |
| passes alone, fails in the suite | shared state or order |
| passes locally, fails on the server | time zone, language, line ends, file names, speed |
| all tests of a class red | setup or `@BeforeAll` failed |
| `Failed to load ApplicationContext` | Spring configuration, read the last cause |

### Three cases

**The mock that is ignored.** A test stubs `rates.percentFor("DE")`, but the service returns the real value. The service creates its own `new RemoteRates()` in the constructor, and never sees the mock. Pass the helper in through the constructor.

**The date test.** `assertEquals("01.05.2026", formatter.format(date))` passes in Germany and fails on the server. The formatter uses the default language or time zone of the machine. Give both explicitly in the program: `DateTimeFormatter.ofPattern("dd.MM.yyyy", Locale.GERMANY)` and a fixed `ZoneId`.

**The green test that checks nothing.** This program shows how it happens:

```java
import java.util.List;

public class Main {
    static void check(int expected, int actual) {
        if (expected != actual) throw new AssertionError("wrong value");
    }

    static void testEveryPrice(List<Integer> prices) {
        for (int price : prices) {
            check(0, price % 5);
        }
    }

    static void testInThread() throws InterruptedException {
        Thread worker = new Thread(() -> check(1, 2));
        worker.setUncaughtExceptionHandler((thread, error) -> { });
        worker.start();
        worker.join();
    }

    public static void main(String[] args) throws Exception {
        testEveryPrice(List.of());
        System.out.println("first test is green");
        testInThread();
        System.out.println("second test is green");
    }
}
```

Output:
```text
first test is green
second test is green
```

In the first test the list is empty, so the loop never runs. Check the size first. In the second, the assertion fails in **another thread**, and the exception never reaches the runner. Collect the result, for example with a `Future`, and check it in the thread of the test: `assertEquals(1, future.get(5, SECONDS))`.

### Debugging tools

- Run one test in the editor with a breakpoint. For a parameterized test, set a condition on the breakpoint, such as `total == 5000`.
- `./gradlew test --tests CartTest --debug-jvm` and `./mvnw test -Dmaven.surefire.debug` wait on port 5005 for a debugger.
- `--info` in Gradle prints the output of the tests.
- For Mockito, `mockingDetails(mock).printInvocations()` lists all calls of a mock.

### Exercise

`verify(mailer).send("ann@example.com")` fails with: "Argument(s) are different! Wanted: send("ann@example.com"); Actual invocations have different arguments: send("Ann@example.com")". Nothing in the test was changed. Which questions do you ask before you repair something?

### Solution

What should happen with capital letters in addresses? The program now sends the address as the user typed it, and before it was changed to lower case. Look at the last commits of the service: was the conversion removed on purpose? If it was an accident, the test has found a bug, so restore the conversion. If it was a decision, for example to keep the original address, change the expectation and the name of the test, and check whether the search for users still ignores the case.

### Key points

- Read the name, the message, then the last cause and the first line of your own code.
- Decide by the rule whether the test or the program is wrong.
- A loop over nothing and an assertion in another thread are green and useless.
- For differences between machines, think of time zone, language, files and speed.

### Questions

Question: "No ParameterResolver registered for parameter" appears. What does it mean?
Answer: The test method has a parameter, and nobody supplies it. Usually the method has @Test instead of @ParameterizedTest, the source annotation is missing, or the extension that supplies the object is not turned on.

Question: An assertion inside a new thread fails, but the test is green. Why?
Answer: The error ends only that thread. JUnit sees only exceptions that leave the test method in its own thread. Run the work through an executor, take the result with get and check it in the test thread.

Question: A date test fails only on the build server. What do you suspect?
Answer: Another default time zone or language, because the server often runs in UTC with English settings. The program should receive zone and locale explicitly, and the test should use a fixed clock. Then the result is the same everywhere.

## Interview questions and design scenarios
Questions about JUnit come in three depths. First the names: which annotation does what. Then the reasons: why a new object per test. Finally judgment: what would you test, and what not? The last kind decides between candidates, so practice it aloud.

### A summary to repeat the night before

| Topic | In one sentence |
|---|---|
| `@BeforeEach` and `@BeforeAll` | before each test, and once per class, normally static |
| Lifecycle | a new object of the test class for every test method |
| Parameterized tests | one method, several sets of values, each reported alone |
| `assertThrows` | runs a lambda, checks the type including subclasses, returns the exception |
| `assertAll` | runs all checks and reports all failures |
| Assumption | not met means skipped, not failed |
| Extension | takes part in the run, replaces runners and rules |
| Mock, stub, spy, fake | records calls, gives answers, wraps a real object, simple working version |
| Platform, Jupiter, Vintage | base, current model, bridge for old tests |

### Scenario 1: a method on the whiteboard

"Which tests do you write for `int divide(int total, int people)`, which splits a bill in cents?"

Do not begin to list numbers. Ask about the rule first: what happens with the rest, if 1000 cents are split by 3? What with zero people, or negative amounts? Assume the answer is "round up, so that nothing is missing, and refuse impossible values". Then name groups: divisible (1000 by 4), with a rest (1000 by 3 gives 334), one person, total 0, and errors for 0 and negative people. Say that rows with the same rule become one parameterized test, and errors a second one. Mention a property as an extra: the result times the number of people is never smaller than the total. The interviewer hears that you think in rules and limits.

### Scenario 2: untested old code

"This class has 800 lines, static calls and no tests. You must add a feature. What do you do?"

First secure the present behavior with a few tests from the outside, even if it is ugly: call the public method with typical inputs and write down the results. These are called **characterization tests**. They do not say what is right, only what is. Then find the place of the change, and separate it: move the new logic into a small class of its own with normal unit tests, and call it from the old one. Where a static call or `new` is in the way, pass it in through a constructor, with the old value as a default. Improve only what the feature touches. Do not promise to rewrite the class.

### Scenario 3: the test plan for a payment endpoint

"POST /payments charges a card and stores the result. Which tests, on which level?"

Unit tests for the rules: limits, currency, rounding, allowed state changes. A slice test for the controller: wrong JSON gives 400, missing rights give 403, a success gives 201. An integration test for storing with the real database. For the card service a fake server: success, refusal, timeout. Then the interesting ones: the same request twice must not charge twice, and a timeout after sending must lead to the state "unknown" and to a check, not to a second attempt. At the end one or two tests of the whole path. Name what you would not test: the framework itself, getters, and the inner steps of the card company.

### Questions about opinion

- **How much coverage is enough?** No fixed number. High for rules with money or rights, lower for simple glue. Look at what is not covered, and ask whether it may fail.
- **Test first or test after?** Writing the test first helps when the rule is clear, because it forces a usable interface. For exploring, code first, then test before the merge. Be honest about what you do.
- **One assertion per test?** One **reason to fail** per test is the better rule. Several checks of the same result are fine.
- **Should private methods be tested?** Through the public ones. If that is hard, the private part probably wants to be a class of its own.

### Exercise

Give a two minute answer to: "Tell me about a bug that your tests did not find, and what you changed afterwards." If you have no example, use the lost points from the project lesson.

### Solution

"In a points service all unit tests were green, but customers sometimes lost points. Two purchases at nearly the same time read the same balance, and the second save overwrote the first. Our tests used an in-memory store and one thread, so they could not see it. I wrote an integration test with the real database and twenty parallel purchases, which failed at once. Then I changed the store to add the points in one SQL statement. Since then we ask for every value that is read, changed and saved: what happens if two do it at once?" The story has a cause, a test that shows it, a repair and a new habit.

### Key points

- Ask for the rule before you list test cases.
- Secure old code with tests of its present behavior before you change it.
- Distribute tests over the levels, and name what you leave out.
- One reason to fail per test matters more than one assertion.

### Questions

Question: What makes a good unit test?
Answer: It is fast, gives the same result every time, and is independent of other tests. It checks one rule, its name states that rule, and a failure tells what is wrong. It checks behavior that a caller can see, so it survives a change of the inside.

Question: What is the difference between a mock, a stub and a fake?
Answer: A stub gives prepared answers. A mock also records calls, so that the test can check them. A fake is a simple but working implementation, such as a store with a map. With Mockito one object can be both stub and mock, depending on whether I use when or verify.

Question: How do you test a private method?
Answer: Normally not directly. I test it through the public methods that use it. If this needs too many combinations, the private method contains a rule of its own, and I move it into a separate class with its own tests.

Question: Your team has 2,000 mocks, and every refactoring breaks a hundred tests. What do you propose?
Answer: The tests know too much about the inside. I would test larger units through their public interface, use real simple helpers and fakes instead of mocks, and verify only outside effects. We change this step by step, starting with the classes that change most often.

Question: Which tests would you run on each push and which less often?
Answer: On each push all unit tests, the slices and the integration tests that finish within some minutes. Long runs, such as tests with many browsers, load or mutation tests, go into a nightly job. The release waits for all of them.
