---
title: Objects from zero
level: basic
---

## Classes, objects and what they are for
A small program can be a list of steps. When it grows, the same data is touched from many places. The balance of an account is changed in eleven files, and one of them forgets to check for an overdraft. **Object-oriented programming** answers this with one idea: keep data and the code that works on it together, and let the rest of the program ask instead of reaching in.

An **object** is a thing in your program that has three properties:

- **State**: what it knows, such as a balance.
- **Behavior**: what it can do, such as withdraw.
- **Identity**: it is this one and no other, even if another object has equal state.

A **class** is the plan from which objects are made. From one class `Account` you can make a million accounts, each with its own state.

```python
class Account:
    def __init__(self, owner):
        self.owner = owner
        self.balance = 0

    def deposit(self, amount):
        self.balance += amount

    def withdraw(self, amount):
        if amount > self.balance:
            return False
        self.balance -= amount
        return True


mina = Account("Mina")
omar = Account("Omar")
mina.deposit(50)
print(mina.withdraw(20), mina.balance)
print(omar.withdraw(20), omar.balance)
```

Output:
```text
True 30
False 0
```

### Reading this program

`__init__` is the **constructor** in Python. It runs when you write `Account("Mina")` and gives the new object its first state. `self` is the object on which a method was called. In `mina.withdraw(20)`, `self` is `mina`. A function inside a class is a **method**. A value stored in an object is a **field** or attribute.

The program that uses the object does not need to know how the check for the balance works. It asks "withdraw 20", and the object decides. This is the difference that matters. If you only put data into a class and calculate everything outside, you have a class but not much of a design.

### The same in Java

Java is stricter. Fields have types, and words such as `private` say who may see them. You will meet both languages in this course, because interviews use both.

```java
class Counter {
    private static int made = 0;
    private final String name;
    private int value = 0;

    Counter(String name) {
        this.name = name;
        made++;
    }

    void add() { value++; }

    String show() { return name + "=" + value; }

    static int howMany() { return made; }
}

public class Main {
    public static void main(String[] args) {
        Counter clicks = new Counter("clicks");
        Counter errors = new Counter("errors");
        clicks.add();
        clicks.add();
        System.out.println(clicks.show() + " " + errors.show());
        System.out.println(Counter.howMany());
    }
}
```

Output:
```text
clicks=2 errors=0
2
```

`static` means that the value belongs to the class and not to an object. All counters share one `made`. `final` means that the field is set once and never points to something else. `this` is Java's word for `self`.

Use static fields rarely. They are shared by the whole program, so any part can change what another part depends on, and tests influence each other.

### Classes as nouns, with care

A first guess for classes is the nouns in the task: customer, order, product. It is a guess and not a rule. Ask for each candidate: does it have state that must follow rules? Does it do something? A thing with only one value and no behavior, such as a name, can stay a plain text. A thing that is not a noun in the text, such as a price rule, can deserve a class.

| Good sign for a class | Bad sign |
|---|---|
| has rules about its own data | only passes calls on |
| used in several places | exists once with one method |
| has a clear name in the domain | is called Manager, Helper, Data |

### Objects compared with functions and modules

Not everything should be a class. A calculation without state is a function: `price_with_tax(price, rate)`. A class with one method and no fields could usually be a plain function. In Java, where functions must live in a class, use a static method. Good designs mix functions, simple records and objects with rules.

> The question to ask is not "which class does this belong to?" but "who knows enough to do this, and who protects the rule?"

### Exercise

Write a class `Thermostat` with a target temperature. It accepts only targets between 5 and 30 and otherwise keeps the old one and returns False. `needs_heat(current)` tells if the current temperature is below the target.

### Solution

```python
class Thermostat:
    def __init__(self, target=20):
        self.target = target

    def set_target(self, value):
        if not 5 <= value <= 30:
            return False
        self.target = value
        return True

    def needs_heat(self, current):
        return current < self.target


hall = Thermostat()
print(hall.set_target(45), hall.target)
print(hall.set_target(22), hall.needs_heat(21))
```

Output:
```text
False 20
True True
```

