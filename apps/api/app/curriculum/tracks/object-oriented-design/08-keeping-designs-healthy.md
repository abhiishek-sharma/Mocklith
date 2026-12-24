---
title: Keeping designs healthy
level: advanced
---

## Anti-patterns and code smells
A **code smell** is a sign that something in the design may be wrong. It is not a bug. The program works, but each change costs more than it should. An **anti-pattern** is a solution that people often choose, that looks good at first, and that causes trouble later. Knowing the names helps in reviews: "this is feature envy" is quicker and more polite than a long complaint.

### Smells inside one class

| Smell | Sign | First step |
|---|---|---|
| Long method | you must scroll, comments mark sections | extract methods with clear names |
| Large class | many fields, vague name | divide by groups of fields |
| Long parameter list | five or more, often the same group | make an object of the group |
| Primitive obsession | text and numbers for money, email, dates | value objects |
| Flag parameter | `print(doc, true, false)` | two methods with names |
| Dead code | nobody calls it | delete, version control keeps it |
| Comment that explains a mess | "here we subtract 1 because" | rename and extract |

### Smells between classes

- **Feature envy**: a method uses the data of another class more than its own. Move it to the data.
- **Shotgun surgery**: one small change touches ten classes. The thing that changes is spread. Bring it together.
- **Divergent change**: the opposite. One class changes for ten reasons. Divide it.
- **Message chain**: `a.b().c().d()`. Ask the first object for what you want.
- **Middle man**: a class that only passes calls on. Remove it, if it is not a border on purpose.
- **Data clump**: `street`, `zip` and `city` always travel together. Make an `Address`.
- **Refused bequest**: a subclass does not want what it inherits. Use composition.

Feature envy and a data clump together, and the repair:

```python
def shipping_before(order):
    if order["country"] == "NO" and order["zip"].startswith("0"):
        return 50
    return 90 if order["country"] == "NO" else 200


class Address:
    def __init__(self, country, zip_code):
        self.country, self.zip_code = country, zip_code

    def zone(self):
        if self.country != "NO":
            return "abroad"
        return "capital" if self.zip_code.startswith("0") else "inland"


PRICES = {"capital": 50, "inland": 90, "abroad": 200}


def shipping_after(address):
    return PRICES[address.zone()]


cases = [("NO", "0150"), ("NO", "5003"), ("PE", "15001")]
print([shipping_before({"country": c, "zip": z}) for c, z in cases])
print([shipping_after(Address(c, z)) for c, z in cases])
```

Output:
```text
[50, 90, 200]
[50, 90, 200]
```

The question "where is this address?" now has a name and a place, and prices are a table that anyone can read.

### Anti-patterns of whole designs

**God object.** One class knows and does everything. Everyone needs it, everyone changes it, and nobody dares to divide it. It grows because "it already has all the data". Take out one responsibility at a time, beginning with the one that changes most.

**Anemic model.** Classes with only data, and services with all the rules. You met it in domain modelling. It is a problem when rules are many.

**Singleton everywhere.** Global state with a good name.

**Golden hammer.** "We use an event for everything", or a pattern learned last week. Start from the problem.

**Speculative generality.** Interfaces, parameters and layers for a future that does not come. Remove them. If the need arrives, it will look different from the guess anyway.

**Copy and paste.** The same rule in five places, and a bug fix in four of them. But look closely: equal lines are only duplicates if they express the **same decision**. Two rules that happen to look alike today should stay apart.

**Yo-yo problem.** The inheritance tree is so deep that you jump up and down to find out which method runs. Make it flat, or use composition.

**Circular dependency.** A needs B, and B needs A. Neither can be tested or understood alone. Take the common part out, or turn one direction around with an interface or an event.

### A smell is a question

Not each smell needs a repair. A long but simple list of settings is fine. A `switch` in a factory is fine. A class that never changes may stay ugly. Ask two questions: how often do we touch this code, and does the smell make the work slower or riskier? Work where both answers are high.

> In a review, name the smell, the consequence and a small next step: "This method needs six fields of the customer (feature envy), so a change of the customer breaks it. Could we move it there?" This helps more than "bad design".

