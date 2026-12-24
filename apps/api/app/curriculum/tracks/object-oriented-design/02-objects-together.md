---
title: How objects work together
level: basic
---

## Relations between objects, drawn in UML
Single objects are easy. A design is about how they are connected: who knows whom, who owns whom, and who may exist alone. Interviewers expect you to name these relations and to draw them quickly.

### Four strengths of a connection

**Dependency**: A uses B for a moment, for example as a parameter. `Printer.print(Document doc)` depends on `Document` and does not keep it.

**Association**: A knows B for longer and keeps a reference. A `Teacher` has a list of `Course` objects. Both live their own lives.

**Aggregation**: A is a group of B, but the parts can exist without it. A `Team` has `Player` objects. When the team ends, the players still exist, and they may be in another team too.

**Composition**: A owns B. The part belongs to one whole and ends with it. An `Order` has `OrderLine` objects. A line without its order makes no sense.

| Relation | Sentence | Life of the part | UML |
|---|---|---|---|
| Dependency | uses | not connected | dashed arrow |
| Association | knows | independent | line or arrow |
| Aggregation | has, shares | independent | empty diamond |
| Composition | owns | ends with the whole | filled diamond |
| Inheritance | is a | same object | empty triangle |
| Realization | keeps the promise of | same object | dashed, empty triangle |

The difference between aggregation and composition shows in the code by who creates the part and who else can hold it:

```python
class Player:
    def __init__(self, name):
        self.name = name


class Team:
    def __init__(self, players):
        self.players = list(players)


class Order:
    class Line:
        def __init__(self, product, count):
            self.product, self.count = product, count

    def __init__(self):
        self._lines = []

    def add(self, product, count):
        self._lines.append(Order.Line(product, count))

    def pieces(self):
        return sum(line.count for line in self._lines)


ana = Player("Ana")
red, blue = Team([ana]), Team([ana])
del red
print(blue.players[0].name)

order = Order()
order.add("lamp", 2)
order.add("chair", 4)
print(order.pieces())
```

Output:
```text
Ana
6
```

The team receives players from outside. The order creates its lines itself and gives them to nobody.

### How many: multiplicity

Numbers at the ends of a line say how many objects take part.

| Text | Meaning |
|---|---|
| `1` | exactly one |
| `0..1` | none or one |
| `*` or `0..*` | any number |
| `1..*` | at least one |
| `2..4` | from two to four |

"A customer has any number of orders, and an order has exactly one customer" is `1` on the customer side and `*` on the order side. For many on both sides, such as students and courses, often a class in between appears: `Enrollment`, with a date and a grade. Finding this class is a good moment in an interview.

### The class diagram

**UML** (Unified Modeling Language) is a set of drawings for software. For interviews, three are enough. The first is the **class diagram**. A box has three parts: name, fields, methods. A minus means private, a plus means public.

```text
+---------------------+   1        1..*  +----------------------+
| Order               |<filled>---------| OrderLine            |
+---------------------+                  +----------------------+
| - state: State      |                  | - product: Product   |
| - customer: Customer|                  | - count: int         |
+---------------------+                  +----------------------+
| + add(product, n)   |                  | + price(): Money     |
| + total(): Money    |                  +----------------------+
+---------------------+
          |
          | uses
          v
 <<interface>> Discount  <- - - -  PercentOff, AmountOff
```

### The sequence diagram

A class diagram shows structure and no time. A **sequence diagram** shows one case step by step. Time goes down.

```text
Customer      Order        Stock        Payment
   |--place()--->|            |             |
   |             |--reserve()>|             |
   |             |<---ok------|             |
   |             |--charge()--------------->|
   |             |<---------refused---------|
   |             |--release()>|             |
   |<--failed----|            |             |
```

This one is often more useful than the class diagram, because it shows who talks to whom, and missing methods become visible at once. If one object talks to all others and the others never talk, look at the design again.

### The state diagram

For an object with clear states, draw the states as circles and the allowed changes as arrows: `new -> paid -> sent`, and `new -> cancelled`. Each missing arrow is a rule: a sent order cannot be cancelled.

> Draw UML to think and to talk, not to document each getter. In an interview, five boxes with names, the important methods and the numbers on the lines are enough. Exact arrowheads are less important than saying aloud what a line means.

### Direction

Prefer connections in one direction. If an order knows its customer and the customer knows all orders, both sides must be changed together, and the program loads half the database. Ask which question you need to answer. "All orders of a customer" can be a query and does not have to be a list in the object.

### Exercise

Name the relation and the multiplicity: a house and its rooms, a library and its members, a car rental and the class `TaxCalculator` that it gets in one method, a song and playlists.