The rule about the range lives in one place. Any screen or program that uses the thermostat gets it for free. The constructor should use the same check. The next lesson shows how to make such rules impossible to avoid.

### Key points

- An object has state, behavior and identity. A class is the plan for making objects.
- Keep data and the rules about it in one place, and let others ask.
- Static data belongs to the class and is shared by everything, so avoid it.
- A calculation without state should be a function, not a class.

### Questions

Question: What is the difference between a class and an object?
Answer: A class describes which fields and methods its objects have. An object is one concrete example in memory with its own values and its own identity. From one class you can make many objects.

Question: What are state, behavior and identity?
Answer: State is the data that the object holds, behavior is what its methods do, and identity makes it different from every other object, even one with equal data. Two accounts with a balance of 50 are still two accounts.

Question: When would you not write a class?
Answer: When there is no state and no rule to protect, such as for a pure calculation. A function is shorter and easier to test. A class with one method and no fields usually only adds words.

Question: Why are static mutable fields a problem?
Answer: They are shared by the whole program. Any code can change them, so results depend on what ran before, tests influence each other, and several threads can damage the value.

## Encapsulation: objects that protect their rules
In the last lesson, `balance` was open. Any line of code could write `mina.balance = -500`. All checks in `withdraw` are useless if someone can go around them. **Encapsulation** closes the way: the object hides its data and offers operations that keep it valid.

A rule that is always true for an object is an **invariant**. For an account: the balance is never negative. For a date range: the start is not after the end. The aim of encapsulation is not to hide for the sake of hiding. It is to make sure that every invariant is checked in one place, so that you can trust each object that you hold.

### Private data and public operations

```java
import java.util.ArrayList;
import java.util.List;

class Order {
    private final List<String> items = new ArrayList<>();
    private boolean sent = false;

    void add(String item) {
        if (sent) throw new IllegalStateException("already sent");
        items.add(item);
    }

    void send() {
        if (items.isEmpty()) throw new IllegalStateException("no items");
        sent = true;
    }

    List<String> items() { return List.copyOf(items); }
}

public class Main {
    public static void main(String[] args) {
        Order order = new Order();
        order.add("lamp");
        order.send();
        try {
            order.add("chair");
        } catch (IllegalStateException error) {
            System.out.println(error.getMessage());
        }
        try {
            order.items().add("table");
        } catch (UnsupportedOperationException error) {
            System.out.println("the list is a copy: " + order.items());
        }
    }
}
```

Output:
```text
already sent
the list is a copy: [lamp]
```

Two things protect the rule. `private` stops direct access. And `items()` returns a copy that cannot be changed. If it returned the real list, a caller could add to it, and the check in `add` would be avoided. This is a common hole: the field is private, but the object behind it leaks out.

### Levels of access

| Java word | Who can use it |
|---|---|
| `private` | only this class |
| no word | classes in the same package |
| `protected` | same package and subclasses |
| `public` | everyone |

Start with `private` and open only what others need. It is easy to open something later. It is hard to close it, because others already use it.

Python has no real lock. A name with one underscore, such as `_balance`, means "please do not touch from outside". Teams respect it. A **property** lets you check a value while the caller still writes a simple assignment:

```python
class Product:
    def __init__(self, name, cents):
        self.name = name
        self.cents = cents

    @property
    def cents(self):
        return self._cents

    @cents.setter
    def cents(self, value):
        if value < 0:
            raise ValueError("a price is not negative")
        self._cents = value


lamp = Product("Lamp", 1900)
lamp.cents = 1700
print(lamp.cents)
try:
    Product("Chair", -5)
except ValueError as error:
    print(error)
```

Output:
```text
1700
a price is not negative
```

The constructor also uses the setter, so an invalid product cannot be created at all. That is a strong habit: **an object is valid from its first moment**. Then no other method must ask "am I ready?"

### Getters and setters are not encapsulation

Some people make all fields private and then write `getX` and `setX` for each. The data is as open as before, only with more lines. The real step is to replace "set" with an operation that has a meaning:

