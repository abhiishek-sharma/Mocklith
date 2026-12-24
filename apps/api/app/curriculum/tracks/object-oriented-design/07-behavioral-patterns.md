---
title: Patterns for behavior
level: intermediate
---

## Strategy and template method: exchangeable steps
Two patterns answer the question "the frame is the same, but one part varies". **Strategy** puts the varying part into its own object and passes it in. **Template method** puts the frame into a base class and leaves the varying part to subclasses. One uses composition, the other inheritance.

### Strategy

A navigation program calculates a route for a car, a bicycle or a person on foot. The rest of the program, such as the map, the arrows and the arrival time, is the same.

```python
class Fastest:
    def choose(self, routes):
        return min(routes, key=lambda route: route["minutes"])


class Cheapest:
    def choose(self, routes):
        return min(routes, key=lambda route: (route["toll"], route["minutes"]))


class Navigator:
    def __init__(self, strategy):
        self.strategy = strategy

    def plan(self, routes):
        best = self.strategy.choose(routes)
        return f"{best['name']}: {best['minutes']} min, toll {best['toll']}"


routes = [
    {"name": "highway", "minutes": 40, "toll": 5},
    {"name": "coast", "minutes": 65, "toll": 0},
    {"name": "center", "minutes": 55, "toll": 0},
]
navigator = Navigator(Fastest())
print(navigator.plan(routes))
navigator.strategy = Cheapest()
print(navigator.plan(routes))
```

Output:
```text
highway: 40 min, toll 5
center: 55 min, toll 0
```

`Navigator` contains no `if`. The user can change the way of choosing while the program runs. Each strategy can be tested alone with a small list.

When a strategy has one method and no state of its own, a **function** is enough. In Python: `Navigator(min_by_time)`. In Java: a lambda for a functional interface, such as a `Comparator`. The sort function of every language is an example: you pass the comparison as a strategy. Use a class when the strategy has settings (`PercentOff(20)`), needs several methods, or should show a name.

Who chooses the strategy? Usually the place where the program is connected, or a small factory that reads a setting. If the client must know details of each strategy to choose, this is the price of the pattern.

### Template method

An import always has the same steps: read, check, save, report. Only reading and checking differ by the kind of file.

```java
import java.util.ArrayList;
import java.util.List;

abstract class Import {
    final String run(String input) {
        List<String> good = new ArrayList<>();
        int bad = 0;
        for (String row : split(input)) {
            if (valid(row)) good.add(row.trim());
            else bad++;
        }
        after(good);
        return good + " bad=" + bad;
    }

    protected abstract List<String> split(String input);

    protected boolean valid(String row) { return !row.isBlank(); }

    protected void after(List<String> rows) { }
}

class LineImport extends Import {
    @Override protected List<String> split(String input) {
        return input.lines().toList();
    }
}

class NumberImport extends Import {
    @Override protected List<String> split(String input) {
        return List.of(input.split(";"));
    }

    @Override protected boolean valid(String row) {
        return row.trim().matches("\\d+");
    }
}

public class Main {
    public static void main(String[] args) {
        System.out.println(new LineImport().run("tea\n\nmilk"));
        System.out.println(new NumberImport().run("12; x7; 30"));
    }
}
```

Output:
```text
[tea, milk] bad=1
[12, 30] bad=1
```

`run` is the template. It is `final`, so that a subclass cannot change the order of steps. There are two kinds of steps:

- An **abstract** step, such as `split`, must be written by each subclass.
- A **hook**, such as `after` or `valid`, has a default and may be replaced.

The base class calls the subclass, not the reverse. This is called the **Hollywood principle**: "don't call us, we call you". Many frameworks work in this way. Test frameworks call your `setUp`, then the test, then `tearDown`.

### Choosing between them

| Point | Strategy | Template method |
|---|---|---|
| Uses | composition | inheritance |
| Change at run time | yes | no |
| Varies | a whole algorithm | some steps in a fixed order |
| Number of varying parts | good for one or several, freely mixed | one combination per subclass |
| Connection | only through the interface | subclass depends on the base class |

