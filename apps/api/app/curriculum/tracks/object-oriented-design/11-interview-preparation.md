---
title: Interview preparation
level: advanced
---

## Choosing a pattern, and saying no to one
In an interview you are rarely asked "draw the observer". You are asked "which pattern fits here, and why?" or "why did you not use one?" This lesson gives you a map from problem to pattern, the comparisons that are asked most often, and tricky cases in Java and Python.

### From the problem to the pattern

| You hear | Think of |
|---|---|
| "several ways to calculate, chosen by a setting" | strategy |
| "the same steps, small differences" | template method, or strategies |
| "others must react when this happens" | observer |
| "undo", "queue of actions", "macro" | command |
| "behaves differently depending on the status" | state |
| "first one that can handle it", "middleware" | chain of responsibility |
| "add logging, cache or retry around it" | decorator |
| "only load it when needed", "check rights before" | proxy |
| "this library has another interface" | adapter |
| "too many steps for the caller" | facade |
| "a group behaves like one item" | composite |
| "two independent kinds of variation" | bridge or plain composition |
| "many optional values" | builder or named parameters |
| "objects that must fit together" | abstract factory |
| "a million similar objects" | flyweight |
| "new operations on a fixed tree" | visitor or pattern matching |

Always say the problem before the name: "The price rules change every month and are chosen by country, so I put them behind an interface. This is the strategy pattern."

### Pairs that are mixed up

- **Strategy and state**: chosen from outside, or changing itself during a life cycle.
- **Decorator and proxy**: adds behavior, or controls access.
- **Adapter and facade**: fits one thing to an expected interface, or makes many things simple.
- **Factory method and abstract factory**: one step for subclasses, or an object for a family.
- **Observer and mediator**: one tells many, or many tell one that decides.
- **Composition and aggregation**: owned parts, or shared ones.
- **Interface and abstract class**: a role, or partly finished code with state.
- **Overriding and overloading**: decided by the real object, or by the declared types.

### When the right answer is "no pattern"

A pattern costs classes, jumps and names. It is worth it when variation is real. In languages with functions as values, many patterns shrink to a few lines:

```python
from functools import partial, reduce


def with_tax(percent, cents):
    return cents * (100 + percent) // 100


def minus(amount, cents):
    return max(0, cents - amount)


def pipeline(*steps):
    return lambda value: reduce(lambda v, step: step(v), steps, value)


price = pipeline(partial(minus, 500), partial(with_tax, 25))
print(price(2000), price(300))
later = partial(print, "sent to", "mina")
later()
```

Output:
```text
1875 0
sent to mina
```

`partial(minus, 500)` is a strategy with a setting. `pipeline` is a chain. `later` is a command. No class was needed, and the names of the ideas still help you to explain it.

### Tricky cases in Java

```java
class Base {
    Base() { show(); }
    void show() { System.out.println("base"); }
}

class Child extends Base {
    private String text = "ready";
    @Override void show() { System.out.println("child " + text); }
}

public class Main {
    static String kind(Object value) { return "object"; }
    static String kind(String value) { return "string"; }

    public static void main(String[] args) {
        new Child().show();
        Object value = "tea";
        System.out.println(kind(value) + " " + kind(null));
        String a = "tea", b = new String("tea");
        System.out.println((a == b) + " " + a.equals(b));
    }
}
```

Output:
```text
child null
child ready
object string
false true
```

1. The constructor of `Base` calls `show`, which is overridden. The method of `Child` runs before the field `text` has its value, so it prints `null`. The rule: do not call overridable methods in a constructor.
2. `kind(value)` is chosen by the declared type `Object`. `kind(null)` takes the most special fitting version, `String`.
3. `==` compares identity, and `equals` compares content.

### A tricky case in Python

```python
class Team:
    members = []

    def add(self, name, tags=[]):
        self.members.append(name)
        tags.append(name)
        return tags


a, b = Team(), Team()
a.add("Ana")
tags = b.add("Ben")
print(b.members, tags)
```

Output:
```text
['Ana', 'Ben'] ['Ana', 'Ben']
```

`members` belongs to the class, so all teams share one list. The default value `[]` is created once, when the function is defined, so all calls share it too. Create both inside: `self.members = []` in `__init__`, and `tags=None` with a new list in the body.

