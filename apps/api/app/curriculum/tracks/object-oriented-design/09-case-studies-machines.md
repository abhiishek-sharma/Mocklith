---
title: Case studies: places and machines
level: advanced
---

## How to solve a low-level design task
"Design a parking garage in classes." This is a **low-level design** or object-oriented design interview. You have 45 to 60 minutes, and often you must write working code for the core. Before the case studies begin, here is a method that works for all of them.

### The steps

| Minutes | Step | Result |
|---|---|---|
| 0 to 5 | Ask and limit | 4 to 6 use cases, what is out |
| 5 to 10 | Find objects | names with one sentence each |
| 10 to 20 | Relations and methods | small class diagram |
| 20 to 40 | Code the main case | running code for one path |
| 40 to 50 | Change and stress | extension, two threads, errors |

**Ask and limit.** Good questions: which kinds are there? How is the price made? One entrance or several? Must it run with many threads? Is there a database, or is all in memory? Say what you leave out.

**Find objects from use cases, not from nouns.** Write each use case as a sentence with an actor: "A driver enters and gets a ticket." Then ask for each step: who knows enough to do this? This idea is called the **information expert**: give a task to the class that has the data for it.

**Write one sentence for each class**: what it knows and which rule it protects. This is like a **CRC card** (class, responsibilities, collaborators), a small paper card with the name, the tasks and the partners. If a class has no rule and no behavior, it may be a plain value or a field.

**Walk through one case.** Say aloud: "The gate calls `enter`. The garage asks each floor for a free place..." Missing methods show up now, when they are cheap.

**Ask what will change.** Prices, kinds, ways to choose. Put a border, such as a strategy, only there.

### A small example of the first steps

Task: a cloakroom in a theater. Guests give coats and get a number. They return the number and get the coat. There are 200 hooks. A lost number costs a fee.

- Use cases: give a coat, get it back, lost number, how many are free.
- Classes: `Cloakroom` knows which hooks are used and protects the rule "one coat per hook". `Hook` has only a number, so a plain integer is enough. `Coat` has a description for lost numbers. A `Ticket` is just a number too.
- What may change: the fee.

```python
class Cloakroom:
    def __init__(self, hooks, lost_fee=500):
        self._free = list(range(hooks, 0, -1))
        self._coats = {}
        self._lost_fee = lost_fee

    def give(self, description):
        if not self._free:
            raise LookupError("no free hook")
        number = self._free.pop()
        self._coats[number] = description
        return number

    def take(self, number):
        if number not in self._coats:
            raise LookupError(f"no coat for {number}")
        self._free.append(number)
        return self._coats.pop(number)

    def take_without_number(self, description):
        matches = [n for n, text in self._coats.items() if text == description]
        if len(matches) != 1:
            raise LookupError(f"{len(matches)} coats fit")
        return self.take(matches[0]), self._lost_fee


room = Cloakroom(hooks=2)
first, second = room.give("red wool"), room.give("black")
print(first, second)
print(room.take(first), room.take_without_number("black"))
try:
    room.take(first)
except LookupError as error:
    print(error)
```

Output:
```text
1 2
red wool ('black', 500)
no coat for 1
```

One class is enough here. That is a valid result. Many candidates would make `Hook`, `Coat`, `Ticket`, `HookManager` and `TicketFactory`, with no rule in any of them.

### What interviewers look at

- Do you ask before you design?
- Are the class names from the domain, and does each class have a reason?
- Are rules protected, or can everybody change everything?
- Does the code run for the main case?
- When a requirement changes, how many classes must be touched?
- Do you notice two users at the same moment?

### Common mistakes

- Writing the full class tree of all vehicles before the first use case works.
- Forcing patterns into the task: "here I use a singleton, a factory and an observer".
- Getters and setters everywhere, and all logic in a `Manager`.
- Printing inside the domain classes. Return values and raise errors. The outer part prints.
- Using the current time and random values directly, so that nothing can be tested. Pass them in.

> Code from the inside to the outside: first the class with the central rule, then the ones around it. If time runs out, you have the most important part.