If two steps vary independently, the template needs one subclass for each combination. Then two strategies are better. Many teams start with strategy, because it is easier to test and to combine. The template method is good when the frame has shared state and the steps are closely connected.

> Do not turn a stable `if` with two cases into a strategy. Do it when variants keep being added, are chosen from outside, or must be tested alone.

### Exercise

Change `NumberImport` and `LineImport` into one function `run_import(text, split, valid)` in Python. Import numbers separated by semicolons and then lines that start with "ok".

### Solution

```python
def run_import(text, split, valid=str.strip):
    rows = [row.strip() for row in split(text)]
    good = [row for row in rows if valid(row)]
    return good, len(rows) - len(good)


def by_semicolon(text):
    return text.split(";")


print(run_import("12; x7; 30", by_semicolon, str.isdigit))
print(run_import("ok 1\nno 2\nok 3", str.splitlines,
                 lambda row: row.startswith("ok")))
```

Output:
```text
(['12', '30'], 1)
(['ok 1', 'ok 3'], 1)
```

Both steps are now strategies, and any way of splitting can be combined with any check. `str.strip` as the default returns an empty text for blank rows, which counts as false.

### Key points

- Strategy: a varying algorithm is its own object or function and is passed in.
- Template method: a fixed frame in a base class with steps that subclasses fill in.
- Abstract steps must be written, and hooks may be replaced.
- With several independent variations, prefer strategies.
- One function is often enough for a strategy.

### Questions

Question: When would you replace an if statement with a strategy?
Answer: When variants are added often, are chosen from outside or by a setting, or need their own tests. With two stable cases in one place I leave the if, because it is easier to read.

Question: What is the difference between strategy and template method?
Answer: Strategy passes the varying part in as an object, so it can change at run time and be combined freely. Template method fixes the order of steps in a base class, and subclasses fill in single steps. The first uses composition, the second inheritance.

Question: What is a hook in a template method?
Answer: A step with a default body, often empty, which a subclass may replace but does not have to. An abstract step must be replaced. Hooks are places for extension that the author planned.

Question: Name a strategy that you use every day without calling it by that name.
Answer: The comparison or key function that you pass to a sort. The sort algorithm is the stable part, and the order is the exchangeable strategy.

## Observer and mediator: who talks to whom
An order is paid. The warehouse must pack, the customer gets a mail, and the statistics count one more. If the class `Order` calls all three, it knows the warehouse, mail and statistics, and each new wish changes `Order` again. The **observer** pattern turns this around: the order only says "I was paid", and whoever is interested listens.

### Observer

The object that has news is the **subject**. The ones that listen are **observers**. The subject has a list of them and calls each when something happens.

```python
class Events:
    def __init__(self):
        self._listeners = {}

    def on(self, name, listener):
        self._listeners.setdefault(name, []).append(listener)
        return lambda: self._listeners[name].remove(listener)

    def emit(self, name, data):
        for listener in list(self._listeners.get(name, [])):
            listener(data)


class Order:
    def __init__(self, order_id, events):
        self.id, self._events, self.paid = order_id, events, False

    def pay(self):
        self.paid = True
        self._events.emit("paid", self.id)


events, packed, mails = Events(), [], []
stop_mail = events.on("paid", lambda order_id: mails.append(order_id))
events.on("paid", packed.append)
Order(7, events).pay()
stop_mail()
Order(8, events).pay()
print(packed, mails)
```

Output:
```text
[7, 8] [7]
```

`Order` does not know the listeners. A new one is one more line at the place where the program is connected. `emit` goes through a **copy** of the list, because a listener may remove itself during the call.

### Details that go wrong

- **Forgotten listeners.** A window closes but still listens. The subject keeps a reference to it, so its memory is never freed, and it reacts although nobody sees it. Always offer a way to stop listening, and use it.
- **Errors.** If the first listener raises an error, the others are not called. Decide: catch and log each error, or let it stop everything.
- **Order.** Do not depend on the order of listeners. If B needs the result of A, this is one process and not two reactions.
- **Circles.** A changes B, B informs A, and it never ends. Inform only when the value really changed.
- **Same thread.** The simple form calls the listeners at once and waits for them. A slow listener makes the subject slow. If this hurts, put the event into a queue.
- **Transactions.** If listeners send mail before the database commit, a rollback cannot take the mail back. Send events after the commit.

