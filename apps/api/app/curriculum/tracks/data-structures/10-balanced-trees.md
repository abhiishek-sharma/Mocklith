---
title: Balanced trees and skip lists
level: advanced
---

## AVL trees and rotations
A simple binary search tree becomes a line when the keys arrive in order. An **AVL tree** repairs itself after each change, so its height always stays close to log n. It is a binary search tree with one more invariant: **at every node, the heights of the two subtrees differ by at most 1.**

The difference, left height minus right height, is called the **balance**. Allowed values are -1, 0 and 1.

### Rotations

The tool for every repair is a **rotation**. It changes the shape without breaking the order.

```text
        y                         x
       / \     rotate right      / \
      x   C    ------------>    A   y
     / \       <------------       / \
    A   B      rotate left        B   C

inorder on both sides:  A x B y C
```

Look at B. Its keys are larger than x and smaller than y. Left of y or right of x, both places are right. Only two links change, so a rotation is O(1).

### The four cases

An insert or a delete changes a height by at most 1, so the balance can become 2 or -2. Let z be the lowest node that is out of balance.

| Case | Where is the extra height? | Repair |
|---|---|---|
| left left | left child, on its left side | rotate z right |
| right right | right child, on its right side | rotate z left |
| left right | left child, on its right side | rotate the child left, then z right |
| right left | right child, on its left side | rotate the child right, then z left |

The last two need two steps, because the heavy part is in the middle. A single rotation would only move it to the other side.

```text
left right:      30            30            20
                /             /             /  \
              10     -->    20      -->   10    30
                \          /
                 20      10
```

### The code

```python
class Node:
    def __init__(self, key):
        self.key, self.left, self.right, self.height = key, None, None, 1


def height(node):
    return node.height if node else 0


def update(node):
    node.height = 1 + max(height(node.left), height(node.right))
    return node


def rotate_right(y):
    x = y.left
    y.left, x.right = x.right, y
    update(y)
    return update(x)


def rotate_left(x):
    y = x.right
    x.right, y.left = y.left, x
    update(x)
    return update(y)


def rebalance(node):
    update(node)
    balance = height(node.left) - height(node.right)
    if balance > 1:
        if height(node.left.left) < height(node.left.right):
            node.left = rotate_left(node.left)
        return rotate_right(node)
    if balance < -1:
        if height(node.right.right) < height(node.right.left):
            node.right = rotate_right(node.right)
        return rotate_left(node)
    return node


def insert(node, key):
    if node is None:
        return Node(key)
    if key < node.key:
        node.left = insert(node.left, key)
    elif key > node.key:
        node.right = insert(node.right, key)
    return rebalance(node)


def levels(root):
    row = [root]
    while row:
        print([node.key for node in row])
        row = [c for node in row for c in (node.left, node.right) if c]


root = None
for key in range(1, 8):
    root = insert(root, key)
levels(root)
for key in range(8, 1001):
    root = insert(root, key)
print(root.height)
```

Output:
```text
[4]
[2, 6]
[1, 3, 5, 7]
10
```

The keys arrived in sorted order, the worst input for a simple tree. The AVL tree is perfect for seven keys, and 1,000 keys need 10 levels. The simple tree would need 1,000.

In `rotate_right`, `y` must be updated before `x`, because `y` is now below `x`, and the height of `x` depends on it. Python evaluates the right side of the tuple assignment first, so no link is lost.

`rebalance` runs at every node on the way back from the recursion. After an **insert**, one repair (a single or a double rotation) restores the old height, so nothing above needs a repair. After a **delete**, the subtree can become lower, and repairs may be needed at every level up to the root. The function above handles both, so a delete is the normal BST delete with `return rebalance(node)` at the end.

### How high can it get?

Ask the reverse question: how few nodes can an AVL tree with h levels have? Its root needs one subtree with h - 1 levels, and the other may have h - 2. So N(h) = 1 + N(h - 1) + N(h - 2). This grows like the Fibonacci numbers, so exponentially. The result is a height of at most about 1.44 × log2(n). For a million keys, that is 28 steps in the very worst case, and close to 20 in general.

### Costs

| Operation | Cost |
|---|---|
| search, insert, delete | O(log n), always |
| rotations per insert | at most 2 |
| rotations per delete | up to O(log n) |
| extra memory | a height or a balance per node |

AVL trees are balanced more strictly than red-black trees, the subject of the next lesson. So searches are a little faster, and changes cost a little more. They fit data that is read much more often than it is changed.

