---
title: Linked lists
level: basic
---

## Singly linked lists from scratch
An array must keep its items side by side, so an insert at the front moves everything. A **linked list** gives up that rule. Each item lives in its own small object, a **node**, anywhere in memory. A node holds the value and a link to the next node. The list itself only remembers the first node, called the **head**. The last node links to nothing, which is `None` in Python and `null` in many languages.

```text
head
 |
 v
+----+---+    +----+---+    +----+------+
| 7  | o-|--> | 3  | o-|--> | 9  | None |
+----+---+    +----+---+    +----+------+
```

### Building it

The class below also remembers the last node, the **tail**, and the size. With a tail, adding at the end is O(1).

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


class LinkedList:
    def __init__(self):
        self.head = self.tail = None
        self.size = 0

    def push_front(self, value):
        self.head = Node(value, self.head)
        if self.tail is None:
            self.tail = self.head
        self.size += 1

    def push_back(self, value):
        node = Node(value)
        if self.tail is None:
            self.head = node
        else:
            self.tail.next = node
        self.tail = node
        self.size += 1

    def pop_front(self):
        if self.head is None:
            raise IndexError("the list is empty")
        value = self.head.value
        self.head = self.head.next
        if self.head is None:
            self.tail = None
        self.size -= 1
        return value

    def __iter__(self):
        node = self.head
        while node is not None:
            yield node.value
            node = node.next


line = LinkedList()
line.push_back(3)
line.push_back(9)
line.push_front(7)
print(list(line), line.size)
print(line.pop_front(), list(line))
```

Output:
```text
[7, 3, 9] 3
7 [3, 9]
```

Look at the special cases, since they are where people make mistakes. When the list is empty, the first node becomes both head and tail. When the last node goes, the tail must become `None` too. A forgotten tail would point at a node that is no longer in the list, and the next `push_back` would add to a dead node.

### Inserting and deleting in the middle

If you hold the node **before** the place, an insert changes two links. The order of the two lines matters.

```text
insert 5 after node 3

step 1: new.next = node3.next        3 ------> 9
                                          5 -> 9

step 2: node3.next = new             3 -> 5 -> 9
```

If you did step 2 first, the link to 9 would be lost, and the rest of the list with it. The rule is: **save or connect the rest before you overwrite a link**.

A delete also needs the node before, because its link must jump over the removed node: `before.next = before.next.next`. In a singly linked list you cannot step back, so you must stop one node early.

### Costs

| Operation | Array | Singly linked list |
|---|---|---|
| read item i | O(1) | O(i), walk from the head |
| find a value | O(n) | O(n) |
| insert or delete at the front | O(n) | O(1) |
| insert at the end | O(1) amortized | O(1) with a tail |
| delete at the end | O(1) | O(n), find the node before |
| insert after a known node | O(n) | O(1) |
| extra memory | free places | one link per item |

"Insert in the middle is O(1)" is only half of the truth. The change of the links is O(1). Finding the place is O(n), unless you already hold the node.

Nodes are also slower to walk through than arrays, because they are scattered in memory. In everyday programs a dynamic array is usually the better list. Linked lists earn their place inside other structures: the chains of a hash table, the order of use in a cache, a queue, or the lists of free memory blocks in an operating system.

### The dummy node

Deleting all nodes with a given value looks simple, but the head may have to go too, perhaps several times. A trick removes the special case: put a **dummy node** in front of the head. Now every real node has a node before it.

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_items(items):
    head = None
    for value in reversed(items):
        head = Node(value, head)
    return head


def to_items(node):
    items = []
    while node:
        items.append(node.value)
        node = node.next
    return items


def remove_all(head, unwanted):
    dummy = Node(None, head)
    before = dummy
    while before.next:
        if before.next.value == unwanted:
            before.next = before.next.next
        else:
            before = before.next
    return dummy.next


print(to_items(remove_all(from_items([4, 4, 1, 4, 2]), 4)))
print(to_items(remove_all(from_items([4, 4]), 4)))
```

Output:
```text
[1, 2]
[]
```

After a delete, `before` stays where it is, because the new next node has not been checked yet. The function returns `dummy.next`, since the old head may be gone. The helpers `from_items` and `to_items` make testing easy, and later lessons use them again.

