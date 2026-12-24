---
title: Sorting algorithms
level: basic
---

## Bubble, selection and insertion sort
Sorting puts items in order. You will almost always call the sort that comes with your language. You still learn how sorting works, because the ideas inside (compare, split, merge, partition, use a heap) solve many other problems, and because interviewers ask about them. This lesson covers the three simple methods. All of them need O(n²) steps in the worst case.

Three words describe any sorting method:

- **In place**: it needs only a small amount of extra memory, usually O(1).
- **Stable**: items with equal keys keep the order that they had before.
- **Adaptive**: it is faster when the input is already nearly sorted.

### Bubble sort

Walk through the list and swap two neighbors whenever they are in the wrong order. After the first pass, the largest item is at the end. After the second pass, the second largest is in its place, and so on. If a pass makes no swap, the list is sorted, and you can stop.

```python
def bubble_sort(items):
    for end in range(len(items) - 1, 0, -1):
        swapped = False
        for i in range(end):
            if items[i] > items[i + 1]:
                items[i], items[i + 1] = items[i + 1], items[i]
                swapped = True
        print(items)
        if not swapped:
            break


bubble_sort([5, 1, 4, 2, 3])
```

Output:
```text
[1, 4, 2, 3, 5]
[1, 2, 3, 4, 5]
[1, 2, 3, 4, 5]
```

The invariant is: after k passes, the k largest items are in their final places at the end. The `swapped` flag makes a sorted input cost only O(n). Bubble sort is easy to explain and has no other advantage.

### Selection sort

Find the smallest item and put it first. Find the smallest of the rest and put it second. Continue until the end.

```python
def selection_sort(items):
    for start in range(len(items) - 1):
        smallest = start
        for i in range(start + 1, len(items)):
            if items[i] < items[smallest]:
                smallest = i
        items[start], items[smallest] = items[smallest], items[start]


numbers = [29, 10, 14, 37, 13]
selection_sort(numbers)
print(numbers)
```

Output:
```text
[10, 13, 14, 29, 37]
```

It always makes about n²/2 comparisons, even on sorted input, so it is not adaptive. Its one strength is that it makes at most n - 1 swaps, which helps when moving an item is very expensive. It is not stable. In `[2a, 2b, 1]`, the first step swaps 2a with 1, and 2a lands behind 2b.

### Insertion sort

This is how many people sort cards in their hand. The left part is sorted. Take the next item, move larger items one place to the right, and put the item into the gap.

```python
def insertion_sort(items):
    for i in range(1, len(items)):
        current = items[i]
        j = i - 1
        while j >= 0 and items[j] > current:
            items[j + 1] = items[j]
            j -= 1
        items[j + 1] = current
        print(items)


insertion_sort([5, 1, 4, 2, 3])
```

Output:
```text
[1, 5, 4, 2, 3]
[1, 4, 5, 2, 3]
[1, 2, 4, 5, 3]
[1, 2, 3, 4, 5]
```

The invariant is: before round i, the first i items are in sorted order. The comparison `>` and not `>=` keeps equal items in their old order, so the sort is stable.

The number of moves equals the number of **inversions**, pairs that are in the wrong order. A list where each item is at most k places away from its final position costs only O(n * k). That is why real sorting libraries switch to insertion sort for short or nearly sorted pieces: it has very little overhead.

**Shell sort** improves insertion sort. It first sorts items that are far apart, for example every 5th item, then closer ones, and finally all items. Items make long jumps early, so the last pass has little work. Its worst case depends on the chosen gaps. It is O(n²) for simple gaps and clearly better for good ones.

### Comparing the three

| Method | Best | Average | Worst | Memory | Stable |
|---|---|---|---|---|---|
| Bubble sort | O(n) | O(n²) | O(n²) | O(1) | yes |
| Selection sort | O(n²) | O(n²) | O(n²) | O(1) | no |
| Insertion sort | O(n) | O(n²) | O(n²) | O(1) | yes |

Any method that only swaps neighbors needs about n²/4 swaps on average. One swap of neighbors removes at most one inversion, and a random list has about n²/4 of them. Faster methods must move items over longer distances.

> When an interviewer asks which simple sort you would use, answer insertion sort for small or nearly sorted data, and give the reason.

### Exercise