> In an interview you will rarely be asked to write a whole AVL tree. Being able to draw a rotation, to name the four cases and to explain why the height is logarithmic is what counts.

### Exercise

Insert 30, 10, 20 and then 5, 4 into an empty AVL tree. Draw the tree after each repair, and name the case.

### Solution

30, 10, 20 is the case left right at node 30. Rotate 10 left, then 30 right:

```text
    20
   /  \
 10    30
```

After 5, the balance at 10 is 1 and at 20 is 1, so nothing happens. After 4, node 10 has a left side with two levels and an empty right side, so its balance is 2. The extra height is on the left of the left child: the case left left. Rotate 10 right:

```text
      20
     /  \
    5    30
   / \
  4   10
```

The repair starts at the **lowest** node out of balance. Node 20 also had the balance 2 for a moment, but after the rotation below it, its left side has two levels again, and it needs no repair of its own.

### Key points

- An AVL tree keeps the heights of both subtrees of every node within 1.
- A rotation changes the shape in O(1) and keeps the sorted order.
- Two cases need one rotation, and the two "zigzag" cases need two.
- The height is at most about 1.44 log2(n), so all operations are O(log n).

### Questions

Question: What is a rotation, and why does it keep the search tree valid?
Answer: It makes a child the parent of its former parent and moves one middle subtree to the other node. That subtree holds keys between the two nodes, so it fits on both sides. The inorder sequence is the same before and after.

Question: Why does the left right case need two rotations?
Answer: The extra height is in the inner subtree. A single rotation at the top would move this subtree to the other side with the same height, and the tree would be out of balance the other way. The first rotation moves the height to the outside, and the second repairs it.

Question: Why is the height of an AVL tree logarithmic?
Answer: The smallest AVL tree with h levels consists of a root and the smallest trees with h - 1 and h - 2 levels. This count grows like the Fibonacci numbers, so exponentially in h. So n nodes allow only O(log n) levels, at most about 1.44 log2(n).

Question: AVL or red-black tree for a table that is read all the time and changed rarely?
Answer: AVL is a reasonable choice, because its stricter balance gives slightly shorter search paths. For many inserts and deletes, a red-black tree needs less repair work. In practice I would use the ordered map of the standard library, and measure before I replace it.

## Red-black trees
Most standard libraries build their ordered maps on **red-black trees**: Java's `TreeMap`, and the common versions of C++ `std::map`. A red-black tree is less strict than an AVL tree. It accepts a slightly larger height, and in return it needs few rotations when data changes.

### The rules

Each node is red or black. An empty place counts as black.

1. The root is black.
2. A red node has no red child.
3. Every path from a node down to an empty place passes the same number of black nodes. This number is the **black height**.

```text
              20 B
            /      \
        10 R        30 B
       /    \           \
    5 B      15 B        40 R

black nodes on each way down from the root: 2
```

### Why this keeps the tree low

Let b be the number of black nodes on each way down. The shortest possible way has only black nodes, so b nodes. The longest possible way alternates black and red, because of rule 2, so at most 2b nodes. So no way is more than **twice** as long as another. From this follows a height of at most 2 log2(n + 1). For a million keys, that is at most 40.

You can read the colors as a trick to store balance information in one bit per node, instead of a height.

### Insert

Insert the new key as in any search tree, and color it **red**. A red node does not change any black height, so rule 3 stays true. Only rule 2 can break, if its parent is red too. Then the grandparent is black, and there are two situations.

- **The uncle is red.** Color the parent and the uncle black and the grandparent red. The black heights stay equal. The grandparent may now have a red parent, so continue the check two levels higher.
- **The uncle is black or missing.** One or two rotations, as in the AVL cases, and a change of colors. After that you are done.

At the end, color the root black.

```text
uncle red:            G black                  G red
                     /       \                /     \
                 P red      U red   -->   P black   U black
                 /                        /
             new red                  new red

uncle black:          G black                 P black
                     /       \               /       \
                 P red      U black  -->  new red    G red
                 /                                       \
             new red                                      U black
```

### A short version in code

There is an elegant way to write the insert. All four arrangements of "black grandparent, red child, red grandchild" are turned into the same result: a red node with two black children. This version always rotates and does not look at the uncle, but it follows the same rules. Trees are tuples `(color, left, key, right)`, and each insert returns a new tree.

In a `match` statement, a plain name such as `a` or `x` catches whatever stands at that place. The colors are written as texts, `"R"` and `"B"`, so they are compared instead. The program also checks the rules after every insert.

