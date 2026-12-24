---
title: Heaps, priority queues and tries
level: intermediate
---

## A binary heap from scratch
A hospital does not treat patients in the order of arrival. The most urgent one comes next. A **priority queue** is the abstract type for this: add an item with a priority, and take out the item with the smallest (or largest) one.

You could keep the items sorted, but then each insert into an array costs O(n). You could leave them unsorted, but then each removal has to search. A **binary heap** does both in O(log n), because it keeps only as much order as it needs.

### The two rules

A **min-heap** is a binary tree with two invariants.

1. **Shape**: the tree is complete. All levels are full, except perhaps the last, which is filled from the left.
2. **Order**: no parent is larger than its children.

```text
             2
           /   \
          5     3
         / \   / \
        9   6 8   4

in an array:  2  5  3  9  6  8  4
index         0  1  2  3  4  5  6
```

The smallest item is at the top. Nothing is said about brothers: 5 is left of 3, and that is fine. So a heap is **not** sorted. In a max-heap, the order is the other way round.

Because the tree is complete, it needs no links. Store it level by level in an array.

```text
children of i:  2 * i + 1  and  2 * i + 2
parent of i:    (i - 1) // 2
```

### Push: up

Put the new item at the end, so that the shape stays right. Then the order may be broken at one place. Swap the item with its parent as long as it is smaller. This is called **sift up**.

```text
push 1:  2 5 3 9 6 8 4 [1]    1 is at index 7, its parent is 9 at index 3
         2 5 3 1 6 8 4  9     parent is 5 at index 1
         2 1 3 5 6 8 4  9     parent is 2 at index 0
         1 2 3 5 6 8 4  9     done
```

### Pop: down

Take the top item. Move the **last** item to the top, which keeps the shape. Then let it sink: swap it with its **smaller** child as long as that child is smaller than the item. This is **sift down**. It must be the smaller child, or the swapped one would be a parent that is larger than its other child.

```python
class MinHeap:
    def __init__(self):
        self._items = []

    def __len__(self):
        return len(self._items)

    def peek(self):
        return self._items[0]

    def push(self, item):
        self._items.append(item)
        self._up(len(self._items) - 1)

    def pop(self):
        items = self._items
        items[0], items[-1] = items[-1], items[0]
        smallest = items.pop()
        self._down(0)
        return smallest

    def _up(self, place):
        items = self._items
        while place > 0:
            parent = (place - 1) // 2
            if items[parent] <= items[place]:
                break
            items[parent], items[place] = items[place], items[parent]
            place = parent

    def _down(self, place):
        items = self._items
        while True:
            smallest = place
            for child in (2 * place + 1, 2 * place + 2):
                if child < len(items) and items[child] < items[smallest]:
                    smallest = child
            if smallest == place:
                break
            items[smallest], items[place] = items[place], items[smallest]
            place = smallest


heap = MinHeap()
for number in (9, 5, 8, 2, 6, 3, 4):
    heap.push(number)
print(heap.peek(), heap._items)
print([heap.pop() for _ in range(len(heap))])
```

Output:
```text
2 [2, 5, 3, 9, 6, 8, 4]
[2, 3, 4, 5, 6, 8, 9]
```

`pop` swaps the first and the last item and removes the last, so nothing in the middle moves. When only one item is left, the swap does nothing, and `_down` stops at once. When the heap is empty, `items[0]` raises an `IndexError`, which is the right reaction.

### Costs

The tree is complete, so its height is always about log n. No input can ruin it, unlike a simple search tree.

| Operation | Cost |
|---|---|
| look at the smallest | O(1) |
| push, pop | O(log n) |
| build from n items at once | O(n), next lesson |
| find or delete any other item | O(n) to find it |
| largest item of a min-heap | O(n), it is one of the leaves |
| walk in sorted order | O(n log n), pop everything |

A push is even O(1) on average for random items, since most items stay near the bottom.

### Heap or search tree?

