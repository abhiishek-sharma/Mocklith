---
title: Case studies: games, money and software parts
level: advanced
---

## Tic-tac-toe and chess
Board games are popular tasks, because everyone knows the rules, and the size can be adjusted: tic-tac-toe in 30 minutes, the frame of chess in 60. The important question is where each rule lives.

### Tic-tac-toe

Requirements: a board of n by n, two players, a player wins with a full row, column or diagonal. The game tells whose turn it is, refuses wrong moves and knows the end.

Objects: `Game` knows the marks, the turn and the result. A `Player` class is not needed, since a mark (X or O) says it all. `Board` could be separate, but with one user it brings little here.

A simple check for a win looks at all lines after each move, which costs O(n²) work. A better way: count for each line how many marks each player has. Then a move changes at most four counters, and the check takes constant time. Use +1 for X and -1 for O. A line is won when its sum reaches n or -n.

```python
class Game:
    def __init__(self, size=3):
        self.size = size
        self.marks = {}
        self.rows, self.columns = [0] * size, [0] * size
        self.diagonals = [0, 0]
        self.turn = "X"
        self.result = None

    def play(self, row, column):
        if self.result:
            raise ValueError("game is over")
        inside = 0 <= row < self.size and 0 <= column < self.size
        if not inside or (row, column) in self.marks:
            raise ValueError("not possible")
        self.marks[(row, column)] = self.turn
        step = 1 if self.turn == "X" else -1
        self.rows[row] += step
        self.columns[column] += step
        if row == column:
            self.diagonals[0] += step
        if row + column == self.size - 1:
            self.diagonals[1] += step
        sums = [self.rows[row], self.columns[column], *self.diagonals]
        if step * self.size in sums:
            self.result = f"{self.turn} wins"
        elif len(self.marks) == self.size ** 2:
            self.result = "draw"
        self.turn = "O" if self.turn == "X" else "X"
        return self.result


game = Game()
moves = [(1, 1), (0, 1), (0, 0), (2, 1), (2, 2)]
print([game.play(*move) for move in moves])
try:
    game.play(0, 2)
except ValueError as error:
    print(error)
```

Output:
```text
[None, None, None, None, 'X wins']
game is over
```

The game prints nothing. A screen, a web page or a test can use it. For "four in a row" on a large board, counters per line do not fit. There you walk from the last move in both directions of the four lines and count equal marks.

A computer player is a strategy: `choose(game)` returns a move. A person at the keyboard is another implementation. So the loop of the game does not know who plays.

### Chess: where do the rules live?

The first idea is a class per piece with `can_move(from, to)`. Look at what each rule needs to know:

| Rule | Needs | Belongs to |
|---|---|---|
| how a knight jumps | only the piece and the distance | piece |
| no jumping over others | the board | board, or piece with the board |
| do not hit your own piece | the board | board |
| whose turn it is | the game | game |
| my king must not be in check after the move | all pieces | game or rules |
| castling, en passant | the history of moves | game |

So a piece offers **possible moves** from its place on the board, and the game removes those that are not allowed. Many pieces differ only in data: directions, and whether they slide.

```python
STRAIGHT = [(0, 1), (0, -1), (1, 0), (-1, 0)]
DIAGONAL = [(1, 1), (1, -1), (-1, 1), (-1, -1)]
JUMPS = [(a, b) for a in (-2, -1, 1, 2) for b in (-2, -1, 1, 2)
         if abs(a) != abs(b)]
MOVES = {"rook": (STRAIGHT, True), "bishop": (DIAGONAL, True),
         "queen": (STRAIGHT + DIAGONAL, True),
         "king": (STRAIGHT + DIAGONAL, False), "knight": (JUMPS, False)}


def targets(board, place):
    color, kind = board[place]
    directions, slides = MOVES[kind]
    found = set()
    for dx, dy in directions:
        x, y = place
        while True:
            x, y = x + dx, y + dy
            if not (0 <= x < 8 and 0 <= y < 8):
                break
            other = board.get((x, y))
            if other and other[0] == color:
                break
            found.add((x, y))
            if other or not slides:
                break
    return found


board = {(0, 0): ("white", "rook"), (0, 2): ("white", "king"),
         (3, 0): ("black", "knight")}
print(sorted(targets(board, (0, 0))))
print(len(targets(board, (3, 0))), len(targets(board, (0, 2))))
```

Output:
```text
[(0, 1), (1, 0), (2, 0), (3, 0)]
4 5
```

Five of the six pieces are one line of data each. Only the pawn needs special code: it moves forward, hits diagonally, and starts with two steps. This is a good place to talk about polymorphism with judgment: a class for each piece is fine too, but five classes that differ only in a list are more text than design.

### Check, and undo

A king is in check if one of the opponent's `targets` contains its place. To test if a move is allowed, do it, look if your own king is in check, and take it back. So moves should be commands with `undo`, as in the lesson on commands. The list of moves also gives you the history for castling, a replay and a file format.

### Exercise

Write `in_check(board, color)` with the function `targets`. The king's place is found on the board. Assume that the names above exist, and describe a test.

### Solution