### Exercise

Write `insert_sorted(head, value)`. The list is sorted. Insert the value so that it stays sorted, and return the head. Test it with 1, 4 and 9 and the new values 0, 5 and 10. You can use `Node`, `from_items` and `to_items` from above.

### Solution

```python
def insert_sorted(head, value):
    dummy = Node(None, head)
    before = dummy
    while before.next and before.next.value < value:
        before = before.next
    before.next = Node(value, before.next)
    return dummy.next
```

For 0 the loop does not run, and the new node goes right after the dummy, so it becomes the head. For 5 the loop stops at 4. For 10 it stops at the last node, and the new node gets `None` as its next. One piece of code handles all three cases. The result is 0, 1, 4, 5, 9, 10.

### Key points

- A linked list stores nodes anywhere in memory and connects them with links.
- Changing links is O(1), but finding a place is O(n).
- Connect the new node to the rest before you overwrite the old link.
- A dummy node in front of the head removes special cases.

### Questions

Question: When is a linked list better than an array?
Answer: When you often insert or remove at the front or next to a node that you already hold, and you do not need access by position. It also never has to copy everything to grow. For most other work an array is faster, because of index access and the cache.

Question: Why does deleting the last node of a singly linked list take O(n), even with a tail pointer?
Answer: The node before the tail must become the new tail, and its link must be set to None. A singly linked list has no link back, so you must walk from the head to find it. A doubly linked list solves this.

Question: You are given only a node in the middle of a singly linked list, not the head. How can you delete it?
Answer: Copy the value of the next node into this node and then skip the next node. The effect is the same, in O(1). It does not work for the last node, and it breaks code that holds a reference to the next node.

Question: What does a dummy node give you?
Answer: A node in front of the head, so that every real node has a predecessor. Inserting or deleting at the head then uses the same code as everywhere else. At the end you return dummy.next.

## Doubly linked and circular lists
A singly linked list can only go forward. To remove a node, you must know the one before it. In a **doubly linked list**, each node has two links, `next` and `prev`. So you can walk both ways, and a node can be removed when you hold nothing but the node itself.

```text
        +---+    +---+    +---+
None <--| A |<-->| B |<-->| C |--> None
        +---+    +---+    +---+
```

The price is a second link per node and more work for each change. Each insert changes four links, and forgetting one of them gives a list that is right in one direction and wrong in the other.

### Sentinels

The special cases for an empty list, the first node and the last node make the code long. Two helper nodes, called **sentinels**, remove them. One stands before the first real node, and one after the last. They are always there and hold no data.

```text
empty:     [head] <--> [tail]
one item:  [head] <--> [ A ] <--> [tail]
```

Now every real node always has a neighbor on both sides. Two small functions do everything.

```python
class Node:
    def __init__(self, value=None):
        self.value = value
        self.prev = self.next = None


class DoublyLinkedList:
    def __init__(self):
        self.head, self.tail = Node(), Node()
        self.head.next, self.tail.prev = self.tail, self.head

    def insert_after(self, place, node):
        node.prev, node.next = place, place.next
        place.next.prev = node
        place.next = node
        return node

    def remove(self, node):
        node.prev.next = node.next
        node.next.prev = node.prev
        node.prev = node.next = None
        return node.value

    def push_front(self, value):
        return self.insert_after(self.head, Node(value))

    def push_back(self, value):
        return self.insert_after(self.tail.prev, Node(value))

    def __iter__(self):
        node = self.head.next
        while node is not self.tail:
            yield node.value
            node = node.next

    def __reversed__(self):
        node = self.tail.prev
        while node is not self.head:
            yield node.value
            node = node.prev


pages = DoublyLinkedList()
pages.push_back("home")
help_page = pages.push_back("help")
pages.push_back("cart")
pages.remove(help_page)
pages.push_front("login")
print(list(pages))
print(list(reversed(pages)))
```

Output:
```text
['login', 'home', 'cart']
['cart', 'home', 'login']
```

`push_back` returns the node, and the caller keeps it. That is the key to the O(1) removal: somebody must remember the node. In a cache, a hash table does this. It maps a key to the node, and the list keeps the order. You will build exactly that later.