A balanced search tree also gives the smallest item in O(log n), and it can do more. So why use a heap? It is smaller, since it has no links. It lives in one array, which the cache likes. It is quicker to build. When all you need is the next smallest item, the heap wins. When you also need to find, delete or list items in order, use the tree.

> The word "heap" also names the part of memory in which a program creates objects. The two have nothing to do with each other.

### Exercise

Write `is_min_heap(items)`, which says whether an array satisfies the order rule. `[1, 4, 2, 9, 5]` is a heap, and `[1, 4, 2, 3]` is not.

### Solution

```python
def is_min_heap(items):
    return all(
        items[(child - 1) // 2] <= items[child]
        for child in range(1, len(items))
    )


print(is_min_heap([1, 4, 2, 9, 5]), is_min_heap([1, 4, 2, 3]))
```

Output:
```text
True False
```

Each item except the first has exactly one parent, so checking every child against its parent covers all links once. In the second array, 3 at index 3 has the parent 4 at index 1. The shape rule needs no check, because an array without gaps is always a complete tree.

### Key points

- A min-heap is a complete tree in which no parent is larger than its children.
- It lives in an array: children at 2i + 1 and 2i + 2, the parent at (i - 1) // 2.
- Push adds at the end and sifts up, and pop moves the last item to the top and sifts down.
- Push and pop are O(log n), looking at the smallest is O(1), and the array is not sorted.

### Questions

Question: Is the array of a min-heap sorted?
Answer: No. The only promise is that no parent is larger than its children. The first item is the smallest, and the second smallest is one of the two children, but the rest can be in many orders. A sorted array is a valid min-heap, but not the other way round.

Question: Why does pop move the last item to the top?
Answer: Removing the top leaves a hole. Moving the last item there keeps the tree complete with a single step. Then only the order can be wrong, and sifting that item down repairs it along one path in O(log n).

Question: When you sift down, why must you swap with the smaller child?
Answer: The child that moves up becomes the parent of the other child. If you moved the larger one up, it would be larger than its new child, and the order rule would be broken.

Question: Why can a heap be stored in an array without links, and a general binary tree not so well?
Answer: A heap is a complete tree, so there are no gaps, and the positions of children and parents follow from the index. A general tree would leave holes in the array. A tree like a line with n nodes would need up to 2^n places.

## Heapify, heap sort and priority queues in practice
You now know how a heap works inside. This lesson shows how to use one well: how to build it quickly, how to sort with it, and how to deal with problems that appear in real programs, such as equal priorities and priorities that change.

### Building a heap in linear time

Pushing n items one by one costs O(n log n) in the worst case. There is a better way, called **heapify**. Take the array as it is and sift items **down**, starting from the last parent and going back to the first.

```text
array 7 6 5 4 3 2 1        parents are at index 2, 1, 0

index 2: 5 sinks below 1   7 6 1 4 3 2 5
index 1: 6 sinks below 3   7 3 1 4 6 2 5
index 0: 7 sinks below 1   1 3 7 4 6 2 5
         and below 2       1 3 2 4 6 7 5
```

Why is this O(n) and not O(n log n)? Half of the items are leaves and do not move at all. A quarter can sink at most one level, an eighth at most two levels. The sum n/4 × 1 + n/8 × 2 + n/16 × 3 + ... stays below n. When you push one by one, it is the other way round: the many items at the bottom may have to climb the whole height.

### Heap sort

Build a **max-heap**. The largest item is at the top. Swap it with the last item of the heap, make the heap one shorter, and let the new top sink. Repeat until the heap is empty.

```python
def sink(items, place, end):
    while True:
        largest = place
        for child in (2 * place + 1, 2 * place + 2):
            if child < end and items[child] > items[largest]:
                largest = child
        if largest == place:
            return
        items[place], items[largest] = items[largest], items[place]
        place = largest


def heap_sort(items):
    for place in range(len(items) // 2 - 1, -1, -1):
        sink(items, place, len(items))
    for end in range(len(items) - 1, 0, -1):
        items[0], items[end] = items[end], items[0]
        sink(items, 0, end)


numbers = [7, 2, 9, 4, 1, 9]
heap_sort(numbers)
print(numbers)
```