A list of n items is sorted, and then one new item is added at the end. Which of the three methods restores the order in O(n)? Then show that selection sort is not stable with pairs such as `(2, "a")`, sorting by the number only.

### Solution

Insertion sort is best: only the last item moves, so it needs one pass of comparisons and at most n moves. Bubble sort as written above moves large items to the right, so a small new item at the end moves only one place per pass, which can cost O(n²).

```python
def selection_sort(items, key):
    for start in range(len(items) - 1):
        smallest = min(range(start, len(items)), key=lambda i: key(items[i]))
        items[start], items[smallest] = items[smallest], items[start]


pairs = [(2, "a"), (2, "b"), (1, "c")]
selection_sort(pairs, key=lambda pair: pair[0])
print(pairs)
```

Output:
```text
[(1, 'c'), (2, 'b'), (2, 'a')]
```

The pair with "a" was before the pair with "b", and now it is behind it.

### Key points

- Insertion sort is stable, adaptive and good for short or nearly sorted lists.
- Selection sort makes few swaps, but always about n²/2 comparisons, and it is not stable.
- Bubble sort needs the swapped flag to stop early on sorted input.
- Swapping only neighbors cannot beat O(n²) on average, because each swap removes one inversion.

### Questions

Question: What does it mean that a sort is stable, and when do you need it?
Answer: Items with equal keys keep their earlier order. You need it when you sort by one key and want an earlier order to remain inside each group, for example orders sorted by date first and then by customer.

Question: Why do fast library sorts use insertion sort inside?
Answer: For short pieces, its few simple steps cost less than the overhead of splitting and merging. It is also close to O(n) when the piece is nearly sorted. So libraries use a fast method for the large structure and insertion sort for small pieces.

Question: How many comparisons does selection sort make on a list that is already sorted?
Answer: The same as always, n(n - 1)/2, because it must look at all remaining items to find the smallest. It has no way to notice that the list is in order.

Question: What is an inversion, and what does it tell you about insertion sort?
Answer: An inversion is a pair of positions where the earlier item is larger than the later one. Insertion sort makes exactly one move per inversion, so its cost is O(n + number of inversions).

## Merge sort, stability and inversions
Merging two sorted lists is cheap. Compare the two front items, take the smaller one, and repeat. Each comparison places one item for good, so merging n items costs O(n). **Merge sort** builds on this. Split the list in half, sort both halves with the same method, and merge them. A list with one item is already sorted.

```python
def merge(left, right):
    merged = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1
    return merged + left[i:] + right[j:]


def merge_sort(items):
    if len(items) <= 1:
        return items[:]
    middle = len(items) // 2
    merged = merge(merge_sort(items[:middle]), merge_sort(items[middle:]))
    print(merged)
    return merged


merge_sort([7, 3, 9, 1, 8, 2])
```

Output:
```text
[3, 9]
[3, 7, 9]
[2, 8]
[1, 2, 8]
[1, 2, 3, 7, 8, 9]
```

The print shows the merges in the order in which they finish: small pieces first, the full list last. When one side is empty, the rest of the other side is already in order and can be added as a block. Forgetting that rest is the most common mistake.

### Cost and properties

There are about log2(n) levels of splitting, and each level merges all n items once. So the time is O(n log n) for every input, also in the worst case. The price is memory: merging needs O(n) extra space.

Merge sort is stable, but only because of `<=` in the comparison. When both items are equal, the one from the left half goes first, and it was first in the input too. With `<`, equal items would change their order.

It has two more strengths. It reads data from front to back, so it works well for linked lists, where it needs no random access, and for data that is too large for memory. For large files, sort pieces that fit into memory, write each to disk, and then merge the pieces while reading a little of each. This is called **external sorting**.

### Merging many sorted lists

To merge k sorted lists with n items in total, you repeatedly need the smallest of k front items. Looking at all k fronts each time costs O(n * k). A heap gives the smallest in O(log k), so the total is O(n log k).

```python
import heapq


def merge_all(lists):
    heap = [(items[0], which, 0) for which, items in enumerate(lists) if items]
    heapq.heapify(heap)
    merged = []
    while heap:
        value, which, index = heapq.heappop(heap)
        merged.append(value)
        if index + 1 < len(lists[which]):
            heapq.heappush(heap, (lists[which][index + 1], which, index + 1))
    return merged


print(merge_all([[1, 5, 9], [2, 3], [], [4, 8]]))
```