In `insert_after`, the order of the lines matters again. The new node is connected first. Then the old neighbor gets its new `prev`, and it is reached through `place.next`. Only then is `place.next` changed.

> Test a doubly linked list in both directions. A missing `prev` link is invisible when you only walk forward.

### Costs

| Operation | Singly linked | Doubly linked |
|---|---|---|
| insert or delete at the front | O(1) | O(1) |
| delete at the end | O(n) | O(1) |
| delete a node you hold | O(n) in general | O(1) |
| walk backwards | no | yes |
| links per node | 1 | 2 |

Java's `LinkedList` and C++'s `std::list` are doubly linked. C++ also has `std::forward_list`, which is singly linked. Python has no linked list class in the standard library, but `collections.deque` covers most needs at the ends, and `OrderedDict` keeps a linked order inside.

### Circular lists

In a **circular linked list**, the last node links back to the first. There is no `None`. This fits everything that goes round: players who take turns, or programs that share a processor for a short time slice each.

```text
 +--> A --> B --> C --+
 |                    |
 +--------------------+
```

The danger is the loop `while node:`, which never ends here. Stop when you come back to the node where you started. An elegant form keeps only one pointer, to the **last** node. The first is then `last.next`, so both ends are reachable in O(1).

A classic problem uses this structure. People stand in a circle. Starting from the first, every k-th person leaves, until one is left. Who is it?

```python
class Node:
    def __init__(self, value):
        self.value = value
        self.next = self


def last_in_circle(names, k):
    last = None
    for name in names:
        node = Node(name)
        if last:
            node.next = last.next
            last.next = node
        last = node
    left = len(names)
    while left > 1:
        for _ in range((k - 1) % left):
            last = last.next
        print("out:", last.next.value)
        last.next = last.next.next
        left -= 1
    return last.value


print("stays:", last_in_circle(["Ana", "Bo", "Cy", "Di", "Ed"], 2))
```

Output:
```text
out: Bo
out: Di
out: Ana
out: Ed
stays: Cy
```

`last` always points to the person **before** the next one to count, so removing is a single link change. This costs O(n × k) steps at most. A formula finds the survivor in O(n) without a list, but the simulation is what the structure is for.

### Memory and ownership

Two links in both directions form a cycle: A points to B, and B points to A. In Python and Java the garbage collector handles this. In languages with manual memory or reference counting, such as C++ with `shared_ptr` or Swift, a cycle keeps itself alive and leaks memory. There, one direction uses a **weak** reference that does not count as an owner. In Rust, a doubly linked list is famously hard to write safely for the same reason.

### Exercise

Add a method `move_to_front(node)` to `DoublyLinkedList` that takes a node of the list and makes it the first one, in O(1). Then say what happens if the node is already the first.

### Solution

```python
def move_to_front(self, node):
    self.remove(node)
    self.insert_after(self.head, node)
```

If the node is already first, it is taken out and put back at the same place, so the result is right without a special case. The method uses the old node again and does not create a new one. That is important, because a hash table may hold a reference to this node.

### Key points

- A second link allows walking back and removing a known node in O(1).
- Two sentinel nodes remove the special cases at both ends.
- In a circular list, stop when you return to the start, since there is no end marker.
- Cycles of links need weak references in languages with reference counting.

### Questions

Question: Why can a doubly linked list delete a given node in O(1) and a singly linked list cannot?
Answer: To delete a node, the one before it must link to the one after it. A doubly linked node knows its predecessor. In a singly linked list you must walk from the head to find it, which is O(n).

Question: What are sentinel nodes for?
Answer: They stand before the first and after the last real node and are never removed. So each real node always has two neighbors, and inserts and deletes need no checks for an empty list or for the ends. The code gets shorter and has fewer bugs.

Question: How do you walk through a circular list without an endless loop?
Answer: Remember the node where you start, handle it, move on, and stop when you reach it again. A test for None never succeeds, because no node links to nothing. Handle the empty list first.

Question: Why do LRU caches use a doubly linked list and not an array for the order of use?
Answer: Each access moves one item to the front. In an array, that shifts all items in between, which is O(n). In a doubly linked list, the hash table gives the node, and moving it changes a few links in O(1).

