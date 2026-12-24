---
title: Trees
summary: Think about one node and trust the same answer for its children.
---

## Height of a tree
Level: basic
Function: tree_height(root: tree) -> int

Return the number of nodes on the longest path from the root down to a leaf. An empty tree has height 0.

Cases:
[3, 9, 20, null, null, 15, 7] => 3
[1, null, 2] => 2
[] => 0
[5] => 1
[1, 2, null, 3, null, 4] => 4

Hint: If you knew the height of both children, what would the answer be?
Approach: The height is 1 plus the larger height of the two children. Every node is visited once, so the time is O(n). The memory is the height of the tree, because of the recursive calls.

```python
def tree_height(root):
    if not root:
        return 0
    return 1 + max(tree_height(root.left), tree_height(root.right))
```

## Mirror a tree
Level: basic
Function: mirror_tree(root: tree) -> tree

Swap the left and right child of every node, and return the root.

Cases:
[4, 2, 7, 1, 3, 6, 9] => [4, 7, 2, 9, 6, 3, 1]
[2, 1, 3] => [2, 3, 1]
[] => []
[1, 2] => [1, null, 2]

Hint: Swap the two children, then do the same inside each child.
Approach: Visit every node and swap its children, with recursion or with a queue. Time O(n).

```python
def mirror_tree(root):
    if root:
        root.left, root.right = mirror_tree(root.right), mirror_tree(root.left)
    return root
```

## Two halves that mirror each other
Level: basic
Function: is_mirrored_tree(root: tree) -> bool

Return true if the left part of the tree is the mirror image of the right part, in both shape and values. An empty tree counts as true.

Cases:
[4, 6, 6, 1, 3, 3, 1] => true
[4, 6, 6, null, 3, null, 3] => false
[] => true
[9] => true
[2, 1] => false
[2, 5, 5, 1, null, null, 1] => true
[1, 9, 9, 3, 4, 4, 3, 5, 6, 7, 8, 8, 7, 6, 5] => true
[1, 9, 9, 3, 4, 4, 3, 5, 6, 7, 8, 8, 7, 5, 6] => false

Hint: You need to compare two nodes at a time, not one.
Hint: The left child of one node must match which child of the other?
Approach: Compare two nodes that should mirror each other. Their values must be equal, the left child of one must mirror the right child of the other, and the other way round. If only one of the two nodes exists, the answer is false. Time O(n), memory O(height). Checking that each level reads the same backwards also works, but only if gaps are part of the level.

```python
def is_mirrored_tree(root):
    def mirrored(first, second):
        if not first or not second:
            return first is second
        return (
            first.val == second.val
            and mirrored(first.left, second.right)
            and mirrored(first.right, second.left)
        )

    return not root or mirrored(root.left, root.right)
```

## A way down with the right total
Level: basic
Function: has_way_down(root: tree, target: int) -> bool

A way down starts at the root and ends at a leaf, which is a node without children. Return true if the values on some way down add up to exactly `target`. An empty tree has no way down. Values can be negative.

Cases:
[6, 2, 9, 1, null, 3, 4], 18 => true
[6, 2, 9, 1, null, 3, 4], 8 => false
[], 0 => false
[5], 5 => true
[5, null, -2], 5 => false
[1, 2, 3], 3 => true
[-3, -4, 5, 7, null, null, -2], 0 => true
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31], 57 => true

Hint: What total is still missing after you leave a node?
Hint: A node with only one child is not the end of a way.
Approach: Subtract the value of each node from the target on the way down. At a leaf, the rest must be zero. Otherwise it is enough if one of the children finds a way for the rest. Time O(n), memory O(height). Do not test the rest at an empty place instead of a leaf, because a node with one child would then count as an end. Do not stop early when the rest is negative, because later values can be negative.

```python
def has_way_down(root, target):
    if not root:
        return False
    rest = target - root.val
    if not root.left and not root.right:
        return rest == 0
    return has_way_down(root.left, rest) or has_way_down(root.right, rest)
```