### Exercise

Do the first two steps for "design a movie ticket machine": write four questions, four use cases, and a list of classes with one sentence each.

### Solution

Questions: numbered seats or free choice? Several cinemas or one? How long is a seat reserved during payment? Are there discounts?

Use cases: a guest sees the shows of a day, chooses seats of a show, pays and gets a ticket, and an unpaid selection is freed after some minutes.

Classes:

- `Movie`: title and length, a value from the program.
- `Screen`: the fixed plan of seats in a room.
- `Show`: a movie on a screen at a time. It knows the state of each seat and protects "one seat is sold once".
- `Hold`: chosen seats with an end time.
- `PriceRule`: calculates the price, because discounts will change.

The important find is `Show`. The state of a seat belongs to a show and not to the seat in the room.

### Key points

- Limit the task, then find objects by walking through use cases.
- Give each task to the class that has the data for it.
- Write one sentence per class: what it knows and which rule it protects.
- Write running code for the main path first.
- Put a border only where change is likely.

### Questions

Question: How do you start a low-level design interview?
Answer: I ask four or five questions about kinds, prices, limits and parallel use, and write down the use cases and what is out. Then I name a few classes with one responsibility each and walk through the most important case before I write code.

Question: What does "information expert" mean?
Answer: Give a responsibility to the class that has the information needed for it. An order calculates its total, because it knows its lines. This keeps data private and avoids that other classes reach into it.

Question: How do you decide whether something becomes a class?
Answer: It should have a rule to protect, behavior that depends on its data, or an identity over time. If it only carries one value, a number or a text is enough. If it groups values that travel together, a small unchangeable record is right.

## Parking garage
A garage has several floors with places of different sizes. Cars enter, get a ticket, and pay when they leave. This is the most common task of its kind, so prepare it well.

### Requirements

- Vehicles: motorcycle, car, truck. Places: small, medium, large. A vehicle may use a larger place if no fitting one is free.
- On entering, the driver gets a ticket. On leaving, the price is calculated from the time.
- Show the number of free places per size.
- Prices will change. Several gates work at the same time.
- Out: reservations, payment with cards, cameras.

### Objects

| Class | Knows | Protects |
|---|---|---|
| `Garage` | floors, open tickets | a car is inside only once |
| `Floor` | its places by size | a place holds one vehicle |
| `Ticket` | plate, place, entry time | never changes |
| `Tariff` | how to calculate a price | (exchangeable) |

There is no class for each vehicle. A motorcycle and a truck differ only in the size that they need, so the size is a value. A tree `Vehicle -> Car, Truck` without different behavior is the most frequent mistake in this task.

### Walk through "enter"

The gate calls `garage.enter(plate, size, now)`. The garage checks that the plate is not inside. It asks its floors, from the first to the last, for a place of this size, then of the next larger size. If one is found, it is taken, and a ticket is made. All of this is one step under a lock, because two gates may want the last place.

```python
import threading
from dataclasses import dataclass
from enum import IntEnum


class Size(IntEnum):
    SMALL = 1
    MEDIUM = 2
    LARGE = 3


@dataclass(frozen=True)
class Ticket:
    plate: str
    floor: int
    size: Size
    entered: int


class HourlyTariff:
    def __init__(self, cents_per_hour, day_maximum):
        self.per_hour, self.maximum = cents_per_hour, day_maximum

    def price(self, minutes):
        days, rest = divmod(minutes, 24 * 60)
        hours = -(-rest // 60)
        return days * self.maximum + min(hours * self.per_hour, self.maximum)


class Garage:
    def __init__(self, floors, tariff):
        self._free = [dict(floor) for floor in floors]
        self._tariff = tariff
        self._inside = {}
        self._lock = threading.Lock()

    def enter(self, plate, size, now):
        with self._lock:
            if plate in self._inside:
                raise ValueError(f"{plate} is already inside")
            for wanted in range(size, Size.LARGE + 1):
                for number, free in enumerate(self._free):
                    if free.get(wanted, 0) > 0:
                        free[wanted] -= 1
                        ticket = Ticket(plate, number, Size(wanted), now)
                        self._inside[plate] = ticket
                        return ticket
            return None

    def leave(self, plate, now):
        with self._lock:
            ticket = self._inside.pop(plate)
            self._free[ticket.floor][ticket.size] += 1
            return self._tariff.price(now - ticket.entered)

    def free(self, size):
        with self._lock:
            return sum(floor.get(size, 0) for floor in self._free)


garage = Garage([{Size.SMALL: 1, Size.MEDIUM: 1}, {Size.LARGE: 1}],
                HourlyTariff(300, 2000))
print(garage.enter("AB1", Size.MEDIUM, now=0))
print(garage.enter("CD2", Size.MEDIUM, now=5).size.name)
print(garage.enter("EF3", Size.MEDIUM, now=6), garage.free(Size.SMALL))
print(garage.leave("AB1", now=61), garage.leave("CD2", now=5 + 24 * 60 + 30))
```