### Exercise

Name the smells: `def create_user(name, street, zip_code, city, country, is_admin, send_mail, dry_run)`. The body has 120 lines, and one part calculates a password strength with only the password of the user. Suggest the first three steps.

### Solution

Smells: a long parameter list, a data clump (street, zip code, city, country), three flag parameters, and a long method with several responsibilities.

1. Make an `Address` from the four values. This reduces the list to five and gives checks for addresses a home.
2. Remove the flags: `create_admin` becomes its own function, sending the mail moves to the caller, and `dry_run` disappears because the check becomes its own function.
3. Extract the password check into a function with one parameter. It can then be tested alone.

After that, look at the rest again. Often the next step shows itself only then.

### Key points

- A smell is a sign and not proof. It tells you where to look.
- Shotgun surgery: one change, many classes. Divergent change: one class, many reasons.
- Put behavior where the data is, and give groups of values their own class.
- God objects and deep trees grow slowly, so take out one part at a time.
- Repair where you often change code, not everywhere.

### Questions

Question: What is feature envy, and how do you remove it?
Answer: A method works mainly with the data of another object. Move the method, or the part with the envy, to the class that has the data. The connection gets smaller, and the rule sits where others will look for it.

Question: What is the difference between shotgun surgery and divergent change?
Answer: With shotgun surgery, one kind of change must be made in many classes, so one responsibility is spread. With divergent change, one class is changed for many reasons, so it has several responsibilities. The first needs bringing together, the second dividing.

Question: Is duplicated code always bad?
Answer: No. If two places express the same decision, they must change together, so there should be only one. If they are equal by accident and belong to different rules, joining them ties unrelated things, and later you add flags to separate them again.

Question: How do you deal with a god object in a running system?
Answer: Not with a rewrite. I secure its behavior with tests, choose the responsibility that changes most often, move it into a new class, and let the old one pass the calls on. Then I move the callers and repeat with the next one.

## Refactoring step by step
**Refactoring** means changing the structure of code without changing what it does. You do it to make the next change easy. It is not a separate project at the end. It is a habit of small steps during normal work.

### Safety first

You need to know that nothing broke. So before you begin, there must be tests for the behavior. If there are none, write **characterization tests**: call the code with many inputs and record what it does today, even if it looks strange. They do not say what is right. They say what is.

Then follow a rhythm: one small step, run the tests, save (commit). If a step goes wrong, go back instead of searching. Never mix a refactoring with a change of behavior in one commit. A reviewer can check "nothing changes" or "this rule changes", but not both at once.

### An example in four steps

This function calculates an invoice text. The first test records its output.

```python
def invoice(customer, items):
    result = f"Invoice for {customer}\n"
    total = 0
    for kind, days in items:
        if kind == "bike":
            amount = days * 10
            if days > 5:
                amount = amount - 10
        elif kind == "car":
            amount = 40 + days * 50
        total = total + amount
        result += f"{kind} {amount}\n"
    return result + f"Total {total}"


ITEMS = [("bike", 7), ("car", 2)]
print(invoice("Mina", ITEMS))
```

Output:
```text
Invoice for Mina
bike 60
car 140
Total 200
```

The next wish is an invoice in HTML and a third kind of vehicle. Both are hard now, because calculation and text are mixed.

**Step 1: extract the calculation.** Move the inner `if` into a function `amount_for(kind, days)`. Run the tests.

**Step 2: separate calculation and form.** First calculate all lines, then print them. This is called "split phase".

**Step 3: replace the condition by objects.** Each vehicle gets its own price rule.

**Step 4: write the second form.** Now it is easy.