**Push or pull?** In the push form, the event contains the data. In the pull form, the listener gets only the subject and asks for what it needs. Push keeps the listener free from the subject. Prefer it, with a small event object such as `OrderPaid(id, amount)`.

The same idea appears in many sizes: click handlers in a user interface, streams of values in reactive libraries, and publish and subscribe between services. In the last case a message broker stands in between, so sender and receiver do not even run at the same time.

### Mediator

In a form, the checkbox "ship to another address" shows the address fields, the country changes the list of carriers, and the button is active only if all is valid. If each element talks to each other one, five elements have up to twenty connections. The **mediator** is one object in the middle. Elements tell it what happened, and it decides what the others do.

```python
class CheckoutForm:
    """The mediator: all rules between the fields are here."""
    def __init__(self):
        self.values = {"other_address": False, "address": "", "country": "NO"}
        self.carriers = []
        self.can_send = False
        self.changed("country", "NO")

    def changed(self, field, value):
        self.values[field] = value
        if field == "country":
            self.carriers = ["post", "bike"] if value == "NO" else ["post"]
        needs_address = self.values["other_address"]
        self.can_send = not needs_address or bool(self.values["address"])


form = CheckoutForm()
print(form.can_send, form.carriers)
form.changed("other_address", True)
form.changed("country", "PE")
print(form.can_send, form.carriers)
form.changed("address", "Main street 5")
print(form.can_send)
```

Output:
```text
True ['post', 'bike']
False ['post']
True
```

The fields can be simple and used again elsewhere. The rules are in one place, where you can test them without a screen. The danger is that the mediator grows into a class that knows everything. Keep one mediator per dialog or process.

| Pattern | Communication | Who knows the rules |
|---|---|---|
| Observer | one says it, many react | each listener its own |
| Mediator | many tell one, and one directs | the mediator |

Other examples: a chat room object that passes messages between users, or the control tower for planes. An orchestrator of a long business process is a mediator too.

> Observer makes adding a reaction easy and following the program hard. When you ask "what happens after payment?", no single file has the answer. For a process with fixed steps, a plain method that calls the steps is better.

### Exercise

A `Stock` informs listeners about each change of a count. A listener should warn when fewer than 5 pieces are left. It must warn once and not again at 3 and 2, and it must be ready again after the stock was filled. Write the listener.

### Solution

```python
class LowStockWarning:
    def __init__(self, limit, warn):
        self.limit, self.warn, self.low = limit, warn, set()

    def __call__(self, product, count):
        if count < self.limit and product not in self.low:
            self.low.add(product)
            self.warn(f"{product}: only {count} left")
        elif count >= self.limit:
            self.low.discard(product)


listener = LowStockWarning(5, print)
for count in (6, 4, 3, 20, 2):
    listener("tea", count)
```

Output:
```text
tea: only 4 left
tea: only 2 left
```

The listener has its own state, the set of products that are already low. The stock knows nothing of warnings. `__call__` makes the object usable like a function, so it fits any subject that calls its listeners.

### Key points

- With observer, the subject reports a fact and does not know who reacts.
- Offer a way to stop listening, or memory and strange reactions remain.
- Decide what happens on errors, and never rely on the order of listeners.
- A mediator keeps the rules between several objects in one place.
- For a fixed process, plain calls are clearer than events.

### Questions

Question: Which problem does the observer pattern solve?
Answer: Several parts must react to a change, and the changing object should not know them. It keeps a list of listeners and calls them, so new reactions are added without touching it. Coupling gets lower.

Question: How can observers cause a memory leak?
Answer: The subject holds references to its listeners. If a listener is no longer needed but never unsubscribes, it cannot be freed as long as the subject lives. Unsubscribe at the end of its life, or hold it with weak references.

Question: What is the difference between observer and mediator?
Answer: With observer, one object sends news to many who react independently. With mediator, many objects talk to one central object that contains the rules and directs the others. A mediator often uses observers to hear from its parts.

