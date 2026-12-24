---
title: Hashing
level: intermediate
---

## A hash table with chaining
An array finds item number 5 at once, because the number gives the address. But most programs look things up by name, not by number: a user by e-mail, a price by product code. A **hash table** closes this gap. It calculates a number from the key and uses it as an index into an array.

Three parts work together.

1. A **hash function** turns the key into a large whole number. Equal keys must always give the same number.
2. The number is reduced to an index, usually with `hash % capacity`.
3. The array place, called a **bucket**, holds the entry.

```text
key "tea"  --hash-->  91734  --% 8-->  6  --> bucket 6: ("tea", 3)
```

No search is needed. That is why a lookup takes O(1) on average, whether the table has ten entries or ten million.

### Collisions

There are far more possible keys than buckets, so sometimes two keys get the same index. This is a **collision**. It is not an error, and it happens early: in a table with 365 places, 23 random keys already share a place with a chance of about one half. (This is the birthday problem.)

The simplest solution is **chaining**: each bucket holds a small list of entries.

```text
bucket 0:
bucket 1:  ("milk", 2)
bucket 2:
bucket 3:  ("bread", 1) -> ("rice", 5)      same bucket, two entries
```

To find a key, go to its bucket and compare the keys there. So the table always stores the **key** too, not only the value. The hash says where to look. Only the comparison says whether it is the right entry.

### The code

```python
class HashTable:
    def __init__(self, capacity=4):
        self._buckets = [[] for _ in range(capacity)]
        self._size = 0

    def __len__(self):
        return self._size

    def _bucket(self, key):
        return self._buckets[hash(key) % len(self._buckets)]

    def put(self, key, value):
        bucket = self._bucket(key)
        for place, (known, _) in enumerate(bucket):
            if known == key:
                bucket[place] = (key, value)
                return
        bucket.append((key, value))
        self._size += 1
        if self._size > 0.75 * len(self._buckets):
            self._grow()

    def get(self, key, default=None):
        for known, value in self._bucket(key):
            if known == key:
                return value
        return default

    def remove(self, key):
        bucket = self._bucket(key)
        for place, (known, _) in enumerate(bucket):
            if known == key:
                del bucket[place]
                self._size -= 1
                return
        raise KeyError(key)

    def _grow(self):
        entries = [entry for bucket in self._buckets for entry in bucket]
        self._buckets = [[] for _ in range(2 * len(self._buckets))]
        for key, value in entries:
            self._bucket(key).append((key, value))


table = HashTable()
for number in (3, 7, 11, 20):
    table.put(number, number * 10)
table.put(7, "new")
print(table.get(7), table.get(11), table.get(5, "none"))
table.remove(3)
print(len(table), [[k for k, _ in b] for b in table._buckets])
```

Output:
```text
new 110 none
3 [[], [], [], [11], [20], [], [], [7]]
```

In Python, the hash of a small whole number is the number itself, so you can follow the example by hand. With 4 buckets, the keys 3, 7 and 11 all have the remainder 3 and share a bucket. The fourth key makes the table larger than 75 percent, so it grows to 8 buckets. Now 11 % 8 is 3 and 7 % 8 is 7: the chain is split.

### Load factor and growing

The **load factor** is the number of entries divided by the number of buckets. With a good hash function it is also the average length of a chain. As long as it stays below a fixed limit, such as 0.75, chains stay short and a lookup is O(1) on average.

When the limit is passed, the table grows, and every entry must be placed again, because the index depends on the capacity. Copying the buckets as they are is a serious bug: the entries would be in places where nobody looks. This step, called **rehashing**, is O(n), but it doubles the capacity, so it is O(1) amortized, as with a dynamic array.

| Operation | Average | Worst case |
|---|---|---|
| put, get, remove | O(1) | O(n), all keys in one bucket |
| walk through all entries | O(n + buckets) | the same |
| smallest key, range of keys | O(n) | the same |
| memory | O(n) | O(n) |