```python
def in_check(board, color):
    king = next(p for p, piece in board.items() if piece == (color, "king"))
    return any(king in targets(board, place)
               for place, (other, _) in board.items() if other != color)
```

A test puts a white king on (4, 0) and a black rook on (4, 7) with nothing in between, and expects True. With a white bishop on (4, 3) it expects False, because the rook is blocked. The second test is the valuable one. It checks that lines stop at pieces.

### Key points

- Counters per line make the check for a win constant in time.
- Ask for each rule what it must know, and put it where this knowledge is.
- Pieces that differ only in data can be a table. The pawn needs code.
- Test a chess move by doing it, looking for check, and undoing it.
- The game knows no screen, and a computer player is a strategy.

### Questions

Question: How do you check for a win in tic-tac-toe in constant time?
Answer: Keep a sum per row, column and diagonal, with +1 for X and -1 for O. Each move changes at most four sums. If one of them reaches n or -n, this player has won.

Question: In chess, should a piece decide alone if a move is allowed?
Answer: No. It knows how it moves, and with the board it knows where it is blocked. Whose turn it is, whether the own king would be in check, and castling need the whole game and its history, so the game or a rules object decides.

Question: How would you add undo to a chess game?
Answer: Each move is an object that stores start, target and the captured piece, and also special facts such as castling rights before the move. Undo restores them. The same mechanism is used to test whether a move would leave the king in check.

## Sharing expenses in a group
Friends travel together. Ana pays the hotel, Ben pays dinner, and some costs are shared unequally. At the end, everyone wants to know: who gives how much to whom? The task tests exact money, exchangeable rules and a small algorithm.

### Requirements

- Groups with members. An expense has a payer, an amount and people who take part.
- Ways to divide: equally, by exact amounts, by percent, by shares.
- Show the balance of each person, and a short list of payments to settle.
- Record payments between members.
- Out: several currencies in detail, reminders.

### Objects

- `Expense`: who paid, how much, and the part of each person. It protects the rule "the parts add up to the amount".
- `Split`: calculates the parts. A strategy, because there are several ways.
- `Group`: members and entries, and it calculates balances.

The central find is that **all kinds of splitting end in the same thing**: a table from person to amount. So only the creation differs, and everything after it is common. If you make subclasses such as `EqualExpense` and `PercentExpense`, this simple fact is hidden.

### Dividing without losing a cent

100.00 for three people is 33.33 each, and one cent is missing. Work with whole cents and give the rest to the first people, one cent each. With percent, round down and distribute the rest in the same way.

```python
class Group:
    def __init__(self, *members):
        self.balance = {name: 0 for name in members}

    def add_expense(self, payer, cents, parts):
        if sum(parts.values()) != cents:
            raise ValueError("parts do not add up")
        self.balance[payer] += cents
        for name, part in parts.items():
            self.balance[name] -= part

    def settle(self):
        gets = sorted((-b, n) for n, b in self.balance.items() if b > 0)
        owes = sorted((b, n) for n, b in self.balance.items() if b < 0)
        payments = []
        while gets and owes:
            credit, to = gets.pop(0)
            debt, giver = owes.pop(0)
            amount = min(-credit, -debt)
            payments.append((giver, to, amount))
            if -credit > amount:
                gets.insert(0, (credit + amount, to))
            if -debt > amount:
                owes.insert(0, (debt + amount, giver))
        return payments


def by_shares(cents, shares):
    total = sum(shares.values())
    parts = {name: cents * share // total for name, share in shares.items()}
    rest = cents - sum(parts.values())
    for name in list(parts)[:rest]:
        parts[name] += 1
    return parts


def equally(cents, names):
    return by_shares(cents, dict.fromkeys(names, 1))


trip = Group("ana", "ben", "cleo")
trip.add_expense("ana", 10_000, equally(10_000, ["ana", "ben", "cleo"]))
trip.add_expense("ben", 4_000, by_shares(4_000, {"ben": 1, "cleo": 3}))
print(trip.balance, sum(trip.balance.values()))
print(trip.settle())
```

Output:
```text
{'ana': 6666, 'ben': -333, 'cleo': -6333} 0
[('cleo', 'ana', 6333), ('ben', 'ana', 333)]
```

### Reading the code

A positive balance means "gets money". The sum of all balances is always zero, because each expense adds and takes the same amount. This is an invariant that you can check in every test.

`by_shares` covers three ways at once. Equal parts are shares of 1. Percent values are shares that add up to 100. The rest is always smaller than the number of people, so `[:rest]` is enough. Exact amounts need no calculation, only the check in `add_expense`.

### Settling with few payments

`settle` begins with the person who gets most and the person who owes most, and lets one pay the other as much as possible. After each payment at least one of them is done, and the next in the list follows. So with n people, at most n - 1 payments are needed. This is not always the smallest possible number. Finding the true minimum means finding groups whose balances add up to zero, and this is hard for many people. For a group of friends, the simple method is right. Know this difference, since it is a frequent follow-up question.

There is a decision for the product too: some people prefer to pay only those with whom they shared a cost, even if it takes more payments. Then keep debts per pair and not only per person.

### Balance as a sum