Question: What is the difference between observer and publish-subscribe with a broker?
Answer: In observer, the subject knows its listeners as a list and usually calls them directly in the same program. With a broker, both sides know only the broker and a topic, can run in different programs, and messages can wait. That adds delivery problems such as repeats.

## Command and memento: actions as objects and undo
Usually an action is a method call. It happens and is gone. Sometimes you need more: put it into a list, run it later, write it down, undo it. The **command** pattern makes the action an object with a method `do` (often named `execute`), and all values that it needs inside.

### Undo and redo

```python
class Insert:
    def __init__(self, position, text):
        self.position, self.text = position, text

    def do(self, document):
        document[self.position:self.position] = self.text

    def undo(self, document):
        del document[self.position:self.position + len(self.text)]


class Editor:
    def __init__(self):
        self.document, self._done, self._undone = [], [], []

    def run(self, command):
        command.do(self.document)
        self._done.append(command)
        self._undone.clear()

    def undo(self):
        if self._done:
            command = self._done.pop()
            command.undo(self.document)
            self._undone.append(command)

    def redo(self):
        if self._undone:
            command = self._undone.pop()
            command.do(self.document)
            self._done.append(command)

    def text(self):
        return "".join(self.document)


editor = Editor()
editor.run(Insert(0, "tea"))
editor.run(Insert(0, "hot "))
editor.undo()
print(editor.text())
editor.redo()
print(editor.text())
editor.undo()
editor.run(Insert(3, " time"))
editor.redo()
print(editor.text())
```

Output:
```text
tea
hot tea
tea time
```

Two stacks do the work. `run` clears the second one, because after a new action the old future no longer fits. Forgetting this line is the most common mistake in interviews.

A command must remember what it needs to undo itself. A delete command must keep the deleted text. "Set the color to red" must keep the old color. It can learn this only at the moment of `do`.

### Other uses

- **Queue and later.** Jobs for a worker are commands. If they go over a network, the command is data (a name and values), and the receiver finds the matching code.
- **Macro.** A list of commands is a command too, with `do` for each and `undo` in reverse order. This is the composite pattern.
- **Buttons and keys.** A menu entry, a button and a shortcut can share one command. It can also say if it is possible now, so that the button is gray.
- **Log.** If you store all commands, you can repeat them after a crash.

If you need only "run later" and no undo, a function or lambda is enough. In Python, `functools.partial(send, "mina", "hi")` is a small command.

A command has four roles in books: the **invoker** (the button) calls it, the **receiver** (the document) does the work, the **client** creates it and connects both. The point is that the button knows nothing about documents.

### Memento: save a state

Some actions cannot be reversed by calculation. After "make the picture blurry", nobody can compute the old picture. Then you save the state before. The **memento** pattern does this without opening the object: it gives out a snapshot that only it can read.

```python
class Game:
    def __init__(self):
        self._level, self._lives, self._items = 1, 3, []

    def play(self, item):
        self._level += 1
        self._lives -= 1
        self._items.append(item)

    def save(self):
        return (self._level, self._lives, tuple(self._items))

    def load(self, snapshot):
        self._level, self._lives, items = snapshot
        self._items = list(items)

    def __str__(self):
        return f"level {self._level}, lives {self._lives}, {self._items}"


game = Game()
game.play("key")
saved = game.save()
game.play("lamp")
game.play("rope")
print(game)
game.load(saved)
print(game)
```

Output:
```text
level 4, lives 0, ['key', 'lamp', 'rope']
level 2, lives 2, ['key']
```

The snapshot is a tuple with a tuple inside, so it cannot change. If `save` returned the real list, playing on would change the saved state too. This is the usual bug with mementos: a shallow copy.

The one who keeps the snapshots, for example a list of save games, does not look inside. So the class can change its inner fields freely. If snapshots are stored in files, add a version number, because old files must be readable by new code.

### Which way for undo?

| Point | Command with undo | Memento |
|---|---|---|
| Memory | small, only the difference | whole state each time |
| Work to write | each command needs its reverse | one save and one load |
| Risk | a wrong reverse damages the state | large states cost memory |
| Good for | text editors, many small steps | games, forms, small states |