```python
class Bike:
    name = "bike"

    def amount(self, days):
        return days * 10 - (10 if days > 5 else 0)


class Car:
    name = "car"

    def amount(self, days):
        return 40 + days * 50


VEHICLES = {vehicle.name: vehicle for vehicle in (Bike(), Car())}


def calculate(items):
    lines = [(kind, VEHICLES[kind].amount(days)) for kind, days in items]
    return lines, sum(amount for _, amount in lines)


def as_text(customer, items):
    lines, total = calculate(items)
    rows = [f"{kind} {amount}" for kind, amount in lines]
    return "\n".join([f"Invoice for {customer}", *rows, f"Total {total}"])


def as_html(customer, items):
    lines, total = calculate(items)
    rows = "".join(f"<li>{kind} {amount}</li>" for kind, amount in lines)
    return f"<h1>{customer}</h1><ul>{rows}</ul><b>{total}</b>"


items = [("bike", 7), ("car", 2)]
old = "Invoice for Mina\nbike 60\ncar 140\nTotal 200"
print(as_text("Mina", items) == old)
print(as_html("Mina", items))
```

Output:
```text
True
<h1>Mina</h1><ul><li>bike 60</li><li>car 140</li></ul><b>200</b>
```

The comparison with the recorded text says that nothing changed. Notice that step 3 is optional. With two kinds and no third in sight, stop after step 2.

### A small catalog

| Refactoring | When |
|---|---|
| Extract function | a part of the code has a purpose that you can name |
| Inline function | the body is as clear as the name |
| Rename | you had to look inside to understand it |
| Introduce parameter object | the same values travel together |
| Move function | it uses the data of another class more |
| Replace condition with polymorphism | the same cases appear in several places |
| Replace condition with guard clauses | special cases are nested deeply |
| Replace inheritance with composition | the subclass uses only a part |
| Split phase | code does two things one after the other |

**Guard clauses** are the cheapest improvement. Handle special cases first and leave, so that the main path is not indented:

```python
def pay_out(employee):
    if employee is None:
        return 0
    if employee["left"]:
        return employee["open_days"] * 100
    if employee["on_leave"]:
        return 0
    return employee["monthly"]


print(pay_out(None), pay_out({"left": True, "open_days": 3}))
print(pay_out({"left": False, "on_leave": False, "monthly": 3000}))
```

Output:
```text
0 300
3000
```

### Old code without tests

You must change a class that creates its own database connection, so it cannot be tested. Find a **seam**, a place where you can change behavior without editing much. The usual first one: add a constructor parameter with the old value as the default. Then the test passes a stand-in, and all callers stay the same. Write tests for the part that you must change, not for everything.

For a large replacement, put an interface in front of the old part, build the new one beside it, move the callers one after the other, and then delete the old. This is **branch by abstraction**. The main program works the whole time.

### When to do it, and when not

- Before a new function that does not fit well: "first make the change easy, then make the easy change".
- When you understand something that was hard to read. Put your understanding into names.
- Not in code that nobody will touch again.
- Not shortly before a release, and not without tests.

> If someone asks for two weeks "only for refactoring", ask which next change it makes possible. The best refactoring is done in the hour before the feature needs it.

### Exercise

Improve this step by step: `def fee(u): if u.type == 1: return 0 / else: if u.age < 18: return 5 / else: if u.age > 65: return 5 / else: return 10`. Type 1 means a member. Keep the behavior.

### Solution

```python
MEMBER = 1
REDUCED, FULL = 5, 10


def is_reduced(age):
    return age < 18 or age > 65


def fee(kind, age):
    if kind == MEMBER:
        return 0
    return REDUCED if is_reduced(age) else FULL


print([fee(1, 40), fee(2, 17), fee(2, 18), fee(2, 65), fee(2, 66)])
```

Output:
```text
[0, 5, 10, 10, 5]
```

The steps were: a guard clause for members, joining two branches with the same result, a name for the condition, names for the numbers, and passing only the two values that are needed. The test calls the borders 17, 18, 65 and 66, because there a mistake with `<` and `<=` would hide.

### Key points

- Refactoring changes structure and not behavior. Tests prove it.
- Record today's behavior before you touch old code.
- Take small steps, test after each, and keep them apart from changes of behavior.
- Separate calculation from output first. Many other steps become easy then.
- Do it where the next change needs it.

### Questions