Output:
```text
[1, 2, 4, 7, 9, 9]
```

Heap sort needs O(n log n) time in every case and O(1) extra space. Still, it is usually slower than quicksort in practice, because sinking jumps around in the array. It is also not **stable**: equal items may change their order.

### The heapq module

Python's `heapq` works on a normal list and always makes a **min-heap**.

```python
import heapq

waits = [7, 2, 9, 4]
heapq.heapify(waits)
heapq.heappush(waits, 1)
print(heapq.heappop(waits), waits[0], len(waits))
print(heapq.heappushpop(waits, 3), heapq.nsmallest(2, waits))

largest_first = [-n for n in (7, 2, 9)]
heapq.heapify(largest_first)
print(-heapq.heappop(largest_first))
```

Output:
```text
1 2 4
2 [3, 4]
9
```

For the largest first, store negative numbers. `heappushpop` pushes and then pops in one step, which is faster than two calls.

| Language | Class or module | Smallest or largest first |
|---|---|---|
| Python | `heapq` functions on a list | smallest |
| Java | `PriorityQueue` | smallest, or a `Comparator` of your choice |
| C++ | `std::priority_queue` | **largest**, use `std::greater` for the smallest |
| JavaScript | none in the language | write your own |
| Go | `container/heap` | your `Less` decides |

The C++ default surprises many people in interviews.

### Items with equal priority

A heap of pairs `(priority, task)` compares the tasks when two priorities are equal. If the tasks are objects without an order, Python raises an error, and only on the day when two priorities happen to be equal. Put a running number between them. It decides ties, and it also keeps the order of arrival.

```python
import heapq
from itertools import count

arrival = count()
queue = []
for priority, task in ((2, {"do": "report"}), (1, {"do": "alarm"}),
                       (2, {"do": "backup"})):
    heapq.heappush(queue, (priority, next(arrival), task))
while queue:
    priority, _, task = heapq.heappop(queue)
    print(priority, task["do"])
```

Output:
```text
1 alarm
2 report
2 backup
```

### Changing a priority or cancelling

A heap cannot find an item quickly, so it cannot change one quickly either. There are two solutions.

- **Lazy deletion.** Leave the old entry in the heap and push a new one. Remember, in a dictionary, which version is valid. When an old entry comes to the top, throw it away. This is simple and is what most programs do, for example in Dijkstra's shortest path algorithm.
- **Indexed heap.** Keep a map from each item to its place in the array, and update it with every swap. Then you can change a priority in O(log n). This needs more code and saves memory when there are many changes.

```python
import heapq

heap, current = [], {}


def schedule(name, minute):
    current[name] = minute
    heapq.heappush(heap, (minute, name))


def next_job():
    while heap:
        minute, name = heapq.heappop(heap)
        if current.get(name) == minute:
            del current[name]
            return minute, name
    return None


schedule("mail", 30)
schedule("backup", 20)
schedule("mail", 10)
print(next_job(), next_job(), next_job())
```

Output:
```text
(10, 'mail') (20, 'backup') None
```

The old entry `(30, 'mail')` was thrown away, because the dictionary no longer knew it. The heap may hold old entries for a while, so its size is the number of all calls, not of all jobs. If that becomes too much, build it again from the dictionary.

### Exercise

A machine can work on one job at a time. Each job has a length. To keep the average waiting time low, the shortest waiting job goes next. Jobs are given as `(arrival, length)`. Print the order of the lengths for `[(0, 5), (1, 3), (2, 1), (12, 2)]`.

### Solution

```python
import heapq


def shortest_first(jobs):
    jobs = sorted(jobs)
    waiting, order = [], []
    now = index = 0
    while index < len(jobs) or waiting:
        if not waiting:
            now = max(now, jobs[index][0])
        while index < len(jobs) and jobs[index][0] <= now:
            heapq.heappush(waiting, jobs[index][1])
            index += 1
        length = heapq.heappop(waiting)
        now += length
        order.append(length)
    return order


print(shortest_first([(0, 5), (1, 3), (2, 1), (12, 2)]))
```