| Open | With a meaning |
|---|---|
| `order.setStatus("sent")` | `order.send()` |
| `account.setBalance(account.getBalance() - 20)` | `account.withdraw(20)` |
| `user.setFailedLogins(0)` | `user.loginSucceeded()` |

This is called **tell, don't ask**. Do not ask an object for its data to decide something for it. Tell it what you want, and let it decide.

Simple data carriers are an exception. A record with the parts of an address, or the answer of an API, has no rules and may be open. Best make it unchangeable.

### Freedom to change

Hidden details can change without breaking others. A `Playlist` that offers `add`, `remove` and `total_seconds` can store the total or calculate it, use a list or a tree. Nobody outside notices. Every public field is a promise that you must keep. So the smaller the public part, the freer you are.

> Encapsulation protects against mistakes of colleagues, not against attackers. Code in the same program can get around it. Security needs borders between programs.

### Exercise

`Range` has a start and an end, and the start must not be after the end. Write it in Python so that it can never be invalid and cannot be changed after creation. Add `contains(value)`.

### Solution

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Range:
    start: int
    end: int

    def __post_init__(self):
        if self.start > self.end:
            raise ValueError("start is after end")

    def contains(self, value):
        return self.start <= value <= self.end


week = Range(1, 7)
print(week.contains(7), week.contains(8))
try:
    week.end = 0
except AttributeError:
    print("cannot change")
```

Output:
```text
True False
cannot change
```

A frozen dataclass refuses assignments, so the check at creation is enough for its whole life. If setters existed, moving both ends would pass through a moment in which the rule is broken.

### Key points

- An invariant is a rule that is always true for an object. Check it in one place.
- Make objects valid from the constructor on.
- Do not return inner lists directly. Return a copy or a read-only view.
- Offer operations with a meaning, not a setter for each field.
- Everything public is a promise. Start private.

### Questions

Question: What is encapsulation, and what is it good for?
Answer: The object hides its data and offers operations that keep its rules true. So invalid states cannot appear, errors are found in one place, and the inner structure can change without changing the callers.

Question: Is a class with private fields and a getter and setter for each well encapsulated?
Answer: No. Everyone can still read and set everything, so the rules live outside. Better are operations with a meaning, such as `withdraw` or `send`, that check the rule and change several fields together.

Question: A class has a private list and a method that returns this list. What can go wrong?
Answer: The caller gets the real list and can change it without the checks of the class. Return an unchangeable copy or view, or offer methods for the questions that callers have.

Question: What is an invariant? Give an example.
Answer: It is a condition that is true for an object after its creation and after each public method, such as "the end of a booking is after its start". The constructor and each method that changes something must keep it.

## Abstraction and interfaces
You drive a car with a wheel and pedals. You do not think about valves. Someone chose which parts you see and which stay below the floor. **Abstraction** is this choice: show what matters for the user of a thing, and leave out the rest.

Encapsulation and abstraction are close, and interviewers like to ask for the difference. Abstraction decides **what** the outside sees, the shape of the offer. Encapsulation makes sure that the inside **stays** hidden and valid. You design the abstraction first. Then you protect it.

### Interfaces: a promise without a body

An **interface** lists operations that a class must have, without saying how they work. Code that needs only these operations can accept any class that keeps the promise.

```java
import java.util.List;

interface Channel {
    void send(String to, String text);
}

class EmailChannel implements Channel {
    public void send(String to, String text) {
        System.out.println("email to " + to + ": " + text);
    }
}

class SmsChannel implements Channel {
    public void send(String to, String text) {
        String cut = text.length() > 12 ? text.substring(0, 12) : text;
        System.out.println("sms to " + to + ": " + cut);
    }
}

class Reminder {
    private final Channel channel;

    Reminder(Channel channel) { this.channel = channel; }

    void remind(String name) { channel.send(name, "Your visit is tomorrow"); }
}