The last operation shows the weak side. A hash table scatters its keys on purpose, so it knows nothing about their order.

### The worst case is real

If all keys land in one bucket, every operation walks through one long chain. This can come from a bad hash function, or from an attacker who sends keys that collide. A web server that puts form fields into a table can be slowed down with a small request. Defenses are common:

- A secret random number is mixed into the hash of strings. Python does this, so `hash("tea")` changes from one run to the next.
- Java's `HashMap` turns a long chain into a balanced tree, which limits a lookup to O(log n) when the keys can be compared.

> Never store the result of Python's `hash()` in a file or a database. For strings it is different in the next run. Use a function from `hashlib` when a value must be stable.

### Exercise

Count how often each word appears with your `HashTable`. Use only `put` and `get`, for the text `"red blue red green red"`. Print the counts of red and blue.

### Solution

```python
def count_words(table, text):
    for word in text.split():
        table.put(word, table.get(word, 0) + 1)
    return table


counts = count_words(HashTable(), "red blue red green red")
print(counts.get("red"), counts.get("blue"))
```

It prints 3 and 1. The default value 0 handles the first time a word appears. Each word costs one lookup and one put, so the whole text takes O(n) on average.

### Key points

- A hash function turns a key into a number, and the number gives the bucket.
- Collisions are normal. With chaining, each bucket holds a list, and the keys are compared.
- When the load factor passes a limit, the table grows and places every entry again.
- Lookups are O(1) on average and O(n) in the worst case, and there is no order.

### Questions

Question: Explain what happens when you look up a key in a hash table.
Answer: The hash function turns the key into a number, and the remainder by the capacity gives the bucket. Then the keys in the bucket are compared with the wanted key, because different keys can share a bucket. With a good hash and a limited load factor there are only a few entries to compare, so it is O(1) on average.

Question: Why must all entries be placed again when a hash table grows?
Answer: The index is the hash reduced to the capacity. With a new capacity most keys get a different index. If the entries stayed where they were, lookups would search in the wrong bucket and not find them.

Question: How can an attacker make a hash table slow?
Answer: By sending many keys that fall into the same bucket. Then each operation walks through a long chain, and n inserts cost O(n²). Mixing a random secret into the hash prevents the attacker from predicting the collisions, and some tables turn long chains into trees.

Question: Why does a hash table store the key together with the value?
Answer: Two different keys can lead to the same bucket, so the hash alone does not prove a match. The table compares the stored key with the wanted one. It also needs the keys when it grows, to calculate their new places.

## Open addressing and probing
Chaining needs a separate list for each bucket, and following it means jumping to other places in memory. **Open addressing** stores all entries in the array itself. If a place is taken, the table looks at other places by a fixed rule until it finds a free one. This walk is called **probing**.

The simplest rule is **linear probing**: try the next place, then the next, and go around at the end.

```text
capacity 8, index = key % 8

put 10:  10 % 8 = 2                 [  ][  ][10][  ][  ][  ][  ][  ]
put 18:  18 % 8 = 2, taken -> 3     [  ][  ][10][18][  ][  ][  ][  ]
put 3:   3 % 8 = 3, taken -> 4      [  ][  ][10][18][ 3][  ][  ][  ]
get 3:   look at 3 (18), at 4: found
get 11:  look at 3, 4, 5: free, so 11 is not in the table
```

A lookup walks the same way as the insert did. It stops when it finds the key, or at the first free place. A free place proves that the key is not there, because the insert would have used it.

### Deleting is the hard part

Now remove 18 and simply make its place free. Then look for 3. The search starts at place 3, sees a free place and says "not there". But 3 is one place further. The delete has broken the chain of probes.

The usual solution is a marker, called a **tombstone**. It means "something was here". A search walks past it. An insert may use the place again.