Output:
```text
[1, 2, 3, 4, 5, 8, 9]
```

Each heap entry remembers which list it came from, so that you know where to read the next item. The number of the list also decides between equal values. The standard library has this as `heapq.merge`, which reads its inputs lazily.

### Counting inversions while merging

An **inversion** is a pair where a larger item stands before a smaller one. The number of inversions says how far a list is from being sorted. It can also compare two rankings: how many pairs do two people order differently? Checking all pairs is O(n²).

The merge step knows more. When an item from the right half is taken while the left half still has items, all those remaining left items are larger, and they all stood before it. So add their number at once.

```python
def count_inversions(items):
    if len(items) <= 1:
        return items[:], 0
    middle = len(items) // 2
    left, a = count_inversions(items[:middle])
    right, b = count_inversions(items[middle:])
    merged, count = [], a + b
    i = j = 0
    while i < len(left) or j < len(right):
        if j == len(right) or (i < len(left) and left[i] <= right[j]):
            merged.append(left[i])
            i += 1
        else:
            count += len(left) - i
            merged.append(right[j])
            j += 1
    return merged, count


print(count_inversions([3, 1, 4, 2]))
```

Output:
```text
([1, 2, 3, 4], 3)
```

The pairs are (3, 1), (3, 2) and (4, 2). The method counts each inversion exactly once: in the merge where its two items meet for the first time, one in the left half and one in the right half. This pattern, extra work inside the merge, also answers "for each item, how many smaller items are to its right".

### Sorting by several keys

Because of stability, you can sort by several keys in several passes. Sort by the least important key first and by the most important key last. In Python, one pass with a tuple as key is usually simpler, and a minus sign reverses a number.

```python
people = [("Ben", 30), ("Ana", 25), ("Cleo", 30), ("Dan", 25)]
people.sort(key=lambda p: p[0], reverse=True)
people.sort(key=lambda p: p[1])
print(people)
print(sorted(people, key=lambda p: (-p[1], p[0])))
```

Output:
```text
[('Dan', 25), ('Ana', 25), ('Cleo', 30), ('Ben', 30)]
[('Ben', 30), ('Cleo', 30), ('Ana', 25), ('Dan', 25)]
```

The first result is by age, and names go backwards inside each age. The two passes are useful when one key is text that must go in reverse order, because text has no minus sign.

### Exercise

You get two sorted lists. The first has enough free places at its end: `a = [2, 5, 8, 0, 0]` with 3 real items, and `b = [1, 9]`. Merge b into a without another list. Hint: where can you write without destroying anything?

### Solution

```python
def merge_into(a, count, b):
    i, j = count - 1, len(b) - 1
    for write in range(count + len(b) - 1, -1, -1):
        if j < 0:
            break
        if i >= 0 and a[i] > b[j]:
            a[write] = a[i]
            i -= 1
        else:
            a[write] = b[j]
            j -= 1


a = [2, 5, 8, 0, 0]
merge_into(a, 3, [1, 9])
print(a)
```

Output:
```text
[1, 2, 5, 8, 9]
```

Fill from the back, with the largest items first. The free places are at the back, so the write position never passes an item of a that you still need. When b is empty, the rest of a is already in place.

### Key points

- Merging two sorted lists costs O(n), and log n levels of merging sort any list in O(n log n).
- Merge sort is stable because equal items are taken from the left side first.
- It needs O(n) extra memory and suits linked lists and data on disk.
- A heap merges k sorted lists in O(n log k).
- Counting inside the merge step finds inversions in O(n log n).

### Questions

Question: Merge sort and quicksort are both O(n log n) on average. When do you prefer merge sort?
Answer: When you need stability, a guaranteed worst case, or when the data is a linked list or does not fit into memory. Its price is O(n) extra memory for arrays.

Question: What changes if you write `<` instead of `<=` in the merge step?
Answer: The result is still sorted, but equal items are taken from the right half first. The sort is no longer stable, because these items stood behind their equals in the input.