public class Main {
    public static void main(String[] args) {
        for (Channel channel : List.of(new EmailChannel(), new SmsChannel())) {
            new Reminder(channel).remind("Mina");
        }
    }
}
```

Output:
```text
email to Mina: Your visit is tomorrow
sms to Mina: Your visit i
```

`Reminder` does not know if it sends an email or an SMS. You can add a third channel without opening the class `Reminder`. In a test, you give it a fake channel that only remembers the calls.

### Abstract classes

An **abstract class** stands between an interface and a normal class. It can have fields and finished methods, and it leaves some methods open for subclasses. You cannot make an object of it directly.

| Point | Interface | Abstract class |
|---|---|---|
| Says | what it can do | what it is, partly built |
| Fields with state | no | yes |
| Finished methods | default methods in Java | yes |
| How many per class | many | one in Java |
| Use it for | a role that different classes can play | shared code of close relatives |

Prefer an interface when you only need a role. Use an abstract class when several subclasses really share state and steps.

### Interfaces in Python

Python does not ask for a declaration. If an object has a method `send`, it can be used as a channel. This is **duck typing**. For larger programs, two tools make the promise visible. An **abstract base class** refuses to create an object with missing methods. A **Protocol** describes the needed methods for a type checker, and classes fit without mentioning it.

```python
from abc import ABC, abstractmethod


class Storage(ABC):
    @abstractmethod
    def save(self, key, value): ...

    @abstractmethod
    def load(self, key): ...


class MemoryStorage(Storage):
    def __init__(self):
        self._data = {}

    def save(self, key, value):
        self._data[key] = value

    def load(self, key):
        return self._data.get(key)


class HalfStorage(Storage):
    def save(self, key, value):
        pass


store = MemoryStorage()
store.save("a", 1)
print(store.load("a"))
try:
    HalfStorage()
except TypeError:
    print("HalfStorage is not complete")
```

Output:
```text
1
HalfStorage is not complete
```

### Finding a good abstraction

A good interface speaks the language of its user and not of its first implementation. Compare `save(key, value)` with `executeInsertStatement(table, columns)`. The second one lets the database shine through. If you later want files, nothing fits. This is a **leaky abstraction**: details that should be hidden force their way out.

All abstractions leak a little. A remote storage that looks like a local one can still be slow or fail. Then the honest way is to show it in the promise: `save` may report "not reachable".

### Not too early

An interface with one implementation and no test double adds a file and a jump for each reader. Wait until a second case exists or is certain, or until you need a border for tests. With one example, you do not yet know what the cases have in common. A wrong abstraction is harder to remove than some repeated lines.

> A good test: can you describe the interface in one sentence without the word "and"? "Something that can send a text to a person" is fine.

### Exercise

A report is written to a file today. Next month it should also go to a cloud storage. Define an abstraction in Python for the target and a function `write_report(lines, target)`. Show it with a target that keeps the lines in memory.

### Solution

```python
class MemoryTarget:
    def __init__(self):
        self.lines = []

    def write_line(self, text):
        self.lines.append(text)


def write_report(lines, target):
    target.write_line("REPORT")
    for number, line in enumerate(lines, 1):
        target.write_line(f"{number}. {line}")


target = MemoryTarget()
write_report(["sales up", "costs down"], target)
print(target.lines)
```

Output:
```text
['REPORT', '1. sales up', '2. costs down']
```

The promise is one method, `write_line(text)`. A file target and a cloud target will have the same method. The report does not open files, know paths or close connections. The memory target makes a test possible without a disk.

### Key points

- Abstraction chooses what the outside sees. Encapsulation keeps the inside hidden and valid.
- An interface is a promise of operations that several classes can keep.
- An abstract class can also share state and finished steps.
- Name operations in the words of the user, not of the first implementation.
- Do not make an interface before you need a second case or a border for tests.

### Questions

Question: What is the difference between abstraction and encapsulation?
Answer: Abstraction is about design: it shows only the operations that matter to the user. Encapsulation is about protection: it hides the data and keeps the rules true. An interface is a tool for the first, private fields are a tool for the second.

Question: When do you use an interface and when an abstract class?
Answer: An interface for a role that different, unrelated classes can play. An abstract class when close relatives share state and parts of an algorithm. In Java a class can have many interfaces but only one superclass, so the interface leaves more freedom.

Question: What is a leaky abstraction?
Answer: Details that should be hidden influence the user, such as a storage interface that takes SQL, or a remote call that looks local but fails by timeout. Some leaks cannot be avoided, and then they should be part of the documented promise.

Question: What does duck typing mean?
Answer: The type of an object does not matter, only that it has the needed methods. Python checks this at the moment of the call. Protocols and abstract base classes help to find missing methods earlier.

## Inheritance: when one thing really is another
You have a class `Employee` with a name and a monthly pay. Now you need managers, who have everything an employee has and a bonus. You could copy the class. Or you say: a manager **is an** employee, with a difference. That is **inheritance**. The new class, the **subclass**, gets all fields and methods of the **superclass**, and can add or replace some.

```python
class Employee:
    def __init__(self, name, monthly):
        self.name = name
        self.monthly = monthly

    def yearly_pay(self):
        return self.monthly * 12

    def summary(self):
        return f"{self.name}: {self.yearly_pay()}"


