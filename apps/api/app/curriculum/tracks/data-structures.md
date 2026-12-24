---
title: Data structures
group: foundations
summary: Know how common structures store data, what each operation costs and when to pick which one.
aliases: DSA, data structures and algorithms
---

# Basic

## Arrays give fast access by position
An array keeps its elements side by side in memory, all with the same size. The computer finds element number `i` with one calculation: start address plus `i` times the size. So reading any position takes constant time, written O(1), however long the array is. Putting an element at the front is slow, because every other element must move one place. That is O(n). A dynamic array, such as a Python list, also keeps some free space at the end, so adding there is usually fast. When the space is full, it takes a larger block and copies everything, which happens rarely enough that the average stays constant. Neighbors in memory are also fast to read in order.

```python
marks = [70, 85, 90]
print(marks[1])
marks.append(95)  # cheap: goes at the end
marks.insert(0, 60)  # expensive: every element moves
print(marks)
```

Output:
```text
85
[60, 70, 85, 90, 95]
```

Question: Why is reading the element at position 5,000 as fast as reading the first one, while inserting at the front is slow?
Answer: The address of any position comes from one calculation, so reading does not depend on the length. An insert at the front must move all existing elements by one place, so its cost grows with the length.

## Linked lists change links, not positions
A linked list is made of nodes. Each node holds a value and a link to the next node, and nodes can be anywhere in memory. If you already have the node before a place, you can insert or remove there by changing one or two links, and nothing else moves. The price is that there is no jump to position `i`: you must walk from the start, which is O(n). Each node also needs extra memory for its link, and walking through scattered memory is slower than through an array. In daily work an array is usually the better choice. Linked lists are useful inside other structures, such as a queue or a cache that must move items quickly.

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


head = Node("a", Node("c"))
head.next = Node("b", head.next)  # insert after the first node

node = head
while node:
    print(node.value)
    node = node.next
```

Output:
```text
a
b
c
```

Question: Inserting into the middle of a linked list is often called constant time. When is that not true?
Answer: Only the change of links is constant. If you do not have the node before the place yet, you must first walk to it, and that takes time that grows with the length of the list.

## Stacks and queues limit the order
A stack gives back the last item you put in first. This is called LIFO: last in, first out. It fits work that must be undone in reverse order, such as undo steps, brackets that must close, or function calls. A queue gives back the oldest item first: FIFO, first in, first out. It fits waiting lines, such as jobs or requests. Both allow very few operations, and that is their strength, because the reader knows at once how items move. In Python, use a list as a stack. For a queue use `deque`, because removing from the front of a list moves all other elements and gets slow.

```python
from collections import deque


def balanced(text):
    pairs = {")": "(", "]": "["}
    stack = []
    for char in text:
        if char in "([":
            stack.append(char)
        elif char in pairs:
            if not stack or stack.pop() != pairs[char]:
                return False
    return not stack


print(balanced("(a[b])"), balanced("(a[b)]"))

jobs = deque(["first", "second"])
print(jobs.popleft())
```

Output:
```text
True False
first
```

Question: Why does checking brackets need a stack and not a queue?
Answer: The bracket opened last must be closed first. A stack gives back the most recent open bracket, which is exactly the one that must match, while a queue would give the oldest.

## Hash tables find things by key
A hash table stores pairs of key and value. A hash function turns the key into a number, and that number selects a place in an array, called a bucket. To look up a key you calculate the number again and go straight there, without searching. So finding, adding and removing take constant time on average. This is the structure behind Python's `dict`, Java's `HashMap` and many others. Use it for counting, for removing duplicates and for quick lookups. Keys must not change while they are in the table, because a changed key would have a different hash and could not be found. A hash table does not keep keys sorted, so it is the wrong choice for "all keys between 10 and 20".

```python
def count_words(text):
    counts = {}
    for word in text.split():
        counts[word] = counts.get(word, 0) + 1
    return counts


print(count_words("red blue red green red"))
```

Output:
```text
{'red': 3, 'blue': 1, 'green': 1}
```

Question: You must often find all orders with a price between 10 and 20. Why is a hash table a poor choice?
Answer: A hash table puts keys in places that have nothing to do with their order, so you would have to look at every key. A sorted structure, such as a balanced tree or a sorted array, can go straight to the range.

# Intermediate

## Collisions and growing a hash table
Two different keys can land in the same bucket. This is a collision, and it is normal. One solution, chaining, keeps a small list in each bucket. Another, open addressing, looks for the next free place by a fixed rule. In both cases the table compares the real keys after using the hash. The fuller the table, the more collisions, so it grows when it passes a certain fill level and puts all entries into new buckets. That one step takes O(n), but it is rare. In the worst case all keys fall into one bucket, and a lookup becomes O(n). An attacker can try to cause this with chosen keys, so many languages mix a random value into the hash of strings.

```python
class BadKey:
    def __init__(self, name):
        self.name = name

    def __hash__(self):
        return 1  # every key goes to the same place

    def __eq__(self, other):
        BadKey.total += 1
        return self.name == other.name