The program above changes the balances directly. For a real product, keep the **entries** (expenses and payments) and calculate the balance from them. Then people can see why they owe something, and a wrong expense can be corrected with an opposite entry. You may store the balance for speed, but the entries are the truth. This is the same idea as the ledger in a payment system.

A payment from Ben to Ana is the same kind of entry: Ben paid 2,000, and Ana has the whole part.

### Changes that may come

- **Edit an expense**: take back the old parts, and add the new ones, in one transaction.
- **A person leaves the group**: allowed only with balance zero.
- **Several currencies**: one balance per currency, or change to the group's currency at the time of the expense and store the rate. Never mix numbers.
- **Repeated sending**: the app may send an expense twice after a bad connection. Give each expense an id made by the app.

### Exercise

Add a function `by_percent(cents, percents)` that checks that the percents add up to 100 and uses `by_shares`. What do three people pay for 1,000 cents with 33, 33 and 34 percent, and for 999 cents?

### Solution

```python
def by_shares(cents, shares):
    total = sum(shares.values())
    parts = {name: cents * share // total for name, share in shares.items()}
    rest = cents - sum(parts.values())
    for name in list(parts)[:rest]:
        parts[name] += 1
    return parts


def by_percent(cents, percents):
    if sum(percents.values()) != 100:
        raise ValueError("percents must add up to 100")
    return by_shares(cents, percents)


people = {"ana": 33, "ben": 33, "cleo": 34}
print(by_percent(1000, people))
print(by_percent(999, people))
```

Output:
```text
{'ana': 330, 'ben': 330, 'cleo': 340}
{'ana': 330, 'ben': 330, 'cleo': 339}
```

With 999 cents, the exact values are 329.67, 329.67 and 339.66. Rounding down gives 997, and two cents go to the first two people. The rule "first in the list" is simple but always favors the last. You could begin at another person each time, for example by the number of the expense.

### Key points

- Every way of splitting ends in a table from person to amount, and the parts must add up.
- Use whole cents and distribute the rest openly.
- The sum of all balances is zero. Test it.
- Matching the largest creditor and debtor needs at most n - 1 payments, which is not always the minimum.
- Keep entries as the truth and calculate balances from them.

### Questions

Question: How do you divide 100.00 among three people?
Answer: In whole cents: 10,000 divided by 3 is 3,333 with a rest of 1. Everyone gets 3,333, and one person gets one more. With floating point numbers, a cent would be lost or appear, and the sum would not match.

Question: Would you create a subclass of Expense for each way of splitting?
Answer: No. After the split, all expenses are equal: a payer, an amount and a part per person. The way of splitting is a function or strategy that creates these parts, so a new way does not touch the expense or the balance.

Question: How do you reduce the number of payments at the end?
Answer: Calculate one balance per person and match those who owe with those who get, beginning with the largest, so that each payment finishes at least one person. At most n - 1 payments result. The absolute minimum is a hard problem, because one must find subgroups that add up to zero.

Question: What do you store: balances or expenses?
Answer: Expenses and payments, because they explain every balance and allow corrections. A stored balance is only a copy for speed, is updated in the same transaction, and can be calculated again.

## Cache as a class: LRU with time limits
"Implement a cache with a maximum size that removes the least recently used entry." This is one of the most frequent tasks, because it joins data structures and design. You should be able to write it without library help, and then talk about extension.

### Requirements

- `get(key)` and `put(key, value)` in constant time.
- When it is full, the entry that has not been used for the longest time goes.
- Optional time limit per entry.
- Later: another rule for removing, use by several threads, statistics.

### The structure

You need two things: finding an entry quickly, and knowing the order of use. A hash table finds. A **doubly linked list** keeps the order: the newest at the front, the oldest at the end. The table points to the nodes of the list, so a node can be cut out and moved without searching.

```text
table:  a -> [node a]   b -> [node b]   c -> [node c]

head <-> [node c] <-> [node a] <-> [node b] <-> tail
         newest                    oldest, goes first
```

Two extra nodes, `head` and `tail`, are always there and hold no data. They are called **sentinels**, and they remove all special cases such as "the list is empty" or "this is the last one".

```java
import java.util.HashMap;
import java.util.Map;

class LruCache<K, V> {
    private static final class Node<K, V> {
        K key; V value; Node<K, V> before, after;
    }

    private final int capacity;
    private final Map<K, Node<K, V>> table = new HashMap<>();
    private final Node<K, V> head = new Node<>(), tail = new Node<>();

    LruCache(int capacity) {
        if (capacity < 1) throw new IllegalArgumentException("capacity");
        this.capacity = capacity;
        head.after = tail;
        tail.before = head;
    }

    V get(K key) {
        Node<K, V> node = table.get(key);
        if (node == null) return null;
        unlink(node);
        toFront(node);
        return node.value;
    }

    void put(K key, V value) {
        Node<K, V> node = table.get(key);
        if (node != null) {
            unlink(node);
        } else {
            if (table.size() == capacity) {
                table.remove(tail.before.key);
                unlink(tail.before);
            }
            node = new Node<>();
            node.key = key;
            table.put(key, node);
        }
        node.value = value;
        toFront(node);
    }

    private void unlink(Node<K, V> node) {
        node.before.after = node.after;
        node.after.before = node.before;
    }

    private void toFront(Node<K, V> node) {
        node.after = head.after;
        node.before = head;
        head.after.before = node;
        head.after = node;
    }
}

public class Main {
    public static void main(String[] args) {
        LruCache<String, Integer> cache = new LruCache<>(2);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.get("a");
        cache.put("c", 3);
        System.out.println(cache.get("a") + " " + cache.get("b"));
        cache.put("a", 10);
        cache.put("d", 4);
        System.out.println(cache.get("c") + " " + cache.get("a"));
    }
}
```