```python
FREE, DELETED = object(), object()


class ProbingTable:
    def __init__(self, capacity=8):
        self._keys = [FREE] * capacity
        self._values = [None] * capacity
        self._used = 0

    def _find(self, key):
        """Index of the key, or else the best place to put it."""
        place = hash(key) % len(self._keys)
        first_deleted = None
        while self._keys[place] is not FREE:
            if self._keys[place] is DELETED:
                if first_deleted is None:
                    first_deleted = place
            elif self._keys[place] == key:
                return place, True
            place = (place + 1) % len(self._keys)
        return (place if first_deleted is None else first_deleted), False

    def put(self, key, value):
        place, found = self._find(key)
        if not found:
            if self._keys[place] is FREE:
                if self._used + 1 > len(self._keys) // 2:
                    self._rebuild()
                    place, _ = self._find(key)
                self._used += 1
            self._keys[place] = key
        self._values[place] = value

    def get(self, key, default=None):
        place, found = self._find(key)
        return self._values[place] if found else default

    def remove(self, key):
        place, found = self._find(key)
        if not found:
            raise KeyError(key)
        self._keys[place], self._values[place] = DELETED, None

    def _rebuild(self):
        entries = [(k, v) for k, v in zip(self._keys, self._values)
                   if k is not FREE and k is not DELETED]
        self.__init__(max(8, 4 * len(entries)))
        for key, value in entries:
            self.put(key, value)


table = ProbingTable()
for number in (10, 18, 3):
    table.put(number, f"value {number}")
table.remove(18)
print(table.get(3), "|", table.get(18, "missing"))
table.put(26, "value 26")
print([k if isinstance(k, int) else "." for k in table._keys])
```

Output:
```text
value 3 | missing
['.', '.', 10, 26, 3, '.', '.', '.']
```

The key 26 also belongs to place 2. It walked past 10, saw the tombstone at place 3, made sure that 26 is not further along, and then used the tombstone's place.

`_used` counts the entries **and** the tombstones, because both make searches longer. When half of the places are used, the table is built again, and the tombstones are gone. There must always be at least one free place, or a search for a missing key would never end.

### Clustering

Linear probing has a weakness. Taken places stand next to each other and form groups. A long group catches more new keys, so it grows faster. This is called **clustering**. The number of steps rises quickly as the table fills up.

| Load factor | Average steps for a missing key, linear probing |
|---|---|
| 0.5 | about 2.5 |
| 0.75 | about 8.5 |
| 0.9 | about 50 |

These figures follow from the formula (1 + 1 / (1 - load)²) / 2, which assumes a good hash function. So open addressing must grow earlier than chaining.

Other rules spread the probes more.

- **Quadratic probing** uses growing steps: 1, then 3, then 6 places away. Keys that start at the same place still follow the same path.
- **Double hashing** uses a second hash function for the step size, so two keys rarely follow the same path. The step must not be 0 and must share no divisor with the capacity.
- **Robin Hood hashing** lets a new entry take the place of one that is closer to its own home place. The entry that was moved looks for a new place. This makes all searches similar in length.

Despite its clusters, linear probing is popular, because the next place is usually in the same cache line. A few steps to a neighbor cost less than one jump to a node elsewhere.

### Chaining or open addressing?

| Point | Chaining | Open addressing |
|---|---|---|
| memory | a node or list per entry | only the array, but it stays partly empty |
| cache | jumps to the nodes | neighbors, fast |
| load factor | can exceed 1 | must stay well below 1 |
| delete | easy | tombstones or moving entries back |
| examples | Java `HashMap`, C++ `std::unordered_map` | Python `dict` and `set` |

Python's `dict` keeps the entries in a compact array in the order of insertion, and a separate small table of indexes that is probed. That is why a dict remembers the insertion order, which the language promises since version 3.7. Deleting an entry leaves a hole that disappears when the table is resized.

> The order of insertion is not a sorted order. If you need the keys sorted, sort them, or use a tree.

### Exercise

A table has capacity 7 and uses `key % 7` with linear probing. Insert 14, 21, 5, 12 and 7 in this order. Write down the final array, and say how many places a lookup for 28 visits.

### Solution