BadKey.total = 0
table = {BadKey(n): n for n in range(100)}
print("comparisons to add 100 keys:", BadKey.total)
```

Output:
```text
comparisons to add 100 keys: 4950
```

Question: Hash table lookups are called constant time. What can make them slow?
Answer: Many keys in the same bucket, from a poor hash function, a table that is too full or keys chosen by an attacker. Then the table must compare many keys, up to all of them.

## Binary search trees keep order
In a binary search tree, each node has at most two children. Everything in the left part is smaller than the node, and everything in the right part is larger. To find a value you compare and go left or right, so each step removes one whole side. If the tree is balanced, a million values need about 20 steps. Reading left part, node, right part gives all values in sorted order, which a hash table cannot do. The trap is balance. If you insert values that are already sorted, each new node goes to the right, and the tree becomes a long line with O(n) search. Real libraries use trees that rebalance themselves, such as red-black trees.

```python
def insert(tree, value):
    if tree is None:
        return [value, None, None]
    side = 1 if value < tree[0] else 2
    tree[side] = insert(tree[side], value)
    return tree


def height(tree):
    return 0 if tree is None else 1 + max(height(tree[1]), height(tree[2]))


mixed = sorted_input = None
for v in [4, 2, 6, 1, 3, 5, 7]:
    mixed = insert(mixed, v)
for v in [1, 2, 3, 4, 5, 6, 7]:
    sorted_input = insert(sorted_input, v)
print("mixed order:", height(mixed), "sorted order:", height(sorted_input))
```

Output:
```text
mixed order: 3 sorted order: 7
```

Question: What happens to a simple binary search tree when you insert values that are already sorted?
Answer: Every value goes to the right of the last one, so the tree is a line and searching takes linear time. A tree that rebalances itself keeps the height small whatever the order.

## Heaps for the smallest item
A heap answers one question fast: which item is the smallest? In a min-heap, each parent is not larger than its children, so the smallest item is always at the top. Looking at it takes O(1), and adding or removing takes O(log n), because an item only moves along one path. The heap is not fully sorted, and finding any other item needs a full search. It is usually stored in a plain array: the children of position `i` are at `2i + 1` and `2i + 2`. Use it for priority queues, for scheduling, and for "the k largest of a million". For that last one, keep a min-heap with only k items and throw out the smallest each time.

```python
import heapq


def largest(numbers, k):
    heap = []
    for n in numbers:
        heapq.heappush(heap, n)
        if len(heap) > k:
            heapq.heappop(heap)  # drop the smallest of k + 1
    return sorted(heap, reverse=True)


print(largest([5, 1, 9, 3, 14, 7], 3))
```

Output:
```text
[14, 9, 7]
```

Question: To find the 10 largest of a million numbers, why keep a heap of 10 items instead of sorting everything?
Answer: The heap needs memory for only 10 items and each number costs at most a few steps, about n log 10 in total. Sorting costs n log n, needs all numbers at once and does work nobody asked for.

## Two ways to store a graph
A graph is a set of nodes and the edges between them, such as cities and roads or users and follows. An adjacency list stores, for each node, the nodes it is connected to. It needs memory for the nodes and edges that exist, and it gives you a node's neighbors at once. An adjacency matrix is a table with a cell for every pair of nodes. It answers "are A and B connected?" in one step, but it needs n times n cells even if most are empty. Most real graphs have few edges per node, so the list is the normal choice. Remember to store an edge in both directions when the graph has no direction. Forgetting one is a common bug.

```python
def build(edges):
    graph = {}
    for a, b in edges:
        graph.setdefault(a, []).append(b)
        graph.setdefault(b, []).append(a)
    return graph


graph = build([("A", "B"), ("A", "C"), ("C", "D")])
print(graph["A"], graph["D"])
```

Output:
```text
['B', 'C'] ['C']
```

Question: You store 100,000 users and each follows about 200 others. Why is a matrix a bad idea here?
Answer: The matrix needs 100,000 times 100,000 cells, ten billion, and almost all are empty. An adjacency list stores only the roughly 20 million follows that exist.

# Advanced

## B-trees and why databases use them
A binary tree makes one small comparison per step, and each step may jump to another place in memory. On disk that is very slow, because the system reads a whole block, often several kilobytes, even for one value. A B-tree puts hundreds of sorted keys in one node that fills such a block. With 300 children per node, three levels already reach 27 million entries, so a lookup reads very few blocks. In the common B+ tree form, all records are in the leaves and the leaves are linked, so a range is read by walking along them. The cost is in writing: a full node must be split, and random keys touch blocks all over the tree. That is why keys that grow in order are often faster to insert than random ones.

```python
from math import ceil, log