Output:
```text
Ticket(plate='AB1', floor=0, size=<Size.MEDIUM: 2>, entered=0)
LARGE
None 1
600 2300
```

### Reading the code

- `Size` is an `IntEnum`, so sizes can be compared and "the next larger" is a number.
- Places are counts per floor and size. The task did not ask for place numbers. If guests should see "floor 2, place 17", replace the count by a list of free numbers. Nothing outside changes.
- `-(-rest // 60)` rounds up, so 61 minutes cost two hours. Then the day maximum limits the price.
- The time comes from outside as a number of minutes, so each test is exact.
- `enter` returns `None` when the garage is full. This is a normal result and not an error. A plate that is inside twice is an error.

### What may change

**Other prices.** A weekend tariff or a free first hour is a new class with `price(minutes)`. If it needs the day of the week, the method must get entry and exit times instead of a duration. It is wise to do that from the start if you expect such rules.

**Another way to choose a place.** "Nearest to the exit" is a strategy that gets the free places and returns one. Build it when it is asked for.

**Electric cars.** A place with a charger is not a size. It is a property. So do not add `Size.ELECTRIC`. Give places a set of properties, and vehicles a set of needs. Then the search looks for places whose set contains the needs.

### Two gates, one place

The lock covers search and taking together. For a single garage this is fast enough: a few cars per second at most. If several computers share the garage, the lock must move into a database: `UPDATE places SET plate = ? WHERE id = ? AND plate IS NULL`, and then check the number of changed rows.

### Exercise

Add "lost ticket": the driver knows only the plate, pays for the real time plus a fee of 1,000. In addition, the garage must show the plates that have been inside longer than a number of days. Which class gets the methods?

### Solution

Both belong to `Garage`, because it knows the open tickets. The search by plate already exists, so a lost ticket is `leave(plate, now) + 1000`. The fee is a price rule, so put it into the tariff: `tariff.lost_ticket_fee`. The second is a reading method:

```python
def long_stays(inside, now, days):
    limit = now - days * 24 * 60
    return sorted(plate for plate, entered in inside.items() if entered < limit)


print(long_stays({"AB1": 0, "CD2": 9000}, now=10_000, days=2))
```

Output:
```text
['AB1']
```

In the class, it takes the lock and returns a new list, so the caller cannot touch the inner data.

### Key points

- Size is a value. Make vehicle classes only if vehicles behave differently.
- One step under a lock covers search and taking.
- The tariff is a strategy, because prices change.
- Pass the time in, and return "full" as a normal result.
- Special features of a place are properties and not sizes.

### Questions

Question: Would you create the classes Car, Truck and Motorcycle?
Answer: Not if they differ only in the size of the place they need. A size field is simpler, and a new kind needs no code. I would make classes only if vehicles had different behavior or rules.

Question: Two gates let in a car at the same moment, and one place is free. What does your design do?
Answer: Finding and taking the place happen in one step under a lock, or in one conditional update in the database. The first gate gets the place, and the second sees no free one and answers that the garage is full.