14 goes to place 0. 21 % 7 is 0, which is taken, so it goes to place 1. 5 goes to place 5. 12 % 7 is 5, taken, so it goes to place 6. 7 % 7 is 0: places 0 and 1 are taken, so it goes to place 2.

```text
index   0    1    2    3    4    5    6
       [14] [21] [ 7] [  ] [  ] [ 5] [12]
```

A lookup for 28 starts at place 0 and visits 0, 1, 2 and 3. Place 3 is free, so 28 is not there, after four visits. A key that starts at place 5 would visit 5, 6, 0, 1, 2 and 3, because the two groups are joined around the end.

### Key points

- Open addressing keeps all entries in one array and probes other places after a collision.
- A search may stop only at a free place, so a deleted entry leaves a tombstone.
- The table must never be full, and it slows down sharply above a load factor of about 0.7.
- Linear probing clusters, but it is friendly to the cache.

### Questions

Question: Why can you not simply empty the place when you delete from a table with open addressing?
Answer: A search stops at the first free place. Entries that were placed after the deleted one, because of a collision, would become unreachable. So the place is marked as deleted: searches walk past the mark, and inserts may reuse it.

Question: Compare chaining and open addressing.
Answer: Chaining keeps a list per bucket, is simple to delete from and tolerates a high load factor, but it needs extra memory and jumps around. Open addressing keeps everything in one array, which is fast for the cache, but it must stay partly empty and needs care with deletes.

Question: What is clustering, and how do you reduce it?
Answer: With linear probing, taken places form groups that grow faster the longer they are, so probes get longer. Keep the load factor low, or use quadratic probing or double hashing, which send colliding keys to different places.

Question: Many tombstones are in a table, but only a few entries. What is the effect?
Answer: Searches for missing keys walk past all tombstones until they meet a free place, so they get slow although the table looks nearly empty. The table should count tombstones as used places and rebuild itself when there are too many.

## Good keys, sets and bit sets
A hash table works only if its keys keep a promise. The table finds an entry through its hash and confirms it with a comparison. So the two must agree.

### The contract between equals and hash

1. If two keys are equal, their hashes must be equal.
2. The hash of a key must not change while the key is in the table.

The opposite of rule 1 is not required. Two keys with equal hashes may be different, and that is just a collision.

If you break rule 1, the table looks in the wrong bucket and says that an equal key is missing. In Java this is a frequent bug: a class defines `equals` but not `hashCode`, so the default hash is used, and it is usually different for each object.

```java
import java.util.*;

public class Main {
    static class Seat {
        final int row, number;
        Seat(int row, int number) { this.row = row; this.number = number; }

        @Override public boolean equals(Object other) {
            return other instanceof Seat s && s.row == row && s.number == number;
        }
        @Override public int hashCode() { return Objects.hash(row, number); }
    }

    record Ticket(int row, int number) {}

    public static void main(String[] args) {
        Set<Seat> taken = new HashSet<>();
        taken.add(new Seat(3, 14));
        System.out.println(taken.contains(new Seat(3, 14)));
        System.out.println(new Ticket(1, 2).equals(new Ticket(1, 2)));
    }
}
```

Output:
```text
true
true
```

Without the `hashCode` line, the first result would almost always be false. A `record` writes both methods for you, from all its fields.

Python helps more. If a class defines `__eq__` and not `__hash__`, its objects cannot be hashed at all, and you get an error instead of a wrong answer. A frozen dataclass gives you both methods.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Seat:
    row: int
    number: int


taken = {Seat(3, 14): "Mira"}
print(taken[Seat(3, 14)])

try:
    {[3, 14]: "Mira"}
except TypeError as error:
    print(error)
