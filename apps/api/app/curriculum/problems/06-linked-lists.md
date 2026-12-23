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