Both can be mixed: a snapshot every 100 steps, and the commands in between. With unchangeable data structures, saving is nearly free, because old and new versions share most of their parts.

> Undo works only for effects inside your program. A sent mail or a payment cannot be undone. For these you need a counter action, such as a refund, and the user must know the difference.

### Exercise

Write a command `Move(piece, target)` for a board stored as a dictionary from place to piece. The move may capture a piece on the target. `undo` must bring everything back.

### Solution

```python
class Move:
    def __init__(self, start, target):
        self.start, self.target, self.captured = start, target, None

    def do(self, board):
        self.captured = board.get(self.target)
        board[self.target] = board.pop(self.start)

    def undo(self, board):
        board[self.start] = board.pop(self.target)
        if self.captured is not None:
            board[self.target] = self.captured


board = {"a1": "white rook", "a8": "black rook"}
move = Move("a1", "a8")
move.do(board)
print(board)
move.undo(board)
print(dict(sorted(board.items())))
```

Output:
```text
{'a8': 'white rook'}
{'a1': 'white rook', 'a8': 'black rook'}
```

The captured piece is saved in `do`, because only then is it known. The command does not need the piece as a parameter, since the board knows what stands on the start place.

### Key points

- A command is an action as an object, so it can be stored, queued, logged and undone.
- Undo and redo use two stacks, and a new action clears the redo stack.
- A command saves in `do` what it needs for `undo`.
- A memento is a snapshot that others keep but do not open.
- Copy inner lists in a snapshot, or the past changes with the present.

### Questions

Question: How would you implement undo and redo?
Answer: Each change is a command with do and undo. Done commands go onto a stack. Undo takes the last one, reverses it and puts it onto a second stack, from which redo takes it. A new action clears the second stack.

Question: When do you use a memento instead of an undo method in a command?
Answer: When the action cannot be reversed by calculation or the reverse is hard to write correctly, and the state is small enough to copy. Commands with undo save memory when the state is large and the changes are small.

Question: What does the command pattern decouple?
Answer: The one who triggers an action from the one who carries it out. A button knows only an object with a method to run. The same command can come from a menu, a key, a queue or a log.

Question: Why must a memento not contain references to the live inner lists?
Answer: Later changes would also change the saved state, so loading it would not bring the old state back. A snapshot needs its own copies or unchangeable data.

## State and chain of responsibility
A document is a draft, then in review, then published. The button "publish" does something different in each state, and something else for an editor than for an author. The first solution is a field `state` and an `if` in every method. With four states and six methods, you get 24 branches in six places. Two patterns bring order: **state** for behavior that depends on the situation, and **chain of responsibility** for a request that passes several possible handlers.

### State

Each state becomes an object that knows what every operation does in this state. The document passes the calls on to its current state.

```python
class Draft:
    name = "draft"

    def publish(self, document, role):
        document.state = Published() if role == "editor" else Review()

    def edit(self, document, text):
        document.text = text


class Review:
    name = "review"

    def publish(self, document, role):
        if role != "editor":
            raise PermissionError("only an editor can publish")
        document.state = Published()

    def edit(self, document, text):
        document.text = text
        document.state = Draft()


class Published:
    name = "published"

    def publish(self, document, role):
        raise ValueError("already published")

    def edit(self, document, text):
        raise ValueError("make a new version")


class Document:
    def __init__(self, text):
        self.text, self.state = text, Draft()

    def publish(self, role):
        self.state.publish(self, role)

    def edit(self, text):
        self.state.edit(self, text)


document = Document("hello")
for action, value in [("publish", "author"), ("edit", "hello all"),
                      ("publish", "author"), ("publish", "editor"),
                      ("edit", "bye")]:
    try:
        getattr(document, action)(value)
        print(action, value, "->", document.state.name)
    except (ValueError, PermissionError) as error:
        print(action, value, "->", error)
```

Output:
```text
publish author -> review
edit hello all -> draft
publish author -> review
publish editor -> published
edit bye -> make a new version
```

All rules for one state are in one class. A new state is a new class. States have no data of their own here, so one shared object per state would be enough.

### The table version

