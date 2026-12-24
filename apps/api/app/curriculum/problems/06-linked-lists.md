---
title: Linked lists
summary: Change links in the right order, and find places with two runners.
---

## Reverse a linked list
Level: basic
Function: reverse_list(head: list) -> list

Reverse the linked list that starts at `head` and return the new first node.

Cases:
[1, 2, 3, 4, 5] => [5, 4, 3, 2, 1]
[1, 2] => [2, 1]
[7] => [7]
[] => []

Hint: Before you change a link, save where it pointed.
Approach: Walk along the list and point each node at the one before it. Keep three references: previous, current and next. Time O(n), no extra memory.

```python
def reverse_list(head):
    previous = None
    while head:
        head.next, previous, head = previous, head, head.next
    return previous
```

## Join two sorted lists
Level: basic
Function: merge_lists(first: list, second: list) -> list

Both linked lists are sorted from small to large. Join them into one sorted list and return its first node.

Cases:
[1, 2, 4], [1, 3, 4] => [1, 1, 2, 3, 4, 4]
[], [] => []
[], [0] => [0]
[5], [1, 2, 6] => [1, 2, 5, 6]
[-3, 9], [] => [-3, 9]

Hint: A dummy node at the start saves you from treating the first node differently.
Approach: Always attach the smaller of the two front nodes, then attach whatever is left. Time O(n + m), no new nodes besides the dummy.

```python
def merge_lists(first, second):
    dummy = tail = ListNode()
    while first and second:
        if first.val <= second.val:
            tail.next, first = first, first.next
        else:
            tail.next, second = second, second.next
        tail = tail.next
    tail.next = first or second
    return dummy.next
```

## Start from the middle
Level: basic
Function: second_half(head: list) -> list

Return the linked list from its middle node to the end. If there are two middle nodes, start from the second one. An empty list stays empty. Try to do it in one pass, without counting the nodes first.

Cases:
[4, 8, 1, 6, 3] => [1, 6, 3]
[4, 8, 1, 6] => [1, 6]
[] => []
[5] => [5]
[5, 6] => [6]
[2, 2, 2] => [2, 2]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59] => [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59]

Hint: One runner takes one step while the other takes two.
Approach: A slow and a fast pointer start together. When the fast one cannot take two more steps, the slow one has done half of the way. Time O(n), memory O(1). Test a list with one and with two nodes, because the loop condition decides which of the two middle nodes you get.

```python
def second_half(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
    return slow
```

## Remove every node with a value
Level: basic
Function: remove_value(head: list, value: int) -> list

Remove all nodes that hold `value` and return the first node of the list that is left.

Cases:
[3, 7, 3, 5], 3 => [7, 5]
[1, 2], 9 => [1, 2]
[], 1 => []
[6, 6, 6], 6 => []
[1, 4, 4], 4 => [1]
[-2, 0, -2, -2, 8], -2 => [0, 8]
[0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3], 3 => [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2]

Hint: To remove a node you must stand on the one before it.
Hint: The first node has none before it. How can you give it one?
Approach: Put a dummy node in front of the list and look at the next node each time. If it holds the value, jump over it and stay where you are, because the node after it may hold the value as well. Otherwise move on. Time O(n), memory O(1). Without the dummy node, matches at the start need their own code.

```python
def remove_value(head, value):
    dummy = node = ListNode(0, head)
    while node.next:
        if node.next.val == value:
            node.next = node.next.next
        else:
            node = node.next
    return dummy.next
```

## A list that mirrors itself
Level: basic
Function: is_mirrored_list(head: list) -> bool

Return true if the values of the linked list read the same from the front and from the back. An empty list counts as true. Try to use no extra list.

Cases:
[4, 1, 1, 4] => true
[4, 1, 4, 1] => false
[] => true
[9] => true
[2, 3] => false
[5, 0, 5] => true
[1, 2, 3, 3, 2, 2] => false
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] => true