print({(3, 14): "Mira"}[(3, 14)])
```

Output:
```text
Mira
unhashable type: 'list'
Mira
```

Rule 2 is why a Python list cannot be a key. If its content changed, its hash would change, and the entry would sit in the wrong bucket. A tuple of immutable values is fine. In Java, nothing stops you from changing a key after you put it in, and then the entry is lost although it is still there. Use immutable keys.

### What makes a hash function good

- It uses **all** parts of the key. A hash that takes only the first three letters puts "user001" to "user999" into one bucket.
- It spreads similar keys far apart.
- It is fast, since it runs at every operation.
- Combining several fields must depend on their order, or (1, 2) and (2, 1) always collide. The usual pattern is `h = h * 31 + part`, or a tuple in Python.

A hash for a table is not a hash for security. For passwords and signatures there are special functions with other goals.

### Sets

A **set** is a hash table without values. It answers "is this present?" in O(1) on average, and it keeps each item once. Set operations replace many hand-written loops.

```python
monday = {"ana", "bo", "cy"}
tuesday = {"bo", "cy", "di"}

print(sorted(monday & tuesday))
print(sorted(monday | tuesday))
print(sorted(monday - tuesday))
print(sorted(monday ^ tuesday))
print({"bo"} <= monday, monday.isdisjoint({"ed"}))
```

Output:
```text
['bo', 'cy']
['ana', 'bo', 'cy', 'di']
['ana']
['ana', 'di']
True True
```

`&` is the intersection, `|` the union, `-` the difference, `^` the items that are in exactly one set, and `<=` asks for a subset. An intersection walks through the smaller set and looks into the larger one, so it costs O(min(n, m)) on average.

The example sorts the results before printing. The order in which a set of strings is shown can change from run to run, so never rely on it.

### Multisets

A **multiset** counts how often each item is present. In Python this is `collections.Counter`. It returns 0 for a missing item, and it can add and subtract.

```python
from collections import Counter

stock = Counter(apple=3, pear=1)
order = Counter(apple=2, pear=2)
print((order - stock)["pear"], stock["plum"])
print(Counter("mississippi").most_common(2))
```

Output:
```text
1 0
[('i', 4), ('s', 4)]
```

Subtraction keeps only positive counts, so `order - stock` is exactly what is missing.

### Bit sets

If the items are small whole numbers, you need no hash. A **bit set** uses one bit per possible number: 1 for present and 0 for absent. A million numbers fit into 125,000 bytes. Set operations work on many bits at once, so they are very fast.

```python
def show(bits):
    return [n for n in range(bits.bit_length()) if bits >> n & 1]


working = 0
for day in (0, 1, 4):
    working |= 1 << day
busy = 0b10010
print(show(working), show(busy))
print(show(working & busy), show(working & ~busy), working >> 3 & 1)
```

Output:
```text
[0, 1, 4] [1, 4]
[1, 4] [0] 0
```

`|= 1 << n` adds n, `&= ~(1 << n)` removes it, and `>> n & 1` tests it. Python's whole numbers have no size limit, so one number can be a large bit set. Java has `BitSet` and C++ has `std::bitset`. Permissions, free disk blocks, and "which of these 20 cities did I visit" are typical uses. If the numbers are few and spread over a huge range, a hash set needs less memory.

### Exercise

Two lists of e-mail addresses come from two systems, with different upper and lower case. Print the addresses that are only in the first list, sorted, and count the shared ones. Treat upper and lower case as equal.

### Solution

```python
crm = ["Ana@example.com", "bo@example.com", "CY@example.com"]
shop = ["bo@example.com", "ana@example.com", "di@example.com"]