Output:
```text
1 null
null 10
```

### Details that candidates miss

- A node must hold its **key**, not only the value. When you remove the last node, you need the key to clean the table.
- `put` with a known key must move it to the front and must not remove another entry.
- Unlink before you put at the front, or the list gets a circle.
- Decide what `null` means. Here a missing key and a stored null look the same. Refuse null values, or offer `contains`.

Java's `LinkedHashMap` with access order, or Python's `OrderedDict`, does the same in a few lines. Say so, and ask if you may use it.

### Exchangeable rule and time limit

If the rule for removing must be exchangeable, separate it from the storage. The rule hears what happens and names a victim. The cache does the rest. Time limits need a clock from outside:

```python
class Lru:
    def __init__(self):
        self._order = {}

    def used(self, key):
        self._order.pop(key, None)
        self._order[key] = True

    def removed(self, key):
        self._order.pop(key, None)

    def victim(self):
        return next(iter(self._order))


class Cache:
    def __init__(self, capacity, policy, clock, ttl):
        self.capacity, self.policy = capacity, policy
        self.clock, self.ttl, self._data = clock, ttl, {}

    def get(self, key):
        if key not in self._data:
            return None
        value, ends = self._data[key]
        if self.clock() >= ends:
            self._drop(key)
            return None
        self.policy.used(key)
        return value

    def put(self, key, value):
        if key not in self._data and len(self._data) == self.capacity:
            self._drop(self.policy.victim())
        self._data[key] = (value, self.clock() + self.ttl)
        self.policy.used(key)

    def _drop(self, key):
        del self._data[key]
        self.policy.removed(key)


now = [0]
cache = Cache(2, Lru(), clock=lambda: now[0], ttl=10)
cache.put("a", 1)
cache.put("b", 2)
cache.get("a")
cache.put("c", 3)
print(cache.get("a"), cache.get("b"), cache.get("c"))
now[0] = 10
print(cache.get("a"))
```

Output:
```text
1 None 3
None
```

Python's dictionary keeps the order of insertion, so taking a key out and putting it in again moves it to the end. `next(iter(...))` is the oldest one.

The class `Lfu` would keep a count per key with the same three methods. Loading missing values, counting hits and logging do not belong into this class either. They are decorators around it.

### Several threads

Even `get` changes the order, so it needs the lock as well. A read-write lock does not help for this reason. One simple lock is right at the start. If it becomes the bottleneck, divide the cache into 16 parts by the hash of the key, each with its own lock and its own order. The result is not one exact LRU any more, but nearly, and nobody notices.

### Exercise

The interviewer asks for `delete(key)` and `size()` in the Java class. What changes, and what must `delete` not forget?

### Solution

```java
boolean delete(K key) {
    Node<K, V> node = table.remove(key);
    if (node == null) return false;
    unlink(node);
    return true;
}

int size() { return table.size(); }
```

It must remove the node from both structures. If it stays in the list, the cache would later choose a node that is not in the table as its victim. It would then remove one entry too few and grow above its limit.

### Key points

- Hash table plus doubly linked list gives constant time for all operations.
- Nodes store their key, and sentinels remove the special cases.
- Both structures must always hold the same entries.
- Separate the rule for removing if it must be exchangeable, and pass a clock for time limits.
- Reading changes the order, so it needs the lock too.

### Questions

Question: Why does the linked list have to be doubly linked?
Answer: To cut out a node from the middle in constant time, you need its neighbor on both sides. With a single link, you would have to search for the one before it, which takes linear time.

Question: Why does each node store the key and not only the value?
Answer: When the cache is full, the last node of the list is removed. To delete its entry in the hash table, the key is needed, and it could not be found quickly from the value.

Question: How do you make an LRU cache safe for several threads?
Answer: With one lock around get and put, since get changes the order as well. For more speed, divide the cache into parts by hash, each with its own lock. The order is then exact only within each part.

Question: How do you add a time limit without making tests slow?
Answer: Store an end time with each entry and check it when reading. The clock is passed in as a function, so a test can move the time forward without waiting. Entries that nobody reads can be removed by a regular small cleaning.

## Logging library
Every program writes messages about what it does. The task: design a small logging library, as if other teams will use it. It joins levels, formats, targets and speed, and it uses several patterns in a natural way.

### Requirements

- Levels: DEBUG, INFO, WARNING, ERROR. Messages below a set level are ignored.
- Several targets at once: screen, file, network. Each can have its own level and format.
- Loggers with names, such as `shop.payment`, that can be set separately.
- Must not slow down or stop the program.
- Usable from several threads.