## A flat search tree from a sorted list
Level: basic
Function: flat_tree(numbers: int[]) -> tree

`numbers` is sorted from small to large and has no repeats. Build a binary search tree from it like this: the middle number becomes the root, or the left one of the two middle numbers if the count is even. The numbers before it form the left part and the numbers after it form the right part, both built in the same way. Return the root.

Cases:
[1, 3, 6] => [3, 1, 6]
[1, 3, 6, 8] => [3, 1, 6, null, null, null, 8]
[] => []
[5] => [5]
[2, 4] => [2, null, 4]
[-9, -4, 0, 5, 7] => [0, -9, 5, null, -4, null, 7]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31] => [16, 8, 24, 4, 12, 20, 28, 2, 6, 10, 14, 18, 22, 26, 30, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31]
[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64, 66, 68, 70, 72, 74, 76, 78, 80, 82, 84, 86, 88, 90, 92, 94, 96, 98] => [48, 22, 74, 10, 34, 60, 86, 4, 16, 28, 40, 54, 66, 80, 92, 0, 6, 12, 18, 24, 30, 36, 44, 50, 56, 62, 70, 76, 82, 88, 96, null, 2, null, 8, null, 14, null, 20, null, 26, null, 32, null, 38, 42, 46, null, 52, null, 58, null, 64, 68, 72, null, 78, null, 84, null, 90, 94, 98]

Hint: Which number must be the root so that both sides get equally many?
Approach: The middle number splits the list into two halves of almost equal size, and each half is the same problem again. Pass positions instead of cutting the list, so nothing is copied and the time is O(n). The height is about log2 n, which keeps every search short. Inserting the sorted numbers one by one instead gives a tree that is just a long chain.

```python
def flat_tree(numbers):
    def build(first, last):
        if first > last:
            return None
        middle = (first + last) // 2
        return TreeNode(numbers[middle], build(first, middle - 1), build(middle + 1, last))

    return build(0, len(numbers) - 1)
```

## Level by level
Level: intermediate
Function: tree_levels(root: tree) -> int[][]

Return the values of the tree level by level, from top to bottom, and from left to right inside each level.

Cases:
[3, 9, 20, null, null, 15, 7] => [[3], [9, 20], [15, 7]]
[1] => [[1]]
[] => []
[1, 2, 3, 4, null, null, 5] => [[1], [2, 3], [4, 5]]

Hint: A queue gives nodes back in the order you met them.
Hint: Note the size of the queue before you start each level.
Approach: Breadth-first search. Handle all nodes that are in the queue now as one level, and add their children for the next. Time O(n).

```python
def tree_levels(root):
    levels = []
    level = [root] if root else []
    while level:
        levels.append([node.val for node in level])
        level = [child for node in level for child in (node.left, node.right) if child]
    return levels
```

## Check a search tree
Level: intermediate
Function: is_search_tree(root: tree) -> bool

In a binary search tree, every value in the left part of a node is smaller than the node, and every value in the right part is larger. Return true if the tree follows this rule everywhere.

Cases:
[2, 1, 3] => true
[5, 1, 4, null, null, 3, 6] => false
[5, 4, 6, null, null, 3, 7] => false
[] => true
[2, 2, 2] => false
[8, 3, 10, 1, 6] => true

Hint: Comparing a node with its two children is not enough. Look at the third example.
Hint: Pass down the range in which each node must lie.
Approach: Give each node the lowest and highest value it may have. Going left lowers the upper limit, going right raises the lower limit. Time O(n). Another way is to check that an in-order walk only goes up.

```python
def is_search_tree(root, low=float("-inf"), high=float("inf")):
    if not root:
        return True
    return (
        low < root.val < high
        and is_search_tree(root.left, low, root.val)
        and is_search_tree(root.right, root.val, high)
    )
```

## Nearest shared parent
Level: intermediate
Function: shared_parent(root: tree, first: int, second: int) -> int

All values in the tree are different, and `first` and `second` are both in it. Return the value of the lowest node that has both of them in its part of the tree. A node counts as part of its own tree.

