---
title: In depth
level: advanced
---

## Getting unstuck
Everybody gets stuck, and the interviewer watches what you do then. Have a routine. Go back to a smaller case: how would you solve it for one item, or for two? Ask what sorting would give you. Ask what you wish you could look up at once, because that tells you which structure to build. Try to work backwards from the answer. Look at the limits: 20 items allow you to try every combination, while a million need roughly linear work. Say which ideas you reject and why, since a hint is easier to give when your thinking is visible. If you need help, ask a precise question, not "can you give me a hint?".

### Key points

- A good reply names the simple solution with its cost, tries a smaller case or a useful structure aloud for a short time, and then writes the simple solution so that something works.

### Questions

Question: You have 15 minutes left and no efficient idea. What do you say and do?
Answer: A good reply names the simple solution with its cost, tries a smaller case or a useful structure aloud for a short time, and then writes the simple solution so that something works. It asks a precise question instead of staying silent.

## When the task changes
After a solution works, the interviewer often changes something: the data no longer fits in memory, it arrives as a stream, there are many equal queries, or a value can now be negative. They want to see whether you know which part of your solution depends on which assumption. So do not begin again. Say first what still holds and what breaks. "Sorting needs all data at once. For a stream I can keep only the k largest in a heap." Name the price of the new way too, such as a result that is approximate or slower updates. Often you only need to explain the change. Ask whether you should write code or describe it.

### Key points

- Sorting everything is no longer possible, because it needs all numbers at once.

### Questions

Question: You solved "find the 10 largest numbers" by sorting. Now the numbers arrive without end and do not fit in memory. What do you keep and what do you change?
Answer: Sorting everything is no longer possible, because it needs all numbers at once. Keep a small heap with the ten largest so far and compare each new number with its smallest. Memory stays constant, and the current answer is always ready.

## Choosing between two good solutions
Senior candidates are judged on how they choose, not only on whether they find an answer. When two solutions work, compare them for this case: time, memory, how easy they are to read, how they fail, and what will probably change. A version that is twice as fast but that nobody can repair may be the worse one. Say what you would do in a real project: use the library's sort and not your own, add tests for the edges, and measure before making something faster. Then decide. "It depends" is a start, not an answer. Finish the sentence: it depends on the number of lookups, and for a single one I would not build an index.

```python
from bisect import bisect_left


def count_below(sorted_values, limit):
    return bisect_left(sorted_values, limit)


values = [7, 1, 9, 4, 4]
print(sum(v < 5 for v in values))  # one question: just walk once
ordered = sorted(values)  # many questions: sort once first
print([count_below(ordered, limit) for limit in (2, 5, 8)])
```

Output:
```text
3
[1, 3, 4]
```

### Key points

- For one or a few questions, walking through is simpler and cheaper than sorting.

### Questions

Question: You need to know how many values are below a limit. When do you walk through the list, and when do you sort it first?
Answer: For one or a few questions, walking through is simpler and cheaper than sorting. For many questions on the same data, sort once and use binary search for each. If the data changes often, that must be considered too.