If states differ mainly in **which changes are allowed**, and not in behavior, a table is shorter and can be printed for the business:

```python
ALLOWED = {
    ("new", "pay"): "paid",
    ("new", "cancel"): "cancelled",
    ("paid", "send"): "sent",
    ("paid", "cancel"): "refunded",
}


def next_state(state, event):
    if (state, event) not in ALLOWED:
        raise ValueError(f"cannot {event} when {state}")
    return ALLOWED[(state, event)]


print(next_state("new", "pay"), next_state("paid", "cancel"))
try:
    next_state("sent", "cancel")
except ValueError as error:
    print(error)
```

Output:
```text
paid refunded
cannot cancel when sent
```

A **finite state machine** is exactly this: a set of states, events, and allowed changes. Everything that is not in the table is forbidden. This is safer than several true and false fields. With `is_paid`, `is_sent` and `is_cancelled`, eight combinations are possible, and most make no sense.

### State and strategy

Both hold an object that decides behavior, and their drawings are the same. The difference: a strategy is chosen from outside and does not know the others. States know each other and change the current one themselves, as part of a life cycle.

### Chain of responsibility

A purchase must be approved. Up to 100 the team lead can do it, up to 1,000 the manager, and above that the director. The sender does not want to know who decides. A **chain of responsibility** passes the request along until someone handles it.

```python
class Approver:
    def __init__(self, title, limit, following=None):
        self.title, self.limit, self.following = title, limit, following

    def approve(self, amount):
        if amount <= self.limit:
            return self.title
        if self.following is None:
            return "nobody may approve this"
        return self.following.approve(amount)


chain = Approver("lead", 100, Approver("manager", 1000,
                 Approver("director", 20_000)))
print([chain.approve(amount) for amount in (50, 700, 5000, 90_000)])
```

Output:
```text
['lead', 'manager', 'director', 'nobody may approve this']
```

Always decide what happens at the end of the chain. A request that nobody handles and nobody notices is a hidden error.

A second form is more common today: **every** member does its part and then calls the next one. Web frameworks call it **middleware**. One checks the login, one measures time, one compresses. Each can stop the request, or change it on the way in and the answer on the way out.

```python
def build(handler, *layers):
    for layer in reversed(layers):
        handler = layer(handler)
    return handler


def with_login(following):
    return lambda request: (following(request) if request.get("user")
                            else "401 log in first")


def with_shout(following):
    return lambda request: following(request).upper()


app = build(lambda request: f"200 hello {request['user']}", with_shout, with_login)
print(app({"user": "mina"}), "/", app({}))
```

Output:
```text
200 HELLO MINA / 401 LOG IN FIRST
```

`with_shout` is outside, so it also changes the answer of the login layer. As with decorators, the order counts. In fact, a chain in this form is a stack of decorators around a function.

### When to use them

| Sign | Pattern |
|---|---|
| the same `if state ==` in many methods | state |
| only the allowed changes matter | table |
| several candidates, the first that fits handles it | chain |
| each step adds something | middleware |

> In an interview about an order, an elevator or a machine, draw the states first. The missing arrows are the rules, and most bugs are arrows that nobody forbade.

### Exercise

A support ticket is `open`, `waiting` (for the customer) or `closed`. An answer from the team moves `open` to `waiting`. A message from the customer moves `waiting` and `closed` back to `open`. The team can close it from both other states. Write the table, and name one event that must be refused.

### Solution

```python
CHANGES = {
    ("open", "team answers"): "waiting",
    ("waiting", "customer writes"): "open",
    ("closed", "customer writes"): "open",
    ("open", "customer writes"): "open",
    ("open", "close"): "closed",
    ("waiting", "close"): "closed",
}

state = "open"
for event in ("team answers", "close", "customer writes"):
    state = CHANGES[(state, event)]
    print(event, "->", state)
print(("closed", "close") in CHANGES)
```

Output:
```text
team answers -> waiting
close -> closed
customer writes -> open
False
```

Closing a closed ticket is refused, and so is a team answer to a closed one. The task did not mention a customer message to an open ticket. The table made this gap visible, and staying in `open` is the natural answer. Ask about such gaps.