```python
def balance(tree):
    match tree:
        case (("B", ("R", ("R", a, x, b), y, c), z, d)
              | ("B", ("R", a, x, ("R", b, y, c)), z, d)
              | ("B", a, x, ("R", ("R", b, y, c), z, d))
              | ("B", a, x, ("R", b, y, ("R", c, z, d)))):
            return ("R", ("B", a, x, b), y, ("B", c, z, d))
    return tree


def insert(tree, key):
    def add(node):
        if node is None:
            return ("R", None, key, None)
        color, left, here, right = node
        if key < here:
            return balance((color, add(left), here, right))
        if key > here:
            return balance((color, left, here, add(right)))
        return node

    return ("B", *add(tree)[1:])


def check(tree):
    """Black height, after checking rules 2 and 3."""
    if tree is None:
        return 1
    color, left, _, right = tree
    if color == "R":
        assert all(c is None or c[0] == "B" for c in (left, right))
    black = check(left)
    assert black == check(right)
    return black + (color == "B")


def height(tree):
    return 0 if tree is None else 1 + max(height(tree[1]), height(tree[3]))


tree = None
for key in range(1, 1001):
    tree = insert(tree, key)
    check(tree)
print("height", height(tree), "black height", check(tree))
```

Output:
```text
height 15 black height 10
```

Sorted input is the hard case, and 1,000 keys still give only 15 levels. The limit is 2 × log2(1001), just under 20. The function `check` also counts the empty place at the end as black.

### Delete

A delete is harder. Removing a red node breaks nothing. Removing a black node makes one way shorter by one black node. The repair looks at the **brother** of the place: it recolors, or it rotates to borrow a black node from the brother's side. At most three rotations are needed, and recoloring may move up to the root. Interviewers hardly ever ask for this code. Know that it exists, why it is harder, and that it is O(log n).

### AVL and red-black compared

| Point | AVL | Red-black |
|---|---|---|
| height at most | about 1.44 log2(n) | about 2 log2(n) |
| extra data per node | height or balance | one bit |
| rotations per insert | at most 2 | at most 2 |
| rotations per delete | up to O(log n) | at most 3 |
| strong side | many reads | many changes |

### Exercise

Write down why a new node is colored red and not black. Then say which rule can break, and in which situation the repair has to continue further up.

### Solution

A black node would make every path through it one black node longer than the other paths. That breaks rule 3, which concerns the whole tree and is hard to repair. A red node leaves all black heights as they are. Only rule 2 can break, and only between the new node and its parent, which is a local problem. If the uncle is red, parent and uncle become black and the grandparent becomes red. The grandparent may now stand under a red node, so the same check is needed there. If the uncle is black, a rotation finishes the repair.

### Key points

- No red node has a red child, and every way down has the same number of black nodes.
- So the longest way is at most twice the shortest, and the height is at most 2 log2(n + 1).
- New nodes are red, because that can only break a local rule.
- Red-black trees need few rotations, so standard libraries use them for ordered maps.

### Questions

Question: What are the rules of a red-black tree, and what do they guarantee?
Answer: The root is black, a red node has no red child, and all paths from a node down to the empty places have the same number of black nodes. So the longest path is at most twice as long as the shortest. The height is O(log n), and so are search, insert and delete.

Question: Why is a new node inserted as red?
Answer: Red does not change the number of black nodes on any path, so the global rule stays true. The only possible problem is a red parent, which is repaired locally by recoloring or by rotations.

Question: Why do many libraries prefer red-black trees to AVL trees?
Answer: Their weaker balance needs a constant number of rotations for an insert and a delete, while an AVL delete may rotate at every level. The search paths are a little longer, but the overall speed is good for mixed work. The color needs only one bit.

Question: Java's HashMap also contains red-black trees. What for?
Answer: When too many entries collide in one bucket, the bucket changes from a linked list to a tree. A lookup in such a bucket then takes O(log n) instead of O(n), if the keys can be compared. This limits the damage from bad hash functions and from attacks.

## B-trees and B+ trees
Balanced binary trees are good in main memory. On a disk they are bad. A disk or an SSD is read in **blocks** (pages) of several kilobytes, and one read takes far longer than thousands of comparisons in the processor. A binary tree with a billion keys has about 30 levels. If each step reads another block, that is 30 slow reads to use 30 tiny keys.

A **B-tree** puts many sorted keys into one node, so that a node fills a block. A node with 300 keys has 301 children. The tree becomes very flat.

```text
                    [ 30 | 60 ]
                  /      |      \
        [10 | 20]    [40 | 50]    [70 | 80 | 90]
```

