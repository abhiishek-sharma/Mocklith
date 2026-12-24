---
title: Trees and binary search trees
level: intermediate
---

## Binary trees and depth-first walks
Lists and arrays put items in a line. Many things are not a line: folders inside folders, the parts of a machine, the tags of a web page, the replies to a message. A **tree** stores such data. It consists of nodes. One node, the **root**, stands at the top, and every other node has exactly one **parent**.

```text
              A            root, depth 0
            /   \
           B     C         depth 1
          / \     \
         D   E     F       depth 2; D, E and F are leaves
```

| Word | Meaning |
|---|---|
| child, parent | the node directly below, directly above |
| leaf | a node without children |
| depth of a node | number of links from the root to it |
| height of a tree | number of links on the longest way down |
| subtree | a node with everything below it |
| binary tree | each node has at most two children, left and right |

Some people count nodes instead of links for the height. Then the tree above has the height 3 and not 2. Say which one you use.

A tree has no cycles, and there is exactly one path between any two nodes. A tree with n nodes always has n - 1 links, because each node except the root has one link to its parent.

### Shapes matter

- **Full**: each node has 0 or 2 children.
- **Complete**: all levels are full, except perhaps the last, which is filled from the left.
- **Perfect**: all levels are completely full. With height h it has 2^(h + 1) - 1 nodes.
- **Balanced**: the height stays in proportion to log n. The exact rule depends on the kind of tree.

A balanced tree with a million nodes has a height of about 20. A tree in which each node has only one child is just a list, with a height of 999,999. Nearly every cost in this chapter is O(height), so the shape decides everything.

### The recursive picture

A binary tree is either empty, or it is a node with two smaller binary trees. Most tree code follows this sentence: handle the empty tree, ask both subtrees, and combine.

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right


def count(node):
    if node is None:
        return 0
    return 1 + count(node.left) + count(node.right)


def height(node):
    if node is None:
        return -1
    return 1 + max(height(node.left), height(node.right))


root = Node("A", Node("B", Node("D"), Node("E")), Node("C", None, Node("F")))
print(count(root), height(root))
```

Output:
```text
6 2
```

The empty tree has the height -1, so that a single leaf gets 0. Both functions visit each node once, so they cost O(n) time. They use O(height) space on the call stack.

### Three orders of a depth-first walk

A walk that visits every node is called a **traversal**. A **depth-first** traversal goes down one side completely before it turns to the other. There are three orders. They differ only in the moment at which the node itself is handled.

| Order | Rule | A B C example | Typical use |
|---|---|---|---|
| preorder | node, left, right | A B D E C F | copy or save a tree |
| inorder | left, node, right | D B E A C F | sorted output of a search tree |
| postorder | left, right, node | D E B F C A | work that needs the results of the children first |

Deleting a folder is postorder: the content must go before the folder itself.

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right


def walk(node, order, out):
    if node is None:
        return out
    if order == "pre":
        out.append(node.value)
    walk(node.left, order, out)
    if order == "in":
        out.append(node.value)
    walk(node.right, order, out)
    if order == "post":
        out.append(node.value)
    return out


root = Node("A", Node("B", Node("D"), Node("E")), Node("C", None, Node("F")))
for order in ("pre", "in", "post"):
    print(order, "".join(walk(root, order, [])))
```

Output:
```text
pre ABDECF
in DBEACF
post DEBFCA
```

### Without recursion

Recursion fails for very deep trees, and interviewers like to ask for the loop. For **preorder**, keep a stack of nodes that still have to be visited. Push the right child first, so that the left one is popped first.

**Inorder** needs one more idea. Go left as far as possible and push every node on the way. Pop one, handle it, and then do the same with its right subtree.

```python
def inorder(node):
    waiting = []
    while node or waiting:
        while node:
            waiting.append(node)
            node = node.left
        node = waiting.pop()
        yield node.value
        node = node.right
```

The stack holds exactly the nodes whose left side is in progress and which have not been handled themselves. For the tree above it goes like this:

```text
stack: A B D     take D, no right child
stack: A B       take B, go to E
stack: A E       take E
stack: A         take A, go to C
stack: C         take C, go to F
stack: F         take F
```

Because this version is a generator, the caller can stop after a few values. That is useful for "the k-th smallest value" in a search tree.

### Storing a tree

Nodes with two links are the usual form. A complete tree fits into an array without any links, as you will see with heaps. A tree with any number of children keeps a list of children per node. A database often stores only the id of the parent with each row.

### Exercise

Write `preorder(root)` with a loop and your own stack. For the example tree it returns `["A", "B", "D", "E", "C", "F"]`.

### Solution

```python
def preorder(root):
    waiting = [root] if root else []
    out = []
    while waiting:
        node = waiting.pop()
        out.append(node.value)
        if node.right:
            waiting.append(node.right)
        if node.left:
            waiting.append(node.left)
    return out
```

A popped node is handled at once. Its left child is pushed last, so it comes next, and the right child waits until the whole left subtree is done. The time is O(n), and the stack never holds more than height + 1 nodes.

### Key points

- A tree has one root, one parent for every other node, and no cycles.
- Most tree functions handle the empty tree, call themselves on both sides, and combine the results.
- Preorder, inorder and postorder differ only in when the node itself is handled.
- A walk costs O(n) time and O(height) space, and the height is between log n and n.

### Questions

Question: What is the difference between the depth and the height of a node?
Answer: The depth is the number of links from the root down to the node. The height is the number of links from the node down to its deepest leaf. The root has depth 0, and a leaf has height 0.

Question: Which traversal do you use to delete all nodes of a tree in a language with manual memory, and why?
Answer: Postorder, because it handles both children before the node. If you freed the node first, you would lose the links to its children, or read them from freed memory.

Question: How do you do an inorder traversal without recursion?
Answer: Keep a stack. Go left as far as possible and push each node. Then pop one, handle it, and continue with its right subtree in the same way. It takes O(n) time and O(height) space.

Question: How much extra memory does a recursive traversal use?
Answer: One stack frame per level, so O(height). That is O(log n) for a balanced tree and O(n) for a tree that has degenerated into a line, which may even exceed the recursion limit.

## Level order and saving a tree
A depth-first walk dives to the bottom at once. Sometimes you want the nodes level by level: first the root, then all its children, then their children. This is a **level order** or **breadth-first** traversal. It suits questions about distance from the root, and about what is visible on each level.

### A queue instead of a stack

Handle a node, and put its children at the end of a queue. The oldest waiting node is always from the current level, so the levels come out in order.

```text
tree        5            queue
           / \           5
          3   8          3 8          handled 5
         / \   \         8 1 4        handled 3
        1   4   9        1 4 9        handled 8
```

Often you need to know where one level ends. The length of the queue at the start of a round is exactly the number of nodes on that level.

```python
from collections import deque


class Node:
    def __init__(self, value, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right


def levels(root):
    result = []
    waiting = deque([root] if root else [])
    while waiting:
        level = []
        for _ in range(len(waiting)):
            node = waiting.popleft()
            level.append(node.value)
            if node.left:
                waiting.append(node.left)
            if node.right:
                waiting.append(node.right)
        result.append(level)
    return result


root = Node(5, Node(3, Node(1), Node(4)), Node(8, None, Node(9)))
print(levels(root))
print("right view:", [level[-1] for level in levels(root)])
```

Output:
```text
[[5], [3, 8], [1, 4, 9]]
right view: [5, 8, 9]
```

`range(len(waiting))` is calculated once, before the loop adds the children. That is why it covers exactly one level.

Many interview questions are small changes of this function: the average of each level, the largest value per level, reading every second level from right to left, or connecting each node to its neighbor on the right. The **smallest depth** of a leaf is another: stop at the first leaf that comes out of the queue. A depth-first walk would have to look at the whole tree.

The time is O(n). The queue can hold a whole level, and the last level of a perfect tree has about half of all nodes, so the space is O(width), up to O(n). For a tree that is wide and flat, depth-first uses less memory. For one that is deep and narrow, level order does.