### Objects

| Class | Job | Pattern behind it |
|---|---|---|
| `Record` | time, level, name, text, extra fields | value object |
| `Logger` | entrance for the program, checks the level | facade |
| `Handler` | writes a record to a target | strategy, observer |
| `Formatter` | turns a record into text | strategy |
| `Filter` | drops or changes records | chain |

```python
LEVELS = {"DEBUG": 10, "INFO": 20, "WARNING": 30, "ERROR": 40}


class Handler:
    def __init__(self, write, level="DEBUG", form="{level} {name}: {text}"):
        self.write, self.level, self.form = write, LEVELS[level], form

    def handle(self, record):
        if LEVELS[record["level"]] >= self.level:
            self.write(self.form.format(**record))


class Logger:
    def __init__(self, name, parent=None, level=None):
        self.name, self.parent = name, parent
        self.level, self.handlers = level, []

    def limit(self):
        if self.level is not None:
            return LEVELS[self.level]
        return self.parent.limit() if self.parent else LEVELS["INFO"]

    def log(self, level, text, **fields):
        if LEVELS[level] < self.limit():
            return
        record = {"level": level, "name": self.name,
                  "text": text.format(**fields)}
        logger = self
        while logger:
            for handler in logger.handlers:
                handler.handle(record)
            logger = logger.parent


screen, errors = [], []
root = Logger("root")
root.handlers.append(Handler(screen.append))
root.handlers.append(Handler(errors.append, "ERROR", "!! {text}"))
payment = Logger("shop.payment", parent=root, level="DEBUG")
other = Logger("shop.mail", parent=root)
payment.log("DEBUG", "asking provider for order {order}", order=7)
other.log("DEBUG", "this is ignored")
other.log("ERROR", "mail server is gone")
print("\n".join(screen))
print(errors)
```

Output:
```text
DEBUG shop.payment: asking provider for order 7
ERROR shop.mail: mail server is gone
['!! mail server is gone']
```

### Reading the code

There are two limits. The logger's level is checked first, before anything else is built, because most debug messages are dropped and must cost nearly nothing. Then each handler has its own level.

A logger without a level asks its parent. So you set one level at the root and change it only for the part that you are studying. Records go up through all parents. This is a form of the chain of responsibility in which everybody may act.

The text is a template with fields, `"order {order}"`, and is put together only after the level check. If callers build the text themselves, they pay for it even when the message is dropped. Keeping the fields separate also allows a JSON format for machines later. Never use texts from users as the template itself, because a template can contain instructions.

### Do not disturb the program

Three rules:

1. **Logging must not raise errors.** If the disk is full, the shop must still sell. Catch errors in the handler, count them, and write to the screen as a last way.
2. **Slow targets work in the background.** A handler puts records into a bounded queue, and one thread writes them.
3. **Decide what happens when the queue is full.** Wait (the program gets slow), or drop. Usually: drop DEBUG and INFO, count the dropped, and wait a short moment for ERROR.

```python
from collections import deque


class QueueHandler:
    def __init__(self, target, size):
        self.target, self.size = target, size
        self.waiting, self.dropped = deque(), 0

    def handle(self, record):
        if len(self.waiting) >= self.size:
            self.dropped += 1
        else:
            self.waiting.append(record)

    def flush(self):
        """In a real program, a thread runs this again and again."""
        while self.waiting:
            self.target(self.waiting.popleft())
        if self.dropped:
            self.target(f"{self.dropped} records dropped")
            self.dropped = 0


lines = []
handler = QueueHandler(lines.append, size=2)
for text in ("a", "b", "c", "d"):
    handler.handle(text)
handler.flush()
print(lines)
```

Output:
```text
['a', 'b', '2 records dropped']
```

At the end of the program, `flush` must run, or the last and most interesting messages before a crash are lost.

### One logger for all?

A logger is the usual example for an accepted singleton: `get_logger("shop.payment")` returns the same object for the same name, from a central table. Access is global, because passing a logger through every constructor is tiring, and because logging does not change results. The setup happens once, at the start of the program. Libraries should only create loggers and never set targets, because that is the decision of the program.

### Files that grow

A file handler should begin a new file each day or at a certain size, and delete old ones. This is **rotation**. Put it into the handler, or better into a separate object that decides when to rotate, so both can be tested.

### Exercise

Passwords must never be in the log. Add a filter step: a function that gets the fields and replaces the values of `password` and `token` by `***`. Where do you put it so that no handler can forget it?

### Solution

```python
SECRET = {"password", "token"}


def hide_secrets(fields):
    return {name: "***" if name in SECRET else value
            for name, value in fields.items()}


def make_record(level, text, filters=(hide_secrets,), **fields):
    for change in filters:
        fields = change(fields)
    return {"level": level, "text": text.format(**fields), **fields}


record = make_record("INFO", "login {user} {password}", user="mina",
                     password="abc")
print(record["text"])
```

Output:
```text
login mina ***
```

It belongs into the logger, before the text is built and before the record reaches any handler. A filter in a handler would protect only this target. It still cannot help if someone writes a password directly into the text. So a search for typical patterns, and a review, remain necessary.