Hint: You cannot walk backwards, but you know how to reverse a list.
Approach: Find the middle with a slow and a fast pointer, reverse the second half, and compare both halves node by node. If the count is odd, the middle node may belong to either half without harm. Time O(n), memory O(1). Copying the values into a normal list is easier and also O(n), but needs O(n) memory. In real code, reverse the half again afterwards, so the caller gets the list back unchanged.

```python
def is_mirrored_list(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
    back = None
    while slow:
        slow.next, back, slow = back, slow, slow.next
    while back:
        if head.val != back.val:
            return False
        head, back = head.next, back.next
    return True
```

## Remove a node from the end
Level: intermediate
Function: remove_from_end(head: list, n: int) -> list

Remove the node that is number `n` from the end, where the last node is number 1. Return the first node of the list. `n` is always valid. Try to do it in one pass.

Cases:
[1, 2, 3, 4, 5], 2 => [1, 2, 3, 5]
[1], 1 => []
[1, 2], 1 => [1]
[1, 2], 2 => [2]
[4, 8, 15, 16], 4 => [8, 15, 16]

Hint: Let one runner start n steps ahead of the other.
Hint: Removing the first node is the special case. A dummy node solves it.
Approach: Move a fast pointer n steps ahead, then move both until the fast one is at the end. The slow one stops just before the node to remove. Time O(n), one pass.

```python
def remove_from_end(head, n):
    dummy = ListNode(0, head)
    slow = fast = dummy
    for _ in range(n):
        fast = fast.next
    while fast.next:
        slow, fast = slow.next, fast.next
    slow.next = slow.next.next
    return dummy.next
```

## Add two long numbers
Level: intermediate
Function: add_long(first: list, second: list) -> list

Each linked list holds the digits of a whole number, one digit per node, with the last digit first. So 507 is the list 7, 0, 5. Return the sum of both numbers in the same form. The numbers have no zeros in front, except for 0 itself, which is one node with 0. They can have more digits than a normal integer can hold.

Cases:
[7, 0, 5], [5, 1] => [2, 2, 5]
[9, 9], [1] => [0, 0, 1]
[0], [0] => [0]
[0], [3, 8] => [3, 8]
[5], [5] => [0, 1]
[1, 2, 3, 4], [9, 9] => [0, 2, 4, 4]
[9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9], [1] => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]
[8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4, 8, 6, 4], [7, 3, 5, 9, 7, 3, 5, 9, 7, 3, 5, 9, 7, 3, 5, 9, 7, 3, 5, 9, 7, 3, 5, 9, 7, 3, 5, 9, 7, 3, 5, 9, 7, 3, 5, 9, 7, 3, 5, 9] => [5, 0, 0, 8, 4, 8, 3, 6, 2, 2, 2, 4, 6, 0, 0, 8, 4, 8, 3, 6, 2, 2, 2, 4, 6, 0, 0, 8, 4, 8, 3, 6, 2, 2, 2, 4, 6, 0, 0, 8, 7, 4, 8, 6, 4]

Hint: Add on paper starts at the last digit. Here it comes first.
Hint: When can the result be longer than both numbers?
Approach: Walk both lists together, add the two digits and the carry, write the last digit of the sum and keep the rest as the new carry. A list that has ended counts as 0, and the loop goes on while a digit or a carry is left. Time O(n + m). Forgetting the final carry is the classic mistake, and turning the lists into numbers fails when they do not fit.

```python
def add_long(first, second):
    dummy = tail = ListNode()
    carry = 0
    while first or second or carry:
        if first:
            carry += first.val
            first = first.next
        if second:
            carry += second.val
            second = second.next
        tail.next = ListNode(carry % 10)
        tail = tail.next
        carry //= 10
    return dummy.next
```

## Turn the carousel
Level: intermediate
Function: turn_list(head: list, steps: int) -> list

One step moves the last node of the linked list to the front. Return the list after `steps` steps. `steps` is zero or more and can be much larger than the list.