Between two keys there is one child, with all keys that lie between them. To search, find the right gap in the node (by binary search) and go to that child.

### The invariants

A B-tree has a minimum degree t.

1. Each node except the root has at least t - 1 keys and at most 2t - 1 keys.
2. A node with k keys has k + 1 children, or none if it is a leaf.
3. **All leaves are on the same level.**

So each node is at least half full, and the tree is always perfectly balanced in depth.

| Children per node | Levels for a billion keys |
|---|---|
| 2 | 30 |
| 100 | 5 |
| 500 | 4 |

The top levels stay in memory, so a lookup often needs only one or two reads from the disk.

### Insert: split and push up

A B-tree does not grow downward. It grows at the **top**. A new key always goes into a leaf. If the leaf is full, it is split in two, and its middle key moves up into the parent. If the parent is full, it splits too. If the root splits, a new root is made, and only then does the tree get one level higher.

```text
at most 3 keys per node (t = 2); insert 25

        [ 40 ]                            [ 20 | 40 ]
       /      \              -->         /     |     \
 [10|20|30]  [50|60]                  [10]  [25|30]  [50|60]

the full leaf 10 20 30 splits, 20 moves up, 25 goes to the right half
```

The simplest code splits every **full** node that it meets on the way down. Then the parent always has room for the middle key, and no way back is needed.

```python
from bisect import bisect_left, insort


class Page:
    def __init__(self, keys=(), children=()):
        self.keys = list(keys)
        self.children = list(children)


class BTree:
    def __init__(self, degree):
        self.t = degree
        self.root = Page()

    def _split(self, parent, index):
        full, t = parent.children[index], self.t
        right = Page(full.keys[t:], full.children[t:])
        parent.keys.insert(index, full.keys[t - 1])
        parent.children.insert(index + 1, right)
        full.keys, full.children = full.keys[:t - 1], full.children[:t]

    def insert(self, key):
        most = 2 * self.t - 1
        if len(self.root.keys) == most:
            self.root = Page([], [self.root])
            self._split(self.root, 0)
        page = self.root
        while page.children:
            index = bisect_left(page.keys, key)
            if len(page.children[index].keys) == most:
                self._split(page, index)
                index += key > page.keys[index]
            page = page.children[index]
        insort(page.keys, key)

    def pages_read(self, key):
        page, reads = self.root, 1
        while True:
            index = bisect_left(page.keys, key)
            if index < len(page.keys) and page.keys[index] == key:
                return reads
            if not page.children:
                return None
            page, reads = page.children[index], reads + 1


tree = BTree(degree=2)
for key in (10, 20, 30, 40, 50, 60, 25):
    tree.insert(key)
print(tree.root.keys, [page.keys for page in tree.root.children])

big = BTree(degree=50)
for key in range(100_000):
    big.insert(key)
print(big.pages_read(0), big.pages_read(99_999), big.pages_read(-1))
```

Output:
```text
[20, 40] [[10], [25, 30], [50, 60]]
3 3 None
```

With up to 99 keys per page, 100,000 keys fit into three levels.

### Delete

If a node would fall below t - 1 keys, it **borrows** a key from a neighbor through the parent. If the neighbor has none to spare, the two are **merged** with the key between them. A merge can continue up to the root, and then the tree loses a level. Many databases are more relaxed and only merge pages that are nearly empty.

### B+ trees

Databases and file systems mostly use a variant, the **B+ tree**. The difference is where the data is.

- Inner nodes hold only keys, as signposts. All records, or pointers to them, are in the **leaves**.
- The leaves are linked to each other.

```text
                 [ 30 | 60 ]
               /      |      \
     [10 20] --> [30 40 50] --> [60 70 80]
```

Inner nodes without records hold more keys, so the tree is even flatter. And a range query is simple: find the first leaf, then follow the links from leaf to leaf. That is why `ORDER BY` and `BETWEEN` on an indexed column are fast.

### Consequences for database users

- **Keys in rising order** are always added to the last leaf, so the pages fill up neatly. Random keys, such as random UUIDs, touch pages all over the tree and cause more splits and more disk work.
- **Long keys** mean fewer keys per page and a higher tree.
- An index on `(country, city)` is sorted by country first. It helps for `country = 'IN'`, and for both together, but not for the city alone.
- Each index makes writes slower, because every insert must also change the tree.