Question: How would you sort a 100 GB file on a machine with 8 GB of memory?
Answer: Read pieces that fit into memory, sort each, and write it as a sorted file. Then merge all pieces with a heap over their front items, reading and writing in large buffers. Each item is read and written about twice, and the merge costs O(n log k) comparisons for k pieces.

Question: Why does the merge step count every inversion exactly once?
Answer: Any two items are in different halves of exactly one merge, the one where their pieces are joined. If the larger one is on the left, it is still waiting when the smaller one is taken from the right, so it is counted there and nowhere else.

## Quicksort and quickselect
**Quicksort** does its work before the recursive calls. Pick one item, the **pivot**. Move smaller items to its left and larger items to its right. Now the pivot is in its final place, and you sort both sides in the same way. No merge is needed.

### The partition step

The move is called **partition**. This version uses the last item as the pivot and keeps a border between small and large items.

```python
def partition(items, low, high):
    pivot = items[high]
    border = low
    for i in range(low, high):
        if items[i] < pivot:
            items[i], items[border] = items[border], items[i]
            border += 1
    items[border], items[high] = items[high], items[border]
    return border


numbers = [7, 2, 9, 4, 8, 5]
print(partition(numbers, 0, 5), numbers)
```

Output:
```text
2 [2, 4, 5, 7, 8, 9]
```

The invariant: everything before `border` is smaller than the pivot, and everything from `border` up to i is not. When a small item is found, it changes places with the first large one. At the end the pivot moves to the border. One partition costs O(n) time and O(1) memory.

### Why the pivot matters

If the pivot splits the list into two halves, there are log2(n) levels with O(n) work each, so O(n log n). If the pivot is always the smallest or largest item, one side is empty, and the other has n - 1 items. Then the total is O(n²). With the last item as pivot, this happens for a list that is already sorted, which is a common input. Two fixes work together:

- Choose the pivot at random. Then no fixed input is bad, and the expected time is O(n log n) for every input.
- Handle equal items as their own group. With the simple partition, a list of equal items puts everything on one side and costs O(n²).

A **three-way partition** makes three groups: smaller, equal and larger. The equal group is finished at once.

```python
import random


def quicksort(items, low=0, high=None):
    if high is None:
        high = len(items) - 1
    while low < high:
        pivot = items[random.randint(low, high)]
        less, i, more = low, low, high
        while i <= more:
            if items[i] < pivot:
                items[i], items[less] = items[less], items[i]
                less += 1
                i += 1
            elif items[i] > pivot:
                items[i], items[more] = items[more], items[i]
                more -= 1
            else:
                i += 1
        if less - low < high - more:
            quicksort(items, low, less - 1)
            low = more + 1
        else:
            quicksort(items, more + 1, high)
            high = less - 1


numbers = [5, 3, 8, 5, 1, 9, 5, 2]
quicksort(numbers)
print(numbers)
```

Output:
```text
[1, 2, 3, 5, 5, 5, 8, 9]
```

When a large item is swapped to the back, i does not move, because the item that came from the back has not been checked yet. The function calls itself only for the smaller side and uses the loop for the larger one. The smaller side has at most half of the items, so the depth is at most log2(n) even with bad luck.

Quicksort is in place apart from this stack. It is not stable, because the swaps carry items over their equals. In practice it is fast because it works on neighboring memory. Many libraries for basic types use a version that switches to heapsort when the recursion gets too deep. That mix is called **introsort** and has a worst case of O(n log n).

### Quickselect: find the k-th item

Suppose that you want only the k-th smallest item, for example the median. Sorting everything is more than you need. After one partition you know the final position of the pivot group. If k lies inside it, you are done. Otherwise continue only on the side that contains k.

```python
import random


def kth_smallest(items, k):
    items = list(items)
    while True:
        pivot = random.choice(items)
        smaller = [x for x in items if x < pivot]
        equal = [x for x in items if x == pivot]
        if k <= len(smaller):
            items = smaller
        elif k <= len(smaller) + len(equal):
            return pivot
        else:
            k -= len(smaller) + len(equal)
            items = [x for x in items if x > pivot]


scores = [71, 88, 65, 90, 82, 65, 77]
print(kth_smallest(scores, 1), kth_smallest(scores, 4))
```

Output:
```text
65 77
```