Cases:
[4, 8, 1, 6, 3], 2 => [6, 3, 4, 8, 1]
[7, 8], 3 => [8, 7]
[], 4 => []
[6], 1000000000 => [6]
[1, 2, 3], 0 => [1, 2, 3]
[1, 2, 3], 3 => [1, 2, 3]
[4, 9, 4, 9, 1], 2000000001 => [1, 4, 9, 4, 9]
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49], 1234567 => [33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]

Hint: What does the list look like after as many steps as it has nodes?
Hint: Join the two ends first. Then you only need to choose where to cut.
Approach: Count the nodes, link the last node to the first, and cut the ring at the right place. Only the remainder of steps divided by the length matters, and the new last node is number length - remainder. Time O(n), memory O(1). Doing the steps one by one takes O(n * steps), which never ends for large values. An empty list must be handled before you divide by its length.

```python
def turn_list(head, steps):
    if not head:
        return None
    length, last = 1, head
    while last.next:
        length, last = length + 1, last.next
    last.next = head
    for _ in range(length - steps % length):
        last = last.next
    head, last.next = last.next, None
    return head
```

## Reverse only a part
Level: intermediate
Function: reverse_part(head: list, first: int, last: int) -> list

Reverse the nodes from place `first` to place `last`, both included, and leave the others where they are. Places are counted from 1, and `1 <= first <= last <= length`. Try to do it in one pass by changing links.

Cases:
[7, 1, 8, 3, 5], 2, 4 => [7, 3, 8, 1, 5]
[6, 7], 1, 2 => [7, 6]
[3], 1, 1 => [3]
[1, 2, 3], 2, 2 => [1, 2, 3]
[1, 2, 3, 4], 1, 3 => [3, 2, 1, 4]
[1, 2, 3, 4], 3, 4 => [1, 2, 4, 3]
[5, 5, 1, 5], 2, 4 => [5, 5, 1, 5]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50], 7, 45 => [1, 2, 3, 4, 5, 6, 45, 44, 43, 42, 41, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 46, 47, 48, 49, 50]

Hint: Find the node just before the part. It stays in place all the time.
Hint: Take the node after the turned part and put it at the front of the part, again and again.
Approach: Walk to the node before the part, using a dummy node in case the part starts at the front. The first node of the part will end up last. Repeatedly take the node behind it and link it in right after the node before the part. After last - first moves the part is reversed. Time O(n), memory O(1), and nothing has to be joined again at the end.

```python
def reverse_part(head, first, last):
    dummy = before = ListNode(0, head)
    for _ in range(first - 1):
        before = before.next
    tail = before.next
    for _ in range(last - first):
        moved = tail.next
        tail.next = moved.next
        moved.next = before.next
        before.next = moved
    return dummy.next
```

## Small ones to the front
Level: intermediate
Function: small_first(head: list, limit: int) -> list

Move all nodes with a value smaller than `limit` in front of all the others. Inside both groups, keep the nodes in the order they had before. Return the first node.

Cases:
[6, 1, 8, 2, 5], 5 => [1, 2, 6, 8, 5]
[3, 2], 9 => [3, 2]
[], 0 => []
[4], 4 => [4]
[7, 7, 7], 1 => [7, 7, 7]
[5, 4, 3, 2, 1], 3 => [2, 1, 5, 4, 3]
[0, -1, 0, -2, 0], 0 => [-1, -2, 0, 0, 0]
[41, 65, 79, 1, 33, 19, 96, 25, 33, 11, 25, 65, 7, 76, 24, 64, 3, 88, 67, 46, 58, 97, 16, 44, 82, 21, 4, 44, 77, 3, 49, 82, 74, 24, 19, 41, 55, 57, 12, 84, 2, 31, 77, 18, 19, 31, 94, 65, 45, 38, 74, 2, 32, 44, 26, 50, 3, 8, 12, 31], 50 => [41, 1, 33, 19, 25, 33, 11, 25, 7, 24, 3, 46, 16, 44, 21, 4, 44, 3, 49, 24, 19, 41, 12, 2, 31, 18, 19, 31, 45, 38, 2, 32, 44, 26, 3, 8, 12, 31, 65, 79, 96, 65, 76, 64, 88, 67, 58, 97, 82, 77, 82, 74, 55, 57, 84, 77, 94, 65, 74, 50]