Question: How would you add places with chargers for electric cars?
Answer: As a property of the place, not as another size, because a charger place can have any size. The search then looks for a free place that is large enough and has all needed properties. Normal cars should get such places last.

Question: Why should the tariff not be a method of the ticket?
Answer: The ticket is a fact that never changes: who entered, where and when. Prices change often and vary by garage or day. As a separate object, the tariff can be exchanged and tested without a garage.

## Vending machine
A machine sells drinks and snacks. A person puts in money, chooses a slot, gets the product and the change. This task tests how you handle states and money.

### Requirements

- Products lie in slots with a price and a count.
- Accept coins of 10, 20, 50, 100 and 200 cents.
- Give the product if the money is enough, and give change. If the machine cannot give exact change, refuse the sale.
- Cancel returns the inserted money.
- A worker fills products and takes money out.
- Out: cards, a display with several languages.

### States

Draw them first:

```text
idle --coin--> has money --coin--> has money
has money --cancel--> idle (money back)
has money --choose, all fine--> idle (product and change)
has money --choose, not fine--> has money (message)
idle --choose--> idle (message: insert money)
```

With only two states, a class for each is too much. The amount already says it: 0 means idle. If the machine later gets states such as "giving out", "blocked" and "service", and each reacts differently to the same buttons, the state pattern becomes worth it. Say this in the interview. It shows that you know the pattern and also its price.

### Objects

- `Slot`: product name, price, count.
- `CoinBox`: how many of each coin. Protects the rule "the change is exact, and the coins exist".
- `Machine`: slots, coin box, inserted coins. Protects "no product without money, no money without product".

### Giving change

The usual way is to take the largest coin that still fits. For the coin set 10, 20, 50, 100, 200 this gives the fewest coins when there are enough of each. With a limited number of coins it can fail although a solution exists. Example: 60 cents, and the box has one 50 and three 20. The greedy way takes 50, needs 10, and has none. But three times 20 works. So a careful solution must try alternatives.

```python
from collections import Counter


def change(amount, coins, values=(200, 100, 50, 20, 10)):
    """Return coins for the amount, or None if it cannot be done."""
    if amount == 0:
        return Counter()
    if not values:
        return None
    value, rest = values[0], values[1:]
    for count in range(min(amount // value, coins[value]), -1, -1):
        result = change(amount - count * value, coins, rest)
        if result is not None:
            result[value] += count
            return +result
    return None


class Machine:
    def __init__(self, slots, coins):
        self.slots = {key: list(slot) for key, slot in slots.items()}
        self._coins = Counter(coins)
        self._inserted = Counter()

    def insert(self, coin):
        if coin not in (10, 20, 50, 100, 200):
            raise ValueError("coin not accepted")
        self._inserted[coin] += 1

    def cancel(self):
        back, self._inserted = self._inserted, Counter()
        return dict(back)

    def choose(self, key):
        name, price, count = self.slots[key]
        paid = sum(coin * n for coin, n in self._inserted.items())
        if count == 0:
            return "sold out", {}
        if paid < price:
            return f"{price - paid} cents missing", {}
        box = self._coins + self._inserted
        back = change(paid - price, box)
        if back is None:
            return "no change, please pay exactly", {}
        self.slots[key][2] -= 1
        self._coins, self._inserted = box - back, Counter()
        return name, dict(back)


machine = Machine({"A1": ("water", 140, 2), "B1": ("nuts", 90, 0)},
                  {50: 1, 20: 3})
machine.insert(100)
print(machine.choose("A1"), machine.choose("B1"))
machine.insert(100)
print(machine.choose("A1"))
machine.insert(200)
print(machine.choose("A1"), machine.cancel())
```

Output:
```text
('40 cents missing', {}) ('sold out', {})
('water', {20: 3})
('no change, please pay exactly', {}) {200: 1}
```

### Reading the code

`change` is recursive. For the largest value it tries as many as possible, and then fewer, and asks for the rest with the smaller values. `+result` on a `Counter` removes entries with zero. For the first sale, 60 cents were needed, and it found three times 20.