### Rebuilding a tree from two walks

One traversal alone does not determine a tree. Preorder `1 2` could be a root with a left child or with a right child. But **preorder and inorder** together do, if all values are different.

- The first value in preorder is the root.
- In inorder, everything left of the root belongs to the left subtree, and everything right of it to the right subtree.

```text
preorder  5 3 1 4 8 9        root is 5
inorder   1 3 4 | 5 | 8 9    left: 1 3 4, right: 8 9
```

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right


def rebuild(preorder, inorder):
    place = {value: index for index, value in enumerate(inorder)}
    values = iter(preorder)

    def build(low, high):
        if low > high:
            return None
        node = Node(next(values))
        middle = place[node.value]
        node.left = build(low, middle - 1)
        node.right = build(middle + 1, high)
        return node

    return build(0, len(inorder) - 1)


root = rebuild([5, 3, 1, 4, 8, 9], [1, 3, 4, 5, 8, 9])
print(root.value, root.left.value, root.right.value, root.right.right.value)
```

Output:
```text
5 3 8 9
```

The dictionary gives the place of the root in O(1). Without it, each step would search in the list, and slicing the lists would copy them, so a deep tree would cost O(n²). The left subtree must be built first, because its values come next in preorder.

### Saving a tree as text

To send a tree over a network or store it in a file, you must turn it into a line of text and back. This is called **serializing** and **deserializing**. Inorder is not enough, as we saw. But one walk is enough if you also write down the **empty** places.

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right


def save(node):
    if node is None:
        return "-"
    return f"{node.value},{save(node.left)},{save(node.right)}"


def load(text):
    parts = iter(text.split(","))

    def build():
        part = next(parts)
        if part == "-":
            return None
        return Node(int(part), build(), build())

    return build()


text = save(Node(5, Node(3), Node(8, Node(6))))
print(text)
print(save(load(text)) == text)
```

Output:
```text
5,3,-,-,8,6,-,-,-
True
```

`load` reads the parts in the same order in which `save` wrote them. The markers tell each call when a subtree ends, so there is only one possible tree. A tree with n nodes always has n + 1 empty places, so the text stays O(n) long.

Python evaluates the arguments of `Node(...)` from left to right, so the left subtree is built first. In C and C++ the order of arguments is not fixed, and there you must use two separate statements.

> If the values are texts that may contain a comma or a dash, choose a safe form such as JSON. Never use `pickle` to load data from a source you do not trust, since it can run code.

### Exercise

Write `zigzag(root)`. It returns the levels, but every second level is read from right to left. For the first tree of this lesson it returns `[[5], [8, 3], [1, 4, 9]]`. Use `levels` from above.

### Solution

```python
def zigzag(root):
    return [
        level if number % 2 == 0 else level[::-1]
        for number, level in enumerate(levels(root))
    ]
```

The walk itself does not change, only the way each finished level is written down. Trying to change the order in which children enter the queue is a common source of bugs, since it also changes the order of the levels below.

### Key points

- Level order uses a queue, and the length of the queue at the start of a round is the size of the level.
- Use it for distances from the root and for the nearest leaf.
- Preorder and inorder together determine a tree with different values, while one alone does not.
- A single preorder walk that marks the empty places can be turned back into the tree.

### Questions

Question: How do you know where one level ends and the next begins in a breadth-first walk?
Answer: At the start of each round, the queue holds exactly the nodes of one level. Store its length and take out that many nodes. Their children, which are added during the round, form the next level.

Question: You need the smallest depth of a leaf in a large tree. Depth-first or breadth-first?
Answer: Breadth-first. It visits the levels from the top, so the first leaf it meets is at the smallest depth, and it can stop. Depth-first may walk through a large deep part before it finds the near leaf.

Question: Can you rebuild a binary tree from its preorder walk alone?
Answer: Not in general, because different trees can give the same preorder. You need the inorder walk as well, with different values, or you must mark the empty children in the preorder text.