Hint: Build two lists while you walk, then join them.
Approach: Use two dummy nodes, one for the small values and one for the rest, and hang each node at the end of its list. At the end, link the small list to the other one. Time O(n), and only two extra nodes. The end of the second list must be cut off: its last node may still point at an earlier node, which would make a circle.

```python
def small_first(head, limit):
    small_dummy = small = ListNode()
    other_dummy = other = ListNode()
    while head:
        if head.val < limit:
            small.next = small = head
        else:
            other.next = other = head
        head = head.next
    other.next = None
    small.next = other_dummy.next
    return small_dummy.next
```

## Sort the chain
Level: intermediate
Function: sort_chain(head: list) -> list

Sort the linked list from small to large and return its first node. Aim for O(n log n) time, and change the links instead of copying the values into a normal list.

Cases:
[5, 2, 9, 1] => [1, 2, 5, 9]
[3, 3, 1] => [1, 3, 3]
[] => []
[8] => [8]
[2, 1] => [1, 2]
[1, 2, 3, 4] => [1, 2, 3, 4]
[0, -7, 0, 6, -7] => [-7, -7, 0, 0, 6]
[-425, 300, 108, 256, -310, -148, 215, 57, 134, -117, -186, 257, 234, 201, 113, -368, 499, 219, 211, -149, -262, -111, -354, 148, -473, 208, 326, -273, -34, 328, -487, -43, -430, 290, -198, -407, 17, -175, 243, -482, 393, -74, 404, -240, -225, -145, -121, -275, -118, 372, -1, 150, -246, -142, 107, 9, 213, -311, -193, 464, -83, 427, 367, 85, -157, -343, -36, 476, 395, -279, -458, -444, -163, -72, -438, -114, -426, 370, 440, -350] => [-487, -482, -473, -458, -444, -438, -430, -426, -425, -407, -368, -354, -350, -343, -311, -310, -279, -275, -273, -262, -246, -240, -225, -198, -193, -186, -175, -163, -157, -149, -148, -145, -142, -121, -118, -117, -114, -111, -83, -74, -72, -43, -36, -34, -1, 9, 17, 57, 85, 107, 108, 113, 134, 148, 150, 201, 208, 211, 213, 215, 219, 234, 243, 256, 257, 290, 300, 326, 328, 367, 370, 372, 393, 395, 404, 427, 440, 464, 476, 499]

Hint: Which sorting method never needs to jump to a position?
Hint: You already know how to cut a list in the middle and how to join two sorted lists.
Approach: Merge sort fits linked lists well: find the middle with a slow and a fast pointer, cut the list there, sort both halves, and join them by always taking the smaller front node. Time O(n log n), memory O(log n) for the calls. Start the fast pointer one node ahead. Otherwise a list of two nodes is never cut and the calls never end.

```python
def sort_chain(head):
    if not head or not head.next:
        return head
    slow, fast = head, head.next
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
    second, slow.next = slow.next, None
    first, second = sort_chain(head), sort_chain(second)
    dummy = tail = ListNode()
    while first and second:
        if first.val <= second.val:
            tail.next, first = first, first.next
        else:
            tail.next, second = second, second.next
        tail = tail.next
    tail.next = first or second
    return dummy.next
```

## Where the walk starts to repeat
Level: intermediate
Function: loop_start(following: int[]) -> int

The nodes of a linked list are numbered from 0, and the list starts at node 0. `following[i]` is the node after node `i`, or -1 if node `i` is the last one. Return the first node on the walk that is visited a second time, or -1 if the walk ends. Some nodes may never be reached. Try to use O(1) extra memory.