In `choose`, all checks come before the first change of the machine. At the end, the count, the coin box and the inserted money change together. So there is no moment in which the product is gone but the money is not booked. The inserted coins are part of the box, because they can be used for change too.

The last sale needs 60 cents again, but the box now holds one 50 and coins of 100 and 200. So the machine refuses, and `cancel` gives the coin back.

### What about the motor?

In a real machine, the product can get stuck. The order is then important: book the sale only when a sensor reports that something fell, or give the money back. Put the motor behind an interface `Dispenser` with `drop(slot)` that returns True or False. A test uses one that always fails.

```text
choose -> check money and change -> dispenser.drop
   True  -> book the sale, give change
   False -> mark the slot as broken, keep the money for another choice
```

### Extensions

- **Cards**: a `Payment` interface with `amount()`, `take(price)` and `return_all()`. Coins are one implementation, and a card reader is another. The machine does not count coins itself any more.
- **Price by time of day**: a price rule for each slot.
- **Messages to the owner** when a slot is nearly empty: an observer.

### Exercise

The interviewer says: "The machine should warn early that it cannot give change, before the person puts in money." Write a function `needs_exact_money(coins, prices)` that returns True if there is a price for which a single coin of 200 cannot be changed. Use the function `change`.

### Solution

```python
from collections import Counter


def change(amount, coins, values=(200, 100, 50, 20, 10)):
    if amount == 0:
        return Counter()
    if not values:
        return None
    value, rest = values[0], values[1:]
    for count in range(min(amount // value, coins[value]), -1, -1):
        result = change(amount - count * value, coins, rest)
        if result is not None:
            result[value] += count
            return +result
    return None


def needs_exact_money(coins, prices):
    return any(change(200 - price, Counter(coins)) is None
               for price in prices if price < 200)


print(needs_exact_money({50: 1, 20: 2}, [140, 90]))
print(needs_exact_money({50: 1, 20: 3}, [140, 90]))
```

Output:
```text
True
False
```

The machine shows the message after each sale and after each filling. The display is a view of the state, so it calls this function and stores nothing.

### Key points

- Draw the states first, and use the state pattern only if behavior per state is rich.
- Do all checks before the first change, and then change everything together.
- With limited coins, always taking the largest one can miss a solution.
- Inserted coins can be used for change.
- Hardware stands behind an interface, so that failures can be tested.

### Questions

Question: Why can the greedy way to give change fail in a vending machine?
Answer: The number of each coin is limited. For 60 cents with one 50 and three 20, greedy takes the 50 and then has no 10. Trying fewer large coins finds three times 20. Even with unlimited coins, greedy fails for some strange coin sets.

Question: Would you use the state pattern here?
Answer: With two states, a check of the inserted amount is clearer. If more states come, such as service mode, giving out and blocked, and each button means something different in each, then one class per state keeps the rules readable.

Question: What happens if the product gets stuck after payment?
Answer: The sale is booked only after the sensor confirms the product. If it does not, the money stays available for another choice or is returned, and the slot is marked as broken. The motor and sensor are behind an interface, so this case can be tested.

Question: How do you add payment by card without rewriting the machine?
Answer: Extract an interface for payment that can say how much is available, take the price and return the rest. Coins and card reader implement it. The machine only knows slots and this interface.

## Elevator
A building has 20 floors and some elevators. People press "up" or "down" on a floor, or a number inside the cabin. This task is about dividing decision and movement, and about simulating time in a testable way.

### Requirements

- Calls from floors with a direction, and targets from inside.
- An elevator stops where someone wants to get in or out, and does not change direction without need.
- Several elevators: choose a good one for each call.
- Out: weight, doors in detail, emergency. Mention them, because safety always comes first in reality.

### Objects

| Class | Responsibility |
|---|---|
| `Elevator` | position, direction, own stops, moves one step |
| `Controller` | gives each call to one elevator |
| `Call` (value) | floor and direction |

A `Floor` class or a `Button` class has no behavior that we need. The button is an event: "someone called on floor 7, up".

### How one elevator decides

