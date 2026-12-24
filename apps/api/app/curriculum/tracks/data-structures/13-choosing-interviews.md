---
title: Choosing structures and interviews
level: advanced
---

## Choosing the right structure
You now know many structures. The skill that matters in work and in interviews is choosing one with a reason. This lesson gives you a method and the tables to go with it.

### A method in four steps

1. **List the operations** that the program really needs, with a guess of how often each runs. "Add 1,000 a second, read the top 10 once a minute."
2. **Mark the frequent one.** It decides.
3. **Look for words about order**: next, smallest, between, sorted, prefix, last used. If there are none, hashing is usually right.
4. **Check the limits**: how many items, how much memory, how large the worst case may be, one thread or many, memory or disk.

If no single structure does everything, combine two, as in the LRU cache. Then ask what keeps them in agreement.

### The big table

Average costs, with n items. For trees, a balanced one is meant.

| Structure | Access by index | Find a key | Insert | Delete | Order |
|---|---|---|---|---|---|
| dynamic array | O(1) | O(n) | O(1) at the end, else O(n) | O(1) at the end, else O(n) | of insertion |
| sorted array | O(1) | O(log n) | O(n) | O(n) | sorted |
| linked list | O(n) | O(n) | O(1) at a known node | O(1) at a known node | of insertion |
| deque | O(n) or O(1) | O(n) | O(1) at both ends | O(1) at both ends | of insertion |
| hash table | no | O(1) | O(1) | O(1) | none |
| balanced tree, skip list | O(log n) with sizes | O(log n) | O(log n) | O(log n) | sorted |
| binary heap | no | O(n) | O(log n) | O(log n) for the top | only the top |
| trie | no | O(m), key length | O(m) | O(m) | alphabetical |

### From the question to the structure

| The program asks | First choice |
|---|---|
| is this item present, what belongs to this key | hash set, hash map |
| the last one, undo, nested things | stack |
| the first one, waiting in line | queue |
| the smallest or most urgent next | heap |
| the k best of many | heap of size k |
| everything between a and b, next larger key | balanced tree, or a sorted array if fixed |
| words that begin with | trie, or a sorted array if fixed |
| sum of a range, fixed data | prefix sums |
| sum of a range, data changes | Fenwick tree |
| minimum of a range | sparse table if fixed, segment tree if it changes |
| are these two connected, links only get added | union find |
| fewest steps from here to there | graph and breadth-first search |
| maximum of a moving window | monotonic queue |
| next greater item | monotonic stack |
| was this seen before, with very little memory | Bloom filter |
| data larger than memory, on disk | B+ tree, or an LSM tree for many writes |

### Things that the table does not show

- **Constant factors.** A hash lookup is O(1), but it hashes the key and jumps in memory. For fewer than about 20 or 30 items, a scan through a small array is often just as fast.
- **Memory per item.** In Java or Python, each node of a tree or a linked list is an object of its own, with tens of bytes of overhead. An array of numbers has almost none.
- **The worst case.** An average O(1) may be O(n) at a bad moment, when the table grows. For steady response times, a tree with a guaranteed O(log n) can be better.
- **Clear code.** A reader understands a list and a dict at once. Use a special structure only where a measurement or a clear estimate asks for it.

### An example, worked out

A service shows the ten highest bids for each item in an auction. Bids arrive all the time, and bidders may withdraw a bid.

Operations: add a bid (very often), withdraw a bid by its id (seldom), read the top ten (often).

- A sorted array: reading is easy, but each insert moves items. That is acceptable for a few hundred bids per item, not for millions.
- A heap: add is O(log n). But the top ten in order need ten pops, and withdrawing from the middle is slow.
- A balanced tree with the key `(amount, bid id)` plus a hash map from the bid id to the amount: add O(log n), withdraw O(log n) with the amount from the map, and the top ten by walking from the largest end.

The tree with the map does everything well. If the language has no ordered map, a sorted list per item is a good start, since real auctions seldom have thousands of bids per item. Notice how the withdrawal decided the choice. Without it, a small heap with the ten best would be enough.

### Exercise