Cases:
[1, 2, 3, 1] => 1
[1, 2, -1] => -1
[-1] => -1
[2, 0, 1] => 0
[3, 1, 1, 2, 0] => 1
[4, -1, 1, 2, 3] => -1
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 37] => 37
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, -1] => -1

Hint: Send two runners with different speeds. What happens if there is a loop?
Hint: After they meet, start a second slow runner at node 0.
Approach: A slow runner takes one step and a fast one takes two. If the fast one reaches the end, there is no loop. If they meet, restart one runner at node 0 and move both one step at a time: they meet at the start of the loop. When the slow runner has done d steps, the fast one has done 2d, so d is a multiple of the loop length. Let a be the distance from node 0 to the loop. After a more steps the first runner has done d + a steps, which ends at the start of the loop, exactly where the restarted runner is after a steps. Time O(n), memory O(1). A set of visited nodes is simpler but needs O(n) memory.

```python
def loop_start(following):
    slow = fast = 0
    while True:
        slow = following[slow]
        fast = following[fast]
        if fast != -1:
            fast = following[fast]
        if fast == -1:
            return -1
        if slow == fast:
            break
    slow = 0
    while slow != fast:
        slow, fast = following[slow], following[fast]
    return slow
```

## Fold a list together
Level: advanced
Function: fold_list(head: list) -> list

Reorder the list to first, last, second, second last, and so on. Change the links, not the values, and use no extra list.

Cases:
[1, 2, 3, 4] => [1, 4, 2, 3]
[1, 2, 3, 4, 5] => [1, 5, 2, 4, 3]
[1] => [1]
[1, 2] => [1, 2]
[] => []

Hint: Split the work into steps you already know: find the middle, reverse, join.
Approach: Find the middle with a slow and a fast pointer, cut the list there, reverse the second half and take nodes from the two halves in turn. Time O(n), no extra memory.

```python
def fold_list(head):
    if not head:
        return None
    slow = fast = head
    while fast.next and fast.next.next:
        slow, fast = slow.next, fast.next.next
    second, slow.next = slow.next, None
    previous = None
    while second:
        second.next, previous, second = previous, second, second.next
    first, second = head, previous
    while second:
        first.next, first = second, first.next
        second.next, second = first, second.next
    return head
```

## Reverse the list in groups
Level: advanced
Function: reverse_groups(head: list, size: int) -> list

Cut the linked list into groups of `size` neighbouring nodes, starting at the front, and reverse each group. If the last group has fewer nodes, leave it as it is. Return the first node. `size` is at least 1. Change the links and use no extra list.

Cases:
[6, 1, 8, 3, 9], 2 => [1, 6, 3, 8, 9]
[5, 4, 9, 1, 7, 2], 3 => [9, 4, 5, 2, 7, 1]
[], 3 => []
[1, 2], 3 => [1, 2]
[4, 5, 6], 1 => [4, 5, 6]
[1, 2, 3, 4], 4 => [4, 3, 2, 1]
[7, 7, 8, 8, 9], 4 => [8, 8, 7, 7, 9]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47], 5 => [5, 4, 3, 2, 1, 10, 9, 8, 7, 6, 15, 14, 13, 12, 11, 20, 19, 18, 17, 16, 25, 24, 23, 22, 21, 30, 29, 28, 27, 26, 35, 34, 33, 32, 31, 40, 39, 38, 37, 36, 45, 44, 43, 42, 41, 46, 47]

Hint: Before you turn a group, check that it is complete.
Hint: The first node of a group becomes its last one, and the next group hangs on it.
Approach: From the node before a group, walk `size` steps to see if the group is complete, and stop if it is not. Then reverse the group with its links, starting with the node after the group as the first target. The old first node is now the last of the group and becomes the node before the next group. Each node is touched twice, so the time is O(n), and the memory is O(1).

```python
def reverse_groups(head, size):
    dummy = before = ListNode(0, head)
    while True:
        last = before
        for _ in range(size):
            last = last.next
            if not last:
                return dummy.next
        after = last.next
        first = node = before.next
        previous = after
        while node is not after:
            node.next, previous, node = previous, node, node.next
        before.next = last
        before = first
```