Question: Which traversal needs more memory, depth-first or breadth-first?
Answer: It depends on the shape. Depth-first needs O(height), and breadth-first needs O(width). In a perfect tree the last level has about half of the nodes, so breadth-first needs O(n) while depth-first needs only O(log n).

## Recursive tree problems
Tree questions look different, but most of them follow the same plan. Before you write code, answer two questions.

1. What does the function **return to its parent**?
2. What does it **record on the way**, if the answer can lie anywhere in the tree?

When these are the same, the code is a few lines. When they differ, many people get stuck. This lesson trains the second kind.

### Diameter: return one thing, record another

The **diameter** is the number of links on the longest path between any two nodes. The path need not go through the root.

```text
          1
         /
        2
       / \
      3   4
     /     \
    5       6         longest path: 5-3-2-4-6, four links
```

A path has a highest node. There it bends: it goes down the left side and down the right side. So for each node, the longest path that bends here is the depth of the left side plus the depth of the right side. But the parent cannot use a bent path. It can only continue one side. So return the depth, and record the bend.

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right


def diameter(root):
    best = 0

    def depth(node):
        nonlocal best
        if node is None:
            return 0
        left, right = depth(node.left), depth(node.right)
        best = max(best, left + right)
        return 1 + max(left, right)

    depth(root)
    return best


tree = Node(1, Node(2, Node(3, Node(5)), Node(4, None, Node(6))))
print(diameter(tree))
```

Output:
```text
4
```

The slow version calls a separate `height` function at each node. That visits the lower nodes again and again, and it is O(n²) for a deep tree. Computing the depth and the answer in one postorder walk is O(n).

### The path with the largest sum

Now each node has a number, which may be negative, and you want the path with the largest sum. The plan is the same. One detail is new: a side with a negative sum only makes things worse, so replace it by 0, which means "do not go there".

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right


def best_path_sum(root):
    best = float("-inf")

    def gain(node):
        nonlocal best
        if node is None:
            return 0
        left = max(0, gain(node.left))
        right = max(0, gain(node.right))
        best = max(best, node.value + left + right)
        return node.value + max(left, right)

    gain(root)
    return best


print(best_path_sum(Node(-10, Node(9), Node(20, Node(15), Node(7)))))
print(best_path_sum(Node(-3)))
```

Output:
```text
42
-3
```

`best` starts at minus infinity, not at 0. Otherwise a tree with only negative numbers would give 0, although a path must contain at least one node.

### Is the tree balanced?

A tree is height-balanced if, at every node, the heights of both sides differ by at most 1. Return the height, and use a special value such as -1 for "already broken below". Then the walk can stop early, and one function answers both questions.

```python
def balanced_height(node):
    """Number of levels, or -1 if some node is out of balance."""
    if node is None:
        return 0
    left = balanced_height(node.left)
    if left == -1:
        return -1
    right = balanced_height(node.right)
    if right == -1 or abs(left - right) > 1:
        return -1
    return 1 + max(left, right)
```

### Lowest common ancestor

The **lowest common ancestor** of two nodes is the deepest node that has both below it. A node counts as its own ancestor. In a company tree, it is the nearest boss that two people share.

Search for both nodes. A call returns the found node, or None. If both sides return something, the two nodes are on different sides, so this node is the answer. If only one side returns something, pass it up.

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right


def common_ancestor(node, first, second):
    if node is None or node is first or node is second:
        return node
    left = common_ancestor(node.left, first, second)
    right = common_ancestor(node.right, first, second)
    if left and right:
        return node
    return left or right


dev, test = Node("dev"), Node("test")
tech = Node("tech", dev, test)
sales = Node("sales")
root = Node("boss", tech, sales)
print(common_ancestor(root, dev, test).value)
print(common_ancestor(root, dev, sales).value)
print(common_ancestor(root, tech, dev).value)
```

Output:
```text
tech
boss
tech
```

In the last case the search stops at `tech` and never sees `dev`. The answer is still right, because `dev` is below `tech`. This relies on the promise that both nodes are in the tree. If one could be missing, count how many were found. The time is O(n).

### Two trees at once

Some questions walk through two trees in step: are they equal, is one the mirror image of the other? The empty case then has three parts: both empty, one empty, none empty.

```python
def is_mirror(a, b):
    if a is None or b is None:
        return a is b
    return (a.value == b.value
            and is_mirror(a.left, b.right)
            and is_mirror(a.right, b.left))