Cases:
[3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], 5, 1 => 3
[3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], 5, 4 => 5
[1, 2], 1, 2 => 1
[3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], 7, 6 => 5

Hint: What does it mean when one value is found on the left and the other on the right?
Approach: Search both sides. If each side finds one of the values, the current node is the answer. Otherwise pass up what was found. Time O(n).

```python
def shared_parent(root, first, second):
    def find(node):
        if not node or node.val in (first, second):
            return node
        left, right = find(node.left), find(node.right)
        return node if left and right else left or right

    return find(root).val
```

## The longest walk in a tree
Level: intermediate
Function: longest_walk(root: tree) -> int

A walk goes from node to node along the links and uses no link twice. It can start and end at any node. Return the number of links on the longest walk. An empty tree gives 0.

Cases:
[1, 2, 3, 4] => 3
[1, 2] => 1
[] => 0
[7] => 0
[1, null, 2, null, 3, null, 4] => 3
[1, 2, null, 3, 4, 5, null, null, 6, 7, null, null, 8] => 6
[1, 2, 3, 4, 5, null, null, 6, null, null, 7] => 4
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63] => 10

Hint: At its highest node, a walk goes down on the left and down on the right.
Hint: The longest walk does not have to pass through the root.
Approach: For each node, the longest walk that turns there has as many links as the heights of its two sides together. Compute the heights from the bottom up and keep the best sum on the way. Time O(n), memory O(height). Calling a separate height function at each node also works, but it visits nodes again and again and takes O(n^2) in a long chain.

```python
def longest_walk(root):
    best = 0

    def height(node):
        nonlocal best
        if not node:
            return 0
        left, right = height(node.left), height(node.right)
        best = max(best, left + right)
        return 1 + max(left, right)

    height(root)
    return best
```

## What you see from the right side
Level: intermediate
Function: right_side(root: tree) -> int[]

You stand on the right side of the tree and look at it. On each level you see only the last node. Return the values you see, from top to bottom.

Cases:
[8, 3, 6, null, 5] => [8, 6, 5]
[1, null, 4] => [1, 4]
[] => []
[2] => [2]
[1, 6, 3, 4] => [1, 3, 4]
[1, 2, null, 3, null, 4] => [1, 2, 3, 4]
[5, 5, 5, 5, null, null, 5, null, 5] => [5, 5, 5, 5]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31] => [1, 3, 7, 15, 31]

Hint: A long left side can stand out below a short right side.
Approach: Go through the tree level by level and note the last value of each level. Another way is a depth-first walk that goes right first and notes the first node it meets on each new depth. Both take O(n) time. The queue needs memory for the widest level and the recursion for the height. Only following the right children is wrong, because the lowest levels may exist only on the left.

```python
def right_side(root):
    seen = []
    level = [root] if root else []
    while level:
        seen.append(level[-1].val)
        level = [child for node in level for child in (node.left, node.right) if child]
    return seen
```

## The k-th value in a search tree
Level: intermediate
Function: kth_value(root: tree, k: int) -> int

The tree is a binary search tree: smaller values are on the left of a node and larger ones on the right, and all values are different. Return the k-th smallest value, counted from 1. `k` is always valid. Try not to visit more nodes than you need.

Cases:
[7, 3, 9, 1, 5], 2 => 3
[4, 2, 6], 3 => 6
[1], 1 => 1
[5, 4, null, 3, null, 2, null, 1], 1 => 1
[1, null, 2, null, 3], 3 => 3
[0, -5, 8, null, -2, 6], 4 => 6
[16, 8, 24, 4, 12, 20, 28, 2, 6, 10, 14, 18, 22, 26, 30], 11 => 22

Hint: In which order do you visit the nodes to get the values sorted?
Approach: An in-order walk, meaning left part, node, right part, gives the values from small to large. Do it with your own stack and stop at the k-th node. Time O(height + k), memory O(height). If the tree changes often and the question comes often, store in each node how many nodes its part holds, and each question takes O(height).