If it always went to the oldest request, it would run up and down all day. The usual rule is called **SCAN** or the elevator algorithm: keep going in one direction as long as there are stops ahead, then turn. It serves all stops on the way and makes nobody wait for ever.

To be able to test it, time is a series of steps. `step()` moves one floor or opens the door. Nothing sleeps, and no thread is needed.

```python
class Elevator:
    def __init__(self, name, floor=0):
        self.name, self.floor = name, floor
        self.direction = 0
        self.stops = set()

    def add_stop(self, floor):
        self.stops.add(floor)

    def step(self):
        if self.floor in self.stops:
            self.stops.remove(self.floor)
            return "open"
        if not self.stops:
            self.direction = 0
            return "wait"
        ahead = [f for f in self.stops
                 if (f - self.floor) * self.direction > 0]
        if not ahead:
            nearest = min(self.stops, key=lambda f: (abs(f - self.floor), f))
            self.direction = 1 if nearest > self.floor else -1
        self.floor += self.direction
        return "move"


class Controller:
    def __init__(self, elevators):
        self.elevators = elevators

    def cost(self, elevator, floor, direction):
        distance = abs(elevator.floor - floor)
        if elevator.direction == 0:
            return distance
        coming = (floor - elevator.floor) * elevator.direction >= 0
        if coming and direction == elevator.direction:
            return distance
        return distance + 20

    def call(self, floor, direction):
        best = min(self.elevators,
                   key=lambda e: (self.cost(e, floor, direction), e.name))
        best.add_stop(floor)
        return best.name


a, b = Elevator("A", floor=0), Elevator("B", floor=9)
control = Controller([a, b])
a.add_stop(6)
a.step()
print(control.call(4, 1), control.call(8, -1), control.call(0, 1))
trace = []
for _ in range(9):
    if a.step() == "open":
        trace.append(a.floor)
print(trace, a.stops)
```

Output:
```text
A B B
[4, 6] set()
```

### Reading the code

Elevator A is on the way up from 0 to 6. The call on floor 4 in the direction up fits: it is ahead and has the same direction, so A takes it. The call on floor 8 goes to B, which stands still on 9. The call on floor 0 is near A, but A moves away from it, so the added cost of 20 floors makes B the better choice, although B is 9 floors away.

`cost` is an estimate. Better ones count the stops in between and the full way up and back. Put it into its own strategy object if you want to compare several. In a real system, all numbers come from measured waiting times.

One simplification: a stop does not remember the direction of the call. A person on floor 4 who wants to go down would also be served by an elevator on its way up. To be exact, keep three sets: targets from inside, calls up, calls down. On the way up, stop for targets and calls up. At the top end, turn and serve the calls down. In an interview, say this limit yourself.

### States of the cabin

A cabin is `moving`, `door open` or `waiting`. The rule that must never break: it does not move with an open door. In a richer model, put doors and motor into a small state machine inside `Elevator`, and let nothing else control the motor. For safety, the real hardware has its own locks that do not depend on your program.

### Parallel work

Calls come at any time from many buttons. Do not let each button thread change `stops`. Put events into a queue, and let one loop take them and then call `step()` for each elevator. So the state has one owner, and the simulation stays easy to test. This is the fourth way from the lesson on threads.

### Extensions

- **Destination control**: people type their target on the floor, and the system groups those with equal targets. The call then has a target and not a direction.
- **Morning mode**: free elevators return to floor 0. This is another strategy for waiting cabins.
- **Out of service**: the controller skips this elevator and distributes its calls again.

### Exercise

Free elevators should go to a "home" floor when they have had nothing to do for 5 steps. Where do you put this, and how do you test it?

### Solution

The elevator knows how long it has been waiting, and the controller knows which home floors make sense.

```python
class Cabin:
    def __init__(self, floor, home, patience=5):
        self.floor, self.home = floor, home
        self.patience, self.idle = patience, 0
        self.stops = set()

    def step(self):
        if self.stops:
            self.idle = 0
            return "busy"
        self.idle += 1
        if self.idle > self.patience and self.floor != self.home:
            self.floor += 1 if self.home > self.floor else -1
            return "going home"
        return "wait"


cabin = Cabin(floor=3, home=0)
print([cabin.step() for _ in range(9)].count("going home"), cabin.floor)
```