left = {address.lower() for address in crm}
right = {address.lower() for address in shop}
print(sorted(left - right), len(left & right))
```

Output:
```text
['cy@example.com'] 2
```

The key must be in one agreed form before it enters the set. Otherwise two spellings of the same address have different hashes and never meet.

### Key points

- Equal keys must have equal hashes, and a key must not change while it is in a table.
- In Java, always define `equals` and `hashCode` together, or use a record.
- A set answers membership and does unions, intersections and differences.
- A bit set stores small whole numbers in one bit each.

### Questions

Question: What happens if a Java class overrides equals but not hashCode?
Answer: Two equal objects then usually have different default hashes. A HashMap or HashSet looks into the wrong bucket and does not find the equal object, so lookups fail and duplicates appear. Both methods must use the same fields.

Question: Why can a list not be a dictionary key in Python, while a tuple can?
Answer: A list is mutable. If it changed after it was stored, its hash would no longer match its bucket, and the entry could not be found. A tuple cannot change, so its hash stays valid, provided that everything inside it is hashable too.

Question: You change a field of an object that is used as a key in a Java HashMap. What happens?
Answer: Its hash may change, but the entry stays in the old bucket. Lookups with the changed key search in another bucket and fail, and lookups with the old value fail in the comparison. The entry is still in memory but unreachable by key.

Question: When is a bit set better than a hash set?
Answer: When the items are whole numbers from a limited range that is fairly well filled. It needs one bit per possible number, and unions and intersections handle many items per machine step. For a few numbers from a huge range, a hash set uses less memory.

## Problem patterns with hash maps
Many interview questions have a slow solution with two loops, where the inner loop searches for something. A hash map replaces that search by a lookup. The skill is to see **what to store as the key**. Here are the patterns that cover most of these questions.

### Pattern 1: look for the partner you need

Problem (Two Sum): return the indexes of two numbers that add up to a target. For each number, the partner must be `target - number`. So store each number with its index, and ask whether the partner was already seen.

```python
def two_sum(numbers, target):
    index_of = {}
    for index, number in enumerate(numbers):
        partner = target - number
        if partner in index_of:
            return index_of[partner], index
        index_of[number] = index
    return None


print(two_sum([3, 8, 5, 11], 13), two_sum([4, 4], 8), two_sum([4], 8))
```

Output:
```text
(1, 2) (0, 1) None
```

Look first and store afterwards. If you stored first, a 4 with the target 8 would find itself. One pass gives O(n) time on average and O(n) space.

### Pattern 2: group by a common form

Problem: group words that are anagrams of each other. Find a value that is equal for all members of a group and different for others. The sorted letters are such a value. This is often called a **canonical form**.

```python
from collections import defaultdict


def group_anagrams(words):
    groups = defaultdict(list)
    for word in words:
        groups["".join(sorted(word))].append(word)
    return list(groups.values())


print(group_anagrams(["listen", "tea", "silent", "eat", "ice"]))
```

Output:
```text
[['listen', 'silent'], ['tea', 'eat'], ['ice']]
```

With n words of length m, the time is O(n × m log m). For lower-case English letters, a tuple of 26 counts is also a valid key and avoids sorting. Other examples of a common form: the remainder of a time by 24 hours, a fraction in lowest terms, or the pattern of a word, where "egg" and "add" both become (0, 1, 1).

### Pattern 3: count, then use the counts

Problem: find the first letter in a text that appears only once. One pass counts, and the second pass looks for the first letter with the count 1. Two passes are still O(n).

Problem: find the k most frequent items. After counting, there is a trick that avoids sorting. A count is at most n, so use the count as an index: `buckets[c]` holds all items that appear c times.

```python
from collections import Counter


def most_frequent(items, k):
    counts = Counter(items)
    buckets = [[] for _ in range(len(items) + 1)]
    for item, count in counts.items():
        buckets[count].append(item)
    result = []
    for bucket in reversed(buckets):
        result.extend(bucket)
        if len(result) >= k:
            return result[:k]
    return result


print(most_frequent(["a", "b", "a", "c", "b", "a", "d"], 2))
```

Output:
```text
['a', 'b']
```

This is O(n). A heap of size k gives O(n log k) and needs less extra memory. A later lesson shows it.

### Pattern 4: a set as a list of starting points

Problem: find the length of the longest run of consecutive numbers in an unsorted array, in O(n). `[100, 4, 200, 1, 3, 2]` contains 1, 2, 3, 4.

Put all numbers into a set. A number starts a run only if its predecessor is **not** in the set. From each start, count upward.

```python
def longest_run(numbers):
    present = set(numbers)
    best = 0
    for number in present:
        if number - 1 in present:
            continue
        end = number
        while end + 1 in present:
            end += 1
        best = max(best, end - number + 1)
    return best