Here k counts from 1. With a random pivot, the list shrinks by a constant factor on average, so the work is like n + n/2 + n/4 + ..., which is O(n) expected time. The worst case is O(n²), but it is very unlikely. A method that chooses the pivot as the **median of medians** (groups of five) guarantees O(n). It is slower in practice, so mention it and do not write it.

This version uses new lists, which needs O(n) memory and is easy to get right. With an in-place partition the extra memory is O(1).

### The usual mistakes

- The first or last item as the pivot on sorted input.
- Moving i after a swap with the back.
- Mixing up k counted from 0 and from 1, and "k-th largest" with "k-th smallest". The k-th largest of n items is the (n + 1 - k)-th smallest.
- A recursive call on a range that still includes the pivot, which never ends for equal items.

### Exercise

Write `closest_points(points, k)`, which returns the k points nearest to (0, 0) in any order, in expected O(n) time. Print the result sorted. For `[(3, 3), (5, -1), (-2, 4), (1, 0)]` and k = 2 the result is `[(1, 0), (3, 3)]`.

### Solution

```python
import random


def closest_points(points, k):
    if k == 0 or len(points) <= k:
        return points[:k]
    size = lambda p: p[0] ** 2 + p[1] ** 2
    pivot = size(random.choice(points))
    near = [p for p in points if size(p) < pivot]
    same = [p for p in points if size(p) == pivot]
    if k <= len(near):
        return closest_points(near, k)
    if k <= len(near) + len(same):
        return near + same[: k - len(near)]
    far = [p for p in points if size(p) > pivot]
    return near + same + closest_points(far, k - len(near) - len(same))


print(sorted(closest_points([(3, 3), (5, -1), (-2, 4), (1, 0)], 2)))
```

Output:
```text
[(1, 0), (3, 3)]
```

The squared distance gives the same order as the distance and avoids square roots. Only one side is followed, as in quickselect.

### Key points

- Partition puts the pivot in its final place in O(n) time without extra memory.
- A random pivot makes O(n²) very unlikely for every input, and three groups handle equal items.
- Recurse into the smaller side to keep the stack at O(log n).
- Quickselect follows only one side and finds the k-th item in expected O(n).
- Quicksort is in place and fast, but not stable.

### Questions

Question: When does quicksort need O(n²) time, and how do you avoid it?
Answer: When the pivot is again and again the smallest or largest item, for example with the last item as pivot on sorted input, or with many equal items and a two-way partition. A random pivot and a three-way partition avoid both. Introsort also limits the worst case by switching to heapsort.

Question: Why is quickselect O(n) and not O(n log n) on average?
Answer: After a partition it continues on one side only. With a random pivot the remaining size shrinks by a constant factor on average, so the total is a sum like n + n/2 + n/4, which stays below a constant times n.

Question: Merge sort does its work after the recursive calls. Where does quicksort do its work?
Answer: Before them, in the partition. When both sides are sorted, the whole list is sorted, and nothing needs to be combined.

Question: How would you find the 10 largest of a billion numbers that arrive as a stream?
Answer: Not with quickselect, because it needs all items in memory. Keep a min-heap with 10 items and replace its smallest item when a larger number arrives. That is O(n log 10) time and constant memory.

## Heapsort and top k problems
A **heap** is a binary tree in which every parent is at least as large as its children. This is a max-heap. In a min-heap every parent is at most as large. The largest item is always at the root. The tree has no gaps, so it fits into a plain list without any links: the children of position i are at `2 * i + 1` and `2 * i + 2`.

```text
list:  9 7 8 3 5 2

              9
          7       8
        3   5   2
```

A heap is not sorted. It only promises that each path from the root goes down in value. That is less work to maintain than full order, and it is enough to take out the largest item again and again.

### Heapsort

**Heapsort** has two phases. First turn the list into a max-heap. Then swap the root with the last item, make the heap one item shorter, and repair it. The end of the list fills up with the largest items in order.

The repair step is called **sift down**: while an item is smaller than its larger child, swap the two.

```python
def sift_down(items, root, size):
    while True:
        child = 2 * root + 1
        if child >= size:
            return
        if child + 1 < size and items[child + 1] > items[child]:
            child += 1
        if items[root] >= items[child]:
            return
        items[root], items[child] = items[child], items[root]
        root = child


def heapsort(items):
    for root in range(len(items) // 2 - 1, -1, -1):
        sift_down(items, root, len(items))
    print("heap  ", items)
    for end in range(len(items) - 1, 0, -1):
        items[0], items[end] = items[end], items[0]
        sift_down(items, 0, end)


numbers = [5, 2, 8, 3, 9, 7]
heapsort(numbers)
print("sorted", numbers)
```