Output:
```text
[5, 1, 3, 2]
```

At time 0 only the job of length 5 is known. When it is done, two jobs wait, and the shorter one goes first. When nothing waits, the clock jumps to the next arrival. The cost is O(n log n).

### Key points

- Heapify sifts down from the last parent to the first and costs O(n).
- Heap sort is O(n log n) in every case and works in place, but it is not stable.
- `heapq` is a min-heap, while the C++ `priority_queue` gives the largest first.
- Add a running number for ties, and use lazy deletion to change or cancel an entry.

### Questions

Question: Why does building a heap with heapify take O(n), while n pushes take O(n log n)?
Answer: Heapify sifts items down, and most items are near the bottom, where they can sink only a little. The total is a sum that stays below a constant times n. With pushes, the many items added on the last levels may climb up the whole height.

Question: How do you get a max-heap in Python?
Answer: Store the negative of each number and negate it again when you pop. For pairs, negate only the priority. Newer versions also have max-heap functions in heapq, but the negative form works everywhere.

Question: How do you change the priority of an item in a heap?
Answer: A plain heap has no fast search. Usually you push a second entry with the new priority, keep the valid priority in a map, and skip outdated entries when they come to the top. If memory matters, an indexed heap stores the position of each item and moves it up or down in O(log n).

Question: Why is heap sort seldom the default sort, although its worst case is O(n log n)?
Answer: It jumps between distant places in the array, so it uses the cache badly and is often slower than quicksort or merge sort in practice. It is also not stable. It is useful as a safety net when a quicksort degenerates, or when no extra memory is available.

## Top k, merging and running medians
Three families of problems call for a heap: "the k best", "the next smallest from several sources" and "the middle of a stream". Each has one idea that you should be able to explain in a sentence.

### The k largest items

Sorting everything costs O(n log n) and needs all data at once. You only want k items. Keep a **min-heap with k items**: the best k seen so far. Its top is the weakest of them. A new item only matters if it beats this weakest one.

It surprises people that you need a **min**-heap for the **largest** items. The top must be the item that leaves first, and that is the smallest of the chosen ones.

```text
k = 3, items 5 1 9 3 14 7

5, 1, 9        heap 1 5 9      full
3  beats 1     heap 3 5 9
14 beats 3     heap 5 9 14
7  beats 5     heap 7 9 14
```

```python
import heapq


def k_largest(items, k):
    if k <= 0:
        return []
    heap = []
    for item in items:
        if len(heap) < k:
            heapq.heappush(heap, item)
        elif item > heap[0]:
            heapq.heapreplace(heap, item)
    return sorted(heap, reverse=True)


print(k_largest(iter([5, 1, 9, 3, 14, 7]), 3))
print(heapq.nlargest(3, [5, 1, 9, 3, 14, 7]))
```

Output:
```text
[14, 9, 7]
[14, 9, 7]
```

The time is O(n log k) and the memory O(k). Because it reads one item at a time, it works on a file larger than memory, or on a stream that never ends. `heapreplace` pops first and then pushes.

| Method for the k-th largest | Time | Memory | When |
|---|---|---|---|
| sort | O(n log n) | O(n) | simple, small data |
| min-heap of size k | O(n log k) | O(k) | streams, small k |
| heapify all, pop k times | O(n + k log n) | O(n) | all data in memory |
| quickselect | O(n) on average, O(n²) worst | O(1) | one answer, may change the array |

**Quickselect** works like quicksort, but after splitting the array at a chosen value it continues only on the side that contains the wanted position.

### Merging k sorted lists

Problem: k log files are each sorted by time. Produce one sorted stream. The next line of the output must be the first line of one of the files. So keep the current first item of each list in a heap. Pop the smallest, and push the next one from the same list.