Choose a structure for each, with one sentence of reason. (1) A text editor needs undo and redo. (2) A game shows the names of all players between rank 100 and 120, and the scores change all the time. (3) A program checks whether a word is in a fixed dictionary of 200,000 words. (4) A printer handles jobs in order of arrival, but urgent ones first.

### Solution

1. Two stacks. An edit is pushed on the undo stack, and undo moves it to the redo stack. A new edit clears the redo stack.
2. A balanced tree or skip list ordered by score that stores subtree sizes, plus a hash map from player to score. The sizes find rank 100 in O(log n), and then the program walks 20 steps.
3. A hash set. Only exact membership is asked, so no order is needed.
4. A heap with the key (priority, arrival number). The number keeps the order of arrival among jobs of equal priority.

### Key points

- Start from the operations and how often they run, and let the most frequent one decide.
- Words about order point to trees, heaps, tries or sorted arrays. Without order, use hashing.
- Combine two structures when one is not enough.
- For small data, choose the simplest one, and consider memory and the worst case for large data.

### Questions

Question: How do you choose a data structure for a new problem?
Answer: I list the operations and how often each one runs, then I find the most frequent. I ask whether order matters, such as ranges or the smallest item. Then I check the size, the memory, the acceptable worst case and whether threads share the data. If no single structure fits, I combine two and say how they stay consistent.

Question: When is a sorted array better than a balanced tree?
Answer: When the data is built once and then mostly read. Both find a key in O(log n), but the array needs no links, is friendly to the cache and gives access by position in O(1). If there are many inserts, the tree wins, because the array has to move items.

Question: Hash table lookups are O(1) and tree lookups are O(log n). Why would anyone use a tree?
Answer: For order: range queries, the smallest or next key, and sorted output. A balanced tree also guarantees O(log n) for every operation, while a hash table has slow moments when it grows and a bad worst case. For exact lookups alone, the hash table is the better default.

Question: Someone replaces a list of ten settings by a balanced tree to make lookups faster. What do you think?
Answer: For ten items it makes no measurable difference, and it may even be slower because of the links. It adds code that others must understand. I would keep the list or use a dictionary, and only optimize what a measurement shows to be slow.

## Library names and real uses
In daily work you use the structures of your standard library. In an interview, you should know their names in the language you choose, and what is inside them. This lesson is a reference for both, and it shows where each structure works behind software that you use every day.

### Names in four languages

| Structure | Python | Java | C++ | JavaScript |
|---|---|---|---|---|
| dynamic array | `list` | `ArrayList` | `std::vector` | `Array` |
| array of numbers | `array.array`, NumPy | `int[]` | `std::vector<int>` | `Int32Array` |
| linked list | none | `LinkedList` | `std::list` | none |
| stack | `list` | `ArrayDeque` | `std::stack` | `Array` |
| queue, deque | `collections.deque` | `ArrayDeque` | `std::queue`, `std::deque` | none |
| hash map | `dict` | `HashMap` | `std::unordered_map` | `Map` |
| hash set | `set` | `HashSet` | `std::unordered_set` | `Set` |
| ordered map | none | `TreeMap` | `std::map` | none |
| ordered set | none | `TreeSet` | `std::set` | none |
| heap | `heapq` | `PriorityQueue` | `std::priority_queue` | none |
| multiset, counter | `Counter` | none | `std::multiset` | none |
| bit set | `int` | `BitSet` | `std::bitset` | `BigInt` |
| map in order of insertion | `dict` | `LinkedHashMap` | none | `Map` |

### Details that surprise people

- JavaScript's `array.shift()` removes the first item. It can be O(n) for a large array. For a long queue, keep an index of the front, or write a small ring buffer.
- A plain JavaScript object used as a map turns all keys into strings (or symbols), and it inherits names such as `constructor`. Use `Map`.
- Reading `counts[key]` in a C++ `std::map` or `unordered_map` **creates** the key if it is missing. Use `find`, `contains` or `at` to only look.
- In Java, removing by value or by index is ambiguous for lists of numbers: `list.remove(1)` removes at index 1, and `list.remove(Integer.valueOf(1))` removes the value.
- C++ `std::priority_queue` gives the largest first, while Java and Python give the smallest.