Output:
```text
3 0
```

The test runs a fixed number of steps and looks at the floor. There is no real time in it. If a call comes on the way home, it must have priority, so the trip home is not a stop but a movement that ends as soon as there is work.

### Key points

- One class moves, and another one decides who takes a call.
- Keep the direction while stops lie ahead, then turn.
- Time as steps makes the design testable without waiting.
- One loop owns the state, and buttons only send events.
- Name the simplifications yourself.

### Questions

Question: Why does an elevator not simply serve the oldest request first?
Answer: It would pass floors where people wait and travel long ways up and down. Keeping one direction until no stop is ahead serves all requests on the way, needs less travel and still reaches everyone, because it turns at the end.

Question: How does the controller choose among several elevators?
Answer: It calculates a cost for each: the distance, with a penalty if the cabin moves away or in the other direction, and possibly for stops in between. It takes the lowest. The cost function is a strategy, so that it can be exchanged and compared.

Question: How do you test such a system without waiting for real time?
Answer: The elevator has a step method that moves one unit of time. A test calls it a number of times and looks at position and stops. Clock and motor are outside behind interfaces.

Question: What is missing in a model where each stop is only a floor number?
Answer: The wanted direction. A cabin going up would open for someone who wants to go down. Separate sets for calls up, calls down and targets from inside solve this.

## Library management
A library lends books to members. The task sounds like data entry, but it has several rules over several objects. It tests how you model.

### Requirements

- The catalog has titles. A title has several copies.
- A member may borrow up to 3 copies for 14 days, and extend once if nobody waits.
- If no copy is free, a member can reserve the title and gets in line.
- When a copy comes back, the first in line has 3 days to pick it up.
- Late return costs a fee per day.
- Out: buying books, staff accounts, search details.

### Title and copy

The most important decision is the difference between **title** and **copy**. "The history of tea" is one title. The library owns three copies of it. You reserve a title, but you borrow a copy. If you have only one class `Book`, you cannot say this, and many candidates stumble here.

| Class | Kind | Rule |
|---|---|---|
| `Title` | entity, ISBN | has a waiting line |
| `Copy` | entity, barcode | is lent to at most one member |
| `Member` | entity | at most 3 loans |
| `Loan` | entity | knows its due date, one extension |
| `Library` | service | connects the steps |

The line of reservations belongs to the title. The state of a copy (free, lent, kept for someone) belongs to the copy.

### The core

```python
from collections import deque


class Library:
    DAYS, MAX_LOANS, FEE = 14, 3, 20

    def __init__(self):
        self.free = {}        # title -> set of copies on the shelf
        self.lines = {}       # title -> members who wait
        self.kept = {}        # copy -> member who may pick it up
        self.loans = {}       # copy -> (member, title, due day)

    def add_copy(self, title, copy):
        self.free.setdefault(title, set()).add(copy)
        self.lines.setdefault(title, deque())

    def _count(self, member):
        return sum(who == member for who, _, _ in self.loans.values())

    def borrow(self, member, title, today):
        if self._count(member) >= self.MAX_LOANS:
            raise ValueError("too many loans")
        mine = [c for c, who in self.kept.items()
                if who == member and c.startswith(title)]
        if mine:
            copy = mine[0]
            del self.kept[copy]
        elif self.free[title]:
            copy = min(self.free[title])
            self.free[title].remove(copy)
        else:
            if member not in self.lines[title]:
                self.lines[title].append(member)
            return None
        self.loans[copy] = (member, title, today + self.DAYS)
        return copy

    def give_back(self, copy, today):
        member, title, due = self.loans.pop(copy)
        if self.lines[title]:
            self.kept[copy] = self.lines[title].popleft()
        else:
            self.free[title].add(copy)
        return max(0, today - due) * self.FEE


library = Library()
library.add_copy("tea", "tea-1")
print(library.borrow("ana", "tea", today=0))
print(library.borrow("ben", "tea", today=1), library.borrow("cleo", "tea", today=2))
print("fee", library.give_back("tea-1", today=16))
print(library.borrow("cleo", "tea", today=16))
print(library.borrow("ben", "tea", today=17))
```

