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