### Exercise

A shop sends parcels by three carriers. Each carrier has a web service with other names and units. The cheapest is chosen by default, but some customers want the fastest. All calls must be logged, and the carrier list is asked at most once per minute. Name a pattern for each sentence and draw how they fit together.

### Solution

- Different services: one **adapter** per carrier, all with `offer(parcel)` that returns price and days.
- Cheapest or fastest: a **strategy** that chooses from the offers.
- Logging and the once-per-minute rule: two **decorators** (log, cache) around each adapter.
- One simple call for the shop: a **facade** `Shipping.send(parcel, wish)`.

```text
Shop -> Shipping (facade) -> Choice (strategy)
             |
             +-> Cache( Log( CarrierA adapter ) )
             +-> Cache( Log( CarrierB adapter ) )
```

With the cache outside, the log shows only real calls to the carrier. If each request of the shop should be logged too, add a log at the facade.

### Key points

- Say the problem first and the name of the pattern second.
- Know the difference in intention where two patterns look the same.
- Functions, partial application and pattern matching replace many small classes.
- Never call overridable methods in a constructor.
- Class attributes and default values are shared in Python.

### Questions

Question: How do you answer "which design patterns do you know?"
Answer: I choose three that I have really used, and for each I say the problem, how the pattern solved it and what it cost. For example a decorator for retries around a payment client, which kept the client simple but made the order of layers important. A list of names shows little.

Question: What happens when a superclass constructor calls a method that the subclass overrides?
Answer: The subclass version runs before the subclass has set its own fields, so it sees default values such as null. This causes errors that are hard to find. Call only private or final methods in a constructor.

Question: When is using a design pattern a mistake?
Answer: When the variation it prepares for does not exist. Then readers must follow interfaces and classes that bring nothing. A plain function or an if is better until a second or third real case shows up.

Question: Two objects are equal by equals but give different results as keys in a HashMap. What is wrong?
Answer: hashCode was not defined to match equals, so equal objects have different hash codes and land in different buckets. Another possible reason is that a field used in the hash changed after the object was put into the map.

## Longer scenarios with full answers
The last part of an interview is often a change: "now it must also...". This shows if your design can take it. Work through the scenarios below. Read the task, think for two minutes, and then compare.

### Scenario 1: one class for everything

"Our `OrderManager` has 3,000 lines. Every team changes it, and each release breaks something. What do you do?"

A strong answer goes in steps:

1. **Look before cutting.** Which parts changed most in the last half year, and for whom? Which groups of methods use which fields?
2. **Protect.** Write characterization tests around the parts that will move first.
3. **Take out one responsibility.** For example the price calculation, because it changes each month and has no side effects. The old class calls the new one, so no caller changes.
4. **Move callers** to the new class one after the other, and remove the passing method.
5. **Repeat** until the rest is only the coordination of steps.

Say also what you would not do: stop all work for a rewrite of three months. The old class contains rules that nobody remembers, and a rewrite would lose them.

### Scenario 2: a new kind that does not fit

"Your parking garage works. Now there are also bicycles with a flat price per day, buses that need three large places next to each other, and customers with a monthly card."

Handle each one by asking what really changes:

- **Bicycle**: a new size and another tariff. Tariffs must be chosen by size: a table from size to tariff. No change in `Garage`.
- **Monthly card**: a tariff too. The price is 0 while the card is valid. The choice now depends on the customer, so the factory for tariffs gets the plate or card.
- **Bus**: this breaks an assumption, "a vehicle takes one place". A ticket must hold a list of places, and the search must find neighbors. So numbers per size are not enough. Places need positions.

The interviewer wants to hear this difference: the first two are extensions that the design expected. The third is a change of the model, and you should say so openly and not hide it in a special case.

```python
def find_row(free_numbers, needed):
    row = []
    for number in sorted(free_numbers):
        if row and number != row[-1] + 1:
            row = []
        row.append(number)
        if len(row) == needed:
            return row
    return None


print(find_row({4, 1, 2, 7, 8, 9}, 3), find_row({1, 2, 4}, 3))
```

Output:
```text
[7, 8, 9] None
```

### Scenario 3: a subclass that cannot