```python
def kth_value(root, k):
    waiting = []
    node = root
    while True:
        while node:
            waiting.append(node)
            node = node.left
        node = waiting.pop()
        k -= 1
        if k == 0:
            return node.val
        node = node.right
```

## Rebuild a tree from two walks
Level: intermediate
Function: rebuild_tree(node_first: int[], left_first: int[]) -> tree

Both lists hold the values of the same tree, and all values are different. `node_first` was written by visiting a node, then its left part, then its right part. `left_first` was written by visiting the left part, then the node, then the right part. Rebuild the tree and return its root.

Cases:
[5, 2, 1, 8], [1, 2, 5, 8] => [5, 2, 8, 1]
[1, 2], [1, 2] => [1, null, 2]
[], [] => []
[3], [3] => [3]
[3, 2, 1], [1, 2, 3] => [3, 2, null, 1]
[6, 4, 9, 7, 3], [4, 9, 6, 3, 7] => [6, 4, 7, null, 9, 3]
[1, 2, 4, 5, 3, 6, 7], [4, 2, 5, 1, 6, 3, 7] => [1, 2, 3, 4, 5, 6, 7]
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39], [39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] => [0, 1, null, 2, null, 3, null, 4, null, 5, null, 6, null, 7, null, 8, null, 9, null, 10, null, 11, null, 12, null, 13, null, 14, null, 15, null, 16, null, 17, null, 18, null, 19, null, 20, null, 21, null, 22, null, 23, null, 24, null, 25, null, 26, null, 27, null, 28, null, 29, null, 30, null, 31, null, 32, null, 33, null, 34, null, 35, null, 36, null, 37, null, 38, null, 39]

Hint: Where do you find the root in the first list?
Hint: Where does the second list tell you which values belong to the left part?
Approach: The first value in node_first is the root. Its place in left_first separates the left part from the right part. Build the left part first, then the right part, and always take the next value from node_first as the root. A map from value to its place in left_first makes each step O(1), so the time and the memory are O(n). Searching the place each time and cutting lists would take O(n^2) for a chain.

```python
def rebuild_tree(node_first, left_first):
    place = {value: i for i, value in enumerate(left_first)}
    roots = iter(node_first)

    def build(first, last):
        if first > last:
            return None
        root = TreeNode(next(roots))
        root.left = build(first, place[root.val] - 1)
        root.right = build(place[root.val] + 1, last)
        return root

    return build(0, len(left_first) - 1)
```

## Count the downward runs with a total
Level: intermediate
Function: downward_runs(root: tree, target: int) -> int

A downward run starts at any node, moves only from a node to one of its children, and ends at any node. A single node is a run too. Return how many runs have values that add up to `target`. Values can be negative.