```python
import heapq


def merge_sorted(lists):
    heap = [(items[0], number, 0) for number, items in enumerate(lists) if items]
    heapq.heapify(heap)
    while heap:
        value, number, place = heapq.heappop(heap)
        yield value
        if place + 1 < len(lists[number]):
            following = lists[number][place + 1]
            heapq.heappush(heap, (following, number, place + 1))


print(list(merge_sorted([[1, 4, 9], [2, 4], [], [3]])))
```

Output:
```text
[1, 2, 3, 4, 4, 9]
```

The heap never holds more than k entries, so n items in total cost O(n log k). The list number in the tuple decides ties, so values that cannot be compared further cause no trouble. `heapq.merge` in the standard library does the same for any iterables. Databases and big-data tools sort files that do not fit into memory like this: sort pieces, write them to disk, and merge them.

The same frame solves "the smallest range that contains one number from each list" and "the k-th smallest value in a matrix with sorted rows".

### The median of a stream

The **median** is the middle value of sorted data, or the average of the two middle values. Numbers arrive one at a time, and after each one you must know the median. Inserting into a sorted list costs O(n) each time.

You do not need the full order. You only need to know what is at the middle. So keep two heaps:

- `low` is a **max**-heap with the smaller half.
- `high` is a **min**-heap with the larger half.

```text
low (max-heap)      high (min-heap)
 1  2  4      <=      6  8  9
       ^              ^
       the two tops are the middle:  (4 + 6) / 2 = 5
```

Two rules hold after each step: nothing in `low` is larger than anything in `high`, and `low` has as many items as `high` or one more.

```python
import heapq


class RunningMedian:
    def __init__(self):
        self._low = []
        self._high = []

    def add(self, number):
        moved = -heapq.heappushpop(self._low, -number)
        heapq.heappush(self._high, moved)
        if len(self._high) > len(self._low):
            heapq.heappush(self._low, -heapq.heappop(self._high))

    def median(self):
        if len(self._low) > len(self._high):
            return -self._low[0]
        return (-self._low[0] + self._high[0]) / 2


stream = RunningMedian()
for number in (6, 2, 9, 4):
    stream.add(number)
    print(number, "->", stream.median())
```

Output:
```text
6 -> 6
2 -> 4.0
9 -> 6
4 -> 5.0
```

`add` passes each number through `low` first, and the largest of `low` goes to `high`. So the first rule holds without any comparison in your code. Then the second rule is repaired by moving one item back if needed. Each `add` is O(log n), and `median` is O(1).

A common follow-up: "What if only the last 1,000 numbers count?" Then old numbers must leave. Heaps cannot delete from the middle, so use lazy deletion with counts, or a sorted list.

### Recognizing a heap problem

- "The k largest, smallest, nearest or most frequent": a heap of size k.
- "Always take the cheapest or earliest next": a heap as a priority queue.
- "How many rooms do we need?": sort meetings by start, and keep the end times of running meetings in a min-heap.
- If only one maximum over all data is asked, no heap is needed. One variable is enough.

### Exercise

Meetings are given as `(start, end)`. Return the smallest number of rooms. A room is free at the moment a meeting ends. For `[(9, 12), (10, 11), (11, 13), (12, 14)]` the answer is 2.

### Solution

```python
import heapq


def rooms_needed(meetings):
    ends = []
    for start, end in sorted(meetings):
        if ends and ends[0] <= start:
            heapq.heapreplace(ends, end)
        else:
            heapq.heappush(ends, end)
    return len(ends)


print(rooms_needed([(9, 12), (10, 11), (11, 13), (12, 14)]))
```

Output:
```text
2
```

The heap holds the end time of the last meeting in each room. If the earliest end is not later than the new start, that room is used again. Otherwise a new room is needed. Rooms are never removed, so the size at the end is the answer.

### Key points