"We have `Document` with `print()`, `edit()` and `sign()`. Now archived documents may not be edited. A colleague made `ArchivedDocument(Document)` that raises an error in `edit`. Good?"

No. Code that works with `Document` may call `edit`, so the subclass breaks a promise. And a document **becomes** archived. An object cannot change its class, so the program would need to copy it into a new object, and other references would still point to the old one. Being archived is a state. Give the document a state that decides whether editing is allowed, or divide the interfaces into `Readable` and `Editable` and hand out only the readable view for archived ones.

### Scenario 4: tests that take an hour

"Each test of our price rules starts the web server and a database."

The rules know the details. Take the rules out into functions or classes that get values: customer kind, products, date. Test them directly in milliseconds, with many cases. Keep a few tests for the connection with the database, and one or two through the whole system. The clock and random numbers come in from outside. The order of work is again: first the rules that change often.

### Scenario 5: correct alone, wrong together

"Our `SeatMap` has `is_free(seat)` and `take(seat)`, both with a lock. Sometimes a seat is sold twice."

Between the two calls, another thread can come in. Each method is safe, and the pair is not. Offer one operation: `take_if_free(seat, person)` that checks and takes under one lock and returns whether it worked. Remove the single methods from the public interface, or everyone will use them again. If the program runs on several machines, the check must be a conditional update in the database.

### Judge your own design

Before you say "done", go through this list aloud. It takes a minute and makes a good last impression.

- Can an object be in an invalid state? How?
- Which class would I change for each likely wish? Is it only one?
- Can I test the main rule without network, disk and clock?
- What happens with two users at the same moment?
- Is there a class without a rule or behavior that could be a value?
- Is there an interface with only one implementation and no reason?
- Do the names come from the domain?

### Practice plan

Take one case study per day. Read only the requirements, set a clock for 45 minutes, and write running code. Then compare with the lesson: which rule did you forget, and which class was unnecessary? On the next day, add one of the extensions and count how many classes you must touch. This number is the honest measure of your design.

> Speak while you design. The interviewer cannot see your thoughts. A sentence such as "I keep this as a plain number, since it has no rules yet" shows judgment that the code alone does not show.

### Exercise

Scenario: "Our app sends reminders by email. Sales wants SMS for customers without email, the law team wants that nobody gets a message at night, and support wants to see all messages of the last week." Name the classes that you add or change, and one thing that you would ask first.

### Solution

- `Channel` interface with `send(customer, text)`, implemented by email and SMS. A small rule object chooses the channel for a customer: email if there is one, else SMS.
- Quiet hours: a policy `may_send(now, customer)`. If it says no, the message goes into a list with the earliest allowed time, and a job sends it later. The time zone of the customer is needed.
- History: a decorator around the channel, or a listener for `MessageSent`, writes an entry. Entries older than a week are deleted, because they contain personal data.

A good first question: "Are there messages that must go out at night, such as a login code or a warning?" The answer decides if the policy needs the kind of message. The reminder class itself changes only in one point: it gets a `Notifier` and does not know mail any more.

### Key points

- For each new wish, ask which assumption it touches. An extension and a change of the model are different things.
- Improve large classes in steps with tests, not with a rewrite.
- A changing property is a state and not a subclass.
- Combine check and action in one operation.
- Check your own design with a short list before the interviewer does.

### Questions

Question: The interviewer changes a requirement, and your design does not fit. What do you do?
Answer: I say which assumption is broken and show the smallest change of the model that repairs it, even if several classes change. Hiding it in a special case would make the next change harder. Then I check whether the other parts still hold.

Question: How do you measure if a design is good?
Answer: By the changes. For each likely wish I count the classes that must change and the tests that break. Good designs need one new class or one change in one place. Easy tests of the main rules and no way into an invalid state are the other signs.

Question: Would you rather rewrite or refactor a class with 3,000 lines?
Answer: Refactor in steps. The program works after each step, the hidden rules survive because tests record them, and new functions can still be delivered. A rewrite makes sense only for a small part with a clear border and known rules.

Question: You have 10 minutes left in a design interview. What do you do with them?
Answer: I make sure that the main case runs, and test it with one normal and one border case. Then I name what is missing: parallel use, errors and one extension, and how the design would take each of them. A small working core with clear limits is better than many half-finished classes.