```cpp
#include <iostream>
#include <map>
#include <queue>
#include <string>

int main() {
    std::map<std::string, int> stock{{"tea", 3}};
    std::cout << stock["milk"] << " " << stock.size() << "\n";
    std::cout << stock.contains("rice") << " " << stock.size() << "\n";

    std::map<int, std::string> prices{{10, "low"}, {20, "mid"}, {30, "high"}};
    auto it = prices.upper_bound(25);
    std::cout << std::prev(it)->second << " " << it->second << "\n";

    std::priority_queue<int, std::vector<int>, std::greater<int>> heap;
    for (int n : {5, 1, 4}) heap.push(n);
    std::cout << heap.top() << "\n";
}
```

Output:
```text
0 2
0 2
mid high
1
```

The first line of output shows the trap: asking for "milk" added it, so the size is 2. `upper_bound(25)` is the first key above 25, and one step back is the floor.

```java
import java.util.*;

public class Main {
    public static void main(String[] args) {
        TreeMap<Integer, String> prices = new TreeMap<>();
        prices.put(10, "low");
        prices.put(20, "mid");
        prices.put(30, "high");
        System.out.println(prices.floorKey(25) + " " + prices.ceilingKey(25));
        System.out.println(prices.subMap(10, 30));

        List<Integer> list = new ArrayList<>(List.of(5, 1, 7));
        list.remove(1);
        list.remove(Integer.valueOf(7));
        System.out.println(list);

        PriorityQueue<int[]> jobs =
            new PriorityQueue<>(Comparator.comparingInt((int[] j) -> j[0]));
        jobs.add(new int[]{3, 100});
        jobs.add(new int[]{1, 200});
        System.out.println(jobs.poll()[1]);
    }
}
```

Output:
```text
20 30
{10=low, 20=mid}
[5]
200
```

`subMap(10, 30)` includes the start and leaves out the end, like a Python slice. In a comparator, write `comparingInt` or `Integer.compare(a, b)`, not `a - b`: the subtraction can overflow with large numbers.

### Changing a collection while you walk through it

| Language | What happens when you add or remove during a loop |
|---|---|
| Python `list` | items are skipped, without an error |
| Python `dict`, `set` | `RuntimeError` when the size changed |
| Java collections | usually `ConcurrentModificationException`; use the iterator's `remove` or `removeIf` |
| C++ | iterators can become invalid, undefined behavior |
| JavaScript `Map` | allowed and defined: new entries are visited, deleted ones are not |

### Where structures work in real systems

| System | Structure | Why |
|---|---|---|
| database index | B+ tree | few disk reads, ranges |
| write-heavy storage engine | LSM tree with skip lists and Bloom filters | writes in sorted blocks |
| cache server | hash table, skip list for sorted sets | quick lookup, ranks |
| router | trie of address prefixes | longest matching prefix |
| operating system scheduler | red-black tree or heap | next task to run |
| compiler | tree of the program, stack, hash table of names | nested code, scopes |
| build tool, package manager | directed graph, topological order | dependencies first |
| map service | weighted graph, heap | shortest ways |
| version control | graph of commits, trees shared between versions | history without copies |
| text editor | rope, piece table or gap buffer | edits in the middle |
| message broker | append-only log, ring buffers | order, steady speed |
| search engine | inverted index: a map from each word to a sorted list of documents | find by word |

The **inverted index** deserves a sentence more. For a search with two words, the engine takes the two sorted lists and walks through them with two pointers to find the documents that are in both. It is the merge step from the lesson on linked lists, used at a very large scale.

### Exercise

Build a tiny inverted index for `["red tea", "green tea", "red car"]` and find the documents that contain both "red" and "tea". Join the sorted lists with two pointers.

### Solution

```python
from collections import defaultdict

documents = ["red tea", "green tea", "red car"]
index = defaultdict(list)
for number, text in enumerate(documents):
    for word in sorted(set(text.split())):
        index[word].append(number)


def in_both(a, b):
    i = j = 0
    found = []
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            found.append(a[i])
            i += 1
            j += 1
        elif a[i] < b[j]:
            i += 1
        else:
            j += 1
    return found


print(index["red"], index["tea"], in_both(index["red"], index["tea"]))
```