- For the k largest, keep a min-heap of size k, whose top is the next item to leave: O(n log k).
- To merge k sorted lists, keep the first item of each in a heap: O(n log k).
- For a running median, keep the lower half in a max-heap and the upper half in a min-heap.
- Two heaps answer questions about the middle, but they cannot delete old items easily.

### Questions

Question: Why do you use a min-heap to find the k largest items?
Answer: The heap holds the best k items so far, and the one that must leave first is the smallest of them. In a min-heap that item is at the top, so comparing and replacing it is cheap. A new item that is not larger than the top can be ignored.

Question: You must find the 100 largest values in a file that does not fit into memory. How?
Answer: Read the file as a stream and keep a min-heap of 100 values. Each new value is compared with the top and replaces it if it is larger. That needs memory for 100 values and O(n log 100) time.

Question: How do you keep the median of a stream of numbers?
Answer: Use a max-heap for the smaller half and a min-heap for the larger half, with sizes that differ by at most one. The median is the top of the larger heap, or the average of both tops. Adding is O(log n), and reading the median is O(1).

Question: What is the cost of merging k sorted lists with n items in total, and why?
Answer: O(n log k). The heap holds at most one item from each list, so every push and pop costs O(log k), and each of the n items is pushed and popped once. Merging the lists one after another into a growing result can cost O(n × k).

## Tries for prefixes
You type "car" into a search box, and it offers "car", "card" and "care". A hash set cannot help here. It knows whether a complete word is present, but it scatters words that begin alike. A **trie** (usually said like "try"), also called a prefix tree, keeps them together.

In a trie, a word is a path from the root. Each link stands for one letter. Words with the same beginning share the first part of the path.

```text
words: car, card, care, cat, do

            (root)
            /    \
          c        d
          |        |
          a        o*
         / \
        r*  t*
       / \
      d*  e*            * marks the end of a word
```

The mark is necessary. "ca" is a path in this trie, but it is not a word.

### The code

```python
class TrieNode:
    __slots__ = ("children", "is_word")

    def __init__(self):
        self.children = {}
        self.is_word = False


class Trie:
    def __init__(self, words=()):
        self.root = TrieNode()
        for word in words:
            self.add(word)

    def add(self, word):
        node = self.root
        for letter in word:
            node = node.children.setdefault(letter, TrieNode())
        node.is_word = True

    def _walk(self, text):
        node = self.root
        for letter in text:
            node = node.children.get(letter)
            if node is None:
                return None
        return node

    def __contains__(self, word):
        node = self._walk(word)
        return node is not None and node.is_word

    def starting_with(self, prefix):
        node = self._walk(prefix)
        if node is not None:
            yield from self._words(node, prefix)

    def _words(self, node, text):
        if node.is_word:
            yield text
        for letter in sorted(node.children):
            yield from self._words(node.children[letter], text + letter)


trie = Trie(["cat", "car", "do", "care", "card"])
print("car" in trie, "ca" in trie)
print(list(trie.starting_with("car")))
print(list(trie.starting_with("x")))
```

Output:
```text
True False
['car', 'card', 'care']
[]
```

`_walk` serves both questions. The only difference between "is it a word" and "is it a prefix" is the check of the mark at the end.

### Costs

Let m be the length of the word.

| Operation | Trie | Hash set | Sorted array |
|---|---|---|---|
| find a word | O(m) | O(m) on average, for the hash | O(m log n) |
| add a word | O(m) | O(m) on average | O(n) |
| does any word start with this? | O(m) | O(n × m) | O(m log n) |
| list all words in order | walk | sort first | already sorted |
| memory | high | medium | low |

The time in a trie does not depend on how many words there are. The weak point is memory: each letter may need its own node with its own table. For lower-case English, an array of 26 links per node is faster than a dictionary, but most links stay empty.

A **compressed trie**, also called a radix tree, joins chains of nodes with a single child into one link that holds several letters. It is much smaller. Routers and web frameworks use this form for addresses. To delete a word, remove the mark, and then remove nodes from the bottom as long as they have no children and no mark.