Output:
```text
heap   [9, 5, 8, 3, 2, 7]
sorted [2, 3, 5, 7, 8, 9]
```

You must swap with the larger child. Otherwise the new parent would be smaller than its other child.

Building the heap looks like O(n log n), but it is O(n). Half of the items are leaves and do not move at all. A quarter can sink one level, an eighth two levels, and this sum stays below 2n. The second phase does n repairs of O(log n), so heapsort is O(n log n) in every case, in place, and not stable. It is usually slower than quicksort, because it jumps around in memory. Its use is a worst case guarantee without extra memory.

### Top k with a heap

Most of the time you do not sort with a heap. You use it to answer "give me the k largest". Python has `heapq`, a min-heap on a plain list. To keep the k largest items, use a **min-heap** of size k. Its root is the weakest of the current winners. A new item only has to beat the root.

```python
import heapq


def k_largest(items, k):
    heap = []
    for item in items:
        if len(heap) < k:
            heapq.heappush(heap, item)
        elif item > heap[0]:
            heapq.heapreplace(heap, item)
    return sorted(heap, reverse=True)


print(k_largest([4, 12, 7, 30, 1, 18, 9], 3))
```

Output:
```text
[30, 18, 12]
```

This costs O(n log k) time and O(k) memory, and it works on a stream that never ends. Many people reach for a max-heap here, which would need all n items. Remember it like this: the heap must show you the item to throw away.

For small jobs, use `heapq.nlargest(k, items, key=...)`. For a max-heap of numbers, store negative values.

### The k most frequent items

First count, then choose the top k by count. With a heap this is O(n + d log k) for d different items. There is also a trick without a heap. No item can occur more than n times, so make a list of n + 1 buckets, and put each item into the bucket of its count. Then read the buckets from the back.

```python
from collections import Counter


def top_words(words, k):
    buckets = [[] for _ in range(len(words) + 1)]
    for word, count in Counter(words).items():
        buckets[count].append(word)
    result = []
    for bucket in reversed(buckets):
        result.extend(sorted(bucket))
    return result[:k]


print(top_words("a rose is a rose in a garden".split(), 3))
```

Output:
```text
['a', 'rose', 'garden']
```

The sort inside a bucket only fixes the order of ties. Without it the method is O(n).

### Which method for top k

| Situation | Method | Cost |
|---|---|---|
| k is close to n, or you need full order | sort | O(n log n) |
| data fits in memory, order does not matter | quickselect | O(n) expected |
| stream, or small k | min-heap of size k | O(n log k) |
| counts up to n | buckets by count | O(n) |
| only the largest item | one pass with `max` | O(n) |

### The usual mistakes

- A max-heap of all items when k is small.
- Heap entries like `(priority, task)` where two priorities are equal, and the tasks cannot be compared. Python then raises a TypeError. Put a counter between them: `(priority, number, task)`.
- Changing an item that is already in the heap. The heap does not notice, and the order breaks. Push a new entry and skip the old one when it comes out.

### Exercise

Tasks of different types take one minute each. Between two tasks of the same type there must be at least `pause` other minutes. Write `minutes(tasks, pause)`, the shortest total time, by simulating with a heap that always takes the type with the most tasks left. `minutes("AAABBC", 2)` returns 7.

### Solution

```python
import heapq
from collections import Counter, deque


def minutes(tasks, pause):
    heap = [-count for count in Counter(tasks).values()]
    heapq.heapify(heap)
    resting = deque()
    time = 0
    while heap or resting:
        time += 1
        if heap:
            left = heapq.heappop(heap) + 1
            if left:
                resting.append((time + pause, left))
        if resting and resting[0][0] == time:
            heapq.heappush(heap, resting.popleft()[1])
    return time


print(minutes("AAABBC", 2), minutes("AAA", 2), minutes("AB", 5))
```

Output:
```text
7 7 2
```