Question: What is refactoring, and how is it different from rewriting?
Answer: Refactoring improves the structure in small steps while the behavior stays the same and the program works after each step. A rewrite replaces everything at once, gives no value until the end, and often loses rules that were hidden in the old code.

Question: You must change a large method without tests. How do you begin?
Answer: I write characterization tests that record its current results for typical and special input. If it cannot be tested, I first create a seam, such as a constructor parameter for the database. Then I extract the part that I need, change it, and add tests for the new rule.

Question: What are guard clauses?
Answer: Checks at the start of a function that handle special cases and return at once. The main path then stands without deep nesting, and each special case can be read alone.

Question: Why should refactoring and changes of behavior be in separate commits?
Answer: A reviewer can then check each with one question: is everything the same, or is this rule right? If a bug appears, it is easier to find the commit, and one can be reverted without the other.

## Designs that are safe with several threads
Two threads call `account.withdraw(80)` on an account with 100. Both check "80 is less than 100", both subtract, and the balance is -60. Each line is correct, and the design is wrong. When several threads use the same object at the same time and at least one changes it, the class needs a plan. This error is a **race condition**: the result depends on who is faster.

The pattern behind most of them is **check then act**, or read, change, write. Between the two parts, someone else may come in.

### Four ways, from simple to hard

**1. Do not share.** Give each thread or request its own object. A calculation with local variables needs no protection. This is the first choice.

**2. Do not change.** An unchangeable object can be shared by any number of threads. Value objects are safe for free. Instead of changing a shared list, build a new one and exchange the reference.

**3. Protect with a lock.** One object guards its own state. All methods that read or write it take the same lock.

```python
import threading


class Account:
    def __init__(self, balance):
        self._balance = balance
        self._lock = threading.Lock()

    def withdraw(self, amount):
        with self._lock:
            if amount > self._balance:
                return False
            self._balance -= amount
            return True

    def balance(self):
        with self._lock:
            return self._balance


account = Account(100)
results = []
threads = [threading.Thread(target=lambda: results.append(account.withdraw(30)))
           for _ in range(10)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(results.count(True), account.balance())
```

Output:
```text
3 10
```

The whole step "check and subtract" is inside the lock. Three withdrawals pass, always. The lock is private, so nobody outside can hold it by mistake and block the object.

**4. Give the object to one thread.** Others send messages into a queue, and one thread handles them in order. The state needs no lock, because only one thread touches it. This is the idea of **actors** and of event loops.

### Safe methods are not enough

A class can have only safe methods and still be used wrongly:

```java
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        Map<String, Integer> counts = new ConcurrentHashMap<>();
        Runnable work = () -> {
            for (int i = 0; i < 10_000; i++) {
                counts.merge("clicks", 1, Integer::sum);
            }
        };
        Thread first = new Thread(work);
        Thread second = new Thread(work);
        first.start();
        second.start();
        first.join();
        second.join();
        System.out.println(counts.get("clicks"));
    }
}
```

Output:
```text
20000
```

`merge` reads and writes as one step. If you wrote `counts.put("clicks", counts.get("clicks") + 1)`, both calls would be safe alone, but another thread could come between them, and clicks would be lost. So an interface for shared objects should offer **whole operations**: `withdraw`, `put_if_absent`, `take`. Not `get` and `set`.

### Deadlock

A transfer needs two accounts. Thread 1 locks A and wants B, and thread 2 locks B and wants A. Both wait for ever. Four conditions must be true for this: the lock is exclusive, one holds and waits, nobody can take it away, and there is a circle. Break the circle: always lock in the same order.

```python
import threading


class Account:
    def __init__(self, number, balance):
        self.number, self.balance = number, balance
        self.lock = threading.Lock()


def transfer(source, target, amount):
    first, second = sorted((source, target), key=lambda a: a.number)
    with first.lock, second.lock:
        if source.balance < amount:
            return False
        source.balance -= amount
        target.balance += amount
        return True


a, b = Account(1, 1000), Account(2, 1000)
threads = [threading.Thread(target=transfer, args=pair)
           for pair in [(a, b, 10), (b, a, 10)] * 50]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(a.balance, b.balance)
```