### Key points

- Logger checks, formatter shapes, handler writes. Each can be exchanged.
- Check the level before you build the text.
- Settings pass down from parent to child, and records go up.
- Logging must not stop the program: catch errors, use a bounded queue, count what is dropped.
- Hide secrets before the record is distributed.

### Questions

Question: Which patterns appear in a logging library?
Answer: Handlers and formatters are strategies, several handlers that get each record are like observers, and passing records from a logger to its parents is a chain. A table of named loggers gives one object per name. A queue handler is a decorator around a slow target.

Question: Why should the text be put together only after the level check?
Answer: Most debug messages are dropped in production. If the text is built first, each dropped message still costs time and memory, perhaps in a busy loop. With a template and fields, a dropped message costs one comparison.

Question: What should happen when the log target is slower than the program?
Answer: Records wait in a bounded queue that a background thread empties. When it is full, drop the less important ones and count them, and report the number. An unlimited queue would fill the memory, and waiting would stop the program.

Question: Is a global logger acceptable, although global state is bad?
Answer: Usually yes. It does not influence results, all parts need it, and passing it everywhere adds noise. Set it up in one place, and let tests replace the handlers.

## Booking rooms and calendars
A company has meeting rooms. People book them for a time, some every week, and nobody may have the same room at the same time. The same model fits doctors, tennis courts and rental cars.

### Requirements

- Book a room from start to end. Refuse it if it overlaps with another booking.
- Find free rooms for a time, a number of people and some equipment.
- Cancel. Repeat weekly.
- Several people book at the same moment.
- Out: invitations by mail, rights for special rooms.

### The rule of overlap

Everything depends on one small comparison, and many people get it wrong. Two time ranges overlap if **each starts before the other ends**: `a.start < b.end and b.start < a.end`. You do not need the four or five cases that people often draw.

Treat a range as **half-open**: the start belongs to it, the end does not. Then 9 to 10 and 10 to 11 do not overlap, and the length is simply end minus start.

### Objects

- `TimeRange`: a value with the rule start before end, and `overlaps`.
- `Room`: name, seats, equipment.
- `Booking`: id, room, range, person.
- `Calendar`: the bookings of **one** room. It protects "no two overlap".
- `RoomFinder`: looks for rooms, changes nothing.

With one calendar per room, a rule is checked in a small area, and two bookings in different rooms do not disturb each other. In the language of domain modelling, the calendar is an aggregate.

```python
from bisect import bisect_left, insort
from dataclasses import dataclass


@dataclass(frozen=True, order=True)
class TimeRange:
    start: int
    end: int

    def __post_init__(self):
        if self.start >= self.end:
            raise ValueError("start must be before end")

    def overlaps(self, other):
        return self.start < other.end and other.start < self.end


class Calendar:
    def __init__(self):
        self._bookings = []

    def is_free(self, wanted):
        place = bisect_left(self._bookings, (wanted,))
        neighbors = self._bookings[max(0, place - 1):place + 1]
        return not any(taken.overlaps(wanted) for taken, _ in neighbors)

    def book(self, wanted, person):
        if not self.is_free(wanted):
            return False
        insort(self._bookings, (wanted, person))
        return True

    def cancel(self, wanted, person):
        self._bookings.remove((wanted, person))


blue = Calendar()
print(blue.book(TimeRange(9, 10), "ana"), blue.book(TimeRange(10, 12), "ben"))
print(blue.book(TimeRange(11, 13), "cleo"), blue.book(TimeRange(8, 13), "dan"))
blue.cancel(TimeRange(10, 12), "ben")
print(blue.book(TimeRange(11, 13), "cleo"))
```

Output:
```text
True True
False False
True
```

### Why only two neighbors?

The bookings are sorted by start, and they do not overlap each other. So a new range can only collide with the last one that starts before it or the first one that starts at or after it. `bisect_left` finds the place in O(log n), and two comparisons are enough. Adding to a Python list moves elements, which is fine for some thousand bookings.

Think about it: if the new range were very long and covered three bookings, it would also overlap the first one after its start. So the neighbor test finds this too.

### Finding a room

```python
class Room:
    def __init__(self, name, seats, features=(), taken=()):
        self.name, self.seats = name, seats
        self.features, self.taken = set(features), list(taken)

    def fits(self, people, needs, start, end):
        return (self.seats >= people and set(needs) <= self.features
                and all(end <= s or e <= start for s, e in self.taken))


def find(rooms, people, needs, start, end):
    fitting = [room for room in rooms if room.fits(people, needs, start, end)]
    return [room.name for room in sorted(fitting, key=lambda room: room.seats)]


rooms = [Room("big", 20, ["screen"]), Room("blue", 6, ["screen"], [(9, 10)]),
         Room("tiny", 3), Room("green", 8, ["screen", "phone"])]
print(find(rooms, 5, ["screen"], 9, 11))
print(find(rooms, 2, [], 10, 11))
```

Output:
```text
['green', 'big']
['tiny', 'blue', 'green', 'big']
```

The smallest fitting room comes first, so that three people do not block the hall. This order is a strategy that a company may want to change.