class Manager(Employee):
    def __init__(self, name, monthly, bonus):
        super().__init__(name, monthly)
        self.bonus = bonus

    def yearly_pay(self):
        return super().yearly_pay() + self.bonus


for person in (Employee("Omar", 3000), Manager("Mina", 4000, 5000)):
    print(person.summary())
print(isinstance(Manager("Lea", 1, 1), Employee))
```

Output:
```text
Omar: 36000
Mina: 53000
True
```

### What happens here

`super().__init__(...)` runs the constructor of the superclass, so that `name` and `monthly` are set. If you forget it, these fields do not exist. `yearly_pay` in `Manager` **overrides** the method, which means that it replaces it. It still uses the original with `super()` and adds the bonus.

Look at `summary`. It is written only in `Employee`, but for Mina it calls the `yearly_pay` of `Manager`. The method is chosen by the real object, not by the place of the call. This is powerful, and it is also the main danger, as you will see soon.

### Override and overload

These words sound alike and are often mixed up.

| Word | Meaning | Decided |
|---|---|---|
| Override | a subclass gives a new body to the same method | when the program runs, by the object |
| Overload | several methods with one name and different parameters | when the code is compiled, by the types |

Java has both. In Java, write `@Override` above a method that replaces another one. If you make a typing mistake in the name, the compiler then tells you, instead of silently creating a new method. Python has no overloading. You use default values.

### Reasons to use it, and not

Inheritance says "B can be used everywhere an A is expected". Use it only if this sentence is true for all of A, today and later. Good signs: the subclasses are real special cases, the superclass was made to be extended, and the tree has two or three levels.

"I want to use the code of A" is not enough. A `Stack` that inherits from a list gets `insert` in the middle, and the promise "last in, first out" is gone. Java's old class `Stack` extends `Vector` and has exactly this problem.

### The fragile base class

A subclass depends on the inside of its superclass, not only on its public promise. A change above can break something below, although nobody touched it.

```java
import java.util.ArrayList;
import java.util.List;

class Basket {
    protected final List<String> items = new ArrayList<>();

    void add(String item) { items.add(item); }

    void addAll(List<String> more) {
        for (String item : more) add(item);
    }
}

class CountingBasket extends Basket {
    int added = 0;

    @Override void add(String item) { added++; super.add(item); }

    @Override void addAll(List<String> more) {
        added += more.size();
        super.addAll(more);
    }
}