### Solution

- House and room: composition, 1 to 1..*. A room does not exist without its house.
- Library and member: association or aggregation, 1 to 0..*. A person goes on living without the library. If a person can be in several libraries, a `Membership` with a number and a start date belongs in between.
- Rental and calculator: dependency, because it is used only during the call.
- Song and playlist: aggregation, many to many. Deleting a playlist does not delete songs. The position in the list belongs to neither, so a `PlaylistEntry` is useful.

### Key points

- Dependency uses, association knows, aggregation shares, composition owns.
- With composition, the whole creates the parts and does not give them away.
- Many-to-many relations often hide a class with its own data.
- Class diagrams show structure, sequence diagrams show one case over time, and state diagrams show allowed changes.
- Prefer one direction for each connection.

### Questions

Question: What is the difference between aggregation and composition?
Answer: Both mean "has". In composition, the whole owns the part, usually creates it, and the part ends with it, such as an order and its lines. In aggregation, the part lives on its own and can be shared, such as a team and its players.

Question: Which UML drawings would you use in a design interview?
Answer: A small class diagram for structure with the numbers on the lines, and a sequence diagram for the most important case. If an object has a life cycle, such as an order, a state diagram shows the allowed changes and the rules.

Question: Students take many courses, and courses have many students. How do you model it?
Answer: With a class in between, Enrollment, which has one student, one course and its own data such as date and grade. A plain list on both sides has no place for this data and must be kept equal on both sides.

Question: Why avoid connections in both directions?
Answer: Each change must update both sides, and forgetting one gives wrong data. The two classes also cannot be used or tested alone. Usually one direction is enough, and the other question is answered by a search.

## Composition over inheritance
A game has a `Character`. Some characters can fly, some can swim, some can shoot. With inheritance you write `FlyingCharacter` and `SwimmingCharacter`. Then a duck comes that does both. Then a duck that shoots. Each new ability can double the number of classes. This is a **class explosion**, and it happens whenever two things vary independently and you put both into one tree.

**Composition** solves it: build an object from smaller objects that each do one thing. The object **has** a way to move, it **is** not a mover.

```python
class Walk:
    def move(self):
        return "walks"


class Fly:
    def move(self):
        return "flies"


class Bow:
    def attack(self):
        return "shoots an arrow"


class Nothing:
    def attack(self):
        return "waits"


class Character:
    def __init__(self, name, movement, weapon):
        self.name = name
        self.movement = movement
        self.weapon = weapon

    def turn(self):
        return f"{self.name} {self.movement.move()} and {self.weapon.attack()}"


hero = Character("Lia", Walk(), Bow())
print(hero.turn())
hero.movement = Fly()
print(hero.turn())
print(Character("Duck", Fly(), Nothing()).turn())
```

Output:
```text
Lia walks and shoots an arrow
Lia flies and shoots an arrow
Duck flies and waits
```

With three ways to move and four weapons you have seven small classes, not twelve combinations. And the hero can get wings in the middle of the game. An object cannot change its class, but it can change its parts.

### What the famous sentence means

"Favor composition over inheritance" does not say "never inherit". It says that composition is the safer first choice. Compare what each costs:

| Point | Inheritance | Composition |
|---|---|---|
| Knows about the other | the inside | only public methods |
| Can change at run time | no | yes |
| Several abilities | hard | easy |
| Unwanted methods | all are inherited | only what you offer |
| Code to write | little | some methods that pass calls on |
| Can stand for the other type | yes | only with an interface |

The last two lines are the price. If your class should offer five methods of its part, you write five short methods that pass the call on. This is **delegation**. In exchange, your class decides exactly what it offers.

### Repairing the counting basket

The basket in the lesson on inheritance counted twice, because the subclass depended on the inside of its superclass. With composition, the problem is gone:

```java
import java.util.ArrayList;
import java.util.List;

interface Basket {
    void add(String item);
    void addAll(List<String> more);
    int size();
}

class SimpleBasket implements Basket {
    private final List<String> items = new ArrayList<>();
    public void add(String item) { items.add(item); }
    public void addAll(List<String> more) { more.forEach(this::add); }
    public int size() { return items.size(); }
}

class CountingBasket implements Basket {
    private final Basket inner;
    private int added = 0;

    CountingBasket(Basket inner) { this.inner = inner; }

    public void add(String item) { added++; inner.add(item); }

    public void addAll(List<String> more) {
        added += more.size();
        inner.addAll(more);
    }

    public int size() { return inner.size(); }
    int added() { return added; }
}

public class Main {
    public static void main(String[] args) {
        CountingBasket basket = new CountingBasket(new SimpleBasket());
        basket.addAll(List.of("tea", "milk", "bread"));
        System.out.println(basket.added() + " counted, " + basket.size() + " real");
    }
}
```