Output:
```text
[0, 2] [0, 1] [0]
```

The lists are sorted without extra work, because the documents are numbered in the order in which they are read. The cost is O(a + b) for lists of these lengths.

### Key points

- Know the names of the main structures in your interview language, and which ones are missing.
- C++ `[]` on a map creates missing keys, and its priority queue gives the largest first.
- Do not change a collection inside a loop over it, unless the language defines what happens.
- Databases use B+ trees, routers use tries, caches use hash tables with lists, and search engines use inverted indexes.

### Questions

Question: Which structures are behind Java's HashMap, LinkedHashMap and TreeMap, and when do you use each?
Answer: HashMap is a hash table with chaining and gives O(1) average access without order. LinkedHashMap adds a linked list through the entries, so it keeps the order of insertion or of access. TreeMap is a red-black tree with O(log n) operations and sorted keys, which I use for ranges and nearest keys.

Question: Python has no ordered map in its standard library. What do you use when you need one?
Answer: For moderate sizes, a sorted list with bisect: lookups and ranges are O(log n), and inserts are O(n) but very fast in practice. If the data is read once at the end, a dict and one sort is enough. For many inserts on large data, a third-party sorted container or a database is a better fit.

Question: What does a compiler use a stack, a tree and a hash table for?
Answer: The tree holds the structure of the program, with expressions inside statements inside functions. The stack handles nesting while reading, such as brackets and scopes. The hash table maps each name to its type and place, usually one table per scope.

Question: Why is a - b a bad comparator for integers in Java?
Answer: The difference can overflow. A very large positive number minus a negative one becomes negative, and the order is wrong. Integer.compare returns the correct sign for all values.

## How interviews test data structures
An interviewer does not want to see that you know an answer by heart. They want to see how you think: whether you understand the question, find a simple solution, improve it with a reason, write clean code and check it. This lesson gives you a plan for the 30 to 45 minutes, and the tricky cases that appear again and again.

### A plan for the conversation

1. **Repeat the problem** in your own words, and go through one small example by hand.
2. **Ask about the limits.** How large is the input? Can it be empty? Are there duplicates or negative numbers? Is it sorted? May I change it? Is it one call, or many calls on the same data?
3. **Say the simple solution** and its cost. "Two loops, O(n²). Let me look for something better." This gives you a base, and it shows that you understood.
4. **Find what is repeated.** What does the slow solution calculate again and again? Which structure would answer that at once?
5. **Agree before you write.** Explain the idea, the invariant and the cost in a few sentences.
6. **Write the code** and speak about the parts that are not obvious. Use good names.
7. **Test it yourself**: the example, the empty input, one item, duplicates. Go through line by line with real values.
8. **Give time and space**, and say what you would do for much larger data.

### The size of the input is a hint

| n up to about | Usually expected | Typical ideas |
|---|---|---|
| 20 | O(2ⁿ) | try all subsets |
| 500 | O(n³) | three loops |
| 5,000 | O(n²) | two loops, a table |
| 1,000,000 | O(n log n) or O(n) | sort, heap, hash map, two pointers |
| 1,000,000,000 and more | O(log n) or O(1) | binary search, a formula |

A machine does very roughly 100 million simple steps per second in a compiled language, and far fewer in Python. The table follows from that.

### Words that point to a structure

| You hear | Think of |
|---|---|
| pair, seen before, count, group | hash map or set |
| sorted input | two pointers, binary search |
| substring, neighboring items, window | sliding window, prefix sums |
| brackets, nested, undo | stack |
| next greater, how long until | monotonic stack |
| k-th, top k, median, merge sorted | heap |
| level, fewest steps | breadth-first search |
| connected, groups, islands | graph search, union find |
| prefix, dictionary, suggestions | trie |
| order with requirements | topological order |
| O(1) for several operations | two structures combined |

### Tricky cases by structure