Output:
```text
1000 1000
```

A transfer from an account to itself would try to take one lock twice and hang. A real version must refuse it first.

### Rules for locks

- Keep the time inside short. No network call and no foreign code, such as a listener, inside a lock. Copy the list of listeners inside, and call them outside.
- One lock for one group of fields that belong to a common rule.
- Reading needs protection too. In Java, without a lock or `volatile`, a thread may never see the new value.
- Write in the class description whether it is safe for threads.
- A **read-write lock** lets many readers in together. It helps only if reads are frequent and not very short.

In Python, the interpreter lock of the standard build does not make your classes safe. `self.count += 1` is several steps, and a thread can be stopped between them.

### Producer and consumer

A bounded queue connects threads without shared state. The producer waits when it is full, and the consumer waits when it is empty. Use the one from your library: `queue.Queue` in Python, `ArrayBlockingQueue` in Java. In an interview you may be asked to build it with a lock and conditions. The key detail is `while`, not `if`: after waking up, check the condition again, because another thread may have been faster.

```python
import threading


class BoundedQueue:
    def __init__(self, size):
        self._items, self._size = [], size
        self._changed = threading.Condition()

    def put(self, item):
        with self._changed:
            while len(self._items) == self._size:
                self._changed.wait()
            self._items.append(item)
            self._changed.notify_all()

    def take(self):
        with self._changed:
            while not self._items:
                self._changed.wait()
            item = self._items.pop(0)
            self._changed.notify_all()
            return item


queue = BoundedQueue(2)
producer = threading.Thread(target=lambda: [queue.put(n) for n in range(5)])
producer.start()
print([queue.take() for _ in range(5)])
producer.join()
```

Output:
```text
[0, 1, 2, 3, 4]
```

> Locks work inside one process. If your service runs on three machines, a lock in memory protects nothing. Then the database must do it, with a conditional update or a transaction.

### Exercise

A class counts visits per page with a dictionary: `if page not in self.counts: self.counts[page] = 0` and then `self.counts[page] += 1`. Name the races and make it safe. Offer also a method that returns all counts.

### Solution

```python
import threading
from collections import Counter


class Visits:
    def __init__(self):
        self._counts = Counter()
        self._lock = threading.Lock()

    def add(self, page):
        with self._lock:
            self._counts[page] += 1

    def all(self):
        with self._lock:
            return dict(self._counts)


visits = Visits()
threads = [threading.Thread(target=lambda: [visits.add("/") for _ in range(500)])
           for _ in range(4)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(visits.all())
```

Output:
```text
{'/': 2000}
```

Two threads could both see that the page is missing, and one would set the count of the other back to 0. The `+= 1` can also lose steps. `all` returns a copy, because the caller would otherwise read the live dictionary without the lock.

### Key points

- Races come from check then act on shared state.
- First avoid sharing, then avoid changing, and only then use locks.
- A shared object should offer whole operations and not get and set.
- Take several locks always in the same order, and keep the time inside short.
- Wait for a condition in a `while` loop.

### Questions

Question: What makes a class thread-safe?
Answer: It behaves correctly when several threads use it at the same time, without extra work by the caller. It has no changing state, or protects each access to it with the same lock, or uses atomic operations, and its rules hold after each method.

Question: You use a thread-safe map, but still lose updates. How can this happen?
Answer: You read a value, change it and write it back in separate calls. Each call is safe, but another thread can write in between. Use one atomic operation such as merge or compute, or a lock around the whole step.

Question: How do you prevent a deadlock when transferring between two accounts?
Answer: I take both locks always in the same order, for example by account number. Then two transfers in opposite directions cannot each hold one and wait for the other. A time limit for getting a lock is a second safety.

Question: Why is an immutable object safe to share?
Answer: No thread can change it, so no thread can see it in the middle of a change. It must be completely built before others see it, which final fields guarantee in Java. A change creates a new object instead.

Question: Why do you call wait in a while loop and not after an if?
Answer: After waking up, the condition may be false again, because another thread was faster, or the wake-up came without a reason. The loop checks again and waits if needed.