Output:
```text
3 counted, 3 real
```

When `inner.addAll` calls `add`, it is the `add` of the inner object. It knows nothing about the counter. The counter also works with every basket, not only with one class. This form has a name, decorator, and gets its own lesson later.

### When inheritance is right

- The subclass really is a kind of the superclass, for all operations and in all places.
- You need the subclass where the superclass is expected.
- The superclass was built for extension and says which methods may be replaced.
- The tree stays flat.

Exceptions are a good example: `PaymentRefused` is an `ApplicationError`, and code that catches the general one should also catch the special one. Frameworks sometimes ask you to extend a class, and that is fine too.

A mix is common: an interface gives the type, small objects give the behavior, and perhaps one abstract class saves some repeated lines.

### How to move from one to the other

1. Give the subclass a private field of the old superclass.
2. Replace each inherited call by a call on the field.
3. Remove `extends`. The compiler shows which methods callers used. Offer only those that make sense.
4. If callers need the common type, extract an interface and let both classes keep it.

> Ask "is a" and "has a", and then a third question: "could this change while the object lives?" An employee who becomes a manager should not need a new object. So being a manager is a role that the employee has.

### Exercise

You find `class PdfReport(Report)`, `class HtmlReport(Report)`, `class EncryptedPdfReport(PdfReport)` and `class EmailedHtmlReport(HtmlReport)`. Name the things that vary, and sketch a design without this tree.

### Solution

Three things vary: the format (PDF, HTML), a treatment of the bytes (none, encrypted), and the way out (save, email). They are independent.

```python
def html(title):
    return f"<h1>{title}</h1>"


def scramble(text):
    return text[::-1]


class Report:
    def __init__(self, title, render, steps=(), deliver=print):
        self.title, self.render = title, render
        self.steps, self.deliver = steps, deliver

    def publish(self):
        content = self.render(self.title)
        for step in self.steps:
            content = step(content)
        self.deliver(content)


Report("Sales", html).publish()
Report("Sales", html, steps=[scramble]).publish()
```

Output:
```text
<h1>Sales</h1>
>1h/<selaS>1h<
```

There is one `Report`, and each part is a small function or object. A new format does not touch encryption or delivery. (`scramble` only stands for a real encryption step here.)

### Key points

- When two things vary independently, inheritance multiplies classes, and composition adds them.
- Composition uses only public methods, so changes inside the part do no harm.
- Parts can be exchanged while the program runs. A class cannot.
- Delegation costs some lines and gives you control over what you offer.
- Inheritance is right for real special cases with a flat tree.

### Questions

Question: Why is composition often preferred over inheritance?
Answer: The parts are connected only through public methods, so a change inside one does not break the other. Abilities can be combined freely and exchanged at run time, and the class offers only the methods it wants. Inheritance connects a subclass to the inside of its superclass for ever.

Question: What is a class explosion?
Answer: The number of subclasses grows as a product when several properties vary independently, such as format, encryption and delivery. Splitting each property into its own small object turns the product into a sum.

Question: What are the disadvantages of composition?
Answer: You write methods that pass calls on, there are more small objects to connect, and a reader must follow one more step. The object is also not automatically of the part's type, so you need an interface if callers expect it.

Question: Give an example where inheritance is the right choice.
Answer: A family of exceptions, where a payment error is an application error and should be caught with it. The subclass keeps all promises, the tree is flat, and the common type is really needed.

## Coupling and cohesion
Two words help you to judge any design. **Coupling** is how much one part depends on another. **Cohesion** is how well the things inside one part belong together. You want low coupling between parts and high cohesion inside each. Most of the principles in this course are ways to get there.

### A test for coupling

Ask: "If I change this class, how many others must I change?" And: "Can I test it without starting half the system?" Some kinds of coupling are worse than others:

| Kind, from bad to good | Example |
|---|---|
| Content | A changes private data inside B |
| Global | both use the same global variable |
| Control | A passes a flag that says how B should work |
| Structure | A gets a large object but needs one field |
| Data | A passes just the values that B needs |
| Message | A tells B something and waits for no answer |

You cannot have zero coupling, because then the parts would do nothing together. The aim is few, narrow and visible connections. A dependency that shows in the constructor is visible. One through a global variable or a shared database table is hidden, and hidden ones cause the surprises.

### The Law of Demeter