### Key points

- State: each situation is an object with all rules for it, and states cause the change to the next.
- A table is enough when only the allowed changes matter.
- One state field is safer than several true and false fields.
- Chain: a request passes along until one handles it, or each member adds a step.
- Define the end of a chain and the order of its members.

### Questions

Question: What is the difference between the state and the strategy pattern?
Answer: Both pass calls on to an exchangeable object. A strategy is an algorithm chosen from outside, and strategies do not know each other. States belong to a life cycle, and a state decides when the object moves to another one.

Question: Why are several boolean fields a bad way to store the state of an order?
Answer: They allow combinations that make no sense, such as sent and cancelled and not paid. One field with a fixed set of states makes them impossible, and a table of allowed changes makes the rules visible.

Question: Where do you find the chain of responsibility in web frameworks?
Answer: As middleware. Each layer gets the request, can stop it, change it or pass it on, and can also change the answer on the way back. Login, logging and compression are typical layers.

Question: What must you watch when you build a chain?
Answer: The order of its members, because an early one can stop or change the request, and the end, because a request that nobody handles must give a clear result. Long chains are also harder to debug.

## Iterator, visitor and interpreter
These three patterns are about walking through structures. You use the first every day, often without noticing. The other two are for trees with many operations and for small languages.

### Iterator

A collection can be a list, a tree or pages from a server. The one who uses it wants to say "give me the next" and not care how it is stored. An **iterator** is an object that remembers the position and returns one element after the other.

In Python, an object that can be used in `for` has `__iter__`, which returns an iterator with `__next__`. In Java the pair is `Iterable` and `Iterator`. In Python, a **generator** writes the iterator for you: `yield` gives out a value and pauses the function.

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value, self.left, self.right = value, left, right

    def __iter__(self):
        if self.left:
            yield from self.left
        yield self.value
        if self.right:
            yield from self.right


def pages(load):
    number = 1
    while rows := load(number):
        yield from rows
        number += 1


tree = Node(5, Node(2, Node(1), Node(3)), Node(9))
print(list(tree), max(tree), 3 in tree)

source = {1: ["a", "b"], 2: ["c"]}
for row in pages(lambda number: print("load", number) or source.get(number)):
    if row == "b":
        print("found", row)
        break
```

Output:
```text
[1, 2, 3, 5, 9] 9 True
load 1
found b
```

Because the tree can be walked with `for`, functions such as `max` and the operator `in` work with it for free. The second part shows **lazy** work: page 2 was never loaded, because the loop ended before.

Two traps: an iterator can be used **once**, and after the end it stays empty. And do not change a collection while you walk through it. Java raises a `ConcurrentModificationException` in many such cases, and Python may silently skip elements of a list. Collect the changes and make them afterward, or walk through a copy.

### Visitor

Think of a formula as a tree of numbers, sums and products. You want to calculate it, print it, simplify it, and tomorrow translate it. With one method per operation in each class, every new operation opens all classes. The **visitor** pattern collects one operation for all kinds in one class.

```java
interface Expression { <R> R accept(Visitor<R> visitor); }

interface Visitor<R> {
    R number(int value);
    R sum(Expression left, Expression right);
}

record Num(int value) implements Expression {
    public <R> R accept(Visitor<R> v) { return v.number(value); }
}

record Sum(Expression left, Expression right) implements Expression {
    public <R> R accept(Visitor<R> v) { return v.sum(left, right); }
}

class Calculate implements Visitor<Integer> {
    public Integer number(int value) { return value; }
    public Integer sum(Expression left, Expression right) {
        return left.accept(this) + right.accept(this);
    }
}

class Show implements Visitor<String> {
    public String number(int value) { return "" + value; }
    public String sum(Expression left, Expression right) {
        return "(" + left.accept(this) + " + " + right.accept(this) + ")";
    }
}

