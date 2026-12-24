---
title: Harder conversations about solutions
level: advanced
---

## Choosing between two good solutions
On higher levels, finding a solution is expected. What is judged is how you choose between several. "Which one would you take, and why?" has no fixed answer, but it has good and bad reasons.

### What to compare

| Aspect | Question |
|---|---|
| Time | For which sizes does the difference matter? |
| Memory | Does it still fit, and must everything be there at once? |
| Use | One call, or a million on the same data? |
| Changes | Does the data change between the questions? |
| Reading | Would a colleague understand it next year? |
| Failure | What happens with strange input or at the borders? |
| Effort | Does the library already have it? |

### One question or many

The most common switch is how often something is asked. How many values lie below a limit?

```python
from bisect import bisect_left


def count_below_once(values, limit):
    return sum(value < limit for value in values)


class CountBelow:
    def __init__(self, values):
        self._ordered = sorted(values)

    def ask(self, limit):
        return bisect_left(self._ordered, limit)


values = [7, 1, 9, 4, 4]
print(count_below_once(values, 5))
counter = CountBelow(values)
print([counter.ask(limit) for limit in (2, 5, 8)])
```

Output:
```text
3
[1, 3, 4]
```

One question: walk through once, n steps, nothing to prepare. Many questions: sort once, then each needs only log n. When is it worth it? With q questions, the first way costs about q times n, the second n log n plus q log n. For n = 100,000, log n is about 17, so sorting pays off from roughly 17 questions on. You do not have to know this exactly, but a rough calculation is far better than "it depends".

If the data changes between the questions, the sorted list is a problem, because each insertion moves elements. Then you could name a balanced search tree or a Fenwick tree.

### The end of the sentence "it depends"

"It depends" is a beginning. Complete it: on what, where is the border, and what do you choose here?

**Weak example.** "It depends on the use case."

**Stronger example to adapt.** "It depends on how many questions come for the same data. You said one per page view, and the data changes once a day. So I would sort once a day and answer by binary search. If it were only one report each night, I would walk through and save the class."

### Simple against fast

A version that is twice as fast and that nobody dares to change is often the worse one. Say what you would do in practice: write the simple version first, measure, and only make the slow place faster. In an interview, you may add: "Here you asked for the best cost, so I show you the version with the heap. In the project, I would begin with sorting, because 5,000 elements are sorted in milliseconds."

### Memory as an argument

If two solutions need the same time, memory often decides. A hash map with 100 million entries needs several gigabytes in many languages. Sorting in place needs little. One pass with a few variables needs nothing. "How large is one entry, and how many are there?" is a calculation that you can do in your head: 100 million times 8 bytes are 800 megabytes, only for the bare numbers.

### Use the library, and know it

In a real project you take the sorting function of the library, and say that. Ask whether you may use it in the interview. If they want to see it by hand, then it is about understanding the method, so explain as you write.

### If the interviewer prefers the other way

They sometimes defend the other solution on purpose. Look for the condition under which they are right: "With only a few different values, counting is better than sorting, yes. Do we know something about the values?" That is how a good technical talk sounds.

### Exercise

You have to find the 100 most expensive of 50 million orders. Solution A sorts everything. Solution B walks through once with a heap of size 100. The orders are in a database. Compare three ways and choose.

### Solution

A costs n log n, about 50 million times 26 steps, and needs all orders in memory. B costs n log 100, about 50 million times 7 at most, and only keeps 100 in memory. In practice most orders are smaller than the smallest in the heap and need only one comparison. C lets the database do it: sort by price descending with a limit of 100. With an index on the price, it reads only 100 entries. I would choose C if such an index exists or is worth creating. Without the database, I would take B. A would be fine for 50,000 orders because it is one line.

### Key points

- Compare time, memory, frequency of use, changes, readability and effort for this very case.
- For many questions on the same data, prepare once, and estimate where the border lies.
- Never let "it depends" stand alone. Name the condition and decide.
- Prefer the simple version until a measurement speaks against it.

### Questions

Question: You need to know how many values lie below a limit. When do you walk through the list, and when do you sort it first?
Answer: For one or a few questions I walk through, because that is linear and needs no preparation. For many questions on the same data I sort once and use binary search. If the data changes often, I need a structure that supports insertion, such as a balanced tree.

Question: Two solutions have the same time. What do you use to decide?
Answer: Memory first, then how easy it is to read and how it behaves with unusual input. I also ask whether the library has one of them ready. If everything is equal, I take the one that a colleague understands faster.

Question: Why is the fastest solution not always the best one?
Answer: The difference may not matter for the real size, while complicated code causes errors and is hard to change. I start with the simple version and measure. If a place is really too slow, I replace exactly this place.

## When the task changes
Your solution works, and the interviewer says: "Good. Now suppose that..." These **follow-ups** are planned. They test whether you know on which assumptions your solution rests.

### First say what holds and what breaks

Do not begin again from the start, and do not start to type. Three sentences are enough:

1. Which assumption falls?
2. Which part of my solution needed it?
3. What stays?