Write-heavy stores often use another structure, the **LSM tree**. It collects changes in a sorted structure in memory, writes them to disk as sorted files, and merges these files in the background. Writes are fast, and reads may have to look into several files. Bloom filters, a later lesson, help with that.

### Exercise

A table has 200 million rows. Each index page has room for 400 children, and on average pages are about two thirds full. How many levels does the B+ tree have? How many disk reads does a lookup of one key need if the top two levels are in memory?

### Solution

```python
rows, children = 200_000_000, 400 * 2 // 3
reach, levels = 1, 0
while reach < rows:
    reach *= children
    levels += 1
    print(levels, reach)
```

Output:
```text
1 266
2 70756
3 18821096
4 5006411536
```

Four levels are enough, and two of them are in memory, so the lookup reads two index pages, and perhaps one more page for the row itself. A binary tree would need 28 levels.

### Key points

- On a disk, the number of blocks read decides the speed, not the number of comparisons.
- A B-tree node holds many keys, all leaves are on the same level, and the tree grows by splits that push a key up.
- In a B+ tree, all records are in linked leaves, which makes range scans fast.
- Rising keys fill pages well, and random keys cause many splits.

### Questions

Question: Why do databases use B-trees and not binary search trees for their indexes?
Answer: Data is read from disk in blocks, and each read is slow compared with comparisons in memory. A B-tree node fills a block and has hundreds of children, so even billions of keys need only four or five levels. A binary tree would need about 30 steps, and each could be a separate read.

Question: What is the difference between a B-tree and a B+ tree?
Answer: A B-tree stores records in all nodes. A B+ tree stores only keys in the inner nodes and all records in the leaves, which are linked. So the inner nodes hold more keys, the tree is flatter, and a range scan just follows the leaves.

Question: How does a B-tree stay balanced?
Answer: New keys go into leaves. A full node splits in two and passes its middle key to its parent, and this can continue up to the root. The height grows only when the root splits, so all leaves always stay on the same level.

Question: Inserts into a table got slower after the primary key changed from a growing number to a random UUID. Why?
Answer: Growing keys always go to the last page, which is in memory. Random keys land anywhere in the index, so many different pages must be read, changed and written, and they split more often. Keys that begin with a time stamp avoid most of this.

## Skip lists
Balanced trees need rotations and careful code. A **skip list** reaches O(log n) on average with a much simpler idea: a sorted linked list with fast lanes, built with the help of chance.

A sorted linked list is slow to search, because you must walk through every node. Now add a second list above it that contains only some of the nodes, and a third above that with even fewer. Search on the highest lane first. When the next node there is too large, go down one lane.

```text
lane 3   head -------------------> 30 ----------------------> end
lane 2   head -------> 12 -------> 30 -------> 51 ----------> end
lane 1   head -> 7 --> 12 -> 19 -> 30 -> 42 -> 51 -> 60 ----> end

search 42:  lane 3: 30, then the end is next, so go down
            lane 2: 51 is too large, so go down
            lane 1: 42 found
```

### Chance instead of rules

If every second node were in lane 2 and every fourth in lane 3, a search would be a binary search. But after an insert this exact pattern would be broken, and repairing it would cost O(n). So the skip list does not try. Each new node throws a coin: with a chance of one half it goes up one lane, and again with one half to the next, and so on. On average half of the nodes reach lane 2, a quarter lane 3, an eighth lane 4. That is close enough to the pattern.

The keys do not matter for this, only the coin. So sorted input does no harm. No user can choose keys that ruin the structure, as long as they cannot predict the coin.

### The code

Each node has a list of `next` links, one for each lane it is in. The helper `_before` finds, in each lane, the last node before the key. These are exactly the nodes whose links change in an insert or a delete.

```python
import random


class Node:
    def __init__(self, key, lanes):
        self.key = key
        self.next = [None] * lanes


class SkipList:
    LANES = 16

    def __init__(self, seed=1):
        self._head = Node(None, self.LANES)
        self._random = random.Random(seed)

    def _before(self, key):
        node, before = self._head, [None] * self.LANES
        for lane in range(self.LANES - 1, -1, -1):
            while node.next[lane] and node.next[lane].key < key:
                node = node.next[lane]
            before[lane] = node
        return before

    def __contains__(self, key):
        node = self._before(key)[0].next[0]
        return node is not None and node.key == key

    def add(self, key):
        before = self._before(key)
        after = before[0].next[0]
        if after and after.key == key:
            return
        lanes = 1
        while lanes < self.LANES and self._random.random() < 0.5:
            lanes += 1
        node = Node(key, lanes)
        for lane in range(lanes):
            node.next[lane] = before[lane].next[lane]
            before[lane].next[lane] = node

    def remove(self, key):
        before = self._before(key)
        node = before[0].next[0]
        if node is None or node.key != key:
            raise KeyError(key)
        for lane in range(len(node.next)):
            before[lane].next[lane] = node.next[lane]

    def from_key(self, key):
        node = self._before(key)[0].next[0]
        while node:
            yield node.key
            node = node.next[0]


scores = SkipList()
for number in (30, 7, 51, 12, 60, 42, 19):
    scores.add(number)
scores.remove(30)
print(42 in scores, 30 in scores)
print(list(scores.from_key(15)))
```