public class Main {
    public static void main(String[] args) {
        CountingBasket basket = new CountingBasket();
        basket.addAll(List.of("tea", "milk", "bread"));
        int real = basket.items.size();
        System.out.println(basket.added + " counted, " + real + " real");
    }
}
```

Output:
```text
6 counted, 3 real
```

The count is wrong, because `addAll` of the superclass uses `add`, which counts again. The author of the subclass had to know this detail. If the superclass changes it tomorrow, the "repaired" subclass breaks again. Java lets you say `final class` or `final` method, to forbid extension where you did not plan for it.

### Several superclasses

Python allows more than one superclass, Java only one. With two, a question appears: if both have a method `save`, which one is used? If both share one grandparent, this is the **diamond problem**. Python answers with a fixed search order, the **method resolution order**, which you see with `ClassName.__mro__`. Small classes without state that add one ability, called **mixins**, work well in this way. Larger mixes become hard to understand.

> Before you write `extends`, say the sentence aloud: "Every B is an A, and everything true for A is true for B." If you hesitate, let B have an A instead.

### Exercise

A colleague writes `class Kitchen(Room)`, `class Team(list)` and `class SavingsAccount(Account)` where savings accounts can never be overdrawn but normal ones can. Judge each one.

### Solution

- `Kitchen(Room)`: possible if kitchens have their own behavior. If they differ only by name, a field `kind` is enough.
- `Team(list)`: bad. A team has members, but it is not a list. All list operations, such as sorting or adding a number, would be open. Give the team a private list.
- `SavingsAccount(Account)`: dangerous. Code that works with any `Account` may expect that an overdraft is possible. The subclass allows less than the superclass promised. A rule object for the limit, held by the account, is safer.

### Key points

- Inheritance means that a subclass can stand wherever its superclass is expected.
- The method of the real object is used, even when the call is written in the superclass.
- Overriding is decided at run time by the object, overloading at compile time by the types.
- Subclasses depend on the inside of the superclass, so changes above can break them.
- Do not inherit only to use code again.

### Questions

Question: What is the difference between overriding and overloading?
Answer: Overriding replaces an inherited method with the same signature, and the object's real class decides at run time which one is used. Overloading means several methods with the same name and different parameters, and the compiler chooses by the declared types.

Question: Why is it a mistake to let a Stack inherit from a list class?
Answer: A stack is not a list. It would inherit operations such as insert in the middle, which break its promise. It should have a private list and offer only push, pop and peek.

Question: What is the fragile base class problem?
Answer: Subclasses depend on how the superclass works inside, for example which of its methods call each other. A harmless change in the superclass can then break subclasses. Composition or final classes avoid it.

Question: What is the diamond problem?
Answer: A class inherits from two classes that share a superclass, so it is unclear which version of a method or field applies. Java forbids several superclasses, and Python defines a fixed method resolution order.

## Polymorphism: one call, many behaviors
You have three kinds of shipping. Without objects, the code asks for the kind again and again:

```python
def cost(kind, kilograms):
    if kind == "letter":
        return 1
    elif kind == "parcel":
        return 4 + kilograms
    elif kind == "freight":
        return 40 + kilograms * 0.5


print(cost("parcel", 3), cost("freight", 100))
```

Output:
```text
7 90.0
```

This is fine once. But then `days(kind)`, `label(kind)` and `can_track(kind)` have the same chain. A new kind means searching all chains, and one is forgotten.

**Polymorphism** means "many forms". One call, such as `shipping.cost(3)`, does the right thing for each kind of object. The decision is made once, when the object is created.

```python
class Letter:
    days = 3

    def cost(self, kilograms):
        return 1


class Parcel:
    days = 2

    def cost(self, kilograms):
        return 4 + kilograms


class Freight:
    days = 7

    def cost(self, kilograms):
        return 40 + kilograms * 0.5


def offer(options, kilograms):
    return [(type(o).__name__, o.cost(kilograms), o.days) for o in options]


print(offer([Letter(), Parcel(), Freight()], 10))
```

Output:
```text
[('Letter', 1, 3), ('Parcel', 14, 2), ('Freight', 45.0, 7)]
```

`offer` has no question about kinds. A fourth kind is a new class, and no existing line changes.

### The kinds of polymorphism

| Kind | Example | Decided |
|---|---|---|
| Subtype | a method of an interface or superclass | at run time |
| Parametric | `List<T>`, generics | at compile time |
| Ad hoc | overloading, operators such as `+` | at compile time in Java |

When people say polymorphism in an interview about objects, they mean the first. The mechanism behind it is **dynamic dispatch**: when `o.cost(10)` runs, the program looks up the method in the class of the real object. In Java and C++, this is usually done with a table of method addresses per class, often called a **vtable**. The cost is tiny.

### Declared type and real type

In Java, a variable has a declared type, and the object has a real type. The declared type decides what you may call. The real type decides what happens.

```java
class Animal {
    String sound() { return "..."; }
    static String kind() { return "animal"; }
}