- **Arrays**: empty, one item, all equal, an index one too far, integer overflow in `low + high` or in sums.
- **Strings**: upper and lower case, spaces, text outside English, the empty string.
- **Linked lists**: the head changes, two nodes only, a lost `next`, a cycle.
- **Stacks and queues**: pop from an empty one, items left at the end.
- **Hash maps**: the value 0 or None against "missing", keys that can change, an item that finds itself as its partner.
- **Trees**: an empty tree, a node with only one child, a line-shaped tree that is too deep for recursion, duplicates in a search tree.
- **Heaps**: k larger than n, ties, min instead of max.
- **Graphs**: nodes without edges, several separate parts, an edge from a node to itself, forgetting to mark visited nodes.

Here is a small program with one of these mistakes. It should return the first number that is repeated, or -1.

```python
def first_repeat_wrong(numbers):
    seen = {}
    for index, number in enumerate(numbers):
        if seen.get(number):
            return number
        seen[number] = index
    return -1


def first_repeat(numbers):
    seen = set()
    for number in numbers:
        if number in seen:
            return number
        seen.add(number)
    return -1


print(first_repeat_wrong([7, 3, 7]), first_repeat([7, 3, 7]))
```

Output:
```text
-1 7
```

The first 7 is stored with the index 0, and 0 counts as false. So `if seen.get(number)` treats it as missing. Test with `in`, or compare with None. An interviewer may show you such code and ask what is wrong with it.

### Questions behind the question

After a correct solution there is usually a follow-up. Prepare a sentence for each.

- "What if the data does not fit into memory?" Read it as a stream, sort in pieces and merge them, split by hash into files, or accept an estimate.
- "What if there are many queries?" Prepare something once: sort, build a prefix sum or an index.
- "What if the data changes between queries?" Fenwick tree, segment tree or balanced tree.
- "What if several threads use it?" One lock first, then split by key, then special structures.
- "Can you save memory?" Work in place, use two pointers, or reuse the input if you may change it.

### When you are stuck

Say what you see, not that you are lost. Take a smaller case. Sort the input in your mind and ask whether that helps. Ask what you would like to know at each step, and which structure could tell you. Go through the list: hash map, sorting, two pointers, stack, heap. A hint from the interviewer is not a failure. Use it, and say how it changes your idea.

### Exercise

Explain aloud, in about five sentences, how you would solve this: given a list of words and a number k, return the k most frequent words, and on a tie the alphabetically smaller one first. Then write it for `["tea", "bun", "tea", "ale", "bun", "cup"]` with k = 3.

### Solution

"First I count the words with a hash map, which is O(n). Then I need the k best by count, and on a tie by the alphabet. The simplest is to sort the different words by the key (minus count, word), which is O(u log u) for u different words. If k is much smaller than u, a heap of size k would give O(u log k). I start with the sort, because it is short and clearly right."

```python
from collections import Counter


def most_frequent(words, k):
    counts = Counter(words)
    return sorted(counts, key=lambda word: (-counts[word], word))[:k]


print(most_frequent(["tea", "bun", "tea", "ale", "bun", "cup"], 3))
```

Output:
```text
['bun', 'tea', 'ale']
```

With a heap of size k, the tie rule needs care: the weakest item must be at the top, which means a low count and an alphabetically **later** word. In Python, a small class with its own `__lt__` or `heapq.nsmallest` with the same key does it.

### Key points

- Clarify, give the simple solution, find the repeated work, agree on the plan, code, test, and state the cost.
- The size of the input tells you which cost is expected.
- Learn the words that point to a structure, and the edge cases of each structure.
- Prepare answers for the usual follow-ups: more data than memory, many queries, changes and threads.

### Questions

Question: You are given a problem and see only an O(n²) solution. What do you do in the interview?
Answer: I explain it briefly with its cost, so there is a correct base. Then I look for the work that is repeated, usually a search inside a loop, and ask which structure would answer it faster, such as a hash map, a heap or a sorted order. If the input is small, the simple solution may even be the right one.

Question: What questions do you ask before you start to code?
Answer: How large the input is, whether it can be empty, whether there are duplicates or negative numbers, whether it is sorted, and whether I may change it. I also ask whether the function is called once or many times on the same data, because that decides whether preparing an index pays off.