```

A tree is symmetrical when its left side is the mirror of its right side. `return a is b` is true only when both are None, so it covers two of the three parts.

### Passing information down

So far the results went up. Sometimes the child needs something from above. Then pass it as an argument: the sum so far, the largest value on the path, or the allowed range. "Is there a way from the root to a leaf with the sum 22?" passes down what is still missing.

### Exercise

Write `has_path(node, total)`. It returns True if some way from the root to a leaf has exactly this sum. For the tree 5 with the children 4 and 8, where 4 has a left child 11, a total of 20 gives True, and a total of 9 gives False.

### Solution

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right


def has_path(node, total):
    if node is None:
        return False
    left_over = total - node.value
    if node.left is None and node.right is None:
        return left_over == 0
    return has_path(node.left, left_over) or has_path(node.right, left_over)


tree = Node(5, Node(4, Node(11)), Node(8))
print(has_path(tree, 20), has_path(tree, 9))
```

Output:
```text
True False
```

5 + 4 is 9, but the node 4 is not a leaf, so that way does not count. Testing `total == 0` at an empty node is the common mistake: it would accept a way that ends at a node with one child.

### Key points

- Decide first what a call returns to its parent and what it only records.
- Computing the depth and the answer in one postorder walk avoids an O(n²) solution.
- In the lowest common ancestor search, the node where both sides report a find is the answer.
- Pass information down as arguments, and test leaves explicitly.

### Questions

Question: Why is a diameter solution that calls height() at each node slow?
Answer: Each call to height walks through the whole subtree, so deep nodes are visited once for every ancestor. For a tree like a line this is O(n²). One postorder walk that returns the depth and updates the best sum of both depths is O(n).

Question: How do you find the lowest common ancestor in a binary tree?
Answer: Search both subtrees for the two nodes. If a call reaches one of them, it returns that node. A node that gets a result from both sides is the lowest common ancestor. Otherwise the one result found is passed up. This takes O(n) time and O(height) space.

Question: In the maximum path sum, why does the function return something other than what it records?
Answer: The best path may bend at a node and use both sides, so that sum is recorded. A parent can only extend a path that goes straight down one side, so the function returns the node plus the better side. Returning the bent sum would describe a path that forks.

Question: How would you check that a binary tree is symmetrical?
Answer: Compare the left and the right subtree as mirror images: the values must be equal, the left child of one must mirror the right child of the other, and the other way round. Two empty places are equal, and one empty place against a node is not.

## Build a binary search tree
A sorted array finds fast but inserts slowly. A linked list inserts fast but finds slowly. A **binary search tree** (BST) does both in O(height). It is a binary tree with one invariant:

**For every node, all values in the left subtree are smaller, and all values in the right subtree are larger.**

```text
              50
            /    \
          30      70
         /  \    /  \
       20   40  60   80
```

Notice the word "all". It is not enough that the left child is smaller and the right child is larger. If 60 had a left child 45, this child would be smaller than 60, but it would be in the right subtree of 50, which is wrong.

### Search and insert

To search, compare and go left or right. Each step leaves out a whole subtree. To insert, search for the value. The empty place where the search ends is where it belongs.

```text
insert 65:  50 -> right, 70 -> left, 60 -> right: empty, put it here
```

### Delete

Delete has three cases.

1. **A leaf**: remove it.
2. **One child**: the child takes its place.
3. **Two children**: find the smallest value of the right subtree, called the **successor**. Copy it into the node, and then delete the successor from the right subtree.

Why the successor? It is larger than everything on the left, and smaller than everything else on the right. So the invariant holds. And it has no left child, or it would not be the smallest. So deleting it is case 1 or 2.