public class Main {
    public static void main(String[] args) {
        Expression formula = new Sum(new Num(1), new Sum(new Num(2), new Num(3)));
        System.out.println(formula.accept(new Show()));
        System.out.println(formula.accept(new Calculate()));
    }
}
```

Output:
```text
(1 + (2 + 3))
6
```

The trick is in `accept`. The call `formula.accept(visitor)` first chooses by the class of the formula. This class then calls the matching method of the visitor. So the code that runs depends on **two** types, the kind of node and the kind of visitor. This is called **double dispatch**.

A new operation is one new class. But a new kind of node, such as `Product`, changes the `Visitor` interface and every visitor. So the pattern fits structures whose kinds are stable, such as the parts of a language.

Newer languages have a lighter way. In Java, a `sealed` interface with a `switch` over records does the same, and the compiler reports a missing case. In Python, use `match` or `functools.singledispatch`. Know the visitor for interviews and for existing code. For new code, look at these ways first.

### Interpreter

When users need small rules, such as "country is NO and total above 500", you can give them a tiny language. The **interpreter** pattern represents each rule of the language as a class, and a sentence as a tree of objects that can evaluate itself. Trees of conditions are the usual case, also known as the **specification** pattern:

```python
class Rule:
    def __init__(self, test, text):
        self.test, self.text = test, text

    def __call__(self, item):
        return self.test(item)

    def __and__(self, other):
        return Rule(lambda x: self(x) and other(x),
                    f"({self.text} and {other.text})")

    def __or__(self, other):
        return Rule(lambda x: self(x) or other(x),
                    f"({self.text} or {other.text})")

    def __invert__(self):
        return Rule(lambda x: not self(x), f"not {self.text}")


def country(code):
    return Rule(lambda order: order["country"] == code, f"country {code}")


def above(total):
    return Rule(lambda order: order["total"] > total, f"total > {total}")


free_shipping = (country("NO") & above(500)) | above(2000)
print(free_shipping.text)
orders = [("NO", 600), ("PE", 600), ("PE", 2500)]
print([free_shipping({"country": c, "total": t}) for c, t in orders])
print((~above(100)).text)
```

Output:
```text
((country NO and total > 500) or total > 2000)
[True, False, True]
not total > 100
```

Rules are now values: you can store them, combine them, test each alone and show them to people. If users type rules as text, a parser first turns the text into such a tree. For larger languages use a parser tool, and never run user text as program code.

> Choose the simplest of the three that works: a loop for one walk, a recursive function for one operation on a tree, and a pattern only when the second and third operation arrive.

### Exercise

Write a generator `chunks(items, size)` that gives lists of at most `size` elements and works for any iterable, also for one without a length.

### Solution

```python
def chunks(items, size):
    group = []
    for item in items:
        group.append(item)
        if len(group) == size:
            yield group
            group = []
    if group:
        yield group


print(list(chunks(range(7), 3)))
print(list(chunks("ab", 5)), list(chunks([], 2)))
```

Output:
```text
[[0, 1, 2], [3, 4, 5], [6]]
[['a', 'b']] []
```

It never asks for `len(items)`, so it works with files, other generators and endless sources. The new list in `group = []` is important. `group.clear()` would empty the list that the caller has already received.

### Key points

- An iterator hides how a collection is stored and gives one element at a time.
- Generators write iterators for you and work lazily.
- Do not change a collection while you walk through it.
- Visitor: new operations are easy, new kinds are hard. It uses double dispatch.
- Interpreter and specification turn rules into objects that can be combined.

### Questions

Question: When is the visitor pattern a good choice, and when a bad one?
Answer: Good when the kinds of nodes are stable and operations are added often, as with syntax trees. Bad when new kinds appear often, because each one changes the visitor interface and all visitors.

Question: What is double dispatch?
Answer: The method that runs depends on the real types of two objects. In visitor, `accept` chooses by the element's class, and then calls the method of the visitor for this class, which is chosen by the visitor's class.

Question: What advantage does a lazy iterator have over returning a list?
Answer: Elements are created only when asked for, so the first one comes quickly, little memory is needed, endless sources are possible, and work is saved if the caller stops early. The price is that it can be walked only once.

Question: What happens if you remove elements from a list while looping over it?
Answer: The positions move, so elements can be skipped. In Java, many collections raise a ConcurrentModificationException. Walk through a copy, build a new list, or use the remove method of the iterator in Java.