## Reversing and merging linked lists
Interviewers like linked lists because they need no library, and a small mistake in the order of the links breaks everything. Two operations are the base of most questions: reversing a list and merging two sorted lists. Learn them so well that you can write them without thinking.

### Reversing

The links must point the other way. You walk through the list once and turn one link at a time. At each step you need three nodes: the one before, the current one, and the one after. You save the next node **before** you turn the link, because otherwise the rest of the list is lost.

```text
before = None, node = 1
        1 -> 2 -> 3 -> None

save 2, turn 1:    None <- 1    2 -> 3 -> None
save 3, turn 2:    None <- 1 <- 2    3 -> None
save None, turn 3: None <- 1 <- 2 <- 3
                                     new head
```

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_items(items):
    head = None
    for value in reversed(items):
        head = Node(value, head)
    return head


def to_items(node):
    items = []
    while node:
        items.append(node.value)
        node = node.next
    return items


def reverse(head):
    before = None
    node = head
    while node:
        after = node.next
        node.next = before
        before = node
        node = after
    return before


print(to_items(reverse(from_items([1, 2, 3]))))
print(to_items(reverse(None)))
```

Output:
```text
[3, 2, 1]
[]
```

The invariant: `before` is the head of the part that is already reversed, and `node` is the head of the part that is still to do. At the end nothing is left to do, so `before` is the new head. Time O(n), extra space O(1). A recursive version is short too, but it uses O(n) stack space, and in Python a list of a few thousand nodes breaks the recursion limit.

### Reversing only a part

Problem: reverse the nodes from position `first` to `last`, counted from 1. Walk to the node before the part. Then take the next node of the part again and again, and move it to the front of the part.

```python
def reverse_between(head, first, last):
    dummy = Node(None, head)
    before = dummy
    for _ in range(first - 1):
        before = before.next
    part_end = before.next
    for _ in range(last - first):
        moved = part_end.next
        part_end.next = moved.next
        moved.next = before.next
        before.next = moved
    return dummy.next
```

For the list 1 to 5 with first = 2 and last = 4, the list goes through these forms:

```text
1 -> 2 -> 3 -> 4 -> 5      before = 1, part_end = 2
1 -> 3 -> 2 -> 4 -> 5      3 moved to the front of the part
1 -> 4 -> 3 -> 2 -> 5      4 moved to the front of the part
```

`part_end` stays the same node all the time. It started as the first of the part and ends as the last.

### Merging two sorted lists

Compare the two heads, take the smaller one, and repeat. A dummy node saves the special case for the first node. When one list is empty, the rest of the other one is connected in a single step, because it is already sorted.

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def merge(a, b):
    dummy = last = Node(None)
    while a and b:
        if a.value <= b.value:
            last.next, a = a, a.next
        else:
            last.next, b = b, b.next
        last = last.next
    last.next = a or b
    return dummy.next


node = merge(Node(1, Node(4, Node(6))), Node(2, Node(4)))
while node:
    print(node.value, end=" ")
    node = node.next
print()
```

Output:
```text
1 2 4 4 6
```

No node is created. The old nodes are only connected in a new way, so the extra space is O(1). The time is O(n + m). The `<=` takes the item from the first list when both are equal, which keeps the original order of equal items. Such a merge is called **stable**.

### Sorting a linked list

Quick access by index is missing, so most array sorts do not fit. **Merge sort** fits very well: cut the list in the middle, sort both halves, merge them. The merge needs no extra array here. The time is O(n log n). The next lesson shows how to find the middle in one pass.

### Adding two numbers

Two numbers are stored as lists of digits, with the last digit first, so 342 is 2 -> 4 -> 3. Add them. This order is convenient, since written addition starts from the last digit as well. Walk through both lists and keep the carry.

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def add_numbers(a, b):
    dummy = last = Node(None)
    carry = 0
    while a or b or carry:
        total = carry + (a.value if a else 0) + (b.value if b else 0)
        carry, digit = divmod(total, 10)
        last.next = last = Node(digit)
        a = a.next if a else None
        b = b.next if b else None
    return dummy.next