Output:
```text
True False
[19, 42, 51, 60]
```

An insert is just the insert into a linked list, repeated for each lane. There are no rotations, and nothing else in the structure changes. The lowest lane contains everything in sorted order, so a range query walks along it.

### Costs

| Operation | Expected | Worst case |
|---|---|---|
| search, insert, delete | O(log n) | O(n), extremely unlikely |
| range with m results | O(log n + m) | O(n) |
| memory | O(n), about 2 links per node | O(n log n) |

"Expected" refers to the coin throws and not to the input. Why log n? Look at the search path backwards, from the found node up to the head. At each node, there is a chance of one half that the path goes up a lane, so on average two steps per lane are needed, and there are about log2(n) lanes in use.

The average of 2 links comes from 1 + 1/2 + 1/4 + ... With a chance of one quarter instead of one half, a node has only about 1.33 links, and searches are nearly as fast. Many implementations choose that.

### Where they are used

- **Redis** keeps its sorted sets in a skip list plus a hash table. The hash table finds the score of a member, and the skip list gives ranges and ranks. For the rank, each link also stores how many nodes it jumps over.
- **Java** has `ConcurrentSkipListMap`, an ordered map for many threads.
- Storage engines based on LSM trees often keep their table in memory as a skip list.

The reason why they fit many threads: an insert changes only a few links near one place. A rotation in a tree can change nodes near the root, which all threads need. So trees need larger locks, while a skip list can be built with very small ones, or with none.

### Skip list or balanced tree?

Choose a tree when you need a guaranteed worst case, or when your library has one ready. Choose a skip list when you write the structure yourself, when many threads change it, or when you need long range scans. Neither of them is friendly to the cache, since both follow links. For data that rarely changes, a sorted array beats both.

> If an outsider could learn the random numbers, they could delete all high nodes and leave only a slow list. Do not use a fixed seed in production. The example uses one only to make the result repeatable.

### Exercise

A skip list has 1,000,000 keys and a chance of one half per lane. How many lanes hold more than about one key, and how many steps does a search need on average? Would a limit of 16 lanes be a problem?

### Solution

Lane k holds about 1,000,000 / 2^(k - 1) keys. Lane 20 holds about 2 and lane 21 about 1, so about 20 lanes are useful. With about two steps per lane, a search needs around 40 steps. With a limit of 16 lanes, the highest lane has about 1,000,000 / 2^15, so 30 keys, and the search starts with a short walk there. So the limit makes the search a little slower, about 15 steps on the top lane, but not wrong. For much larger data, choose a higher limit.

### Key points

- A skip list is a sorted linked list with higher lanes that skip many nodes.
- The number of lanes of a node is random, so no input order can ruin it.
- Search, insert and delete take O(log n) expected time, with much simpler code than a balanced tree.
- Changes are local, which makes skip lists popular for data shared by many threads.

### Questions

Question: How does a search in a skip list work?
Answer: Start at the head on the highest lane. Move forward as long as the next key is smaller than the wanted one, and otherwise go down a lane. On the lowest lane, the next node is either the key, or the key is missing. Each lane needs about two steps on average, so it is O(log n) expected.

Question: Why does a skip list choose the height of a node at random?
Answer: A perfect pattern of every second and every fourth node would have to be rebuilt after each insert. Random heights keep about the same proportions without any repair. They also do not depend on the keys, so sorted input is no problem.

Question: Why are skip lists attractive for concurrent programs?
Answer: An insert or a delete changes only links next to the affected node. A balanced tree may rotate nodes near the root, which many threads use. So a skip list can work with small locks or with atomic operations on single links.

Question: Why does a sorted set in a cache server use a hash table together with a skip list?
Answer: The hash table gives the score of a member in O(1) on average, which the skip list cannot do, since it is ordered by score. The skip list gives ranges and ranks in score order. Each structure covers the weak side of the other.