## A cache with little room
Level: advanced
Function: run_cache(room: int, actions: int[][]) -> int[]

A cache keeps at most `room` pairs of a key and a value. `1 key value` stores a pair, or changes the value if the key is already there. `2 key` asks for the value of a key, and the answer is -1 if it is missing. Storing a key or finding it with a question counts as using it. If a new key does not fit, first remove the key that was not used for the longest time. Return the answers in order. `room` is at least 1, and each action should take O(1) time.

Cases:
2, [[1, 5, 50], [1, 6, 60], [2, 5], [1, 7, 70], [2, 6], [2, 7]] => [50, -1, 70]
1, [[1, 1, 10], [1, 2, 20], [2, 1], [2, 2]] => [-1, 20]
3, [] => []
2, [[2, 4]] => [-1]
2, [[1, 1, 1], [1, 2, 2], [1, 1, 9], [1, 3, 3], [2, 1], [2, 2], [2, 3]] => [9, -1, 3]
2, [[1, 1, 1], [1, 2, 2], [2, 9], [1, 3, 3], [2, 1], [2, 2]] => [-1, -1, 2]
3, [[1, 0, 0], [1, 1, 1], [1, 2, 2], [1, 3, 3], [1, 4, 4], [1, 0, 5], [1, 1, 6], [1, 2, 7], [1, 3, 8], [1, 4, 9], [1, 0, 10], [1, 1, 11], [1, 2, 12], [1, 3, 13], [1, 4, 14], [1, 0, 15], [1, 1, 16], [1, 2, 17], [1, 3, 18], [1, 4, 19], [2, 0], [2, 1], [2, 2], [2, 3], [2, 4]] => [-1, -1, 17, 18, 19]
10, [[1, 0, 0], [1, 1, 1], [1, 2, 4], [1, 3, 9], [1, 4, 16], [1, 5, 25], [1, 6, 36], [1, 7, 49], [1, 8, 64], [1, 9, 81], [1, 10, 100], [1, 11, 121], [1, 12, 144], [1, 13, 169], [1, 14, 196], [1, 15, 225], [1, 16, 256], [1, 17, 289], [1, 18, 324], [1, 19, 361], [2, 10], [2, 9], [1, 50, 0], [1, 51, 1], [1, 52, 2], [1, 53, 3], [1, 54, 4], [1, 55, 5], [1, 56, 6], [1, 57, 7], [1, 58, 8], [2, 10], [2, 11], [2, 58]] => [100, -1, 100, -1, 8]

Hint: A map finds a key at once, but not the one used longest ago. What keeps an order that you can change quickly?
Hint: Which kind of linked list lets you take a node out without knowing the one before it?
Approach: Keep the pairs in a doubly linked list from least to most recently used, and a map from key to node. Using a key unlinks its node and puts it at the end. When the cache is full, the node at the front goes. Two fixed end nodes remove all special cases. Every action is O(1), and the memory is O(room). Changing the value of a stored key also counts as a use, which is easy to forget.

```python
class Node:
    def __init__(self, key=0, value=0):
        self.key, self.value = key, value
        self.before = self.after = self


def run_cache(room, actions):
    # One fixed node closes the ring: after it comes the oldest node, before it the newest.
    ring = Node()
    nodes = {}
    answers = []

    def unlink(node):
        node.before.after, node.after.before = node.after, node.before

    def add_newest(node):
        node.before, node.after = ring.before, ring
        ring.before.after = node
        ring.before = node

    for action in actions:
        key = action[1]
        node = nodes.get(key)
        if node:
            unlink(node)
        if action[0] == 2:
            answers.append(node.value if node else -1)
        elif node:
            node.value = action[2]
        else:
            if len(nodes) == room:
                oldest = ring.after
                unlink(oldest)
                del nodes[oldest.key]
            node = nodes[key] = Node(key, action[2])
        if node:
            add_newest(node)
    return answers
```