node = add_numbers(Node(2, Node(4, Node(9))), Node(5, Node(6)))
digits = []
while node:
    digits.append(node.value)
    node = node.next
print(digits)
```

Output:
```text
[7, 0, 0, 1]
```

This is 942 + 65 = 1007. The condition `or carry` creates the last digit. Without it the answer would be 007.

> `last.next = last = Node(digit)` assigns from left to right in Python: first the old `last` gets its link, then `last` moves. In other languages, write two lines.

### Exercise

Write `swap_pairs(head)`, which swaps each pair of neighbors by changing links, not values. 1, 2, 3, 4, 5 becomes 2, 1, 4, 3, 5.

### Solution

```python
def swap_pairs(head):
    dummy = Node(None, head)
    before = dummy
    while before.next and before.next.next:
        first = before.next
        second = first.next
        first.next = second.next
        second.next = first
        before.next = second
        before = first
    return dummy.next
```

The names `first` and `second` hold both nodes, so no link can be lost, and the three link changes are easy to check on paper. After the swap, `first` stands behind `second`, so it is the node before the next pair. A single node at the end stays where it is.

### Key points

- To reverse, save the next node, turn the link, and move both pointers on.
- To merge, take the smaller head each time and connect the rest at the end.
- Both use O(1) extra space, because they change links and create no nodes.
- Draw three nodes on paper and give every node you still need a name before you change a link.

### Questions

Question: Reverse a singly linked list. What are the time and the space?
Answer: Walk through the list with a pointer to the previous node. At each node save the next one, point the link back, and move on. At the end the previous pointer is the new head. It takes O(n) time and O(1) space, while a recursive version needs O(n) stack space.

Question: Why is merge sort a good choice for linked lists?
Answer: It only needs to walk forward, and it never needs access by index. The merge step changes links, so no extra array is needed. The time is O(n log n) in every case, and the sort is stable.

Question: What goes wrong if you write `node.next = before` before you save the next node?
Answer: The only link to the rest of the list is overwritten. Every later node becomes unreachable, and the walk goes backwards or stops. So the next node must be saved in a variable first.

## Fast and slow pointers
Some questions seem to need the length of a list, or a second pass. Two pointers that move at different speeds answer them in one pass, with no extra memory. The **slow** pointer goes one node per step, and the **fast** one goes two.

### The middle of a list

When the fast pointer reaches the end, the slow one has gone half of the way.

```text
step 0   1 -> 2 -> 3 -> 4 -> 5
         sf
step 1   1 -> 2 -> 3 -> 4 -> 5
              s    f
step 2   1 -> 2 -> 3 -> 4 -> 5
                   s         f      fast is at the last node: stop
```

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_items(items):
    head = None
    for value in reversed(items):
        head = Node(value, head)
    return head


def middle(head):
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
    return slow


print(middle(from_items([1, 2, 3, 4, 5])).value)
print(middle(from_items([1, 2, 3, 4])).value)
```

Output:
```text
3
3
```

The loop needs both tests. `fast` can be `None` with an even number of nodes, and `fast.next` can be `None` with an odd number. With four nodes there are two middles, and this version returns the second. To cut a list in two halves for merge sort, you want the first. Start with `fast = head.next` for that.

### Is there a cycle?

A broken list may have a link that points back, so a walk never ends. How do you find out? You could store every visited node in a set, which is O(n) memory. Or let the two pointers run. If there is an end, the fast one reaches it. If there is a cycle, both end up inside it, and the fast one gains one node per step on the slow one. So the distance between them shrinks by one each step, and they must meet. The fast pointer cannot jump over the slow one, because the distance goes down by exactly one.

```text
1 -> 2 -> 3 -> 4
          ^    |
          |    v
          6 <- 5
```

### Where does the cycle start?

After they meet, there is a surprising second step: put one pointer back at the head, and let both move one node at a time. They meet at the first node of the cycle.

Here is why. Let `a` be the number of steps from the head to the start of the cycle, `b` the steps from there to the meeting point, and `c` the length of the cycle. The slow pointer went `a + b` steps. The fast one went twice as far, so `2(a + b)`. The extra distance, `a + b`, must be a whole number of rounds, so it is a multiple of `c`. Now take the slow pointer at the meeting point and let it go `a` more steps. It has then gone `b + a` steps inside the cycle, counted from the start of the cycle. That is a whole number of rounds, so it stands at the start. The pointer from the head also needs exactly `a` steps to get there. So they meet there.