Question: What is wrong with `if cache.get(key):` as a test for a stored value?
Answer: It also fails for stored values that count as false, such as 0, an empty string or None. The code then treats them as missing. Use `if key in cache`, or a special default object that cannot be a real value.

Question: The input is 50 gigabytes, and your machine has 8 gigabytes of memory. How do you find the most frequent lines?
Answer: Split the lines into files by the hash of the line, so that all equal lines are in the same file and each file fits into memory. Count each file with a hash map, keep its top k, and combine the results with a heap. If an estimate is enough, a count-min sketch with a small heap needs only one pass.

## Scenario questions with full answers
Senior interviews often use longer questions with no single right answer. You get a situation, and you must choose, explain and defend. Here are five of them with answers at the level you should aim for. Cover the answer, think for a few minutes, and then compare.

### Scenario 1: a value at a point in time

"Build a store in which a key can be set at a time, and `get(key, time)` returns the value that was valid at this time."

**Clarify.** Do the times of a key arrive in rising order? Say yes. Are there many versions per key? Perhaps thousands.

**Answer.** A hash map from the key to a list of `(time, value)`. Because the times rise, a new version is appended in O(1), and the list is sorted without extra work. A read is a floor query: the last version that is not later than the wanted time. That is a binary search, O(log v) for v versions.

```python
from bisect import bisect_right
from collections import defaultdict


class TimeStore:
    def __init__(self):
        self._times = defaultdict(list)
        self._values = defaultdict(list)

    def set(self, key, value, time):
        self._times[key].append(time)
        self._values[key].append(value)

    def get(self, key, time):
        place = bisect_right(self._times.get(key, []), time)
        return self._values[key][place - 1] if place else None


prices = TimeStore()
prices.set("tea", 3, time=10)
prices.set("tea", 4, time=20)
print([prices.get("tea", time) for time in (5, 10, 15, 99)])
```

Output:
```text
[None, 3, 3, 4]
```

**Follow-up:** "What if the times arrive in any order?" Then an insert into the list is O(v). An ordered map per key, such as a `TreeMap` in Java, gives O(log v) for both.

### Scenario 2: limit the requests of each user

"Each user may send at most 100 requests in any 60 seconds. Decide for each request whether it is allowed."

**Answer.** The exact way is a queue of times per user. For each request, remove times older than 60 seconds from the front. If fewer than 100 are left, add the new time and allow it. Each time enters and leaves once, so it is O(1) amortized. The memory is up to 100 times per user.

```python
from collections import defaultdict, deque


class RateLimiter:
    def __init__(self, limit, seconds):
        self.limit, self.seconds = limit, seconds
        self.recent = defaultdict(deque)

    def allow(self, user, now):
        times = self.recent[user]
        while times and times[0] <= now - self.seconds:
            times.popleft()
        if len(times) >= self.limit:
            return False
        times.append(now)
        return True


limiter = RateLimiter(limit=2, seconds=60)
print([limiter.allow("ana", now) for now in (0, 10, 20, 60, 65, 70)])
```

Output:
```text
[True, True, False, True, False, True]
```

**Trade-off.** With ten million users this is a lot of memory. A **token bucket** needs only two numbers per user: the tokens left and the time of the last change. Tokens return at a steady rate, and each request takes one. It allows short bursts, and that is often wanted. Also mention that users who stay away must be removed, or the map grows for ever.

### Scenario 3: a live leaderboard

"Millions of players. Scores change all the time. Show the top 10, and show each player their own rank."

**Answer.** Two questions, two structures. A hash map from the player to the score finds the current score. An ordered structure with the key `(score, player)` that stores subtree sizes, such as a balanced tree or a skip list, gives the top 10 by walking from the end, and a rank in O(log n). A change of a score removes the old key and inserts the new one, both O(log n). The player id in the key makes equal scores different.

If the scores are whole numbers in a small range, such as 0 to 10,000, a Fenwick tree with the number of players per score gives the rank with a few additions, and it is much smaller. If the exact rank matters only for the best, tell the others "top 20 percent", which can be taken from counts per range.

A heap is the tempting wrong answer. It gives the top, but no rank, and it cannot change a score in the middle.