```text
delete 50: the successor is 60

              60
            /    \
          30      70
         /  \       \
       20   40       80
```

### The code

```python
class Node:
    def __init__(self, key):
        self.key = key
        self.left = self.right = None


def insert(node, key):
    if node is None:
        return Node(key)
    if key < node.key:
        node.left = insert(node.left, key)
    elif key > node.key:
        node.right = insert(node.right, key)
    return node


def contains(node, key):
    while node and node.key != key:
        node = node.left if key < node.key else node.right
    return node is not None


def delete(node, key):
    if node is None:
        return None
    if key < node.key:
        node.left = delete(node.left, key)
    elif key > node.key:
        node.right = delete(node.right, key)
    elif node.left is None:
        return node.right
    elif node.right is None:
        return node.left
    else:
        successor = node.right
        while successor.left:
            successor = successor.left
        node.key = successor.key
        node.right = delete(node.right, successor.key)
    return node


def in_order(node):
    if node is None:
        return []
    return in_order(node.left) + [node.key] + in_order(node.right)


root = None
for key in (50, 30, 70, 20, 40, 60, 80):
    root = insert(root, key)
print(contains(root, 60), contains(root, 65))
root = delete(root, 50)
print(root.key, in_order(root))
```

Output:
```text
True False
60 [20, 30, 40, 60, 70, 80]
```

Each function returns the node that should stand at this place, and the caller connects it. This removes the need for links to the parent, and the root needs no special case. `insert` ignores a key that already exists. Another choice is to count duplicates in the node.

An inorder walk gives the keys sorted. This is the easiest test of a BST.

### Costs

| Operation | Balanced | Worst shape |
|---|---|---|
| search, insert, delete | O(log n) | O(n) |
| smallest, largest | O(log n) | O(n) |
| all keys in order | O(n) | O(n) |
| keys in a range with m results | O(log n + m) | O(n) |

### When it falls apart

Insert 1, 2, 3, 4, 5 in this order. Each key goes to the right of the last one. The tree is a line, and each search is a linear search.

```text
1
 \
  2
   \
    3
     \
      4 ...
```

Sorted input is not rare. Dates, ids and names often arrive in order. Keys in **random** order give a height of O(log n) on average, but you cannot rely on random input. Real libraries therefore use trees that repair their shape. That is the topic of the chapter on balanced trees.

> The recursive `insert` also fails for such a line in Python: with some thousand keys it exceeds the recursion limit. The loop in `contains` does not have this problem.

### BST or hash table?

A hash table finds a single key faster. A search tree keeps the order. So it can also give the smallest key, the next larger key, and all keys in a range. If you need any of these, choose the tree. If not, choose the hash table.

### Exercise

You have a **sorted** array and want a BST with the smallest possible height. Write `from_sorted(values)`, and print the root and the preorder for 1 to 7.

### Solution

```python
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right


def from_sorted(values):
    def build(low, high):
        if low > high:
            return None
        middle = (low + high) // 2
        return Node(values[middle], build(low, middle - 1), build(middle + 1, high))

    return build(0, len(values) - 1)


def preorder(node):
    if node is None:
        return []
    return [node.key] + preorder(node.left) + preorder(node.right)


print(preorder(from_sorted([1, 2, 3, 4, 5, 6, 7])))
```

Output:
```text
[4, 2, 1, 3, 6, 5, 7]
```

The middle becomes the root, so both sides have nearly the same size, and the same holds at each level. Passing the borders instead of slices keeps it at O(n).

### Key points

- In a BST, the whole left subtree is smaller and the whole right subtree is larger than the node.
- Search, insert and delete cost O(height), which is O(log n) only while the tree is balanced.
- To delete a node with two children, replace its key by the successor and delete the successor.
- An inorder walk gives sorted keys, and sorted input ruins a simple BST.

### Questions

Question: How do you delete a node with two children from a binary search tree?
Answer: Find the smallest key in its right subtree, copy it into the node, and delete that key from the right subtree. The successor has no left child, so its removal is one of the easy cases. The largest key of the left subtree works just as well.