The result is only a suggestion. Between the search and the booking, someone else can take the room. So `book` must check again, and the user gets a clear message.

### Two people at the same moment

In memory, one lock per calendar covers check and insert. With a database there are three ways:

- Lock the row of the room, check for an overlap, insert, commit. Simple and good.
- A rule in the database that forbids overlapping ranges for one room. Some databases offer this kind of constraint.
- Fixed slots, for example of 15 minutes, with a unique rule on `(room, slot)`. A booking of an hour inserts four rows, and all or none succeed.

A plain "select, and if nothing is found, insert" without a lock is the classic mistake.

### Repeated bookings

"Every Tuesday at 10 for a year." Store the rule (weekday, time, end date) and exceptions, or create 52 single bookings with a common series id? With single bookings, the check for overlaps stays simple, and one date can be moved alone. Creating them for a limited time, such as one year, is the practical choice. For endless series, store the rule and create bookings some months ahead with a job.

Save the time zone with a series. "10 o'clock in Oslo" is another moment in world time in summer than in winter. A single moment is best stored in UTC, and a repeated plan in local time with its zone.

### Exercise

Write `free_slots(taken, day_start, day_end, length)` that returns the gaps of a day that are at least `length` long. `taken` is sorted and does not overlap.

### Solution

```python
def free_slots(taken, day_start, day_end, length):
    slots, position = [], day_start
    for start, end in [*taken, (day_end, day_end)]:
        if start - position >= length:
            slots.append((position, start))
        position = max(position, end)
    return slots


print(free_slots([(9, 10), (10, 12), (15, 16)], 8, 18, 2))
print(free_slots([], 8, 18, 2))
```

Output:
```text
[(12, 15), (16, 18)]
[(8, 18)]
```

The extra entry at the end of the day closes the last gap, so no special code follows the loop. For a meeting of several people, first join their bookings into one sorted list without overlaps, and then use the same function.

### Key points

- Overlap: each starts before the other ends. Use half-open ranges.
- One calendar per room protects the rule in a small area.
- In a sorted list without overlaps, only two neighbors must be checked.
- A search is a suggestion, and the booking must check again under a lock.
- Create repeated bookings as single ones with a series id, and keep the time zone.

### Questions

Question: How do you test whether two time ranges overlap?
Answer: They overlap if the first starts before the second ends and the second starts before the first ends. With half-open ranges, one that ends at 10 and one that starts at 10 do not overlap.

Question: Two people book the same room at the same moment. How do you prevent a double booking?
Answer: Check and insert must be one step: a lock per room in memory, or in the database a lock on the room's row, a constraint against overlaps, or unique time slots. A check without a lock leaves a gap in which both succeed.

Question: How would you model a weekly meeting?
Answer: I create single bookings for a limited time with a common series id. Then checks for overlap and changes to one date stay simple. The rule itself, with local time and time zone, is stored too, so that later bookings can be created.

Question: Why is Calendar per room better than one class with all bookings?
Answer: The rule concerns one room only. A calendar per room is small, can be loaded and locked alone, and bookings in different rooms run in parallel. One large object would make all of them wait for each other.

## Rate limiter as a class design
In a system design interview, a rate limiter is about shared counters over many servers. In an object-oriented interview it is about classes: exchangeable algorithms, one limit per client, a testable clock and safety with threads.

### Requirements

- `allow(client)` says if a request may pass.
- Different algorithms, such as token bucket and sliding window.
- Different limits for client groups, for example free and paid.
- Many clients, and memory must not grow for ever.
- Safe for several threads.

### Objects

A first mistake is one class that has the algorithm, the table of clients and the plans in it. Separate them:

| Class | Knows | Changes when |
|---|---|---|
| `TokenBucket`, `SlidingWindow` | state of **one** client | the algorithm changes |
| `Plans` | which limit a client has | the business changes |
| `RateLimiter` | table from client to its state | never, hopefully |

The common interface of an algorithm is one method: `allow(now)`. The limiter creates one object per client with a factory function.

```python
import threading
from collections import deque


class TokenBucket:
    def __init__(self, capacity, per_second):
        self.capacity, self.rate = capacity, per_second
        self.tokens, self.last = capacity, None

    def allow(self, now):
        if self.last is not None:
            gained = (now - self.last) * self.rate
            self.tokens = min(self.capacity, self.tokens + gained)
        self.last = now
        if self.tokens < 1:
            return False
        self.tokens -= 1
        return True


class SlidingWindow:
    def __init__(self, limit, seconds):
        self.limit, self.seconds, self.times = limit, seconds, deque()

    def allow(self, now):
        while self.times and now - self.times[0] >= self.seconds:
            self.times.popleft()
        if len(self.times) >= self.limit:
            return False
        self.times.append(now)
        return True


class RateLimiter:
    def __init__(self, create, clock):
        self._create, self._clock = create, clock
        self._clients, self._lock = {}, threading.Lock()

    def allow(self, client):
        with self._lock:
            if client not in self._clients:
                self._clients[client] = self._create(client)
            return self._clients[client].allow(self._clock())


def plan(client):
    if client.startswith("paid-"):
        return TokenBucket(capacity=4, per_second=2)
    return SlidingWindow(limit=2, seconds=10)


now = [0]
limiter = RateLimiter(plan, clock=lambda: now[0])
print([limiter.allow("free-1") for _ in range(3)],
      [limiter.allow("paid-1") for _ in range(5)])
now[0] = 1
print([limiter.allow("free-1")], [limiter.allow("paid-1") for _ in range(3)])
now[0] = 10
print(limiter.allow("free-1"), limiter.allow("free-2"))
```