### Scenario 4: suggestions while typing

"A search box should offer the five most popular searches that begin with the typed text. There are ten million phrases. The answer must come within a few milliseconds."

**Answer.** A trie finds the node of the prefix quickly, but below a short prefix such as "a" there can be a million phrases. So do not collect them at query time. Store the top five **in each node** when you build the trie. A lookup is then O(m) for m typed letters. The build walks from the leaves upward and merges the lists of the children.

The popularity changes, but slowly. So build a new trie every hour or every day from the log, and replace the old one in a single step. Readers never see a half-built state. If memory is a problem, use a compressed trie, limit the length of the stored prefixes, or keep the phrases sorted and store the top five only for short prefixes, since long prefixes have few matches.

### Scenario 5: find near duplicates of a sum

"For each payment, find out whether another payment within the last ten minutes had an amount that differs by at most 5."

**Answer.** Keep the payments of the last ten minutes in a structure that is ordered by amount. For a new payment, ask for the ceiling of amount - 5, and check whether it is at most amount + 5. A queue in the order of arrival tells which payments leave the window, and they are deleted from the ordered structure. Each step is O(log w) for w payments in the window.

There is also an O(1) way with **buckets**. Put an amount into the bucket `amount // 6`. Two whole amounts in the same bucket differ by at most 5. If two payments in one bucket are both in the window, that is already a hit. Otherwise a match can only be in the two buckets beside it. So each bucket needs to hold only one amount, and three lookups in a hash map are enough. (If you report a hit and continue, let the newer payment replace the older one in its bucket, and when a payment leaves the window, clear its bucket only if it still holds that payment.)

### What good answers have in common

- They begin with the operations and the sizes, not with a structure.
- They name one alternative and say why it loses.
- They give the cost of each operation.
- They mention what goes wrong later: memory that grows, ties, threads, data that is out of date.

### Exercise

Answer this one yourself in writing, with the four points above: "A parking garage has 5,000 numbered places. A car should get the free place with the smallest number. Cars leave in any order."

### Solution

Operations: take the smallest free number (each arrival) and give a number back (each departure). There is no search for other numbers. A **min-heap** of free numbers does both in O(log n). With 5,000 places that is at most 13 steps. A sorted list would also work, but it moves items when a number returns. A hash set gives a number back in O(1), but it cannot find the smallest.

Later problems: a number must not be given back twice, or two cars get the same place. So keep a set of the taken places and check it. If several gates work at the same time, taking and returning need a lock. If only a few places are ever used, do not fill the heap with all 5,000 at the start: keep a counter for the next number that was never used, and a heap only for the returned ones. The smallest free place is the smaller of the two, and a returned number is always smaller than the counter.

### Key points

- Separate the operations of a scenario, and find a structure for each before you combine them.
- Floor queries on sorted times, queues for time windows and ordered maps for ranks cover many scenarios.
- Prepare expensive answers in advance, and replace the old version in one step.
- Name the alternative you did not choose, the costs, and what breaks as the system grows.

### Questions

Question: Design a store that returns the value of a key as it was at a given time.
Answer: Use a hash map from each key to its versions in the order of time. If the times rise, a list with append and binary search is enough: O(1) to write and O(log v) to read. The read looks for the last version whose time is not later than the wanted one. If times arrive out of order, use an ordered map per key.

Question: Why is a heap not enough for a leaderboard?
Answer: A heap only knows its top item. It cannot tell the rank of a given player, and it cannot find a player to change the score. A hash map plus an ordered tree or skip list with subtree sizes supports the top, the rank and updates in O(log n).

Question: How do you make suggestions fast when a short prefix matches a million phrases?
Answer: Do the work before the query. Store the best few suggestions in every node of the trie, so that a lookup only walks along the typed letters. Rebuild the trie regularly from new counts, and switch to the new version in one step.

Question: An exact sliding window limiter needs too much memory. What is the alternative, and what do you give up?
Answer: A token bucket stores two numbers per user, the tokens left and the time of the last change. It limits the average rate and allows short bursts, so a user can sometimes send more than the limit within one particular minute. Counters per time slot are another compact option, and they are also only approximately exact.
