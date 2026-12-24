---
title: In depth
level: advanced
---

## Patterns for behavior that varies
Design patterns are names for solutions that come up often. Learn the problem each one solves, not only its diagram. Strategy: a rule can be exchanged, such as how a price is calculated, so you pass it in. Observer: several parts must react to an event that the sender should know nothing about. Decorator: you add behavior around an object with the same interface, such as logging or caching. Factory: the choice of class is made in one place. In languages with functions as values, a strategy is often just a function, and a class hierarchy for it is too much. A pattern costs an extra step for each reader. Add it when a second or third variant really appears, since a simple `if` with two cases is often the better design.

```python
def no_discount(total):
    return total


def ten_percent(total):
    return total * 0.9


def with_minimum(rule, minimum):  # decorates another rule
    return lambda total: rule(total) if total >= minimum else total


def checkout(total, rule=no_discount):
    return round(rule(total), 2)


sale = with_minimum(ten_percent, minimum=50)
print(checkout(100, sale), checkout(20, sale), checkout(20))
```

Output:
```text
90.0 20 20
```

### Key points

- Replace it when variants keep being added, are chosen from outside or must be tested alone.

### Questions

Question: When would you replace an if statement with a strategy, and when would you leave it?
Answer: Replace it when variants keep being added, are chosen from outside or must be tested alone. Leave it when there are two stable cases in one place, because the pattern would only add steps for the reader.

## Values, identities and borders
Some objects are defined by what they contain, such as an amount of money or a date range. These are value objects: two with the same content are equal, and they should never change. You make a new one instead. Put rules in them, for example that you cannot add euros to dollars. Then a wrong calculation is stopped early and not found in a report. Other objects have an identity that stays the same while their data changes, such as a customer. Compare those by id. Next, decide which objects change together. An order and its lines have a shared rule, such as a maximum total, so change the lines only through the order, and save them together. Large groups cause locks and slow loading, so keep them small and refer to others by id.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Money:
    cents: int
    currency: str

    def __add__(self, other):
        if self.currency != other.currency:
            raise ValueError("different currencies")
        return Money(self.cents + other.cents, self.currency)


print(Money(500, "EUR") + Money(250, "EUR") == Money(750, "EUR"))
try:
    Money(500, "EUR") + Money(250, "USD")
except ValueError as error:
    print(error)
```

Output:
```text
True
different currencies
```

### Key points

- The amount and its currency stay together, and the type can refuse to mix currencies.

### Questions

Question: What do you gain by using a Money type instead of a plain number for prices?
Answer: The amount and its currency stay together, and the type can refuse to mix currencies. Wrong calculations then fail at once, and the rule lives in one place instead of in every calculation.

## Working through a design task
In an interview you may be asked to design a parking garage or a card game in classes. Start with the use cases, not with nouns. For a garage: a car enters and gets a place, a car leaves and pays, someone asks for free places. Ask what is out of scope. Then name the few objects that these steps need, and for each say what it knows and which rule it protects. Walk through one use case and see who calls whom. Next, ask what is likely to change, such as prices or vehicle types, and put a border only there. Finally, think about two cars taking the last place at the same moment. A common mistake is a tree of vehicle classes that differ only in a name, where a simple size field would do.

```python
class Garage:
    def __init__(self, free_by_size):
        self.free = dict(free_by_size)
        self.tickets = {}

    def enter(self, plate, size):
        if plate in self.tickets or self.free.get(size, 0) == 0:
            return False
        self.free[size] -= 1
        self.tickets[plate] = size
        return True

    def leave(self, plate):
        self.free[self.tickets.pop(plate)] += 1


garage = Garage({"small": 1, "large": 1})
print(garage.enter("AB1", "small"), garage.enter("CD2", "small"))
garage.leave("AB1")
print(garage.enter("CD2", "small"))
```

Output:
```text
True False
True
```

### Key points

- Separate classes make sense only if they behave differently, with different rules or actions.

### Questions

Question: In the garage task, when would you create separate classes for car and truck, and when is a size field enough?
Answer: Separate classes make sense only if they behave differently, with different rules or actions. If they differ only in how much space they need, a size field is simpler and easier to change.