The type with the most tasks left limits the plan, so it goes first whenever it may. A schedule for the first call is A B C A B, one idle minute, A. Types that must rest wait in a queue, which is in the order of their return times. Counts are negative because `heapq` is a min-heap.

### Key points

- In a heap each parent beats its children, and the children of i are at 2i + 1 and 2i + 2.
- Building a heap is O(n), and each removal is O(log n).
- Heapsort is in place with O(n log n) in the worst case, and not stable.
- For the k largest items keep a min-heap of size k.
- Push a new entry instead of changing one that is in the heap.

### Questions

Question: Why do you use a min-heap to find the k largest items?
Answer: The heap holds the current k winners, and you need fast access to the weakest of them, because that is the one a new item must beat. A min-heap has it at the root. This needs O(k) memory and O(n log k) time.

Question: Why is building a heap from a list O(n) and not O(n log n)?
Answer: Items sink from their place, and most items are near the bottom. Half are leaves and never move, a quarter sink at most one level, and so on. The sum of these distances is less than 2n.

Question: If heapsort has a better worst case than quicksort, why is quicksort more common?
Answer: Quicksort reads memory in order, which modern processors handle very well, and it does fewer steps per item. Heapsort jumps between distant positions. Libraries often start with quicksort and switch to heapsort only when the recursion becomes too deep.

Question: You need the 100 slowest requests out of a log with a billion lines. How do you do it?
Answer: Read the log line by line and keep a min-heap with 100 entries keyed by duration. When a request is slower than the root, replace the root. That is one pass, constant memory, and at most about 7 steps per heap change.

## Sorting without comparisons and choosing a sort
Merge sort needs O(n log n) comparisons. Can a cleverer method need fewer? Not if it only compares items. There are n! possible orders of n items, and the method must tell them all apart. Each comparison has two results, so k comparisons can separate at most 2^k orders. So 2^k must be at least n!, which means that k is at least log2(n!), and this grows like n log n. This limit holds for every sort that is based on comparisons.

To be faster, use more information than comparisons. If the keys are small whole numbers, you can use them as positions.

### Counting sort

Count how often each key occurs. From the counts you know where each key's block begins in the output. Then place every item.

```python
def counting_sort(items, key, limit):
    count = [0] * (limit + 1)
    for item in items:
        count[key(item) + 1] += 1
    for value in range(1, limit + 1):
        count[value] += count[value - 1]
    print("starts", count[:limit])
    output = [None] * len(items)
    for item in items:
        output[count[key(item)]] = item
        count[key(item)] += 1
    return output


cards = [(2, "a"), (0, "b"), (2, "c"), (1, "d"), (0, "e")]
print(counting_sort(cards, key=lambda c: c[0], limit=3))
```

Output:
```text
starts [0, 2, 3]
[(0, 'b'), (0, 'e'), (1, 'd'), (2, 'a'), (2, 'c')]
```

After the running sums, `count[v]` is the number of items with a key smaller than v, which is exactly the first position for key v. Items are placed in input order, so the sort is stable. The cost is O(n + k) for k possible keys. It is excellent for ages or bytes, and useless for keys up to 10^12.

### Radix sort

Large numbers have few digits. **Radix sort** sorts by the last digit, then by the second last, and so on, and uses a stable sort each time.

```python
def radix_sort(numbers):
    shift = 1
    while numbers and max(numbers) // shift > 0:
        buckets = [[] for _ in range(10)]
        for number in numbers:
            buckets[number // shift % 10].append(number)
        numbers = [number for bucket in buckets for number in bucket]
        print(f"by digit {shift}:", numbers)
        shift *= 10
    return numbers


radix_sort([170, 45, 75, 902, 24, 2, 66])
```

Output:
```text
by digit 1: [170, 902, 2, 24, 45, 75, 66]
by digit 10: [902, 2, 24, 45, 66, 170, 75]
by digit 100: [2, 24, 45, 66, 75, 170, 902]
```

Look at 902 and 2 after the first step. Both end in 2, and their order is kept until a higher digit decides. If one of the passes were not stable, it would destroy the work of the passes before it. The cost is O(d * (n + base)) for d digits. This version is for numbers that are zero or larger.

### Bucket sort

If values are spread evenly over a range, divide the range into about n buckets, put each value into its bucket, and sort each bucket with a simple method. On average each bucket holds one item, so the expected time is O(n). When all values fall into one bucket, you are back at the cost of the inner sort.