class Dog extends Animal {
    @Override String sound() { return "woof"; }
    static String kind() { return "dog"; }
    String fetch() { return "ball"; }
}

public class Main {
    static String describe(Animal animal) { return "some animal"; }
    static String describe(Dog dog) { return "a dog"; }

    public static void main(String[] args) {
        Animal pet = new Dog();
        System.out.println(pet.sound());
        System.out.println(describe(pet));
        System.out.println(Animal.kind() + " " + Dog.kind());
        if (pet instanceof Dog dog) {
            System.out.println(dog.fetch());
        }
    }
}
```

Output:
```text
woof
some animal
animal dog
ball
```

The second line surprises many people. `describe` is overloaded, so the compiler chooses by the declared type `Animal`. `sound` is overridden, so the real object decides. `pet.fetch()` alone would not compile, because `Animal` has no such method. Static methods are not overridden at all. They belong to their class.

### Polymorphism without inheritance

You do not need a superclass. In Java, an interface is enough. In Python, equal method names are enough. Functions as values are polymorphism too: `sorted(items, key=len)` behaves in another way for each function you pass.

### When the if is better

Do not replace every `if`. Two stable cases in one place are easier to read as an `if`. There is also a real trade-off. With classes, a new **kind** is easy (one new class), but a new **operation** touches every class. With a chain of cases, a new operation is one new function, but a new kind touches every function. Ask which of the two will grow. For a fixed set of kinds with many operations, such as the nodes of a formula, cases over the kind are a good design. Modern Java has sealed types and pattern matching in `switch` for it, and the compiler checks that no case is missing.

> An `if` on a type in many places is the sign. An `if` on a type in one place, usually where objects are created, is normal.

### Exercise

Discounts exist in three forms: none, a percent, and a fixed amount that never makes the price negative. Write them so that `total(price, discount)` contains no `if`.

### Solution

```python
class NoDiscount:
    def apply(self, price):
        return price


class PercentOff:
    def __init__(self, percent):
        self.percent = percent

    def apply(self, price):
        return price * (100 - self.percent) // 100


class AmountOff:
    def __init__(self, amount):
        self.amount = amount

    def apply(self, price):
        return max(0, price - self.amount)


def total(price, discount):
    return discount.apply(price)


for discount in (NoDiscount(), PercentOff(25), AmountOff(3000)):
    print(total(2000, discount))
```

Output:
```text
2000
1500
0
```

`NoDiscount` is important. It is an object that does nothing, a **null object**. So the caller never has to ask whether there is a discount.

### Key points

- Polymorphism lets one call do the right thing for each kind of object.
- It replaces repeated chains of questions about the kind.
- For overridden methods, the real object decides. For overloaded ones, the declared type decides.
- New kinds are easy with classes. New operations are easy with cases. Choose by what will grow.
- Interfaces or equal methods are enough. A common superclass is not needed.

### Questions

Question: What is polymorphism, in simple words and with an example?
Answer: The same call works on objects of different classes and does what is right for each. For example, `shipping.cost(10)` calculates in another way for a letter and for freight, and the caller does not ask which one it has.

Question: In Java, `Animal pet = new Dog()`. Which method runs for an overridden method, and which for an overloaded one that takes an Animal or a Dog?
Answer: For the overridden method, the version of Dog runs, because the real object decides at run time. For the overloaded method with `pet` as the argument, the version for Animal is chosen, because the compiler uses the declared type.

Question: How does dynamic dispatch work?
Answer: Each class has a table of its methods, and an object knows its class. At the call, the program finds the method in the table of the real class and runs it. Subclasses replace entries in this table when they override.

Question: When is a switch over the kind better than polymorphism?
Answer: When the set of kinds is fixed and small and new operations are added often. Then each operation is one function with all cases together. With polymorphism, every new operation would change every class.