Cases:
[3, 1, 2, 2, null, 4], 3 => 2
[1, 1, 1], 2 => 2
[], 0 => 0
[4], 4 => 1
[0, 0, null, 0], 0 => 6
[5, -5, 5, 5, null, -5], 0 => 3
[2, -1, 3, 4, null, -3, 1], 3 => 2
[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 4 => 56

Hint: Along one way from the root, this is a question about runs in a list.
Hint: Store how often each total from the root was seen, but only for nodes above you.
Approach: Keep the running total from the root. A run that ends here has the target sum if an earlier total on the same way equals the current one minus the target, so look that number up in a map of counts. Take your own total out of the map when you go back up, because other branches must not see it. Time O(n), memory O(height). Starting a new search at each node takes O(n * height).

```python
def downward_runs(root, target):
    seen = {0: 1}

    def walk(node, total):
        if not node:
            return 0
        total += node.val
        runs = seen.get(total - target, 0)
        seen[total] = seen.get(total, 0) + 1
        runs += walk(node.left, total) + walk(node.right, total)
        seen[total] -= 1
        return runs

    return walk(root, 0)
```

## Best path in a tree
Level: advanced
Function: best_path(root: tree) -> int

A path goes from node to node along the links and uses each node at most once. It does not have to pass through the root. Return the largest sum of values on any path with at least one node. Values can be negative, and the tree is not empty.

Cases:
[1, 2, 3] => 6
[-10, 9, 20, null, null, 15, 7] => 42
[-3] => -3
[2, -1] => 2
[5, 4, 8, 11, null, 13, 4, 7, 2, null, null, null, 1] => 48

Hint: At each node, a path can turn, using both sides. What can that node offer to its parent?
Hint: Ignore a side that would lower the sum.
Approach: For each node, work out the best path going down through at most one child. The best path that turns at this node uses both children. Return the one-sided value to the parent and keep the best turning sum on the side. Time O(n).

```python
def best_path(root):
    best = root.val

    def down(node):
        nonlocal best
        if not node:
            return 0
        left, right = max(down(node.left), 0), max(down(node.right), 0)
        best = max(best, node.val + left + right)
        return node.val + max(left, right)

    down(root)
    return best
```

## Two values that swapped places
Level: advanced
Function: swapped_values(root: tree) -> int[]

The tree was a binary search tree with different values: smaller ones on the left of each node, larger ones on the right. Then exactly two nodes swapped their values. Return the two swapped values, smaller one first. Aim for O(n) time.

Cases:
[4, 6, 2] => [2, 6]
[2, 3, 1] => [1, 3]
[1, 2] => [1, 2]
[5, 3, 9, 1, 4, 7, 8] => [8, 9]
[10, 5, 15, 2, 12, 7, 20] => [7, 12]
[6, 2, 8, null, null, 4] => [4, 6]
[8, 4, 12, 2, 6, 10, 14, 15, 3, 5, 7, 9, 11, 13, 1] => [1, 15]

Hint: Write the values of the tree in sorted walking order. What does a swap do to that list?
Hint: If the two values were neighbours in that list, you see only one drop. Otherwise you see two.
Approach: An in-order walk of a correct tree only goes up. After a swap there are one or two drops, where a value is larger than the next one. The first wrong value is the larger one of the first drop, and the second wrong value is the smaller one of the last drop. With one drop, both come from the same place. Time O(n), memory O(height). Looking only for two drops misses the case of neighbours.

```python
def swapped_values(root):
    before = high = low = None

    def walk(node):
        nonlocal before, high, low
        if not node:
            return
        walk(node.left)
        if before is not None and before > node.val:
            if high is None:
                high = before
            low = node.val
        before = node.val
        walk(node.right)

    walk(root)
    return [low, high]
```

## Lamps in a cave
Level: advanced
Function: lamps_needed(root: tree) -> int

The nodes of the tree are rooms and the links are tunnels. A lamp in a room lights that room, the room above it and the rooms directly below it. Return the smallest number of lamps that lights every room. An empty tree needs 0.

Cases:
[1, 2, 3] => 1
[1, 2, null, 3, 4] => 1
[] => 0
[9] => 1
[1, 2, null, 3, null, 4, null, 5, null, 6, null, 7] => 3
[1, 2, 3, 4, 5, 6, 7] => 2
[1, 2, 3, null, 4, null, null, 5, 6, null, 7] => 3
[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] => 37

Hint: Is it ever a good idea to put a lamp in a room at the very bottom?
Hint: Going up from the bottom, each room can tell the one above whether it has a lamp, is lit, or is still dark.
Approach: Decide from the bottom up. If a room below is still dark, this room must get a lamp. If a room below has a lamp, this one is lit. Otherwise it stays dark and leaves the decision to the room above, which can light more rooms. An empty place counts as lit. If the root stays dark at the end, it needs its own lamp. Time O(n), memory O(height). The choice is safe because a lamp higher up never lights fewer dark rooms.

```python
def lamps_needed(root):
    dark, lit, lamp = 0, 1, 2
    lamps = 0

    def visit(room):
        nonlocal lamps
        if not room:
            return lit
        below = (visit(room.left), visit(room.right))
        if dark in below:
            lamps += 1
            return lamp
        return lit if lamp in below else dark

    return lamps + 1 if visit(root) == dark else lamps
```