> Notice the third column. For a fixed list of words, a sorted array with binary search also finds all words with a prefix, because they are neighbors. It needs far less memory. Say this in an interview when the word list does not change.

### Search with wildcards

Problem: a dot stands for any letter, so "c.r" matches "car". At a dot, try all children. This is where a trie beats a hash set clearly, since it leaves a path as soon as it fails.

```python
END = "$"


def build(words):
    root = {}
    for word in words:
        node = root
        for letter in word:
            node = node.setdefault(letter, {})
        node[END] = True
    return root


def matches(node, pattern, place=0):
    if place == len(pattern):
        return END in node
    letter = pattern[place]
    if letter != ".":
        return letter in node and matches(node[letter], pattern, place + 1)
    return any(
        matches(child, pattern, place + 1)
        for key, child in node.items() if key != END
    )


words = build(["car", "dog", "dig"])
print(matches(words, "d.g"), matches(words, "ca."), matches(words, "c.g"))
print(matches(words, "ca"))
```

Output:
```text
True True False
False
```

This version uses plain dictionaries as nodes. It is short enough for an interview. The key `"$"` marks the end of a word and must not appear as a letter.

### Words on a board

A classic hard question: given a board of letters and a list of words, find all words that can be formed by moving between neighbors. Searching the board once for each word repeats work. Put all words into a trie, and walk over the board and the trie **at the same time**. As soon as the trie has no link for the next letter, stop. One walk then checks all words.

### The longest matching prefix

Routers decide where to send a packet by the longest known prefix of its address. With a trie, walk down along the address and remember the last mark you passed.

### Bits as letters

A number is a word of bits, so a trie can store numbers too. The well-known task is: find two numbers in an array with the largest exclusive or (XOR). Put all numbers into a trie, from the highest bit to the lowest. For each number, walk down and choose the opposite bit whenever it exists. This takes O(n × bits) instead of O(n²).

### Exercise

Replace each word in a sentence by the shortest root that it starts with. With the roots `["cat", "bat", "rat"]`, the sentence "the cattle was rattled by the battery" becomes "the cat was rat by the bat". Use a trie of dictionaries.

### Solution

```python
END = "$"


def shorten(sentence, roots):
    trie = {}
    for root in roots:
        node = trie
        for letter in root:
            node = node.setdefault(letter, {})
        node[END] = root

    def replace(word):
        node = trie
        for letter in word:
            if END in node:
                break
            if letter not in node:
                return word
            node = node[letter]
        return node.get(END, word)

    return " ".join(replace(word) for word in sentence.split())


print(shorten("the cattle was rattled by the battery", ["cat", "bat", "rat"]))
```

Output:
```text
the cat was rat by the bat
```

The end mark stores the root itself, so nothing has to be collected on the way. The walk stops at the first mark, and that gives the shortest root.

### Key points

- A trie stores a word as a path, and words with the same beginning share it.
- Finding a word or a prefix costs O(m) for m letters, whatever the number of words.
- Mark the ends of words, since not every path is a word.
- It costs a lot of memory. For a fixed list, a sorted array with binary search also finds prefixes.

### Questions

Question: When is a trie better than a hash set of words?
Answer: When you ask about prefixes: suggestions while typing, the longest matching prefix, or patterns with wildcards. A hash set can only answer for complete words. For exact lookups the hash set is simpler and needs less memory.

Question: What is the cost of a lookup in a trie with a million words?
Answer: O(m), where m is the length of the word you look for. The number of stored words does not matter, because each letter follows one link. The memory does grow with the total number of letters that are not shared.

Question: How would you reduce the memory of a trie?
Answer: Join chains of nodes with a single child into one link with several letters, which gives a radix tree. Use compact child tables instead of a full array of links per node. If the words do not change, a sorted array with binary search may be enough.

Question: Why does a trie help when you search many words on a letter board?
Answer: You walk over the board once per starting cell and follow the trie at the same time. All words with the same beginning are checked together, and a path that is no prefix of any word is left at once. Searching for each word separately would repeat the shared beginnings.