Question: What is the worst case of a plain binary search tree, and what causes it?
Answer: O(n) for search, insert and delete. It happens when the tree becomes a line, for example when the keys are inserted in sorted order. Self-balancing trees prevent this by rotating nodes after changes.

Question: When do you choose a search tree over a hash table?
Answer: When the order of the keys matters: range queries, the smallest or largest key, the next key after a given one, or output in sorted order. For exact lookups only, a hash table is faster on average.

Question: Is a tree a BST if every left child is smaller and every right child is larger than its parent?
Answer: Not necessarily. The rule must hold for whole subtrees. A key deep in the left subtree could still be larger than the root, although it fits its own parent.

## Search tree problems and ordered queries
The order inside a search tree answers questions that a hash table cannot. This lesson covers the questions that come up most in interviews and in databases: is the tree valid, what is the next key, what lies in a range, and what is the k-th smallest key.

All examples use this tree:

```text
              20
            /    \
          10      30
         /  \       \
        5    15      40
```

### Checking the invariant

The popular wrong answer compares each node with its two children. As you know, the rule concerns whole subtrees. So pass down the **range** in which a key must lie. The root may be anything. Going left lowers the upper border, and going right raises the lower border.

```python
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right


def is_valid(node, low=float("-inf"), high=float("inf")):
    if node is None:
        return True
    if not low < node.key < high:
        return False
    return (is_valid(node.left, low, node.key)
            and is_valid(node.right, node.key, high))


good = Node(20, Node(10, Node(5), Node(15)), Node(30, None, Node(40)))
bad = Node(20, Node(10, Node(5), Node(25)), Node(30))
print(is_valid(good), is_valid(bad))
```

Output:
```text
True False
```

In the second tree, 25 is a fine right child for 10, but it is in the left subtree of 20. Another correct method is an inorder walk that checks that each key is larger than the one before.

### Floor and ceiling

The **floor** of x is the largest key that is not greater than x. The **ceiling** is the smallest key that is not less than x. Typical use: which price was valid at 14:35? Take the last price change at or before this time.

Walk down as in a search. Whenever a node could be the answer, remember it, and go on to look for a better one.

```python
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right


def floor(node, wanted):
    best = None
    while node:
        if node.key == wanted:
            return node.key
        if node.key < wanted:
            best = node.key
            node = node.right
        else:
            node = node.left
    return best


root = Node(20, Node(10, Node(5), Node(15)), Node(30, None, Node(40)))
print(floor(root, 17), floor(root, 30), floor(root, 3))
```

Output:
```text
15 30 None
```

For 17, the walk remembers 10 and then 15. A node smaller than 17 is a candidate, and anything better can only be to its right. The ceiling is the same with left and right exchanged. Both cost O(height).

### All keys in a range

A range query visits a subtree only if it can contain something. If the key is larger than the lower border, the left side may have matches. If it is smaller than the upper border, the right side may have some.

```python
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right


def keys_between(node, low, high):
    if node is None:
        return
    if node.key > low:
        yield from keys_between(node.left, low, high)
    if low <= node.key <= high:
        yield node.key
    if node.key < high:
        yield from keys_between(node.right, low, high)


root = Node(20, Node(10, Node(5), Node(15)), Node(30, None, Node(40)))
print(list(keys_between(root, 12, 30)))
```

Output:
```text
[15, 20, 30]
```

The result comes out sorted. In a balanced tree this visits O(log n + m) nodes for m results. An index in a database answers `WHERE price BETWEEN 12 AND 30` by the same idea.

### The k-th smallest key

An inorder walk gives the keys from small to large. Stop after k of them: O(height + k). This is a good first answer.

Then comes the follow-up: "What if the tree changes often, and we ask for many different k?" Store in each node the **size** of its subtree. If the left subtree has s nodes, then the node itself is number s + 1. So you know at each step which way to go, and the cost is O(height).