### Sorting in practice

Python's `sorted` and `list.sort` use an adaptive, stable merge sort that finds parts of the list that are already in order. It needs O(n) steps on sorted input and O(n log n) in the worst case. Some habits are worth knowing:

- Pass `key=`. It is called once per item, not once per comparison.
- `sorted` returns a new list, and `list.sort` changes the list and returns None.
- `reverse=True` keeps equal items in their original order.

Sometimes there is no key, only a rule that compares two items. Example: arrange numbers so that their digits, written in a row, form the largest number. 9 goes before 34. And 3 goes before 30, because "330" is larger than "303". The rule is to compare x + y with y + x as text. `cmp_to_key` turns such a rule into a key.

```python
from functools import cmp_to_key


def largest_number(numbers):
    texts = [str(n) for n in numbers]
    rule = lambda x, y: (x + y < y + x) - (x + y > y + x)
    joined = "".join(sorted(texts, key=cmp_to_key(rule)))
    return "0" if joined[0] == "0" else joined


print(largest_number([3, 30, 34, 5, 9]), largest_number([0, 0]))
```

Output:
```text
9534330 0
```

The rule returns a negative number when x must come first. A rule must be consistent: if a goes before b and b before c, then a must go before c. A rule that breaks this gives an undefined order.

### Which sort to choose

| Method | Average | Worst | Memory | Stable | Good for |
|---|---|---|---|---|---|
| Insertion | O(n²) | O(n²) | O(1) | yes | short or nearly sorted lists |
| Merge | O(n log n) | O(n log n) | O(n) | yes | stability, linked lists, disk |
| Quick | O(n log n) | O(n²) | O(log n) | no | general use in memory |
| Heap | O(n log n) | O(n log n) | O(1) | no | guarantee without memory |
| Counting | O(n + k) | O(n + k) | O(n + k) | yes | small whole number keys |
| Radix | O(d(n + b)) | O(d(n + b)) | O(n + b) | yes | fixed length keys |
| Bucket | O(n) | O(n²) | O(n) | depends | evenly spread values |

### Exercise

A paper has `n` citation counts. The index h is the largest number so that at least h papers have at least h citations. Write `h_index(citations)` in O(n) without a comparison sort. `h_index([3, 0, 6, 1, 5])` returns 3.

### Solution

```python
def h_index(citations):
    n = len(citations)
    count = [0] * (n + 1)
    for c in citations:
        count[min(c, n)] += 1
    papers = 0
    for h in range(n, -1, -1):
        papers += count[h]
        if papers >= h:
            return h


print(h_index([3, 0, 6, 1, 5]), h_index([10, 10]), h_index([0]))
```

Output:
```text
3 2 0
```

The answer cannot be larger than n, so every count above n can be treated as n. That makes the keys small, which is the condition for counting. `papers` is the number of papers with at least h citations.

### Key points

- Any sort that only compares needs at least about n log n comparisons in the worst case.
- Counting sort is O(n + k) and stable, and it needs small whole number keys.
- Radix sort uses a stable sort per digit, beginning with the last digit.
- Python's sort is stable, adaptive and O(n log n), and `key` is called once per item.
- Use `cmp_to_key` when the order is given as a rule for two items.

### Questions

Question: Why can no comparison sort be faster than O(n log n) in the worst case?
Answer: It must distinguish all n! orders, and each comparison has only two results, so k comparisons separate at most 2^k cases. Therefore k is at least log2(n!), which grows like n log n.

Question: Radix sort looks linear. Why is it not used for everything?
Answer: Its cost has the number of digits as a factor, it needs keys that split into digits or bytes, and it needs extra memory for the buckets. For keys of any type, or for long keys, a comparison sort is simpler and often faster.

Question: Why must the inner sort of radix sort be stable?
Answer: Each pass orders by one digit and relies on the order of the lower digits from earlier passes for ties. An unstable pass would mix the numbers with an equal digit and lose that order.

Question: You must sort one million people by age. Which method fits?
Answer: Counting sort, because ages are whole numbers in a small range, so it needs O(n + 130) steps and is stable. In everyday code, `sorted` with a key is still a good answer unless this step is measured to be too slow.