```python
class Node:
    def __init__(self, value):
        self.value = value
        self.next = None


def cycle_start(head):
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            slow = head
            while slow is not fast:
                slow = slow.next
                fast = fast.next
            return slow
    return None


nodes = [Node(n) for n in range(1, 7)]
for a, b in zip(nodes, nodes[1:]):
    a.next = b
print(cycle_start(nodes[0]))
nodes[5].next = nodes[2]
print(cycle_start(nodes[0]).value)
```

Output:
```text
None
3
```

Compare nodes with `is`, not by their values, since two different nodes can hold the same value.

### The n-th node from the end

Send one pointer n nodes ahead. Then move both one step at a time. When the first is at the end, the second is n nodes behind. This is a fixed gap instead of a different speed.

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def remove_from_end(head, n):
    dummy = Node(None, head)
    ahead = behind = dummy
    for _ in range(n):
        ahead = ahead.next
    while ahead.next:
        ahead = ahead.next
        behind = behind.next
    behind.next = behind.next.next
    return dummy.next


node = remove_from_end(Node(1, Node(2, Node(3, Node(4)))), 2)
while node:
    print(node.value)
    node = node.next
```

Output:
```text
1
2
4
```

Both start at the dummy, so `behind` stops at the node **before** the one to remove. That also covers the case in which the head itself must go.

### Putting the pieces together

Is a linked list a palindrome, in O(1) extra space? Find the middle, reverse the second half, and compare the halves node by node. This uses two tools you already have. Another common question is to reorder 1, 2, 3, 4, 5 into 1, 5, 2, 4, 3. It is again: middle, reverse the second half, then merge the halves by taking one node from each in turn.

Where do two lists meet, if they share the same end? Walk through both, and when a pointer reaches the end, let it continue at the head of the **other** list. Both then walk the same total distance, so they arrive at the shared node together, or both at `None`.

> The same idea works without a list. Any function that maps a value to a next value, applied again and again to a finite set, ends in a cycle. This is how you find a repeated number in an array of n + 1 numbers from 1 to n without extra memory.

### Exercise

Write `is_palindrome(head)` with O(1) extra space. 1, 2, 2, 1 gives True, 1, 2, 3 gives False.

### Solution

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def is_palindrome(head):
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
    back = None
    while slow:
        slow.next, back, slow = back, slow, slow.next
    while back:
        if head.value != back.value:
            return False
        head, back = head.next, back.next
    return True


print(is_palindrome(Node(1, Node(2, Node(2, Node(1))))))
print(is_palindrome(Node(1, Node(2, Node(3)))))
```

Output:
```text
True
False
```

The function changes the list that it was given. Say this in an interview, and offer to reverse the second half again before you return.

### Key points

- With speeds 1 and 2, the slow pointer is in the middle when the fast one is at the end.
- In a cycle the distance shrinks by one per step, so the pointers must meet.
- After the meeting, one pointer from the head and one from the meeting point reach the start of the cycle together.
- A fixed gap between two pointers finds the n-th node from the end.

### Questions

Question: How do you detect a cycle in a linked list with O(1) memory?
Answer: Move one pointer by one node and another by two. If the fast one reaches the end, there is no cycle. If there is one, both enter it, and the distance shrinks by one each step, so they meet. The time is O(n).

Question: Could the fast pointer jump over the slow one inside the cycle?
Answer: No. Each step the fast one comes exactly one node closer to the slow one. A distance that goes down by one reaches zero and does not skip it, so they meet on the same node.

Question: How do you remove the n-th node from the end in one pass?
Answer: Start two pointers at a dummy node and move the first n nodes ahead. Then move both until the first is at the last node. The second then stands just before the node to remove, and one link change finishes the work.

Question: When would you use a hash set instead of fast and slow pointers?
Answer: When memory is not a concern and clear code matters more, or when you also need to know which nodes were visited. The set needs O(n) memory. The pointers need O(1), and that is usually the follow-up question.