**Example to adapt.** You found the ten largest numbers by sorting. Now the numbers arrive one after the other without end. "Sorting needs all numbers at once, and that is what falls away. What stays is the idea that I only need ten. So I keep the ten largest so far in a heap whose smallest is on top, and compare each new number with it."

```python
import heapq


class LargestK:
    def __init__(self, k):
        self._k = k
        self._heap = []

    def add(self, number):
        if len(self._heap) < self._k:
            heapq.heappush(self._heap, number)
        elif number > self._heap[0]:
            heapq.heapreplace(self._heap, number)

    def current(self):
        return sorted(self._heap, reverse=True)


top = LargestK(3)
for number in [5, 1, 9, 7, 3, 8]:
    top.add(number)
print(top.current())
```

Output:
```text
[9, 8, 7]
```

The memory is now constant, each number costs at most log k, and there is an answer at any time.

### The usual changes

| Change | What it touches | Directions |
|---|---|---|
| Data does not fit into memory | Everything that is collected | Process in parts, sort outside, merge |
| Data comes as a stream | Sorting, two passes | Heap, counters, window, sampling |
| Many questions | A walk per question | Prepare: index, prefix sums |
| Data changes between questions | Prepared structures | Tree, Fenwick tree, heap |
| Negative numbers | Sliding window, greedy | Prefix sums, dynamic programming |
| Duplicates allowed | Sets, borders | Counting, first and last position |
| Return all solutions | Stopping at the first | Go on, memory for the output |
| Return the solution, not only the value | Tables with sums only | Remember where it came from |
| Several threads | Shared data | Locks, dividing the data |
| Roughly is enough | Exact counting | Sampling, approximate counters |

Go through this table for problems that you solve while practicing. For each solution, ask: what if negative, what if endless, what if a million questions? After twenty problems, few follow-ups will surprise you.

### Too large for memory

"The file has 500 GB, the machine has 16 GB. Count the different visitors." The pattern: divide so that things that belong together end up in the same part. "I read it once and write each line into one of 200 files, chosen by a hash of the visitor. The same visitor is always in the same file. Each file has about 2.5 GB, and I can handle one after the other with a set. The sum of the numbers is the answer, because no visitor is in two files." Name the condition: the hash must spread well.

For sorting: sort parts that fit, write them down, and then merge the sorted parts with a heap that always holds the first element of each part.

### Return the solution as well

If you only have the length or the sum, ask what must be remembered. For a window, the left border at the best moment is enough. For a table, remember for each cell which choice led there, and walk back from the end.

### Code or words?

Ask: "Shall I write it, or is it enough to describe it?" For follow-ups, words are usually enough. Use the time that is left for the ideas. If you write, change your existing code and leave the parts that still hold.

### The price of the new way

Always say what you lose: "I now only know the ten largest. If you want to know the hundredth tomorrow, the data is gone." With approximate methods: "The number of visitors is then right to about a percent, and it needs only a few kilobytes."

### If you have no idea

Name the broken assumption and the wish: "The window needs positive numbers, because the sum then moves in one direction. With negative numbers I would need, for each end, the best earlier start. I do not see right away how I keep this fast." It is half of the solution, and the hint that follows will fit.

### Exercise

You solved "Do two texts consist of the same letters in a different order?" by sorting both. Now: (a) the texts are very long but contain only the letters a to z. (b) One text is fixed, and a million others are compared with it. What changes?

### Solution

(a) The assumption "any characters" becomes "26 letters". Counting instead of sorting: one array with 26 counters, add for the first text, subtract for the second, and all must be zero at the end. That is linear in time and constant in memory, and the texts can even be read as streams. (b) The counts of the fixed text are calculated once and kept. For each other text, compare the length first, which rules out many at once, and then count. If the same texts come again and again, one could store the counts as a key in a hash map. The method of counting stays in both cases.

### Key points

- For each follow-up: which assumption falls, which part needed it, what stays.
- Know the usual changes: too large, endless, many questions, negative, duplicates, the solution itself.
- For large data, divide so that equal things land in the same part, or sort in parts and merge.
- Name the price of the new way, and ask whether you should write code or describe.

### Questions

Question: You solved "find the 10 largest numbers" by sorting. Now the numbers arrive without end. What do you keep and what do you change?
Answer: Sorting falls away, because it needs all numbers at once. I keep a heap with the ten largest so far, the smallest of them on top, and compare each new number with it. The memory stays constant, and the current answer is always available.

Question: A file is thirty times larger than the memory. How do you count the different values in it?
Answer: I distribute the lines over many smaller files by a hash of the value, so equal values land in the same file. Then I count each file on its own with a set and add up the results. If roughly is enough, an approximate counter needs only one pass and very little memory.

Question: Your sliding window works for positive numbers. Now negative numbers are allowed. What breaks?
Answer: The window relies on the sum growing when I extend and falling when I shrink. With negative numbers it can do either, so I might shrink too early or too late. I switch to prefix sums, with a hash map for an exact sum, or with a more elaborate structure for "at least" or "at most".

Question: The interviewer asks for the actual sequence and not only its length. How do you change a dynamic programming solution?
Answer: I also store for each state which choice led to the best value. At the end I walk back from the final state over these choices and reverse the order. The time stays the same, but I can no longer throw away the old rows of the table so easily.