rows = 27_000_000
print("levels with 2 children:", ceil(log(rows, 2)))
print("levels with 300 children:", round(log(rows, 300)))
```

Output:
```text
levels with 2 children: 25
levels with 300 children: 3
```

Question: Both trees find a key with few comparisons. Why does a database index use a B-tree and not a binary tree?
Answer: The cost on disk is the number of blocks read, not the number of comparisons. A B-tree node fills a block and has hundreds of children, so the tree has only a few levels and a lookup needs only a few reads.

## Tries share prefixes
A trie, also called a prefix tree, stores words letter by letter. Each edge is a character, and words that begin the same way share the first part of the path. Finding a word takes as many steps as the word has letters, however many words are stored. The real strength is prefixes: go to the node for "car" and everything below begins with "car". That helps with search suggestions and with address rules in routers, where the longest matching prefix wins. The weak point is memory, because a node for each character with its own table is large. Compressed tries join chains with only one child. If you only need exact lookups, a hash set is simpler and usually faster.

```python
END = "*"


def add(trie, word):
    for char in word:
        trie = trie.setdefault(char, {})
    trie[END] = True


def starting_with(trie, prefix):
    for char in prefix:
        if char not in trie:
            return []
        trie = trie[char]
    found, todo = [], [(prefix, trie)]
    while todo:
        text, node = todo.pop()
        for char, child in node.items():
            if char == END:
                found.append(text)
            else:
                todo.append((text + char, child))
    return sorted(found)


words = {}
for w in ["car", "card", "care", "dog"]:
    add(words, w)
print(starting_with(words, "car"))
```

Output:
```text
['car', 'card', 'care']
```

Question: When is a trie a better choice than a hash set of words, and when is it not?
Answer: It is better when you ask about prefixes, such as suggestions while typing, because all matches are under one node. For exact lookups only, a hash set is simpler, uses less memory and is usually faster.

## An LRU cache from two structures
A cache with limited size must remove something when it is full. LRU removes the least recently used item. The task is to do both lookup and removal in constant time, and no single simple structure can. A hash table finds an item at once but does not know which one is oldest. A doubly linked list keeps the order of use and can move a node to the front in constant time, but it cannot find a node by key. Join them: the table maps each key to its node in the list. Reading also changes the order, so in a program with threads even a read needs a lock. LRU has a weakness: one long scan over rarely used data pushes out everything useful.

```python
from collections import OrderedDict


class LRU:
    def __init__(self, size):
        self.size = size
        self.items = OrderedDict()  # a hash table plus a linked list

    def get(self, key):
        if key not in self.items:
            return None
        self.items.move_to_end(key)
        return self.items[key]

    def put(self, key, value):
        self.items[key] = value
        self.items.move_to_end(key)
        if len(self.items) > self.size:
            self.items.popitem(last=False)


cache = LRU(2)
cache.put("a", 1)
cache.put("b", 2)
cache.get("a")
cache.put("c", 3)
print(cache.get("b"), cache.get("a"))
```

Output:
```text
None 1
```

Question: Why does an LRU cache need both a hash table and a doubly linked list?
Answer: The hash table finds an item by key in constant time. The list keeps the order of use, so an item can move to the front and the oldest can be removed in constant time. Each does what the other cannot.

## Union-find tracks connected groups
Union-find, or disjoint set, answers "are these two in the same group?" while groups are being joined. Each item points to a parent, and the item at the top is the name of the group. `find` follows the parents to the top. `union` makes one top point to the other. Two small ideas make it very fast. Path compression lets items point closer to the top after a search. Union by size puts the smaller group under the larger one. With both, an operation takes almost constant time on average. Use it to find a cycle while you add edges, or to build a minimum spanning tree. It cannot separate groups again, so it does not fit when connections are also removed.

```python
def make(items):
    parent = {i: i for i in items}
    size = {i: 1 for i in items}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        a, b = find(a), find(b)
        if a == b:
            return False  # already connected: a cycle
        if size[a] < size[b]:
            a, b = b, a
        parent[b] = a
        size[a] += size[b]
        return True

    return find, union


find, union = make("ABCD")
print(union("A", "B"), union("B", "C"), union("A", "C"))
print(find("A") == find("C"), find("A") == find("D"))
```

Output:
```text
True True False
True False
```

Question: While you add edges to a graph without direction, union-find says that both ends are already in one group. What does that mean?
Answer: There is already a path between the two nodes, so the new edge would close a cycle. When building a spanning tree, you skip that edge.