print(longest_run([100, 4, 200, 1, 3, 2]), longest_run([]))
```

Output:
```text
4 0
```

It looks quadratic, but the `while` loop runs only from the start of a run. Each number belongs to exactly one run, so all loops together make O(n) steps. Without the check, a single long run would be counted again from each of its members.

### Pattern 5: two maps for a pairing in both directions

Problem: do two words have the same shape, so that each letter of the first can be replaced by one letter of the second? "paper" and "title" do. One map is not enough: "ab" and "cc" would pass, since a goes to c and b goes to c. You need to check both directions.

```python
def same_shape(first, second):
    if len(first) != len(second):
        return False
    forward, backward = {}, {}
    for a, b in zip(first, second):
        if forward.setdefault(a, b) != b or backward.setdefault(b, a) != a:
            return False
    return True


print(same_shape("paper", "title"), same_shape("ab", "cc"))
```

Output:
```text
True False
```

`setdefault` returns the stored value, or stores the new one and returns it. So the first meeting always passes, and later meetings must agree with it.

### Pattern 6: a map plus an array

Problem: build a set with insert, remove and "give me a random item", each in O(1) on average. A hash table cannot choose a random item quickly, since its places are partly empty. An array can, but it cannot find an item. Use both: the array holds the items, and the map holds the index of each item. To remove an item, move the last one into its place, as in the first lesson on arrays.

This is the general lesson. When no single structure does everything, combine two and keep them in agreement.

### Exercise

Write the class `RandomSet` with `insert(item)`, `remove(item)` and `pick(random)`, all O(1) on average. `pick` gets a `random.Random` object. After you insert 5, 6 and 7 and remove 5, the inner array is `[7, 6]`.

### Solution

```python
class RandomSet:
    def __init__(self):
        self.items = []
        self.place = {}

    def insert(self, item):
        if item in self.place:
            return False
        self.place[item] = len(self.items)
        self.items.append(item)
        return True

    def remove(self, item):
        if item not in self.place:
            return False
        gap = self.place.pop(item)
        last = self.items.pop()
        if last != item:
            self.items[gap] = last
            self.place[last] = gap
        return True

    def pick(self, random):
        return random.choice(self.items)


numbers = RandomSet()
for n in (5, 6, 7):
    numbers.insert(n)
print(numbers.remove(5), numbers.items, numbers.place)
```

Output:
```text
True [7, 6] {6: 1, 7: 0}
```

The check `last != item` covers the case in which the item to remove is itself the last one. Forgetting to update `place` for the moved item is the typical bug.

### Key points

- Ask what key would turn the inner search into a lookup: a partner, a common form, a prefix sum or a count.
- In Two Sum, look for the partner before you store the number.
- To count runs in O(n), begin only at numbers without a predecessor in the set.
- A map and an array together give O(1) insert, remove and random choice.

### Questions

Question: Solve Two Sum in one pass and explain the cost.
Answer: Walk through the numbers and keep a map from each number to its index. For each number, look for target minus number in the map, and store the number only afterwards. It is O(n) time on average and O(n) space, compared with O(n²) time and O(1) space for two loops.

Question: How do you find the longest run of consecutive numbers without sorting?
Answer: Put the numbers into a set. Only a number whose predecessor is missing starts a run, and from there you count upward. Each number is visited once inside a run, so the time is O(n) on average.

Question: What makes a good key when you group items?
Answer: It must be equal for all items of a group, different for items of other groups, and hashable. For anagrams it is the sorted letters or the letter counts as a tuple. The cost of calculating the key is part of the total cost.

Question: Design a set with insert, delete and a random item in O(1).
Answer: Keep the items in an array and a hash map from each item to its index. Insert appends, and random picks an index. To delete, move the last item into the gap, update its index in the map, and pop the end.