Output:
```text
tea-1
None None
fee 40
None
tea-1
```

Ben waited first, so the returned copy is kept for him. Cleo asks earlier on day 16 but gets nothing.

### Reading it critically

This version runs and fits on a screen, and it is a good first step in an interview. Then say what you would improve:

- It uses the barcode text (`startswith(title)`) to find the title of a copy. This is a hidden rule. A `Copy` object with a field `title` is right.
- Four dictionaries must fit together. A copy must be in exactly one of `free`, `kept` and `loans`. This is a state of the copy, so a `Copy` with a state field makes wrong combinations impossible.
- The constants are fixed. Students and teachers may have other limits, so a `LendingRules` object per kind of member is a likely change.

### Where do the rules go?

"At most 3 loans" concerns a member. "A copy is lent once" concerns a copy. Borrowing touches both. A service method checks both and makes the loan. In a database, one transaction covers it, with a unique rule on "copy with an open loan". So even two desks at the same moment cannot lend one copy twice.

The fee is a small strategy: `fee(days_late, title)`. Is the fee a number on the loan or an entry in an account? If members pay later in parts, make a list of entries for each member, as in a bank.

### Time-based steps

"If the copy is not picked up in 3 days, it goes to the next in line." No user triggers this. A daily job goes through the kept copies whose time has ended. Give it the date from outside, so it can be tested, and make it safe to run twice.

### Messages

Ana should get a mail two days before the end, and Ben when his copy is ready. The library reports events: `CopyKept(member, title)`, `LoanDueSoon(loan)`. A listener sends the mail. The rules do not know mail at all.

### Exercise

Write the method `extend(copy, today)`: it is allowed once per loan, only if nobody waits for the title, and not after the due date. The new end is 14 days after the old one. Model the loan as its own class.

### Solution

```python
class Loan:
    DAYS = 14

    def __init__(self, member, title, today):
        self.member, self.title = member, title
        self.due = today + self.DAYS
        self.extended = False

    def extend(self, today, somebody_waits):
        if self.extended:
            raise ValueError("already extended")
        if today > self.due:
            raise ValueError("already late")
        if somebody_waits:
            raise ValueError("somebody is waiting")
        self.extended = True
        self.due += self.DAYS


loan = Loan("ana", "tea", today=0)
loan.extend(today=10, somebody_waits=False)
print(loan.due)
try:
    loan.extend(today=20, somebody_waits=False)
except ValueError as error:
    print(error)
```

Output:
```text
28
already extended
```

The loan protects its own rules. It does not know the waiting line, so the library passes the answer in as a value. With this, the class can be tested without a library.

### Key points

- Separate the title from its copies. You reserve one and borrow the other.
- A copy is in exactly one state: free, kept or lent.
- Put each rule where its data is, and let a service connect the objects.
- Steps that time triggers run in a daily job that is safe to repeat.
- Report events for messages, and do not send mail from the rules.

### Questions

Question: Why do you need both a Title and a Copy class?
Answer: They have different identity and different rules. A title has an author and a line of people who wait. A copy has a barcode and is free, kept or lent. With one class you cannot express that three equal books are lent to three people.

Question: Where do you put the rule that a member has at most three loans?
Answer: At the member or the member's account, which knows its open loans. The service asks it when a copy is borrowed. In the database, the check and the new loan are in one transaction, with the member's row locked, so that two desks cannot pass the check together.

Question: How do you model different rules for students and teachers?
Answer: With a rules object that has limits, days and fees, given by the kind of member. Subclasses of Member would be a poor choice, because a student can become a teacher, and an object cannot change its class.

Question: What happens when a kept copy is not picked up?
Answer: A daily job finds kept copies whose time has ended and gives each to the next in line, or puts it on the shelf. It gets the date as a parameter and can run twice without harm, because after the first run there is nothing left to do.