Output:
```text
[True, True, False] [True, True, True, True, False]
[False] [True, True, False]
True True
```

### Reading the code

The two algorithms do not know that there are several clients. So they can be tested with a few numbers. `RateLimiter` does not know how a limit works. It gets a `create` function that decides by client: this is a factory and the place for business rules.

The free client has 2 requests in any 10 seconds. At second 10, the first two are exactly 10 seconds old and fall out. The paid client has a burst of 4 and gets 2 tokens per second, so after one second two more pass.

The clock is a function. In production it is a **monotonic** clock, because the wall clock can be set back. Then `now - last` would be negative and tokens would be lost.

### Locks: one or many?

One lock for everything is correct. All clients wait for each other, but only for a microsecond. If this ever becomes too slow, use one lock per client. The table itself then still needs a short lock for creating entries. Or divide clients into groups by hash with a lock each. In Java, `ConcurrentHashMap.computeIfAbsent` creates the entry safely, and then you synchronize on the client's object.

Do not begin with the complicated form. Say which one you would use later, and how you would notice the need.

### Memory

Each client that ever came has an entry. With random addresses, an attacker could fill your memory. Remove clients that have been quiet long enough that their state is equal to a fresh one: a token bucket that is full again, or a window that is empty. Add a method `idle(now)` to the algorithms and clean from time to time. The LRU cache from the earlier lesson also works as a table, but it might remove a client that is blocked at the moment and so forgive it.

### A richer answer

True or False is not enough for a good client. Return a small value object:

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Decision:
    allowed: bool
    remaining: int
    retry_after: float = 0.0


def decide(tokens, rate):
    if tokens >= 1:
        return Decision(True, int(tokens - 1))
    return Decision(False, 0, round((1 - tokens) / rate, 2))


print(decide(3.5, 2))
print(decide(0.2, 2))
```

Output:
```text
Decision(allowed=True, remaining=2, retry_after=0.0)
Decision(allowed=False, remaining=0, retry_after=0.4)
```

The web layer turns it into status 429 and the header `Retry-After`. The limiter itself knows nothing about HTTP, so a queue worker can use it too.

### Several limits at once

"At most 5 per second **and** 1,000 per day." This is a composite: an object with the same interface that asks several limiters. There is a trap. If the first says yes and counts the request, and the second says no, the first has lost a token for nothing. So divide the step into two: `can_allow(now)` for all, and then `take(now)` for all, under one lock.

### Exercise

Write `AllOf(limits)` with this two-step form. Each limit has `can_allow(now)` and `take(now)`. Show with two simple fixed-window counters that a refused request uses nothing up.

### Solution

```python
class Window:
    def __init__(self, limit, seconds):
        self.limit, self.seconds, self.start, self.used = limit, seconds, 0, 0

    def can_allow(self, now):
        if now - self.start >= self.seconds:
            self.start, self.used = now - now % self.seconds, 0
        return self.used < self.limit

    def take(self, now):
        self.used += 1


class AllOf:
    def __init__(self, *limits):
        self.limits = limits

    def allow(self, now):
        if not all(limit.can_allow(now) for limit in self.limits):
            return False
        for limit in self.limits:
            limit.take(now)
        return True


second, day = Window(2, 1), Window(3, 86_400)
both = AllOf(second, day)
print([both.allow(now) for now in (0, 0, 0, 1, 1)], second.used, day.used)
```

Output:
```text
[True, True, False, True, False] 1 3
```

The third request is refused by the limit per second, and the daily counter stays at 2. At second 1, one more passes, and then the day is full. `second.used` is 1, because the last request took nothing.

### Key points

- Separate the algorithm for one client, the choice of the limit and the table of clients.
- A factory function creates the right limit for each client.
- Use a monotonic clock that is passed in.
- Begin with one lock, and know the next step.
- With several limits, check all first and count afterward.

### Questions

Question: Which patterns do you use in the class design of a rate limiter?
Answer: Each algorithm is a strategy with one method. A factory function creates the right one per client or plan. Several limits together form a composite. The clock is injected. Each has a reason: algorithms and plans change separately.

Question: Why should the clock be monotonic?
Answer: The wall clock can be corrected backward or jump. Then time differences are wrong or negative, so clients are blocked too long or let through. A monotonic clock only goes forward and is made for durations.

Question: How do you stop the table of clients from growing for ever?
Answer: Remove clients whose state equals a new one, such as a full bucket or an empty window, with a small cleaning step from time to time. An upper limit for entries protects against attackers with many addresses.

Question: What is different when the limiter must work over several servers?
Answer: A lock and table in memory are valid for one process only. The state moves into a shared store, and reading and changing must be one atomic step there. The classes stay the same outside: only the implementation behind `allow` changes.