```python
class Wallet:
    def __init__(self, cents):
        self.cents = cents


class Customer:
    def __init__(self, wallet):
        self.wallet = wallet

    def pay(self, cents):
        if self.wallet.cents < cents:
            return False
        self.wallet.cents -= cents
        return True


def sell_bad(customer, price):
    if customer.wallet.cents >= price:
        customer.wallet.cents -= price
        return True
    return False


def sell_good(customer, price):
    return customer.pay(price)


mina = Customer(Wallet(1000))
print(sell_bad(mina, 400), sell_good(mina, 400), sell_good(mina, 400))
```

Output:
```text
True True False
```

Both functions work. But `sell_bad` knows that customers have wallets and that wallets have cents. If a customer pays by card tomorrow, every such place breaks. `sell_good` knows only that a customer can pay.

The **Law of Demeter** says: talk only to your direct partners. A method may use its own object, its parameters, things it creates and its fields. It should not reach through one object to the next, as in `a.b().c().d()`. The rule is about behavior. A chain on plain data or on a builder, such as `text.strip().lower()`, is no problem, because each step works on a value and does not open the inside of a stranger.

### A test for cohesion

Look at a class and ask which fields each method uses. If one half of the methods uses one half of the fields and the other half uses the rest, you have two classes in one.

```text
class UserService
  password_rules, hash_cost      <- register(), change_password()
  smtp_host, sender              <- send_welcome(), send_reset()
  avatar_folder, max_size        <- save_avatar(), delete_avatar()
```

These are three classes. The name gave a hint: "Service", "Manager" and "Util" say nothing about the job, so everything fits in. Try to describe a class in one sentence. If you need "and" several times, divide it.

| Low cohesion causes | Reason |
|---|---|
| large files that nobody understands | many topics together |
| conflicts between teams | all edit the same class |
| slow, complicated tests | everything must be prepared |
| surprise errors | a change for mail breaks avatars |

### Both together

Cohesion and coupling pull at each other. If you cut too fine, each class is perfectly clear, but one feature runs through fifteen of them. Then coupling is high again. So keep together what changes together. If two classes are always changed in the same commit, they are probably one thing. If one class is changed for three different reasons, it is probably three.

This also holds at larger scale. Modules, packages and services follow the same rule. Avoid circles: if package A needs B and B needs A, they are one package in two folders. Break the circle by moving the common part out, or by letting one side define an interface that the other keeps.

### Lowering coupling step by step

- Pass only what is needed: `is_adult(birth_year, year)`, not the whole user.
- Give dependencies through the constructor and not through global state.
- Depend on a small interface that you define, not on a large foreign class.
- Use events when the sender does not need to know who reacts.
- Hide a foreign library behind one class of your own.

Each step has a price. Events, for example, lower coupling but make the flow harder to follow. Use them where the freedom is worth it.

> Repeated code is sometimes better than a wrong connection. If two modules have three equal lines by accident and will develop apart, a shared helper ties them together for nothing.

### Exercise

`def print_label(order)` uses only `order.customer.address.city` and `order.id`. Name the kind of coupling and improve it. When would you leave it as it is?

### Solution

It is structure coupling, and it reaches through three objects. Write `print_label(order_id, city)`, and let the caller, who knows the order, pass the values. The function can then be tested with two plain values and used for returns too. Or tell the order: `order.shipping_label()`, if labels are really part of what an order knows. Leave it if the label will soon need ten fields of the order, because then a list of ten parameters is worse than one object.

### Key points

- Low coupling: a change stays in one place. High cohesion: everything in a class serves one job.
- Hidden coupling through globals or shared tables is the most dangerous.
- Tell your direct partner what you want, and do not reach through it.
- Fields that are used by separate groups of methods show separate classes.
- Keep together what changes together, and do not cut finer than that.

### Questions

Question: What are coupling and cohesion?
Answer: Coupling is the degree to which parts depend on each other, and cohesion is how closely the contents of one part belong together. Good designs have low coupling and high cohesion, so a change touches few places and each part is easy to understand and test.

Question: What does the Law of Demeter say, and what does it prevent?
Answer: A method should talk only to its own object, its parameters, its fields and what it creates, not to the inside of its partners. It prevents that code depends on the structure of distant objects, so these can change freely.

Question: How do you recognize a class with low cohesion?
Answer: It has a vague name, needs "and" in its description, and its methods fall into groups that use different fields. Different people change it for different reasons. Divide it along these groups.

Question: Can coupling be too low?
Answer: Yes. If you separate everything with interfaces and events, one simple action runs through many files, and nobody can see the flow. Things that always change together should stay together with a direct connection.