```python
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right
        self.size = 1 + size(left) + size(right)


def size(node):
    return node.size if node else 0


def kth_smallest(node, k):
    while node:
        rank = size(node.left) + 1
        if k == rank:
            return node.key
        if k < rank:
            node = node.left
        else:
            k -= rank
            node = node.right
    return None


root = Node(20, Node(10, Node(5), Node(15)), Node(30, None, Node(40)))
print([kth_smallest(root, k) for k in (1, 3, 4, 6, 7)])
```

Output:
```text
[5, 15, 20, 40, None]
```

Going right skips the left subtree and the node itself, so subtract their number from k. An insert or a delete must update the sizes along its path. Storing an extra value per node that can be repaired on the way is called **augmenting** a tree. It is a powerful idea: with the largest end time stored in each node, the same tree finds overlapping meetings (an interval tree).

### The nearest common ancestor is easier here

In a BST you do not need to search both sides. If both keys are smaller than the node, go left. If both are larger, go right. Otherwise the two ways part here, and this node is the answer. That costs O(height) instead of O(n).

### What your language offers

| Need | Java `TreeMap` | C++ `std::map` | Python |
|---|---|---|---|
| ordered map | `TreeMap` | `std::map` | none in the standard library |
| largest key <= x | `floorKey(x)` | `upper_bound(x)`, one step back | `bisect_right(keys, x) - 1` |
| smallest key >= x | `ceilingKey(x)` | `lower_bound(x)` | `bisect_left(keys, x)` |
| range | `subMap(a, b)` | two iterators | a slice of a sorted list |
| k-th key | walk | walk | index of a sorted list |

Python programs use a sorted list with `bisect`. Inserting is O(n), but it moves memory in one fast block, so it works well up to many thousands of items.

### Exercise

Meetings are stored by start time, and two meetings must not overlap. Write `book(calendar, start, end)`. It keeps a sorted list of `(start, end)` and returns True if the meeting could be added. A meeting may start at the moment another ends.

### Solution

```python
from bisect import bisect_left


def book(calendar, start, end):
    place = bisect_left(calendar, (start, end))
    if place > 0 and calendar[place - 1][1] > start:
        return False
    if place < len(calendar) and calendar[place][0] < end:
        return False
    calendar.insert(place, (start, end))
    return True


calendar = []
for meeting in ((10, 20), (15, 25), (20, 30), (5, 10), (28, 29)):
    print(book(calendar, *meeting), end=" ")
print(calendar)
```

Output:
```text
True False True True False [(5, 10), (10, 20), (20, 30)]
```

Only the neighbors in the order can overlap: the meeting before (floor) and the one after (ceiling). In Java you would use `floorKey` and `ceilingKey` of a `TreeMap`, so that the insert is O(log n) too.

### Key points

- To validate a BST, pass the allowed range down, or check that the inorder walk rises.
- Floor and ceiling remember the best candidate while they walk down.
- A range query costs O(log n + m) in a balanced tree.
- Storing the subtree size in each node gives the k-th smallest key in O(height).

### Questions

Question: How do you check whether a binary tree is a valid BST?
Answer: Walk down with a lower and an upper border. Each key must lie strictly between them, the left child gets the key as its new upper border, and the right child gets it as its new lower border. Comparing only with the direct children misses keys deeper in the wrong subtree.

Question: How do you find the k-th smallest key when the tree changes often?
Answer: Store the size of the subtree in each node and update it on inserts and deletes. At each node, compare k with the size of the left subtree plus one, and go left, stop, or go right with a smaller k. That is O(height) per query instead of O(height + k).

Question: Which structure would you use to find the last price change before a given time?
Answer: An ordered map from time to price, such as TreeMap in Java, and its floor operation. If the changes arrive in order and are only read, a sorted array with binary search is simpler and faster. A hash table does not help, because the exact time is usually not a key.

Question: Why is the lowest common ancestor easier in a BST than in a normal binary tree?
Answer: The keys tell you where both nodes are. If both are smaller, go left, and if both are larger, go right. The first node where they part is the answer, so the walk costs O(height) and does not search whole subtrees.
